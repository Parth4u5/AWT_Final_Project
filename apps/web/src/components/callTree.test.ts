import type { EngineEvent } from "@jsflow/engine";
import { describe, expect, it } from "vitest";

import { buildCallTreeData, describeCallTree } from "./callTree";

const ev = (
  seq: number,
  type: EngineEvent["type"],
  action: string,
  extra: Partial<EngineEvent> = {},
): EngineEvent => ({ seq, line: 1, column: 0, type, action, ...extra });

const call = (seq: number, name: string) =>
  ev(seq, "call", `Call ${name}`, { name });
const ret = (seq: number, name: string, v: number) =>
  ev(seq, "return", `Return from ${name}`, {
    name,
    value: { t: "number", v },
  });

interface CallData {
  label?: unknown;
  title?: string;
  detail?: string | undefined;
  returnedDetail?: string | undefined;
  state?: string;
  depth?: number;
}
const data = (node: { data: unknown }): CallData => node.data as CallData;

describe("buildCallTreeData", () => {
  it("builds a nested chain for recursive calls", () => {
    const events = [
      call(0, "factorial"),
      call(1, "factorial"),
      call(2, "factorial"),
      ret(3, "factorial", 1),
      ret(4, "factorial", 2),
      ret(5, "factorial", 24),
    ];
    const { nodes, edges } = buildCallTreeData(events, 1);

    // Program root + 3 calls.
    expect(nodes).toHaveLength(4);
    const byId = new Map(nodes.map((n) => [n.id, n]));
    expect(byId.get("call-1")?.position.y).toBeGreaterThan(
      byId.get("call-0")?.position.y ?? 0,
    );
    expect(byId.get("call-2")?.position.y).toBeGreaterThan(
      byId.get("call-1")?.position.y ?? 0,
    );
    // Chain layout: each nesting level staircases right so the recursion
    // reads as a tree depth, not a vertical line.
    expect(byId.get("call-1")?.position.x).toBeGreaterThan(
      byId.get("call-0")?.position.x ?? 0,
    );
    expect(byId.get("call-2")?.position.x).toBeGreaterThan(
      byId.get("call-1")?.position.x ?? 0,
    );
    expect(
      edges.some((e) => e.source === "call-0" && e.target === "call-1"),
    ).toBe(true);
    expect(
      edges.some((e) => e.source === "call-1" && e.target === "call-2"),
    ).toBe(true);
    // Return detail appears only once playback passes the return step.
    const finished = buildCallTreeData(events, 5);
    const doneById = new Map(finished.nodes.map((n) => [n.id, n]));
    expect(
      data(doneById.get("call-2") as { data: unknown }).returnedDetail,
    ).toContain("returned 1");
  });

  it("shows each call's arguments so every pass looks different", () => {
    const subsetsCall = (seq: number, i: number, cur: number[]): EngineEvent =>
      ev(seq, "call", "Call subsets", {
        name: "subsets",
        params: ["arr", "i", "cur", "out"],
        args: [
          {
            t: "array",
            items: [
              { t: "number", v: 1 },
              { t: "number", v: 2 },
            ],
          },
          { t: "number", v: i },
          { t: "array", items: cur.map((v) => ({ t: "number" as const, v })) },
          { t: "array", items: [] },
        ],
      });
    const events = [
      subsetsCall(0, 0, []),
      subsetsCall(1, 1, [1]),
      ret(2, "subsets", 0),
      ret(3, "subsets", 0),
    ];
    const { nodes } = buildCallTreeData(events, 1);
    const byId = new Map(nodes.map((n) => [n.id, n]));
    expect(data(byId.get("call-0") as { data: unknown }).detail).toContain(
      "i=0",
    );
    expect(data(byId.get("call-0") as { data: unknown }).detail).toContain(
      "cur=[]",
    );
    expect(data(byId.get("call-1") as { data: unknown }).detail).toContain(
      "i=1",
    );
    expect(data(byId.get("call-1") as { data: unknown }).detail).toContain(
      "cur=[1]",
    );
  });

  it("marks running path, active node and upcoming calls by cursor", () => {
    const events = [
      call(0, "solve"),
      call(1, "tryLeft"),
      ret(2, "tryLeft", 7),
      call(3, "tryRight"),
      ret(4, "tryRight", 9),
      ret(5, "solve", 9),
    ];
    const { nodes } = buildCallTreeData(events, 1);
    const byId = new Map(nodes.map((n) => [n.id, n]));

    expect(data(byId.get("call-0") as { data: unknown }).state).toBe("running");
    expect(data(byId.get("call-1") as { data: unknown }).state).toBe("active");
    expect(data(byId.get("call-3") as { data: unknown }).state).toBe(
      "upcoming",
    );
    // Siblings sit side by side under the same parent.
    expect(byId.get("call-1")?.position.x).toBeLessThan(
      byId.get("call-3")?.position.x ?? 0,
    );
  });

  it("marks returned calls done after their return step", () => {
    const events = [call(0, "f"), call(1, "g"), ret(2, "g", 3), ret(3, "f", 3)];
    const { nodes } = buildCallTreeData(events, 3);
    const byId = new Map(nodes.map((n) => [n.id, n]));
    expect(data(byId.get("call-0") as { data: unknown }).state).toBe("done");
    expect(data(byId.get("call-1") as { data: unknown }).state).toBe("done");
  });

  it("survives unbalanced returns and empty traces", () => {
    expect(buildCallTreeData([], 0).nodes).toHaveLength(1);
    const { nodes } = buildCallTreeData([ret(0, "ghost", 1)], 0);
    expect(nodes).toHaveLength(1);
  });
});

describe("describeCallTree", () => {
  it("detects recursion and depth", () => {
    const events = [call(0, "f"), call(1, "f"), ret(2, "f", 1), ret(3, "f", 1)];
    expect(describeCallTree(events)).toMatchObject({
      calls: 2,
      maxDepth: 2,
      hasRecursion: true,
    });
  });

  it("does not flag plain call chains", () => {
    const events = [
      call(0, "a"),
      call(1, "b"),
      ret(2, "b", 1),
      ret(3, "a", 1),
      call(4, "b"),
      ret(5, "b", 2),
    ];
    expect(describeCallTree(events).hasRecursion).toBe(false);
    expect(describeCallTree(events).calls).toBe(3);
  });
});
