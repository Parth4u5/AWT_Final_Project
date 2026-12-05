import {
  createExampleSchema,
  errorEnvelopeSchema,
  exampleResponseSchema,
  examplesListQuerySchema,
  examplesListSchema,
  messageResponseSchema,
  objectIdParamSchema,
  rateExampleSchema,
  updateExampleSchema,
} from "@jsflow/shared";
import type { FastifyPluginAsync } from "fastify";
import type { ZodTypeProvider } from "fastify-type-provider-zod";
import { Types } from "mongoose";

import Example from "../models/Example.js";
import Rating from "../models/Rating.js";
import { toExampleDto } from "../models/serializers.js";
import {
  authenticate,
  hasPermission,
  optionalAuthenticate,
  requirePermission,
} from "../plugins/rbac.js";
import { recordAuditLog } from "../utils/audit.js";
import {
  buildFilterQuery,
  buildPaginationMeta,
  resolveSort,
} from "../utils/query.js";

export const exampleRoutes: FastifyPluginAsync = async (fastify) => {
  const app = fastify.withTypeProvider<ZodTypeProvider>();

  app.get(
    "/",
    {
      preHandler: [optionalAuthenticate],
      schema: {
        tags: ["Examples"],
        summary: "List examples with pagination, filtering, and sorting",
        querystring: examplesListQuerySchema,
        response: {
          200: examplesListSchema,
        },
      },
    },
    async (request) => {
      const { page, limit, sort, includeUnpublished } = request.query;
      const filter = buildFilterQuery(request.query, [
        "title",
        "description",
        "tags",
      ]);

      const canSeeUnpublished =
        includeUnpublished === true &&
        request.authUser !== undefined &&
        hasPermission(request.authUser.role, "examples:write");

      if (!canSeeUnpublished) {
        filter.isPublished = true;
      }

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

  app.post(
    "/",
    {
      preHandler: [authenticate, requirePermission("examples:write")],
      schema: {
        tags: ["Examples"],
        summary: "Create a new code example",
        body: createExampleSchema,
        response: {
          201: exampleResponseSchema,
          401: errorEnvelopeSchema,
          403: errorEnvelopeSchema,
        },
      },
    },
    async (request, reply) => {
      const example = await Example.create({
        ...request.body,
        author: new Types.ObjectId(request.authUser!.id),
      });

      await recordAuditLog({
        actorId: request.authUser!.id,
        actorEmail: request.authUser!.email,
        action: "example.create",
        targetType: "example",
        targetId: String(example._id),
        meta: { title: example.title },
        request,
      });

      return reply.code(201).send({
        message: "Example created",
        example: toExampleDto(example),
      });
    },
  );

  app.patch(
    "/:id",
    {
      preHandler: [authenticate, requirePermission("examples:write")],
      schema: {
        tags: ["Examples"],
        summary: "Update an existing example",
        params: objectIdParamSchema,
        body: updateExampleSchema,
        response: {
          200: exampleResponseSchema,
          404: errorEnvelopeSchema,
        },
      },
    },
    async (request, reply) => {
      const example = await Example.findByIdAndUpdate(
        request.params.id,
        { $set: request.body },
        { returnDocument: "after" },
      ).populate("author", "name email");

      if (!example) {
        return reply.code(404).send({ message: "Example not found" });
      }

      await recordAuditLog({
        actorId: request.authUser!.id,
        actorEmail: request.authUser!.email,
        action: "example.update",
        targetType: "example",
        targetId: String(example._id),
        meta: { fields: Object.keys(request.body) },
        request,
      });

      return {
        message: "Example updated",
        example: toExampleDto(example),
      };
    },
  );

  app.delete(
    "/:id",
    {
      preHandler: [authenticate, requirePermission("examples:delete")],
      schema: {
        tags: ["Examples"],
        summary: "Delete an example",
        params: objectIdParamSchema,
        response: {
          200: messageResponseSchema,
          404: errorEnvelopeSchema,
        },
      },
    },
    async (request, reply) => {
      const example = await Example.findByIdAndDelete(request.params.id);
      if (!example) {
        return reply.code(404).send({ message: "Example not found" });
      }

      await recordAuditLog({
        actorId: request.authUser!.id,
        actorEmail: request.authUser!.email,
        action: "example.delete",
        targetType: "example",
        targetId: String(example._id),
        meta: { title: example.title },
        request,
      });

      return { message: "Example deleted successfully" };
    },
  );

  app.post(
    "/:id/like",
    {
      preHandler: [authenticate],
      schema: {
        tags: ["Examples"],
        summary: "Like an example",
        params: objectIdParamSchema,
        response: {
          200: exampleResponseSchema,
          404: errorEnvelopeSchema,
        },
      },
    },
    async (request, reply) => {
      const example = await Example.findByIdAndUpdate(
        request.params.id,
        { $inc: { "stats.likes": 1 } },
        { returnDocument: "after" },
      ).populate("author", "name email");

      if (!example) {
        return reply.code(404).send({ message: "Example not found" });
      }

      return { example: toExampleDto(example) };
    },
  );

  app.post(
    "/:id/rate",
    {
      preHandler: [authenticate],
      schema: {
        tags: ["Examples"],
        summary: "Rate or comment on an example",
        params: objectIdParamSchema,
        body: rateExampleSchema,
        response: {
          200: messageResponseSchema,
          404: errorEnvelopeSchema,
        },
      },
    },
    async (request, reply) => {
      const example = await Example.findById(request.params.id);
      if (!example) {
        return reply.code(404).send({ message: "Example not found" });
      }

      await Rating.findOneAndUpdate(
        { user: request.authUser!.id, example: example._id },
        {
          $set: {
            stars: request.body.stars,
            comment: request.body.comment ?? "",
          },
        },
        { upsert: true, returnDocument: "after" },
      );

      return { message: "Rating saved" };
    },
  );
};
