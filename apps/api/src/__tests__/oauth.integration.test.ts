import type { FastifyInstance } from "fastify";
import { MongoMemoryServer } from "mongodb-memory-server";
import mongoose from "mongoose";
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";

import { buildApp } from "../app.js";
import type { Env } from "../config/env.js";
import RefreshToken from "../models/RefreshToken.js";
import User from "../models/User.js";
import {
  createOAuthState,
  OAUTH_STATE_TTL_MS,
  verifyOAuthState,
} from "../utils/oauth.js";
import { resetMemoryRateLimits } from "../utils/rateLimitStore.js";

const STATE_COOKIE = "jsflow_oauth_state";

function stateCookieFrom(headers: Record<string, unknown>): string {
  const raw = headers["set-cookie"];
  const list = Array.isArray(raw) ? raw : [raw];
  for (const entry of list) {
    if (typeof entry === "string" && entry.startsWith(`${STATE_COOKIE}=`)) {
      return entry.split(";")[0] ?? "";
    }
  }
  throw new Error("state cookie not set");
}

describe("OAuth sign-in (Google/GitHub)", () => {
  let mongod: MongoMemoryServer;
  let app: FastifyInstance;

  const env: Env = {
    NODE_ENV: "test",
    PORT: 5000,
    JWT_SECRET: "jwt-test-secret-at-least-32-chars-long-001",
    CSRF_SECRET: "csrf-test-secret-at-least-32-chars-long-002",
    MONGO_URI: "",
    ALLOWED_ORIGINS: ["http://localhost:5173"],
    GOOGLE_CLIENT_ID: "google-test-client",
    GOOGLE_CLIENT_SECRET: "google-test-secret",
  };

  beforeAll(async () => {
    mongod = await MongoMemoryServer.create();
    env.MONGO_URI = mongod.getUri();
    await mongoose.connect(env.MONGO_URI);
    app = buildApp(env);
    await app.ready();
  });

  afterAll(async () => {
    await app.close();
    await mongoose.disconnect();
    await mongod.stop();
  });

  beforeEach(async () => {
    resetMemoryRateLimits();
    for (const key of Object.keys(mongoose.connection.collections)) {
      await mongoose.connection.collections[key]?.deleteMany({});
    }
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("reports provider availability without exposing secrets", async () => {
    const res = await app.inject({ method: "GET", url: "/api/auth/providers" });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({ google: true, github: false });
  });

  it("rejects authorize for an unconfigured provider", async () => {
    const res = await app.inject({
      method: "GET",
      url: "/api/auth/oauth/github",
    });
    expect(res.statusCode).toBe(404);
    expect(res.json()).toMatchObject({ code: "OAUTH_PROVIDER_DISABLED" });
  });

  it("rejects a forged state before creating any user or session", async () => {
    const res = await app.inject({
      method: "GET",
      url: "/api/auth/oauth/google/callback?code=abc&state=forged",
      headers: { cookie: `${STATE_COOKIE}=forged` },
    });
    expect(res.statusCode).toBe(302);
    expect(res.headers.location).toContain("/login?oauthError=state_invalid");
    expect(await User.countDocuments()).toBe(0);
    expect(await RefreshToken.countDocuments()).toBe(0);
  });

  it("completes the Google flow: creates user, links provider, issues session", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: unknown) => {
        const href = String(url);
        const payload = href.includes("oauth2.googleapis.com/token")
          ? { access_token: "token-123" }
          : {
              sub: "g123",
              email: "oauth@example.com",
              email_verified: true,
              name: "OAuth User",
              picture: "",
            };
        return new Response(JSON.stringify(payload), {
          status: 200,
          headers: { "content-type": "application/json" },
        });
      }),
    );

    const start = await app.inject({
      method: "GET",
      url: "/api/auth/oauth/google",
    });
    expect(start.statusCode).toBe(302);
    const location = String(start.headers.location);
    expect(location).toContain("accounts.google.com");
    const state = new URL(location).searchParams.get("state");
    expect(state).toBeTruthy();

    const callback = await app.inject({
      method: "GET",
      url: `/api/auth/oauth/google/callback?code=abc&state=${state}`,
      headers: { cookie: stateCookieFrom(start.headers) },
    });
    expect(callback.statusCode).toBe(302);
    expect(callback.headers.location).toBe("http://localhost:5173/dashboard");
    const setCookie = JSON.stringify(callback.headers["set-cookie"]);
    expect(setCookie).toContain("jsflow_refresh=");

    const user = await User.findOne({ email: "oauth@example.com" });
    expect(user).not.toBeNull();
    expect(user?.oauthProviders?.google).toBe("g123");
    expect(await RefreshToken.countDocuments()).toBe(1);
  });

  it("state signatures reject tampering, expiry, and wrong provider", () => {
    const secret = "state-secret";
    const now = 1_000_000;
    const state = createOAuthState("google", secret, now);
    expect(verifyOAuthState(state, "google", secret, now)).toBe(true);
    expect(verifyOAuthState(`${state}x`, "google", secret, now)).toBe(false);
    expect(verifyOAuthState(state, "github", secret, now)).toBe(false);
    expect(
      verifyOAuthState(state, "google", secret, now + OAUTH_STATE_TTL_MS + 1),
    ).toBe(false);
  });
});
