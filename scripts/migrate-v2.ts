/**
 * Live Mongo runner for the Phase 4 data migration (task 4.16).
 * Run with: `MONGO_URI=... pnpm migrate:v2`
 */
import mongoose from "mongoose";

import {
  type MigrationUpdate,
  type MigratorCollection,
  runV2Migration,
} from "./migrate-v2-core";

function wrapCollection(
  collection: mongoose.mongo.Collection,
): MigratorCollection {
  return {
    async *findAll() {
      const cursor = collection.find({});
      for await (const doc of cursor) {
        yield doc as Record<string, unknown>;
      }
    },
    async updateById(id: unknown, update: MigrationUpdate) {
      await collection.updateOne(
        { _id: id as mongoose.mongo.ObjectId },
        update,
      );
    },
  };
}

async function main(): Promise<void> {
  const uri = process.env.MONGO_URI;
  if (!uri) {
    throw new Error("MONGO_URI is required to run migration");
  }

  const conn = await mongoose.createConnection(uri).asPromise();
  try {
    const stats = await runV2Migration(
      wrapCollection(conn.collection("users")),
      wrapCollection(conn.collection("examples")),
    );
    console.log(
      `Migration complete: users(${stats.usersUpdated} updated, ${stats.usersUnchanged} unchanged), examples(${stats.examplesUpdated} updated, ${stats.examplesUnchanged} unchanged).`,
    );
  } finally {
    await conn.close();
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
