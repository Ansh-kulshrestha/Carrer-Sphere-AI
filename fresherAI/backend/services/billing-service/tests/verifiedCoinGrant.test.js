import assert from "node:assert/strict";
import crypto from "node:crypto";
import test from "node:test";
import mongoose from "mongoose";
import Payment from "../models/billing.model.js";
import User from "../models/billingUser.model.js";
import CreditTransaction from "../models/creditTransaction.model.js";
import AdminRefund from "../models/adminRefund.model.js";
import SubscriptionPlan from "../models/subscriptionPlan.model.js";
import UserSubscription from "../models/userSubscription.model.js";
import redis from "../../../shared/redis/redis.js";
import { verifyPayment } from "../controllers/billing.controller.js";

test("verified payments grant coins once and return the updated balance", async () => {
  const secret = "unit-test-razorpay-secret";
  const orderId = "order_test_verified_123";
  const razorpayPaymentId = "pay_test_verified_123";
  process.env.RAZORPAY_KEY_SECRET = secret;
  const paymentRecord = {
    _id: new mongoose.Types.ObjectId(),
    userId: new mongoose.Types.ObjectId(),
    amount: 199,
    interviewCoins: 300,
    planId: "starter",
    razorpayOrderId: orderId,
    status: "created",
    createdAt: new Date(),
    async save() {},
  };
  const userRecord = { _id: paymentRecord.userId, accountStatus: "active", interviewCoin: 150 };
  let ledger = null;

  const originals = {
    paymentFindOne: Payment.findOne,
    paymentFindById: Payment.findById,
    paymentFindOneAndUpdate: Payment.findOneAndUpdate,
    paymentUpdateOne: Payment.updateOne,
    userFindById: User.findById,
    userFindOneAndUpdate: User.findOneAndUpdate,
    userExists: User.exists,
    creditFindOne: CreditTransaction.findOne,
    creditCreate: CreditTransaction.create,
    creditUpdateOne: CreditTransaction.updateOne,
    refundExists: AdminRefund.exists,
    planFindOne: SubscriptionPlan.findOne,
    subscriptionFindOne: UserSubscription.findOne,
    subscriptionFindOneAndUpdate: UserSubscription.findOneAndUpdate,
    redisSet: redis.set,
    redisEval: redis.eval,
  };

  Payment.findOne = async () => paymentRecord;
  Payment.findById = () => ({ lean: async () => ({ ...paymentRecord }) });
  Payment.findOneAndUpdate = (_filter, update) => {
    Object.assign(paymentRecord, update.$set);
    return { lean: async () => ({ ...paymentRecord }) };
  };
  Payment.updateOne = async (_filter, update) => {
    Object.assign(paymentRecord, update.$set || {});
    for (const key of Object.keys(update.$unset || {})) delete paymentRecord[key];
    return { matchedCount: 1 };
  };
  User.findById = () => ({
    select: () => ({ lean: async () => ({ ...userRecord }) }),
  });
  User.findOneAndUpdate = (_filter, update) => ({
    select: () => ({
      lean: async () => {
        userRecord.interviewCoin += update.$inc.interviewCoin;
        return { ...userRecord };
      },
    }),
  });
  User.exists = async () => true;
  CreditTransaction.findOne = () => ({ lean: async () => ledger && { ...ledger } });
  CreditTransaction.create = async (fields) => {
    ledger = { ...fields, _id: new mongoose.Types.ObjectId() };
    return ledger;
  };
  CreditTransaction.updateOne = async (_filter, update) => {
    Object.assign(ledger, update.$set || {});
    return { matchedCount: 1 };
  };
  AdminRefund.exists = async () => null;
  SubscriptionPlan.findOne = () => ({
    lean: async () => ({ planId: "starter", name: "Starter", durationDays: 0 }),
  });
  UserSubscription.findOne = () => ({ lean: async () => null });
  UserSubscription.findOneAndUpdate = async () => ({});
  redis.set = async () => "OK";
  redis.eval = async () => 1;

  const signature = crypto.createHmac("sha256", secret)
    .update(`${orderId}|${razorpayPaymentId}`)
    .digest("hex");
  const request = {
    body: {
      razorpay_order_id: orderId,
      razorpay_payment_id: razorpayPaymentId,
      razorpay_signature: signature,
    },
    headers: { "x-user-id": String(paymentRecord.userId) },
  };
  const makeResponse = () => ({
    statusCode: 200,
    body: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(body) {
      this.body = body;
      return this;
    },
  });

  try {
    const firstResponse = makeResponse();
    await verifyPayment(request, firstResponse);
    assert.equal(firstResponse.statusCode, 200);
    assert.equal(firstResponse.body.interviewCoin, 450);
    assert.equal(userRecord.interviewCoin, 450);
    assert.equal(ledger.status, "completed");

    const retryResponse = makeResponse();
    await verifyPayment(request, retryResponse);
    assert.equal(retryResponse.statusCode, 200);
    assert.equal(retryResponse.body.interviewCoin, 450);
    assert.equal(userRecord.interviewCoin, 450);
  } finally {
    Payment.findOne = originals.paymentFindOne;
    Payment.findById = originals.paymentFindById;
    Payment.findOneAndUpdate = originals.paymentFindOneAndUpdate;
    Payment.updateOne = originals.paymentUpdateOne;
    User.findById = originals.userFindById;
    User.findOneAndUpdate = originals.userFindOneAndUpdate;
    User.exists = originals.userExists;
    CreditTransaction.findOne = originals.creditFindOne;
    CreditTransaction.create = originals.creditCreate;
    CreditTransaction.updateOne = originals.creditUpdateOne;
    AdminRefund.exists = originals.refundExists;
    SubscriptionPlan.findOne = originals.planFindOne;
    UserSubscription.findOne = originals.subscriptionFindOne;
    UserSubscription.findOneAndUpdate = originals.subscriptionFindOneAndUpdate;
    redis.set = originals.redisSet;
    redis.eval = originals.redisEval;
    redis.disconnect();
  }
});
