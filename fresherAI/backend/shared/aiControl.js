const moduleNames = new Set(["interview", "feedback", "resume", "roadmap"]);

const getModels = (mongoose) => ({
  settings: mongoose.models.AiControlPlatformSettings || mongoose.model(
    "AiControlPlatformSettings",
    new mongoose.Schema(
      { _id: { type: String, default: "platform" } },
      { strict: false, collection: "platformsettings" }
    )
  ),
  requests: mongoose.models.AiRequest || mongoose.model(
    "AiRequest",
    new mongoose.Schema({}, { strict: false, collection: "airequestlogs", timestamps: true })
  ),
  counters: mongoose.models.AiUsageCounter || mongoose.model(
    "AiUsageCounter",
    new mongoose.Schema({}, { strict: false, collection: "aiusagecounters", timestamps: true })
  ),
});

const asTokenCount = (...values) => {
  const value = values.find((candidate) => Number.isFinite(Number(candidate)) && Number(candidate) >= 0);
  return value === undefined ? 0 : Math.floor(Number(value));
};

const reserveDailyRequest = async (counterModel, module, date, limit) => {
  const key = `${module}:${date}`;
  try {
    const counter = await counterModel.findOneAndUpdate(
      { _id: key, count: { $lt: limit } },
      { $inc: { count: 1 }, $setOnInsert: { module, date } },
      { upsert: true, returnDocument: "after" }
    ).lean();
    if (counter) return;
  } catch (error) {
    if (error.code !== 11000) throw error;
    const counter = await counterModel.findOneAndUpdate(
      { _id: key, count: { $lt: limit } },
      { $inc: { count: 1 } },
      { returnDocument: "after" }
    ).lean();
    if (counter) return;
  }

  const error = new Error("The daily AI request limit has been reached");
  error.statusCode = 429;
  error.code = "AI_DAILY_LIMIT";
  throw error;
};

const tokenUsage = (response) => {
  const usageResponse = response?.raw ?? response;
  const usage = usageResponse?.usage_metadata ?? usageResponse?.response_metadata?.tokenUsage ??
    usageResponse?.response_metadata?.usage ?? {};
  const inputTokens = asTokenCount(usage.input_tokens, usage.prompt_tokens, usage.promptTokens);
  const outputTokens = asTokenCount(usage.output_tokens, usage.completion_tokens, usage.completionTokens);
  const totalTokens = asTokenCount(usage.total_tokens, usage.totalTokens) || inputTokens + outputTokens;
  return { inputTokens, outputTokens, totalTokens };
};

const safeErrorCode = (error) => {
  const candidate = error?.code ?? error?.name ?? "AI_PROVIDER_ERROR";
  return String(candidate).replace(/[^a-zA-Z0-9_.-]/g, "").slice(0, 80) || "AI_PROVIDER_ERROR";
};

export const invokeTrackedAi = async ({ mongoose, llm, module, userId, prompt }) => {
  if (!moduleNames.has(module)) throw new Error(`Unsupported AI module: ${module}`);
  const { settings: settingsModel, requests: requestModel, counters: counterModel } = getModels(mongoose);

  const request = await requestModel.create({
    module,
    userId: mongoose.isValidObjectId(userId) ? userId : null,
    provider: "groq",
    model: llm.model ?? llm.modelName ?? process.env.GROQ_MODEL ?? "",
    status: "pending",
  });
  const startedAt = Date.now();

  try {
    const settings = await settingsModel.findById("platform").lean();
    if (settings?.maintenance?.enabled) {
      const error = new Error(settings.maintenance.message || "The platform is under maintenance");
      error.statusCode = 503;
      error.code = "MAINTENANCE_MODE";
      throw error;
    }

    const moduleConfig = settings?.modules?.find((item) => item.key === module);
    if (moduleConfig?.enabled === false) {
      const error = new Error(`The ${module} AI module is currently disabled`);
      error.statusCode = 503;
      error.code = "AI_MODULE_DISABLED";
      throw error;
    }

    const dailyLimit = Math.max(0, Number(moduleConfig?.dailyRequestLimit) || 0);
    if (dailyLimit > 0) {
      await reserveDailyRequest(
        counterModel,
        module,
        new Date().toISOString().slice(0, 10),
        dailyLimit
      );
    }

    const response = await llm.invoke(prompt);
    if (
      response &&
      typeof response === "object" &&
      Object.prototype.hasOwnProperty.call(response, "parsed") &&
      response.parsed == null
    ) {
      throw new Error("The AI response did not match its required structured output");
    }
    const usage = tokenUsage(response);
    const inputRate = Math.max(0, Number(moduleConfig?.inputCostPerMillion) || 0);
    const outputRate = Math.max(0, Number(moduleConfig?.outputCostPerMillion) || 0);
    const estimatedCost = usage.inputTokens * inputRate / 1_000_000 +
      usage.outputTokens * outputRate / 1_000_000;

    await requestModel.updateOne(
      { _id: request._id },
      {
        $set: {
          status: "succeeded",
          ...usage,
          estimatedCost,
          latencyMs: Date.now() - startedAt,
        },
      }
    );
    return response;
  } catch (error) {
    const status = error.statusCode === 503 || error.statusCode === 429 ? "blocked" : "failed";
    await requestModel.updateOne(
      { _id: request._id },
      {
        $set: {
          status,
          latencyMs: Date.now() - startedAt,
          errorCode: safeErrorCode(error),
        },
      }
    );
    throw error;
  }
};
