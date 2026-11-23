import { describe, expect, it } from "vitest";

import { toLegacySteps } from "./adapter";
import { run } from "./interpreter";

describe("legacy steps adapter", () => {
  it("produces the {steps, logs} shape the Phase 1 UI consumes", () => {
    const result = run("let x = 1\nx = 2\nconsole.log(x)");
    const legacy = toLegacySteps(result);

    expect(legacy.steps.length).toBeGreaterThan(0);
    expect(legacy.steps[0]).toMatchObject({ line: 1, action: "Set x" });
    expect(legacy.logs).toEqual([expect.stringContaining("console.log -> 2")]);
  });

  it("returns empty steps and logs for an empty program", () => {
    expect(toLegacySteps(run(""))).toEqual({ steps: [], logs: [] });
  });
});
