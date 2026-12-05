import { z } from "zod";

import {
  difficultySchema,
  listQuerySchema,
  paginationMetaSchema,
  queryBooleanSchema,
} from "./common.js";

export const exampleAuthorSchema = z.union([
  z.object({
    id: z.string(),
    name: z.string(),
    email: z.string().optional(),
  }),
  z.string(),
]);
export type ExampleAuthor = z.infer<typeof exampleAuthorSchema>;

export const exampleStatsSchema = z.object({
  views: z.number().int().min(0).default(0),
  runs: z.number().int().min(0).default(0),
  likes: z.number().int().min(0).default(0),
});
export type ExampleStats = z.infer<typeof exampleStatsSchema>;

export const exampleSchema = z.object({
  id: z.string(),
  title: z.string(),
  code: z.string(),
  description: z.string().default(""),
  category: z.string().default("basics"),
  difficulty: difficultySchema.default("beginner"),
  tags: z.array(z.string()).default([]),
  author: exampleAuthorSchema,
  isPublished: z.boolean().default(true),
  expectedOutput: z.array(z.string()).default([]),
  stats: exampleStatsSchema.default({ views: 0, runs: 0, likes: 0 }),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type Example = z.infer<typeof exampleSchema>;

export const createExampleSchema = z.strictObject({
  title: z.string().trim().min(1, "Title is required").max(120),
  code: z.string().min(1, "Code is required").max(20_000),
  description: z.string().trim().max(500).default(""),
  category: z.string().trim().min(1).max(50).default("basics"),
  difficulty: difficultySchema.default("beginner"),
  tags: z.array(z.string().trim().min(1).max(30)).max(10).default([]),
  isPublished: z.boolean().default(true),
  expectedOutput: z.array(z.string()).max(100).default([]),
});
export type CreateExampleInput = z.infer<typeof createExampleSchema>;

/**
 * Hand-written (not `.partial()` of create) for the same reason as
 * `updateChallengeSchema`: partialling keeps `.default()`s, so a one-field
 * PATCH would silently reset every defaulted field.
 */
export const updateExampleSchema = z
  .strictObject({
    title: z.string().trim().min(1).max(120).optional(),
    code: z.string().min(1).max(20_000).optional(),
    description: z.string().trim().max(500).optional(),
    category: z.string().trim().min(1).max(50).optional(),
    difficulty: difficultySchema.optional(),
    tags: z.array(z.string().trim().min(1).max(30)).max(10).optional(),
    isPublished: z.boolean().optional(),
    expectedOutput: z.array(z.string()).max(100).optional(),
  })
  .refine((value) => Object.keys(value).length > 0, {
    message: "At least one field is required",
  });
export type UpdateExampleInput = z.infer<typeof updateExampleSchema>;

export const examplesListQuerySchema = listQuerySchema.extend({
  includeUnpublished: queryBooleanSchema,
});
export type ExamplesListQuery = z.infer<typeof examplesListQuerySchema>;

export const examplesListSchema = z.object({
  examples: z.array(exampleSchema),
  pagination: paginationMetaSchema,
});
export type ExamplesListResponse = z.infer<typeof examplesListSchema>;

export const exampleResponseSchema = z.object({
  message: z.string().optional(),
  example: exampleSchema,
});
export type ExampleResponse = z.infer<typeof exampleResponseSchema>;

export const rateExampleSchema = z.strictObject({
  stars: z.number().int().min(1).max(5),
  comment: z.string().trim().max(500).optional(),
});
export type RateExampleInput = z.infer<typeof rateExampleSchema>;
