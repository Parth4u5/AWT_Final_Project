import { z } from "zod";

import {
  listQuerySchema,
  paginationMetaSchema,
  queryBooleanSchema,
} from "./common.js";

export const sessionOwnerSchema = z.union([
  z.object({
    id: z.string(),
    name: z.string(),
    email: z.string().optional(),
  }),
  z.string(),
]);
export type SessionOwner = z.infer<typeof sessionOwnerSchema>;

export const sessionStatsSchema = z.object({
  views: z.number().int().min(0).default(0),
  forks: z.number().int().min(0).default(0),
});
export type SessionStats = z.infer<typeof sessionStatsSchema>;

export const sessionSchema = z.object({
  id: z.string(),
  title: z.string(),
  code: z.string(),
  language: z.literal("javascript").default("javascript"),
  engineVersion: z.string().default("0.0.0"),
  eventSnapshot: z.array(z.unknown()).default([]),
  tags: z.array(z.string()).default([]),
  isPublic: z.boolean().default(false),
  slug: z.string(),
  forkedFrom: z.string().nullable().default(null),
  owner: sessionOwnerSchema,
  stats: sessionStatsSchema.default({ views: 0, forks: 0 }),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type Session = z.infer<typeof sessionSchema>;

export const createSessionSchema = z.strictObject({
  title: z.string().trim().min(1, "Title is required").max(120),
  code: z.string().min(1, "Code is required").max(20_000),
  engineVersion: z.string().trim().max(32).optional(),
  eventSnapshot: z.array(z.unknown()).max(100_000).optional(),
  tags: z.array(z.string().trim().min(1).max(30)).max(10).default([]),
  isPublic: z.boolean().default(false),
});
export type CreateSessionInput = z.infer<typeof createSessionSchema>;

export const updateSessionSchema = z
  .strictObject({
    title: z.string().trim().min(1).max(120).optional(),
    code: z.string().min(1).max(20_000).optional(),
    engineVersion: z.string().trim().max(32).optional(),
    eventSnapshot: z.array(z.unknown()).max(100_000).optional(),
    tags: z.array(z.string().trim().min(1).max(30)).max(10).optional(),
    isPublic: z.boolean().optional(),
  })
  .refine((value) => Object.keys(value).length > 0, {
    message: "At least one field is required",
  });
export type UpdateSessionInput = z.infer<typeof updateSessionSchema>;

// No category/difficulty: those list filters don't exist on sessions and
// would silently empty the caller's list if passed through to the query.
export const sessionsListQuerySchema = listQuerySchema
  .omit({ category: true, difficulty: true })
  .extend({
    publicOnly: queryBooleanSchema,
  });
export type SessionsListQuery = z.infer<typeof sessionsListQuerySchema>;

export const sessionResponseSchema = z.object({
  message: z.string().optional(),
  session: sessionSchema,
});
export type SessionResponse = z.infer<typeof sessionResponseSchema>;

export const sessionsListSchema = z.object({
  sessions: z.array(sessionSchema),
  pagination: paginationMetaSchema,
});
export type SessionsListResponse = z.infer<typeof sessionsListSchema>;

export const slugSessionParamSchema = z.object({
  slug: z.string().trim().min(1).max(120),
});
export type SlugSessionParam = z.infer<typeof slugSessionParamSchema>;
