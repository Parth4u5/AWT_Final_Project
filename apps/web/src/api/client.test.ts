import { beforeEach, describe, expect, it, vi } from "vitest";

import { loginApi, logoutApi, meApi, registerApi } from "./Authapi";
import { resetCsrfCacheForTests } from "./Client";
import {
  getAccessToken,
  getCurrentSessionUser,
  resetAuthSessionForTests,
  setAuthSession,
} from "./session";

const mockUser = {
  id: "user-1",
  name: "Alice",
  email: "alice@example.com",
  role: "user" as const,
  status: "active" as const,
  avatarUrl: "",
  bio: "",
  preferences: { theme: "dark" as const, editorFontSize: 14, playbackSpeed: 1 },
  stats: { xp: 0, streak: 0, longestStreak: 0, completedChallenges: 0 },
};

function makeResponse(body: unknown, status = 200): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: new Headers({ "content-type": "application/json" }),
    json: async () => body,
  } as Response;
}

describe("auth API client & session", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    resetAuthSessionForTests();
    resetCsrfCacheForTests();
  });

  it("stores accessToken in memory (never localStorage) on register and login", async () => {
    const setItemSpy = vi.spyOn(Storage.prototype, "setItem");
    const fetchMock = vi.fn<typeof fetch>(async (input) => {
      const url = String(input);
      if (url.endsWith("/auth/csrf")) {
        return makeResponse({ csrfToken: "csrf-1" });
      }
      if (url.endsWith("/auth/register")) {
        return makeResponse(
          {
            message: "User registered successfully",
            accessToken: "access-1",
            user: mockUser,
          },
          201,
        );
      }
      if (url.endsWith("/auth/login")) {
        return makeResponse({
          message: "Login successful",
          accessToken: "access-2",
          user: mockUser,
        });
      }
      return makeResponse({ message: "Not found" }, 404);
    });
    vi.stubGlobal("fetch", fetchMock);

    await registerApi({
      name: "Alice",
      email: "alice@example.com",
      password: "Password123!",
    });
    expect(getAccessToken()).toBe("access-1");
    expect(getCurrentSessionUser()?.email).toBe("alice@example.com");
    expect(setItemSpy).not.toHaveBeenCalled();

    await loginApi({ email: "alice@example.com", password: "Password123!" });
    expect(getAccessToken()).toBe("access-2");
    expect(setItemSpy).not.toHaveBeenCalled();
  });

  it("retries once after a single-flight refresh on 401", async () => {
    setAuthSession("expired-token", mockUser, false);
    let refreshCount = 0;
    let meCalls = 0;

    const fetchMock = vi.fn(
      async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = String(input);
        if (url.endsWith("/auth/csrf")) {
          return makeResponse({ csrfToken: "csrf-token" });
        }
        if (url.endsWith("/auth/refresh")) {
          refreshCount += 1;
          return makeResponse({
            accessToken: "fresh-token",
            user: mockUser,
          });
        }
        if (url.endsWith("/auth/me")) {
          meCalls += 1;
          const authHeader = (init?.headers as Record<string, string>)
            ?.Authorization;
          if (authHeader === "Bearer expired-token") {
            return makeResponse({ message: "Unauthorized" }, 401);
          }
          return makeResponse({ user: mockUser });
        }
        return makeResponse({ message: "Not found" }, 404);
      },
    );
    vi.stubGlobal("fetch", fetchMock);

    // Fire two concurrent /auth/me calls that both hit 401 initially
    const [res1, res2] = await Promise.all([meApi(), meApi()]);
    expect(res1.user.id).toBe("user-1");
    expect(res2.user.id).toBe("user-1");
    expect(refreshCount).toBe(1);
    expect(meCalls).toBe(4);
    expect(getAccessToken()).toBe("fresh-token");
  });

  it("calls POST /auth/logout with X-CSRF-Token and clears in-memory session", async () => {
    setAuthSession("active-token", mockUser, false);
    const fetchMock = vi.fn<typeof fetch>(async (input) => {
      const url = String(input);
      if (url.endsWith("/auth/csrf")) {
        return makeResponse({ csrfToken: "csrf-logout" });
      }
      if (url.endsWith("/auth/logout")) {
        return makeResponse({ message: "Logged out" });
      }
      return makeResponse({ message: "Not found" }, 404);
    });
    vi.stubGlobal("fetch", fetchMock);

    await logoutApi();

    expect(getAccessToken()).toBeNull();
    expect(getCurrentSessionUser()).toBeNull();
    const logoutCall = fetchMock.mock.calls.find(([url]) =>
      String(url).endsWith("/auth/logout"),
    );
    expect(logoutCall).toBeDefined();
    const headers = logoutCall?.[1]?.headers as Record<string, string>;
    expect(headers["X-CSRF-Token"]).toBe("csrf-logout");
  });
});
