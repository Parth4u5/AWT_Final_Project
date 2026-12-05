import mongoose from "mongoose";

export interface IAnonymousUsage {
  anonId: string;
  runs: number;
  lastSeenAt: Date;
  expiresAt: Date;
  createdAt: Date;
  updatedAt: Date;
}

const anonymousUsageSchema = new mongoose.Schema<IAnonymousUsage>(
  {
    anonId: {
      type: String,
      required: true,
      unique: true,
    },
    runs: {
      type: Number,
      default: 0,
      min: 0,
    },
    lastSeenAt: {
      type: Date,
      default: () => new Date(),
    },
    expiresAt: {
      type: Date,
      required: true,
    },
  },
  {
    timestamps: true,
  },
);

anonymousUsageSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

const AnonymousUsage =
  (mongoose.models.AnonymousUsage as
    mongoose.Model<IAnonymousUsage> | undefined) ??
  mongoose.model<IAnonymousUsage>("AnonymousUsage", anonymousUsageSchema);

export default AnonymousUsage;
