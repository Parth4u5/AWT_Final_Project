/**
 * Fail-fast environment validation for Backend v2.
 *
 * Call `assertEnv()` at process boot (or in the serverless handler) before
 * connecting to MongoDB or booting Fastify.
 */

export interface Env {
  NODE_ENV: "development" | "production" | "test";
  PORT: number;
  JWT_SECRET: string;
  CSRF_SECRET: string;
  MONGO_URI: string;
  ALLOWED_ORIGINS: string[];
  REDIS_URL?: string;
  REDIS_TOKEN?: string;
  /** OpenRouter key for the AI tutor (Phase 6). Absent = tutor disabled. */
  OPENROUTER_API_KEY?: string;
  OPENROUTER_MODEL?: string;
  OPENROUTER_CHEAP_MODEL?: string;
  OPENROUTER_BASE_URL?: string;
  /** OAuth providers (Phase 7, 7.4). Absent pair = provider disabled. */
  GOOGLE_CLIENT_ID?: string;
  GOOGLE_CLIENT_SECRET?: string;
  GITHUB_CLIENT_ID?: string;
  GITHUB_CLIENT_SECRET?: string;
  /** Base URL the provider redirects back to (defaults to request origin). */
  OAUTH_REDIRECT_BASE?: string;
  /** Sentry DSN for error tracking. Absent = error tracking disabled. */
  SENTRY_DSN?: string;
}

export const DEFAULT_OPENROUTER_MODEL =
  "nvidia/nemotron-3-nano-omni-30b-a3b-reasoning:free";
export const DEFAULT_OPENROUTER_CHEAP_MODEL =
  "nvidia/nemotron-3-nano-omni-30b-a3b-reasoning:free";
export const DEFAULT_OPENROUTER_BASE_URL = "https://openrouter.ai/api/v1";

const REVOKED_MONGO_URI_MARKERS = ["parththanki821_db_user"];

const FORBIDDEN_SECRETS = new Set([
  ["dev", "secret", "change", "me"].join("_"),
  "changeme",
  "CHANGE_ME",
]);

const MIN_SECRET_LENGTH = 32;

const readRequired = (env: NodeJS.ProcessEnv, name: string): string => {
  const value = env[name];
  if (typeof value !== "string" || value.trim() === "") {
    throw new Error(`${name} is required`);
  }
  return value;
};

const validateSecret = (
  env: NodeJS.ProcessEnv,
  name: string,
  forbiddenLabel: string,
): string => {
  const value = readRequired(env, name);
  if (FORBIDDEN_SECRETS.has(value)) {
    throw new Error(`${name} is set to ${forbiddenLabel}`);
  }
  if (value.length < MIN_SECRET_LENGTH) {
    throw new Error(
      `${name} is too short (must be at least ${MIN_SECRET_LENGTH} characters)`,
    );
  }
  return value;
};

export function assertEnv(env: NodeJS.ProcessEnv = process.env): Env {
  const rawNodeEnv = env.NODE_ENV ?? "development";
  const nodeEnv =
    rawNodeEnv === "production" || rawNodeEnv === "test"
      ? rawNodeEnv
      : "development";

  const rawPort = env.PORT ?? "5000";
  const port = Number.parseInt(rawPort, 10);
  if (!Number.isFinite(port) || port < 1 || port > 65535) {
    throw new Error("PORT must be a valid TCP port");
  }

  const jwtSecret = validateSecret(env, "JWT_SECRET", "the fallback value");
  const csrfSecret = validateSecret(env, "CSRF_SECRET", "a placeholder value");
  if (csrfSecret === jwtSecret) {
    throw new Error("CSRF_SECRET must be distinct from JWT_SECRET");
  }

  const mongoUri = readRequired(env, "MONGO_URI");
  const revokedMarker = REVOKED_MONGO_URI_MARKERS.find((marker) =>
    mongoUri.toLowerCase().includes(marker),
  );
  if (revokedMarker) {
    throw new Error("MONGO_URI contains a known revoked credential marker");
  }

  const hasAllowedOrigins =
    typeof env.ALLOWED_ORIGINS === "string" &&
    env.ALLOWED_ORIGINS.trim() !== "";
  const sourceName = hasAllowedOrigins ? "ALLOWED_ORIGINS" : "FRONTEND_URL";
  const rawOrigins = hasAllowedOrigins ? env.ALLOWED_ORIGINS : env.FRONTEND_URL;

  if (typeof rawOrigins !== "string" || rawOrigins.trim() === "") {
    throw new Error(
      "ALLOWED_ORIGINS is required (set ALLOWED_ORIGINS or FRONTEND_URL)",
    );
  }
  if (rawOrigins.trim() === "*") {
    throw new Error(`${sourceName} must not be "*"`);
  }

  const allowedOrigins = rawOrigins
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean);

  if (allowedOrigins.length === 0) {
    throw new Error(
      "ALLOWED_ORIGINS is required (set ALLOWED_ORIGINS or FRONTEND_URL)",
    );
  }
  if (allowedOrigins.some((origin) => origin === "*")) {
    throw new Error(`${sourceName} must not contain a wildcard entry`);
  }

  const redisUrl = env.REDIS_URL?.trim();
  if (redisUrl && redisUrl.includes("<host>")) {
    throw new Error("REDIS_URL is set to the placeholder value");
  }

  const result: Env = {
    NODE_ENV: nodeEnv,
    PORT: port,
    JWT_SECRET: jwtSecret,
    CSRF_SECRET: csrfSecret,
    MONGO_URI: mongoUri,
    ALLOWED_ORIGINS: allowedOrigins,
  };

  if (redisUrl) {
    result.REDIS_URL = redisUrl;
  }
  const redisToken =
    env.REDIS_TOKEN?.trim() || env.UPSTASH_REDIS_REST_TOKEN?.trim();
  if (redisToken) {
    result.REDIS_TOKEN = redisToken;
  }

  const openRouterKey = env.OPENROUTER_API_KEY?.trim();
  if (openRouterKey?.includes("<")) {
    throw new Error("OPENROUTER_API_KEY is set to the placeholder value");
  }
  if (openRouterKey) {
    result.OPENROUTER_API_KEY = openRouterKey;
  }
  result.OPENROUTER_MODEL =
    env.OPENROUTER_MODEL?.trim() || DEFAULT_OPENROUTER_MODEL;
  result.OPENROUTER_CHEAP_MODEL =
    env.OPENROUTER_CHEAP_MODEL?.trim() || DEFAULT_OPENROUTER_CHEAP_MODEL;
  result.OPENROUTER_BASE_URL =
    env.OPENROUTER_BASE_URL?.trim() || DEFAULT_OPENROUTER_BASE_URL;

  const oauthFields: Array<[string, string | undefined, string]> = [
    ["GOOGLE_CLIENT_ID", env.GOOGLE_CLIENT_ID, "GOOGLE_CLIENT_ID"],
    ["GOOGLE_CLIENT_SECRET", env.GOOGLE_CLIENT_SECRET, "GOOGLE_CLIENT_SECRET"],
    ["GITHUB_CLIENT_ID", env.GITHUB_CLIENT_ID, "GITHUB_CLIENT_ID"],
    ["GITHUB_CLIENT_SECRET", env.GITHUB_CLIENT_SECRET, "GITHUB_CLIENT_SECRET"],
    ["OAUTH_REDIRECT_BASE", env.OAUTH_REDIRECT_BASE, "OAUTH_REDIRECT_BASE"],
  ];
  for (const [key, raw, label] of oauthFields) {
    const value = raw?.trim();
    if (value?.includes("<")) {
      throw new Error(`${label} is set to the placeholder value`);
    }
    if (value)
      (result as unknown as Record<string, string | undefined>)[key] = value;
  }

  const sentryDsn = env.SENTRY_DSN?.trim();
  if (sentryDsn?.includes("<")) {
    throw new Error("SENTRY_DSN is set to the placeholder value");
  }
  if (sentryDsn) {
    result.SENTRY_DSN = sentryDsn;
  }

  return result;
}

export default assertEnv;
