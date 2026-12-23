import { randomBytes } from "node:crypto";
import "dotenv/config";

const preview = process.env.PREVIEW_MONGODB_URL;
if (!/^mongodb:\/\/127\.0\.0\.1:\d{1,5}\/[a-zA-Z0-9_-]+$/.test(preview || "")) {
  throw new Error("Set PREVIEW_MONGODB_URL to a named database on 127.0.0.1 in .env.local");
}
if (!process.env.MONGODB_URL) throw new Error("Missing account database configuration");

// Only the preview can be the application's writable database. Load all models
// and the JWT module after selecting the local database and a fresh signing key.
process.env.CC_LOCAL_PREVIEW = "1";
process.env.CC_ACCOUNT_SOURCE = process.env.MONGODB_URL;
process.env.MONGODB_URL = preview;
process.env.JWT_SECRET = randomBytes(48).toString("hex");
await import("../src/server.js");
