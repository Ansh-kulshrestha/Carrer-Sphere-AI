import mongoose from "mongoose";

const userSubscriptionSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, required: true, unique: true, index: true },
    planId: { type: String, required: true, index: true },
    planName: { type: String, required: true },
    status: { type: String, enum: ["active", "cancelled", "expired"], default: "active", index: true },
    source: { type: String, enum: ["purchase", "admin"], required: true },
    startsAt: { type: Date, required: true },
    expiresAt: { type: Date, default: null, index: true },
    changedBy: { type: String, default: "" },
  },
  { timestamps: true, collection: "usersubscriptions" }
);

export default mongoose.models.UserSubscription ||
  mongoose.model("UserSubscription", userSubscriptionSchema);
