import { describe, expect, it } from "vitest";

import { levelForXp, xpForLevel } from "./levels.js";

describe("xpForLevel", () => {
  it("starts every level at 100 × (level−1)² XP", () => {
    expect(xpForLevel(1)).toBe(0);
    expect(xpForLevel(2)).toBe(100);
    expect(xpForLevel(3)).toBe(400);
    expect(xpForLevel(11)).toBe(10_000);
  });
});

describe("levelForXp", () => {
  it("maps XP totals to levels and progress", () => {
    expect(levelForXp(0)).toEqual({
      level: 1,
      xpIntoLevel: 0,
      xpForNextLevel: 100,
      xpToNextLevel: 100,
      progress: 0,
    });
    expect(levelForXp(99).level).toBe(1);
    expect(levelForXp(99).progress).toBeCloseTo(0.99);
    expect(levelForXp(100).level).toBe(2);
    expect(levelForXp(400).level).toBe(3);
    expect(levelForXp(10_000).level).toBe(11);
  });

  it("clamps negative and non-finite input to level 1", () => {
    expect(levelForXp(-50).level).toBe(1);
    expect(levelForXp(Number.NaN).level).toBe(1);
  });
});
