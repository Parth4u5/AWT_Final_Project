import {
  adminStatsSchema,
  adminUserResponseSchema,
  adminUsersQuerySchema,
  auditLogListSchema,
  auditLogQuerySchema,
  contactListQuerySchema,
  contactListSchema,
  contactMessageResponseSchema,
  errorEnvelopeSchema,
  examplesListQuerySchema,
  examplesListSchema,
  messageResponseSchema,
  objectIdParamSchema,
  updateAdminUserSchema,
  updateContactStatusSchema,
  usersListSchema,
} from "@jsflow/shared";
import type { FastifyPluginAsync } from "fastify";
import type { ZodTypeProvider } from "fastify-type-provider-zod";

import AuditLog from "../models/AuditLog.js";
import Challenge from "../models/Challenge.js";
import ContactMessage from "../models/ContactMessage.js";
import Example from "../models/Example.js";
import RefreshToken from "../models/RefreshToken.js";
import {
  toAuditLogDto,
  toContactDto,
  toExampleDto,
  toUserDto,
} from "../models/serializers.js";
import Session from "../models/Session.js";
import User from "../models/User.js";
import {
  authenticate,
  hasPermission,
  requirePermission,
} from "../plugins/rbac.js";
import { recordAuditLog } from "../utils/audit.js";
import {
  buildFilterQuery,
  buildPaginationMeta,
  escapeRegex,
  resolveSort,
} from "../utils/query.js";

export const adminRoutes: FastifyPluginAsync = async (fastify) => {
  const app = fastify.withTypeProvider<ZodTypeProvider>();

  app.get(
    "/users",
    {
      preHandler: [authenticate, requirePermission("users:read")],
      schema: {
        tags: ["Admin"],
        summary: "List users with filtering and pagination",
        querystring: adminUsersQuerySchema,
        response: {
          200: usersListSchema,
        },
      },
    },
    async (request) => {
      const { page, limit, sort, role, status, q } = request.query;
      const filter: Record<string, unknown> = {};
      if (role) filter.role = role;
      if (status) filter.status = status;
      if (q && q.trim() !== "") {
        const regex = new RegExp(escapeRegex(q.trim()), "i");
        filter.$or = [{ name: regex }, { email: regex }];
      }

      const skip = (page - 1) * limit;
      const sortSpec: Record<string, 1 | -1> =
        sort === "oldest"
          ? { createdAt: 1 }
          : sort === "title"
            ? { name: 1 }
            : { createdAt: -1 };

      const [users, total] = await Promise.all([
        User.find(filter).sort(sortSpec).skip(skip).limit(limit),
        User.countDocuments(filter),
      ]);

      return {
        users: users.map((user) => toUserDto(user)),
        pagination: buildPaginationMeta(page, limit, total),
      };
    },
  );

  app.patch(
    "/users/:id",
    {
      preHandler: [authenticate, requirePermission("users:manage-status")],
      schema: {
        tags: ["Admin"],
        summary: "Update a user's role or status (with ban enforcement)",
        params: objectIdParamSchema,
        body: updateAdminUserSchema,
        response: {
          200: adminUserResponseSchema,
          400: errorEnvelopeSchema,
          403: errorEnvelopeSchema,
          404: errorEnvelopeSchema,
        },
      },
    },
    async (request, reply) => {
      if (request.params.id === request.authUser!.id) {
        return reply.code(400).send({
          message: "You cannot modify your own role or status",
        });
      }

      if (
        request.body.role !== undefined &&
        !hasPermission(request.authUser!.role, "users:manage-role")
      ) {
        return reply.code(403).send({
          message: "Only admins can change user roles",
          code: "FORBIDDEN",
        });
      }

      const target = await User.findById(request.params.id);
      if (!target) {
        return reply.code(404).send({ message: "User not found" });
      }

      const previousRole = target.role;
      const previousStatus = target.status;

      if (request.body.role !== undefined) {
        target.role = request.body.role;
      }
      if (request.body.status !== undefined) {
        target.status = request.body.status;
      }
      await target.save();

      if (request.body.status === "banned") {
        await RefreshToken.updateMany(
          { user: target._id, revokedAt: null },
          { $set: { revokedAt: new Date() } },
        );
      }

      if (
        request.body.role !== undefined &&
        request.body.role !== previousRole
      ) {
        await recordAuditLog({
          actorId: request.authUser!.id,
          actorEmail: request.authUser!.email,
          action: "user.role_change",
          targetType: "user",
          targetId: String(target._id),
          meta: { from: previousRole, to: target.role },
          request,
        });
      }

      if (
        request.body.status !== undefined &&
        request.body.status !== previousStatus
      ) {
        await recordAuditLog({
          actorId: request.authUser!.id,
          actorEmail: request.authUser!.email,
          action: target.status === "banned" ? "user.ban" : "user.unban",
          targetType: "user",
          targetId: String(target._id),
          meta: { from: previousStatus, to: target.status },
          request,
        });
      }

      return {
        message: "User updated",
        user: toUserDto(target),
      };
    },
  );

  app.delete(
    "/users/:id",
    {
      preHandler: [authenticate, requirePermission("users:delete")],
      schema: {
        tags: ["Admin"],
        summary: "Delete a user account",
        params: objectIdParamSchema,
        response: {
          200: messageResponseSchema,
          400: errorEnvelopeSchema,
          404: errorEnvelopeSchema,
        },
      },
    },
    async (request, reply) => {
      if (request.params.id === request.authUser!.id) {
        return reply
          .code(400)
          .send({ message: "You cannot delete your own account" });
      }

      const deleted = await User.findByIdAndDelete(request.params.id);
      if (!deleted) {
        return reply.code(404).send({ message: "User not found" });
      }

      await RefreshToken.deleteMany({ user: deleted._id });

      await recordAuditLog({
        actorId: request.authUser!.id,
        actorEmail: request.authUser!.email,
        action: "user.delete",
        targetType: "user",
        targetId: String(deleted._id),
        meta: { email: deleted.email },
        request,
      });

      return { message: "User deleted successfully" };
    },
  );

  app.get(
    "/messages",
    {
      preHandler: [authenticate, requirePermission("messages:read")],
      schema: {
        tags: ["Admin"],
        summary: "List contact messages",
        querystring: contactListQuerySchema,
        response: {
          200: contactListSchema,
        },
      },
    },
    async (request) => {
      const { page, limit, sort, status, q } = request.query;
      const filter: Record<string, unknown> = {};
      if (status) filter.status = status;
      if (q && q.trim() !== "") {
        const regex = new RegExp(escapeRegex(q.trim()), "i");
        filter.$or = [{ name: regex }, { email: regex }, { subject: regex }];
      }

      const skip = (page - 1) * limit;
      const [messages, total] = await Promise.all([
        ContactMessage.find(filter)
          .sort(resolveSort(sort))
          .skip(skip)
          .limit(limit),
        ContactMessage.countDocuments(filter),
      ]);

      return {
        messages: messages.map((msg) => toContactDto(msg)),
        pagination: buildPaginationMeta(page, limit, total),
      };
    },
  );

  app.patch(
    "/messages/:id",
    {
      preHandler: [authenticate, requirePermission("messages:update")],
      schema: {
        tags: ["Admin"],
        summary: "Update contact message status",
        params: objectIdParamSchema,
        body: updateContactStatusSchema,
        response: {
          200: contactMessageResponseSchema,
          404: errorEnvelopeSchema,
        },
      },
    },
    async (request, reply) => {
      const updated = await ContactMessage.findByIdAndUpdate(
        request.params.id,
        { $set: { status: request.body.status } },
        { returnDocument: "after" },
      );

      if (!updated) {
        return reply.code(404).send({ message: "Contact message not found" });
      }

      await recordAuditLog({
        actorId: request.authUser!.id,
        actorEmail: request.authUser!.email,
        action: "contact.status_change",
        targetType: "contact_message",
        targetId: String(updated._id),
        meta: { status: updated.status },
        request,
      });

      return {
        message: "Contact message updated",
        contact: toContactDto(updated),
      };
    },
  );

  app.get(
    "/examples",
    {
      preHandler: [authenticate, requirePermission("examples:write")],
      schema: {
        tags: ["Admin"],
        summary: "List all examples including unpublished",
        querystring: examplesListQuerySchema,
        response: {
          200: examplesListSchema,
        },
      },
    },
    async (request) => {
      const { page, limit, sort } = request.query;
      const filter = buildFilterQuery(request.query, [
        "title",
        "description",
        "tags",
      ]);

      const skip = (page - 1) * limit;
      const [docs, total] = await Promise.all([
        Example.find(filter)
          .populate("author", "name email")
          .populate("createdBy", "name email")
          .sort(resolveSort(sort))
          .skip(skip)
          .limit(limit),
        Example.countDocuments(filter),
      ]);

      return {
        examples: docs.map((doc) => toExampleDto(doc)),
        pagination: buildPaginationMeta(page, limit, total),
      };
    },
  );

  app.get(
    "/stats",
    {
      preHandler: [authenticate, requirePermission("stats:read")],
      schema: {
        tags: ["Admin"],
        summary: "Aggregate platform counts for the admin dashboard",
        response: {
          200: adminStatsSchema,
        },
      },
    },
    async () => {
      const [
        totalUsers,
        activeUsers,
        bannedUsers,
        adminUsers,
        totalExamples,
        publishedExamples,
        totalSessions,
        totalChallenges,
        totalMessages,
        unreadMessages,
      ] = await Promise.all([
        User.countDocuments(),
        User.countDocuments({ status: "active" }),
        User.countDocuments({ status: "banned" }),
        User.countDocuments({ role: "admin" }),
        Example.countDocuments(),
        Example.countDocuments({ isPublished: true }),
        Session.countDocuments(),
        Challenge.countDocuments(),
        ContactMessage.countDocuments(),
        ContactMessage.countDocuments({ status: "new" }),
      ]);

      return {
        users: {
          total: totalUsers,
          active: activeUsers,
          banned: bannedUsers,
          admins: adminUsers,
        },
        examples: {
          total: totalExamples,
          published: publishedExamples,
        },
        sessions: { total: totalSessions },
        challenges: { total: totalChallenges },
        contactMessages: {
          total: totalMessages,
          unread: unreadMessages,
        },
      };
    },
  );

  app.get(
    "/audit-log",
    {
      preHandler: [authenticate, requirePermission("audit:read")],
      schema: {
        tags: ["Admin"],
        summary: "Query the security & moderation audit log",
        querystring: auditLogQuerySchema,
        response: {
          200: auditLogListSchema,
        },
      },
    },
    async (request) => {
      const { page, limit, action, targetType } = request.query;
      const filter: Record<string, unknown> = {};
      if (action) filter.action = action;
      if (targetType) filter.targetType = targetType;

      const skip = (page - 1) * limit;
      const [logs, total] = await Promise.all([
        AuditLog.find(filter)
          .populate("actor", "name email")
          .sort({ createdAt: -1 })
          .skip(skip)
          .limit(limit),
        AuditLog.countDocuments(filter),
      ]);

      return {
        logs: logs.map((entry) => toAuditLogDto(entry)),
        pagination: buildPaginationMeta(page, limit, total),
      };
    },
  );
};
