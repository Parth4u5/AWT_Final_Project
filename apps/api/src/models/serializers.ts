import type {
  AuditLogEntry,
  Challenge,
  ContactMessage,
  Example,
  Progress,
  Session,
  User,
} from "@jsflow/shared";
import type { Types } from "mongoose";

import type { IAuditLog } from "./AuditLog.js";
import type { IChallenge } from "./Challenge.js";
import type { IContactMessage } from "./ContactMessage.js";
import type { IExample } from "./Example.js";
import type { IProgress } from "./Progress.js";
import type { ISession } from "./Session.js";
import type { IUser } from "./User.js";

type IdLike = Types.ObjectId | string;

interface PopulatedRef {
  _id: IdLike;
  name?: string;
  email?: string;
}

function isPopulatedRef(value: unknown): value is PopulatedRef {
  return (
    typeof value === "object" &&
    value !== null &&
    "_id" in value &&
    typeof (value as { name?: unknown }).name === "string"
  );
}

export function toIsoString(value: Date | string | undefined | null): string {
  if (!value) return new Date().toISOString();
  return value instanceof Date ? value.toISOString() : value;
}

export function toUserDto(doc: IUser & { _id: IdLike }): User {
  return {
    id: String(doc._id),
    name: doc.name,
    email: doc.email,
    role: doc.role ?? "user",
    status: doc.status ?? "active",
    avatarUrl: doc.avatarUrl ?? "",
    bio: doc.bio ?? "",
    preferences: {
      theme: doc.preferences?.theme ?? "dark",
      editorFontSize: doc.preferences?.editorFontSize ?? 14,
      playbackSpeed: doc.preferences?.playbackSpeed ?? 1,
    },
    stats: {
      xp: doc.stats?.xp ?? 0,
      streak: doc.stats?.streak ?? 0,
      longestStreak: doc.stats?.longestStreak ?? 0,
      completedChallenges: doc.stats?.completedChallenges ?? 0,
    },
    lastLoginAt: doc.lastLoginAt ? toIsoString(doc.lastLoginAt) : null,
    createdAt: toIsoString(doc.createdAt),
    updatedAt: toIsoString(doc.updatedAt),
  };
}

export function toExampleDto(
  doc: Omit<IExample, "author" | "createdBy"> & {
    _id: IdLike;
    author?: IdLike | PopulatedRef;
    createdBy?: IdLike | PopulatedRef;
  },
): Example {
  const rawAuthor = doc.author ?? doc.createdBy;
  let author: Example["author"] = "";
  if (isPopulatedRef(rawAuthor)) {
    author = {
      id: String(rawAuthor._id),
      name: rawAuthor.name ?? "Unknown",
      ...(rawAuthor.email !== undefined ? { email: rawAuthor.email } : {}),
    };
  } else if (rawAuthor) {
    author = String(rawAuthor);
  }

  return {
    id: String(doc._id),
    title: doc.title,
    code: doc.code,
    description: doc.description ?? "",
    category: doc.category ?? "basics",
    difficulty: doc.difficulty ?? "beginner",
    tags: doc.tags ?? [],
    author,
    isPublished: doc.isPublished ?? true,
    expectedOutput: doc.expectedOutput ?? [],
    stats: {
      views: doc.stats?.views ?? 0,
      runs: doc.stats?.runs ?? 0,
      likes: doc.stats?.likes ?? 0,
    },
    createdAt: toIsoString(doc.createdAt),
    updatedAt: toIsoString(doc.updatedAt),
  };
}

export function toContactDto(
  doc: IContactMessage & { _id: IdLike },
): ContactMessage {
  return {
    id: String(doc._id),
    name: doc.name,
    email: doc.email,
    subject: doc.subject ?? "General inquiry",
    message: doc.message,
    status: doc.status ?? "new",
    createdAt: toIsoString(doc.createdAt),
    updatedAt: toIsoString(doc.updatedAt),
  };
}

export function toAuditLogDto(
  doc: Omit<IAuditLog, "actor"> & {
    _id: IdLike;
    actor: IdLike | PopulatedRef | null;
  },
): AuditLogEntry {
  let actor: AuditLogEntry["actor"] = null;
  if (isPopulatedRef(doc.actor)) {
    actor = {
      id: String(doc.actor._id),
      name: doc.actor.name ?? "Unknown",
      email: doc.actor.email ?? "",
    };
  } else if (doc.actor) {
    actor = String(doc.actor);
  }

  return {
    id: String(doc._id),
    actor,
    ...(doc.actorEmail !== undefined ? { actorEmail: doc.actorEmail } : {}),
    action: doc.action,
    targetType: doc.targetType,
    ...(doc.targetId !== undefined ? { targetId: doc.targetId } : {}),
    ...(doc.meta !== undefined ? { meta: doc.meta } : {}),
    ...(doc.ip !== undefined ? { ip: doc.ip } : {}),
    createdAt: toIsoString(doc.createdAt),
  };
}

export function toSessionDto(
  doc: Omit<ISession, "owner" | "forkedFrom"> & {
    _id: IdLike;
    owner?: IdLike | PopulatedRef;
    forkedFrom?: IdLike | null;
  },
): Session {
  let owner: Session["owner"] = "";
  if (isPopulatedRef(doc.owner)) {
    owner = {
      id: String(doc.owner._id),
      name: doc.owner.name ?? "Unknown",
      ...(doc.owner.email !== undefined ? { email: doc.owner.email } : {}),
    };
  } else if (doc.owner) {
    owner = String(doc.owner);
  }

  return {
    id: String(doc._id),
    title: doc.title,
    code: doc.code,
    language: doc.lang ?? "javascript",
    engineVersion: doc.engineVersion ?? "0.0.0",
    eventSnapshot: doc.eventSnapshot ?? [],
    tags: doc.tags ?? [],
    isPublic: doc.isPublic ?? false,
    slug: doc.slug,
    forkedFrom: doc.forkedFrom ? String(doc.forkedFrom) : null,
    owner,
    stats: {
      views: doc.stats?.views ?? 0,
      forks: doc.stats?.forks ?? 0,
    },
    createdAt: toIsoString(doc.createdAt),
    updatedAt: toIsoString(doc.updatedAt),
  };
}

export function toChallengeDto(
  doc: Omit<IChallenge, "author"> & {
    _id: IdLike;
    author?: IdLike | PopulatedRef;
  },
  options: { includeSolution?: boolean; includeTests?: boolean } = {},
): Challenge {
  let author: Challenge["author"];
  if (isPopulatedRef(doc.author)) {
    author = {
      id: String(doc.author._id),
      name: doc.author.name ?? "Unknown",
      ...(doc.author.email !== undefined ? { email: doc.author.email } : {}),
    };
  } else if (doc.author) {
    author = String(doc.author);
  }

  return {
    id: String(doc._id),
    slug: doc.slug,
    title: doc.title,
    prompt: doc.prompt,
    starterCode: doc.starterCode,
    ...(options.includeSolution === true
      ? { solutionCode: doc.solutionCode ?? "" }
      : {}),
    // `tests[]` holds the expected answers; only privileged callers get them.
    tests: options.includeTests === false ? [] : (doc.tests ?? []),
    difficulty: doc.difficulty ?? "beginner",
    category: doc.category ?? "basics",
    xp: doc.xp ?? 10,
    hints: doc.hints ?? [],
    ...(author !== undefined ? { author } : {}),
    isPublished: doc.isPublished ?? true,
    engineVersion: doc.engineVersion ?? "0.0.0",
    createdAt: toIsoString(doc.createdAt),
    updatedAt: toIsoString(doc.updatedAt),
  };
}

export function toProgressDto(
  doc: Omit<IProgress, "challenge"> & {
    _id: IdLike;
    challenge: IdLike | (PopulatedRef & { slug?: string; title?: string });
  },
): Progress {
  const challenge = doc.challenge;
  const populated =
    typeof challenge === "object" && challenge !== null && "_id" in challenge
      ? (challenge as PopulatedRef & { slug?: string; title?: string })
      : null;

  return {
    id: String(doc._id),
    challengeId: populated ? String(populated._id) : String(challenge),
    ...(populated?.slug !== undefined ? { slug: populated.slug } : {}),
    ...(populated?.title !== undefined ? { title: populated.title } : {}),
    status: doc.status ?? "attempted",
    attempts: doc.attempts ?? 0,
    bestScore: doc.bestScore ?? 0,
    xpEarned: doc.xpEarned ?? 0,
    completedAt: doc.completedAt ? toIsoString(doc.completedAt) : null,
    createdAt: toIsoString(doc.createdAt),
    updatedAt: toIsoString(doc.updatedAt),
  };
}
