import { z } from "zod";

import { userRoleSchema, userStatusSchema } from "./common.js";

export const userPreferencesSchema = z.object({
  theme: z.enum(["dark", "light", "system"]).default("dark"),
  editorFontSize: z.number().int().min(10).max(28).default(14),
  playbackSpeed: z.number().min(0.25).max(8).default(1),
});
export type UserPreferences = z.infer<typeof userPreferencesSchema>;

export const userStatsSchema = z.object({
  xp: z.number().int().min(0).default(0),
  streak: z.number().int().min(0).default(0),
  longestStreak: z.number().int().min(0).default(0),
  completedChallenges: z.number().int().min(0).default(0),
});
export type UserStats = z.infer<typeof userStatsSchema>;

export const userSchema = z.object({
  id: z.string(),
  name: z.string(),
  email: z.string().email(),
  role: userRoleSchema,
  status: userStatusSchema.default("active"),
  avatarUrl: z.string().default(""),
  bio: z.string().default(""),
  preferences: userPreferencesSchema.default({
    theme: "dark",
    editorFontSize: 14,
    playbackSpeed: 1,
  }),
  stats: userStatsSchema.default({
    xp: 0,
    streak: 0,
    longestStreak: 0,
    completedChallenges: 0,
  }),
  lastLoginAt: z.string().nullable().optional(),
  createdAt: z.string().optional(),
  updatedAt: z.string().optional(),
});
export type User = z.infer<typeof userSchema>;

export const registerSchema = z.strictObject({
  name: z.string().trim().min(1, "Name is required").max(80),
  email: z.string().trim().email("Valid email is required").max(254),
  password: z
    .string()
    .min(8, "Password must be at least 8 characters")
    .max(128),
});
export type RegisterInput = z.infer<typeof registerSchema>;

export const loginSchema = z.strictObject({
  email: z.string().trim().email("Valid email is required").max(254),
  password: z
    .string()
    .min(6, "Password must be at least 6 characters")
    .max(128),
});
export type LoginInput = z.infer<typeof loginSchema>;

export const authResponseSchema = z.object({
  message: z.string(),
  accessToken: z.string(),
  user: userSchema,
});
export type AuthResponse = z.infer<typeof authResponseSchema>;

export const refreshResponseSchema = z.object({
  accessToken: z.string(),
  user: userSchema,
});
export type RefreshResponse = z.infer<typeof refreshResponseSchema>;

export const csrfResponseSchema = z.object({
  csrfToken: z.string(),
});
export type CsrfResponse = z.infer<typeof csrfResponseSchema>;

export const oauthProvidersResponseSchema = z.object({
  google: z.boolean(),
  github: z.boolean(),
});
export type OAuthProvidersResponse = z.infer<
  typeof oauthProvidersResponseSchema
>;

export const meResponseSchema = z.object({
  user: userSchema,
});
export type MeResponse = z.infer<typeof meResponseSchema>;

export const updateMeSchema = z.strictObject({
  name: z.string().trim().min(1).max(80).optional(),
  bio: z.string().trim().max(500).optional(),
  avatarUrl: z.string().trim().url().or(z.literal("")).optional(),
  preferences: userPreferencesSchema.partial().optional(),
});
export type UpdateMeInput = z.infer<typeof updateMeSchema>;

export const changePasswordSchema = z.strictObject({
  currentPassword: z.string().min(6).max(128),
  newPassword: z
    .string()
    .min(8, "New password must be at least 8 characters")
    .max(128),
});
export type ChangePasswordInput = z.infer<typeof changePasswordSchema>;
