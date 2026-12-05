/**
 * Pure field-by-field v2 data migration logic (BUILD_LIST §9 task 4.16).
 *
 * Idempotent: running twice produces no updates on the second pass.
 * Legacy bcrypt/scrypt password hashes are copied from `password` -> `passwordHash`
 * verbatim so users can log in and be transparently rehashed to Argon2id.
 */

export interface MigrationStats {
  usersUpdated: number;
  usersUnchanged: number;
  examplesUpdated: number;
  examplesUnchanged: number;
}

export interface MigrationUpdate {
  $set?: Record<string, unknown>;
  $unset?: Record<string, "">;
}

export interface MigratorCollection {
  findAll(): AsyncIterable<Record<string, unknown>>;
  updateById(id: unknown, update: MigrationUpdate): Promise<void>;
}

const VALID_ROLES = new Set(["user", "moderator", "admin"]);
const VALID_STATUSES = new Set(["active", "banned"]);
const VALID_DIFFICULTIES = new Set(["beginner", "intermediate", "advanced"]);

export function buildUserMigrationUpdate(
  doc: Record<string, unknown>,
): MigrationUpdate | null {
  const set: Record<string, unknown> = {};
  const unset: Record<string, ""> = {};

  if (
    (typeof doc.passwordHash !== "string" || doc.passwordHash === "") &&
    typeof doc.password === "string" &&
    doc.password !== ""
  ) {
    set.passwordHash = doc.password;
  }
  if ("password" in doc) {
    unset.password = "";
  }

  if (typeof doc.role !== "string" || !VALID_ROLES.has(doc.role)) {
    set.role = "user";
  }
  if (typeof doc.status !== "string" || !VALID_STATUSES.has(doc.status)) {
    set.status = "active";
  }
  if (typeof doc.avatarUrl !== "string") {
    set.avatarUrl = "";
  }
  if (typeof doc.bio !== "string") {
    set.bio = "";
  }
  if (typeof doc.preferences !== "object" || doc.preferences === null) {
    set.preferences = {
      theme: "dark",
      editorFontSize: 14,
      playbackSpeed: 1,
    };
  }
  if (typeof doc.stats !== "object" || doc.stats === null) {
    set.stats = {
      xp: 0,
      streak: 0,
      longestStreak: 0,
      completedChallenges: 0,
    };
  }

  const update: MigrationUpdate = {};
  if (Object.keys(set).length > 0) update.$set = set;
  if (Object.keys(unset).length > 0) update.$unset = unset;
  return Object.keys(update).length > 0 ? update : null;
}

export function buildExampleMigrationUpdate(
  doc: Record<string, unknown>,
): MigrationUpdate | null {
  const set: Record<string, unknown> = {};
  const unset: Record<string, ""> = {};

  if (doc.author === undefined && doc.createdBy !== undefined) {
    set.author = doc.createdBy;
  }
  if ("createdBy" in doc) {
    unset.createdBy = "";
  }

  if (typeof doc.description !== "string") {
    set.description = "";
  }
  if (typeof doc.category !== "string" || doc.category === "") {
    set.category = "basics";
  }
  if (
    typeof doc.difficulty !== "string" ||
    !VALID_DIFFICULTIES.has(doc.difficulty)
  ) {
    set.difficulty = "beginner";
  }
  if (!Array.isArray(doc.tags)) {
    set.tags = [];
  }
  if (typeof doc.isPublished !== "boolean") {
    set.isPublished = true;
  }
  if (!Array.isArray(doc.expectedOutput)) {
    set.expectedOutput = [];
  }
  if (typeof doc.stats !== "object" || doc.stats === null) {
    set.stats = { views: 0, runs: 0, likes: 0 };
  }

  const update: MigrationUpdate = {};
  if (Object.keys(set).length > 0) update.$set = set;
  if (Object.keys(unset).length > 0) update.$unset = unset;
  return Object.keys(update).length > 0 ? update : null;
}

export async function runV2Migration(
  users: MigratorCollection,
  examples: MigratorCollection,
): Promise<MigrationStats> {
  const stats: MigrationStats = {
    usersUpdated: 0,
    usersUnchanged: 0,
    examplesUpdated: 0,
    examplesUnchanged: 0,
  };

  for await (const user of users.findAll()) {
    const update = buildUserMigrationUpdate(user);
    if (update) {
      await users.updateById(user._id, update);
      stats.usersUpdated += 1;
    } else {
      stats.usersUnchanged += 1;
    }
  }

  for await (const example of examples.findAll()) {
    const update = buildExampleMigrationUpdate(example);
    if (update) {
      await examples.updateById(example._id, update);
      stats.examplesUpdated += 1;
    } else {
      stats.examplesUnchanged += 1;
    }
  }

  return stats;
}
