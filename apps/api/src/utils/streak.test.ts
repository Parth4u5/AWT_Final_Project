import { describe, expect, it } from "vitest";

import { computeStreaks } from "./streak.js";

describe("computeStreaks", () => {
  it("returns zero streaks for no completion days", () => {
    expect(computeStreaks([], "2026-12-05")).toEqual({
      current: 0,
      longest: 0,
    });
  });

  it("counts a single completion today as a one-day streak", () => {
    expect(computeStreaks(["2026-12-05"], "2026-12-05")).toEqual({
      current: 1,
      longest: 1,
    });
  });

  it("counts consecutive days ending today, ignoring duplicates and order", () => {
    expect(
      computeStreaks(
        ["2026-12-04", "2026-12-05", "2026-12-03", "2026-12-05"],
        "2026-12-05",
      ),
    ).toEqual({ current: 3, longest: 3 });
  });

  it("keeps the current streak alive when the last day was yesterday", () => {
    expect(computeStreaks(["2026-12-03", "2026-12-04"], "2026-12-05")).toEqual({
      current: 2,
      longest: 2,
    });
  });

  it("breaks the current streak after a full missed day but keeps the longest", () => {
    expect(
      computeStreaks(
        ["2026-11-01", "2026-11-02", "2026-11-03", "2026-12-01", "2026-12-02"],
        "2026-12-05",
      ),
    ).toEqual({ current: 0, longest: 3 });
  });

  it("handles month boundaries as consecutive days", () => {
    expect(
      computeStreaks(["2026-11-30", "2026-12-01", "2026-12-02"], "2026-12-02"),
    ).toEqual({ current: 3, longest: 3 });
  });
});
