import { randomUUID } from "node:crypto";

const releaseLockScript = `
  if redis.call("get", KEYS[1]) == ARGV[1] then
    return redis.call("del", KEYS[1])
  end
  return 0
`;

export const withPaymentOperationLock = async (redis, paymentId, operation) => {
  const key = `payment-operation:${paymentId}`;
  const token = randomUUID();
  const acquired = await redis.set(key, token, "PX", 60000, "NX");
  if (acquired !== "OK") {
    const error = new Error("This payment is already being processed");
    error.statusCode = 409;
    throw error;
  }

  try {
    return await operation();
  } finally {
    await redis.eval(releaseLockScript, 1, key, token);
  }
};
