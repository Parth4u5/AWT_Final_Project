/**
 * Env-gated Sentry error tracking (web).
 *
 * Mirrors the analytics pattern: with no `VITE_SENTRY_DSN` every call is a
 * safe no-op and the SDK chunk is never downloaded. When configured, the
 * SDK is loaded via dynamic import from the client entry (after first
 * paint, never blocking hydration) with performance tracing off and no
 * default PII.
 */

export interface WebSentryConfig {
  dsn?: string;
  environment: string;
}

export interface SentryLike {
  init: (options: {
    dsn: string;
    environment: string;
    tracesSampleRate: number;
    sendDefaultPii: boolean;
  }) => void;
  captureException: (
    error: unknown,
    options?: { extra?: Record<string, unknown> },
  ) => void;
}

export type SentryLoader = () => Promise<SentryLike>;

export function readWebSentryConfig(
  env: Record<string, string | undefined> = import.meta.env,
): WebSentryConfig {
  return {
    dsn: env.VITE_SENTRY_DSN?.trim() || undefined,
    environment: env.MODE?.trim() || "production",
  };
}

let sdk: SentryLike | null = null;
let initPromise: Promise<boolean> | null = null;

export async function initWebSentry(
  config: WebSentryConfig = readWebSentryConfig(),
  loader?: SentryLoader,
): Promise<boolean> {
  if (typeof window === "undefined") return false;
  const dsn = config.dsn?.trim();
  if (!dsn) return false;
  if (sdk) return true;
  initPromise ??= (async () => {
    try {
      const loaded = loader
        ? await loader()
        : ((await import("@sentry/react")) as unknown as SentryLike);
      loaded.init({
        dsn,
        environment: config.environment,
        tracesSampleRate: 0,
        sendDefaultPii: false,
      });
      sdk = loaded;
      return true;
    } catch {
      // Error tracking must never break the app it is observing.
      return false;
    }
  })();
  return initPromise;
}

export function captureWebSentryException(
  error: unknown,
  extra?: Record<string, unknown>,
): void {
  sdk?.captureException(error, extra ? { extra } : undefined);
}

/** Test-only state reset. */
export function resetWebSentryForTests(): void {
  sdk = null;
  initPromise = null;
}
