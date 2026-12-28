import mongoose from "mongoose";

const aiUsageCounterSchema = new mongoose.Schema(
  {
    _id: { type: String, required: true },
    module: { type: String, required: true },
    date: { type: String, required: true },
    count: { type: Number, default: 0, min: 0 },
  },
  { timestamps: true, collection: "aiusagecounters" }
);

export default mongoose.models.AiUsageCounter ||
  mongoose.model("AiUsageCounter", aiUsageCounterSchema);
