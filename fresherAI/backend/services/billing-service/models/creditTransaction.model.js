import mongoose from "mongoose";

const creditTransactionSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, required: true, index: true },
    type: { type: String, required: true },
    operation: { type: String, required: true },
    amount: { type: Number, required: true, min: 0 },
    delta: { type: Number, required: true },
    balanceAfter: { type: Number, required: true, min: 0 },
    reason: { type: String, default: "" },
    adminUid: { type: String, default: "" },
    idempotencyKey: { type: String, sparse: true, unique: true },
    status: { type: String, enum: ["pending", "completed", "failed"], default: "completed" },
    referenceId: { type: String, default: "" },
  },
  { timestamps: true, collection: "credittransactions" }
);

creditTransactionSchema.index({ userId: 1, createdAt: -1 });

export default mongoose.models.BillingCreditTransaction ||
  mongoose.model("BillingCreditTransaction", creditTransactionSchema);
