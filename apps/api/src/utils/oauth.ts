/**
 * OAuth2 provider helpers for Google and GitHub sign-in (Phase 7, 7.4).
 *
 * Deliberately dependency-free (fetch + node:crypto): the surface we need —
 * authorize URL, code exchange, profile fetch, signed state — is small, and
 * keeping it behind this module means a later swap to `arctic` is local.
 * A provider is enabled only when both its client id and secret are set.
 */
import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";

import type { Env } from "../config/env.js";

export type OAuthProvider = "google" | "github";

export interface OAuthProviderConfig {
  clientId: string;
  clientSecret: string;
  authorizeUrl: string;
  tokenUrl: string;
  userinfoUrl?: string;
  scope: string;
}

export interface OAuthProfile {
  providerUserId: string;
  email: string;
  emailVerified: boolean;
  name: string;
  avatarUrl: string;
}

export const OAUTH_STATE_TTL_MS = 10 * 60 * 1000;

export function getProviderConfig(
  env: Env,
  provider: OAuthProvider,
): OAuthProviderConfig | null {
  if (provider === "google") {
    if (!env.GOOGLE_CLIENT_ID || !env.GOOGLE_CLIENT_SECRET) return null;
    return {
      clientId: env.GOOGLE_CLIENT_ID,
      clientSecret: env.GOOGLE_CLIENT_SECRET,
      authorizeUrl: "https://accounts.google.com/o/oauth2/v2/auth",
      tokenUrl: "https://oauth2.googleapis.com/token",
      userinfoUrl: "https://openidconnect.googleapis.com/v1/userinfo",
      scope: "openid email profile",
    };
  }
  if (!env.GITHUB_CLIENT_ID || !env.GITHUB_CLIENT_SECRET) return null;
  return {
    clientId: env.GITHUB_CLIENT_ID,
    clientSecret: env.GITHUB_CLIENT_SECRET,
    authorizeUrl: "https://github.com/login/oauth/authorize",
    tokenUrl: "https://github.com/login/oauth/access_token",
    scope: "read:user user:email",
  };
}

export function isProviderEnabled(env: Env, provider: OAuthProvider): boolean {
  return getProviderConfig(env, provider) !== null;
}

export function buildAuthorizeUrl(
  config: OAuthProviderConfig,
  provider: OAuthProvider,
  redirectUri: string,
  state: string,
): string {
  const url = new URL(config.authorizeUrl);
  url.searchParams.set("client_id", config.clientId);
  url.searchParams.set("redirect_uri", redirectUri);
  url.searchParams.set("response_type", "code");
  url.searchParams.set("scope", config.scope);
  url.searchParams.set("state", state);
  if (provider === "google") {
    url.searchParams.set("access_type", "offline");
    url.searchParams.set("prompt", "select_account");
  }
  return url.toString();
}

function signStatePayload(payload: string, secret: string): string {
  return createHmac("sha256", secret).update(payload).digest("hex");
}

/** Create `<provider>.<nonce>.<exp>.<hmac>` state value (10-minute TTL). */
export function createOAuthState(
  provider: OAuthProvider,
  secret: string,
  now: number = Date.now(),
): string {
  const nonce = randomBytes(16).toString("hex");
  const exp = String(now + OAUTH_STATE_TTL_MS);
  const payload = `${provider}.${nonce}.${exp}`;
  return `${payload}.${signStatePayload(payload, secret)}`;
}

/** Verify signature, provider, and expiry with a constant-time compare. */
export function verifyOAuthState(
  value: string,
  provider: OAuthProvider,
  secret: string,
  now: number = Date.now(),
): boolean {
  const parts = value.split(".");
  if (parts.length !== 4) return false;
  const [p, nonce, exp, sig] = parts as [string, string, string, string];
  if (p !== provider || !nonce) return false;
  const expMs = Number.parseInt(exp, 10);
  if (!Number.isFinite(expMs) || expMs < now) return false;
  const expected = signStatePayload(`${p}.${nonce}.${exp}`, secret);
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

type FetchFn = typeof fetch;

async function fetchJson(
  fetchFn: FetchFn,
  url: string,
  init: RequestInit,
): Promise<Record<string, unknown>> {
  const res = await fetchFn(url, init);
  if (!res.ok) {
    throw new Error(`OAuth request to ${url} failed with ${res.status}`);
  }
  return (await res.json()) as Record<string, unknown>;
}

function stringField(record: Record<string, unknown>, key: string): string {
  const value = record[key];
  return typeof value === "string" ? value : "";
}

/** Exchange an authorization code for an access token (provider-specific shape). */
async function exchangeCode(
  fetchFn: FetchFn,
  config: OAuthProviderConfig,
  provider: OAuthProvider,
  code: string,
  redirectUri: string,
): Promise<string> {
  if (provider === "google") {
    const body = new URLSearchParams({
      code,
      client_id: config.clientId,
      client_secret: config.clientSecret,
      redirect_uri: redirectUri,
      grant_type: "authorization_code",
    });
    const json = await fetchJson(fetchFn, config.tokenUrl, {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body,
    });
    const token = stringField(json, "access_token");
    if (!token) throw new Error("Google token response missing access_token");
    return token;
  }
  const json = await fetchJson(fetchFn, config.tokenUrl, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      accept: "application/json",
    },
    body: JSON.stringify({
      client_id: config.clientId,
      client_secret: config.clientSecret,
      code,
      redirect_uri: redirectUri,
    }),
  });
  const token = stringField(json, "access_token");
  if (!token) throw new Error("GitHub token response missing access_token");
  return token;
}

/** Fetch and normalize the provider profile for `accessToken`. */
export async function exchangeCodeForProfile(
  fetchFn: FetchFn,
  config: OAuthProviderConfig,
  provider: OAuthProvider,
  code: string,
  redirectUri: string,
): Promise<OAuthProfile> {
  const accessToken = await exchangeCode(
    fetchFn,
    config,
    provider,
    code,
    redirectUri,
  );
  const headers = {
    authorization: `Bearer ${accessToken}`,
    accept: "application/json",
    "user-agent": "jsflow-visualizer",
  };

  if (provider === "google") {
    const json = await fetchJson(
      fetchFn,
      config.userinfoUrl ?? "https://openidconnect.googleapis.com/v1/userinfo",
      { headers },
    );
    return {
      providerUserId: stringField(json, "sub"),
      email: stringField(json, "email").toLowerCase(),
      emailVerified: json.email_verified === true,
      name: stringField(json, "name"),
      avatarUrl: stringField(json, "picture"),
    };
  }

  const user = await fetchJson(fetchFn, "https://api.github.com/user", {
    headers,
  });
  const emails = (await fetchJson(
    fetchFn,
    "https://api.github.com/user/emails",
    { headers },
  )) as unknown;
  let email = "";
  let emailVerified = false;
  if (Array.isArray(emails)) {
    const records = emails as Array<Record<string, unknown>>;
    const primary = records.find((r) => r.primary === true);
    const verifiedPrimary = records.find(
      (r) => r.primary === true && r.verified === true,
    );
    const chosen = verifiedPrimary ?? primary;
    if (chosen) {
      email = stringField(chosen, "email").toLowerCase();
      emailVerified = chosen.verified === true;
    }
  }
  const id = user.id;
  return {
    providerUserId:
      typeof id === "number" ? String(id) : stringField(user, "id"),
    email,
    emailVerified,
    name:
      stringField(user, "name") ||
      stringField(user, "login") ||
      email.split("@")[0] ||
      "JS Flow User",
    avatarUrl: stringField(user, "avatar_url"),
  };
}
