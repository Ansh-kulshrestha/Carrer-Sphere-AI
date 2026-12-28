import express from "express";
import {
  adminLogin,
  adminLogout,
  adminMe,
  adjustCredits,
  createAnnouncement,
  createPlan,
  creditTransactions,
  dashboard,
  deleteHistoryRecord,
  getUser,
  getUserHistory,
  listAuditLogs,
  listAnnouncements,
  listPlans,
  listPayments,
  listSupportTickets,
  listSubscriptions,
  listUsers,
  initiatePaymentRefund,
  getAdminSettings,
  getAiAnalytics,
  requireAdmin,
  setUserStatus,
  updateAdminSettings,
  updateAnnouncement,
  updatePlan,
  updateSubscription,
  updateSupportTicket,
  deleteAnnouncement,
} from "../controllers/admin.controller.js";

const adminRouter = express.Router();

adminRouter.post("/login", adminLogin);
adminRouter.post("/logout", adminLogout);
adminRouter.use(requireAdmin);
adminRouter.get("/me", adminMe);
adminRouter.get("/dashboard", dashboard);
adminRouter.get("/users", listUsers);
adminRouter.get("/users/:id", getUser);
adminRouter.get("/users/:id/history", getUserHistory);
adminRouter.delete("/users/:userId/history/:type/:recordId", deleteHistoryRecord);
adminRouter.get("/users/:id/credits", creditTransactions);
adminRouter.post("/users/:id/credits", adjustCredits);
adminRouter.patch("/users/:id/status", setUserStatus);
adminRouter.get("/payments", listPayments);
adminRouter.post("/payments/:id/refund", initiatePaymentRefund);
adminRouter.get("/activity", listAuditLogs);
adminRouter.get("/plans", listPlans);
adminRouter.post("/plans", createPlan);
adminRouter.patch("/plans/:id", updatePlan);
adminRouter.get("/subscriptions", listSubscriptions);
adminRouter.patch("/subscriptions/:userId", updateSubscription);
adminRouter.get("/support", listSupportTickets);
adminRouter.patch("/support/:id", updateSupportTicket);
adminRouter.get("/announcements", listAnnouncements);
adminRouter.post("/announcements", createAnnouncement);
adminRouter.patch("/announcements/:id", updateAnnouncement);
adminRouter.delete("/announcements/:id", deleteAnnouncement);
adminRouter.get("/settings", getAdminSettings);
adminRouter.patch("/settings", updateAdminSettings);
adminRouter.get("/ai", getAiAnalytics);

export default adminRouter;
