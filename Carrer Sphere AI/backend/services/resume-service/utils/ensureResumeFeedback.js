const feedbackFields = ["weaknesses", "recommendations"];

const hasFeedback = (items) =>
  Array.isArray(items) &&
  items.some((item) => typeof item === "string" && item.trim().length > 0);

const ensureResumeFeedback = async (analysis, retryAnalysis) => {
  const missingFields = feedbackFields.filter((field) => !hasFeedback(analysis?.[field]));
  if (missingFields.length === 0) return analysis;

  const retry = await retryAnalysis({ analysis, missingFields });
  const completedAnalysis = { ...analysis };

  for (const field of missingFields) {
    if (hasFeedback(retry?.[field])) {
      completedAnalysis[field] = retry[field];
    }
  }

  const stillMissing = feedbackFields.filter((field) => !hasFeedback(completedAnalysis[field]));
  if (stillMissing.length > 0) {
    const error = new Error(
      "Resume analysis could not produce actionable weaknesses and recommendations. Please retry the upload."
    );
    error.statusCode = 502;
    throw error;
  }

  return completedAnalysis;
};

export default ensureResumeFeedback;
