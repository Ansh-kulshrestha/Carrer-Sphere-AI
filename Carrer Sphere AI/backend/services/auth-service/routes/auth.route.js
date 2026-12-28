import express from "express";
import { addCoins, checkFeatureAccess, login, logout, useInterviewCoins } from "../controllers/auth.controller.js";
import { createSupportTicket, listMyAnnouncements, listMySupportTickets } from "../controllers/support.controller.js";




const authRouter = express.Router();

authRouter.post("/login",login);

authRouter.get("/logout",logout)

authRouter.post("/add-coins", addCoins)

authRouter.post(
  "/use-interview-coins",
  useInterviewCoins
);
authRouter.get("/support", listMySupportTickets);
authRouter.post("/support", createSupportTicket);
authRouter.get("/announcements", listMyAnnouncements);
authRouter.get("/feature-access", checkFeatureAccess);

export default authRouter;