import { applicationDefault, cert, initializeApp } from "firebase-admin/app";
import dotenv from "dotenv";
import { existsSync, readFileSync } from "fs";
import { fileURLToPath } from "url";

dotenv.config();

const serviceAccountPath = fileURLToPath(new URL("../serviceAccountKey.json", import.meta.url));
const credential = process.env.GOOGLE_APPLICATION_CREDENTIALS
  ? applicationDefault()
  : existsSync(serviceAccountPath)
    ? cert(JSON.parse(readFileSync(serviceAccountPath, "utf8")))
    : applicationDefault();

export const app = initializeApp({
  credential,
});