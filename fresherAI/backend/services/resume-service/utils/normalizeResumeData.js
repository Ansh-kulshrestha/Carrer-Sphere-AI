const resumeListFields = [
  "skills",
  "projects",
  "education",
  "experience",
  "strengths",
  "weaknesses",
  "missingSkills",
  "recommendations",
];

const normalizeResumeList = (items, field) => {
  if (!Array.isArray(items)) {
    throw new Error(`Resume analysis field "${field}" must be an array`);
  }

  return items
    .map((item, index) => {
      if (typeof item === "string") {
        return item.trim();
      }

      if (typeof item === "number") {
        return String(item);
      }

      if (item && typeof item === "object" && !Array.isArray(item)) {
        return Object.entries(item)
          .filter(([, value]) => value != null && String(value).trim())
          .map(([key, value]) => {
            const text = Array.isArray(value)
              ? value.join(", ")
              : typeof value === "object"
                ? JSON.stringify(value)
                : String(value).trim();
            return `${key}: ${text}`;
          })
          .join(" | ");
      }

      throw new Error(
        `Resume analysis field "${field}" contains an invalid item at index ${index}`
      );
    })
    .filter(Boolean);
};

const normalizeResumeData = (resumeData) => {
  if (!resumeData || typeof resumeData !== "object" || Array.isArray(resumeData)) {
    throw new Error("Resume analysis response must be a JSON object");
  }

  return Object.fromEntries([
    ...Object.entries(resumeData).filter(([field]) => !resumeListFields.includes(field)),
    ...resumeListFields.map((field) => [
      field,
      normalizeResumeList(resumeData[field], field),
    ]),
  ]);
};

export default normalizeResumeData;
