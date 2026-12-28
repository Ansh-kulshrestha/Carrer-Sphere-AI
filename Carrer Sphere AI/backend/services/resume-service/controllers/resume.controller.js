import fs from "fs/promises";

import Resume from "../model/resume.model.js";
import extractPdfText from "../configs/pdf.js";
import resumeAgent from "../agents/resume.agent.js";
import normalizeResumeData from "../utils/normalizeResumeData.js";

import redis from "../../../shared/redis/redis.js";

const hasFeedback = (items) =>
  Array.isArray(items) &&
  items.some((item) => typeof item === "string" && item.trim().length > 0);

export const uploadResume = async (req, res) => {
  try {

    if (!req.file) {
      return res.status(400).json({
        success: false,
        message: "Resume PDF is required",
      });
    }

    const userId = req.headers["x-user-id"];

    if (!userId) {
      return res.status(400).json({
        success: false,
        message: "User Id is required",
      });
    }

    // -----------------------
    // Extract Resume Text
    // -----------------------

    const resumeText = await extractPdfText(req.file.path);

    // -----------------------
    // AI Resume Analysis
    // -----------------------

    const aiResponse = await resumeAgent(resumeText, userId);

    const resumeData = normalizeResumeData(aiResponse);

    // -----------------------
    // MongoDB
    // -----------------------

    let resume = await Resume.findOne({ userId });

    if (resume) {

      Object.assign(resume, {
        ...resumeData,
        extractedText: resumeText,
      });

      await resume.save();

    } else {

      resume = await Resume.create({
        userId,
        extractedText: resumeText,
        ...resumeData,
      });

    }

    // -----------------------
    // Redis
    // -----------------------

    await redis.set(
      `resume:${userId}`,
      JSON.stringify(resume)
    );

    
    await fs.unlink(req.file.path);

    // -----------------------
    // Response
    // -----------------------

    return res.status(200).json({
      success: true,
      message: "Resume analyzed successfully",
      data: resume,
    });

  } catch (error) {

    console.log(error);

    if (req.file) {
      try {
        await fs.unlink(req.file.path);
      } catch {}
    }

    return res.status(error.statusCode || 500).json({
      success: false,
      message: error.message,
    });

  }
};

export const reanalyzeResumeFeedback = async (req, res) => {
  try {
    const userId = req.headers["x-user-id"];
    if (!userId) {
      return res.status(400).json({
        success: false,
        message: "User Id is required",
      });
    }

    const resume = await Resume.findOne({ userId });
    if (!resume || !resume.extractedText) {
      return res.status(404).json({
        success: false,
        message: "A saved resume with extracted text was not found",
      });
    }

    if (hasFeedback(resume.weaknesses) && hasFeedback(resume.recommendations)) {
      return res.status(409).json({
        success: false,
        message: "This resume already has complete feedback",
      });
    }

    const aiResponse = await resumeAgent(resume.extractedText, userId);
    const resumeData = normalizeResumeData(aiResponse);
    resume.weaknesses = resumeData.weaknesses;
    resume.recommendations = resumeData.recommendations;
    await resume.save();

    await redis.set(`resume:${userId}`, JSON.stringify(resume));

    return res.status(200).json({
      success: true,
      message: "Missing resume feedback regenerated successfully",
      data: resume,
    });
  } catch (error) {
    console.log(error);
    return res.status(error.statusCode || 500).json({
      success: false,
      message: error.message,
    });
  }
};

export const getResume = async (req, res) => {
  try {

    const userId = req.headers["x-user-id"];

  

    // -------------------------
    // Check Redis
    // -------------------------

    const cache = await redis.get(`resume:${userId}`);

    if (cache) {

      return res.status(200).json({
        success: true,
        source: "redis",
        data: JSON.parse(cache),
      });

    }

    // -------------------------
    // MongoDB
    // -------------------------

    const resume = await Resume.findOne({ userId });

    if (!resume) {

      return res.status(404).json({
        success: false,
        message: "Resume not found",
      });

    }

    // -------------------------
    // Update Redis
    // -------------------------

    await redis.set(
      `resume:${userId}`,
      JSON.stringify(resume)
    );

    return res.status(200).json({
      success: true,
      source: "mongodb",
      data: resume,
    });

  } catch (error) {

    console.log(error);

    return res.status(500).json({
      success: false,
      message: error.message,
    });

  }
};