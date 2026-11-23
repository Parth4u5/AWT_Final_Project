import { describe, expect, it } from "vitest";

import { Tracer } from "./tracer";

describe("tracer", () => {
  it("numbers events sequentially from zero", () => {
    const tracer = new Tracer();
    const first = tracer.emit({
      type: "log",
      line: 1,
      column: 0,
      action: "console.log",
    });
    const second = tracer.emit({
      type: "assign",
      line: 2,
      column: 0,
      action: "Set x",
    });

    expect(first.seq).toBe(0);
    expect(second.seq).toBe(1);
    expect(tracer.peek()).toBe(2);
  });

  it("resets the sequence", () => {
    const tracer = new Tracer();
    tracer.emit({ type: "log", line: 1, column: 0, action: "x" });
    tracer.reset();
    expect(
      tracer.emit({ type: "log", line: 1, column: 0, action: "y" }).seq,
    ).toBe(0);
  });
});
