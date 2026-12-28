import assert from "node:assert/strict";
import test from "node:test";
import redis from "../../../shared/redis/redis.js";
import SubscriptionPlan from "../models/subscriptionPlan.model.js";
import { getPlans } from "../controllers/billing.controller.js";

test("active plans include their active flag for the purchase button", async () => {
  const originalCount = SubscriptionPlan.estimatedDocumentCount;
  const originalFind = SubscriptionPlan.find;
  let selectedFields = "";
  SubscriptionPlan.estimatedDocumentCount = async () => 1;
  SubscriptionPlan.find = (filter) => {
    assert.deepEqual(filter, { active: true });
    return {
      select(fields) {
        selectedFields = fields;
        return this;
      },
      sort() {
        return this;
      },
      lean: async () => [{
        planId: "starter",
        name: "Starter",
        price: 199,
        credits: 300,
        durationDays: 0,
        description: "Starter interview coin pack",
        active: true,
      }],
    };
  };

  const response = {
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
  };

  try {
    await getPlans({}, response);
  } finally {
    SubscriptionPlan.estimatedDocumentCount = originalCount;
    SubscriptionPlan.find = originalFind;
    redis.disconnect();
  }

  assert.equal(response.statusCode, 200);
  assert.match(selectedFields, /(?:^|\s)active(?:\s|$)/);
  assert.equal(response.body.plans[0].active, true);
});
