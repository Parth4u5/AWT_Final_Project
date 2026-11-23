import { describe, expect, it } from "vitest";

import { createContext, interpret, run } from "./interpreter";
import { parse } from "./parser";
import type { AstNode } from "./types-internal";

describe("generator interpreter", () => {
  it("evaluates recursive functions with a call stack", () => {
    const result = run(`
      function factorial(n) {
        if (n <= 1) return 1;
        return n * factorial(n - 1);
      }
      let answer = factorial(5);
    `);

    expect(result.error).toBeUndefined();
    expect(result.globals["answer"]).toEqual({ t: "number", v: 120 });
    expect(
      result.events.some(
        (event) => event.type === "call" && event.name === "factorial",
      ),
    ).toBe(true);
    expect(result.events.some((event) => event.type === "return")).toBe(true);
  });

  it("captures closures", () => {
    const result = run(`
      function makeCounter() {
        let count = 0;
        return function () { count++; return count; };
      }
      const next = makeCounter();
      let a = next();
      let b = next();
    `);

    expect(result.error).toBeUndefined();
    expect(result.globals["a"]).toEqual({ t: "number", v: 1 });
    expect(result.globals["b"]).toEqual({ t: "number", v: 2 });
  });

  it("can pause and resume at event boundaries", () => {
    const { ast } = parse("let x = 1; let y = 2;");
    const ctx = createContext();
    const generator = interpret(ast as unknown as AstNode, ctx);

    const first = generator.next();
    expect(first.done).toBe(false);
    expect(() => ctx.scopes.lookup("y", 1)).toThrow(/not defined/);

    let step = first;
    while (!step.done) step = generator.next();
    expect(step.value.globals["x"]).toEqual({ t: "number", v: 1 });
    expect(step.value.globals["y"]).toEqual({ t: "number", v: 2 });
  });

  it("records a friendly error for invalid programs", () => {
    const result = run("throw new Error('boom');");
    expect(result.error).toBeDefined();
    expect(result.events.some((event) => event.type === "error")).toBe(true);
  });
});
