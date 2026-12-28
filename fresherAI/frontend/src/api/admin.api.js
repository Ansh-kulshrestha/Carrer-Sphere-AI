import api from "../utils/axios";

const adminApi = {
  login: (token) => api.post("/api/admin/login", { token }),
  logout: () => api.post("/api/admin/logout"),
  me: () => api.get("/api/admin/me"),
  dashboard: () => api.get("/api/admin/dashboard"),
  users: (params) => api.get("/api/admin/users", { params }),
  user: (id) => api.get(`/api/admin/users/${id}`),
  history: (id) => api.get(`/api/admin/users/${id}/history`),
  adjustCredits: (id, data, idempotencyKey) =>
    api.post(`/api/admin/users/${id}/credits`, data, {
      headers: { "Idempotency-Key": idempotencyKey },
    }),
  updateStatus: (id, data) => api.patch(`/api/admin/users/${id}/status`, data),
  deleteHistory: (userId, type, recordId, reason) =>
    api.delete(`/api/admin/users/${userId}/history/${type}/${recordId}`, { data: { reason } }),
  payments: (params) => api.get("/api/admin/payments", { params }),
  refundPayment: (id, reason) => api.post(`/api/admin/payments/${id}/refund`, { reason }),
  activity: (params) => api.get("/api/admin/activity", { params }),
  plans: () => api.get("/api/admin/plans"),
  createPlan: (data) => api.post("/api/admin/plans", data),
  updatePlan: (id, data) => api.patch(`/api/admin/plans/${id}`, data),
  subscriptions: (params) => api.get("/api/admin/subscriptions", { params }),
  updateSubscription: (userId, data) => api.patch(`/api/admin/subscriptions/${userId}`, data),
  support: (params) => api.get("/api/admin/support", { params }),
  updateSupport: (id, data) => api.patch(`/api/admin/support/${id}`, data),
  announcements: () => api.get("/api/admin/announcements"),
  createAnnouncement: (data) => api.post("/api/admin/announcements", data),
  updateAnnouncement: (id, data) => api.patch(`/api/admin/announcements/${id}`, data),
  deleteAnnouncement: (id, reason) => api.delete(`/api/admin/announcements/${id}`, { data: { reason } }),
  settings: () => api.get("/api/admin/settings"),
  updateSettings: (data) => api.patch("/api/admin/settings", data),
  aiAnalytics: (params) => api.get("/api/admin/ai", { params }),
};

export default adminApi;
