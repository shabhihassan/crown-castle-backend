/**
 * Create (or reset the password of) a dashboard admin.
 * Public signup was removed; admins are created from the server instead.
 *
 * Usage:
 *   node scripts/create-admin.js <email> <password> ["Full Name"]
 */
import mongoose from "mongoose";
import dotenv from "dotenv";
import User from "../src/modules/auth/models/user.js";

dotenv.config();

const [, , emailAddress, password, fullName = "Admin"] = process.argv;

if (!emailAddress || !password) {
  console.error('Usage: node scripts/create-admin.js <email> <password> ["Full Name"]');
  process.exit(1);
}

try {
  await mongoose.connect(process.env.MONGODB_URL);
  const existing = await User.findOne({ emailAddress: emailAddress.toLowerCase() });
  if (existing) {
    existing.password = password;
    existing.isActive = true;
    await existing.save();
    console.log(`Updated password for existing admin ${emailAddress}`);
  } else {
    await User.create({ emailAddress, password, fullName });
    console.log(`Created admin ${emailAddress}`);
  }
} catch (error) {
  console.error("Failed:", error.message);
  process.exitCode = 1;
} finally {
  await mongoose.disconnect();
}
