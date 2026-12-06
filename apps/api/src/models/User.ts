import type { UserRole, UserStatus } from "@jsflow/shared";
import mongoose from "mongoose";

export interface IUser {
  name: string;
  email: string;
  passwordHash: string;
  /** Legacy field kept optional only for zero-downtime migration reads. */
  password?: string;
  role: UserRole;
  status: UserStatus;
  avatarUrl: string;
  bio: string;
  preferences: {
    theme: "dark" | "light" | "system";
    editorFontSize: number;
    playbackSpeed: number;
  };
  stats: {
    xp: number;
    streak: number;
    longestStreak: number;
    completedChallenges: number;
  };
  lastLoginAt?: Date | null;
  /** Linked OAuth provider subject ids (Phase 7, 7.4). */
  oauthProviders?: {
    google?: string;
    github?: string;
  };
  createdAt: Date;
  updatedAt: Date;
}

const userSchema = new mongoose.Schema<IUser>(
  {
    name: {
      type: String,
      required: true,
      trim: true,
      maxlength: 80,
    },
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },
    passwordHash: {
      type: String,
      required: false,
      default: "",
    },
    password: {
      type: String,
      required: false,
    },
    role: {
      type: String,
      enum: ["user", "moderator", "admin"],
      default: "user",
    },
    status: {
      type: String,
      enum: ["active", "banned"],
      default: "active",
    },
    avatarUrl: {
      type: String,
      default: "",
    },
    bio: {
      type: String,
      default: "",
      maxlength: 500,
    },
    preferences: {
      theme: {
        type: String,
        enum: ["dark", "light", "system"],
        default: "dark",
      },
      editorFontSize: {
        type: Number,
        default: 14,
      },
      playbackSpeed: {
        type: Number,
        default: 1,
      },
    },
    stats: {
      xp: { type: Number, default: 0 },
      streak: { type: Number, default: 0 },
      longestStreak: { type: Number, default: 0 },
      completedChallenges: { type: Number, default: 0 },
    },
    lastLoginAt: {
      type: Date,
      default: null,
    },
    oauthProviders: {
      google: { type: String, default: undefined },
      github: { type: String, default: undefined },
    },
  },
  {
    timestamps: true,
  },
);

userSchema.index({ role: 1, status: 1 });
userSchema.index({ name: "text", email: "text" });

const User =
  (mongoose.models.User as mongoose.Model<IUser> | undefined) ??
  mongoose.model<IUser>("User", userSchema);

export default User;
