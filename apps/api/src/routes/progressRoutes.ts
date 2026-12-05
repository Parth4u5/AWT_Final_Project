import { progressListSchema } from "@jsflow/shared";
import type { FastifyPluginAsync } from "fastify";
import type { ZodTypeProvider } from "fastify-type-provider-zod";
import { Types } from "mongoose";

import Progress from "../models/Progress.js";
import { toProgressDto } from "../models/serializers.js";
import { authenticate } from "../plugins/rbac.js";

export const progressRoutes: FastifyPluginAsync = async (fastify) => {
  const app = fastify.withTypeProvider<ZodTypeProvider>();

  app.get(
    "/",
    {
      preHandler: [authenticate],
      schema: {
        tags: ["Progress"],
        summary: "List the current user's challenge progress",
        response: { 200: progressListSchema },
      },
    },
    async (request) => {
      const docs = await Progress.find({
        user: new Types.ObjectId(request.authUser!.id),
      })
        .populate("challenge", "slug title")
        .sort({ updatedAt: -1 });

      return { progress: docs.map((doc) => toProgressDto(doc)) };
    },
  );
};
