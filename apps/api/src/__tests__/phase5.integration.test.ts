import type { FastifyInstance } from "fastify";
import { MongoMemoryServer } from "mongodb-memory-server";
import mongoose from "mongoose";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import { buildApp } from "../app.js";
import type { Env } from "../config/env.js";
import Challenge from "../models/Challenge.js";
import Progress from "../models/Progress.js";
import Session from "../models/Session.js";
import User from "../models/User.js";
import { COOKIE_NAMES } from "../plugins/csrf.js";
import { hashPassword } from "../utils/password.js";
import { resetMemoryRateLimits } from "../utils/rateLimitStore.js";
import { refreshUserStreak } from "../utils/streak.js";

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

describe("Phase 5 API", () => {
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
    const body = res.json<{ csrfToken: string }>();
    const cookieVal = extractCookie(
      res.headers["set-cookie"],
      COOKIE_NAMES.csrf,
    );
    return {
      token: body.csrfToken,
      cookie: `${COOKIE_NAMES.csrf}=${cookieVal}`,
    };
  }

  async function registerAndLogin(
    email: string,
    name = "Test User",
    role: "user" | "moderator" | "admin" = "user",
  ) {
    const password = "Password123!";
    await User.create({
      name,
      email,
      passwordHash: await hashPassword(password),
      role,
      status: "active",
    });
    const csrf = await getCsrfPair();
    const res = await app.inject({
      method: "POST",
      url: "/api/auth/login",
      headers: { cookie: csrf.cookie, "x-csrf-token": csrf.token },
      payload: { email, password },
    });
    expect(res.statusCode).toBe(200);
    const body = res.json<{ accessToken: string; user: { id: string } }>();
    return { accessToken: body.accessToken, userId: body.user.id };
  }

  async function authed(
    method: "GET" | "POST" | "PATCH" | "DELETE",
    url: string,
    accessToken: string,
    payload?: Record<string, unknown>,
  ) {
    const csrf = await getCsrfPair();
    return app.inject({
      method,
      url,
      headers: {
        cookie: csrf.cookie,
        "x-csrf-token": csrf.token,
        authorization: `Bearer ${accessToken}`,
      },
      ...(payload !== undefined ? { payload } : {}),
    });
  }

  describe("sessions", () => {
    it("creates a session and lists only the owner's sessions", async () => {
      const a = await registerAndLogin("a@example.com");
      const b = await registerAndLogin("b@example.com");

      const created = await authed("POST", "/api/sessions", a.accessToken, {
        title: "Factorial walkthrough",
        code: "console.log(120);",
        engineVersion: "2.0.0",
        eventSnapshot: [{ seq: 0, type: "log" }],
        tags: ["demo"],
        isPublic: false,
      });
      expect(created.statusCode, created.body).toBe(201);
      const session = created.json<{ session: { slug: string; id: string } }>()
        .session;
      expect(session.slug).toBeTruthy();

      await authed("POST", "/api/sessions", b.accessToken, {
        title: "B session",
        code: "let x = 1;",
      });

      const listForA = await authed("GET", "/api/sessions", a.accessToken);
      expect(listForA.statusCode).toBe(200);
      expect(listForA.json().sessions).toHaveLength(1);
      expect(listForA.json().sessions[0].title).toBe("Factorial walkthrough");
    });

    it("hides private sessions from other users by slug", async () => {
      const a = await registerAndLogin("a@example.com");
      const b = await registerAndLogin("b@example.com");
      const created = await authed("POST", "/api/sessions", a.accessToken, {
        title: "Private",
        code: "let secret = 1;",
      });
      const { slug } = created.json().session as { slug: string };

      const stranger = await app.inject({
        method: "GET",
        url: `/api/sessions/${slug}`,
        headers: { authorization: `Bearer ${b.accessToken}` },
      });
      expect(stranger.statusCode).toBe(404);

      const owner = await app.inject({
        method: "GET",
        url: `/api/sessions/${slug}`,
        headers: { authorization: `Bearer ${a.accessToken}` },
      });
      expect(owner.statusCode).toBe(200);
    });

    it("serves public sessions to anyone and counts views", async () => {
      const a = await registerAndLogin("a@example.com");
      const created = await authed("POST", "/api/sessions", a.accessToken, {
        title: "Public",
        code: "console.log(1);",
        isPublic: true,
      });
      const { slug } = created.json().session as { slug: string };

      const anon = await app.inject({
        method: "GET",
        url: `/api/sessions/${slug}`,
      });
      expect(anon.statusCode).toBe(200);
      expect(anon.json().session.stats.views).toBe(1);
    });

    it("forks a public session for another user and increments forks", async () => {
      const a = await registerAndLogin("a@example.com");
      const b = await registerAndLogin("b@example.com");
      const created = await authed("POST", "/api/sessions", a.accessToken, {
        title: "Original",
        code: "console.log(2);",
        isPublic: true,
      });
      const source = created.json().session as {
        id: string;
        slug: string;
      };

      const fork = await authed(
        "POST",
        `/api/sessions/${source.id}/fork`,
        b.accessToken,
      );
      expect(fork.statusCode).toBe(201);
      const forked = fork.json().session as {
        forkedFrom: string;
        isPublic: boolean;
        code: string;
      };
      expect(forked.forkedFrom).toBe(source.id);
      expect(forked.isPublic).toBe(false);
      expect(forked.code).toBe("console.log(2);");

      const stored = await Session.findById(source.id);
      expect(stored?.stats.forks).toBe(1);
    });

    it("rejects forking a private session of another user", async () => {
      const a = await registerAndLogin("a@example.com");
      const b = await registerAndLogin("b@example.com");
      const created = await authed("POST", "/api/sessions", a.accessToken, {
        title: "Mine",
        code: "let y = 2;",
      });
      const source = created.json().session as { id: string };

      const fork = await authed(
        "POST",
        `/api/sessions/${source.id}/fork`,
        b.accessToken,
      );
      expect(fork.statusCode).toBe(404);
    });

    it("only lets the owner patch and delete a session", async () => {
      const a = await registerAndLogin("a@example.com");
      const b = await registerAndLogin("b@example.com");
      const created = await authed("POST", "/api/sessions", a.accessToken, {
        title: "Owned",
        code: "let z = 3;",
      });
      const source = created.json().session as { id: string };

      const patchByStranger = await authed(
        "PATCH",
        `/api/sessions/${source.id}`,
        b.accessToken,
        { title: "Hijacked" },
      );
      expect(patchByStranger.statusCode).toBe(404);

      const patchByOwner = await authed(
        "PATCH",
        `/api/sessions/${source.id}`,
        a.accessToken,
        { title: "Renamed", isPublic: true },
      );
      expect(patchByOwner.statusCode).toBe(200);
      expect(patchByOwner.json().session.title).toBe("Renamed");

      const deleteByStranger = await authed(
        "DELETE",
        `/api/sessions/${source.id}`,
        b.accessToken,
      );
      expect(deleteByStranger.statusCode).toBe(404);

      const deleted = await authed(
        "DELETE",
        `/api/sessions/${source.id}`,
        a.accessToken,
      );
      expect(deleted.statusCode).toBe(200);
      expect(await Session.findById(source.id)).toBeNull();
    });

    it("requires auth to create a session", async () => {
      const csrf = await getCsrfPair();
      const res = await app.inject({
        method: "POST",
        url: "/api/sessions",
        headers: { cookie: csrf.cookie, "x-csrf-token": csrf.token },
        payload: { title: "Anon", code: "let a = 1;" },
      });
      expect(res.statusCode).toBe(401);
    });
  });

  describe("challenges", () => {
    async function seedChallenge(overrides: Record<string, unknown> = {}) {
      return Challenge.create({
        slug: "sum-two-numbers",
        title: "Sum Two Numbers",
        prompt: "Print the sum of 2 and 3, then of -1 and 1.",
        starterCode: "console.log(0);",
        solutionCode: "console.log(2 + 3);\nconsole.log(-1 + 1);",
        tests: [{ type: "output-equals", expected: [5, 0] }],
        difficulty: "beginner",
        category: "math",
        xp: 10,
        hints: ["Use the + operator."],
        isPublished: true,
        engineVersion: "2.0.0",
        ...overrides,
      });
    }

    it("grades a correct submission, solves it, and awards XP once", async () => {
      const user = await registerAndLogin("solver@example.com");
      const challenge = await seedChallenge();

      const first = await authed(
        "POST",
        `/api/challenges/${challenge.slug}/submit`,
        user.accessToken,
        { code: "console.log(2 + 3);\nconsole.log(-1 + 1);" },
      );
      expect(first.statusCode, first.body).toBe(200);
      const firstBody = first.json();
      expect(firstBody.grade).toMatchObject({
        passed: 1,
        total: 1,
        score: 1,
        solved: true,
        xpAwarded: 10,
      });
      expect(firstBody.progress.status).toBe("solved");
      expect(firstBody.progress.xpEarned).toBe(10);

      const storedUser = await User.findById(user.userId);
      expect(storedUser?.stats.xp).toBe(10);
      expect(storedUser?.stats.completedChallenges).toBe(1);
      expect(storedUser?.stats.streak).toBe(1);

      const second = await authed(
        "POST",
        `/api/challenges/${challenge.slug}/submit`,
        user.accessToken,
        { code: "console.log(2 + 3);\nconsole.log(-1 + 1);" },
      );
      expect(second.statusCode).toBe(200);
      expect(second.json().grade.xpAwarded).toBe(0);
      expect(second.json().progress.attempts).toBe(2);

      const storedAgain = await User.findById(user.userId);
      expect(storedAgain?.stats.xp).toBe(10);
    });

    it("records a failed attempt without solving", async () => {
      const user = await registerAndLogin("tryer@example.com");
      const challenge = await seedChallenge();

      const res = await authed(
        "POST",
        `/api/challenges/${challenge.slug}/submit`,
        user.accessToken,
        { code: "console.log(99);" },
      );
      expect(res.statusCode).toBe(200);
      expect(res.json().grade.solved).toBe(false);
      expect(res.json().progress.status).toBe("attempted");
      expect(res.json().progress.xpEarned).toBe(0);

      const progress = await Progress.findOne({
        user: user.userId,
        challenge: challenge._id,
      });
      expect(progress?.attempts).toBe(1);
    });

    it("returns a failed grade (not a hang) for an infinite loop", async () => {
      const user = await registerAndLogin("looper@example.com");
      const challenge = await seedChallenge();

      const res = await authed(
        "POST",
        `/api/challenges/${challenge.slug}/submit`,
        user.accessToken,
        { code: "while (true) {}" },
      );
      expect(res.statusCode).toBe(200);
      expect(res.json().grade.score).toBe(0);
      expect(res.json().grade.error).toMatch(/Execution limit/i);
    });

    it("bridges global-equals expectations from plain JSON", async () => {
      const user = await registerAndLogin("globals@example.com");
      const challenge = await seedChallenge({
        slug: "make-array",
        tests: [{ type: "global-equals", name: "result", expected: [1, 2, 3] }],
      });

      const res = await authed(
        "POST",
        `/api/challenges/${challenge.slug}/submit`,
        user.accessToken,
        { code: "const result = [1, 2, 3];" },
      );
      expect(res.statusCode).toBe(200);
      expect(res.json().grade.solved).toBe(true);
    });

    it("requires auth to submit and hides the solution from readers", async () => {
      const challenge = await seedChallenge();

      const csrf = await getCsrfPair();
      const anon = await app.inject({
        method: "POST",
        url: `/api/challenges/${challenge.slug}/submit`,
        headers: { cookie: csrf.cookie, "x-csrf-token": csrf.token },
        payload: { code: "console.log(5);" },
      });
      expect(anon.statusCode).toBe(401);

      const detail = await app.inject({
        method: "GET",
        url: `/api/challenges/${challenge.slug}`,
      });
      expect(detail.statusCode).toBe(200);
      expect(detail.json().challenge.solutionCode).toBeUndefined();
    });

    it("lets admins create challenges but forbids regular users", async () => {
      const admin = await registerAndLogin(
        "admin@example.com",
        "Admin",
        "admin",
      );
      const plain = await registerAndLogin("plain@example.com");

      const payload = {
        slug: "double-it",
        title: "Double It",
        prompt: "Print double of 21.",
        starterCode: "console.log(0);",
        solutionCode: "console.log(42);",
        tests: [{ type: "output-equals", expected: [42] }],
        difficulty: "beginner",
        category: "math",
        xp: 5,
        hints: [],
        isPublished: true,
      };

      const forbidden = await authed(
        "POST",
        "/api/challenges",
        plain.accessToken,
        payload,
      );
      expect(forbidden.statusCode).toBe(403);

      const created = await authed(
        "POST",
        "/api/challenges",
        admin.accessToken,
        payload,
      );
      expect(created.statusCode, created.body).toBe(201);
      expect(created.json().challenge.solutionCode).toBe("console.log(42);");
    });
  });

  describe("progress, leaderboard, profile", () => {
    async function seedSolvedChallenge(slug: string, xp: number) {
      return Challenge.create({
        slug,
        title: slug,
        prompt: "Print 1.",
        starterCode: "console.log(0);",
        solutionCode: "console.log(1);",
        tests: [{ type: "output-equals", expected: [1] }],
        difficulty: "beginner",
        category: "math",
        xp,
        hints: [],
        isPublished: true,
        engineVersion: "2.0.0",
      });
    }

    it("lists the caller's progress with challenge titles", async () => {
      const user = await registerAndLogin("progress@example.com");
      const challenge = await seedSolvedChallenge("progress-challenge", 10);

      await authed(
        "POST",
        `/api/challenges/${challenge.slug}/submit`,
        user.accessToken,
        {
          code: "console.log(1);",
        },
      );

      const res = await authed("GET", "/api/progress", user.accessToken);
      expect(res.statusCode).toBe(200);
      expect(res.json().progress).toHaveLength(1);
      expect(res.json().progress[0]).toMatchObject({
        slug: "progress-challenge",
        title: "progress-challenge",
        status: "solved",
        xpEarned: 10,
      });
    });

    it("ranks the leaderboard by XP earned in range", async () => {
      const fast = await registerAndLogin("fast@example.com", "Fast");
      const slow = await registerAndLogin("slow@example.com", "Slow");
      await seedSolvedChallenge("big-xp", 30);
      await seedSolvedChallenge("small-xp", 5);

      await authed("POST", "/api/challenges/big-xp/submit", slow.accessToken, {
        code: "console.log(1);",
      });
      await authed(
        "POST",
        "/api/challenges/small-xp/submit",
        fast.accessToken,
        {
          code: "console.log(1);",
        },
      );
      await authed("POST", "/api/challenges/big-xp/submit", fast.accessToken, {
        code: "console.log(1);",
      });

      const all = await app.inject({
        method: "GET",
        url: "/api/leaderboard?range=all",
      });
      expect(all.statusCode).toBe(200);
      expect(all.json().entries[0]).toMatchObject({
        rank: 1,
        name: "Fast",
        xp: 35,
        solved: 2,
      });
      expect(all.json().entries[1].name).toBe("Slow");

      const week = await app.inject({
        method: "GET",
        url: "/api/leaderboard?range=week",
      });
      expect(week.json().entries[0].xp).toBe(35);
    });

    it("serves a public profile without the email address", async () => {
      const user = await registerAndLogin("public@example.com", "Pub Lic");

      const res = await app.inject({
        method: "GET",
        url: `/api/users/${user.userId}/profile`,
      });
      expect(res.statusCode).toBe(200);
      expect(res.json().user.name).toBe("Pub Lic");
      expect(res.json().user.email).toBeUndefined();
      expect(res.body).not.toContain("public@example.com");
    });

    it("recomputes multi-day streaks from solved progress", async () => {
      const user = await registerAndLogin("streaky@example.com");
      const first = await seedSolvedChallenge("streak-a", 10);
      const second = await seedSolvedChallenge("streak-b", 10);
      const now = new Date();
      const yesterday = new Date(now.getTime() - 86_400_000);

      await Progress.create([
        {
          user: user.userId,
          challenge: first._id,
          status: "solved",
          attempts: 1,
          bestScore: 1,
          xpEarned: 10,
          completedAt: yesterday,
        },
        {
          user: user.userId,
          challenge: second._id,
          status: "solved",
          attempts: 1,
          bestScore: 1,
          xpEarned: 10,
          completedAt: now,
        },
      ]);

      const streaks = await refreshUserStreak(user.userId);
      expect(streaks).toEqual({ current: 2, longest: 2 });

      const stored = await User.findById(user.userId);
      expect(stored?.stats.streak).toBe(2);
      expect(stored?.stats.longestStreak).toBe(2);
    });
  });

  describe("review fix pass", () => {
    it("preserves solution/tests/xp on a partial challenge PATCH", async () => {
      const admin = await registerAndLogin("boss@example.com", "Boss", "admin");
      const challenge = await Challenge.create({
        slug: "preserve-me",
        title: "Preserve Me",
        prompt: "Print 1.",
        starterCode: "console.log(0);",
        solutionCode: "console.log(1);",
        tests: [{ type: "output-equals", expected: [1] }],
        difficulty: "intermediate",
        category: "math",
        xp: 77,
        hints: ["keep me"],
        isPublished: true,
        engineVersion: "2.0.0",
      });

      const patched = await authed(
        "PATCH",
        `/api/challenges/${challenge._id}`,
        admin.accessToken,
        { isPublished: false },
      );
      expect(patched.statusCode, patched.body).toBe(200);

      const stored = await Challenge.findById(challenge._id);
      expect(stored?.solutionCode).toBe("console.log(1);");
      expect(stored?.tests).toHaveLength(1);
      expect(stored?.xp).toBe(77);
      expect(stored?.difficulty).toBe("intermediate");
    });

    it("preserves example fields on a partial example PATCH", async () => {
      const { default: Example } = await import("../models/Example.js");
      const admin = await registerAndLogin(
        "boss2@example.com",
        "Boss",
        "admin",
      );
      const example = await Example.create({
        title: "Keep Fields",
        description: "orig",
        code: "console.log(1);",
        category: "loops",
        difficulty: "advanced",
        tags: ["x"],
        author: admin.userId,
        isPublished: true,
        expectedOutput: ["1"],
        stats: { views: 0, runs: 0, likes: 0 },
      });

      const patched = await authed(
        "PATCH",
        `/api/examples/${example._id}`,
        admin.accessToken,
        { title: "Renamed Only" },
      );
      expect(patched.statusCode, patched.body).toBe(200);

      const stored = await Example.findById(example._id);
      expect(stored?.title).toBe("Renamed Only");
      expect(stored?.code).toBe("console.log(1);");
      expect(stored?.category).toBe("loops");
      expect(stored?.difficulty).toBe("advanced");
    });

    it("rejects submissions to unpublished challenges", async () => {
      const user = await registerAndLogin("drafty@example.com");
      await Challenge.create({
        slug: "draft-one",
        title: "Draft",
        prompt: "Print 1.",
        starterCode: "console.log(0);",
        solutionCode: "console.log(1);",
        tests: [{ type: "output-equals", expected: [1] }],
        difficulty: "beginner",
        category: "math",
        xp: 10,
        hints: [],
        isPublished: false,
        engineVersion: "2.0.0",
      });

      const res = await authed(
        "POST",
        "/api/challenges/draft-one/submit",
        user.accessToken,
        { code: "console.log(1);" },
      );
      expect(res.statusCode).toBe(404);
    });

    it("zeroes the grade when the program throws after matching output", async () => {
      const user = await registerAndLogin("thrower@example.com");
      await Challenge.create({
        slug: "contains-five",
        title: "Contains Five",
        prompt: "Print 5.",
        starterCode: "console.log(0);",
        solutionCode: "console.log(5);",
        tests: [{ type: "output-contains", expected: 5 }],
        difficulty: "beginner",
        category: "math",
        xp: 10,
        hints: [],
        isPublished: true,
        engineVersion: "2.0.0",
      });

      const res = await authed(
        "POST",
        "/api/challenges/contains-five/submit",
        user.accessToken,
        { code: "console.log(5);\nthrow new Error('boom');" },
      );
      expect(res.statusCode).toBe(200);
      expect(res.json().grade.score).toBe(0);
      expect(res.json().grade.solved).toBe(false);
      expect(res.json().grade.error).toMatch(/boom/);
    });

    it("does not expose tests or author emails to anonymous readers", async () => {
      const admin = await registerAndLogin(
        "boss3@example.com",
        "Boss",
        "admin",
      );
      await Challenge.create({
        slug: "secret-tests",
        title: "Secret Tests",
        prompt: "Print 1.",
        starterCode: "console.log(0);",
        solutionCode: "console.log(1);",
        tests: [{ type: "output-equals", expected: [1] }],
        difficulty: "beginner",
        category: "math",
        xp: 10,
        hints: [],
        author: admin.userId,
        isPublished: true,
        engineVersion: "2.0.0",
      });

      const detail = await app.inject({
        method: "GET",
        url: "/api/challenges/secret-tests",
      });
      expect(detail.statusCode).toBe(200);
      expect(detail.json().challenge.tests).toEqual([]);
      expect(detail.body).not.toContain("boss3@example.com");

      const list = await app.inject({
        method: "GET",
        url: "/api/challenges?limit=5",
      });
      expect(list.body).not.toContain("boss3@example.com");
    });

    it("rate-limits challenge submissions per user", async () => {
      const user = await registerAndLogin("spammy@example.com");
      await Challenge.create({
        slug: "spam-target",
        title: "Spam Target",
        prompt: "Print 1.",
        starterCode: "console.log(0);",
        solutionCode: "console.log(1);",
        tests: [{ type: "output-equals", expected: [1] }],
        difficulty: "beginner",
        category: "math",
        xp: 1,
        hints: [],
        isPublished: true,
        engineVersion: "2.0.0",
      });

      let lastStatus = 0;
      for (let i = 0; i < 31; i += 1) {
        const res = await authed(
          "POST",
          "/api/challenges/spam-target/submit",
          user.accessToken,
          { code: "console.log(0);" },
        );
        lastStatus = res.statusCode;
      }
      expect(lastStatus).toBe(429);
    });
  });
});
