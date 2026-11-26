import { describe, expect, it } from "vitest";

import { toLegacySteps } from "./adapter";
import { run } from "./interpreter";
import type { SimulateResult } from "./types";

describe("legacy steps adapter", () => {
  it("matches the Phase 1 simulator's shape for a supported program", () => {
    const source = "let x = 1\nx = 2\nconsole.log(x)";
    // These values are the Phase 1 characterization contract for this program.
    const expected: SimulateResult = {
      steps: [
        { line: 1, action: "Set x", variables: { x: 1 } },
        { line: 2, action: "Set x", variables: { x: 2 } },
        { line: 3, action: "Console output", variables: { x: 2 } },
      ],
      logs: ["Line 1: x = 1", "Line 2: x = 2", "Line 3: console.log -> 2"],
    };
    expect(toLegacySteps(run(source))).toEqual(expected);
  });

  it("emits a console step and typed log line", () => {
    const legacy = toLegacySteps(run("console.log(42);"));
    expect(legacy.steps[0]).toMatchObject({ action: "Console output" });
    expect(legacy.logs[0]).toMatch(/Line 1: console.log -> 42/);
  });

  it("returns empty steps and logs for an empty program", () => {
    expect(toLegacySteps(run(""))).toEqual({ steps: [], logs: [] });
  });
});
