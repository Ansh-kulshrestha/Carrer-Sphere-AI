import mongoose from "mongoose";

const adminRefundSchema = new mongoose.Schema(
  {
    paymentRecordId: { type: mongoose.Schema.Types.ObjectId, required: true, unique: true, index: true },
    userId: { type: mongoose.Schema.Types.ObjectId, required: true, index: true },
    razorpayPaymentId: { type: String, required: true },
    refundId: { type: String, default: "" },
    amount: { type: Number, required: true, min: 0 },
    status: { type: String, enum: ["initiating", "pending", "processed", "failed", "unknown"], default: "initiating", index: true },
    creditsAmount: { type: Number, min: 0, default: 0 },
    creditsDebited: { type: Boolean, default: false },
    creditsRestored: { type: Boolean, default: false },
    reason: { type: String, required: true, maxlength: 500 },
    adminUid: { type: String, required: true },
    providerErrorCode: { type: String, default: "" },
  },
  { timestamps: true, collection: "adminrefunds" }
);

export default mongoose.models.AdminRefund ||
  mongoose.model("AdminRefund", adminRefundSchema);
