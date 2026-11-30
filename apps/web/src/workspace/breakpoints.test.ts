import { describe, expect, it } from "vitest";

import { matchingBreakpoint } from "./breakpoints";

describe("breakpoints", () => {
  it("finds a breakpoint matching the current line", () => {
    expect(matchingBreakpoint([1, 3, 5], 3)).toBe(3);
  });

  it("returns null when no breakpoint matches", () => {
    expect(matchingBreakpoint([1, 3], 2)).toBeNull();
  });
});
