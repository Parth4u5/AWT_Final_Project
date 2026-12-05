/**
 * The real Mongo half of the seed. Kept separate from the runner so the exact
 * operator and `upsert` flag are unit-testable without a live database.
 */
import type { SeedCollection, Upsert } from "./seed-core";

export interface MongoCollectionLike {
  createIndex(
    keys: Record<string, 1 | -1>,
    options: { unique: boolean },
  ): Promise<unknown>;
  updateOne(
    filter: Record<string, unknown>,
    update: {
      $setOnInsert: Record<string, unknown>;
      $set?: Record<string, unknown>;
    },
    options: { upsert: boolean },
  ): Promise<{ upsertedCount?: number }>;
}

/**
 * Seed-owned content fields for collections whose documents are authored in
 * `seed-core.ts`. On re-seed these fields are `$set` (so improved content —
 * e.g. challenge tests — reaches existing databases), while everything else
 * (stats, authorship, timestamps) keeps the insert-only behaviour.
 */
export const CONTENT_FIELDS: Partial<
  Record<SeedCollection, readonly string[]>
> = {
  examples: [
    "description",
    "code",
    "category",
    "difficulty",
    "tags",
    "isPublished",
    "expectedOutput",
  ],
  challenges: [
    "title",
    "prompt",
    "starterCode",
    "solutionCode",
    "tests",
    "hints",
    "category",
    "difficulty",
    "xp",
    "isPublished",
    "engineVersion",
  ],
};

export function buildSeedUpdate(
  collection: SeedCollection,
  document: Record<string, unknown>,
): {
  $setOnInsert: Record<string, unknown>;
  $set?: Record<string, unknown>;
} {
  const fields = CONTENT_FIELDS[collection];
  if (!fields) return { $setOnInsert: document };
  // Content fields live only in $set (which also applies on insert); MongoDB
  // rejects upserts that mention the same path in $setOnInsert and $set.
  const $set: Record<string, unknown> = {};
  const $setOnInsert: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(document)) {
    if (fields.includes(key)) {
      $set[key] = value;
    } else {
      $setOnInsert[key] = value;
    }
  }
  return { $setOnInsert, $set };
}

export const UNIQUE_KEYS: Record<SeedCollection, Record<string, 1 | -1>> = {
  users: { email: 1 },
  examples: { title: 1 },
  challenges: { slug: 1 },
};

export async function ensureUniqueIndexes(
  collections: Map<SeedCollection, MongoCollectionLike>,
): Promise<void> {
  for (const [name, keys] of Object.entries(UNIQUE_KEYS) as [
    SeedCollection,
    Record<string, 1 | -1>,
  ][]) {
    const collection = collections.get(name);
    if (collection) await collection.createIndex(keys, { unique: true });
  }
}

export function createMongoUpsert(
  collections: Map<SeedCollection, MongoCollectionLike>,
): Upsert {
  return async (name, filter, document) => {
    const collection = collections.get(name);
    if (!collection) throw new Error(`Unknown seed collection: ${name}`);
    const result = await collection.updateOne(
      filter,
      buildSeedUpdate(name, document),
      { upsert: true },
    );
    return (result.upsertedCount ?? 0) > 0;
  };
}
