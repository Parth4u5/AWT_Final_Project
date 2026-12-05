import { createContactSchema, messageResponseSchema } from "@jsflow/shared";
import type { FastifyPluginAsync } from "fastify";
import type { ZodTypeProvider } from "fastify-type-provider-zod";

import ContactMessage from "../models/ContactMessage.js";

const CONTACT_RATE_LIMIT = {
  max: 5,
  timeWindow: 15 * 60 * 1000,
};

export const contactRoutes: FastifyPluginAsync = async (fastify) => {
  const app = fastify.withTypeProvider<ZodTypeProvider>();

  app.post(
    "/",
    {
      config: { rateLimit: CONTACT_RATE_LIMIT },
      schema: {
        tags: ["Contact"],
        summary: "Submit a contact message (public, rate-limited, honeypot)",
        body: createContactSchema,
        response: {
          201: messageResponseSchema,
        },
      },
    },
    async (request, reply) => {
      // Honeypot filled by bots: acknowledge quietly without persisting spam.
      if (request.body.website && request.body.website.trim() !== "") {
        request.log.info({ ip: request.ip }, "Contact honeypot triggered");
        return reply.code(201).send({
          message: "Thanks for contacting us. We received your message.",
        });
      }

      await ContactMessage.create({
        name: request.body.name,
        email: request.body.email,
        subject: request.body.subject,
        message: request.body.message,
        status: "new",
        ip: request.ip,
      });

      return reply.code(201).send({
        message: "Thanks for contacting us. We received your message.",
      });
    },
  );
};
