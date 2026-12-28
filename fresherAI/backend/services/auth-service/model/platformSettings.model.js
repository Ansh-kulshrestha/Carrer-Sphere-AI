import mongoose from "mongoose";

const moduleSettingSchema = new mongoose.Schema(
  {
    key: { type: String, enum: ["interview", "feedback", "resume", "roadmap"], required: true },
    enabled: { type: Boolean, default: true },
    dailyRequestLimit: { type: Number, min: 0, default: 0 },
    inputCostPerMillion: { type: Number, min: 0, default: 0 },
    outputCostPerMillion: { type: Number, min: 0, default: 0 },
  },
  { _id: false }
);

const platformSettingsSchema = new mongoose.Schema(
  {
    _id: { type: String, default: "platform" },
    maintenance: {
      enabled: { type: Boolean, default: false },
      message: { type: String, default: "The platform is temporarily under maintenance.", maxlength: 500 },
    },
    modules: { type: [moduleSettingSchema], default: [] },
  },
  { timestamps: true, collection: "platformsettings" }
);

export default mongoose.models.PlatformSettings ||
  mongoose.model("PlatformSettings", platformSettingsSchema);
