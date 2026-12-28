import mongoose from "mongoose";

const aiRequestSchema = new mongoose.Schema(
  {
    module: { type: String, enum: ["interview", "feedback", "resume", "roadmap"], required: true, index: true },
    userId: { type: mongoose.Schema.Types.ObjectId, default: null, index: true },
    provider: { type: String, required: true, default: "groq" },
    model: { type: String, default: "" },
    status: { type: String, enum: ["pending", "succeeded", "failed", "blocked"], default: "pending", index: true },
    inputTokens: { type: Number, default: 0, min: 0 },
    outputTokens: { type: Number, default: 0, min: 0 },
    totalTokens: { type: Number, default: 0, min: 0 },
    estimatedCost: { type: Number, default: 0, min: 0 },
    latencyMs: { type: Number, default: 0, min: 0 },
    errorCode: { type: String, default: "" },
  },
  { timestamps: true, collection: "airequestlogs" }
);

aiRequestSchema.index({ createdAt: -1 });
aiRequestSchema.index({ module: 1, createdAt: -1 });
aiRequestSchema.index({ status: 1, createdAt: -1 });

export default mongoose.models.AiRequest ||
  mongoose.model("AiRequest", aiRequestSchema);
