import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  AnalyticsEvents,
  initAnalytics,
  queuedAnalyticsCount,
  readAnalyticsConfig,
  resetAnalyticsForTests,
  track,
} from "./analytics";

describe("analytics", () => {
  beforeEach(() => {
    resetAnalyticsForTests();
  });

  it("queues events before init and flushes them in order", () => {
    track(AnalyticsEvents.FirstRun, { surface: "playground" });
    track(AnalyticsEvents.Run, { count: 1 });
    expect(queuedAnalyticsCount()).toBe(2);

    const sent: Array<[string, unknown]> = [];
    const ok = initAnalytics({}, (event, props) => {
      sent.push([event, props]);
    });

    expect(ok).toBe(true);
    expect(sent).toEqual([
      ["first_run", { surface: "playground" }],
      ["run", { count: 1 }],
    ]);
    expect(queuedAnalyticsCount()).toBe(0);

    track(AnalyticsEvents.Login);
    expect(sent).toHaveLength(3);
  });

  it("is a safe no-op when unconfigured", () => {
    expect(initAnalytics({ provider: "" })).toBe(false);
    expect(() => track(AnalyticsEvents.Register)).not.toThrow();
  });

  it("reads provider config from env values", () => {
    expect(
      readAnalyticsConfig({
        VITE_ANALYTICS_PROVIDER: "Plausible",
        VITE_PLAUSIBLE_DOMAIN: "example.com",
      }),
    ).toEqual({
      provider: "plausible",
      plausibleDomain: "example.com",
      posthogKey: undefined,
      posthogHost: undefined,
    });
    expect(readAnalyticsConfig({})).toMatchObject({ provider: "" });
  });

  it("ignores empty event names", () => {
    const send = vi.fn();
    initAnalytics({}, send);
    track("");
    expect(send).not.toHaveBeenCalled();
  });
});
