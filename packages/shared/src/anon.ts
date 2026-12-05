import { z } from "zod";

export const anonStatusSchema = z.object({
  anonId: z.string(),
  runs: z.number().int().min(0),
  limit: z.number().int().min(1),
  remaining: z.number().int().min(0),
});
export type AnonStatus = z.infer<typeof anonStatusSchema>;

export const challengeTestSchema = z.object({
  type: z.enum(["output-equals", "output-contains", "global-equals"]),
  expected: z.unknown(),
  name: z.string().optional(),
});
export type ChallengeTest = z.infer<typeof challengeTestSchema>;

export const healthResponseSchema = z.object({
  status: z.enum(["ok", "ready", "not_ready"]),
  uptime: z.number().optional(),
  db: z.enum(["connected", "disconnected"]).optional(),
  timestamp: z.string().optional(),
});
export type HealthResponse = z.infer<typeof healthResponseSchema>;
