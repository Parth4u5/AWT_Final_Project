import { beforeEach, describe, expect, it } from "vitest";

import {
  createRateLimitStoreClass,
  type RateLimitStore,
  type RateLimitStoreResult,
  resetMemoryRateLimits,
} from "./rateLimitStore.js";

function incr(
  store: RateLimitStore,
  key: string,
): Promise<RateLimitStoreResult> {
  return new Promise((resolve, reject) => {
    store.incr(key, (error, result) => {
      if (error) reject(error);
      else resolve(result as RateLimitStoreResult);
    });
  });
}

describe("shared rate-limit store child()", () => {
  const StoreClass = createRateLimitStoreClass({ timeWindowMs: 60_000 });

  beforeEach(() => {
    resetMemoryRateLimits();
  });

  it("honors the merged per-route timeWindow (not the root 60s)", async () => {
    const root = new StoreClass();
    const child = root.child({
      timeWindow: 86_400_000,
      routeInfo: { prefix: "/api/tutor", path: "/explain" },
    });
    const result = await incr(child, "user-1");
    expect(result.current).toBe(1);
    expect(result.ttl).toBe(86_400_000);
  });

  it("isolates buckets per route prefix+path", async () => {
    const root = new StoreClass();
    const tutor = root.child({
      timeWindow: 86_400_000,
      routeInfo: { prefix: "/api/tutor", path: "/explain" },
    });
    const auth = root.child({
      timeWindow: 900_000,
      routeInfo: { prefix: "/api/auth", path: "/login" },
    });

    expect((await incr(tutor, "same-key")).current).toBe(1);
    expect((await incr(auth, "same-key")).current).toBe(1);
    expect((await incr(tutor, "same-key")).current).toBe(2);
  });

  it("falls back to the root window for global (empty routeInfo) params", async () => {
    const root = new StoreClass();
    const globalChild = root.child({ timeWindow: 60_000, routeInfo: {} });
    const result = await incr(globalChild, "anyone");
    expect(result.ttl).toBe(60_000);
  });
});
