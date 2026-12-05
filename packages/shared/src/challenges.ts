import { z } from "zod";

import { challengeTestSchema } from "./anon.js";
import { userStatsSchema } from "./auth.js";
import {
  difficultySchema,
  listQuerySchema,
  paginationMetaSchema,
  queryBooleanSchema,
} from "./common.js";
import { exampleAuthorSchema } from "./examples.js";

export const challengeSchema = z.object({
  id: z.string(),
  slug: z.string(),
  title: z.string(),
  prompt: z.string(),
  starterCode: z.string(),
  solutionCode: z.string().optional(),
  tests: z.array(challengeTestSchema).default([]),
  difficulty: difficultySchema.default("beginner"),
  category: z.string().default("basics"),
  xp: z.number().int().min(0).default(10),
  hints: z.array(z.string()).default([]),
  author: exampleAuthorSchema.optional(),
  isPublished: z.boolean().default(true),
  engineVersion: z.string().default("0.0.0"),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type Challenge = z.infer<typeof challengeSchema>;

export const createChallengeSchema = z.strictObject({
  slug: z
    .string()
    .trim()
    .min(1)
    .max(120)
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Slug must be kebab-case"),
  title: z.string().trim().min(1, "Title is required").max(120),
  prompt: z.string().min(1, "Prompt is required").max(5_000),
  starterCode: z.string().min(1, "Starter code is required").max(20_000),
  solutionCode: z.string().max(20_000).default(""),
  tests: z.array(challengeTestSchema).max(50).default([]),
  difficulty: difficultySchema.default("beginner"),
  category: z.string().trim().min(1).max(50).default("basics"),
  xp: z.number().int().min(0).max(10_000).default(10),
  hints: z.array(z.string().trim().min(1).max(300)).max(10).default([]),
  isPublished: z.boolean().default(true),
  engineVersion: z.string().trim().max(32).optional(),
});
export type CreateChallengeInput = z.infer<typeof createChallengeSchema>;

/**
 * Hand-written (not `.partial()` of create): partialling a schema with
 * `.default()`s keeps those defaults, so a PATCH of one field would reset
 * every defaulted field (solutionCode, tests, xp, …) to its default.
 */
export const updateChallengeSchema = z
  .strictObject({
    slug: z
      .string()
      .trim()
      .min(1)
      .max(120)
      .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Slug must be kebab-case")
      .optional(),
    title: z.string().trim().min(1).max(120).optional(),
    prompt: z.string().min(1).max(5_000).optional(),
    starterCode: z.string().min(1).max(20_000).optional(),
    solutionCode: z.string().max(20_000).optional(),
    tests: z.array(challengeTestSchema).max(50).optional(),
    difficulty: difficultySchema.optional(),
    category: z.string().trim().min(1).max(50).optional(),
    xp: z.number().int().min(0).max(10_000).optional(),
    hints: z.array(z.string().trim().min(1).max(300)).max(10).optional(),
    isPublished: z.boolean().optional(),
    engineVersion: z.string().trim().max(32).optional(),
  })
  .refine((value) => Object.keys(value).length > 0, {
    message: "At least one field is required",
  });
export type UpdateChallengeInput = z.infer<typeof updateChallengeSchema>;

export const challengesListQuerySchema = listQuerySchema.extend({
  includeUnpublished: queryBooleanSchema,
});
export type ChallengesListQuery = z.infer<typeof challengesListQuerySchema>;

export const challengeResponseSchema = z.object({
  message: z.string().optional(),
  challenge: challengeSchema,
});
export type ChallengeResponse = z.infer<typeof challengeResponseSchema>;

export const challengesListSchema = z.object({
  challenges: z.array(challengeSchema),
  pagination: paginationMetaSchema,
});
export type ChallengesListResponse = z.infer<typeof challengesListSchema>;

export const submitChallengeSchema = z.strictObject({
  code: z.string().min(1, "Code is required").max(20_000),
});
export type SubmitChallengeInput = z.infer<typeof submitChallengeSchema>;

export const gradeResultSchema = z.object({
  passed: z.number().int().min(0),
  total: z.number().int().min(0),
  score: z.number().min(0).max(1),
  results: z.array(z.boolean()),
  solved: z.boolean(),
  xpAwarded: z.number().int().min(0),
  error: z.string().optional(),
});
export type GradeResultDto = z.infer<typeof gradeResultSchema>;

export const progressSchema = z.object({
  id: z.string(),
  challengeId: z.string(),
  slug: z.string().optional(),
  title: z.string().optional(),
  status: z.enum(["attempted", "solved"]),
  attempts: z.number().int().min(0),
  bestScore: z.number().min(0).max(1),
  xpEarned: z.number().int().min(0).default(0),
  completedAt: z.string().nullable(),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type Progress = z.infer<typeof progressSchema>;

export const submitChallengeResponseSchema = z.object({
  message: z.string().optional(),
  grade: gradeResultSchema,
  progress: progressSchema,
});
export type SubmitChallengeResponse = z.infer<
  typeof submitChallengeResponseSchema
>;

export const progressListSchema = z.object({
  progress: z.array(progressSchema),
});
export type ProgressListResponse = z.infer<typeof progressListSchema>;

export const leaderboardRangeSchema = z.enum(["week", "month", "all"]);
export type LeaderboardRange = z.infer<typeof leaderboardRangeSchema>;

export const leaderboardQuerySchema = z.object({
  range: leaderboardRangeSchema.default("all"),
});
export type LeaderboardQuery = z.infer<typeof leaderboardQuerySchema>;

export const leaderboardEntrySchema = z.object({
  rank: z.number().int().min(1),
  userId: z.string(),
  name: z.string(),
  xp: z.number().int().min(0),
  solved: z.number().int().min(0),
});
export type LeaderboardEntry = z.infer<typeof leaderboardEntrySchema>;

export const leaderboardSchema = z.object({
  range: leaderboardRangeSchema,
  entries: z.array(leaderboardEntrySchema),
});
export type LeaderboardResponse = z.infer<typeof leaderboardSchema>;

export const publicProfileSchema = z.object({
  id: z.string(),
  name: z.string(),
  avatarUrl: z.string().default(""),
  bio: z.string().default(""),
  role: z.enum(["user", "moderator", "admin"]),
  stats: userStatsSchema,
  createdAt: z.string(),
});
export type PublicProfile = z.infer<typeof publicProfileSchema>;

export const publicProfileResponseSchema = z.object({
  user: publicProfileSchema,
});
export type PublicProfileResponse = z.infer<typeof publicProfileResponseSchema>;
