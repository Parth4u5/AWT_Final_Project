import { describe, expect, it } from "vitest";

import { engineCompletions, engineDiagnostics } from "./engine-lint";

describe("engine-aware editor helpers", () => {
  it("flags out-of-scope constructs with the engine message", () => {
    const diagnostics = engineDiagnostics("function* g() {}");

    expect(diagnostics).toHaveLength(1);
    expect(diagnostics[0]?.message).toMatch(/not supported by the engine/);
  });

  it("accepts classes and async functions (v2.1)", () => {
    expect(engineDiagnostics("class A {}\nasync function f() {}")).toEqual([]);
  });

  it("accepts supported code without diagnostics", () => {
    expect(
      engineDiagnostics("let x = 1; for (let i = 0; i < 2; i++) {}"),
    ).toEqual([]);
  });

  it("only suggests builtins the sandbox can run", () => {
    const labels = engineCompletions().map((completion) => completion.label);
    expect(labels).toContain("console");
    expect(labels).toContain("Math");
    expect(labels).not.toContain("async");
    expect(labels).not.toContain("class");
  });
});
