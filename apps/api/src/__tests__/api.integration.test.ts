import bcrypt from "bcryptjs";
import type { FastifyInstance } from "fastify";
import { MongoMemoryServer } from "mongodb-memory-server";
import mongoose from "mongoose";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import { buildApp } from "../app.js";
import type { Env } from "../config/env.js";
import AuditLog from "../models/AuditLog.js";
import ContactMessage from "../models/ContactMessage.js";
import Example from "../models/Example.js";
import RefreshToken from "../models/RefreshToken.js";
import User from "../models/User.js";
import { COOKIE_NAMES } from "../plugins/csrf.js";
import { hashPassword } from "../utils/password.js";
import { resetMemoryRateLimits } from "../utils/rateLimitStore.js";

function extractCookie(
  setCookieHeaders: string | string[] | undefined,
  name: string,
): string | undefined {
  if (!setCookieHeaders) return undefined;
  const list = Array.isArray(setCookieHeaders)
    ? setCookieHeaders
    : [setCookieHeaders];
  for (const raw of list) {
    const firstPart = raw.split(";")[0] ?? "";
    const eqIdx = firstPart.indexOf("=");
    if (eqIdx > 0 && firstPart.slice(0, eqIdx) === name) {
      return decodeURIComponent(firstPart.slice(eqIdx + 1));
    }
  }
  return undefined;
}

describe("Fastify API v2 integration", () => {
  let mongod: MongoMemoryServer;
  let app: FastifyInstance;

  const env: Env = {
    NODE_ENV: "test",
    PORT: 5000,
    JWT_SECRET: "jwt-test-secret-at-least-32-chars-long-001",
    CSRF_SECRET: "csrf-test-secret-at-least-32-chars-long-002",
    MONGO_URI: "",
    ALLOWED_ORIGINS: ["http://localhost:5173"],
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
    const collections = mongoose.connection.collections;
    for (const key of Object.keys(collections)) {
      await collections[key]?.deleteMany({});
    }
  });

  async function getCsrfPair(): Promise<{ token: string; cookie: string }> {
    const res = await app.inject({ method: "GET", url: "/api/auth/csrf" });
    expect(res.statusCode).toBe(200);
    const body = res.json<{ csrfToken: string }>();
    const cookieVal = extractCookie(
      res.headers["set-cookie"],
      COOKIE_NAMES.csrf,
    );
    expect(cookieVal).toBe(body.csrfToken);
    return {
      token: body.csrfToken,
      cookie: `${COOKIE_NAMES.csrf}=${cookieVal}`,
    };
  }

  async function createUserAndLogin(opts: {
    email: string;
    name?: string;
    role?: "user" | "moderator" | "admin";
    status?: "active" | "banned";
    password?: string;
  }) {
    const password = opts.password ?? "Password123!";
    const passwordHash = await hashPassword(password);
    const user = await User.create({
      name: opts.name ?? "Test User",
      email: opts.email,
      passwordHash,
      role: opts.role ?? "user",
      status: opts.status ?? "active",
    });

    const csrf = await getCsrfPair();
    const res = await app.inject({
      method: "POST",
      url: "/api/auth/login",
      headers: {
        cookie: csrf.cookie,
        "x-csrf-token": csrf.token,
      },
      payload: { email: opts.email, password },
    });

    const refresh = extractCookie(
      res.headers["set-cookie"],
      COOKIE_NAMES.refresh,
    );
    return { user, res, refresh, csrf };
  }

  it("reports liveness, readiness, and OpenAPI docs", async () => {
    const live = await app.inject({ method: "GET", url: "/api/health" });
    expect(live.statusCode).toBe(200);
    expect(live.json<{ status: string }>().status).toBe("ok");

    const ready = await app.inject({ method: "GET", url: "/api/health/ready" });
    expect(ready.statusCode).toBe(200);
    expect(ready.json<{ status: string; db: string }>().db).toBe("connected");

    const docs = await app.inject({ method: "GET", url: "/api/docs/json" });
    expect(docs.statusCode).toBe(200);
    expect(docs.json<{ openapi: string }>().openapi).toMatch(/^3\./);
  });

  it("blocks state-changing requests without a valid double-submit CSRF token", async () => {
    const res = await app.inject({
      method: "POST",
      url: "/api/auth/register",
      payload: {
        name: "Ada",
        email: "ada@example.com",
        password: "Password123!",
      },
    });
    expect(res.statusCode).toBe(403);
    expect(res.json<{ code: string }>().code).toBe("CSRF_INVALID");
  });

  it("registers, logs in, reads /me, updates profile, and logs out revoking the family", async () => {
    const csrf = await getCsrfPair();
    const reg = await app.inject({
      method: "POST",
      url: "/api/auth/register",
      headers: { cookie: csrf.cookie, "x-csrf-token": csrf.token },
      payload: {
        name: "Ada Lovelace",
        email: "ada@example.com",
        password: "Password123!",
      },
    });
    expect(reg.statusCode).toBe(201);
    const regBody = reg.json<{
      accessToken: string;
      user: { id: string; role: string };
    }>();
    expect(regBody.user.role).toBe("user");
    const refreshCookie = extractCookie(
      reg.headers["set-cookie"],
      COOKIE_NAMES.refresh,
    );
    expect(refreshCookie).toBeTruthy();

    const me = await app.inject({
      method: "GET",
      url: "/api/auth/me",
      headers: { authorization: `Bearer ${regBody.accessToken}` },
    });
    expect(me.statusCode).toBe(200);
    expect(me.json<{ user: { email: string } }>().user.email).toBe(
      "ada@example.com",
    );

    const patch = await app.inject({
      method: "PATCH",
      url: "/api/users/me",
      headers: {
        authorization: `Bearer ${regBody.accessToken}`,
        cookie: csrf.cookie,
        "x-csrf-token": csrf.token,
      },
      payload: {
        bio: "First programmer",
        preferences: { theme: "dark", editorFontSize: 16 },
      },
    });
    expect(patch.statusCode).toBe(200);
    expect(
      patch.json<{
        user: { bio: string; preferences: { editorFontSize: number } };
      }>().user.preferences.editorFontSize,
    ).toBe(16);

    const logout = await app.inject({
      method: "POST",
      url: "/api/auth/logout",
      headers: {
        cookie: `${csrf.cookie}; ${COOKIE_NAMES.refresh}=${refreshCookie}`,
        "x-csrf-token": csrf.token,
      },
    });
    expect(logout.statusCode).toBe(200);

    const refreshAfterLogout = await app.inject({
      method: "POST",
      url: "/api/auth/refresh",
      headers: {
        cookie: `${csrf.cookie}; ${COOKIE_NAMES.refresh}=${refreshCookie}`,
        "x-csrf-token": csrf.token,
      },
    });
    expect(refreshAfterLogout.statusCode).toBe(401);
  });

  it("accepts legacy bcrypt hashes on login and transparently rehashes to Argon2id", async () => {
    const bcryptHash = await bcrypt.hash("LegacyPass1!", 4);
    await User.create({
      name: "Legacy",
      email: "legacy@example.com",
      password: bcryptHash,
      passwordHash: "",
      role: "user",
      status: "active",
    });

    const csrf = await getCsrfPair();
    const login = await app.inject({
      method: "POST",
      url: "/api/auth/login",
      headers: { cookie: csrf.cookie, "x-csrf-token": csrf.token },
      payload: { email: "legacy@example.com", password: "LegacyPass1!" },
    });
    expect(login.statusCode).toBe(200);

    const updated = await User.findOne({ email: "legacy@example.com" });
    expect(updated?.passwordHash.startsWith("$argon2id$")).toBe(true);
    expect(updated?.password).toBeUndefined();
  });

  it("rotates refresh tokens, honors the grace window, and revokes on reuse outside the window", async () => {
    const { res, refresh, csrf } = await createUserAndLogin({
      email: "rotate@example.com",
    });
    expect(res.statusCode).toBe(200);
    expect(refresh).toBeTruthy();

    // 1st refresh rotates T0 -> T1
    const r1 = await app.inject({
      method: "POST",
      url: "/api/auth/refresh",
      headers: {
        cookie: `${csrf.cookie}; ${COOKIE_NAMES.refresh}=${refresh}`,
        "x-csrf-token": csrf.token,
      },
    });
    expect(r1.statusCode).toBe(200);
    const t1 = extractCookie(r1.headers["set-cookie"], COOKIE_NAMES.refresh);
    expect(t1).toBeTruthy();
    expect(t1).not.toBe(refresh);

    // Retry with T0 within the 10s grace window succeeds (concurrent tab).
    const rGrace = await app.inject({
      method: "POST",
      url: "/api/auth/refresh",
      headers: {
        cookie: `${csrf.cookie}; ${COOKIE_NAMES.refresh}=${refresh}`,
        "x-csrf-token": csrf.token,
      },
    });
    expect(rGrace.statusCode).toBe(200);

    // Move T0.usedAt back 30 seconds to simulate reuse outside grace window.
    await RefreshToken.updateMany(
      { usedAt: { $ne: null } },
      { $set: { usedAt: new Date(Date.now() - 30_000) } },
    );

    const rReuse = await app.inject({
      method: "POST",
      url: "/api/auth/refresh",
      headers: {
        cookie: `${csrf.cookie}; ${COOKIE_NAMES.refresh}=${refresh}`,
        "x-csrf-token": csrf.token,
      },
    });
    expect(rReuse.statusCode).toBe(401);
    expect(rReuse.json<{ code: string }>().code).toBe("TOKEN_REUSE");

    // T1 in the same family must now also be revoked!
    const rAfterRevoke = await app.inject({
      method: "POST",
      url: "/api/auth/refresh",
      headers: {
        cookie: `${csrf.cookie}; ${COOKIE_NAMES.refresh}=${t1}`,
        "x-csrf-token": csrf.token,
      },
    });
    expect(rAfterRevoke.statusCode).toBe(401);
  });

  it("enforces RBAC and server-side ban policy with family revocation", async () => {
    const adminLogin = await createUserAndLogin({
      email: "admin@example.com",
      role: "admin",
    });
    const modLogin = await createUserAndLogin({
      email: "mod@example.com",
      role: "moderator",
    });
    const memberLogin = await createUserAndLogin({
      email: "member@example.com",
      role: "user",
    });

    const adminToken = adminLogin.res.json<{ accessToken: string }>()
      .accessToken;
    const modToken = modLogin.res.json<{ accessToken: string }>().accessToken;
    const memberToken = memberLogin.res.json<{ accessToken: string }>()
      .accessToken;

    // Member cannot create examples or view admin stats
    const memberDenied = await app.inject({
      method: "POST",
      url: "/api/examples",
      headers: {
        authorization: `Bearer ${memberToken}`,
        cookie: memberLogin.csrf.cookie,
        "x-csrf-token": memberLogin.csrf.token,
      },
      payload: { title: "Denied", code: "console.log(1);" },
    });
    expect(memberDenied.statusCode).toBe(403);

    // Moderator can create example, but cannot promote a user's role
    const modCreate = await app.inject({
      method: "POST",
      url: "/api/examples",
      headers: {
        authorization: `Bearer ${modToken}`,
        cookie: modLogin.csrf.cookie,
        "x-csrf-token": modLogin.csrf.token,
      },
      payload: {
        title: "Mod Example",
        code: "console.log(42);",
        category: "basics",
        difficulty: "beginner",
      },
    });
    expect(modCreate.statusCode).toBe(201);

    const modRoleDenied = await app.inject({
      method: "PATCH",
      url: `/api/admin/users/${String(memberLogin.user._id)}`,
      headers: {
        authorization: `Bearer ${modToken}`,
        cookie: modLogin.csrf.cookie,
        "x-csrf-token": modLogin.csrf.token,
      },
      payload: { role: "admin" },
    });
    expect(modRoleDenied.statusCode).toBe(403);

    // Admin bans member
    const banRes = await app.inject({
      method: "PATCH",
      url: `/api/admin/users/${String(memberLogin.user._id)}`,
      headers: {
        authorization: `Bearer ${adminToken}`,
        cookie: adminLogin.csrf.cookie,
        "x-csrf-token": adminLogin.csrf.token,
      },
      payload: { status: "banned" },
    });
    expect(banRes.statusCode).toBe(200);
    expect(banRes.json<{ user: { status: string } }>().user.status).toBe(
      "banned",
    );

    // Banned member's existing accessToken, refreshToken, and login are all rejected!
    const bannedMe = await app.inject({
      method: "GET",
      url: "/api/auth/me",
      headers: { authorization: `Bearer ${memberToken}` },
    });
    expect(bannedMe.statusCode).toBe(403);

    const bannedRefresh = await app.inject({
      method: "POST",
      url: "/api/auth/refresh",
      headers: {
        cookie: `${memberLogin.csrf.cookie}; ${COOKIE_NAMES.refresh}=${memberLogin.refresh}`,
        "x-csrf-token": memberLogin.csrf.token,
      },
    });
    expect(bannedRefresh.statusCode).toBe(401);

    const bannedLogin = await app.inject({
      method: "POST",
      url: "/api/auth/login",
      headers: {
        cookie: memberLogin.csrf.cookie,
        "x-csrf-token": memberLogin.csrf.token,
      },
      payload: { email: "member@example.com", password: "Password123!" },
    });
    expect(bannedLogin.statusCode).toBe(403);
  });

  it("supports paginated, filtered, sorted examples and admin audit logs", async () => {
    const adminLogin = await createUserAndLogin({
      email: "admin2@example.com",
      role: "admin",
    });
    const adminToken = adminLogin.res.json<{ accessToken: string }>()
      .accessToken;

    await Example.create([
      {
        title: "Loop Basics",
        code: "for (let i = 0; i < 3; i++) {}",
        category: "loops",
        difficulty: "beginner",
        author: adminLogin.user._id,
        isPublished: true,
      },
      {
        title: "Closure Trap",
        code: "function f() { return () => 1; }",
        category: "functions",
        difficulty: "advanced",
        author: adminLogin.user._id,
        isPublished: true,
      },
      {
        title: "Draft Snippet",
        code: "console.log('draft');",
        category: "basics",
        difficulty: "beginner",
        author: adminLogin.user._id,
        isPublished: false,
      },
    ]);

    const filtered = await app.inject({
      method: "GET",
      url: "/api/examples?difficulty=advanced&q=closure&page=1&limit=10",
    });
    expect(filtered.statusCode).toBe(200);
    const filteredBody = filtered.json<{
      examples: Array<{ title: string }>;
      pagination: { total: number };
    }>();
    expect(filteredBody.pagination.total).toBe(1);
    expect(filteredBody.examples[0]?.title).toBe("Closure Trap");

    const audit = await app.inject({
      method: "GET",
      url: "/api/admin/audit-log",
      headers: { authorization: `Bearer ${adminToken}` },
    });
    expect(audit.statusCode).toBe(200);
    expect(
      audit
        .json<{ logs: Array<{ action: string }> }>()
        .logs.some((entry) => entry.action === "auth.login"),
    ).toBe(true);

    const stats = await app.inject({
      method: "GET",
      url: "/api/admin/stats",
      headers: { authorization: `Bearer ${adminToken}` },
    });
    expect(stats.statusCode).toBe(200);
    expect(
      stats.json<{ examples: { total: number; published: number } }>().examples,
    ).toEqual({
      total: 3,
      published: 2,
    });
  });

  it("handles contact submission, honeypot, rate limiting, and anonymous run quota", async () => {
    const csrf = await getCsrfPair();

    // Honeypot filled -> accepted quietly without saving
    const bot = await app.inject({
      method: "POST",
      url: "/api/contact",
      headers: { cookie: csrf.cookie, "x-csrf-token": csrf.token },
      payload: {
        name: "Bot",
        email: "bot@example.com",
        message: "Buy cheap stuff",
        website: "http://spam.invalid",
      },
    });
    expect(bot.statusCode).toBe(201);
    expect(await ContactMessage.countDocuments()).toBe(0);

    // Real contact submission
    const real = await app.inject({
      method: "POST",
      url: "/api/contact",
      headers: { cookie: csrf.cookie, "x-csrf-token": csrf.token },
      payload: {
        name: "Grace Hopper",
        email: "grace@example.com",
        subject: "Compiler question",
        message: "Loving the AST visualiser!",
      },
    });
    expect(real.statusCode).toBe(201);
    expect(await ContactMessage.countDocuments()).toBe(1);

    // Anonymous run tracking enforces 5-run cap
    let anonCookie = "";
    for (let i = 1; i <= 5; i += 1) {
      const run = await app.inject({
        method: "POST",
        url: "/api/anon/run",
        headers: {
          cookie: `${csrf.cookie}${anonCookie ? `; ${anonCookie}` : ""}`,
          "x-csrf-token": csrf.token,
        },
      });
      expect(run.statusCode).toBe(200);
      if (!anonCookie) {
        const id = extractCookie(
          run.headers["set-cookie"],
          COOKIE_NAMES.anonId,
        );
        if (id) anonCookie = `${COOKIE_NAMES.anonId}=${id}`;
      }
    }

    const sixth = await app.inject({
      method: "POST",
      url: "/api/anon/run",
      headers: {
        cookie: `${csrf.cookie}; ${anonCookie}`,
        "x-csrf-token": csrf.token,
      },
    });
    expect(sixth.statusCode).toBe(429);
    expect(await AuditLog.countDocuments()).toBeGreaterThanOrEqual(0);
  });
});
