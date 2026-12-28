import mongoose from "mongoose";

const announcementSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true, maxlength: 120 },
    message: { type: String, required: true, trim: true, maxlength: 5000 },
    type: { type: String, enum: ["announcement", "maintenance", "update"], default: "announcement" },
    published: { type: Boolean, default: false, index: true },
    startsAt: { type: Date, default: Date.now },
    endsAt: { type: Date, default: null },
    createdBy: { type: String, required: true },
  },
  { timestamps: true }
);

announcementSchema.index({ published: 1, startsAt: 1, endsAt: 1 });

export default mongoose.models.Announcement ||
  mongoose.model("Announcement", announcementSchema);
