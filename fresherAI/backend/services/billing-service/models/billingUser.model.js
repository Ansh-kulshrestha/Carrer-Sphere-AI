import mongoose from "mongoose";

const billingUserSchema = new mongoose.Schema(
  {},
  { strict: false, collection: "users" }
);

export default mongoose.models.BillingUser ||
  mongoose.model("BillingUser", billingUserSchema);
