import type { TutorMode } from "@jsflow/shared";
import mongoose from "mongoose";

export interface ITutorCache {
  key: string;
  answer: string;
  model: string;
  mode: TutorMode;
  expiresAt: Date;
  createdAt: Date;
  updatedAt: Date;
}

const tutorCacheSchema = new mongoose.Schema<ITutorCache>(
  {
    key: { type: String, required: true, unique: true },
    answer: { type: String, required: true },
    model: { type: String, required: true },
    mode: {
      type: String,
      enum: ["explain-step", "explain-code", "why-is-this-wrong", "quiz-me"],
      required: true,
    },
    expiresAt: { type: Date, required: true },
  },
  { timestamps: true },
);

// TTL: Mongo deletes documents once expiresAt passes (30-day tutor cache).
tutorCacheSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

const TutorCache =
  (mongoose.models.TutorCache as mongoose.Model<ITutorCache> | undefined) ??
  mongoose.model<ITutorCache>("TutorCache", tutorCacheSchema);

export default TutorCache;
