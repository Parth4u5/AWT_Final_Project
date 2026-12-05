import { ENGINE_VERSION } from "@jsflow/engine";
import {
  challengeResponseSchema,
  challengesListQuerySchema,
  challengesListSchema,
  createChallengeSchema,
  errorEnvelopeSchema,
  messageResponseSchema,
  objectIdParamSchema,
  slugParamSchema,
  submitChallengeResponseSchema,
  submitChallengeSchema,
  updateChallengeSchema,
} from "@jsflow/shared";
import type { FastifyPluginAsync } from "fastify";
import type { ZodTypeProvider } from "fastify-type-provider-zod";
import { type HydratedDocument, Types } from "mongoose";

import Challenge from "../models/Challenge.js";
import Progress, { type IProgress } from "../models/Progress.js";
import { toChallengeDto, toProgressDto } from "../models/serializers.js";
import User from "../models/User.js";
import {
  authenticate,
  hasPermission,
  optionalAuthenticate,
  requirePermission,
} from "../plugins/rbac.js";
import { recordAuditLog } from "../utils/audit.js";
import { gradeSubmission } from "../utils/gradeSubmission.js";
import {
  buildFilterQuery,
  buildPaginationMeta,
  resolveSort,
} from "../utils/query.js";
import { refreshUserStreak } from "../utils/streak.js";

export const challengeRoutes: FastifyPluginAsync = async (fastify) => {
  const app = fastify.withTypeProvider<ZodTypeProvider>();

  app.get(
    "/",
    {
      preHandler: [optionalAuthenticate],
      schema: {
        tags: ["Challenges"],
        summary: "List published challenges with pagination and filtering",
        querystring: challengesListQuerySchema,
        response: { 200: challengesListSchema },
      },
    },
    async (request) => {
      const { page, limit, sort, includeUnpublished } = request.query;
      const filter: Record<string, unknown> = buildFilterQuery(request.query, [
        "title",
        "prompt",
      ]);

      const canSeeUnpublished =
        includeUnpublished === true &&
        request.authUser !== undefined &&
        hasPermission(request.authUser.role, "challenges:write");
      if (!canSeeUnpublished) filter.isPublished = true;

      const skip = (page - 1) * limit;
      const [docs, total] = await Promise.all([
        Challenge.find(filter)
          .populate("author", "name")
          .sort(resolveSort(sort))
          .skip(skip)
          .limit(limit),
        Challenge.countDocuments(filter),
      ]);

      return {
        challenges: docs.map((doc) =>
          toChallengeDto(doc, { includeTests: false }),
        ),
        pagination: buildPaginationMeta(page, limit, total),
      };
    },
  );

  app.post(
    "/",
    {
      preHandler: [authenticate, requirePermission("challenges:write")],
      schema: {
        tags: ["Challenges"],
        summary: "Create a challenge (moderator/admin)",
        body: createChallengeSchema,
        response: {
          201: challengeResponseSchema,
          401: errorEnvelopeSchema,
          403: errorEnvelopeSchema,
          409: errorEnvelopeSchema,
        },
      },
    },
    async (request, reply) => {
      const existing = await Challenge.findOne({ slug: request.body.slug });
      if (existing) {
        return reply.code(409).send({
          message: "A challenge with this slug already exists",
          code: "SLUG_IN_USE",
        });
      }

      let challenge;
      try {
        challenge = await Challenge.create({
          ...request.body,
          engineVersion: request.body.engineVersion ?? ENGINE_VERSION,
          author: new Types.ObjectId(request.authUser!.id),
        });
      } catch (caught) {
        if ((caught as { code?: number }).code === 11000) {
          return reply.code(409).send({
            message: "A challenge with this slug already exists",
            code: "SLUG_IN_USE",
          });
        }
        throw caught;
      }
      await challenge.populate("author", "name email");

      await recordAuditLog({
        actorId: request.authUser!.id,
        actorEmail: request.authUser!.email,
        action: "challenge.create",
        targetType: "challenge",
        targetId: String(challenge._id),
        meta: { slug: challenge.slug },
        request,
      });

      return reply.code(201).send({
        message: "Challenge created",
        challenge: toChallengeDto(challenge, { includeSolution: true }),
      });
    },
  );

  app.get(
    "/:slug",
    {
      preHandler: [optionalAuthenticate],
      schema: {
        tags: ["Challenges"],
        summary: "Fetch a challenge by slug (solution only for authors/admins)",
        params: slugParamSchema,
        response: {
          200: challengeResponseSchema,
          404: errorEnvelopeSchema,
        },
      },
    },
    async (request, reply) => {
      const challenge = await Challenge.findOne({
        slug: request.params.slug,
      }).populate("author", "name");
      if (!challenge) {
        return reply.code(404).send({ message: "Challenge not found" });
      }

      const canWrite =
        request.authUser !== undefined &&
        hasPermission(request.authUser.role, "challenges:write");
      if (!challenge.isPublished && !canWrite) {
        return reply.code(404).send({ message: "Challenge not found" });
      }

      return {
        challenge: toChallengeDto(challenge, {
          includeSolution: canWrite,
          includeTests: canWrite,
        }),
      };
    },
  );

  app.patch(
    "/:id",
    {
      preHandler: [authenticate, requirePermission("challenges:write")],
      schema: {
        tags: ["Challenges"],
        summary: "Update a challenge (moderator/admin)",
        params: objectIdParamSchema,
        body: updateChallengeSchema,
        response: {
          200: challengeResponseSchema,
          401: errorEnvelopeSchema,
          403: errorEnvelopeSchema,
          404: errorEnvelopeSchema,
          409: errorEnvelopeSchema,
        },
      },
    },
    async (request, reply) => {
      if (request.body.slug !== undefined) {
        const clash = await Challenge.findOne({
          slug: request.body.slug,
          _id: { $ne: request.params.id },
        });
        if (clash) {
          return reply.code(409).send({
            message: "A challenge with this slug already exists",
            code: "SLUG_IN_USE",
          });
        }
      }

      let challenge;
      try {
        challenge = await Challenge.findByIdAndUpdate(
          request.params.id,
          { $set: request.body },
          { returnDocument: "after" },
        ).populate("author", "name email");
      } catch (caught) {
        if ((caught as { code?: number }).code === 11000) {
          return reply.code(409).send({
            message: "A challenge with this slug already exists",
            code: "SLUG_IN_USE",
          });
        }
        throw caught;
      }

      if (!challenge) {
        return reply.code(404).send({ message: "Challenge not found" });
      }

      await recordAuditLog({
        actorId: request.authUser!.id,
        actorEmail: request.authUser!.email,
        action: "challenge.update",
        targetType: "challenge",
        targetId: String(challenge._id),
        meta: { fields: Object.keys(request.body) },
        request,
      });

      return {
        message: "Challenge updated",
        challenge: toChallengeDto(challenge, { includeSolution: true }),
      };
    },
  );

  app.delete(
    "/:id",
    {
      preHandler: [authenticate, requirePermission("challenges:delete")],
      schema: {
        tags: ["Challenges"],
        summary: "Delete a challenge (admin)",
        params: objectIdParamSchema,
        response: {
          200: messageResponseSchema,
          401: errorEnvelopeSchema,
          403: errorEnvelopeSchema,
          404: errorEnvelopeSchema,
        },
      },
    },
    async (request, reply) => {
      const challenge = await Challenge.findByIdAndDelete(request.params.id);
      if (!challenge) {
        return reply.code(404).send({ message: "Challenge not found" });
      }

      // Recompute affected users' stats from remaining progress so profile
      // numbers and the leaderboard (which sums xpEarned) stay consistent.
      const affectedUserIds = await Progress.distinct("user", {
        challenge: challenge._id,
        status: "solved",
      });
      await Progress.deleteMany({ challenge: challenge._id });
      for (const userId of affectedUserIds) {
        const [totals] = await Progress.aggregate<{
          xp: number;
          count: number;
        }>([
          { $match: { user: userId, status: "solved" } },
          {
            $group: {
              _id: null,
              xp: { $sum: "$xpEarned" },
              count: { $sum: 1 },
            },
          },
        ]);
        await User.updateOne(
          { _id: userId },
          {
            $set: {
              "stats.xp": totals?.xp ?? 0,
              "stats.completedChallenges": totals?.count ?? 0,
            },
          },
        );
        await refreshUserStreak(userId);
      }

      await recordAuditLog({
        actorId: request.authUser!.id,
        actorEmail: request.authUser!.email,
        action: "challenge.delete",
        targetType: "challenge",
        targetId: String(challenge._id),
        meta: { slug: challenge.slug },
        request,
      });

      return { message: "Challenge deleted successfully" };
    },
  );

  app.post(
    "/:slug/submit",
    {
      preHandler: [authenticate],
      config: {
        rateLimit: {
          max: 30,
          timeWindow: 60_000,
          hook: "preHandler",
          keyGenerator: (request) => request.authUser?.id ?? request.ip,
        },
      },
      schema: {
        tags: ["Challenges"],
        summary: "Grade a submission server-side and record progress/XP",
        params: slugParamSchema,
        body: submitChallengeSchema,
        response: {
          200: submitChallengeResponseSchema,
          401: errorEnvelopeSchema,
          404: errorEnvelopeSchema,
        },
      },
    },
    async (request, reply) => {
      const challenge = await Challenge.findOne({
        slug: request.params.slug,
      });
      const canWrite =
        request.authUser !== undefined &&
        hasPermission(request.authUser.role, "challenges:write");
      if (!challenge || (!challenge.isPublished && !canWrite)) {
        return reply.code(404).send({ message: "Challenge not found" });
      }

      const { grade, error } = gradeSubmission(
        request.body.code,
        challenge.tests,
      );
      const solvedNow = grade.score === 1 && grade.total > 0;

      const userObjectId = new Types.ObjectId(request.authUser!.id);

      // Atomic attempts/bestScore upsert. Concurrent first-submits can race
      // the unique [user, challenge] index (11000) — retry, then the update
      // path applies to the winner's document.
      let progress: HydratedDocument<IProgress> | null = null;
      for (let attempt = 0; attempt < 3 && !progress; attempt += 1) {
        try {
          progress = await Progress.findOneAndUpdate(
            { user: userObjectId, challenge: challenge._id },
            {
              $inc: { attempts: 1 },
              $max: { bestScore: grade.score },
              $setOnInsert: {
                user: userObjectId,
                challenge: challenge._id,
                status: "attempted",
                xpEarned: 0,
                completedAt: null,
              },
            },
            { upsert: true, returnDocument: "after" },
          );
        } catch (caught) {
          if ((caught as { code?: number }).code !== 11000) throw caught;
        }
      }
      if (!progress) {
        throw new Error("Could not record challenge progress");
      }

      // Atomic solved transition: only the request whose guarded update
      // wins awards XP / counts the completion (exactly once, even under
      // concurrent correct submits, and for 0-XP challenges too).
      let xpAwarded = 0;
      let transitioned = false;
      if (solvedNow && progress.status !== "solved") {
        const won = await Progress.findOneAndUpdate(
          { _id: progress._id, status: { $ne: "solved" } },
          {
            $set: {
              status: "solved",
              completedAt: new Date(),
              xpEarned: challenge.xp,
            },
          },
          { returnDocument: "after" },
        );
        if (won) {
          progress = won;
          transitioned = true;
          xpAwarded = challenge.xp;
        }
      }

      if (transitioned) {
        await User.updateOne(
          { _id: request.authUser!.id },
          {
            $inc: {
              "stats.xp": xpAwarded,
              "stats.completedChallenges": 1,
            },
          },
        );
        await refreshUserStreak(request.authUser!.id);
      }

      await recordAuditLog({
        actorId: request.authUser!.id,
        actorEmail: request.authUser!.email,
        action: "challenge.submit",
        targetType: "challenge",
        targetId: String(challenge._id),
        meta: {
          slug: challenge.slug,
          score: grade.score,
          solved: progress.status === "solved",
        },
        request,
      });

      await progress.populate("challenge", "slug title");

      return {
        grade: {
          passed: grade.passed,
          total: grade.total,
          score: grade.score,
          results: grade.results,
          solved: progress.status === "solved",
          xpAwarded,
          ...(error !== undefined ? { error } : {}),
        },
        progress: toProgressDto(progress),
      };
    },
  );
};
