import cookie from "@fastify/cookie";
import cors from "@fastify/cors";
import helmet from "@fastify/helmet";
import jwt from "@fastify/jwt";
import rateLimit from "@fastify/rate-limit";
import swagger from "@fastify/swagger";
import swaggerUi from "@fastify/swagger-ui";
import underPressure from "@fastify/under-pressure";
import Fastify, { type FastifyInstance } from "fastify";
import {
  hasZodFastifySchemaValidationErrors,
  isResponseSerializationError,
  jsonSchemaTransform,
  serializerCompiler,
  validatorCompiler,
} from "fastify-type-provider-zod";

import type { Env } from "./config/env.js";
import { createCsrfPreHandler } from "./plugins/csrf.js";
import { adminRoutes } from "./routes/adminRoutes.js";
import { anonRoutes } from "./routes/anonRoutes.js";
import { authRoutes } from "./routes/authRoutes.js";
import { challengeRoutes } from "./routes/challengeRoutes.js";
import { contactRoutes } from "./routes/contactRoutes.js";
import { exampleRoutes } from "./routes/exampleRoutes.js";
import { healthRoutes } from "./routes/healthRoutes.js";
import { leaderboardRoutes } from "./routes/leaderboardRoutes.js";
import { oauthRoutes } from "./routes/oauthRoutes.js";
import { progressRoutes } from "./routes/progressRoutes.js";
import { sessionRoutes } from "./routes/sessionRoutes.js";
import { tutorRoutes } from "./routes/tutorRoutes.js";
import { userRoutes } from "./routes/userRoutes.js";
import { createRateLimitStoreClass } from "./utils/rateLimitStore.js";
import { captureSentryException } from "./utils/sentry.js";

export interface BuildAppOptions {
  enableDocs?: boolean;
}

export function buildApp(
  env: Env,
  options: BuildAppOptions = {},
): FastifyInstance {
  const isTest = env.NODE_ENV === "test";
  const isDev = env.NODE_ENV === "development";

  const app = Fastify({
    bodyLimit: 1_048_576,
    trustProxy: true,
    requestIdHeader: "x-request-id",
    logger: isTest
      ? false
      : {
          level: process.env.LOG_LEVEL ?? (isDev ? "debug" : "info"),
          redact: {
            paths: [
              "req.headers.authorization",
              "req.headers.cookie",
              'res.headers["set-cookie"]',
              "*.password",
              "*.passwordHash",
              "*.currentPassword",
              "*.newPassword",
              "*.token",
              "*.accessToken",
              "*.refreshToken",
              "*.prompt",
              "*.aiBody",
            ],
            censor: "[REDACTED]",
          },
          ...(isDev
            ? {
                transport: {
                  target: "pino-pretty",
                  options: { colorize: true, translateTime: "SYS:standard" },
                },
              }
            : {}),
        },
  });

  app.setValidatorCompiler(validatorCompiler);
  app.setSerializerCompiler(serializerCompiler);

  const allowedSet = new Set(env.ALLOWED_ORIGINS);
  void app.register(cors, {
    credentials: true,
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization", "X-CSRF-Token"],
    origin: (origin, callback) => {
      if (!origin || allowedSet.has(origin)) {
        callback(null, true);
        return;
      }
      callback(new Error("Not allowed by CORS"), false);
    },
  });

  void app.register(helmet, {
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'", "'unsafe-inline'"],
        styleSrc: ["'self'", "'unsafe-inline'"],
        imgSrc: ["'self'", "data:"],
        connectSrc: ["'self'", ...env.ALLOWED_ORIGINS],
      },
    },
  });

  void app.register(cookie);

  void app.register(jwt, {
    secret: env.JWT_SECRET,
    sign: { expiresIn: "15m" },
  });

  const SharedRateLimitStore = createRateLimitStoreClass({
    ...(env.REDIS_URL !== undefined ? { redisUrl: env.REDIS_URL } : {}),
    ...(env.REDIS_TOKEN !== undefined ? { redisToken: env.REDIS_TOKEN } : {}),
    timeWindowMs: 60_000,
  });

  void app.register(rateLimit, {
    global: false,
    store: SharedRateLimitStore,
    errorResponseBuilder: (_req, context) => ({
      statusCode: 429,
      message: `Too many requests. Retry after ${context.after}.`,
      code: "RATE_LIMITED",
    }),
  });

  if (!isTest) {
    void app.register(underPressure, {
      maxEventLoopDelay: 1000,
      retryAfter: 50,
    });
  }

  if (options.enableDocs !== false) {
    void app.register(swagger, {
      openapi: {
        info: {
          title: "JS Flow Visualizer API",
          description: "Backend v2 API generated from shared Zod contracts",
          version: "2.0.0",
        },
        components: {
          securitySchemes: {
            bearerAuth: {
              type: "http",
              scheme: "bearer",
              bearerFormat: "JWT",
            },
          },
        },
      },
      transform: jsonSchemaTransform,
    });

    void app.register(swaggerUi, {
      routePrefix: "/api/docs",
    });
  }

  app.addHook("preHandler", createCsrfPreHandler(env.CSRF_SECRET));

  app.setErrorHandler((error, request, reply) => {
    if (hasZodFastifySchemaValidationErrors(error)) {
      const firstIssue = error.validation[0];
      return reply.code(400).send({
        message: firstIssue?.message ?? "Validation error",
        code: "VALIDATION_ERROR",
        details: error.validation,
      });
    }

    if (isResponseSerializationError(error)) {
      captureSentryException(error);
      request.log.error({ err: error }, "Response serialization failed");
      return reply.code(500).send({
        message: "Internal server error",
        code: "INTERNAL_ERROR",
      });
    }

    const errWithStatus = error as {
      statusCode?: number;
      message?: string;
      code?: string;
    };

    if (errWithStatus.statusCode === 429) {
      return reply.code(429).send({
        message: errWithStatus.message ?? "Too many requests",
        code: "RATE_LIMITED",
      });
    }

    if (errWithStatus.message === "Not allowed by CORS") {
      return reply.code(403).send({
        message: "Origin not allowed by CORS",
        code: "CORS_FORBIDDEN",
      });
    }

    if (
      typeof errWithStatus.statusCode === "number" &&
      errWithStatus.statusCode >= 400 &&
      errWithStatus.statusCode < 500
    ) {
      return reply.code(errWithStatus.statusCode).send({
        message: errWithStatus.message ?? "Request failed",
        ...(errWithStatus.code !== undefined
          ? { code: errWithStatus.code }
          : {}),
      });
    }

    captureSentryException(error);
    request.log.error({ err: error }, "Unhandled API error");
    return reply.code(500).send({
      message: "Server error",
      code: "INTERNAL_ERROR",
    });
  });

  void app.register(healthRoutes);
  void app.register(authRoutes, {
    prefix: "/api/auth",
    csrfSecret: env.CSRF_SECRET,
  });
  void app.register(oauthRoutes, {
    prefix: "/api/auth",
    env,
  });
  void app.register(userRoutes, { prefix: "/api/users" });
  void app.register(exampleRoutes, { prefix: "/api/examples" });
  void app.register(contactRoutes, { prefix: "/api/contact" });
  void app.register(adminRoutes, { prefix: "/api/admin" });
  void app.register(anonRoutes, { prefix: "/api/anon" });
  void app.register(sessionRoutes, { prefix: "/api/sessions" });
  void app.register(challengeRoutes, { prefix: "/api/challenges" });
  void app.register(progressRoutes, { prefix: "/api/progress" });
  void app.register(leaderboardRoutes, { prefix: "/api/leaderboard" });
  void app.register(tutorRoutes, {
    prefix: "/api/tutor",
    env,
  });

  return app;
}

export default buildApp;
