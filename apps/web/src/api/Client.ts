import type { RefreshResponse } from "@jsflow/shared";

import {
  clearAuthSession,
  getAccessToken,
  runBootSilentRefresh,
  runSingleFlightRefresh,
} from "./session";

export const BASE_URL = import.meta.env.VITE_API_BASE_URL || "/api";
const CSRF_COOKIE_NAME = "jsflow_csrf";
const STATE_CHANGING_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);
const AUTH_NO_RETRY_PATHS = new Set([
  "/auth/login",
  "/auth/register",
  "/auth/refresh",
  "/auth/csrf",
]);

export class ApiClientError extends Error {
  status: number;
  code: string | undefined;
  details: unknown;

  constructor(
    message: string,
    status: number,
    code?: string,
    details?: unknown,
  ) {
    super(message);
    this.name = "ApiClientError";
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

let csrfTokenCache: string | null = null;
let inFlightCsrf: Promise<string | null> | null = null;

function readCookie(name: string): string | null {
  if (typeof document === "undefined" || !document.cookie) return null;
  const parts = document.cookie.split(";");
  for (const part of parts) {
    const trimmed = part.trim();
    const eqIdx = trimmed.indexOf("=");
    if (eqIdx > 0 && trimmed.slice(0, eqIdx) === name) {
      return decodeURIComponent(trimmed.slice(eqIdx + 1));
    }
  }
  return null;
}

export async function ensureCsrfToken(
  forceRefresh = false,
): Promise<string | null> {
  if (!forceRefresh) {
    const fromCookie = readCookie(CSRF_COOKIE_NAME);
    if (fromCookie) {
      csrfTokenCache = fromCookie;
      return fromCookie;
    }
    if (csrfTokenCache) {
      return csrfTokenCache;
    }
  }

  if (inFlightCsrf && !forceRefresh) {
    return inFlightCsrf;
  }

  inFlightCsrf = (async () => {
    try {
      const response = await fetch(`${BASE_URL}/auth/csrf`, {
        method: "GET",
        credentials: "include",
      });
      if (!response.ok) return null;
      const data = (await response.json()) as { csrfToken?: string };
      csrfTokenCache = data.csrfToken ?? readCookie(CSRF_COOKIE_NAME);
      return csrfTokenCache;
    } catch {
      return null;
    } finally {
      inFlightCsrf = null;
    }
  })();

  return inFlightCsrf;
}

export function resetCsrfCacheForTests(): void {
  csrfTokenCache = null;
  inFlightCsrf = null;
}

async function performRefreshRequest(): Promise<RefreshResponse | null> {
  const csrfToken = await ensureCsrfToken();
  const headers: Record<string, string> = {};
  if (csrfToken) {
    headers["X-CSRF-Token"] = csrfToken;
  }

  try {
    const response = await fetch(`${BASE_URL}/auth/refresh`, {
      method: "POST",
      credentials: "include",
      headers,
    });
    if (!response.ok) {
      return null;
    }
    return (await response.json()) as RefreshResponse;
  } catch {
    return null;
  }
}

export async function refreshAuthSession(): Promise<RefreshResponse | null> {
  return runSingleFlightRefresh(performRefreshRequest);
}

export async function initAuthSession(): Promise<void> {
  if (typeof window === "undefined") return;
  return runBootSilentRefresh(performRefreshRequest);
}

async function parseJsonSafe(response: Response): Promise<unknown> {
  const contentType = response.headers.get("content-type") || "";
  if (!contentType.includes("application/json")) {
    return { message: "Unexpected response" };
  }
  try {
    return await response.json();
  } catch {
    return { message: "Unexpected response" };
  }
}

export const apiRequest = async <T>(
  path: string,
  options: RequestInit = {},
): Promise<T> => {
  const method = (options.method ?? "GET").toUpperCase();
  const isStateChanging = STATE_CHANGING_METHODS.has(method);

  const execute = async (forceCsrf = false): Promise<Response> => {
    const headers: Record<string, string> = {
      ...(options.body !== undefined
        ? { "Content-Type": "application/json" }
        : {}),
      ...(options.headers as Record<string, string> | undefined),
    };

    const accessToken = getAccessToken();
    if (accessToken && !headers.Authorization) {
      headers.Authorization = `Bearer ${accessToken}`;
    }

    if (isStateChanging && !headers["X-CSRF-Token"]) {
      const csrfToken = await ensureCsrfToken(forceCsrf);
      if (csrfToken) {
        headers["X-CSRF-Token"] = csrfToken;
      }
    }

    try {
      return await fetch(`${BASE_URL}${path}`, {
        ...options,
        method,
        credentials: "include",
        headers,
      });
    } catch {
      throw new ApiClientError(
        "Cannot connect to backend server. Please check backend deployment and VITE_API_BASE_URL.",
        0,
        "NETWORK_ERROR",
      );
    }
  };

  let response = await execute(false);

  // Retry once if CSRF token rotated/expired.
  if (response.status === 403 && isStateChanging) {
    const payload = (await parseJsonSafe(response)) as {
      message?: string;
      code?: string;
      details?: unknown;
    };
    if (payload.code === "CSRF_INVALID") {
      response = await execute(true);
    } else {
      throw new ApiClientError(
        payload.message || "Forbidden",
        403,
        payload.code,
        payload.details,
      );
    }
  }

  // 401 -> single-flight refresh -> retry once for protected endpoints.
  const pathname = path.split("?")[0] ?? path;
  if (response.status === 401 && !AUTH_NO_RETRY_PATHS.has(pathname)) {
    const refreshed = await refreshAuthSession();
    if (refreshed) {
      response = await execute(false);
    } else {
      clearAuthSession(true);
    }
  }

  if (response.status === 204) {
    return undefined as T;
  }

  const payload = (await parseJsonSafe(response)) as T & {
    message?: string;
    code?: string;
    details?: unknown;
  };

  if (!response.ok) {
    throw new ApiClientError(
      payload.message || "Request failed",
      response.status,
      payload.code,
      payload.details,
    );
  }

  return payload;
};
