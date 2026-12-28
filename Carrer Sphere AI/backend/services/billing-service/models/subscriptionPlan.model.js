import mongoose from "mongoose";

const planSchema = new mongoose.Schema(
  {
    planId: { type: String, required: true, unique: true, index: true },
    name: { type: String, required: true },
    price: { type: Number, required: true, min: 0 },
    credits: { type: Number, required: true, min: 0 },
    durationDays: { type: Number, default: 0, min: 0 },
    description: { type: String, default: "" },
    active: { type: Boolean, default: true },
  },
  { timestamps: true, collection: "subscriptionplans" }
);

export default mongoose.models.SubscriptionPlan ||
  mongoose.model("SubscriptionPlan", planSchema);
