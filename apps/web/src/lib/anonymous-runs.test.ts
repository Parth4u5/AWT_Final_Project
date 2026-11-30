import { beforeEach, describe, expect, it } from "vitest";

import { recordRun, resetRuns, RUN_LIMIT, runCount } from "./anonymous-runs";

describe("anonymous run limit", () => {
  beforeEach(() => resetRuns());

  it("allows five runs then blocks", () => {
    for (let index = 0; index < RUN_LIMIT; index += 1) {
      expect(recordRun()).toBe(true);
    }
    expect(recordRun()).toBe(false);
    expect(runCount()).toBe(RUN_LIMIT);
  });

  it("resets on demand", () => {
    recordRun();
    recordRun();
    resetRuns();
    expect(runCount()).toBe(0);
  });
});
