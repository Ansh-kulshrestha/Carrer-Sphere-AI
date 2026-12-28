import mongoose from "mongoose";

const adminAuditSchema = new mongoose.Schema(
  {
    adminUid: { type: String, required: true, index: true },
    adminEmail: { type: String, required: true },
    action: { type: String, required: true, index: true },
    targetUserId: { type: mongoose.Schema.Types.ObjectId, default: null, index: true },
    targetFirebaseUid: { type: String, default: "" },
    targetEmail: { type: String, default: "" },
    reason: { type: String, default: "" },
    details: { type: mongoose.Schema.Types.Mixed, default: {} },
  },
  { timestamps: true }
);

adminAuditSchema.index({ createdAt: -1 });

export default mongoose.models.AdminAudit || mongoose.model("AdminAudit", adminAuditSchema);
