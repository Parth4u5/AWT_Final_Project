import mongoose, { type Types } from "mongoose";

export interface IRating {
  user: Types.ObjectId;
  example: Types.ObjectId;
  stars: number;
  comment: string;
  createdAt: Date;
  updatedAt: Date;
}

const ratingSchema = new mongoose.Schema<IRating>(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    example: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Example",
      required: true,
    },
    stars: {
      type: Number,
      required: true,
      min: 1,
      max: 5,
    },
    comment: {
      type: String,
      default: "",
      maxlength: 500,
    },
  },
  {
    timestamps: true,
  },
);

ratingSchema.index({ user: 1, example: 1 }, { unique: true });

const Rating =
  (mongoose.models.Rating as mongoose.Model<IRating> | undefined) ??
  mongoose.model<IRating>("Rating", ratingSchema);

export default Rating;
