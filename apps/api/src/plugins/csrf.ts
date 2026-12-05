import type { FastifyReply, FastifyRequest } from "fastify";

import {
  createCsrfToken,
  REFRESH_TOKEN_TTL_MS,
  safeEqualStrings,
  verifyCsrfToken,
} from "../utils/tokens.js";

export const COOKIE_NAMES = {
  refresh: "jsflow_refresh",
  csrf: "jsflow_csrf",
  anonId: "jsflow_anon_id",
} as const;

const STATE_CHANGING_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);

export function setRefreshCookie(reply: FastifyReply, rawToken: string): void {
  reply.setCookie(COOKIE_NAMES.refresh, rawToken, {
    httpOnly: true,
    secure: true,
    sameSite: "none",
    path: "/",
    maxAge: Math.floor(REFRESH_TOKEN_TTL_MS / 1000),
  });
}

export function clearRefreshCookie(reply: FastifyReply): void {
  reply.clearCookie(COOKIE_NAMES.refresh, {
    httpOnly: true,
    secure: true,
    sameSite: "none",
    path: "/",
  });
}

export function issueCsrfCookie(reply: FastifyReply, secret: string): string {
  const token = createCsrfToken(secret);
  reply.setCookie(COOKIE_NAMES.csrf, token, {
    httpOnly: false,
    secure: true,
    sameSite: "none",
    path: "/",
    maxAge: 24 * 60 * 60,
  });
  return token;
}

export function setAnonIdCookie(reply: FastifyReply, anonId: string): void {
  reply.setCookie(COOKIE_NAMES.anonId, anonId, {
    httpOnly: false,
    secure: true,
    sameSite: "none",
    path: "/",
    maxAge: 90 * 24 * 60 * 60,
  });
}

export function createCsrfPreHandler(csrfSecret: string) {
  return async function verifyCsrfHook(
    request: FastifyRequest,
    reply: FastifyReply,
  ): Promise<void> {
    if (!STATE_CHANGING_METHODS.has(request.method)) {
      return;
    }

    const cookieToken = request.cookies[COOKIE_NAMES.csrf];
    const headerRaw = request.headers["x-csrf-token"];
    const headerToken = Array.isArray(headerRaw) ? headerRaw[0] : headerRaw;

    if (
      typeof cookieToken !== "string" ||
      typeof headerToken !== "string" ||
      !cookieToken ||
      !headerToken
    ) {
      return reply.code(403).send({
        message: "CSRF token missing",
        code: "CSRF_INVALID",
      });
    }

    if (
      !safeEqualStrings(cookieToken, headerToken) ||
      !verifyCsrfToken(cookieToken, csrfSecret)
    ) {
      return reply.code(403).send({
        message: "CSRF token invalid",
        code: "CSRF_INVALID",
      });
    }
  };
}
