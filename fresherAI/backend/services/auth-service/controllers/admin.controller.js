import crypto from "crypto";
import mongoose from "mongoose";
import Razorpay from "razorpay";
import { getAuth } from "firebase-admin/auth";
import { app } from "../configs/firebase.js";
import redis from "../../../shared/redis/redis.js";
import Admin from "../model/admin.model.js";
import AdminAudit from "../model/adminAudit.model.js";
import AdminRefund from "../model/adminRefund.model.js";
import { withPaymentOperationLock } from "../../../shared/paymentOperationLock.js";
import CreditTransaction from "../model/creditTransaction.model.js";
import SubscriptionPlan from "../model/subscriptionPlan.model.js";
import UserSubscription from "../model/userSubscription.model.js";
import SubscriptionAdjustment from "../model/subscriptionAdjustment.model.js";
import SupportTicket from "../model/supportTicket.model.js";
import Announcement from "../model/announcement.model.js";
import PlatformSettings from "../model/platformSettings.model.js";
import AiRequest from "../model/aiRequest.model.js";
import User from "../model/user.model.js";

const looseModel = (name, collection) => mongoose.models[name] ||
  mongoose.model(name, new mongoose.Schema({}, { strict: false, collection }));

const Interview = looseModel("AdminInterview", "interviews");
const Resume = looseModel("AdminResume", "resumes");
const Roadmap = looseModel("AdminRoadmap", "roadmaps");
const Payment = looseModel("AdminPayment", "payments");

const sessionCookieOptions = () => ({
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "strict",
  path: "/",
  maxAge: 1000 * 60 * 60 * 8,
});

const audit = (admin, action, user = null, reason = "", details = {}) =>
  AdminAudit.create({
    adminUid: admin.firebaseUid,
    adminEmail: admin.email,
    action,
    targetUserId: user?._id ?? null,
    targetFirebaseUid: user?.firebaseUid ?? "",
    targetEmail: user?.email ?? "",
    reason,
    details,
  });

export const adminLogin = async (req, res) => {
  const { token } = req.body ?? {};
  if (typeof token !== "string" || token.length < 20) {
    return res.status(400).json({ success: false, message: "A Firebase ID token is required" });
  }

  try {
    const decoded = await getAuth(app).verifyIdToken(token, true);
    const admin = await Admin.findOne({ firebaseUid: decoded.uid, active: true }).lean();
    if (!admin) {
      return res.status(403).json({
        success: false,
        message: "This Google account is not provisioned for admin access. A trusted operator must add its Firebase UID; an email address alone cannot grant admin access.",
      });
    }

    const sessionId = crypto.randomUUID();
    const session = {
      firebaseUid: admin.firebaseUid,
      email: admin.email,
      name: admin.name,
      role: admin.role,
    };
    await redis.set(`admin-session:${sessionId}`, JSON.stringify(session), "EX", 60 * 60 * 8);
    res.cookie("admin_session", sessionId, sessionCookieOptions());
    return res.json({ success: true, admin: session });
  } catch (error) {
    console.error("Admin authentication failed:", error.message);
    return res.status(401).json({ success: false, message: "Admin authentication failed" });
  }
};

export const adminLogout = async (req, res) => {
  const sessionId = req.cookies?.admin_session;
  if (sessionId) await redis.del(`admin-session:${sessionId}`);
  res.clearCookie("admin_session", { ...sessionCookieOptions(), maxAge: undefined });
  return res.json({ success: true });
};

export const requireAdmin = async (req, res, next) => {
  try {
    const sessionId = req.cookies?.admin_session;
    if (!sessionId) return res.status(401).json({ success: false, message: "Admin sign-in required" });

    const rawSession = await redis.get(`admin-session:${sessionId}`);
    if (!rawSession) return res.status(401).json({ success: false, message: "Admin session expired" });

    const session = JSON.parse(rawSession);
    const [admin, user] = await Promise.all([
      Admin.findOne({
        firebaseUid: session.firebaseUid,
        active: true,
      }).lean(),
      User.findOne({ firebaseUid: session.firebaseUid }).select("accountStatus").lean(),
    ]);
    if (!admin) {
      await redis.del(`admin-session:${sessionId}`);
      return res.status(403).json({ success: false, message: "Admin access has been revoked" });
    }
    if (user?.accountStatus === "suspended" || await redis.get(`account-status:${session.firebaseUid}`) === "suspended") {
      await redis.del(`admin-session:${sessionId}`);
      return res.status(403).json({ success: false, message: "This account is suspended" });
    }

    req.admin = {
      firebaseUid: admin.firebaseUid,
      email: admin.email,
      name: admin.name,
      role: admin.role,
    };
    return next();
  } catch (error) {
    return next(error);
  }
};

export const adminMe = (req, res) => res.json({ success: true, admin: req.admin });

const groupByPeriod = (format, match = {}) => [
  { $match: match },
  { $group: { _id: { $dateToString: { format, date: "$createdAt" } }, count: { $sum: 1 } } },
  { $sort: { _id: 1 } },
];

export const dashboard = async (_req, res) => {
  try {
    const [
      totalUsers,
      activeUsers,
      suspendedUsers,
      totalPayments,
      paidPayments,
      failedPayments,
      pendingPayments,
      revenue,
      refunds,
      interviewCount,
      resumeCount,
      roadmapCount,
      activeSubscriptions,
      aiRequestCount,
      aiFailedCount,
      aiTokenTotals,
      aiUsageByModule,
      totalCreditsUsed,
      registrationsByDay,
      registrationsByMonth,
      revenueByMonth,
      refundsByMonth,
    ] = await Promise.all([
      User.countDocuments(),
      User.countDocuments({ accountStatus: { $ne: "suspended" } }),
      User.countDocuments({ accountStatus: "suspended" }),
      Payment.countDocuments(),
      Payment.countDocuments({ status: "paid" }),
      Payment.countDocuments({ status: "failed" }),
      Payment.countDocuments({ status: "created" }),
      Payment.aggregate([{ $match: { status: "paid" } }, { $group: { _id: null, total: { $sum: "$amount" } } }]),
      AdminRefund.aggregate([
        { $match: { status: "processed" } },
        { $group: { _id: null, total: { $sum: "$amount" } } },
      ]),
      Interview.countDocuments(),
      Resume.countDocuments(),
      Roadmap.countDocuments(),
      UserSubscription.countDocuments({
        status: "active",
        $or: [{ expiresAt: null }, { expiresAt: { $gt: new Date() } }],
      }),
      AiRequest.countDocuments(),
      AiRequest.countDocuments({ status: "failed" }),
      AiRequest.aggregate([{
        $group: {
          _id: null,
          tokens: { $sum: "$totalTokens" },
          cost: { $sum: "$estimatedCost" },
        },
      }]),
      AiRequest.aggregate([
        { $group: { _id: "$module", requests: { $sum: 1 } } },
        { $sort: { _id: 1 } },
      ]),
      User.aggregate([{ $group: { _id: null, total: { $sum: "$totalCreditsUsed" } } }]),
      User.aggregate(groupByPeriod("%Y-%m-%d", {
        createdAt: { $gte: new Date(Date.now() - 13 * 24 * 60 * 60 * 1000) },
      })),
      User.aggregate(groupByPeriod("%Y-%m", {
        createdAt: { $gte: new Date(new Date().getFullYear(), new Date().getMonth() - 5, 1) },
      })),
      Payment.aggregate([
        { $match: { status: "paid", createdAt: { $gte: new Date(new Date().getFullYear(), new Date().getMonth() - 5, 1) } } },
        { $group: { _id: { $dateToString: { format: "%Y-%m", date: "$createdAt" } }, revenue: { $sum: "$amount" } } },
        { $sort: { _id: 1 } },
      ]),
      AdminRefund.aggregate([
        { $match: { status: "processed", createdAt: { $gte: new Date(new Date().getFullYear(), new Date().getMonth() - 5, 1) } } },
        { $group: { _id: { $dateToString: { format: "%Y-%m", date: "$createdAt" } }, refunded: { $sum: "$amount" } } },
        { $sort: { _id: 1 } },
      ]),
    ]);

    const refundByMonth = new Map(refundsByMonth.map(({ _id, refunded }) => [_id, refunded]));
    return res.json({
      success: true,
      stats: {
        totalUsers,
        activeUsers,
        suspendedUsers,
        paidUsers: activeSubscriptions,
        freeUsers: Math.max(0, totalUsers - activeSubscriptions),
        totalRevenue: Math.max(0, (revenue[0]?.total ?? 0) - (refunds[0]?.total ?? 0)),
        totalRefunds: refunds[0]?.total ?? 0,
        successfulPayments: paidPayments,
        failedPayments,
        pendingPayments,
        totalPayments,
        interviewsGenerated: interviewCount,
        resumesAnalyzed: resumeCount,
        roadmapsGenerated: roadmapCount,
        aiFeatureRecords: interviewCount + resumeCount + roadmapCount,
        totalAIRequests: aiRequestCount,
        failedAIRequests: aiFailedCount,
        totalAITokens: aiTokenTotals[0]?.tokens ?? 0,
        estimatedAICost: aiTokenTotals[0]?.cost ?? 0,
        totalCreditsUsed: totalCreditsUsed[0]?.total ?? 0,
      },
      charts: {
        dailyRegistrations: registrationsByDay.map(({ _id, count }) => ({ date: _id, registrations: count })),
        monthlyGrowth: registrationsByMonth.map(({ _id, count }) => ({ month: _id, users: count })),
        monthlyRevenue: revenueByMonth.map(({ _id, revenue: total }) => ({
          month: _id,
          revenue: Math.max(0, total - (refundByMonth.get(_id) ?? 0)),
        })),
        featureUsage: [
          { feature: "Interviews", count: interviewCount },
          { feature: "Resume analysis", count: resumeCount },
          { feature: "Roadmaps", count: roadmapCount },
        ],
        aiModuleUsage: aiUsageByModule.map(({ _id, requests }) => ({ module: _id, requests })),
        paidVsFree: [
          { plan: "Active subscriptions", users: activeSubscriptions },
          { plan: "No active subscription", users: Math.max(0, totalUsers - activeSubscriptions) },
        ],
      },
    });
  } catch (error) {
    console.error("Admin dashboard query failed:", error);
    return res.status(500).json({ success: false, message: "Unable to load dashboard statistics" });
  }
};

const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

export const listUsers = async (req, res) => {
  try {
    const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1);
    const limit = Math.min(50, Math.max(1, Number.parseInt(req.query.limit, 10) || 20));
    const sortFields = { createdAt: "createdAt", name: "name", email: "email", lastLoginAt: "lastLoginAt", interviewCoin: "interviewCoin" };
    const sortField = sortFields[req.query.sort] || "createdAt";
    const sortDirection = req.query.direction === "asc" ? 1 : -1;
    const filter = {};
    const search = typeof req.query.search === "string" ? req.query.search.trim().slice(0, 100) : "";
    if (search) {
      const match = new RegExp(escapeRegex(search), "i");
      filter.$or = [{ name: match }, { email: match }, { firebaseUid: match }];
    }
    if (req.query.status === "active") filter.accountStatus = { $ne: "suspended" };
    if (req.query.status === "suspended") filter.accountStatus = "suspended";

    if (req.query.plan === "free" || (typeof req.query.plan === "string" && req.query.plan)) {
      const subscribedIds = await UserSubscription.distinct("userId", {
        status: "active",
        $or: [{ expiresAt: null }, { expiresAt: { $gt: new Date() } }],
        ...(req.query.plan === "free" ? {} : { planId: req.query.plan }),
      });
      filter._id = req.query.plan === "free" ? { $nin: subscribedIds } : { $in: subscribedIds };
    }

    const [users, total] = await Promise.all([
      User.find(filter)
        .select("firebaseUid name email interviewCoin totalCreditsUsed accountStatus suspensionReason suspendedAt suspendedBy createdAt updatedAt lastLoginAt")
        .sort({ [sortField]: sortDirection, _id: 1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      User.countDocuments(filter),
    ]);

    const ids = users.map((user) => user._id);
    const subscriptions = await UserSubscription.find({
      userId: { $in: ids },
      status: "active",
      $or: [{ expiresAt: null }, { expiresAt: { $gt: new Date() } }],
    }).select("userId planId planName expiresAt").lean();
    const subscriptionsByUser = new Map(subscriptions.map((item) => [String(item.userId), item]));
    return res.json({
      success: true,
      users: users.map((user) => ({
        ...user,
        subscription: subscriptionsByUser.get(String(user._id))?.planName ?? "Free",
        subscriptionPlanId: subscriptionsByUser.get(String(user._id))?.planId ?? "",
        subscriptionExpiresAt: subscriptionsByUser.get(String(user._id))?.expiresAt ?? null,
      })),
      pagination: { page, limit, total, pages: Math.ceil(total / limit) },
    });
  } catch (error) {
    console.error("Admin user list query failed:", error);
    return res.status(500).json({ success: false, message: "Unable to load users" });
  }
};

export const getUser = async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) {
    return res.status(400).json({ success: false, message: "Invalid user ID" });
  }
  try {
    const user = await User.findById(req.params.id)
      .select("firebaseUid name email interviewCoin totalCreditsUsed accountStatus suspensionReason suspendedAt suspendedBy createdAt updatedAt lastLoginAt")
      .lean();
    if (!user) return res.status(404).json({ success: false, message: "User not found" });

    const [payments, interviews, resumes, roadmaps, transactions] = await Promise.all([
      Payment.countDocuments({ userId: user._id }),
      Interview.countDocuments({ userId: user._id }),
      Resume.countDocuments({ userId: user._id }),
      Roadmap.countDocuments({ userId: user._id }),
      CreditTransaction.countDocuments({ userId: user._id }),
    ]);
    const subscription = await UserSubscription.findOne({ userId: user._id }).lean();
    const hasActiveSubscription = subscription?.status === "active" &&
      (!subscription.expiresAt || subscription.expiresAt > new Date());
    return res.json({
      success: true,
      user: {
        ...user,
        subscription: hasActiveSubscription ? subscription.planName : "Free",
        subscriptionPlanId: hasActiveSubscription ? subscription.planId : "",
        subscriptionStatus: subscription?.status ?? "free",
        subscriptionExpiresAt: hasActiveSubscription ? subscription.expiresAt : null,
        activityCounts: { payments, interviews, resumes, roadmaps, creditTransactions: transactions },
      },
    });
  } catch (error) {
    console.error("Admin user detail query failed:", error);
    return res.status(500).json({ success: false, message: "Unable to load user profile" });
  }
};

export const getUserHistory = async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) {
    return res.status(400).json({ success: false, message: "Invalid user ID" });
  }
  try {
    const userId = new mongoose.Types.ObjectId(req.params.id);
    const user = await User.findById(userId).select("_id").lean();
    if (!user) return res.status(404).json({ success: false, message: "User not found" });

    const [interviews, resumes, roadmaps, payments, credits] = await Promise.all([
      Interview.find({ userId }).select("_id type role useResume currentQuestion questions overallScore strengths weaknesses recommendations summary status createdAt updatedAt").sort({ createdAt: -1 }).limit(30).lean(),
      Resume.find({ userId }).select("_id name email score summary education skills projects experience strengths weaknesses missingSkills suggestedRole recommendations createdAt updatedAt").sort({ createdAt: -1 }).limit(30).lean(),
      Roadmap.find({ userId }).select("_id title targetPackage duration level modules createdAt updatedAt").sort({ createdAt: -1 }).limit(30).lean(),
      Payment.find({ userId }).select("amount interviewCoins planId status razorpayOrderId razorpayPaymentId createdAt updatedAt").sort({ createdAt: -1 }).limit(30).lean(),
      CreditTransaction.find({ userId }).select("-__v").sort({ createdAt: -1 }).limit(50).lean(),
    ]);
    return res.json({ success: true, history: { interviews, resumes, roadmaps, payments, credits } });
  } catch (error) {
    console.error("Admin user history query failed:", error);
    return res.status(500).json({ success: false, message: "Unable to load user history" });
  }
};

const historyModels = { interviews: Interview, resumes: Resume, roadmaps: Roadmap };

export const deleteHistoryRecord = async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.userId) || !mongoose.isValidObjectId(req.params.recordId)) {
    return res.status(400).json({ success: false, message: "Invalid history record ID" });
  }
  const model = historyModels[req.params.type];
  if (!model) return res.status(400).json({ success: false, message: "Unsupported history record type" });
  const reason = typeof req.body?.reason === "string" ? req.body.reason.trim().slice(0, 500) : "";
  if (reason.length < 3) return res.status(400).json({ success: false, message: "A reason is required" });

  try {
    const userId = new mongoose.Types.ObjectId(req.params.userId);
    const record = await model.findOne({ _id: req.params.recordId, userId }).select("_id").lean();
    if (!record) return res.status(404).json({ success: false, message: "History record not found" });
    await audit(req.admin, "history.deleted", { _id: userId }, reason, {
      recordType: req.params.type,
      recordId: String(record._id),
    });
    await model.deleteOne({ _id: record._id, userId });
    return res.json({ success: true });
  } catch (error) {
    console.error("Admin history deletion failed:", error);
    return res.status(500).json({ success: false, message: "Unable to delete history record" });
  }
};

export const adjustCredits = async (req, res) => {
  const { operation, amount, reason } = req.body ?? {};
  const adjustment = Number(amount);
  const idempotencyKey = req.get("Idempotency-Key");
  const validOperation = ["increase", "bonus", "decrease", "set"].includes(operation);
  const validAmount = Number.isSafeInteger(adjustment) &&
    adjustment >= (operation === "set" ? 0 : 1);
  const note = typeof reason === "string" ? reason.trim().slice(0, 500) : "";
  if (!validOperation || !validAmount || note.length < 3) {
    return res.status(400).json({ success: false, message: "Choose an operation, enter a valid whole-number balance, and provide a reason" });
  }
  if (typeof idempotencyKey !== "string" || !/^[a-zA-Z0-9._:-]{8,128}$/.test(idempotencyKey)) {
    return res.status(400).json({ success: false, message: "A valid Idempotency-Key header is required" });
  }
  if (!mongoose.isValidObjectId(req.params.id)) {
    return res.status(400).json({ success: false, message: "Invalid user ID" });
  }

  let ledger;
  try {
    const userId = new mongoose.Types.ObjectId(req.params.id);
    const user = await User.findById(userId).select("interviewCoin").lean();
    if (!user) return res.status(404).json({ success: false, message: "User not found" });
    const oldBalance = user.interviewCoin ?? 0;
    ledger = await CreditTransaction.create({
      userId,
      type: "admin_adjustment",
      operation,
      amount: adjustment,
      delta: ["increase", "bonus"].includes(operation) ? adjustment : operation === "decrease" ? -adjustment : adjustment - oldBalance,
      balanceAfter: oldBalance,
      reason: note,
      adminUid: req.admin.firebaseUid,
      idempotencyKey,
      status: "pending",
    });

    const update = operation === "set"
      ? [{ $set: { interviewCoin: adjustment } }]
      : { $inc: { interviewCoin: ["increase", "bonus"].includes(operation) ? adjustment : -adjustment } };
    const criteria = operation === "decrease"
      ? { _id: userId, interviewCoin: { $gte: adjustment } }
      : { _id: userId };
    const updated = await User.findOneAndUpdate(
      criteria,
      update,
      { returnDocument: operation === "set" ? "before" : "after" }
    )
      .select("interviewCoin").lean();
    if (!updated) {
      await CreditTransaction.updateOne({ _id: ledger._id }, { $set: { status: "failed" } });
      const exists = await User.exists({ _id: userId });
      return res.status(exists ? 409 : 404).json({
        success: false,
        message: exists ? "The user does not have enough credits" : "User not found",
      });
    }

    const balanceAfter = operation === "set" ? adjustment : updated.interviewCoin;
    const delta = ["increase", "bonus"].includes(operation)
      ? adjustment
      : operation === "decrease"
        ? -adjustment
        : adjustment - (updated.interviewCoin ?? 0);
    await redis.set(`user-credits:${userId}`, String(balanceAfter));
    await CreditTransaction.updateOne(
      { _id: ledger._id },
      { $set: { status: "completed", balanceAfter, delta } }
    );
    const target = { _id: userId };
    await audit(req.admin, "credits.adjusted", target, note, {
      operation,
      amount: adjustment,
      delta,
      balanceAfter,
      transactionId: String(ledger._id),
    });
    return res.json({ success: true, balance: balanceAfter, delta });
  } catch (error) {
    if (error?.code === 11000) {
      return res.status(409).json({ success: false, message: "This credit adjustment was already submitted" });
    }
    if (ledger?._id) {
      await CreditTransaction.updateOne({ _id: ledger._id }, { $set: { status: "failed" } });
    }
    console.error("Admin credit adjustment failed:", error);
    return res.status(500).json({ success: false, message: "Unable to apply credit adjustment" });
  }
};

export const creditTransactions = async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) {
    return res.status(400).json({ success: false, message: "Invalid user ID" });
  }
  try {
    const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1);
    const limit = Math.min(50, Math.max(1, Number.parseInt(req.query.limit, 10) || 20));
    const userId = new mongoose.Types.ObjectId(req.params.id);
    const [transactions, total] = await Promise.all([
      CreditTransaction.find({ userId, status: { $ne: "pending" } })
        .sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit).lean(),
      CreditTransaction.countDocuments({ userId, status: { $ne: "pending" } }),
    ]);
    return res.json({ success: true, transactions, pagination: { page, limit, total } });
  } catch (error) {
    console.error("Admin credit history query failed:", error);
    return res.status(500).json({ success: false, message: "Unable to load credit history" });
  }
};

export const setUserStatus = async (req, res) => {
  const { status, reason } = req.body ?? {};
  const note = typeof reason === "string" ? reason.trim().slice(0, 500) : "";
  if (!["active", "suspended"].includes(status) || (status === "suspended" && note.length < 3)) {
    return res.status(400).json({ success: false, message: "A valid status and suspension reason are required" });
  }
  if (!mongoose.isValidObjectId(req.params.id)) {
    return res.status(400).json({ success: false, message: "Invalid user ID" });
  }
  try {
    const user = await User.findById(req.params.id);
    if (!user) return res.status(404).json({ success: false, message: "User not found" });
    if (status === "suspended" && user.firebaseUid === req.admin.firebaseUid) {
      return res.status(400).json({ success: false, message: "You cannot suspend your own account" });
    }
    if (user.accountStatus === status) {
      return res.status(409).json({ success: false, message: `User is already ${status}` });
    }

    if (status === "suspended") {
      const targetAdmin = await Admin.findOne({ firebaseUid: user.firebaseUid, active: true, role: "super_admin" }).lean();
      if (targetAdmin) {
        const activeSuperAdmins = await Admin.countDocuments({ active: true, role: "super_admin" });
        if (activeSuperAdmins <= 1) {
          return res.status(409).json({ success: false, message: "The last active Super Admin cannot be suspended" });
        }
      }
    }

    await getAuth(app).updateUser(user.firebaseUid, { disabled: status === "suspended" });
    user.accountStatus = status;
    user.suspensionReason = status === "suspended" ? note : "";
    user.suspendedAt = status === "suspended" ? new Date() : null;
    user.suspendedBy = status === "suspended" ? req.admin.firebaseUid : "";
    await user.save();

    if (status === "suspended") {
      await redis.set(`account-status:${user.firebaseUid}`, "suspended");
      await redis.set(`account-status:user:${user._id}`, "suspended");
    } else {
      await redis.del(`account-status:${user.firebaseUid}`);
      await redis.del(`account-status:user:${user._id}`);
    }
    await audit(req.admin, status === "suspended" ? "user.suspended" : "user.activated", user, note);
    return res.json({ success: true, user: { id: user._id, accountStatus: user.accountStatus } });
  } catch (error) {
    console.error("Admin account status update failed:", error);
    return res.status(500).json({ success: false, message: "Unable to update the Firebase and MongoDB account status" });
  }
};

export const listPayments = async (req, res) => {
  try {
    const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1);
    const limit = Math.min(50, Math.max(1, Number.parseInt(req.query.limit, 10) || 20));
    const query = {};
    if (["paid", "failed", "created"].includes(req.query.status)) query.status = req.query.status;
    const search = typeof req.query.search === "string" ? req.query.search.trim().slice(0, 100) : "";
    if (search) {
      const match = new RegExp(escapeRegex(search), "i");
      const matchingUsers = await User.find({
        $or: [{ email: match }, { name: match }, { firebaseUid: match }],
      }).distinct("_id");
      query.$or = [
        { razorpayPaymentId: match },
        { razorpayOrderId: match },
        { userId: { $in: matchingUsers } },
      ];
    }
    const [records, total] = await Promise.all([
      Payment.find(query)
        .select("userId amount interviewCoins planId status razorpayOrderId razorpayPaymentId createdAt updatedAt")
        .sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit).lean(),
      Payment.countDocuments(query),
    ]);
    const userIds = [...new Set(records.map((payment) => String(payment.userId)))];
    const users = await User.find({ _id: { $in: userIds } }).select("name email").lean();
    const usersById = new Map(users.map((user) => [String(user._id), user]));
    const refunds = await AdminRefund.find({ paymentRecordId: { $in: records.map((payment) => payment._id) } })
      .select("paymentRecordId refundId amount status creditsAmount creditsDebited creditsRestored createdAt")
      .lean();
    const refundsByPaymentId = new Map(refunds.map((refund) => [String(refund.paymentRecordId), refund]));
    const payments = records.map((payment) => ({
      ...payment,
      user: usersById.get(String(payment.userId)) ?? null,
      refund: refundsByPaymentId.get(String(payment._id)) ?? null,
    }));
    return res.json({ success: true, payments, pagination: { page, limit, total, pages: Math.ceil(total / limit) } });
  } catch (error) {
    console.error("Admin payment list query failed:", error);
    return res.status(500).json({ success: false, message: "Unable to load payments" });
  }
};

const restoreRefundCredits = async (refund, adminUid) => {
  if (!refund.creditsDebited || refund.creditsRestored || refund.creditsAmount <= 0) return;
  const reversalKey = `refund-reversal:${refund._id}`;
  const existing = await CreditTransaction.findOne({ idempotencyKey: reversalKey }).lean();
  if (existing) {
    if (existing.status !== "completed") throw new Error("A credit reversal is already pending reconciliation");
    await AdminRefund.updateOne({ _id: refund._id }, { $set: { creditsRestored: true } });
    return;
  }

  const user = await User.findById(refund.userId).select("interviewCoin").lean();
  if (!user) throw new Error("Refund target user no longer exists");
  const transaction = await CreditTransaction.create({
    userId: refund.userId,
    type: "admin_adjustment",
    operation: "refund_reversal",
    amount: refund.creditsAmount,
    delta: refund.creditsAmount,
    balanceAfter: (user.interviewCoin ?? 0) + refund.creditsAmount,
    reason: `Restore credits after failed refund ${refund.refundId || refund._id}`,
    adminUid,
    idempotencyKey: reversalKey,
    referenceId: String(refund._id),
    status: "pending",
  });
  const updatedUser = await User.findByIdAndUpdate(
    refund.userId,
    { $inc: { interviewCoin: refund.creditsAmount } },
    { returnDocument: "after" }
  ).select("interviewCoin").lean();
  if (!updatedUser) {
    await CreditTransaction.updateOne({ _id: transaction._id }, { $set: { status: "failed" } });
    throw new Error("Refund credits could not be restored to the user");
  }
  await CreditTransaction.updateOne(
    { _id: transaction._id },
    { $set: { status: "completed", balanceAfter: updatedUser.interviewCoin } }
  );
  await redis.set(`user-credits:${refund.userId}`, String(updatedUser.interviewCoin));
  await AdminRefund.updateOne({ _id: refund._id }, { $set: { creditsRestored: true } });
};

export const initiatePaymentRefund = async (req, res) => {
  if (req.admin.role !== "super_admin") {
    return res.status(403).json({ success: false, message: "Only a Super Admin can initiate refunds" });
  }
  if (!mongoose.isValidObjectId(req.params.id)) {
    return res.status(400).json({ success: false, message: "Invalid payment record ID" });
  }
  const reason = typeof req.body?.reason === "string" ? req.body.reason.trim().slice(0, 500) : "";
  if (reason.length < 3) {
    return res.status(400).json({ success: false, message: "A refund reason of at least 3 characters is required" });
  }
  const keyId = process.env.RAZORPAY_KEY_ID;
  const keySecret = process.env.RAZORPAY_KEY_SECRET;
  if (!keyId || !keySecret) {
    return res.status(503).json({ success: false, message: "Razorpay refund credentials are not configured for the auth service" });
  }

  let refund;
  let targetUser;
  try {
    const prepared = await withPaymentOperationLock(redis, req.params.id, async () => {
      const payment = await Payment.findById(req.params.id)
        .select("userId amount interviewCoins razorpayOrderId razorpayPaymentId status creditsAppliedAt")
        .lean();
      if (!payment) return { status: 404, message: "Payment record not found" };
      if (payment.status !== "paid" || !payment.razorpayPaymentId) {
        return { status: 409, message: "Only successfully verified payments can be refunded" };
      }
      if (await AdminRefund.exists({ paymentRecordId: payment._id })) {
        return { status: 409, message: "A refund has already been requested for this payment" };
      }
      const user = await User.findById(payment.userId).select("firebaseUid email interviewCoin").lean();
      if (!user) return { status: 404, message: "Payment owner no longer exists" };

      let creditsAmount = 0;
      if (payment.creditsAppliedAt) {
        const grant = await CreditTransaction.findOne({
          idempotencyKey: `payment:${payment._id}`,
          type: "payment",
          operation: "purchase",
          status: "completed",
        }).lean();
        if (!grant) return { status: 409, message: "The payment credit grant is still being processed; retry after it completes" };
        creditsAmount = grant.amount;
        if (!Number.isSafeInteger(creditsAmount) || creditsAmount < 0) {
          return { status: 409, message: "The payment has an invalid credit grant and cannot be refunded automatically" };
        }
        if ((user.interviewCoin ?? 0) < creditsAmount) {
          await audit(req.admin, "payment.refund.rejected", user, reason, {
            paymentRecordId: String(payment._id),
            creditsRequired: creditsAmount,
            creditsAvailable: user.interviewCoin ?? 0,
          });
          return {
            status: 409,
            message: `Refund blocked: the user needs at least ${creditsAmount} available credits to reverse this purchase`,
          };
        }
      }

      const refundRecord = await AdminRefund.create({
        paymentRecordId: payment._id,
        userId: payment.userId,
        razorpayPaymentId: payment.razorpayPaymentId,
        amount: payment.amount,
        creditsAmount,
        reason,
        adminUid: req.admin.firebaseUid,
        status: "initiating",
      });
      try {
        await audit(req.admin, "payment.refund.requested", user, reason, {
          refundRecordId: String(refundRecord._id),
          paymentRecordId: String(payment._id),
          amount: payment.amount,
          creditsToReverse: creditsAmount,
        });
      } catch (error) {
        await AdminRefund.deleteOne({ _id: refundRecord._id, status: "initiating" });
        throw error;
      }

      if (creditsAmount > 0) {
        const balanceAfter = (user.interviewCoin ?? 0) - creditsAmount;
        const creditLedger = await CreditTransaction.create({
          userId: user._id,
          type: "admin_adjustment",
          operation: "refund",
          amount: creditsAmount,
          delta: -creditsAmount,
          balanceAfter,
          reason: `Reserve credits for Razorpay refund: ${reason}`,
          adminUid: req.admin.firebaseUid,
          idempotencyKey: `refund:${refundRecord._id}`,
          referenceId: String(refundRecord._id),
          status: "pending",
        });
        const debitedUser = await User.findOneAndUpdate(
          { _id: user._id, interviewCoin: { $gte: creditsAmount } },
          { $inc: { interviewCoin: -creditsAmount } },
          { returnDocument: "after" }
        ).select("interviewCoin").lean();
        if (!debitedUser) {
          await CreditTransaction.updateOne({ _id: creditLedger._id }, { $set: { status: "failed" } });
          await AdminRefund.deleteOne({ _id: refundRecord._id, status: "initiating" });
          await audit(req.admin, "payment.refund.rejected", user, reason, {
            paymentRecordId: String(payment._id),
            creditsRequired: creditsAmount,
            message: "Balance changed before the refund could reserve credits",
          });
          return { status: 409, message: "User credits changed before the refund could be reserved; review the current balance and try again" };
        }
        await CreditTransaction.updateOne(
          { _id: creditLedger._id },
          { $set: { status: "completed", balanceAfter: debitedUser.interviewCoin } }
        );
        await AdminRefund.updateOne({ _id: refundRecord._id }, { $set: { creditsDebited: true } });
        refundRecord.creditsDebited = true;
        await redis.set(`user-credits:${user._id}`, String(debitedUser.interviewCoin));
      }
      return { status: 200, refund: refundRecord, user };
    });
    if (prepared.status !== 200) return res.status(prepared.status).json({ success: false, message: prepared.message });
    refund = prepared.refund;
    targetUser = prepared.user;
  } catch (error) {
    if (error?.code === 11000) {
      return res.status(409).json({ success: false, message: "A refund has already been requested for this payment" });
    }
    console.error("Refund preparation failed:", error);
    return res.status(error.statusCode || 500).json({ success: false, message: error.statusCode ? error.message : "Unable to prepare the refund request" });
  }

  let result;
  try {
    const razorpay = new Razorpay({ key_id: keyId, key_secret: keySecret });
    result = await razorpay.payments.refund(refund.razorpayPaymentId, {
      amount: Math.round(refund.amount * 100),
      notes: { reason: refund.reason, adminUid: req.admin.firebaseUid },
    });
  } catch (error) {
    const errorCode = String(error?.code ?? error?.name ?? "RAZORPAY_ERROR")
      .replace(/[^a-zA-Z0-9_.-]/g, "").slice(0, 80);
    await AdminRefund.updateOne(
      { _id: refund._id, status: "initiating" },
      { $set: { status: "unknown", providerErrorCode: errorCode || "RAZORPAY_ERROR" } }
    );
    targetUser = await User.findById(refund.userId).select("firebaseUid email").lean();
    await audit(req.admin, "payment.refund.needs_reconciliation", targetUser, reason, {
      refundRecordId: String(refund._id),
      providerErrorCode: errorCode || "RAZORPAY_ERROR",
    });
    console.error("Razorpay refund request failed; the result requires reconciliation:", error);
    return res.status(502).json({
      success: false,
      message: "Razorpay did not confirm the refund result. The request is locked to prevent a duplicate; reconcile it in Razorpay.",
      refundStatus: "unknown",
    });
  }

  try {
    const providerStatus = ["pending", "processed", "failed"].includes(result.status) ? result.status : "unknown";
    if (providerStatus === "failed") {
      await withPaymentOperationLock(redis, refund.paymentRecordId, async () => {
        await restoreRefundCredits(refund, req.admin.firebaseUid);
        await AdminRefund.updateOne(
          { _id: refund._id, status: "initiating" },
          {
            $set: {
              refundId: typeof result.id === "string" ? result.id : "",
              status: "failed",
              creditsRestored: refund.creditsAmount > 0,
            },
          }
        );
      });
    } else {
      await AdminRefund.updateOne(
        { _id: refund._id, status: "initiating" },
        {
          $set: {
            refundId: typeof result.id === "string" ? result.id : "",
            status: providerStatus,
          },
        }
      );
    }
    const updated = await AdminRefund.findById(refund._id)
      .select("refundId amount status creditsAmount creditsDebited creditsRestored createdAt")
      .lean();
    targetUser = await User.findById(refund.userId).select("firebaseUid email").lean();
    await audit(req.admin, "payment.refund.updated", targetUser, reason, {
      refundRecordId: String(refund._id),
      refundId: updated?.refundId ?? "",
      status: updated?.status ?? "unknown",
      creditsReversed: updated?.creditsRestored ? updated.creditsAmount : 0,
    });
    return res.status(202).json({ success: true, refund: updated });
  } catch (error) {
    console.error("Razorpay refund response could not be fully recorded:", error);
    return res.status(500).json({
      success: false,
      message: "The refund response or credit reconciliation could not be fully recorded. Review the refund and credit ledgers before taking further action.",
    });
  }
};

export const listAuditLogs = async (req, res) => {
  try {
    const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1);
    const limit = Math.min(100, Math.max(1, Number.parseInt(req.query.limit, 10) || 30));
    const [logs, total] = await Promise.all([
      AdminAudit.find().sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit).lean(),
      AdminAudit.countDocuments(),
    ]);
    return res.json({ success: true, logs, pagination: { page, limit, total, pages: Math.ceil(total / limit) } });
  } catch (error) {
    console.error("Admin audit log query failed:", error);
    return res.status(500).json({ success: false, message: "Unable to load admin activity logs" });
  }
};

const MODULE_KEYS = ["interview", "feedback", "resume", "roadmap"];
const DEFAULT_MODULE_SETTINGS = MODULE_KEYS.map((key) => ({
  key,
  enabled: true,
  dailyRequestLimit: 0,
  inputCostPerMillion: 0,
  outputCostPerMillion: 0,
}));

const readPlatformSettings = async () => {
  const settings = await PlatformSettings.findById("platform").lean();
  const configured = new Map((settings?.modules ?? []).map((module) => [module.key, module]));
  return {
    maintenance: settings?.maintenance ?? {
      enabled: false,
      message: "The platform is temporarily under maintenance.",
    },
    modules: DEFAULT_MODULE_SETTINGS.map((defaults) => ({
      ...defaults,
      ...(configured.get(defaults.key) ?? {}),
    })),
  };
};

export const getAdminSettings = async (_req, res) => {
  try {
    const settings = await readPlatformSettings();
    return res.json({ success: true, settings });
  } catch (error) {
    console.error("Admin platform settings query failed:", error);
    return res.status(500).json({ success: false, message: "Unable to load platform settings" });
  }
};

export const updateAdminSettings = async (req, res) => {
  const body = req.body ?? {};
  const update = {};

  if (body.maintenance !== undefined) {
    if (
      typeof body.maintenance?.enabled !== "boolean" ||
      typeof body.maintenance?.message !== "string" ||
      body.maintenance.message.trim().length < 3 ||
      body.maintenance.message.length > 500
    ) {
      return res.status(400).json({ success: false, message: "Provide a maintenance flag and a 3–500 character message" });
    }
    update.maintenance = {
      enabled: body.maintenance.enabled,
      message: body.maintenance.message.trim(),
    };
  }

  if (body.modules !== undefined) {
    if (!Array.isArray(body.modules) || body.modules.length !== MODULE_KEYS.length) {
      return res.status(400).json({ success: false, message: "All four AI module settings are required" });
    }
    const seen = new Set();
    const modules = [];
    for (const item of body.modules) {
      if (!MODULE_KEYS.includes(item?.key) || seen.has(item.key) || typeof item.enabled !== "boolean") {
        return res.status(400).json({ success: false, message: "Invalid or duplicate AI module setting" });
      }
      const dailyRequestLimit = Number(item.dailyRequestLimit);
      const inputCostPerMillion = Number(item.inputCostPerMillion);
      const outputCostPerMillion = Number(item.outputCostPerMillion);
      if (
        !Number.isSafeInteger(dailyRequestLimit) || dailyRequestLimit < 0 ||
        !Number.isFinite(inputCostPerMillion) || inputCostPerMillion < 0 ||
        !Number.isFinite(outputCostPerMillion) || outputCostPerMillion < 0
      ) {
        return res.status(400).json({ success: false, message: "AI limits and cost rates must be non-negative numbers" });
      }
      seen.add(item.key);
      modules.push({ key: item.key, enabled: item.enabled, dailyRequestLimit, inputCostPerMillion, outputCostPerMillion });
    }
    update.modules = modules;
  }

  if (!Object.keys(update).length) {
    return res.status(400).json({ success: false, message: "No platform settings were provided" });
  }

  try {
    const current = await readPlatformSettings();
    const nextMaintenance = update.maintenance ?? current.maintenance;
    await PlatformSettings.findByIdAndUpdate(
      "platform",
      { $set: update, $setOnInsert: { _id: "platform" } },
      { upsert: true, returnDocument: "after", runValidators: true }
    );
    if (update.maintenance) {
      if (nextMaintenance.enabled) {
        await redis.set("platform:maintenance", JSON.stringify(nextMaintenance));
      } else {
        await redis.del("platform:maintenance");
      }
    }
    if (update.modules) {
      const previousModules = new Map(current.modules.map((module) => [module.key, module]));
      for (const module of update.modules) {
        if (previousModules.get(module.key)?.enabled !== module.enabled) {
          await audit(
            req.admin,
            module.enabled ? "ai.module.enabled" : "ai.module.disabled",
            null,
            `AI module ${module.key} ${module.enabled ? "enabled" : "disabled"}`,
            { module: module.key }
          );
        }
      }
    }
    await audit(req.admin, "platform.settings.updated", null, "Platform settings updated", {
      maintenance: update.maintenance,
      modules: update.modules,
    });
    return res.json({ success: true, settings: await readPlatformSettings() });
  } catch (error) {
    console.error("Admin platform settings update failed:", error);
    return res.status(500).json({ success: false, message: "Unable to save platform settings" });
  }
};

export const getAiAnalytics = async (req, res) => {
  try {
    const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1);
    const limit = Math.min(100, Math.max(1, Number.parseInt(req.query.limit, 10) || 30));
    const query = {};
    if (MODULE_KEYS.includes(req.query.module)) query.module = req.query.module;
    if (["succeeded", "failed", "blocked"].includes(req.query.status)) query.status = req.query.status;
    const since = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
    const [logs, total, summary, failures] = await Promise.all([
      AiRequest.find(query)
        .select("module userId provider model status inputTokens outputTokens totalTokens estimatedCost latencyMs errorCode createdAt")
        .sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit).lean(),
      AiRequest.countDocuments(query),
      AiRequest.aggregate([
        { $match: { createdAt: { $gte: since } } },
        { $group: {
          _id: "$module",
          requests: { $sum: 1 },
          failed: { $sum: { $cond: [{ $in: ["$status", ["failed", "blocked"]] }, 1, 0] } },
          inputTokens: { $sum: "$inputTokens" },
          outputTokens: { $sum: "$outputTokens" },
          totalTokens: { $sum: "$totalTokens" },
          estimatedCost: { $sum: "$estimatedCost" },
        } },
        { $sort: { _id: 1 } },
      ]),
      AiRequest.countDocuments({ status: "failed", createdAt: { $gte: since } }),
    ]);
    return res.json({ success: true, logs, summary, failedLast30Days: failures, pagination: { page, limit, total, pages: Math.ceil(total / limit) } });
  } catch (error) {
    console.error("Admin AI analytics query failed:", error);
    return res.status(500).json({ success: false, message: "Unable to load AI request analytics" });
  }
};

const slugify = (value) => value.toLowerCase().trim()
  .replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60);

const parsePlanInput = (body, partial = false) => {
  const result = {};
  if (!partial || body.name !== undefined) {
    if (typeof body.name !== "string" || body.name.trim().length < 2 || body.name.trim().length > 80) return null;
    result.name = body.name.trim();
  }
  if (!partial || body.price !== undefined) {
    const price = Number(body.price);
    if (!Number.isFinite(price) || price < 0 || price > 1_000_000 || Math.round(price * 100) !== price * 100) return null;
    result.price = price;
  }
  if (!partial || body.credits !== undefined) {
    const credits = Number(body.credits);
    if (!Number.isSafeInteger(credits) || credits < 0) return null;
    result.credits = credits;
  }
  if (!partial || body.durationDays !== undefined) {
    const durationDays = Number(body.durationDays);
    if (!Number.isSafeInteger(durationDays) || durationDays < 0 || durationDays > 3650) return null;
    result.durationDays = durationDays;
  }
  if (!partial || body.description !== undefined) {
    if (typeof body.description !== "string" || body.description.length > 500) return null;
    result.description = body.description.trim();
  }
  if (!partial || body.active !== undefined) {
    if (typeof body.active !== "boolean") return null;
    result.active = body.active;
  }
  return result;
};

export const listPlans = async (_req, res) => {
  try {
    const plans = await SubscriptionPlan.find().sort({ createdAt: 1 }).lean();
    const subscriptions = await UserSubscription.aggregate([
      {
        $match: {
          status: "active",
          $or: [{ expiresAt: null }, { expiresAt: { $gt: new Date() } }],
        },
      },
      { $group: { _id: "$planId", users: { $sum: 1 } } },
    ]);
    const subscriberCounts = new Map(subscriptions.map((entry) => [entry._id, entry.users]));
    return res.json({
      success: true,
      plans: plans.map((plan) => ({ ...plan, subscribedUsers: subscriberCounts.get(plan.planId) ?? 0 })),
    });
  } catch (error) {
    console.error("Admin subscription plan query failed:", error);
    return res.status(500).json({ success: false, message: "Unable to load subscription plans" });
  }
};

export const createPlan = async (req, res) => {
  const fields = parsePlanInput(req.body ?? {});
  if (!fields) return res.status(400).json({ success: false, message: "Provide a valid name, price, credit amount, duration, description, and active state" });
  const planId = slugify(fields.name);
  if (!planId) return res.status(400).json({ success: false, message: "Plan name must include letters or numbers" });
  try {
    const plan = await SubscriptionPlan.create({ ...fields, planId });
    await audit(req.admin, "subscription.plan.created", null, fields.description || fields.name, { planId, price: fields.price, credits: fields.credits });
    return res.status(201).json({ success: true, plan });
  } catch (error) {
    if (error?.code === 11000) return res.status(409).json({ success: false, message: "A plan with this name already exists" });
    console.error("Admin subscription plan creation failed:", error);
    return res.status(500).json({ success: false, message: "Unable to create subscription plan" });
  }
};

export const updatePlan = async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ success: false, message: "Invalid plan ID" });
  const fields = parsePlanInput(req.body ?? {}, true);
  if (!fields || !Object.keys(fields).length) return res.status(400).json({ success: false, message: "Provide valid plan fields to update" });
  try {
    const plan = await SubscriptionPlan.findByIdAndUpdate(req.params.id, { $set: fields }, { returnDocument: "after", runValidators: true }).lean();
    if (!plan) return res.status(404).json({ success: false, message: "Plan not found" });
    await audit(req.admin, "subscription.plan.updated", null, fields.description || "Plan configuration updated", {
      planId: plan.planId,
      changedFields: Object.keys(fields),
    });
    return res.json({ success: true, plan });
  } catch (error) {
    console.error("Admin subscription plan update failed:", error);
    return res.status(500).json({ success: false, message: "Unable to update subscription plan" });
  }
};

export const listSubscriptions = async (req, res) => {
  try {
    await UserSubscription.updateMany(
      { status: "active", expiresAt: { $ne: null, $lte: new Date() } },
      { $set: { status: "expired" } }
    );
    const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1);
    const limit = Math.min(50, Math.max(1, Number.parseInt(req.query.limit, 10) || 20));
    const filter = {};
    if (["active", "cancelled", "expired"].includes(req.query.status)) filter.status = req.query.status;
    const search = typeof req.query.search === "string" ? req.query.search.trim().slice(0, 100) : "";
    if (search) {
      const match = new RegExp(escapeRegex(search), "i");
      const userIds = await User.find({ $or: [{ name: match }, { email: match }, { firebaseUid: match }] }).distinct("_id");
      filter.userId = { $in: userIds };
    }
    const [items, total] = await Promise.all([
      UserSubscription.find(filter).sort({ updatedAt: -1 }).skip((page - 1) * limit).limit(limit).lean(),
      UserSubscription.countDocuments(filter),
    ]);
    const users = await User.find({ _id: { $in: items.map((item) => item.userId) } }).select("name email firebaseUid").lean();
    const usersById = new Map(users.map((user) => [String(user._id), user]));
    return res.json({
      success: true,
      subscriptions: items.map((item) => ({ ...item, user: usersById.get(String(item.userId)) ?? null })),
      pagination: { page, limit, total, pages: Math.ceil(total / limit) },
    });
  } catch (error) {
    console.error("Admin user subscription query failed:", error);
    return res.status(500).json({ success: false, message: "Unable to load user subscriptions" });
  }
};

export const updateSubscription = async (req, res) => {
  const { planId, status = "active", reason, expiresAt } = req.body ?? {};
  const note = typeof reason === "string" ? reason.trim().slice(0, 500) : "";
  if (!mongoose.isValidObjectId(req.params.userId)) return res.status(400).json({ success: false, message: "Invalid user ID" });
  if (!["active", "cancelled"].includes(status) || note.length < 3 || (status === "active" && typeof planId !== "string")) {
    return res.status(400).json({ success: false, message: "Provide a plan, valid subscription status, and adjustment reason" });
  }
  try {
    const user = await User.findById(req.params.userId).select("_id").lean();
    if (!user) return res.status(404).json({ success: false, message: "User not found" });
    const current = await UserSubscription.findOne({ userId: user._id }).lean();
    let plan = null;
    if (status === "active") {
      plan = await SubscriptionPlan.findOne({ planId, active: true }).lean();
      if (!plan) return res.status(404).json({ success: false, message: "Active subscription plan not found" });
    }
    let resolvedExpiry = null;
    if (status === "active") {
      if (expiresAt !== undefined && expiresAt !== null && expiresAt !== "") {
        resolvedExpiry = new Date(expiresAt);
        if (Number.isNaN(resolvedExpiry.getTime()) || resolvedExpiry <= new Date()) {
          return res.status(400).json({ success: false, message: "Expiry date must be a valid future date" });
        }
      } else if (plan.durationDays > 0) {
        resolvedExpiry = new Date(Date.now() + plan.durationDays * 24 * 60 * 60 * 1000);
      }
    }
    const next = await UserSubscription.findOneAndUpdate(
      { userId: user._id },
      {
        $set: {
          planId: plan?.planId ?? current?.planId ?? "free",
          planName: plan?.name ?? current?.planName ?? "Free",
          status,
          source: "admin",
          startsAt: new Date(),
          expiresAt: resolvedExpiry,
          changedBy: req.admin.firebaseUid,
        },
      },
      { upsert: true, returnDocument: "after", runValidators: true }
    ).lean();
    await SubscriptionAdjustment.create({
      userId: user._id,
      adminUid: req.admin.firebaseUid,
      reason: note,
      previousPlanId: current?.planId ?? "",
      previousStatus: current?.status ?? "",
      newPlanId: next.planId,
      newStatus: next.status,
      expiresAt: next.expiresAt,
    });
    await audit(req.admin, "subscription.user.changed", user, note, {
      previousPlanId: current?.planId ?? "",
      newPlanId: next.planId,
      status: next.status,
      expiresAt: next.expiresAt,
    });
    return res.json({ success: true, subscription: next });
  } catch (error) {
    console.error("Admin user subscription update failed:", error);
    return res.status(500).json({ success: false, message: "Unable to update user subscription" });
  }
};

export const listSupportTickets = async (req, res) => {
  try {
    const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1);
    const limit = Math.min(50, Math.max(1, Number.parseInt(req.query.limit, 10) || 20));
    const filter = {};
    if (["open", "in_progress", "resolved"].includes(req.query.status)) filter.status = req.query.status;
    if (["support", "feedback", "complaint"].includes(req.query.category)) filter.category = req.query.category;
    const [tickets, total] = await Promise.all([
      SupportTicket.find(filter).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit).lean(),
      SupportTicket.countDocuments(filter),
    ]);
    const users = await User.find({ _id: { $in: tickets.map((ticket) => ticket.userId) } }).select("name email").lean();
    const byId = new Map(users.map((user) => [String(user._id), user]));
    return res.json({
      success: true,
      tickets: tickets.map((ticket) => ({ ...ticket, user: byId.get(String(ticket.userId)) ?? null })),
      pagination: { page, limit, total, pages: Math.ceil(total / limit) },
    });
  } catch (error) {
    console.error("Admin support inbox query failed:", error);
    return res.status(500).json({ success: false, message: "Unable to load support inbox" });
  }
};

export const updateSupportTicket = async (req, res) => {
  const { status, adminReply } = req.body ?? {};
  if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ success: false, message: "Invalid support request ID" });
  if (!["open", "in_progress", "resolved"].includes(status) || typeof adminReply !== "string" || adminReply.length > 5000) {
    return res.status(400).json({ success: false, message: "Provide a valid status and reply" });
  }
  try {
    const ticket = await SupportTicket.findByIdAndUpdate(
      req.params.id,
      {
        $set: {
          status,
          adminReply: adminReply.trim(),
          repliedBy: req.admin.firebaseUid,
          resolvedAt: status === "resolved" ? new Date() : null,
        },
      },
      { returnDocument: "after", runValidators: true }
    ).lean();
    if (!ticket) return res.status(404).json({ success: false, message: "Support request not found" });
    const user = { _id: ticket.userId };
    await audit(req.admin, "support.ticket.updated", user, `Ticket status: ${status}`, { ticketId: String(ticket._id), status });
    return res.json({ success: true, ticket });
  } catch (error) {
    console.error("Admin support request update failed:", error);
    return res.status(500).json({ success: false, message: "Unable to update support request" });
  }
};

export const listAnnouncements = async (_req, res) => {
  try {
    const announcements = await Announcement.find().sort({ createdAt: -1 }).limit(100).lean();
    return res.json({ success: true, announcements });
  } catch (error) {
    console.error("Admin announcements query failed:", error);
    return res.status(500).json({ success: false, message: "Unable to load announcements" });
  }
};

export const createAnnouncement = async (req, res) => {
  const { title, message, type = "announcement", published = false, startsAt, endsAt } = req.body ?? {};
  if (
    typeof title !== "string" || title.trim().length < 3 || title.length > 120 ||
    typeof message !== "string" || message.trim().length < 3 || message.length > 5000 ||
    !["announcement", "maintenance", "update"].includes(type) || typeof published !== "boolean"
  ) {
    return res.status(400).json({ success: false, message: "Provide a title, message, valid type, and publish state" });
  }
  const start = startsAt ? new Date(startsAt) : new Date();
  const end = endsAt ? new Date(endsAt) : null;
  if (Number.isNaN(start.getTime()) || (end && (Number.isNaN(end.getTime()) || end <= start))) {
    return res.status(400).json({ success: false, message: "Announcement dates are invalid" });
  }
  try {
    const announcement = await Announcement.create({
      title: title.trim(), message: message.trim(), type, published, startsAt: start, endsAt: end, createdBy: req.admin.firebaseUid,
    });
    await audit(req.admin, published ? "announcement.published" : "announcement.created", null, title.trim(), { announcementId: String(announcement._id) });
    return res.status(201).json({ success: true, announcement });
  } catch (error) {
    console.error("Admin announcement creation failed:", error);
    return res.status(500).json({ success: false, message: "Unable to create announcement" });
  }
};

export const updateAnnouncement = async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ success: false, message: "Invalid announcement ID" });
  const allowed = ["title", "message", "type", "published", "startsAt", "endsAt"];
  const input = req.body ?? {};
  const update = Object.fromEntries(Object.entries(input).filter(([key]) => allowed.includes(key)));
  if (!Object.keys(update).length || Object.keys(update).length !== Object.keys(input).length) {
    return res.status(400).json({ success: false, message: "Provide only editable announcement fields" });
  }
  if (
    (update.title !== undefined && (typeof update.title !== "string" || update.title.trim().length < 3 || update.title.length > 120)) ||
    (update.message !== undefined && (typeof update.message !== "string" || update.message.trim().length < 3 || update.message.length > 5000)) ||
    (update.type !== undefined && !["announcement", "maintenance", "update"].includes(update.type)) ||
    (update.published !== undefined && typeof update.published !== "boolean")
  ) {
    return res.status(400).json({ success: false, message: "Announcement fields are invalid" });
  }
  try {
    if (update.title) update.title = update.title.trim();
    if (update.message) update.message = update.message.trim();
    for (const key of ["startsAt", "endsAt"]) {
      if (update[key] !== undefined) {
        update[key] = update[key] ? new Date(update[key]) : null;
        if (update[key] && Number.isNaN(update[key].getTime())) return res.status(400).json({ success: false, message: "Announcement date is invalid" });
      }
    }
    const announcement = await Announcement.findByIdAndUpdate(req.params.id, { $set: update }, { returnDocument: "after", runValidators: true }).lean();
    if (!announcement) return res.status(404).json({ success: false, message: "Announcement not found" });
    await audit(req.admin, "announcement.updated", null, announcement.title, { announcementId: String(announcement._id), changedFields: Object.keys(update) });
    return res.json({ success: true, announcement });
  } catch (error) {
    console.error("Admin announcement update failed:", error);
    return res.status(500).json({ success: false, message: "Unable to update announcement" });
  }
};

export const deleteAnnouncement = async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ success: false, message: "Invalid announcement ID" });
  const reason = typeof req.body?.reason === "string" ? req.body.reason.trim().slice(0, 500) : "";
  if (reason.length < 3) return res.status(400).json({ success: false, message: "A deletion reason is required" });
  try {
    const announcement = await Announcement.findById(req.params.id).select("title").lean();
    if (!announcement) return res.status(404).json({ success: false, message: "Announcement not found" });
    await audit(req.admin, "announcement.deleted", null, reason, { announcementId: String(req.params.id), title: announcement.title });
    await Announcement.deleteOne({ _id: req.params.id });
    return res.json({ success: true });
  } catch (error) {
    console.error("Admin announcement deletion failed:", error);
    return res.status(500).json({ success: false, message: "Unable to delete announcement" });
  }
};
