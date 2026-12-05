import { describe, expect, it } from "vitest";

import { type EvalContext, evaluateAll } from "./expressions";
import { parse } from "./parser";
import { ScopeChain } from "./scopes";
import { Tracer } from "./tracer";
import type { EngineEvent } from "./types";
import type { AstNode } from "./types-internal";

const expressionOf = (code: string): AstNode => {
  const { ast } = parse(code);
  const program = ast as unknown as {
    program: { body: Array<{ expression: AstNode }> };
  };
  return program.program.body[0]!.expression;
};

const context = (): EvalContext => {
  const events: EngineEvent[] = [];
  return {
    scopes: new ScopeChain(),
    tracer: new Tracer(events),
    events,
    output: [],
    stack: [],
    globals: {},
    call: function* () {
      return { t: "undefined" };
    },
    tick: () => undefined,
  };
};

describe("expression evaluator", () => {
  it("evaluates arithmetic with correct precedence", () => {
    const ctx = context();
    expect(evaluateAll(expressionOf("2 + 3 * 4"), ctx)).toEqual({
      t: "number",
      v: 14,
    });
    expect(evaluateAll(expressionOf("2 ** 3 ** 2"), ctx)).toEqual({
      t: "number",
      v: 512,
    });
  });

  it("handles optional chaining and nullish coalescing", () => {
    const ctx = context();
    expect(evaluateAll(expressionOf("undefined?.x"), ctx)).toEqual({
      t: "undefined",
    });
    expect(evaluateAll(expressionOf("null?.x"), ctx)).toEqual({
      t: "undefined",
    });
    expect(evaluateAll(expressionOf("null ?? 5"), ctx)).toEqual({
      t: "number",
      v: 5,
    });
    expect(evaluateAll(expressionOf("0 ?? 5"), ctx)).toEqual({
      t: "number",
      v: 0,
    });
  });

  it("interpolates template literals", () => {
    expect(evaluateAll(expressionOf("`a${1 + 2}b`"), context())).toEqual({
      t: "string",
      v: "a3b",
    });
  });

  it("builds arrays and objects with member access", () => {
    const ctx = context();
    expect(evaluateAll(expressionOf("[1, 'a']"), ctx)).toEqual({
      t: "array",
      items: [
        { t: "number", v: 1 },
        { t: "string", v: "a" },
      ],
    });
    const obj = evaluateAll(expressionOf("({a: 1, b: 2})"), ctx);
    expect(obj).toMatchObject({
      t: "object",
      entries: { a: { t: "number", v: 1 } },
    });
  });

  it("indexes arrays and strings by computed keys", () => {
    expect(evaluateAll(expressionOf("[10, 20, 30][1]"), context())).toEqual({
      t: "number",
      v: 20,
    });
    expect(evaluateAll(expressionOf('"abc"[1]'), context())).toEqual({
      t: "string",
      v: "b",
    });
    expect(evaluateAll(expressionOf("[10, 20][5]"), context())).toEqual({
      t: "undefined",
    });
  });

  it("supports typeof", () => {
    expect(evaluateAll(expressionOf("typeof 42"), context())).toEqual({
      t: "string",
      v: "number",
    });
  });
});
