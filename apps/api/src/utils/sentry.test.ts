import { afterEach, describe, expect, it, vi } from "vitest";

import {
  captureSentryException,
  initSentry,
  resetSentryForTests,
} from "./sentry.js";

afterEach(() => {
  resetSentryForTests();
});

describe("initSentry", () => {
  it("is a no-op without a DSN", () => {
    const initFn = vi.fn();
    expect(initSentry({ NODE_ENV: "production" }, initFn)).toBe(false);
    expect(initFn).not.toHaveBeenCalled();
  });

  it("initializes once with the DSN and environment", () => {
    const initFn = vi.fn();
    const dsn = "https://example@o0.ingest.sentry.io/0";
    expect(
      initSentry({ NODE_ENV: "production", SENTRY_DSN: dsn }, initFn),
    ).toBe(true);
    expect(initFn).toHaveBeenCalledWith({
      dsn,
      environment: "production",
    });
    expect(
      initSentry({ NODE_ENV: "production", SENTRY_DSN: dsn }, initFn),
    ).toBe(true);
    expect(initFn).toHaveBeenCalledTimes(1);
  });

  it("capture before init is a safe no-op", () => {
    expect(() => captureSentryException(new Error("boom"))).not.toThrow();
  });
});
