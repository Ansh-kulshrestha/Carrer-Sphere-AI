import express from "express";
import { createOrder, getPlans, verifyPayment } from "../controllers/billing.controller.js";



const paymentRouter = express.Router();

paymentRouter.get("/plans", getPlans)

paymentRouter.post("/create", createOrder)
paymentRouter.post("/verify",  verifyPayment)


export default paymentRouter;
