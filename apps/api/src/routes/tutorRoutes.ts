import {
  errorEnvelopeSchema,
  tutorRequestSchema,
  tutorStatusSchema,
} from "@jsflow/shared";
import type { FastifyPluginAsync } from "fastify";
import type { ZodTypeProvider } from "fastify-type-provider-zod";

import type { Env } from "../config/env.js";
import {
  DEFAULT_OPENROUTER_BASE_URL,
  DEFAULT_OPENROUTER_CHEAP_MODEL,
  DEFAULT_OPENROUTER_MODEL,
} from "../config/env.js";
import TutorCache from "../models/TutorCache.js";
import { authenticate } from "../plugins/rbac.js";
import { recordAuditLog } from "../utils/audit.js";
import { streamChatCompletion } from "../utils/openRouter.js";
import { buildTutorMessages, tutorCacheKey } from "../utils/tutorPrompt.js";

export interface TutorRouteOptions {
  env: Env;
}

const CACHE_TTL_MS = 30 * 86_400_000;
const TUTOR_RATE_LIMIT = { max: 50, timeWindow: 86_400_000 };

export const tutorRoutes: FastifyPluginAsync<TutorRouteOptions> = async (
  fastify,
  options,
) => {
  const app = fastify.withTypeProvider<ZodTypeProvider>();
  const env = options.env;

  app.get(
    "/status",
    {
      schema: {
        tags: ["Tutor"],
        summary: "Whether the AI tutor is configured (never exposes the key)",
        response: { 200: tutorStatusSchema },
      },
    },
    async () => ({
      enabled: Boolean(env.OPENROUTER_API_KEY),
      model: env.OPENROUTER_MODEL ?? DEFAULT_OPENROUTER_MODEL,
    }),
  );

  app.post(
    "/explain",
    {
      preHandler: [authenticate],
      config: {
        rateLimit: {
          ...TUTOR_RATE_LIMIT,
          keyGenerator: (request) => request.authUser?.id ?? request.ip,
        },
      },
      schema: {
        tags: ["Tutor"],
        summary: "Stream an AI explanation of the current step (SSE)",
        body: tutorRequestSchema,
        response: {
          401: errorEnvelopeSchema,
          503: errorEnvelopeSchema,
        },
      },
    },
    async (request, reply) => {
      const apiKey = env.OPENROUTER_API_KEY;
      if (!apiKey) {
        return reply.code(503).send({
          message: "AI tutor is not configured",
          code: "TUTOR_UNAVAILABLE",
        });
      }

      const reqBody = request.body;
      const model =
        reqBody.mode === "quiz-me"
          ? (env.OPENROUTER_CHEAP_MODEL ?? DEFAULT_OPENROUTER_CHEAP_MODEL)
          : (env.OPENROUTER_MODEL ?? DEFAULT_OPENROUTER_MODEL);
      const cacheKey = tutorCacheKey(reqBody);

      reply.hijack();
      reply.raw.writeHead(200, {
        "Content-Type": "text/event-stream",
        "Cache-Control": "no-cache, no-transform",
        Connection: "keep-alive",
      });
      const writeEvent = (payload: Record<string, unknown>): void => {
        reply.raw.write(`data: ${JSON.stringify(payload)}\n\n`);
      };

      const abort = new AbortController();
      const onClose = () => abort.abort();
      request.raw.once("close", onClose);

      let answer = "";
      let cached = false;
      try {
        const cachedDoc = await TutorCache.findOne({
          key: cacheKey,
          expiresAt: { $gt: new Date() },
        });

        if (cachedDoc) {
          cached = true;
          answer = cachedDoc.answer;
          writeEvent({ type: "delta", text: answer });
        } else {
          const { system, user } = buildTutorMessages(reqBody);
          // Free providers are flaky: they can 429, or a reasoning model can
          // spend the whole budget thinking and emit no content. One silent
          // retry is safe while nothing has been written to the client yet.
          for (let attempt = 0; attempt < 2 && answer === ""; attempt += 1) {
            try {
              const stream = await streamChatCompletion({
                baseUrl: env.OPENROUTER_BASE_URL ?? DEFAULT_OPENROUTER_BASE_URL,
                apiKey,
                model,
                messages: [
                  { role: "system", content: system },
                  { role: "user", content: user },
                ],
                maxTokens: reqBody.mode === "quiz-me" ? 600 : 1500,
                signal: abort.signal,
              });
              for await (const delta of stream) {
                if (abort.signal.aborted) break;
                answer += delta;
                writeEvent({ type: "delta", text: delta });
              }
            } catch (caught) {
              if (answer !== "" || attempt > 0 || abort.signal.aborted) {
                throw caught;
              }
            }
          }
          if (!abort.signal.aborted && answer !== "") {
            await TutorCache.updateOne(
              { key: cacheKey },
              {
                $set: {
                  answer,
                  model,
                  mode: reqBody.mode,
                  expiresAt: new Date(Date.now() + CACHE_TTL_MS),
                },
              },
              { upsert: true },
            );
          }
        }

        if (!abort.signal.aborted) {
          writeEvent({ type: "done", cached, model });
        }
      } catch (error) {
        if (!abort.signal.aborted) {
          writeEvent({
            type: "error",
            message:
              error instanceof Error ? error.message : "Tutor request failed",
          });
        }
      } finally {
        request.raw.off("close", onClose);
        try {
          reply.raw.end();
        } catch {
          // Client already gone.
        }
      }

      await recordAuditLog({
        actorId: request.authUser!.id,
        actorEmail: request.authUser!.email,
        action: "tutor.explain",
        targetType: "tutor",
        targetId: cacheKey,
        meta: { mode: reqBody.mode, cached, answerLength: answer.length },
        request,
      });

      return reply;
    },
  );
};
