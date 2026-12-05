import { z } from "zod";

import { userSchema } from "./auth.js";
import {
  listQuerySchema,
  paginationMetaSchema,
  userRoleSchema,
  userStatusSchema,
} from "./common.js";

export const adminUsersQuerySchema = listQuerySchema.extend({
  role: userRoleSchema.optional(),
  status: userStatusSchema.optional(),
});
export type AdminUsersQuery = z.infer<typeof adminUsersQuerySchema>;

export const usersListSchema = z.object({
  users: z.array(userSchema),
  pagination: paginationMetaSchema,
});
export type UsersListResponse = z.infer<typeof usersListSchema>;

export const updateAdminUserSchema = z
  .strictObject({
    role: userRoleSchema.optional(),
    status: userStatusSchema.optional(),
  })
  .refine((data) => data.role !== undefined || data.status !== undefined, {
    message: "At least one of role or status is required",
  });
export type UpdateAdminUserInput = z.infer<typeof updateAdminUserSchema>;

export const adminUserResponseSchema = z.object({
  message: z.string(),
  user: userSchema,
});
export type AdminUserResponse = z.infer<typeof adminUserResponseSchema>;

export const auditLogActorSchema = z.union([
  z.object({
    id: z.string(),
    name: z.string(),
    email: z.string(),
  }),
  z.string(),
  z.null(),
]);

export const auditLogSchema = z.object({
  id: z.string(),
  actor: auditLogActorSchema,
  actorEmail: z.string().optional(),
  action: z.string(),
  targetType: z.string(),
  targetId: z.string().optional(),
  meta: z.record(z.string(), z.unknown()).optional(),
  ip: z.string().optional(),
  createdAt: z.string(),
});
export type AuditLogEntry = z.infer<typeof auditLogSchema>;

export const auditLogQuerySchema = listQuerySchema.extend({
  action: z.string().trim().max(80).optional(),
  targetType: z.string().trim().max(50).optional(),
});
export type AuditLogQuery = z.infer<typeof auditLogQuerySchema>;

export const auditLogListSchema = z.object({
  logs: z.array(auditLogSchema),
  pagination: paginationMetaSchema,
});
export type AuditLogListResponse = z.infer<typeof auditLogListSchema>;

export const adminStatsSchema = z.object({
  users: z.object({
    total: z.number().int().min(0),
    active: z.number().int().min(0),
    banned: z.number().int().min(0),
    admins: z.number().int().min(0),
  }),
  examples: z.object({
    total: z.number().int().min(0),
    published: z.number().int().min(0),
  }),
  sessions: z.object({
    total: z.number().int().min(0),
  }),
  challenges: z.object({
    total: z.number().int().min(0),
  }),
  contactMessages: z.object({
    total: z.number().int().min(0),
    unread: z.number().int().min(0),
  }),
});
export type AdminStats = z.infer<typeof adminStatsSchema>;
