import assert from "node:assert/strict";
import test from "node:test";
import mongoose from "mongoose";
import { invokeTrackedAi } from "../../../shared/aiControl.js";

test("tracks raw usage and marks invalid structured AI output as failed", async () => {
  const settings = mongoose.models.AiControlPlatformSettings ||
    mongoose.model(
      "AiControlPlatformSettings",
      new mongoose.Schema({}, { strict: false, collection: "platformsettings" })
    );
  const requests = mongoose.models.AiRequest ||
    mongoose.model(
      "AiRequest",
      new mongoose.Schema({}, { strict: false, collection: "airequestlogs" })
    );

  settings.findById = () => ({ lean: async () => null });
  let requestNumber = 0;
  const updates = [];
  requests.create = async () => ({ _id: `request-${++requestNumber}` });
  requests.updateOne = async (_filter, update) => {
    updates.push(update.$set);
    return { modifiedCount: 1 };
  };

  const tracked = await invokeTrackedAi({
    mongoose,
    llm: {
      invoke: async () => ({
        raw: { usage_metadata: { input_tokens: 12, output_tokens: 7 } },
        parsed: { score: 85 },
      }),
    },
    module: "resume",
    userId: "",
    prompt: "test",
  });
  assert.deepEqual(tracked.parsed, { score: 85 });
  assert.equal(updates[0].inputTokens, 12);
  assert.equal(updates[0].outputTokens, 7);
  assert.equal(updates[0].totalTokens, 19);

  await assert.rejects(
    invokeTrackedAi({
      mongoose,
      llm: { invoke: async () => ({ raw: {}, parsed: null }) },
      module: "resume",
      userId: "",
      prompt: "test",
    }),
    /required structured output/
  );
  assert.equal(updates[1].status, "failed");
});
