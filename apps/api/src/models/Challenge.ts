import type { ChallengeTest, Difficulty } from "@jsflow/shared";
import mongoose, { type Types } from "mongoose";

export interface IChallenge {
  slug: string;
  title: string;
  prompt: string;
  starterCode: string;
  solutionCode: string;
  tests: ChallengeTest[];
  difficulty: Difficulty;
  category: string;
  xp: number;
  hints: string[];
  author?: Types.ObjectId;
  isPublished: boolean;
  engineVersion: string;
  createdAt: Date;
  updatedAt: Date;
}

const challengeSchema = new mongoose.Schema<IChallenge>(
  {
    slug: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },
    title: {
      type: String,
      required: true,
      trim: true,
      maxlength: 120,
    },
    prompt: {
      type: String,
      required: true,
    },
    starterCode: {
      type: String,
      required: true,
    },
    solutionCode: {
      type: String,
      default: "",
    },
    tests: {
      type: [
        new mongoose.Schema(
          {
            type: {
              type: String,
              enum: ["output-equals", "output-contains", "global-equals"],
              required: true,
            },
            expected: {
              type: mongoose.Schema.Types.Mixed,
              required: true,
            },
            name: {
              type: String,
              required: false,
            },
          },
          { _id: false },
        ),
      ],
      default: [],
    },
    difficulty: {
      type: String,
      enum: ["beginner", "intermediate", "advanced"],
      default: "beginner",
    },
    category: {
      type: String,
      default: "basics",
      trim: true,
    },
    xp: {
      type: Number,
      default: 10,
      min: 0,
    },
    hints: {
      type: [String],
      default: [],
    },
    author: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: false,
    },
    isPublished: {
      type: Boolean,
      default: true,
    },
    engineVersion: {
      type: String,
      default: "0.0.0",
    },
  },
  {
    timestamps: true,
  },
);

challengeSchema.index({ category: 1, difficulty: 1, isPublished: 1 });
challengeSchema.index({ title: "text", prompt: "text" });

const Challenge =
  (mongoose.models.Challenge as mongoose.Model<IChallenge> | undefined) ??
  mongoose.model<IChallenge>("Challenge", challengeSchema);

export default Challenge;
