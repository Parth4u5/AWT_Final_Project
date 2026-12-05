import type { RouteOptions } from "fastify";

export interface RateLimitStoreResult {
  current: number;
  ttl: number;
}

/**
 * What @fastify/rate-limit actually passes to `store.child(...)`: the merged
 * global+route params (including the effective `timeWindow`) plus the raw
 * route options under `routeInfo`. Reading `config.rateLimit` instead misses
 * the per-route window entirely (it falls back to the root 60s).
 */
export interface RateLimitChildParams {
  timeWindow?: number;
  routeInfo?: { prefix?: string; path?: string; url?: string };
  config?: RouteOptions["config"];
}

export interface RateLimitStore {
  incr(
    key: string,
    callback: (error: Error | null, result?: RateLimitStoreResult) => void,
  ): void;
  child(routeOptions: RateLimitChildParams): RateLimitStore;
}

function resolveChildConfig(
  base: SharedRateLimitConfig,
  merged: RateLimitChildParams,
): SharedRateLimitConfig {
  const routeWindow =
    merged.config?.rateLimit &&
    typeof merged.config.rateLimit === "object" &&
    typeof merged.config.rateLimit.timeWindow === "number"
      ? merged.config.rateLimit.timeWindow
      : undefined;
  const timeWindowMs =
    typeof merged.timeWindow === "number"
      ? merged.timeWindow
      : (routeWindow ?? base.timeWindowMs);

  const routePath =
    typeof merged.routeInfo?.path === "string"
      ? merged.routeInfo.path
      : typeof merged.routeInfo?.url === "string"
        ? merged.routeInfo.url
        : "";
  const routePrefix =
    typeof merged.routeInfo?.prefix === "string" ? merged.routeInfo.prefix : "";

  return { ...base, timeWindowMs, prefix: `${routePrefix}${routePath}` };
}

interface MemoryBucket {
  count: number;
  expiresAt: number;
}

const memoryBuckets = new Map<string, MemoryBucket>();

export function resetMemoryRateLimits(): void {
  memoryBuckets.clear();
}

function incrMemory(
  key: string,
  timeWindowMs: number,
  callback: (error: Error | null, result?: RateLimitStoreResult) => void,
): void {
  const now = Date.now();
  const existing = memoryBuckets.get(key);
  if (!existing || existing.expiresAt <= now) {
    memoryBuckets.set(key, { count: 1, expiresAt: now + timeWindowMs });
    callback(null, { current: 1, ttl: timeWindowMs });
    return;
  }

  existing.count += 1;
  callback(null, {
    current: existing.count,
    ttl: Math.max(1, existing.expiresAt - now),
  });
}

async function incrUpstashRest(
  url: string,
  token: string,
  key: string,
  timeWindowMs: number,
): Promise<RateLimitStoreResult> {
  const namespacedKey = `jsflow:rl:${key}`;
  const response = await fetch(`${url.replace(/\/$/, "")}/pipeline`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify([
      ["INCR", namespacedKey],
      ["PTTL", namespacedKey],
    ]),
  });

  if (!response.ok) {
    throw new Error(`Upstash rate-limit error (${response.status})`);
  }

  const data = (await response.json()) as Array<{ result?: number }>;
  const current = Number(data[0]?.result ?? 1);
  let ttl = Number(data[1]?.result ?? -1);

  if (current === 1 || ttl < 0) {
    await fetch(`${url.replace(/\/$/, "")}/pipeline`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify([["PEXPIRE", namespacedKey, timeWindowMs]]),
    });
    ttl = timeWindowMs;
  }

  return { current, ttl: Math.max(1, ttl) };
}

export interface SharedRateLimitConfig {
  redisUrl?: string;
  redisToken?: string;
  timeWindowMs: number;
  prefix?: string;
}

export function createRateLimitStoreClass(config: SharedRateLimitConfig) {
  return class SharedRateLimitStore implements RateLimitStore {
    private readonly timeWindowMs: number;
    private readonly prefix: string;

    constructor(options?: { timeWindow?: number }) {
      this.timeWindowMs = options?.timeWindow ?? config.timeWindowMs;
      this.prefix = config.prefix ?? "";
    }

    incr(
      key: string,
      callback: (error: Error | null, result?: RateLimitStoreResult) => void,
    ): void {
      const fullKey = this.prefix ? `${this.prefix}:${key}` : key;
      if (
        config.redisUrl &&
        config.redisUrl.startsWith("https://") &&
        config.redisToken
      ) {
        incrUpstashRest(
          config.redisUrl,
          config.redisToken,
          fullKey,
          this.timeWindowMs,
        )
          .then((result) => callback(null, result))
          .catch((error: unknown) => {
            callback(error instanceof Error ? error : new Error(String(error)));
          });
        return;
      }

      incrMemory(fullKey, this.timeWindowMs, callback);
    }

    child(routeOptions: RateLimitChildParams): RateLimitStore {
      return new SharedRateLimitStoreClass(
        resolveChildConfig(config, routeOptions),
      );
    }
  };
}

class SharedRateLimitStoreClass implements RateLimitStore {
  private readonly config: SharedRateLimitConfig;

  constructor(config: SharedRateLimitConfig) {
    this.config = config;
  }

  incr(
    key: string,
    callback: (error: Error | null, result?: RateLimitStoreResult) => void,
  ): void {
    const fullKey = this.config.prefix ? `${this.config.prefix}:${key}` : key;
    if (
      this.config.redisUrl &&
      this.config.redisUrl.startsWith("https://") &&
      this.config.redisToken
    ) {
      incrUpstashRest(
        this.config.redisUrl,
        this.config.redisToken,
        fullKey,
        this.config.timeWindowMs,
      )
        .then((result) => callback(null, result))
        .catch((error: unknown) => {
          callback(error instanceof Error ? error : new Error(String(error)));
        });
      return;
    }

    incrMemory(fullKey, this.config.timeWindowMs, callback);
  }

  child(routeOptions: RateLimitChildParams): RateLimitStore {
    return new SharedRateLimitStoreClass(
      resolveChildConfig(this.config, routeOptions),
    );
  }
}
