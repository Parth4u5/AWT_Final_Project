import { describe, expect, it } from "vitest";

import type { EvalContext } from "./expressions";
import { parse } from "./parser";
import { ScopeChain } from "./scopes";
import { execute } from "./statements";
import { Tracer } from "./tracer";
import type { EngineEvent } from "./types";
import type { AstNode } from "./types-internal";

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

const programOf = (code: string): AstNode => {
  const { ast } = parse(code);
  return ast as unknown as AstNode;
};

const run = (code: string, ctx: EvalContext) => {
  const generator = execute(programOf(code), ctx);
  let step = generator.next();
  while (!step.done) step = generator.next();
  return step.value;
};

describe("statement executor", () => {
  it("executes if/else with a branch event for the taken path", () => {
    const ctx = context();
    expect(run("let x = 0; if (true) { x = 1; } else { x = 2; }", ctx)).toEqual(
      { type: "normal" },
    );
    expect(ctx.scopes.lookup("x", 1)).toEqual({ t: "number", v: 1 });
    expect(ctx.tracer.peek()).toBeGreaterThan(0);
  });

  it("runs a for loop with compound assignment", () => {
    const ctx = context();
    run("let sum = 0; for (let i = 0; i < 3; i++) { sum += i; }", ctx);
    expect(ctx.scopes.lookup("sum", 1)).toEqual({ t: "number", v: 3 });
  });

  it("stops a while loop on break", () => {
    const ctx = context();
    run("let n = 0; while (true) { n++; if (n === 3) { break; } }", ctx);
    expect(ctx.scopes.lookup("n", 1)).toEqual({ t: "number", v: 3 });
  });

  it("iterates with for...of", () => {
    const ctx = context();
    run("let total = 0; for (const n of [1, 2, 3]) { total += n; }", ctx);
    expect(ctx.scopes.lookup("total", 1)).toEqual({ t: "number", v: 6 });
  });

  it("runs catch and finally in order", () => {
    const ctx = context();
    run(
      "let order = ''; try { throw 1; } catch (e) { order += 'c'; } finally { order += 'f'; }",
      ctx,
    );
    expect(ctx.scopes.lookup("order", 1)).toEqual({ t: "string", v: "cf" });
  });
});
