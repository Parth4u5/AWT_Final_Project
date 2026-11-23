import { describe, expect, it } from "vitest";

import { parse } from "./parser";

describe("engine parser", () => {
  it("reports a syntax error with line and column", () => {
    const result = parse("let x = ;");

    expect(result.errors[0]).toMatchObject({ name: "SyntaxError", line: 1 });
    expect(typeof result.errors[0]?.column).toBe("number");
  });

  it("flags out-of-scope constructs with the engine message", () => {
    const result = parse("class A {}");
    expect(result.errors[0]?.message).toMatch(/not supported/);
  });

  it("flags async functions and generators", () => {
    expect(parse("async function f() {}").errors[0]?.message).toMatch(
      /not supported/,
    );
    expect(parse("function* g() {}").errors[0]?.message).toMatch(
      /not supported/,
    );
  });

  it("accepts a supported program without errors", () => {
    const result = parse("let x = 1; function f(a) { return a + x; }");
    expect(result.errors).toEqual([]);
  });
});
