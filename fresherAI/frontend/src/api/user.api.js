import api from "../utils/axios";




  export  const getCurrentUser = async () => {

      try {

        const response = await api.get(
          "/api/me" 
        );

        return response.data

      } catch (error) {

       
        console.log(
          error.response?.data ||
          error.message
        );
        return null
    };}


export const spendCoins = async (data) => {
  const response = await api.post(
    "/api/auth/use-interview-coins",
    data
  );

  return response.data;
};

export const submitSupportRequest = async (data) => {
  const response = await api.post("/api/auth/support", data);
  return response.data;
};

export const getSupportRequests = async () => {
  const response = await api.get("/api/auth/support");
  return response.data;
};

export const getAnnouncements = async () => {
  const response = await api.get("/api/auth/announcements");
  return response.data;
};
