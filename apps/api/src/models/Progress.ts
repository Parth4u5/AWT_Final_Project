import mongoose, { type Types } from "mongoose";

export interface IProgress {
  user: Types.ObjectId;
  challenge: Types.ObjectId;
  status: "attempted" | "solved";
  attempts: number;
  bestScore: number;
  xpEarned: number;
  completedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

const progressSchema = new mongoose.Schema<IProgress>(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    challenge: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Challenge",
      required: true,
    },
    status: {
      type: String,
      enum: ["attempted", "solved"],
      default: "attempted",
    },
    attempts: {
      type: Number,
      default: 0,
      min: 0,
    },
    bestScore: {
      type: Number,
      default: 0,
      min: 0,
    },
    xpEarned: {
      type: Number,
      default: 0,
      min: 0,
    },
    completedAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
  },
);

progressSchema.index({ user: 1, challenge: 1 }, { unique: true });
progressSchema.index({ user: 1, status: 1, completedAt: -1 });

const Progress =
  (mongoose.models.Progress as mongoose.Model<IProgress> | undefined) ??
  mongoose.model<IProgress>("Progress", progressSchema);

export default Progress;
