import dotenv from "dotenv";
import mongoose from "mongoose";
import dns from "node:dns";
import { getAuth } from "firebase-admin/auth";
import { connectDb } from "../configs/db.js";
import { app } from "../configs/firebase.js";
import Admin from "../model/admin.model.js";

dotenv.config();
dns.setServers(["1.1.1.1", "8.8.8.8"]);

const bootstrap = async () => {
  const [firebaseUid] = process.argv.slice(2);
  if (!firebaseUid || firebaseUid !== process.env.BOOTSTRAP_SUPER_ADMIN_UID) {
    throw new Error("Pass the Firebase UID configured in BOOTSTRAP_SUPER_ADMIN_UID");
  }

  await connectDb();
  if (mongoose.connection.readyState !== 1) {
    throw new Error("MongoDB connection could not be established");
  }
  const existingAdmin = await Admin.exists({});
  if (existingAdmin) {
    throw new Error("Admin bootstrap is one-time only; an admin record already exists");
  }

  const firebaseUser = await getAuth(app).getUser(firebaseUid);
  await Admin.create({
    firebaseUid: firebaseUser.uid,
    email: firebaseUser.email,
    name: firebaseUser.displayName ?? "",
    role: "super_admin",
    active: true,
  });
  console.log(`Created the initial Super Admin for Firebase UID ${firebaseUser.uid}`);
};

try {
  await bootstrap();
} catch (error) {
  const message = error.code === "auth/user-not-found"
    ? "Firebase UID was not found in the configured project; verify the UID in Firebase Authentication."
    : error.message;
  console.error("Admin bootstrap failed:", message);
  process.exitCode = 1;
} finally {
  await mongoose.disconnect();
}
