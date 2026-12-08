import type { EngineValue, ScopeSnapshot } from "@jsflow/engine";
import { describe, expect, it } from "vitest";

import {
  buildDataGraphData,
  collectScopeVariables,
  detectStructures,
} from "./structure";

const num = (v: number): EngineValue => ({ t: "number", v });
const obj = (entries: Record<string, EngineValue>): EngineValue => ({
  t: "object",
  entries,
  proto: "Object",
});
const treeNode = (
  v: number,
  left: EngineValue | null = null,
  right: EngineValue | null = null,
): EngineValue =>
  obj({
    value: num(v),
    left: left ?? { t: "null" },
    right: right ?? { t: "null" },
  });
const bst: EngineValue = treeNode(
  10,
  treeNode(5, treeNode(3), treeNode(7)),
  treeNode(15),
);

interface DataNodeData {
  label?: unknown;
  title?: string;
  isNull?: boolean;
}
const titles = (nodes: Array<{ data: unknown }>) =>
  nodes.map((n) => (n.data as DataNodeData).title);

describe("detectStructures", () => {
  it("detects a binary tree and orders it before arrays", () => {
    const vars = {
      arr: { t: "array", items: [num(1), num(2)] } as EngineValue,
      root: bst,
      count: num(3),
    };
    const detected = detectStructures(vars);
    expect(detected[0]).toMatchObject({ variable: "root", kind: "tree" });
    expect(detected.map((d) => d.kind)).toContain("array");
  });

  it("detects a linked list via next pointers", () => {
    const vars = {
      head: obj({
        value: num(1),
        next: obj({
          value: num(2),
          next: obj({ value: num(3), next: { t: "null" } }),
        }),
      }),
    };
    expect(detectStructures(vars)).toEqual([
      expect.objectContaining({ variable: "head", kind: "list" }),
    ]);
  });

  it("ignores plain values and ordinary objects", () => {
    const vars = {
      n: num(5),
      point: obj({ x: num(1), y: num(2) }),
      name: { t: "string", v: "hi" } as EngineValue,
    };
    expect(detectStructures(vars)).toEqual([]);
  });

  it("terminates on cyclic values instead of hanging", () => {
    const cyclic = obj({
      value: num(1),
      left: { t: "null" },
      right: { t: "null" },
    });
    const cyclicEntries = (cyclic as { entries: Record<string, EngineValue> })
      .entries;
    cyclicEntries.left = cyclic;
    const vars = { root: cyclic };
    expect(detectStructures(vars)).toEqual([]);
  });
});

describe("buildDataGraphData", () => {
  it("lays out a BST as a tidy tree with L/R edges and null leaves", () => {
    const { nodes, edges } = buildDataGraphData({
      variable: "root",
      kind: "tree",
      value: bst,
    });
    expect(titles(nodes)).toContain("10");
    expect(titles(nodes).filter((t) => t === "null").length).toBeGreaterThan(0);
    const byLabel = new Map(
      nodes.map((n) => [(n.data as DataNodeData).title, n]),
    );
    const root = byLabel.get("10") as { position: { x: number; y: number } };
    const five = byLabel.get("5") as { position: { x: number; y: number } };
    const fifteen = byLabel.get("15") as { position: { x: number; y: number } };
    expect(five.position.y).toBeGreaterThan(root.position.y);
    expect(five.position.x).toBeLessThan(root.position.x);
    expect(fifteen.position.x).toBeGreaterThan(root.position.x);
    expect(edges.map((e) => e.label)).toContain("L");
    expect(edges.map((e) => e.label)).toContain("R");
  });

  it("lays out a linked list horizontally in order", () => {
    const head = obj({
      value: num(1),
      next: obj({
        value: num(2),
        next: obj({ value: num(3), next: { t: "null" } }),
      }),
    });
    const { nodes, edges } = buildDataGraphData({
      variable: "head",
      kind: "list",
      value: head,
    });
    const byLabel = new Map(
      nodes.map((n) => [(n.data as DataNodeData).title, n]),
    );
    const one = byLabel.get("1") as { position: { x: number } };
    const three = byLabel.get("3") as { position: { x: number } };
    expect(three.position.x).toBeGreaterThan(one.position.x);
    expect(edges.every((e) => e.label === "next")).toBe(true);
  });

  it("lays out an array as ordered cells", () => {
    const { nodes } = buildDataGraphData({
      variable: "arr",
      kind: "array",
      value: { t: "array", items: [num(7), num(8)] },
    });
    expect(titles(nodes)).toEqual(["7", "8"]);
  });
});

describe("collectScopeVariables", () => {
  it("prefers the outermost (global) binding on name collisions", () => {
    const globalTree = treeNode(99);
    const inner: ScopeSnapshot = {
      name: "insert",
      variables: { root: treeNode(1), v: num(5) },
      parent: { name: "global", variables: { root: globalTree } },
    };
    const vars = collectScopeVariables(inner);
    expect(vars.root).toBe(globalTree);
    expect(vars.v).toEqual(num(5));
  });
});
