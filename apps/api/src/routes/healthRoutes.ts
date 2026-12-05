import { healthResponseSchema } from "@jsflow/shared";
import type { FastifyPluginAsync } from "fastify";
import type { ZodTypeProvider } from "fastify-type-provider-zod";
import mongoose from "mongoose";

export const healthRoutes: FastifyPluginAsync = async (fastify) => {
  const app = fastify.withTypeProvider<ZodTypeProvider>();

  app.get(
    "/api/health",
    {
      schema: {
        tags: ["System"],
        summary: "Liveness check",
        response: {
          200: healthResponseSchema,
        },
      },
    },
    async () => ({
      status: "ok" as const,
      uptime: process.uptime(),
      timestamp: new Date().toISOString(),
    }),
  );

  app.get(
    "/api/health/ready",
    {
      schema: {
        tags: ["System"],
        summary: "Readiness check (pings MongoDB)",
        response: {
          200: healthResponseSchema,
          503: healthResponseSchema,
        },
      },
    },
    async (_request, reply) => {
      try {
        if (mongoose.connection.readyState !== 1 || !mongoose.connection.db) {
          return reply.code(503).send({
            status: "not_ready",
            db: "disconnected",
            timestamp: new Date().toISOString(),
          });
        }
        await mongoose.connection.db.admin().ping();
        return {
          status: "ready" as const,
          db: "connected" as const,
          timestamp: new Date().toISOString(),
        };
      } catch {
        return reply.code(503).send({
          status: "not_ready",
          db: "disconnected",
          timestamp: new Date().toISOString(),
        });
      }
    },
  );
};
