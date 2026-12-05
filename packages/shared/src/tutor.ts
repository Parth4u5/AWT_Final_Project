import { z } from "zod";

export const tutorModeSchema = z.enum([
  "explain-step",
  "explain-code",
  "why-is-this-wrong",
  "quiz-me",
]);
export type TutorMode = z.infer<typeof tutorModeSchema>;

export const tutorStackFrameSchema = z.object({
  name: z.string(),
  line: z.number().int().min(0),
});
export type TutorStackFrame = z.infer<typeof tutorStackFrameSchema>;

/**
 * Everything the tutor needs to ground an explanation in the exact step the
 * user is looking at. `event` and `scope` stay `unknown` here: the shared
 * package must not depend on engine types, and the prompt builder treats
 * them as serializable snapshots.
 */
export const tutorRequestSchema = z.strictObject({
  code: z.string().min(1, "Code is required").max(20_000),
  line: z.number().int().min(1),
  column: z.number().int().min(0).optional(),
  event: z.unknown().optional(),
  scope: z.unknown().optional(),
  stack: z.array(tutorStackFrameSchema).max(50).optional(),
  question: z.string().trim().max(1_000).optional(),
  mode: tutorModeSchema,
});
export type TutorRequest = z.infer<typeof tutorRequestSchema>;

export const tutorStatusSchema = z.object({
  enabled: z.boolean(),
  model: z.string(),
});
export type TutorStatus = z.infer<typeof tutorStatusSchema>;
