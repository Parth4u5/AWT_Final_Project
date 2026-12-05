import mongoose, { type Types } from "mongoose";

export interface ISession {
  owner: Types.ObjectId;
  title: string;
  code: string;
  // Stored as `lang`, not `language`: the title/tags text index uses MongoDB's
  // default `language_override: "language"`, which rejects any document whose
  // `language` field is not a stemmer language (error 17262). The API DTO
  // still exposes this as `language` (see serializers.toSessionDto).
  lang: "javascript";
  engineVersion: string;
  eventSnapshot: unknown[];
  tags: string[];
  isPublic: boolean;
  slug: string;
  forkedFrom: Types.ObjectId | null;
  stats: {
    views: number;
    forks: number;
  };
  createdAt: Date;
  updatedAt: Date;
}

const sessionSchema = new mongoose.Schema<ISession>(
  {
    owner: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    title: {
      type: String,
      required: true,
      trim: true,
      maxlength: 120,
    },
    code: {
      type: String,
      required: true,
    },
    lang: {
      type: String,
      enum: ["javascript"],
      default: "javascript",
    },
    engineVersion: {
      type: String,
      default: "0.0.0",
    },
    eventSnapshot: {
      type: [mongoose.Schema.Types.Mixed],
      default: [],
    },
    tags: {
      type: [String],
      default: [],
    },
    isPublic: {
      type: Boolean,
      default: false,
    },
    slug: {
      type: String,
      required: true,
      unique: true,
    },
    forkedFrom: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Session",
      default: null,
    },
    stats: {
      views: { type: Number, default: 0 },
      forks: { type: Number, default: 0 },
    },
  },
  {
    timestamps: true,
  },
);

sessionSchema.index({ owner: 1, createdAt: -1 });
sessionSchema.index({ isPublic: 1, createdAt: -1 });
sessionSchema.index({ title: "text", tags: "text" });

const Session =
  (mongoose.models.Session as mongoose.Model<ISession> | undefined) ??
  mongoose.model<ISession>("Session", sessionSchema);

export default Session;
