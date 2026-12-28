import express from "express";
import upload from "../configs/multer.js";
import {
  getResume,
  reanalyzeResumeFeedback,
  uploadResume,
} from "../controllers/resume.controller.js";



const resumeRouter = express.Router();

const uploadResumeFile = (req, res, next) => {
  upload.single("resume")(req, res, (error) => {
    if (!error) {
      return next();
    }

    if (error.code === "LIMIT_FILE_SIZE") {
      return res.status(413).json({
        success: false,
        message: "Resume file must be 20 MB or smaller",
      });
    }

    if (error.message === "Only PDF files are allowed") {
      return res.status(400).json({
        success: false,
        message: error.message,
      });
    }

    return next(error);
  });
};

resumeRouter.post(
  "/upload",
  uploadResumeFile,
  uploadResume
);
resumeRouter.post("/reanalyze-feedback", reanalyzeResumeFeedback);
resumeRouter.get("/get-resume",getResume)
export default resumeRouter;