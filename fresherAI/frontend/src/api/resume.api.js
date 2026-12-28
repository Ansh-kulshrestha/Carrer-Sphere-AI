import api from "../utils/axios";


export const getResume = async () => {
  try {
    const response = await api.get("/api/resume/get-resume");
    return response.data;
  } catch (error) {
    if (error.response?.status === 404) {
      return null;
    }

    throw error;
  }
};

export const reanalyzeResumeFeedback = async () => {
  const response = await api.post("/api/resume/reanalyze-feedback");
  return response.data;
};