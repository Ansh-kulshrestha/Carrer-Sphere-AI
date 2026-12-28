import {
  HumanMessage,
  SystemMessage,
} from "@langchain/core/messages";

import llm from "../configs/llm.js";
import searchVideo from "../configs/youtube.js";
import mongoose from "mongoose";
import { invokeTrackedAi } from "../../../shared/aiControl.js";

const resourceAgent = async (state) => {
  try {

    const roadmap = state.roadmap;

    // ----------------------------------
    // Get all module titles
    // ----------------------------------

    const moduleTitles = roadmap.modules
      .map((module) => module.title)
      .join("\n");

    // ----------------------------------
    // Single Groq Call
    // ----------------------------------

    const docsResponse = await invokeTrackedAi({
      mongoose,
      llm,
      module: "roadmap",
      userId: state.userId,
      prompt: [
      new SystemMessage(`
You are an expert software engineer.

For every module below return the official documentation.

Rules:

1. Prefer official documentation.
2. If official documentation does not exist, return the best learning article.
3. Return ONLY valid JSON.
4. Do not explain anything.
5. Keep the same title.

Return format:

[
  {
    "title":"",
    "article":""
  }
]
`),

      new HumanMessage(`
Modules:

${moduleTitles}
`),

      ],
    });

    let docs = [];

    try {

      docs = JSON.parse(
        docsResponse.content
          .replace(/```json/g, "")
          .replace(/```/g, "")
          .trim()
      );

    } catch {

      docs = [];

    }

    // ----------------------------------
    // Create Docs Map
    // ----------------------------------

    const docsMap = new Map();

    docs.forEach((item) => {

      docsMap.set(
        item.title.toLowerCase(),
        item.article
      );

    });

    const modulesWithResources = [];
    const youtubeConcurrency = 1;

    for (
      let index = 0;
      index < roadmap.modules.length;
      index += youtubeConcurrency
    ) {
      const moduleBatch = roadmap.modules.slice(
        index,
        index + youtubeConcurrency
      );
      const modulesWithBatchResources = await Promise.all(
        moduleBatch.map(async (module) => {
          let video = null;

          try {
            video = await searchVideo(module.title);
          } catch (err) {
            console.log(err.message);
          }

          return {
            ...module,
            youtube:
              video?.url ||
              `https://www.youtube.com/results?search_query=${encodeURIComponent(
                `${module.title} tutorial`
              )}`,
            article: docsMap.get(module.title.toLowerCase()) || "",
          };
        })
      );
      modulesWithResources.push(...modulesWithBatchResources);
    }

    roadmap.modules = modulesWithResources;

    return {

      ...state,

      roadmap,

    };

  } catch (error) {

    console.log(error);

    throw error;

  }
};

export default resourceAgent;