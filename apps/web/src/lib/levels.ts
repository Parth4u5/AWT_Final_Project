/**
 * XP level derivation.
 *
 * The build list (Phase 5, task 5.5) requires levels derived from XP but
 * never pinned a formula, so this is the documented house formula:
 * thresholds grow quadratically — level N starts at 100 × (N−1)² XP
 * (L1 = 0, L2 = 100, L3 = 400, L11 = 10,000). Levels are always derived
 * from the stored XP total, never stored separately, so they can never
 * drift from the stats the server owns.
 */
export interface XpLevel {
  level: number;
  /** XP earned inside the current level. */
  xpIntoLevel: number;
  /** XP span of the current level (into + to-next). */
  xpForNextLevel: number;
  /** XP still needed to reach the next level. */
  xpToNextLevel: number;
  /** Progress through the current level, 0..1. */
  progress: number;
}

export function xpForLevel(level: number): number {
  const normalized = Math.max(1, Math.floor(level));
  return 100 * (normalized - 1) * (normalized - 1);
}

export function levelForXp(xp: number): XpLevel {
  const safeXp = Number.isFinite(xp) ? Math.max(0, Math.floor(xp)) : 0;
  const level = 1 + Math.floor(Math.sqrt(safeXp / 100));
  const base = xpForLevel(level);
  const next = xpForLevel(level + 1);
  const xpIntoLevel = safeXp - base;
  const xpForNextLevel = next - base;
  return {
    level,
    xpIntoLevel,
    xpForNextLevel,
    xpToNextLevel: xpForNextLevel - xpIntoLevel,
    progress: xpForNextLevel > 0 ? xpIntoLevel / xpForNextLevel : 1,
  };
}
