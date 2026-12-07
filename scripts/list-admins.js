/**
 * List every account in the users collection, to spot accounts created
 * through the old public /auth/signup endpoint.
 *
 * Usage: node scripts/list-admins.js
 */
import mongoose from "mongoose";
import dotenv from "dotenv";
import User from "../src/modules/auth/models/user.js";

dotenv.config();

await mongoose.connect(process.env.MONGODB_URL);
const users = await User.find({}, "emailAddress fullName isActive createdAt").sort({ createdAt: 1 }).lean();
console.table(users.map((u) => ({ email: u.emailAddress, name: u.fullName, active: u.isActive, created: u.createdAt })));
await mongoose.disconnect();
