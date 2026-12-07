import dotenv from "dotenv";

import { buildApp } from "./app.js";
import connectDB from "./config/db.js";
import { assertEnv, type Env } from "./config/env.js";
import { initSentry } from "./utils/sentry.js";

dotenv.config();

let env: Env;
try {
  env = assertEnv();
  initSentry(env);
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exit(1);
}

const startServer = async (): Promise<void> => {
  const app = buildApp(env);
  try {
    await connectDB();
    await app.listen({ port: env.PORT, host: "0.0.0.0" });
  } catch (error) {
    app.log.error({ err: error }, "Failed to start server");
    process.exit(1);
  }
};

void startServer();
