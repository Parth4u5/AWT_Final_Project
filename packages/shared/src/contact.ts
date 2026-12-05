import { z } from "zod";

import { listQuerySchema, paginationMetaSchema } from "./common.js";

export const contactStatusSchema = z.enum(["new", "read", "replied"]);
export type ContactStatus = z.infer<typeof contactStatusSchema>;

export const createContactSchema = z.strictObject({
  name: z.string().trim().min(1, "Name is required").max(100),
  email: z.string().trim().email("Valid email is required").max(254),
  subject: z.string().trim().max(150).default("General inquiry"),
  message: z.string().trim().min(5, "Message is too short").max(4000),
  /** Honeypot field — legitimate users leave this blank. */
  website: z.string().max(200).optional(),
});
export type CreateContactInput = z.infer<typeof createContactSchema>;

export const contactMessageSchema = z.object({
  id: z.string(),
  name: z.string(),
  email: z.string(),
  subject: z.string(),
  message: z.string(),
  status: contactStatusSchema,
  createdAt: z.string(),
  updatedAt: z.string().optional(),
});
export type ContactMessage = z.infer<typeof contactMessageSchema>;

export const contactListQuerySchema = listQuerySchema.extend({
  status: contactStatusSchema.optional(),
});
export type ContactListQuery = z.infer<typeof contactListQuerySchema>;

export const contactListSchema = z.object({
  messages: z.array(contactMessageSchema),
  pagination: paginationMetaSchema,
});
export type ContactListResponse = z.infer<typeof contactListSchema>;

export const updateContactStatusSchema = z.strictObject({
  status: contactStatusSchema,
});
export type UpdateContactStatusInput = z.infer<
  typeof updateContactStatusSchema
>;

export const contactMessageResponseSchema = z.object({
  message: z.string(),
  contact: contactMessageSchema,
});
export type ContactMessageResponse = z.infer<
  typeof contactMessageResponseSchema
>;
