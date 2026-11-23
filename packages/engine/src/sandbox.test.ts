import { describe, expect, it } from "vitest";

import { interpret } from "./interpreter";
import { parse } from "./parser";
import { createSandbox, FORBIDDEN_GLOBALS } from "./sandbox";
import type { AstNode } from "./types-internal";

describe("sandbox", () => {
  for (const name of FORBIDDEN_GLOBALS) {
    it(`denies host global ${name}`, () => {
      const { ast } = parse(`console.log(${name});`);
      const ctx = createSandbox();
      const generator = interpret(ast as unknown as AstNode, ctx);
      let step = generator.next();
      while (!step.done) step = generator.next();
      expect(step.value.error?.name).toBe("ReferenceError");
    });
  }

  it("stops an infinite loop with a friendly error", () => {
    const { ast } = parse("while (true) {}");
    const ctx = createSandbox({ maxSteps: 500 });
    const generator = interpret(ast as unknown as AstNode, ctx);
    let step = generator.next();
    while (!step.done) step = generator.next();
    expect(step.value.error?.name).toBe("ExecutionLimitError");
    expect(step.value.error?.message).toMatch(/execution limit/i);
    expect(step.value.stats.steps).toBeLessThanOrEqual(501);
  });

  it("keeps output bounded by the step budget", () => {
    const { ast } = parse("while (true) { console.log(1); }");
    const ctx = createSandbox({ maxSteps: 200 });
    const generator = interpret(ast as unknown as AstNode, ctx);
    let step = generator.next();
    while (!step.done) step = generator.next();
    expect(step.value.output.length).toBeLessThanOrEqual(201);
  });
});
