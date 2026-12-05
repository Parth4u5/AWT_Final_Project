import { z } from "zod";

export const userRoleSchema = z.enum(["user", "moderator", "admin"]);
export type UserRole = z.infer<typeof userRoleSchema>;

export const userStatusSchema = z.enum(["active", "banned"]);
export type UserStatus = z.infer<typeof userStatusSchema>;

export const difficultySchema = z.enum([
  "beginner",
  "intermediate",
  "advanced",
]);
export type Difficulty = z.infer<typeof difficultySchema>;

export const sortOrderSchema = z.enum(["newest", "oldest", "title", "popular"]);
export type SortOrder = z.infer<typeof sortOrderSchema>;

export const listQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  sort: sortOrderSchema.default("newest"),
  q: z.string().trim().max(100).optional(),
  category: z.string().trim().max(50).optional(),
  difficulty: difficultySchema.optional(),
});
export type ListQuery = z.infer<typeof listQuerySchema>;

export const paginationMetaSchema = z.object({
  page: z.number().int().min(1),
  limit: z.number().int().min(1),
  total: z.number().int().min(0),
  totalPages: z.number().int().min(0),
});
export type PaginationMeta = z.infer<typeof paginationMetaSchema>;

export const errorEnvelopeSchema = z.object({
  message: z.string(),
  code: z.string().optional(),
  details: z.unknown().optional(),
});
export type ErrorEnvelope = z.infer<typeof errorEnvelopeSchema>;

export const messageResponseSchema = z.object({
  message: z.string(),
});
export type MessageResponse = z.infer<typeof messageResponseSchema>;

/**
 * Query-string boolean: `z.coerce.boolean()` parses the string "false" as
 * true, so accept the literals explicitly instead.
 */
export const queryBooleanSchema = z
  .union([z.literal("true"), z.literal("false"), z.boolean()])
  .transform((value) => value === true || value === "true")
  .optional();
export type QueryBoolean = z.infer<typeof queryBooleanSchema>;

export const objectIdParamSchema = z.object({
  id: z.string().regex(/^[a-f\d]{24}$/i, "Invalid id"),
});
export type ObjectIdParam = z.infer<typeof objectIdParamSchema>;

export const slugParamSchema = z.object({
  slug: z.string().trim().min(1).max(120),
});
export type SlugParam = z.infer<typeof slugParamSchema>;
