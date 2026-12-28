import llm from "../configs/llm.js";
import mongoose from "mongoose";
import { invokeTrackedAi } from "../../../shared/aiControl.js";
import {
  HumanMessage,
  SystemMessage,
} from "@langchain/core/messages";
import ensureResumeFeedback from "../utils/ensureResumeFeedback.js";

const resumeAnalysisSchema = {
  title: "resume_analysis",
  type: "object",
  properties: {
    name: { type: "string" },
    email: { type: "string" },
    phone: { type: "string" },
    summary: { type: "string" },
    skills: { type: "array", items: { type: "string" } },
    projects: { type: "array", items: { type: "string" } },
    education: { type: "array", items: { type: "string" } },
    experience: { type: "array", items: { type: "string" } },
    strengths: { type: "array", items: { type: "string" } },
    weaknesses: { type: "array", items: { type: "string" } },
    missingSkills: { type: "array", items: { type: "string" } },
    suggestedRole: { type: "string" },
    score: { type: "number" },
    recommendations: { type: "array", items: { type: "string" } },
  },
  required: [
    "name",
    "email",
    "phone",
    "summary",
    "skills",
    "projects",
    "education",
    "experience",
    "strengths",
    "weaknesses",
    "missingSkills",
    "suggestedRole",
    "score",
    "recommendations",
  ],
  additionalProperties: false,
};

const resumeAgent = async (resumeText, userId) => {
  const structuredLlm = llm.withStructuredOutput(resumeAnalysisSchema, {
    name: "resume_analysis",
    includeRaw: true,
  });

  const response = await invokeTrackedAi({
    mongoose,
    llm: structuredLlm,
    module: "resume",
    userId,
    prompt: [
      new SystemMessage(`
You are an ATS resume analyzer. Extract accurate information from the resume.
Use concise text. Return empty strings or arrays for factual fields not present in the resume.
Keep each education, project, and experience entry as one concise string.
Keep each list to at most 8 relevant items. The ATS score must be between 0 and 100.
Always include 3-5 resume-specific weaknesses and 3-5 actionable recommendations.
Treat missing resume evidence as a document gap, not a personal weakness. Never invent
experience or skills. If the resume is incomplete, identify concrete missing details
such as unquantified results or absent project context, and recommend how to improve them.
`),
      new HumanMessage(resumeText),
    ],
  });

  return ensureResumeFeedback(response.parsed, async ({ analysis, missingFields }) => {
    const retry = await invokeTrackedAi({
      mongoose,
      llm: structuredLlm,
      module: "resume",
      userId,
      prompt: [
        new SystemMessage(`
Review the resume and provide the missing feedback fields. These fields must not be empty.
Give 3-5 specific weaknesses in how the resume documents the candidate's experience and
3-5 concrete, prioritized recommendations tied to those weaknesses. Do not invent facts;
when evidence is absent, describe it as a gap in the resume. Keep all other required
analysis fields valid and concise.
`),
        new HumanMessage(JSON.stringify({
          resume: resumeText,
          previousAnalysis: analysis,
          missingFields,
        })),
      ],
    });

    return retry.parsed;
  });
};

export default resumeAgent;