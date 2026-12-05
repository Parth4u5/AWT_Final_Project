import {
  authResponseSchema,
  csrfResponseSchema,
  errorEnvelopeSchema,
  loginSchema,
  meResponseSchema,
  messageResponseSchema,
  refreshResponseSchema,
  registerSchema,
} from "@jsflow/shared";
import type { FastifyPluginAsync } from "fastify";
import type { ZodTypeProvider } from "fastify-type-provider-zod";
import { nanoid } from "nanoid";

import RefreshToken from "../models/RefreshToken.js";
import { toUserDto } from "../models/serializers.js";
import User from "../models/User.js";
import {
  clearRefreshCookie,
  COOKIE_NAMES,
  issueCsrfCookie,
  setRefreshCookie,
} from "../plugins/csrf.js";
import { authenticate } from "../plugins/rbac.js";
import { recordAuditLog } from "../utils/audit.js";
import { hashPassword, verifyPassword } from "../utils/password.js";
import {
  generateOpaqueToken,
  hashToken,
  REFRESH_TOKEN_TTL_MS,
  ROTATION_GRACE_WINDOW_MS,
} from "../utils/tokens.js";

export interface AuthRouteOptions {
  csrfSecret: string;
}

const AUTH_RATE_LIMIT = {
  max: 20,
  timeWindow: 15 * 60 * 1000,
};

export const authRoutes: FastifyPluginAsync<AuthRouteOptions> = async (
  fastify,
  options,
) => {
  const app = fastify.withTypeProvider<ZodTypeProvider>();

  app.get(
    "/csrf",
    {
      schema: {
        tags: ["Auth"],
        summary: "Issue a double-submit CSRF token cookie",
        response: {
          200: csrfResponseSchema,
        },
      },
    },
    async (_request, reply) => {
      const csrfToken = issueCsrfCookie(reply, options.csrfSecret);
      return { csrfToken };
    },
  );

  app.post(
    "/register",
    {
      config: { rateLimit: AUTH_RATE_LIMIT },
      schema: {
        tags: ["Auth"],
        summary: "Register a new user account",
        body: registerSchema,
        response: {
          201: authResponseSchema,
          409: errorEnvelopeSchema,
        },
      },
    },
    async (request, reply) => {
      const email = request.body.email.toLowerCase();
      const existing = await User.findOne({ email });
      if (existing) {
        return reply.code(409).send({
          message: "User already exists",
          code: "EMAIL_IN_USE",
        });
      }

      const passwordHash = await hashPassword(request.body.password);
      const user = await User.create({
        name: request.body.name,
        email,
        passwordHash,
        role: "user",
        status: "active",
        lastLoginAt: new Date(),
      });

      const familyId = nanoid();
      const rawRefresh = generateOpaqueToken();
      await RefreshToken.create({
        user: user._id,
        familyId,
        tokenHash: hashToken(rawRefresh),
        expiresAt: new Date(Date.now() + REFRESH_TOKEN_TTL_MS),
        userAgent: request.headers["user-agent"] ?? "",
        ip: request.ip,
      });

      const accessToken = app.jwt.sign({
        userId: String(user._id),
        role: user.role,
      });
      setRefreshCookie(reply, rawRefresh);

      await recordAuditLog({
        actorId: user._id,
        actorEmail: user.email,
        action: "auth.register",
        targetType: "user",
        targetId: String(user._id),
        request,
      });

      return reply.code(201).send({
        message: "User registered successfully",
        accessToken,
        user: toUserDto(user),
      });
    },
  );

  app.post(
    "/login",
    {
      config: { rateLimit: AUTH_RATE_LIMIT },
      schema: {
        tags: ["Auth"],
        summary: "Authenticate and start a rotating refresh session",
        body: loginSchema,
        response: {
          200: authResponseSchema,
          401: errorEnvelopeSchema,
          403: errorEnvelopeSchema,
        },
      },
    },
    async (request, reply) => {
      const email = request.body.email.toLowerCase();
      const user = await User.findOne({ email });
      if (!user) {
        return reply.code(401).send({
          message: "Invalid credentials",
          code: "INVALID_CREDENTIALS",
        });
      }

      if (user.status === "banned") {
        await RefreshToken.updateMany(
          { user: user._id, revokedAt: null },
          { $set: { revokedAt: new Date() } },
        );
        await recordAuditLog({
          actorId: user._id,
          actorEmail: user.email,
          action: "auth.login_blocked_banned",
          targetType: "user",
          targetId: String(user._id),
          request,
        });
        return reply.code(403).send({
          message: "Account is banned",
          code: "ACCOUNT_BANNED",
        });
      }

      const storedHash = user.passwordHash || user.password || "";
      const { valid, needsRehash } = await verifyPassword(
        storedHash,
        request.body.password,
      );
      if (!valid) {
        await recordAuditLog({
          actorId: user._id,
          actorEmail: user.email,
          action: "auth.login_failed",
          targetType: "user",
          targetId: String(user._id),
          request,
        });
        return reply.code(401).send({
          message: "Invalid credentials",
          code: "INVALID_CREDENTIALS",
        });
      }

      if (needsRehash) {
        user.passwordHash = await hashPassword(request.body.password);
        user.set("password", undefined);
      }
      user.lastLoginAt = new Date();
      await user.save();

      const familyId = nanoid();
      const rawRefresh = generateOpaqueToken();
      await RefreshToken.create({
        user: user._id,
        familyId,
        tokenHash: hashToken(rawRefresh),
        expiresAt: new Date(Date.now() + REFRESH_TOKEN_TTL_MS),
        userAgent: request.headers["user-agent"] ?? "",
        ip: request.ip,
      });

      const accessToken = app.jwt.sign({
        userId: String(user._id),
        role: user.role,
      });
      setRefreshCookie(reply, rawRefresh);

      await recordAuditLog({
        actorId: user._id,
        actorEmail: user.email,
        action: "auth.login",
        targetType: "user",
        targetId: String(user._id),
        meta: { rehashed: needsRehash },
        request,
      });

      return {
        message: "Login successful",
        accessToken,
        user: toUserDto(user),
      };
    },
  );

  app.post(
    "/refresh",
    {
      config: { rateLimit: AUTH_RATE_LIMIT },
      schema: {
        tags: ["Auth"],
        summary: "Rotate refresh token cookie and issue a new access token",
        response: {
          200: refreshResponseSchema,
          401: errorEnvelopeSchema,
          403: errorEnvelopeSchema,
        },
      },
    },
    async (request, reply) => {
      const rawRefresh = request.cookies[COOKIE_NAMES.refresh];
      if (!rawRefresh) {
        return reply.code(401).send({
          message: "Refresh token missing",
          code: "UNAUTHORIZED",
        });
      }

      const tokenHash = hashToken(rawRefresh);
      const existing = await RefreshToken.findOne({ tokenHash });
      if (!existing || existing.revokedAt || existing.expiresAt <= new Date()) {
        clearRefreshCookie(reply);
        return reply.code(401).send({
          message: "Invalid or expired refresh token",
          code: "UNAUTHORIZED",
        });
      }

      const user = await User.findById(existing.user);
      if (!user) {
        clearRefreshCookie(reply);
        return reply.code(401).send({
          message: "Unauthorized",
          code: "UNAUTHORIZED",
        });
      }

      if (user.status === "banned") {
        await RefreshToken.updateMany(
          { familyId: existing.familyId, revokedAt: null },
          { $set: { revokedAt: new Date() } },
        );
        clearRefreshCookie(reply);
        return reply.code(403).send({
          message: "Account is banned",
          code: "ACCOUNT_BANNED",
        });
      }

      if (existing.usedAt) {
        const elapsedMs = Date.now() - existing.usedAt.getTime();
        if (elapsedMs <= ROTATION_GRACE_WINDOW_MS) {
          const accessToken = app.jwt.sign({
            userId: String(user._id),
            role: user.role,
          });
          return {
            accessToken,
            user: toUserDto(user),
          };
        }

        // Token reuse outside the grace window: revoke entire token family.
        await RefreshToken.updateMany(
          { familyId: existing.familyId, revokedAt: null },
          { $set: { revokedAt: new Date() } },
        );
        clearRefreshCookie(reply);
        await recordAuditLog({
          actorId: user._id,
          actorEmail: user.email,
          action: "auth.refresh_reuse_detected",
          targetType: "refresh_token",
          targetId: existing.familyId,
          request,
        });
        return reply.code(401).send({
          message: "Session revoked due to token reuse",
          code: "TOKEN_REUSE",
        });
      }

      const nextRaw = generateOpaqueToken();
      const nextHash = hashToken(nextRaw);
      existing.usedAt = new Date();
      existing.replacedByTokenHash = nextHash;
      await existing.save();

      await RefreshToken.create({
        user: user._id,
        familyId: existing.familyId,
        tokenHash: nextHash,
        expiresAt: new Date(Date.now() + REFRESH_TOKEN_TTL_MS),
        userAgent: request.headers["user-agent"] ?? "",
        ip: request.ip,
      });

      const accessToken = app.jwt.sign({
        userId: String(user._id),
        role: user.role,
      });
      setRefreshCookie(reply, nextRaw);

      return {
        accessToken,
        user: toUserDto(user),
      };
    },
  );

  app.post(
    "/logout",
    {
      schema: {
        tags: ["Auth"],
        summary: "Revoke the active refresh token family and clear cookies",
        response: {
          200: messageResponseSchema,
        },
      },
    },
    async (request, reply) => {
      const rawRefresh = request.cookies[COOKIE_NAMES.refresh];
      if (rawRefresh) {
        const existing = await RefreshToken.findOne({
          tokenHash: hashToken(rawRefresh),
        });
        if (existing) {
          await RefreshToken.updateMany(
            { familyId: existing.familyId, revokedAt: null },
            { $set: { revokedAt: new Date() } },
          );
          await recordAuditLog({
            actorId: existing.user,
            action: "auth.logout",
            targetType: "refresh_token",
            targetId: existing.familyId,
            request,
          });
        }
      }
      clearRefreshCookie(reply);
      return { message: "Logged out" };
    },
  );

  app.get(
    "/me",
    {
      preHandler: [authenticate],
      schema: {
        tags: ["Auth"],
        summary: "Return the authenticated user profile",
        response: {
          200: meResponseSchema,
          401: errorEnvelopeSchema,
        },
      },
    },
    async (request) => {
      return { user: toUserDto(request.authUser!.doc) };
    },
  );
};
