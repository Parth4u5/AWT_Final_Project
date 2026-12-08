import type { EngineEvent, ScopeSnapshot } from "@jsflow/engine";
import { describe, expect, it } from "vitest";

import { latestScopeAt, scopeAtCursor, stackAt } from "./trace-state";

const fnScope = (variables: ScopeSnapshot["variables"]): ScopeSnapshot => ({
  name: "function",
  variables,
  parent: { name: "global", variables: {} },
});

const frame = (n: number) => ({
  name: "factorial",
  line: 1,
  scope: fnScope({ n: { t: "number", v: n } as never }),
});

const ev = (
  seq: number,
  type: EngineEvent["type"],
  extra: Partial<EngineEvent> = {},
): EngineEvent => ({ seq, line: 1, column: 0, type, action: type, ...extra });

// call(f5) → expr → expr → call(f4) → expr → return(f4) → expr
const events: EngineEvent[] = [
  ev(0, "call", { stack: [frame(5)] }),
  ev(1, "expression"),
  ev(2, "expression"),
  ev(3, "call", { stack: [frame(5), frame(4)] }),
  ev(4, "expression"),
  ev(5, "return", { stack: [frame(5), frame(4)] }),
  ev(6, "expression"),
];

describe("trace-state derivation", () => {
  it("carries the call stack across scopeless expression steps", () => {
    expect(stackAt(events, 1)).toHaveLength(1);
    expect(stackAt(events, 4)).toHaveLength(2);
    expect(stackAt(events, 4)[1]?.name).toBe("factorial");
  });

  it("shows the current frame's parameters during expression steps", () => {
    expect(scopeAtCursor(events, 1)?.variables["n"]).toEqual({
      t: "number",
      v: 5,
    });
    expect(scopeAtCursor(events, 4)?.variables["n"]).toEqual({
      t: "number",
      v: 4,
    });
  });

  it("prefers the newest explicit scope snapshot at or before the cursor", () => {
    const assigned = fnScope({ n: { t: "number", v: 99 } as never });
    const withAssign = [
      ...events.slice(0, 5),
      ev(5, "assign", { scope: assigned }),
      ev(6, "expression"),
    ];
    expect(latestScopeAt(withAssign, 6)).toBe(assigned);
    expect(scopeAtCursor(withAssign, 6)).toBe(assigned);
    // Snapshots after the cursor are not visible yet.
    expect(latestScopeAt(withAssign, 4)).toBeUndefined();
  });

  it("returns empty state before anything has run", () => {
    expect(scopeAtCursor([], 0)).toBeUndefined();
    expect(stackAt([], 0)).toEqual([]);
    expect(scopeAtCursor(events, -1)).toBeUndefined();
  });
});
