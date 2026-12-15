import { describe, expect, it } from "vitest";

import { assertEnv } from "./env.js";

const valid = () => ({
  JWT_SECRET: "x".repeat(40),
  CSRF_SECRET: "y".repeat(40),
  MONGO_URI: "mongodb://127.0.0.1:27017/jsflow",
  ALLOWED_ORIGINS: "http://localhost:5173",
});

describe("assertEnv", () => {
  it("accepts a valid configuration", () => {
    expect(assertEnv(valid()).ALLOWED_ORIGINS).toEqual([
      "http://localhost:5173",
    ]);
  });

  it("rejects the fallback JWT_SECRET", () => {
    expect(() => assertEnv({ ...valid(), JWT_SECRET: "changeme" })).toThrow(
      "JWT_SECRET is set to the fallback value",
    );
  });

  it("rejects missing or identical CSRF_SECRET", () => {
    expect(() => assertEnv({ ...valid(), CSRF_SECRET: "" })).toThrow(
      "CSRF_SECRET is required",
    );
    expect(() =>
      assertEnv({ ...valid(), CSRF_SECRET: "x".repeat(40) }),
    ).toThrow("CSRF_SECRET must be distinct from JWT_SECRET");
  });

  it("rejects a wildcard origin", () => {
    expect(() => assertEnv({ ...valid(), ALLOWED_ORIGINS: "*" })).toThrow(
      'ALLOWED_ORIGINS must not be "*"',
    );
  });

  it("rejects the placeholder REDIS_URL", () => {
    expect(() =>
      assertEnv({ ...valid(), REDIS_URL: "redis://<host>:<port>" }),
    ).toThrow("REDIS_URL is set to the placeholder value");
  });

  it("defaults the OpenRouter tutor config and leaves the key unset", () => {
    const env = assertEnv(valid());
    expect(env.OPENROUTER_API_KEY).toBeUndefined();
    expect(env.OPENROUTER_MODEL).toBe(
      "nvidia/nemotron-3-nano-omni-30b-a3b-reasoning:free",
    );
    expect(env.OPENROUTER_CHEAP_MODEL).toBe(
      "nvidia/nemotron-3-nano-omni-30b-a3b-reasoning:free",
    );
    expect(env.OPENROUTER_BASE_URL).toBe("https://openrouter.ai/api/v1");
  });

  it("accepts an OpenRouter key and model overrides", () => {
    const env = assertEnv({
      ...valid(),
      OPENROUTER_API_KEY: "sk-or-v1-testkey123",
      OPENROUTER_MODEL: "openai/gpt-5-mini",
      OPENROUTER_CHEAP_MODEL: "openai/gpt-5-nano",
    });
    expect(env.OPENROUTER_API_KEY).toBe("sk-or-v1-testkey123");
    expect(env.OPENROUTER_MODEL).toBe("openai/gpt-5-mini");
    expect(env.OPENROUTER_CHEAP_MODEL).toBe("openai/gpt-5-nano");
  });

  it("treats an empty OpenRouter key as unset and rejects placeholders", () => {
    expect(
      assertEnv({ ...valid(), OPENROUTER_API_KEY: "  " }).OPENROUTER_API_KEY,
    ).toBeUndefined();
    expect(() =>
      assertEnv({ ...valid(), OPENROUTER_API_KEY: "<your-key>" }),
    ).toThrow("OPENROUTER_API_KEY is set to the placeholder value");
  });
});
