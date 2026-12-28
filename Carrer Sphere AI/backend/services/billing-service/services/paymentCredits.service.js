import Payment from "../models/billing.model.js";
import User from "../models/billingUser.model.js";
import CreditTransaction from "../models/creditTransaction.model.js";
import AdminRefund from "../models/adminRefund.model.js";
import redis from "../../../shared/redis/redis.js";

const paymentCreditKey = (paymentId) => `payment:${paymentId}`;

const creditError = (statusCode, message) =>
  Object.assign(new Error(message), { statusCode });

const getUserBalance = async (userId) => {
  const user = await User.findById(userId).select("interviewCoin accountStatus").lean();
  if (!user) throw creditError(404, "Payment account was not found");
  if (user.accountStatus === "suspended") throw creditError(403, "This account is suspended");
  return user;
};

export const grantVerifiedPaymentCredits = async (paymentId) => {
  const payment = await Payment.findById(paymentId).lean();
  if (!payment || payment.status !== "paid") {
    throw creditError(409, "Only a verified payment can grant coins");
  }

  const activeRefund = await AdminRefund.exists({
    paymentRecordId: payment._id,
    status: { $in: ["initiating", "pending", "processed", "unknown"] },
  });
  if (activeRefund) throw creditError(409, "Coins cannot be granted while this payment has a refund request");

  const idempotencyKey = paymentCreditKey(payment._id);
  const existingTransaction = await CreditTransaction.findOne({ idempotencyKey }).lean();
  if (existingTransaction?.status === "completed") {
    const user = await getUserBalance(payment.userId);
    if (!payment.creditsAppliedAt) {
      await Payment.updateOne(
        { _id: payment._id, status: "paid" },
        { $set: { creditsAppliedAt: new Date() } }
      );
    }
    await redis.set(`user-credits:${user._id}`, String(user.interviewCoin ?? 0));
    return user.interviewCoin ?? 0;
  }
  if (payment.creditsAppliedAt || existingTransaction?.status === "pending") {
    throw creditError(409, "This payment's coin grant needs reconciliation; do not pay again");
  }

  const coins = Number(payment.interviewCoins);
  if (!Number.isSafeInteger(coins) || coins <= 0) {
    throw creditError(409, "The verified payment has an invalid coin amount");
  }

  const userBefore = await getUserBalance(payment.userId);
  const claimedPayment = await Payment.findOneAndUpdate(
    { _id: payment._id, status: "paid", creditsAppliedAt: { $exists: false } },
    { $set: { creditsAppliedAt: new Date() } },
    { returnDocument: "after" }
  ).lean();
  if (!claimedPayment) {
    throw creditError(409, "This payment is already being processed; refresh your balance shortly");
  }

  let transaction;
  const transactionFields = {
    userId: payment.userId,
    type: "payment",
    operation: "purchase",
    amount: coins,
    delta: coins,
    balanceAfter: (userBefore.interviewCoin ?? 0) + coins,
    reason: `Verified Razorpay order ${payment.razorpayOrderId}`,
    idempotencyKey,
    referenceId: payment.razorpayOrderId,
    status: "pending",
  };
  try {
    if (existingTransaction?.status === "failed") {
      const result = await CreditTransaction.updateOne(
        { _id: existingTransaction._id, status: "failed" },
        { $set: transactionFields }
      );
      if (!result.matchedCount) {
        await Payment.updateOne({ _id: payment._id }, { $unset: { creditsAppliedAt: 1 } });
        throw creditError(409, "This payment's coin grant is already being processed");
      }
      transaction = existingTransaction;
    } else {
      transaction = await CreditTransaction.create(transactionFields);
    }
  } catch (error) {
    await Payment.updateOne({ _id: payment._id }, { $unset: { creditsAppliedAt: 1 } });
    throw error;
  }

  const user = await User.findOneAndUpdate(
    { _id: payment.userId, accountStatus: { $ne: "suspended" } },
    { $inc: { interviewCoin: coins } },
    { returnDocument: "after" }
  ).select("interviewCoin accountStatus").lean();
  if (!user) {
    await CreditTransaction.updateOne(
      { _id: transaction._id },
      { $set: { status: "failed" } }
    );
    await Payment.updateOne({ _id: payment._id }, { $unset: { creditsAppliedAt: 1 } });
    const userExists = await User.exists({ _id: payment.userId });
    throw creditError(userExists ? 403 : 404, userExists ? "This account is suspended" : "Payment account was not found");
  }

  await CreditTransaction.updateOne(
    { _id: transaction._id, status: "pending" },
    { $set: { status: "completed", balanceAfter: user.interviewCoin } }
  );
  await redis.set(`user-credits:${user._id}`, String(user.interviewCoin));
  return user.interviewCoin;
};
