import type { EngineEvent, EngineValue } from "@jsflow/engine";
import type { Edge, Node } from "@xyflow/react";

import { displayValue } from "./value-display";

export const CALL_NODE_WIDTH = 198;
const X_SLOT = CALL_NODE_WIDTH + 24;
const Y_STEP = 92;
/** Rightward shift per nesting level: a linear recursion (factorial) then
 * staircases down-right instead of collapsing into a vertical line. */
const DEPTH_DIAGONAL = 38;
const MAX_RENDERED_CALLS = 400;

export type CallTreeState = "active" | "running" | "done" | "upcoming";

export interface CallStepData {
  label: string;
  title: string;
  detail?: string | undefined;
  returnedDetail?: string | undefined;
  tip: string;
  line: number;
  depth: number;
  state: CallTreeState;
  isRoot?: boolean | undefined;
  [key: string]: unknown;
}

export type CallTreeNodeType = Node<CallStepData, "callStep">;

export interface CallTreeSummary {
  calls: number;
  maxDepth: number;
  hasRecursion: boolean;
}

interface CallRecord {
  id: string;
  name: string;
  line: number;
  callSeq: number;
  argsDetail?: string | undefined;
  returnSeq?: number | undefined;
  returnDetail?: string | undefined;
  children: CallRecord[];
  depth: number;
}

function shortValue(value: EngineValue): string {
  const text = displayValue(value);
  return text.length > 16 ? `${text.slice(0, 15)}…` : text;
}

/** `i=1, cur=[1]` style summary so each pass of a call reads differently. */
function argsDetailOf(event: EngineEvent): string | undefined {
  const args = event.args ?? [];
  if (args.length === 0) return undefined;
  const params = event.params ?? [];
  const parts = args.slice(0, 4).map((arg, index) => {
    const text = shortValue(arg);
    const param = params[index];
    return param ? `${param}=${text}` : text;
  });
  return parts.join(", ");
}

function callName(event: EngineEvent): string {
  return event.name ?? event.action.replace(/^Call\s+/, "") ?? "call";
}

/** Walk the trace once, nesting calls under their caller. Returns recur too. */
function collectCalls(events: EngineEvent[]): CallRecord[] {
  const roots: CallRecord[] = [];
  const stack: CallRecord[] = [];
  for (const event of events) {
    if (event.type === "call") {
      const record: CallRecord = {
        id: `call-${event.seq}`,
        name: callName(event),
        line: event.line,
        callSeq: event.seq,
        argsDetail: argsDetailOf(event),
        children: [],
        depth: stack.length,
      };
      const parent = stack[stack.length - 1];
      if (parent) parent.children.push(record);
      else roots.push(record);
      stack.push(record);
    } else if (event.type === "return" && stack.length > 0) {
      const finished = stack.pop() as CallRecord;
      finished.returnSeq = event.seq;
      finished.returnDetail =
        event.value && event.value.t !== "undefined"
          ? displayValue(event.value)
          : undefined;
    }
  }
  return roots;
}

/** Summary used for the smart suggestion chip and panel hints. */
export function describeCallTree(events: EngineEvent[]): CallTreeSummary {
  const roots = collectCalls(events);
  let calls = 0;
  let maxDepth = 0;
  let hasRecursion = false;
  const visit = (node: CallRecord, ancestors: string[]): void => {
    calls += 1;
    maxDepth = Math.max(maxDepth, node.depth + 1);
    if (ancestors.includes(node.name)) hasRecursion = true;
    for (const child of node.children) visit(child, [...ancestors, node.name]);
  };
  for (const root of roots) visit(root, []);
  return { calls, maxDepth, hasRecursion };
}

function leafSpan(node: CallRecord): number {
  if (node.children.length === 0) return 1;
  return node.children.reduce((sum, child) => sum + leafSpan(child), 0);
}

function stateFor(record: CallRecord, cursor: number): CallTreeState {
  if (record.callSeq > cursor) return "upcoming";
  if (record.returnSeq !== undefined && record.returnSeq <= cursor)
    return "done";
  return "running";
}

/**
 * Pure derivation of the call/state-space tree from a trace. The synthetic
 * "Program" root keeps multiple top-level calls in one tidy tree. Layout:
 * x by subtree leaf span, y by depth.
 */
export function buildCallTreeData(
  events: EngineEvent[],
  cursor: number,
): { nodes: CallTreeNodeType[]; edges: Edge[] } {
  const roots = collectCalls(events).slice(0, MAX_RENDERED_CALLS);
  const nodes: CallTreeNodeType[] = [];
  const edges: Edge[] = [];

  const totalLeaves = Math.max(
    1,
    roots.reduce((s, r) => s + leafSpan(r), 0),
  );

  // The synthetic root spans the whole forest.
  nodes.push({
    id: "program",
    type: "callStep",
    position: { x: ((totalLeaves - 1) * X_SLOT) / 2, y: 0 },
    data: {
      label: "Program",
      title: "Program",
      tip: "Every call your code makes hangs from here, in a tree.",
      line: 1,
      depth: 0,
      state: events.length === 0 ? "upcoming" : "running",
      isRoot: true,
    },
    style: { width: CALL_NODE_WIDTH },
    className: events.length === 0 ? "flow-node-upcoming" : "",
  });

  const place = (
    record: CallRecord,
    parentId: string,
    leafCursor: { next: number },
  ): void => {
    const y = (record.depth + 1) * Y_STEP;
    let x = 0;
    if (record.children.length > 0) {
      const start = leafCursor.next;
      for (const child of record.children) place(child, record.id, leafCursor);
      x = ((start + leafCursor.next - 1) / 2) * X_SLOT;
    } else {
      x = leafCursor.next * X_SLOT;
      leafCursor.next += 1;
    }
    const state = stateFor(record, cursor);
    const returned =
      record.returnSeq !== undefined && record.returnSeq <= cursor;
    nodes.push({
      id: record.id,
      type: "callStep",
      position: { x: x + (record.depth + 1) * DEPTH_DIAGONAL, y },
      data: {
        label: `${record.name}()`,
        title: `${record.name}()`,
        detail: record.argsDetail,
        returnedDetail: returned
          ? record.returnDetail
            ? `returned ${record.returnDetail}`
            : "returned"
          : undefined,
        tip: returned
          ? "Finished — the returned value flows back to its caller."
          : state === "active" || state === "running"
            ? "Currently on the call stack — anything called from here nests below it."
            : "Not reached yet at this step.",
        line: record.line,
        depth: record.depth + 1,
        state,
      },
      style: { width: CALL_NODE_WIDTH },
      className:
        state === "done"
          ? "flow-node-done"
          : state === "upcoming"
            ? "flow-node-upcoming"
            : "",
    });
    edges.push({
      id: `e-${parentId}-${record.id}`,
      source: parentId,
      target: record.id,
      animated: state === "active",
      className:
        state === "active" || state === "running"
          ? "flow-edge-active"
          : state === "done"
            ? "flow-edge-done"
            : "flow-edge-upcoming",
      style:
        state === "upcoming"
          ? { strokeDasharray: "5 5", opacity: 0.55 }
          : undefined,
    });
  };

  const leafCursor = { next: 0 };
  for (const root of roots) place(root, "program", leafCursor);

  // The deepest open call at the cursor is the active one (nodes are
  // placed post-order, so pick by depth rather than array position).
  const open = nodes.filter((n) => {
    const d = n.data as CallStepData;
    return d.state === "running" && !d.isRoot;
  });
  const active = open.reduce<CallTreeNodeType | undefined>(
    (best, node) =>
      !best ||
      (node.data as CallStepData).depth >= (best.data as CallStepData).depth
        ? node
        : best,
    undefined,
  );
  if (active) {
    (active.data as CallStepData).state = "active";
    active.className = `${active.className ?? ""} flow-node-active`.trim();
  }

  return { nodes, edges };
}
