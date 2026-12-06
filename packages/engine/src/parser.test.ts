import { describe, expect, it } from "vitest";

import { parse } from "./parser";

describe("engine parser", () => {
  it("reports a syntax error with line and column", () => {
    const result = parse("let x = ;");

    expect(result.errors[0]).toMatchObject({ name: "SyntaxError", line: 1 });
    expect(typeof result.errors[0]?.column).toBe("number");
  });

  it("flags out-of-scope constructs with the engine message", () => {
    const result = parse("tag`hello`;");
    expect(result.errors[0]?.message).toMatch(/not supported/);
  });

  it("accepts classes and async functions (v2.1) but flags generators", () => {
    expect(parse("class A {}").errors).toEqual([]);
    expect(parse("async function f() { await g; }").errors).toEqual([]);
    expect(parse("function* g() {}").errors[0]?.message).toMatch(
      /not supported/,
    );
  });

  it("accepts a supported program without errors", () => {
    const result = parse("let x = 1; function f(a) { return a + x; }");
    expect(result.errors).toEqual([]);
  });
});
