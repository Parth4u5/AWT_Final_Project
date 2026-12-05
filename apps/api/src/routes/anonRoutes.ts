import { anonStatusSchema, errorEnvelopeSchema } from "@jsflow/shared";
import type { FastifyPluginAsync } from "fastify";
import type { ZodTypeProvider } from "fastify-type-provider-zod";
import { nanoid } from "nanoid";

import AnonymousUsage from "../models/AnonymousUsage.js";
import { COOKIE_NAMES, setAnonIdCookie } from "../plugins/csrf.js";

const ANON_RUN_LIMIT = 5;
const ANON_TTL_MS = 90 * 24 * 60 * 60 * 1000;

export const anonRoutes: FastifyPluginAsync = async (fastify) => {
  const app = fastify.withTypeProvider<ZodTypeProvider>();

  app.get(
    "/status",
    {
      schema: {
        tags: ["Anonymous"],
        summary: "Inspect server-side anonymous run quota",
        response: {
          200: anonStatusSchema,
        },
      },
    },
    async (request, reply) => {
      let anonId = request.cookies[COOKIE_NAMES.anonId];
      if (!anonId) {
        anonId = nanoid();
        setAnonIdCookie(reply, anonId);
      }

      const record = await AnonymousUsage.findOne({ anonId });
      const runs = Math.min(ANON_RUN_LIMIT, record?.runs ?? 0);

      return {
        anonId,
        runs,
        limit: ANON_RUN_LIMIT,
        remaining: Math.max(0, ANON_RUN_LIMIT - runs),
      };
    },
  );

  app.post(
    "/run",
    {
      schema: {
        tags: ["Anonymous"],
        summary: "Record an anonymous server-tracked run",
        response: {
          200: anonStatusSchema,
          429: errorEnvelopeSchema,
        },
      },
    },
    async (request, reply) => {
      let anonId = request.cookies[COOKIE_NAMES.anonId];
      if (!anonId) {
        anonId = nanoid();
        setAnonIdCookie(reply, anonId);
      }

      const existing = await AnonymousUsage.findOne({ anonId });
      if (existing && existing.runs >= ANON_RUN_LIMIT) {
        return reply.code(429).send({
          message:
            "Anonymous free run limit reached. Please sign up to continue.",
          code: "ANON_LIMIT_REACHED",
        });
      }

      const updated = await AnonymousUsage.findOneAndUpdate(
        { anonId },
        {
          $inc: { runs: 1 },
          $set: {
            lastSeenAt: new Date(),
            expiresAt: new Date(Date.now() + ANON_TTL_MS),
          },
        },
        { upsert: true, returnDocument: "after" },
      );

      const runs = Math.min(ANON_RUN_LIMIT, updated.runs);
      return {
        anonId,
        runs,
        limit: ANON_RUN_LIMIT,
        remaining: Math.max(0, ANON_RUN_LIMIT - runs),
      };
    },
  );
};
