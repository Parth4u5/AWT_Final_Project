import { leaderboardQuerySchema, leaderboardSchema } from "@jsflow/shared";
import type { FastifyPluginAsync } from "fastify";
import type { ZodTypeProvider } from "fastify-type-provider-zod";

import Progress from "../models/Progress.js";

const RANGE_DAYS = { week: 7, month: 30 } as const;

interface LeaderboardRow {
  userId: string;
  name: string;
  xp: number;
  solved: number;
}

export const leaderboardRoutes: FastifyPluginAsync = async (fastify) => {
  const app = fastify.withTypeProvider<ZodTypeProvider>();

  app.get(
    "/",
    {
      schema: {
        tags: ["Leaderboard"],
        summary: "Rank users by XP earned in the selected range",
        querystring: leaderboardQuerySchema,
        response: { 200: leaderboardSchema },
      },
    },
    async (request) => {
      const { range } = request.query;
      const match: Record<string, unknown> = {
        status: "solved",
        xpEarned: { $gt: 0 },
      };
      if (range !== "all") {
        const start = new Date(Date.now() - RANGE_DAYS[range] * 86_400_000);
        match.completedAt = { $gte: start };
      }

      const rows = await Progress.aggregate<LeaderboardRow>([
        { $match: match },
        {
          $group: {
            _id: "$user",
            xp: { $sum: "$xpEarned" },
            solved: { $sum: 1 },
          },
        },
        { $sort: { xp: -1, solved: -1, _id: 1 } },
        { $limit: 50 },
        {
          $lookup: {
            from: "users",
            localField: "_id",
            foreignField: "_id",
            as: "userDoc",
          },
        },
        { $unwind: "$userDoc" },
        {
          $project: {
            _id: 0,
            userId: { $toString: "$_id" },
            name: "$userDoc.name",
            xp: 1,
            solved: 1,
          },
        },
      ]);

      return {
        range,
        entries: rows.map((row, index) => ({
          rank: index + 1,
          userId: row.userId,
          name: row.name,
          xp: row.xp,
          solved: row.solved,
        })),
      };
    },
  );
};
