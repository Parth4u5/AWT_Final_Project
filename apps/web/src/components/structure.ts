import type { EngineValue, ScopeSnapshot } from "@jsflow/engine";
import type { Edge, Node } from "@xyflow/react";

import { displayValue } from "./value-display";

export type DetectedKind = "tree" | "list" | "array";

export interface DetectedStructure {
  variable: string;
  kind: DetectedKind;
  value: EngineValue;
}

export interface DataStepData {
  label: string;
  title: string;
  kind: DetectedKind;
  isNull?: boolean | undefined;
  path: string;
  [key: string]: unknown;
}

export type DataStepNodeType = Node<DataStepData, "dataStep">;

const VALUE_KEYS = ["value", "val", "data", "key"] as const;
const MAX_NODES = 220;
const MAX_DEPTH = 40;

type ObjectValue = Extract<EngineValue, { t: "object" }>;

function isObject(value: EngineValue): value is ObjectValue {
  return value.t === "object";
}

function isNull(value: EngineValue): boolean {
  return value.t === "null" || value.t === "undefined";
}

function valueKeyOf(entries: Record<string, EngineValue>): string | undefined {
  return VALUE_KEYS.find((key) => key in entries);
}

function childKeyOf(
  entries: Record<string, EngineValue>,
  candidates: readonly string[],
): string | undefined {
  return candidates.find((key) => key in entries);
}

interface TreeShape {
  value: EngineValue;
  leftKey: string;
  rightKey: string;
}

function treeShapeOf(
  value: EngineValue,
  seen: Set<object>,
  depth = 0,
): TreeShape | undefined {
  if (depth > MAX_DEPTH || !isObject(value) || seen.has(value))
    return undefined;
  const valueKey = valueKeyOf(value.entries);
  const leftKey = childKeyOf(value.entries, ["left", "l"]);
  const rightKey = childKeyOf(value.entries, ["right", "r"]);
  if (!valueKey || !leftKey || !rightKey) return undefined;
  const own = value.entries[valueKey] as EngineValue;
  if (isObject(own)) return undefined;
  seen.add(value);
  for (const childKey of [leftKey, rightKey]) {
    const child = value.entries[childKey] as EngineValue;
    if (!isNull(child) && !treeShapeOf(child, seen, depth + 1)) {
      seen.delete(value);
      return undefined;
    }
  }
  seen.delete(value);
  return { value: own, leftKey, rightKey };
}

function isListNode(value: EngineValue, seen: Set<object>, depth = 0): boolean {
  if (depth > MAX_DEPTH || !isObject(value) || seen.has(value)) return false;
  const valueKey = valueKeyOf(value.entries);
  if (!valueKey || !("next" in value.entries)) return false;
  if (childKeyOf(value.entries, ["left", "l", "right", "r"])) return false;
  if (isObject(value.entries[valueKey] as EngineValue)) return false;
  const next = value.entries.next as EngineValue;
  if (isNull(next)) return true;
  seen.add(value);
  const ok = isListNode(next, seen, depth + 1);
  seen.delete(value);
  return ok;
}

/**
 * Heuristic shape detection over live variables, best-first: binary trees,
 * then linked lists, then arrays. Anything else is honestly undetected.
 */
export function detectStructures(
  variables: Record<string, EngineValue>,
): DetectedStructure[] {
  const found: DetectedStructure[] = [];
  for (const [variable, value] of Object.entries(variables)) {
    if (treeShapeOf(value, new Set())) {
      found.push({ variable, kind: "tree", value });
    } else if (isListNode(value, new Set())) {
      found.push({ variable, kind: "list", value });
    } else if (value.t === "array" && value.items.length > 0) {
      found.push({ variable, kind: "array", value });
    }
  }
  const rank: Record<DetectedKind, number> = { tree: 0, list: 1, array: 2 };
  return found.sort((a, b) => rank[a.kind] - rank[b.kind]);
}

/**
 * Flatten a scope chain to variables, outermost (global) binding winning on
 * collisions — mirrors what the top-level program actually holds, rather
 * than a shadowing parameter with the same name.
 */
export function collectScopeVariables(
  scope: ScopeSnapshot | undefined,
): Record<string, EngineValue> {
  if (!scope) return {};
  const chain: ScopeSnapshot[] = [];
  let current: ScopeSnapshot | undefined = scope;
  while (current) {
    chain.push(current);
    current = current.parent;
  }
  const out: Record<string, EngineValue> = {};
  for (const level of [...chain].reverse()) {
    for (const [name, value] of Object.entries(level.variables)) {
      if (!(name in out)) out[name] = value;
    }
  }
  return out;
}

function shortText(value: EngineValue): string {
  const text = displayValue(value);
  return text.length > 18 ? `${text.slice(0, 17)}…` : text;
}

/** Graph derivation for one detected structure, with path-stable node ids. */
export function buildDataGraphData(detected: DetectedStructure): {
  nodes: DataStepNodeType[];
  edges: Edge[];
} {
  const nodes: DataStepNodeType[] = [];
  const edges: Edge[] = [];
  const { variable, kind, value } = detected;

  const pushNode = (
    id: string,
    title: string,
    position: { x: number; y: number },
    extra: Partial<DataStepData> = {},
  ): void => {
    if (nodes.length >= MAX_NODES) return;
    nodes.push({
      id,
      type: "dataStep",
      position,
      data: { label: title, title, kind, path: id, ...extra },
      style: { width: NODE_WIDTHS[kind] },
    });
  };

  const pushEdge = (source: string, target: string, label?: string): void => {
    if (!source || !target) return;
    edges.push({
      id: `e-${source}-${target}`,
      source,
      target,
      label,
      className: "flow-edge-done",
    });
  };

  if (kind === "tree" && isObject(value)) {
    const leafCursor = { next: 0 };
    const walk = (
      nodeValue: EngineValue,
      path: string,
      depth: number,
      parentId: string | undefined,
      edgeLabel: string | undefined,
    ): void => {
      if (nodes.length >= MAX_NODES || depth > MAX_DEPTH) return;
      if (isNull(nodeValue)) {
        const x = leafCursor.next * TREE_X_STEP;
        leafCursor.next += 1;
        pushNode(path, "null", { x, y: depth * TREE_Y_STEP }, { isNull: true });
        if (parentId) pushEdge(parentId, path, edgeLabel);
        return;
      }
      const shape = treeShapeOf(nodeValue, new Set());
      if (!shape || !isObject(nodeValue)) return;
      const start = leafCursor.next;
      walk(
        nodeValue.entries[shape.leftKey] as EngineValue,
        `${path}.left`,
        depth + 1,
        path,
        "L",
      );
      walk(
        nodeValue.entries[shape.rightKey] as EngineValue,
        `${path}.right`,
        depth + 1,
        path,
        "R",
      );
      const centerLeaf = (start + leafCursor.next - 1) / 2;
      pushNode(path, shortText(shape.value), {
        x: centerLeaf * TREE_X_STEP,
        y: depth * TREE_Y_STEP,
      });
      void parentId;
      void edgeLabel;
    };
    // Post-order placement needs parent edges after children exist; rebuild
    // edges from the path ids already encoded in the walk above.
    walk(value, variable, 0, undefined, undefined);
    for (const node of nodes) {
      const dot = node.id.lastIndexOf(".");
      if (dot > 0) {
        const parent = node.id.slice(0, dot);
        const segment = node.id.slice(dot + 1);
        if (nodes.some((n) => n.id === parent)) {
          pushEdge(parent, node.id, segment === "left" ? "L" : "R");
        }
      }
    }
    return { nodes, edges };
  }

  if (kind === "list" && isObject(value)) {
    let current: EngineValue = value;
    let index = 0;
    let previousId: string | undefined;
    const seen = new Set<object>();
    while (
      isObject(current) &&
      !seen.has(current) &&
      nodes.length < MAX_NODES
    ) {
      seen.add(current);
      const valueKey = valueKeyOf(current.entries) ?? "value";
      const id = `${variable}[${index}]`;
      pushNode(id, shortText(current.entries[valueKey] as EngineValue), {
        x: index * LIST_X_STEP,
        y: 0,
      });
      if (previousId) pushEdge(previousId, id, "next");
      previousId = id;
      const next = current.entries.next as EngineValue | undefined;
      if (!next || isNull(next)) break;
      current = next;
      index += 1;
    }
    if (previousId && nodes.length < MAX_NODES) {
      const nullId = `${variable}[${index + 1}]`;
      pushNode(
        nullId,
        "null",
        { x: (index + 1) * LIST_X_STEP, y: 0 },
        { isNull: true },
      );
      pushEdge(previousId, nullId, "next");
    }
    return { nodes, edges };
  }

  if (kind === "array" && value.t === "array") {
    const shown = value.items.slice(0, MAX_NODES);
    shown.forEach((item, index) => {
      pushNode(`${variable}[${index}]`, shortText(item), {
        x: index * ARRAY_X_STEP,
        y: 0,
      });
    });
    return { nodes, edges };
  }

  return { nodes, edges };
}

const NODE_WIDTHS: Record<DetectedKind, number> = {
  tree: 84,
  list: 96,
  array: 76,
};
const TREE_X_STEP = 104;
const TREE_Y_STEP = 92;
const LIST_X_STEP = 132;
const ARRAY_X_STEP = 92;
