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

  it("never counts runs for a signed-in user", () => {
    expect(recordRun(true)).toBe(true);
    expect(recordRun(true)).toBe(true);
    // Far beyond the anonymous limit: still unlimited, counter untouched.
    for (let index = 0; index < RUN_LIMIT + 3; index += 1) {
      expect(recordRun(true)).toBe(true);
    }
    expect(runCount()).toBe(0);
  });

  it("signed-in runs do not consume the anonymous allowance", () => {
    recordRun(true);
    recordRun(true);
    expect(recordRun()).toBe(true);
    expect(runCount()).toBe(1);
  });

  it("resets on demand", () => {
    recordRun();
    recordRun();
    resetRuns();
    expect(runCount()).toBe(0);
  });
});
