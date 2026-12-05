import {
  changePasswordSchema,
  errorEnvelopeSchema,
  meResponseSchema,
  messageResponseSchema,
  objectIdParamSchema,
  publicProfileResponseSchema,
  updateMeSchema,
} from "@jsflow/shared";
import type { FastifyPluginAsync } from "fastify";
import type { ZodTypeProvider } from "fastify-type-provider-zod";

import RefreshToken from "../models/RefreshToken.js";
import { toUserDto } from "../models/serializers.js";
import User from "../models/User.js";
import { clearRefreshCookie } from "../plugins/csrf.js";
import { authenticate } from "../plugins/rbac.js";
import { recordAuditLog } from "../utils/audit.js";
import { hashPassword, verifyPassword } from "../utils/password.js";

export const userRoutes: FastifyPluginAsync = async (fastify) => {
  const app = fastify.withTypeProvider<ZodTypeProvider>();

  app.get(
    "/me",
    {
      preHandler: [authenticate],
      schema: {
        tags: ["Users"],
        summary: "Get current user profile",
        response: {
          200: meResponseSchema,
          401: errorEnvelopeSchema,
        },
      },
    },
    async (request) => ({ user: toUserDto(request.authUser!.doc) }),
  );

  app.get(
    "/:id/profile",
    {
      schema: {
        tags: ["Users"],
        summary: "Public profile for any user (never exposes email)",
        params: objectIdParamSchema,
        response: {
          200: publicProfileResponseSchema,
          404: errorEnvelopeSchema,
        },
      },
    },
    async (request, reply) => {
      const user = await User.findById(request.params.id);
      if (!user) {
        return reply.code(404).send({ message: "User not found" });
      }

      return {
        user: {
          id: String(user._id),
          name: user.name,
          avatarUrl: user.avatarUrl ?? "",
          bio: user.bio ?? "",
          role: user.role ?? "user",
          stats: {
            xp: user.stats?.xp ?? 0,
            streak: user.stats?.streak ?? 0,
            longestStreak: user.stats?.longestStreak ?? 0,
            completedChallenges: user.stats?.completedChallenges ?? 0,
          },
          createdAt: (user.createdAt ?? new Date()).toISOString(),
        },
      };
    },
  );

  app.patch(
    "/me",
    {
      preHandler: [authenticate],
      schema: {
        tags: ["Users"],
        summary: "Update current user profile and preferences",
        body: updateMeSchema,
        response: {
          200: meResponseSchema,
          401: errorEnvelopeSchema,
        },
      },
    },
    async (request) => {
      const user = await User.findById(request.authUser!.id);
      if (!user) {
        throw new Error("Authenticated user disappeared");
      }

      if (request.body.name !== undefined) user.name = request.body.name;
      if (request.body.bio !== undefined) user.bio = request.body.bio;
      if (request.body.avatarUrl !== undefined) {
        user.avatarUrl = request.body.avatarUrl;
      }
      if (request.body.preferences !== undefined) {
        user.preferences = {
          theme:
            request.body.preferences.theme ?? user.preferences?.theme ?? "dark",
          editorFontSize:
            request.body.preferences.editorFontSize ??
            user.preferences?.editorFontSize ??
            14,
          playbackSpeed:
            request.body.preferences.playbackSpeed ??
            user.preferences?.playbackSpeed ??
            1,
        };
      }

      await user.save();
      return { user: toUserDto(user) };
    },
  );

  app.patch(
    "/me/password",
    {
      preHandler: [authenticate],
      schema: {
        tags: ["Users"],
        summary: "Change current user password",
        body: changePasswordSchema,
        response: {
          200: messageResponseSchema,
          400: errorEnvelopeSchema,
          401: errorEnvelopeSchema,
        },
      },
    },
    async (request, reply) => {
      const user = await User.findById(request.authUser!.id);
      if (!user) {
        return reply.code(401).send({ message: "Unauthorized" });
      }

      const storedHash = user.passwordHash || user.password || "";
      const { valid } = await verifyPassword(
        storedHash,
        request.body.currentPassword,
      );
      if (!valid) {
        return reply
          .code(400)
          .send({ message: "Current password is incorrect" });
      }

      user.passwordHash = await hashPassword(request.body.newPassword);
      user.set("password", undefined);
      await user.save();

      await RefreshToken.updateMany(
        { user: user._id, revokedAt: null },
        { $set: { revokedAt: new Date() } },
      );

      await recordAuditLog({
        actorId: user._id,
        actorEmail: user.email,
        action: "user.password_change",
        targetType: "user",
        targetId: String(user._id),
        request,
      });

      return { message: "Password updated" };
    },
  );

  app.delete(
    "/me",
    {
      preHandler: [authenticate],
      schema: {
        tags: ["Users"],
        summary: "Delete current user account",
        response: {
          200: messageResponseSchema,
          401: errorEnvelopeSchema,
        },
      },
    },
    async (request, reply) => {
      const userId = request.authUser!.id;
      await RefreshToken.deleteMany({ user: userId });
      await User.findByIdAndDelete(userId);
      clearRefreshCookie(reply);

      await recordAuditLog({
        actorId: null,
        actorEmail: request.authUser!.email,
        action: "user.self_delete",
        targetType: "user",
        targetId: userId,
        request,
      });

      return { message: "Account deleted" };
    },
  );
};
