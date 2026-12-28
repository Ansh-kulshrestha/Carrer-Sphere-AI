import crypto from "crypto";
import redis from "../../../shared/redis/redis.js";
import { withPaymentOperationLock } from "../../../shared/paymentOperationLock.js";
import razorpay from "../configs/razorpay.js";
import Payment from "../models/billing.model.js";
import { timingSafeEqual } from "crypto";
import SubscriptionPlan from "../models/subscriptionPlan.model.js";
import UserSubscription from "../models/userSubscription.model.js";
import AdminRefund from "../models/adminRefund.model.js";
import { grantVerifiedPaymentCredits } from "../services/paymentCredits.service.js";

const DEFAULT_PLAN = {
  planId: "starter",
  name: "Starter",
  price: 199,
  credits: 300,
  durationDays: 0,
  description: "Starter interview coin pack",
  active: true,
};

const ensureDefaultPlan = async () => {
  if (await SubscriptionPlan.estimatedDocumentCount()) return;
  try {
    await SubscriptionPlan.create(DEFAULT_PLAN);
  } catch (error) {
    if (error?.code !== 11000) throw error;
  }
};

export const getPlans = async (_req, res) => {
  try {
    await ensureDefaultPlan();
    const plans = await SubscriptionPlan.find({ active: true })
      .select("planId name price credits durationDays description active")
      .sort({ price: 1 }).lean();
    return res.json({ success: true, plans });
  } catch (error) {
    console.error("Subscription plans query failed:", error);
    return res.status(500).json({ success: false, message: "Unable to load subscription plans" });
  }
};

const applyPurchasedSubscription = async (payment) => {
  if (payment.subscriptionAppliedAt) return;
  const refund = await AdminRefund.exists({
    paymentRecordId: payment._id,
    status: { $in: ["initiating", "pending", "processed", "unknown"] },
  });
  if (refund) throw new Error("A refund request is active for this payment");
  const plan = await SubscriptionPlan.findOne({ planId: payment.planId }).lean();
  if (!plan) throw new Error("The paid plan no longer exists");
  const current = await UserSubscription.findOne({ userId: payment.userId }).lean();
  if (!current || !(current.source === "admin" && current.updatedAt > payment.createdAt)) {
    const startsAt = payment.createdAt ?? new Date();
    const expiresAt = plan.durationDays > 0
      ? new Date(startsAt.getTime() + plan.durationDays * 24 * 60 * 60 * 1000)
      : null;
    await UserSubscription.findOneAndUpdate(
      { userId: payment.userId },
      {
        $set: {
          planId: plan.planId,
          planName: plan.name,
          status: "active",
          source: "purchase",
          startsAt,
          expiresAt,
          changedBy: "",
        },
      },
      { upsert: true, returnDocument: "after", runValidators: true }
    );
  }
  await Payment.updateOne(
    { _id: payment._id, subscriptionAppliedAt: { $exists: false } },
    { $set: { subscriptionAppliedAt: new Date() } }
  );
};

export const createOrder = async (req, res) => {
  try {
    const { planId } = req.body;
     const userId = req.headers["x-user-id"];

    if (!userId || typeof planId !== "string") {
      return res.status(400).json({ success: false, message: "A valid user and plan are required" });
    }

    await ensureDefaultPlan();
    const plan = await SubscriptionPlan.findOne({ planId, active: true }).lean();
    if (!plan) {
      return res.status(400).json({
        success: false,
        message: "Invalid plan",
      });
    }


    const order = await razorpay.orders.create({
      amount: Math.round(plan.price * 100),
      currency: "INR",
      receipt: `receipt_${Date.now()}`,
    });

    await Payment.create({
      userId,
      planId: plan.planId,
      amount: plan.price,
      interviewCoins: plan.credits,
      razorpayOrderId: order.id,
      status: "created",
    });

    return res.status(201).json({
      success: true,
      order,
    });

  } catch (error) {
    console.log(error);

    return res.status(500).json({
      success: false,
      message: "Failed to create order",
    });
  }
};


export const verifyPayment = async (req, res) => {
  let signatureVerified = false;
  try {
    const {
      razorpay_order_id,
      razorpay_payment_id,
      razorpay_signature,
    } = req.body ?? {};
    if (
      typeof razorpay_order_id !== "string" ||
      typeof razorpay_payment_id !== "string" ||
      typeof razorpay_signature !== "string"
    ) {
      return res.status(400).json({ success: false, message: "Payment verification fields are required" });
    }

    const userId = req.headers["x-user-id"];
    if (!userId) {
      return res.status(401).json({ success: false, message: "Authenticated user is required" });
    }

    const payment = await Payment.findOne({
      razorpayOrderId: razorpay_order_id,
      userId,
    });

    if (!payment) {
      return res.status(404).json({
        success: false,
        message: "Payment not found",
      });
    }

    const generatedSignature = crypto
      .createHmac("sha256", process.env.RAZORPAY_KEY_SECRET)
      .update(`${razorpay_order_id}|${razorpay_payment_id}`)
      .digest("hex");

    const validSignature = typeof razorpay_signature === "string" &&
      generatedSignature.length === razorpay_signature.length &&
      timingSafeEqual(Buffer.from(generatedSignature), Buffer.from(razorpay_signature));
    if (!validSignature) {

      if (payment.status !== "paid") {
        payment.status = "failed";
        await payment.save();
      }

      return res.status(400).json({
        success: false,
        message: "Payment verification failed",
      });
    }

    signatureVerified = true;
    const interviewCoin = await withPaymentOperationLock(redis, payment._id, async () => {
      const currentPayment = await Payment.findOne({
        _id: payment._id,
        userId,
      });
      if (!currentPayment) {
        const error = new Error("Payment not found");
        error.statusCode = 404;
        throw error;
      }

      if (
        currentPayment.status === "paid" &&
        currentPayment.razorpayPaymentId &&
        currentPayment.razorpayPaymentId !== razorpay_payment_id
      ) {
        const error = new Error("This order is already verified against a different payment");
        error.statusCode = 409;
        throw error;
      }

      if (currentPayment.status !== "paid") {
        currentPayment.status = "paid";
        currentPayment.razorpayPaymentId = razorpay_payment_id;
        currentPayment.razorpaySignature = razorpay_signature;
        await currentPayment.save();
      }

      await applyPurchasedSubscription(currentPayment);
      return grantVerifiedPaymentCredits(currentPayment._id);
    });

    return res.status(200).json({
      success: true,
      message: "Payment successful",
      interviewCoin,
    });

  } catch (error) {
    console.error("Payment finalization failed:", error);
    return res.status(error.statusCode || 500).json({
      success: false,
      paymentVerified: signatureVerified,
      message: error.statusCode
        ? error.message
        : signatureVerified
          ? "Payment was verified but coin delivery could not be confirmed. Do not pay again; contact support."
          : "Payment verification failed",
    });
  }
};