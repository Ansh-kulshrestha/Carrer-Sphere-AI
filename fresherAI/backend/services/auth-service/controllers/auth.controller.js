import crypto from "crypto";

import { getAuth } from "firebase-admin/auth";


import { app } from "../configs/firebase.js";
import User from "../model/user.model.js";
import CreditTransaction from "../model/creditTransaction.model.js";
import AdminRefund from "../model/adminRefund.model.js";
import  redis from "../../../shared/redis/redis.js";
import mongoose from "mongoose";
import PlatformSettings from "../model/platformSettings.model.js";
import { withPaymentOperationLock } from "../../../shared/paymentOperationLock.js";

const Payment = mongoose.models.AdminPayment || mongoose.model(
  "AdminPayment",
  new mongoose.Schema({}, { strict: false, collection: "payments" })
);


export const login = async (req, res) => {

  try {

    const { token } = req.body;

    const decoded = await getAuth(app).verifyIdToken(token, true);

    let user = await User.findOne({
      firebaseUid: decoded.uid,
    });

    if (!user) {

      user = await User.create({

        firebaseUid: decoded.uid,

        email: decoded.email,

        name: decoded.name

      });

    }

    if (user.accountStatus === "suspended") {
      return res.status(403).json({
        success: false,
        message: "This account is suspended",
      });
    }

    user.lastLoginAt = new Date();
    await user.save();

    const sessionId =crypto.randomUUID();

    await redis.set(`session:${sessionId}`, JSON.stringify({
        userId:
        user._id,

        firebaseUid:
        user.firebaseUid,

        name:
        user.name,

        email:
        user.email,

        interviewCoin:
        user.interviewCoin,

        accountStatus:
        user.accountStatus

      }),"EX", 60 * 60 * 24 * 7);
    await redis.set(`user-credits:${user._id}`, String(user.interviewCoin));

    res.cookie( "session", sessionId,{
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: "strict",
        maxAge:1000 * 60 * 60 * 24 * 7,
      }
    );

    return res.json({ success:true,user});

  } catch (error) {

    return res.status(401).json({ message: error.message, });

  }

};

export const logout = async (req, res) => {
  try {

    const sessionId = req.cookies?.session;

    if (sessionId) {
      await redis.del(`session:${sessionId}`);
    }

    res.clearCookie("session", {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "strict",
    });

    return res.json({
      success: true,
      message: "Logged out successfully",
    });

  } catch (error) {

    return res.status(500).json({
      success: false,
      message: error.message,
    });

  }
};
export const useInterviewCoins = async (req, res) => {
  try {
const sessionId = req.cookies?.session;

  if (!sessionId) {
    return res.status(401).json({ success: false, message: "Unauthorized" });
  }

  const session = await redis.get(`session:${sessionId}`);

  if (!session) {
    return res.status(401).json({ success: false, message: "Session expired" });
  }

  const sessionData = JSON.parse(session);
  const coins = Number(req.body.coins);
  const action = req.body.action;
  const actionModules = {
    interview: ["interview", "feedback"],
    "resume-analysis": ["resume"],
    "resume-score": ["resume"],
    roadmap: ["roadmap"],
    "resume-builder": [],
  };
  if (!Object.prototype.hasOwnProperty.call(actionModules, action)) {
    return res.status(400).json({ success: false, message: "A valid feature action is required" });
  }
  const settings = await PlatformSettings.findById("platform").lean();
  if (settings?.maintenance?.enabled) {
    return res.status(503).json({ success: false, message: settings.maintenance.message });
  }
  const disabledModule = actionModules[action].find((module) =>
    settings?.modules?.some((item) => item.key === module && item.enabled === false)
  );
  if (disabledModule) {
    return res.status(503).json({ success: false, message: `The ${disabledModule} AI module is currently disabled` });
  }

    if (!Number.isSafeInteger(coins) || coins <= 0) {
      return res.status(400).json({
        success: false,
        message: "A positive whole number of coins is required",
      });
    }

    const user = await User.findOneAndUpdate(
      {
        _id: sessionData.userId,
        accountStatus: "active",
        interviewCoin: { $gte: coins },
      },
      {
        $inc: {
          interviewCoin: -coins,
          totalCreditsUsed: coins,
        },
      },
      { returnDocument: "after" }
    );

    if (!user) {
      const existingUser = await User.findById(sessionData.userId);
      if (!existingUser) {
        return res.status(404).json({ success: false, message: "User not found" });
      }
      if (existingUser.accountStatus === "suspended") {
        return res.status(403).json({ success: false, message: "This account is suspended" });
      }
      return res.status(403).json({
        success: false,
        message: "Not enough interview coins",
        interviewCoin: existingUser.interviewCoin,
      });
    }

    await redis.set(`session:${sessionId}`, JSON.stringify({
        userId:
        user._id,

        firebaseUid:
        user.firebaseUid,

        name:
        user.name,

        email:
        user.email,

        interviewCoin:
        user.interviewCoin,

        accountStatus:
        user.accountStatus

      }),"EX", 60 * 60 * 24 * 7);
    await redis.set(`user-credits:${user._id}`, String(user.interviewCoin));

    await CreditTransaction.create({
      userId: user._id,
      type: "usage",
      operation: "spend",
      amount: coins,
      delta: -coins,
      balanceAfter: user.interviewCoin,
      reason: typeof action === "string" ? action.trim().slice(0, 80) : "",
      status: "completed",
    });


    return res.status(200).json({
      success: true,
      message: "Interview coins updated successfully",
      action,
      interviewCoin: user.interviewCoin,
      totalCreditsUsed: user.totalCreditsUsed,
    });

  } catch (error) {

    console.log(error);

    return res.status(500).json({
      success: false,
      message: error.message,
    });

  }
};

export const checkFeatureAccess = async (req, res) => {
  try {
    const sessionId = req.cookies?.session;
    const session = sessionId ? await redis.get(`session:${sessionId}`) : null;
    if (!session) return res.status(401).json({ success: false, message: "Sign in to continue" });
    const requested = typeof req.query.modules === "string" ? req.query.modules.split(",") : [];
    const allowedModules = new Set(["interview", "feedback", "resume", "roadmap"]);
    if (!requested.length || requested.some((module) => !allowedModules.has(module))) {
      return res.status(400).json({ success: false, message: "Valid AI module names are required" });
    }
    const settings = await PlatformSettings.findById("platform").lean();
    if (settings?.maintenance?.enabled) {
      return res.status(503).json({ success: false, message: settings.maintenance.message });
    }
    const disabled = requested.find((module) =>
      settings?.modules?.some((item) => item.key === module && item.enabled === false)
    );
    if (disabled) return res.status(503).json({ success: false, message: `The ${disabled} AI module is currently disabled` });
    return res.json({ success: true });
  } catch (error) {
    console.error("Feature access check failed:", error);
    return res.status(500).json({ success: false, message: "Unable to check feature availability" });
  }
};

export const addCoins = async (req, res) => {
  const sessionId = req.cookies?.session;
  const orderId = req.body?.orderId;
  if (!sessionId) return res.status(401).json({ success: false, message: "Unauthorized" });
  if (typeof orderId !== "string" || orderId.length < 5 || orderId.length > 100) {
    return res.status(400).json({ success: false, message: "A verified payment order ID is required" });
  }

  try {
    const session = await redis.get(`session:${sessionId}`);
    if (!session) return res.status(401).json({ success: false, message: "Session expired" });
    const sessionData = JSON.parse(session);
    const payment = await Payment.findOne({
      razorpayOrderId: orderId,
      userId: sessionData.userId,
      status: "paid",
    }).lean();
    if (!payment) {
      return res.status(403).json({ success: false, message: "No verified payment exists for this order" });
    }
    const outcome = await withPaymentOperationLock(redis, payment._id, async () => {
      const currentPayment = await Payment.findOne({
        _id: payment._id,
        status: "paid",
      }).lean();
      if (!currentPayment) {
        return { status: 403, body: { success: false, message: "No verified payment exists for this order" } };
      }

      const refund = await AdminRefund.findOne({
        paymentRecordId: currentPayment._id,
        status: { $in: ["initiating", "pending", "processed", "unknown"] },
      }).select("_id").lean();
      if (refund) {
        return { status: 409, body: { success: false, message: "Credits cannot be claimed while this payment has a refund request" } };
      }

      const claimedPayment = await Payment.findOneAndUpdate(
        { _id: currentPayment._id, status: "paid", creditsAppliedAt: { $exists: false } },
        { $set: { creditsAppliedAt: new Date() } },
        { returnDocument: "after" }
      ).lean();

      if (!claimedPayment) {
        const [existingUser, priorGrant, alreadyClaimed] = await Promise.all([
          User.findById(sessionData.userId).select("interviewCoin accountStatus").lean(),
          CreditTransaction.findOne({ idempotencyKey: `payment:${currentPayment._id}`, status: "completed" }).lean(),
          Payment.exists({ _id: currentPayment._id, creditsAppliedAt: { $exists: true } }),
        ]);
        if (alreadyClaimed && priorGrant && existingUser) {
          if (existingUser.accountStatus === "suspended") {
            return { status: 403, body: { success: false, message: "This account is suspended" } };
          }
          return {
            status: 200,
            body: { success: true, message: "Credits for this payment were already applied", interviewCoin: existingUser.interviewCoin },
          };
        }
        return { status: 409, body: { success: false, message: "This payment is already being processed" } };
      }

      const coins = Number(claimedPayment.interviewCoins);
      if (!Number.isSafeInteger(coins) || coins <= 0) {
        await Payment.updateOne({ _id: currentPayment._id }, { $unset: { creditsAppliedAt: 1 } });
        return { status: 409, body: { success: false, message: "The verified payment has an invalid credit amount" } };
      }

      const user = await User.findOneAndUpdate(
        { _id: sessionData.userId, $or: [{ accountStatus: "active" }, { accountStatus: { $exists: false } }] },
        { $inc: { interviewCoin: coins } },
        { returnDocument: "after" }
      );
      if (!user) {
        await Payment.updateOne({ _id: currentPayment._id }, { $unset: { creditsAppliedAt: 1 } });
        const exists = await User.exists({ _id: sessionData.userId });
        return {
          status: exists ? 403 : 404,
          body: { success: false, message: exists ? "This account is suspended" : "User not found" },
        };
      }

      await CreditTransaction.create({
        userId: user._id,
        type: "payment",
        operation: "purchase",
        amount: coins,
        delta: coins,
        balanceAfter: user.interviewCoin,
        reason: `Verified Razorpay order ${orderId}`,
        idempotencyKey: `payment:${currentPayment._id}`,
        referenceId: orderId,
        status: "completed",
      });

      await redis.set(`session:${sessionId}`, JSON.stringify({
        userId: user._id,
        firebaseUid: user.firebaseUid,
        name: user.name,
        email: user.email,
        interviewCoin: user.interviewCoin,
        accountStatus: user.accountStatus,
      }), "EX", 60 * 60 * 24 * 7);
      await redis.set(`user-credits:${user._id}`, String(user.interviewCoin));
      return { status: 200, body: { success: true, interviewCoin: user.interviewCoin } };
    });

    return res.status(outcome.status).json(outcome.body);
  } catch (error) {
    console.error("Verified payment credit grant failed:", error);
    return res.status(error.statusCode || 500).json({ success: false, message: error.statusCode ? error.message : "Unable to apply verified payment credits" });
  }
};