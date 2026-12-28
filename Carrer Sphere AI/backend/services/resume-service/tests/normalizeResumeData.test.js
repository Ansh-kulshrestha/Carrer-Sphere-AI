import assert from "node:assert/strict";
import test from "node:test";
import normalizeResumeData from "../utils/normalizeResumeData.js";

const emptyResumeLists = () => ({
  skills: [],
  projects: [],
  education: [],
  experience: [],
  strengths: [],
  weaknesses: [],
  missingSkills: [],
  recommendations: [],
});

test("converts structured resume list entries to strings", () => {
  const resume = normalizeResumeData({
    ...emptyResumeLists(),
    education: [
      {
        degree: "Master of Computer Applications (MCA)",
        institution: "G.L.A. University",
        location: "Mathura, Uttar Pradesh",
        years: "2025-2027",
      },
    ],
  });

  assert.deepEqual(resume.education, [
    "degree: Master of Computer Applications (MCA) | institution: G.L.A. University | location: Mathura, Uttar Pradesh | years: 2025-2027",
  ]);
});

test("rejects missing or invalid list fields instead of silently storing them", () => {
  assert.throws(
    () => normalizeResumeData({ ...emptyResumeLists(), education: null }),
    /Resume analysis field "education" must be an array/
  );
});
