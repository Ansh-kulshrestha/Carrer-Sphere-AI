import mongoose from "mongoose";

const adminRefundSchema = new mongoose.Schema(
  {
    paymentRecordId: { type: mongoose.Schema.Types.ObjectId, required: true, index: true },
    status: { type: String, required: true },
  },
  { strict: false, collection: "adminrefunds" }
);

export default mongoose.models.BillingAdminRefund ||
  mongoose.model("BillingAdminRefund", adminRefundSchema);
