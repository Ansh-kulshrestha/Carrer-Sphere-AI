export const readFinalSpeechResults = (event, nextResultIndex = 0) => {
  const results = event?.results;
  if (!results || typeof results.length !== "number") {
    return { transcripts: [], nextResultIndex };
  }

  const eventResultIndex = Number.isInteger(event.resultIndex)
    ? event.resultIndex
    : nextResultIndex;
  const startIndex = Math.max(eventResultIndex, nextResultIndex);
  let nextIndex = nextResultIndex;
  const transcripts = [];

  for (let index = startIndex; index < results.length; index += 1) {
    const result = results[index];
    if (!result?.isFinal) continue;

    const transcript = result[0]?.transcript?.trim();
    if (transcript) transcripts.push(transcript);
    nextIndex = index + 1;
  }

  return { transcripts, nextResultIndex: nextIndex };
};
