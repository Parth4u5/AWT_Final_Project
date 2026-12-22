import type { IncomingMessage, ServerResponse } from "node:http";

import dotenv from "dotenv";
import type { FastifyInstance } from "fastify";

import { buildApp } from "../app.js";
import connectDB from "../config/db.js";
import { assertEnv, type Env } from "../config/env.js";
import { initSentry } from "../utils/sentry.js";

dotenv.config();

let env: Env | null = null;
let configError: Error | null = null;
let appInstance: FastifyInstance | null = null;
let bootstrapped = false;

try {
  env = assertEnv();
  initSentry(env);
} catch (error) {
  configError = error instanceof Error ? error : new Error(String(error));
  console.error(configError.message);
}

export default async function handler(
  req: IncomingMessage,
  res: ServerResponse,
): Promise<void> {
  try {
    if (configError || !env) {
      res.statusCode = 500;
      res.setHeader("content-type", "application/json");
      res.end(JSON.stringify({ message: "Server initialization failed" }));
      return;
    }

    if (!bootstrapped) {
      await connectDB();
      bootstrapped = true;
    }

    if (!appInstance) {
      // Docs stay dev-only here: @fastify/swagger-ui pulls in
      // @fastify/static, whose CJS require() of the ESM-only
      // content-disposition@3 fails under plain Node 22 on Vercel
      // (tsx masks this locally). Cache only after ready() succeeds so a
      // failed bootstrap cannot poison later requests with a half-built app.
      const instance = buildApp(env, { enableDocs: false });
      await instance.ready();
      appInstance = instance;
    }

    appInstance.server.emit("request", req, res);
  } catch (error) {
    console.error(
      "Vercel function bootstrap failed:",
      error instanceof Error ? error.message : String(error),
    );
    res.statusCode = 500;
    res.setHeader("content-type", "application/json");
    res.end(JSON.stringify({ message: "Server initialization failed" }));
  }
}
