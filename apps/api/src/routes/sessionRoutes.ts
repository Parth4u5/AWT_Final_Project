import { ENGINE_VERSION } from "@jsflow/engine";
import {
  createSessionSchema,
  errorEnvelopeSchema,
  messageResponseSchema,
  objectIdParamSchema,
  sessionResponseSchema,
  sessionsListQuerySchema,
  sessionsListSchema,
  slugSessionParamSchema,
  updateSessionSchema,
} from "@jsflow/shared";
import type { FastifyPluginAsync } from "fastify";
import type { ZodTypeProvider } from "fastify-type-provider-zod";
import { Types } from "mongoose";
import { nanoid } from "nanoid";

import { toSessionDto } from "../models/serializers.js";
import Session from "../models/Session.js";
import { authenticate, optionalAuthenticate } from "../plugins/rbac.js";
import { recordAuditLog } from "../utils/audit.js";
import {
  buildFilterQuery,
  buildPaginationMeta,
  resolveSort,
} from "../utils/query.js";

export const sessionRoutes: FastifyPluginAsync = async (fastify) => {
  const app = fastify.withTypeProvider<ZodTypeProvider>();

  app.get(
    "/",
    {
      preHandler: [authenticate],
      schema: {
        tags: ["Sessions"],
        summary: "List the current user's saved sessions",
        querystring: sessionsListQuerySchema,
        response: { 200: sessionsListSchema },
      },
    },
    async (request) => {
      const { page, limit, sort, publicOnly } = request.query;
      const filter: Record<string, unknown> = {
        ...buildFilterQuery(request.query, ["title", "tags"]),
        owner: new Types.ObjectId(request.authUser!.id),
      };
      if (publicOnly === true) filter.isPublic = true;

      const skip = (page - 1) * limit;
      const [docs, total] = await Promise.all([
        Session.find(filter)
          .populate("owner", "name email")
          .sort(resolveSort(sort))
          .skip(skip)
          .limit(limit),
        Session.countDocuments(filter),
      ]);

      return {
        sessions: docs.map((doc) => toSessionDto(doc)),
        pagination: buildPaginationMeta(page, limit, total),
      };
    },
  );

  app.post(
    "/",
    {
      preHandler: [authenticate],
      config: {
        rateLimit: {
          max: 60,
          timeWindow: 60_000,
          hook: "preHandler",
          keyGenerator: (request) => request.authUser?.id ?? request.ip,
        },
      },
      schema: {
        tags: ["Sessions"],
        summary: "Save a new playground session",
        body: createSessionSchema,
        response: {
          201: sessionResponseSchema,
          401: errorEnvelopeSchema,
        },
      },
    },
    async (request, reply) => {
      const session = await Session.create({
        title: request.body.title,
        code: request.body.code,
        lang: "javascript",
        engineVersion: request.body.engineVersion ?? ENGINE_VERSION,
        eventSnapshot: request.body.eventSnapshot ?? [],
        tags: request.body.tags,
        isPublic: request.body.isPublic,
        slug: nanoid(),
        forkedFrom: null,
        owner: new Types.ObjectId(request.authUser!.id),
      });
      await session.populate("owner", "name email");

      await recordAuditLog({
        actorId: request.authUser!.id,
        actorEmail: request.authUser!.email,
        action: "session.create",
        targetType: "session",
        targetId: String(session._id),
        meta: { slug: session.slug },
        request,
      });

      return reply.code(201).send({
        message: "Session saved",
        session: toSessionDto(session),
      });
    },
  );

  app.get(
    "/:slug",
    {
      preHandler: [optionalAuthenticate],
      schema: {
        tags: ["Sessions"],
        summary: "Fetch a public (or own) session by slug",
        params: slugSessionParamSchema,
        response: {
          200: sessionResponseSchema,
          404: errorEnvelopeSchema,
        },
      },
    },
    async (request, reply) => {
      const session = await Session.findOne({
        slug: request.params.slug,
      }).populate("owner", "name");
      if (!session) {
        return reply.code(404).send({ message: "Session not found" });
      }

      // Owner may be null when the account was deleted after saving.
      const populatedOwner = session.owner as unknown as {
        _id?: unknown;
      } | null;
      const ownerId =
        populatedOwner && typeof populatedOwner === "object"
          ? String(populatedOwner._id ?? "")
          : String(session.owner ?? "");
      const isOwner =
        request.authUser !== undefined && ownerId === request.authUser.id;
      if (!session.isPublic && !isOwner) {
        return reply.code(404).send({ message: "Session not found" });
      }

      if (session.isPublic && !isOwner) {
        await Session.updateOne(
          { _id: session._id },
          { $inc: { "stats.views": 1 } },
        );
        session.stats.views += 1;
      }

      return { session: toSessionDto(session) };
    },
  );

  app.patch(
    "/:id",
    {
      preHandler: [authenticate],
      schema: {
        tags: ["Sessions"],
        summary: "Update one of the current user's sessions",
        params: objectIdParamSchema,
        body: updateSessionSchema,
        response: {
          200: sessionResponseSchema,
          401: errorEnvelopeSchema,
          404: errorEnvelopeSchema,
        },
      },
    },
    async (request, reply) => {
      const session = await Session.findOneAndUpdate(
        {
          _id: request.params.id,
          owner: new Types.ObjectId(request.authUser!.id),
        },
        { $set: request.body },
        { returnDocument: "after" },
      ).populate("owner", "name email");

      if (!session) {
        return reply.code(404).send({ message: "Session not found" });
      }

      await recordAuditLog({
        actorId: request.authUser!.id,
        actorEmail: request.authUser!.email,
        action: "session.update",
        targetType: "session",
        targetId: String(session._id),
        meta: { fields: Object.keys(request.body) },
        request,
      });

      return {
        message: "Session updated",
        session: toSessionDto(session),
      };
    },
  );

  app.delete(
    "/:id",
    {
      preHandler: [authenticate],
      schema: {
        tags: ["Sessions"],
        summary: "Delete one of the current user's sessions",
        params: objectIdParamSchema,
        response: {
          200: messageResponseSchema,
          401: errorEnvelopeSchema,
          404: errorEnvelopeSchema,
        },
      },
    },
    async (request, reply) => {
      const session = await Session.findOneAndDelete({
        _id: request.params.id,
        owner: new Types.ObjectId(request.authUser!.id),
      });
      if (!session) {
        return reply.code(404).send({ message: "Session not found" });
      }

      await recordAuditLog({
        actorId: request.authUser!.id,
        actorEmail: request.authUser!.email,
        action: "session.delete",
        targetType: "session",
        targetId: String(session._id),
        meta: { slug: session.slug },
        request,
      });

      return { message: "Session deleted successfully" };
    },
  );

  app.post(
    "/:id/fork",
    {
      preHandler: [authenticate],
      schema: {
        tags: ["Sessions"],
        summary: "Fork a public (or own) session into the caller's account",
        params: objectIdParamSchema,
        response: {
          201: sessionResponseSchema,
          401: errorEnvelopeSchema,
          404: errorEnvelopeSchema,
        },
      },
    },
    async (request, reply) => {
      const source = await Session.findById(request.params.id);
      const isOwner =
        source !== null && String(source.owner) === request.authUser!.id;
      if (!source || (!source.isPublic && !isOwner)) {
        return reply.code(404).send({ message: "Session not found" });
      }

      const fork = await Session.create({
        title: source.title,
        code: source.code,
        lang: "javascript",
        engineVersion: source.engineVersion,
        eventSnapshot: source.eventSnapshot,
        tags: source.tags,
        isPublic: false,
        slug: nanoid(),
        forkedFrom: source._id,
        owner: new Types.ObjectId(request.authUser!.id),
      });
      await fork.populate("owner", "name email");

      await Session.updateOne(
        { _id: source._id },
        { $inc: { "stats.forks": 1 } },
      );

      await recordAuditLog({
        actorId: request.authUser!.id,
        actorEmail: request.authUser!.email,
        action: "session.fork",
        targetType: "session",
        targetId: String(fork._id),
        meta: { sourceId: String(source._id), sourceSlug: source.slug },
        request,
      });

      return reply.code(201).send({
        message: "Session forked",
        session: toSessionDto(fork),
      });
    },
  );
};
