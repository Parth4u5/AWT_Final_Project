/**
 * Env-gated product analytics (Phase 7, task 7.8).
 *
 * Providers: Plausible (script) or PostHog (capture API over fetch/beacon).
 * With neither configured every call is a safe no-op, so feature code can
 * call `track()` unconditionally. Events fired before the provider loads
 * are queued and flushed on init, in order, capped at 100.
 */

export type AnalyticsProps = Record<string, string | number | boolean>;
export type AnalyticsSender = (event: string, props?: AnalyticsProps) => void;

export interface AnalyticsConfig {
  provider?: "plausible" | "posthog" | "";
  plausibleDomain?: string;
  posthogKey?: string;
  posthogHost?: string;
}

/** Funnel event names (landing → playground → first run → wall → signup → save). */
export const AnalyticsEvents = {
  LandingCtaClick: "landing_cta_click",
  FirstRun: "first_run",
  Run: "run",
  UpgradeWallShown: "upgrade_wall_shown",
  Register: "register",
  Login: "login",
  SessionSaved: "session_saved",
  ChallengeSolved: "challenge_solved",
  ChallengeSubmitted: "challenge_submitted",
} as const;

interface QueuedEvent {
  event: string;
  props?: AnalyticsProps;
}

const MAX_QUEUE = 100;
const queue: QueuedEvent[] = [];
let sender: AnalyticsSender | null = null;
let initialized = false;

export function readAnalyticsConfig(
  env: Record<string, string | undefined> = import.meta.env,
): AnalyticsConfig {
  const provider = env.VITE_ANALYTICS_PROVIDER?.trim().toLowerCase();
  return {
    provider:
      provider === "plausible" || provider === "posthog" ? provider : "",
    plausibleDomain: env.VITE_PLAUSIBLE_DOMAIN?.trim() || undefined,
    posthogKey: env.VITE_POSTHOG_KEY?.trim() || undefined,
    posthogHost: env.VITE_POSTHOG_HOST?.trim().replace(/\/+$/, "") || undefined,
  };
}

export function track(event: string, props?: AnalyticsProps): void {
  if (!event) return;
  if (sender) {
    sender(event, props);
    return;
  }
  if (queue.length < MAX_QUEUE) queue.push({ event, props });
}

function flushQueue(): void {
  if (!sender) return;
  while (queue.length > 0) {
    const next = queue.shift();
    if (next) sender(next.event, next.props);
  }
}

type PlausibleFn = ((
  event: string,
  options?: { props?: AnalyticsProps },
) => void) & { q?: unknown[][] };

function plausibleSender(): AnalyticsSender {
  const plausible = (window as unknown as { plausible: PlausibleFn }).plausible;
  return (event, props) => {
    plausible(event, props ? { props } : undefined);
  };
}

function posthogSender(key: string, host: string): AnalyticsSender {
  return (event, props) => {
    let distinctId = "anonymous";
    try {
      distinctId = window.localStorage.getItem("jsflow_anon_id") ?? distinctId;
    } catch {
      // Storage can be unavailable (private mode); fall back to anonymous.
    }
    const body = JSON.stringify({
      api_key: key,
      event,
      distinct_id: distinctId,
      timestamp: new Date().toISOString(),
      properties: { ...props, $lib: "jsflow-web" },
    });
    const url = `${host}/i/v1/i/`;
    if (typeof navigator !== "undefined" && navigator.sendBeacon) {
      navigator.sendBeacon(url, new Blob([body], { type: "application/json" }));
      return;
    }
    void fetch(url, {
      method: "POST",
      body,
      keepalive: true,
      headers: { "content-type": "application/json" },
    }).catch(() => undefined);
  };
}

/**
 * Initialize the configured provider. Returns false when unconfigured or
 * on the server. `injectedSender` exists for tests.
 */
export function initAnalytics(
  config: AnalyticsConfig = readAnalyticsConfig(),
  injectedSender?: AnalyticsSender,
): boolean {
  if (typeof window === "undefined") return false;
  if (initialized) return sender !== null;
  initialized = true;

  if (injectedSender) {
    sender = injectedSender;
    flushQueue();
    return true;
  }

  if (config.provider === "plausible" && config.plausibleDomain) {
    const w = window as unknown as { plausible: PlausibleFn };
    w.plausible =
      w.plausible ??
      ((...args: unknown[]) => {
        (w.plausible.q = w.plausible.q ?? []).push(args);
      });
    const script = document.createElement("script");
    script.defer = true;
    script.src = "https://plausible.io/js/script.manual.js";
    script.dataset.domain = config.plausibleDomain;
    document.head.appendChild(script);
    sender = plausibleSender();
    flushQueue();
    return true;
  }

  if (config.provider === "posthog" && config.posthogKey) {
    sender = posthogSender(
      config.posthogKey,
      config.posthogHost ?? "https://us.i.posthog.com",
    );
    flushQueue();
    return true;
  }

  return false;
}

/** Test-only state reset. */
export function resetAnalyticsForTests(): void {
  queue.length = 0;
  sender = null;
  initialized = false;
}

/** Test/debug helper: number of events still queued. */
export function queuedAnalyticsCount(): number {
  return queue.length;
}
