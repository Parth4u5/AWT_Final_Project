const STORAGE_KEY = "jsflow:anonRuns";

export const RUN_LIMIT = 5;

const storage = (): Storage | null => {
  try {
    return typeof localStorage === "undefined" ? null : localStorage;
  } catch {
    return null;
  }
};

export function runCount(): number {
  const raw = storage()?.getItem(STORAGE_KEY) ?? "0";
  const value = Number.parseInt(raw, 10);
  return Number.isFinite(value) ? Math.min(RUN_LIMIT, Math.max(0, value)) : 0;
}

/** Record one run; returns false once the anonymous limit is reached. */
export function recordRun(): boolean {
  const current = runCount();
  if (current >= RUN_LIMIT) return false;
  storage()?.setItem(STORAGE_KEY, String(current + 1));
  return true;
}

export function resetRuns(): void {
  storage()?.removeItem(STORAGE_KEY);
}
