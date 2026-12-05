import type { Difficulty } from "@jsflow/shared";
import mongoose, { type Types } from "mongoose";

export interface IExample {
  title: string;
  code: string;
  description: string;
  category: string;
  difficulty: Difficulty;
  tags: string[];
  author?: Types.ObjectId;
  /** Legacy field retained for unmigrated reads during Phase 4 transition. */
  createdBy?: Types.ObjectId;
  isPublished: boolean;
  expectedOutput: string[];
  stats: {
    views: number;
    runs: number;
    likes: number;
  };
  createdAt: Date;
  updatedAt: Date;
}

const exampleSchema = new mongoose.Schema<IExample>(
  {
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
    description: {
      type: String,
      default: "",
      trim: true,
      maxlength: 500,
    },
    category: {
      type: String,
      default: "basics",
      trim: true,
    },
    difficulty: {
      type: String,
      enum: ["beginner", "intermediate", "advanced"],
      default: "beginner",
    },
    tags: {
      type: [String],
      default: [],
    },
    author: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: false,
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: false,
    },
    isPublished: {
      type: Boolean,
      default: true,
    },
    expectedOutput: {
      type: [String],
      default: [],
    },
    stats: {
      views: { type: Number, default: 0 },
      runs: { type: Number, default: 0 },
      likes: { type: Number, default: 0 },
    },
  },
  {
    timestamps: true,
  },
);

exampleSchema.index({ category: 1, difficulty: 1, isPublished: 1 });
exampleSchema.index({ createdAt: -1 });
exampleSchema.index({ title: "text", description: "text", tags: "text" });

const Example =
  (mongoose.models.Example as mongoose.Model<IExample> | undefined) ??
  mongoose.model<IExample>("Example", exampleSchema);

export default Example;
