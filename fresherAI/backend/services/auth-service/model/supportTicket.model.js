import mongoose from "mongoose";

const supportTicketSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, required: true, index: true },
    subject: { type: String, required: true, trim: true, maxlength: 120 },
    message: { type: String, required: true, trim: true, maxlength: 5000 },
    category: { type: String, enum: ["support", "feedback", "complaint"], default: "support", index: true },
    status: { type: String, enum: ["open", "in_progress", "resolved"], default: "open", index: true },
    adminReply: { type: String, default: "", maxlength: 5000 },
    repliedBy: { type: String, default: "" },
    resolvedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

supportTicketSchema.index({ status: 1, createdAt: -1 });

export default mongoose.models.SupportTicket ||
  mongoose.model("SupportTicket", supportTicketSchema);
