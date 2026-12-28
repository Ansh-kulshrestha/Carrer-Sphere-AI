import assert from "node:assert/strict";
import test from "node:test";
import { readFinalSpeechResults } from "../src/utils/speechTranscript.js";

const result = (transcript, isFinal = true) => ({
  0: { transcript },
  isFinal,
});

test("consumes only new final speech results and skips repeated events", () => {
  const first = readFinalSpeechResults({
    resultIndex: 0,
    results: [result("I am", true), result("answering", false)],
  });
  assert.deepEqual(first, {
    transcripts: ["I am"],
    nextResultIndex: 1,
  });

  const secondEvent = {
    resultIndex: 1,
    results: [result("I am", true), result("answering now", true)],
  };
  const second = readFinalSpeechResults(secondEvent, first.nextResultIndex);
  assert.deepEqual(second, {
    transcripts: ["answering now"],
    nextResultIndex: 2,
  });

  const duplicate = readFinalSpeechResults(secondEvent, second.nextResultIndex);
  assert.deepEqual(duplicate, {
    transcripts: [],
    nextResultIndex: 2,
  });
});

test("handles a fresh recognition session after its result indices reset", () => {
  const resultForNewSession = readFinalSpeechResults({
    resultIndex: 0,
    results: [result("Start again", true)],
  });

  assert.deepEqual(resultForNewSession.transcripts, ["Start again"]);
  assert.equal(resultForNewSession.nextResultIndex, 1);
});
