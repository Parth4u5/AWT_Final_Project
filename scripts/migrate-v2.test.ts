import { describe, expect, it } from "vitest";

import {
  type MigrationUpdate,
  type MigratorCollection,
  runV2Migration,
} from "./migrate-v2-core";

function fakeMigrator(initial: Record<string, unknown>[]): {
  docs: Record<string, unknown>[];
  collection: MigratorCollection;
} {
  const docs = initial.map((doc) => ({ ...doc }));
  const collection: MigratorCollection = {
    async *findAll() {
      for (const doc of docs) yield doc;
    },
    async updateById(id: unknown, update: MigrationUpdate) {
      const target = docs.find((doc) => doc._id === id);
      if (!target) return;
      if (update.$set) {
        Object.assign(target, update.$set);
      }
      if (update.$unset) {
        for (const key of Object.keys(update.$unset)) {
          delete target[key];
        }
      }
    },
  };
  return { docs, collection };
}

describe("Phase 4 v2 data migration", () => {
  it("migrates legacy User and Example documents and is idempotent", async () => {
    const users = fakeMigrator([
      {
        _id: "u1",
        name: "Legacy",
        email: "legacy@example.com",
        password: "$2b$10$legacybcrypthash",
        role: "user",
      },
    ]);
    const examples = fakeMigrator([
      {
        _id: "e1",
        title: "Old Example",
        code: "console.log(1);",
        createdBy: "u1",
      },
    ]);

    const first = await runV2Migration(users.collection, examples.collection);
    expect(first).toEqual({
      usersUpdated: 1,
      usersUnchanged: 0,
      examplesUpdated: 1,
      examplesUnchanged: 0,
    });

    expect(users.docs[0]).toMatchObject({
      passwordHash: "$2b$10$legacybcrypthash",
      status: "active",
      avatarUrl: "",
      bio: "",
      preferences: { theme: "dark", editorFontSize: 14, playbackSpeed: 1 },
      stats: { xp: 0, streak: 0, longestStreak: 0, completedChallenges: 0 },
    });
    expect("password" in (users.docs[0] ?? {})).toBe(false);

    expect(examples.docs[0]).toMatchObject({
      author: "u1",
      description: "",
      category: "basics",
      difficulty: "beginner",
      tags: [],
      isPublished: true,
      expectedOutput: [],
      stats: { views: 0, runs: 0, likes: 0 },
    });
    expect("createdBy" in (examples.docs[0] ?? {})).toBe(false);

    const second = await runV2Migration(users.collection, examples.collection);
    expect(second).toEqual({
      usersUpdated: 0,
      usersUnchanged: 1,
      examplesUpdated: 0,
      examplesUnchanged: 1,
    });
  });
});
