import { afterEach, describe, expect, it, vi } from "vitest";

import {
  captureWebSentryException,
  initWebSentry,
  readWebSentryConfig,
  resetWebSentryForTests,
  type SentryLike,
} from "./sentry.js";

afterEach(() => {
  resetWebSentryForTests();
});

function fakeSdk(): SentryLike & { init: ReturnType<typeof vi.fn> } {
  return {
    init: vi.fn(),
    captureException: vi.fn(),
  } as unknown as SentryLike & { init: ReturnType<typeof vi.fn> };
}

describe("readWebSentryConfig", () => {
  it("reads the DSN and mode from env values", () => {
    expect(
      readWebSentryConfig({
        VITE_SENTRY_DSN: " https://x@o0.ingest.sentry.io/0 ",
        MODE: "production",
      }),
    ).toEqual({
      dsn: "https://x@o0.ingest.sentry.io/0",
      environment: "production",
    });
  });

  it("defaults to no DSN when unset", () => {
    expect(readWebSentryConfig({})).toEqual({
      dsn: undefined,
      environment: "production",
    });
  });
});

describe("initWebSentry", () => {
  it("never loads the SDK without a DSN", async () => {
    const loader = vi.fn(async () => fakeSdk());
    await expect(
      initWebSentry({ dsn: undefined, environment: "production" }, loader),
    ).resolves.toBe(false);
    expect(loader).not.toHaveBeenCalled();
  });

  it("initializes once through the loader and captures afterwards", async () => {
    const sdk = fakeSdk();
    const loader = vi.fn(async () => sdk);
    const config = {
      dsn: "https://x@o0.ingest.sentry.io/0",
      environment: "production",
    };
    await expect(initWebSentry(config, loader)).resolves.toBe(true);
    await expect(initWebSentry(config, loader)).resolves.toBe(true);
    expect(loader).toHaveBeenCalledTimes(1);
    expect(sdk.init).toHaveBeenCalledWith(
      expect.objectContaining({
        dsn: config.dsn,
        tracesSampleRate: 0,
        sendDefaultPii: false,
      }),
    );
    captureWebSentryException(new Error("boom"), { componentStack: "at X" });
    expect(sdk.captureException).toHaveBeenCalledWith(
      expect.any(Error),
      expect.objectContaining({
        extra: { componentStack: "at X" },
      }),
    );
  });

  it("swallows loader failures", async () => {
    const loader = vi.fn(async () => {
      throw new Error("chunk failed");
    });
    await expect(
      initWebSentry(
        { dsn: "https://x@o0.ingest.sentry.io/0", environment: "production" },
        loader,
      ),
    ).resolves.toBe(false);
    expect(() => captureWebSentryException(new Error("boom"))).not.toThrow();
  });
});
