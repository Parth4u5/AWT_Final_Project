import type { RouteOptions } from "fastify";

export interface RateLimitStoreResult {
  current: number;
  ttl: number;
}

export interface RateLimitStore {
  incr(
    key: string,
    callback: (error: Error | null, result?: RateLimitStoreResult) => void,
  ): void;
  child(
    routeOptions: RouteOptions & { path: string; prefix: string },
  ): RateLimitStore;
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

    child(
      routeOptions: RouteOptions & { path: string; prefix: string },
    ): RateLimitStore {
      const childWindow =
        typeof routeOptions.config?.rateLimit === "object" &&
        typeof routeOptions.config.rateLimit.timeWindow === "number"
          ? routeOptions.config.rateLimit.timeWindow
          : this.timeWindowMs;

      return new SharedRateLimitStoreClass({
        ...config,
        timeWindowMs: childWindow,
        prefix: `${routeOptions.prefix}${routeOptions.path}`,
      });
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

  child(
    routeOptions: RouteOptions & { path: string; prefix: string },
  ): RateLimitStore {
    const childWindow =
      typeof routeOptions.config?.rateLimit === "object" &&
      typeof routeOptions.config.rateLimit.timeWindow === "number"
        ? routeOptions.config.rateLimit.timeWindow
        : this.config.timeWindowMs;

    return new SharedRateLimitStoreClass({
      ...this.config,
      timeWindowMs: childWindow,
      prefix: `${routeOptions.prefix}${routeOptions.path}`,
    });
  }
}
