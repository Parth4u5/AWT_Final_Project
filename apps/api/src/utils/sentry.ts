import * as Sentry from "@sentry/node";

import type { Env } from "../config/env.js";

/**
 * Env-gated Sentry error tracking (server).
 *
 * Without `SENTRY_DSN` every function here is a safe no-op, mirroring the
 * AI-tutor pattern: the app must never depend on an external service being
 * configured. Only explicitly captured 5xx errors are reported — no
 * performance tracing and no default PII — so request bodies (including
 * tutor prompts) never leave the process through this path.
 */
export interface SentryInitOptions {
  dsn: string;
  environment: Env["NODE_ENV"];
}

export type SentryInitFn = (options: SentryInitOptions) => void;

const defaultInit: SentryInitFn = (options) => {
  Sentry.init({
    dsn: options.dsn,
    environment: options.environment,
    tracesSampleRate: 0,
    sendDefaultPii: false,
  });
};

let initialized = false;

export function initSentry(
  env: Pick<Env, "NODE_ENV" | "SENTRY_DSN">,
  initFn: SentryInitFn = defaultInit,
): boolean {
  const dsn = env.SENTRY_DSN?.trim();
  if (!dsn) return false;
  if (initialized) return true;
  initFn({ dsn, environment: env.NODE_ENV });
  initialized = true;
  return true;
}

export function captureSentryException(error: unknown): void {
  if (!initialized) return;
  Sentry.captureException(error);
}

/** Test-only state reset. */
export function resetSentryForTests(): void {
  initialized = false;
}
