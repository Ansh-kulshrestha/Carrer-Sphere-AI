import assert from "node:assert/strict";
import test from "node:test";
import ensureResumeFeedback from "../utils/ensureResumeFeedback.js";

test("retries missing feedback while preserving findings already returned", async () => {
  const analysis = {
    weaknesses: ["No quantified project outcomes"],
    recommendations: [],
  };
  let retryInput;
  const completed = await ensureResumeFeedback(analysis, async (input) => {
    retryInput = input;
    return {
      weaknesses: ["This retry result should not replace existing findings"],
      recommendations: ["Add measurable outcomes to each project"],
    };
  });

  assert.deepEqual(retryInput.missingFields, ["recommendations"]);
  assert.deepEqual(completed.weaknesses, analysis.weaknesses);
  assert.deepEqual(completed.recommendations, [
    "Add measurable outcomes to each project",
  ]);
});

test("fails explicitly if the retry still returns blank feedback", async () => {
  await assert.rejects(
    ensureResumeFeedback(
      { weaknesses: [], recommendations: [] },
      async () => ({ weaknesses: [], recommendations: [" "] })
    ),
    { statusCode: 502 }
  );
});
