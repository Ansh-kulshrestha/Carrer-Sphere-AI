import mongoose from "mongoose";

const subscriptionAdjustmentSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, required: true, index: true },
    adminUid: { type: String, required: true },
    reason: { type: String, required: true, maxlength: 500 },
    previousPlanId: { type: String, default: "" },
    previousStatus: { type: String, default: "" },
    newPlanId: { type: String, required: true },
    newStatus: { type: String, required: true },
    expiresAt: { type: Date, default: null },
  },
  { timestamps: true }
);

subscriptionAdjustmentSchema.index({ userId: 1, createdAt: -1 });

export default mongoose.models.SubscriptionAdjustment ||
  mongoose.model("SubscriptionAdjustment", subscriptionAdjustmentSchema);
