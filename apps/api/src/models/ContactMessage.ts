import type { ContactStatus } from "@jsflow/shared";
import mongoose from "mongoose";

export interface IContactMessage {
  name: string;
  email: string;
  subject: string;
  message: string;
  status: ContactStatus;
  ip: string;
  createdAt: Date;
  updatedAt: Date;
}

const contactMessageSchema = new mongoose.Schema<IContactMessage>(
  {
    name: {
      type: String,
      required: true,
      trim: true,
      maxlength: 100,
    },
    email: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
    },
    subject: {
      type: String,
      default: "General inquiry",
      trim: true,
      maxlength: 150,
    },
    message: {
      type: String,
      required: true,
      trim: true,
      maxlength: 4000,
    },
    status: {
      type: String,
      enum: ["new", "read", "replied"],
      default: "new",
    },
    ip: {
      type: String,
      default: "",
    },
  },
  {
    timestamps: true,
  },
);

contactMessageSchema.index({ status: 1, createdAt: -1 });

const ContactMessage =
  (mongoose.models.ContactMessage as
    mongoose.Model<IContactMessage> | undefined) ??
  mongoose.model<IContactMessage>("ContactMessage", contactMessageSchema);

export default ContactMessage;
