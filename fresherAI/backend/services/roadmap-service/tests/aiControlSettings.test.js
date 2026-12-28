import assert from "node:assert/strict";
import test from "node:test";
import mongoose from "mongoose";
import { invokeTrackedAi } from "../../../shared/aiControl.js";

test("AI control uses a string-ID settings model even if another model has an ObjectId", async () => {
  mongoose.set("bufferCommands", false);
  mongoose.model(
    "PlatformSettings",
    new mongoose.Schema({}, { strict: false, collection: "platformsettings" })
  );
  const requests = mongoose.models.AiRequest || mongoose.model(
    "AiRequest",
    new mongoose.Schema({}, { strict: false, collection: "airequestlogs" })
  );
  requests.create = async () => ({ _id: new mongoose.Types.ObjectId() });
  requests.updateOne = async () => ({ modifiedCount: 1 });

  let error;
  try {
    await invokeTrackedAi({
      mongoose,
      llm: { invoke: async () => ({}) },
      module: "roadmap",
      userId: "",
      prompt: "test",
    });
  } catch (caught) {
    error = caught;
  } finally {
    await mongoose.disconnect();
  }

  assert.equal(mongoose.models.AiControlPlatformSettings.schema.path("_id").instance, "String");
  assert.notEqual(error?.name, "CastError");
});
