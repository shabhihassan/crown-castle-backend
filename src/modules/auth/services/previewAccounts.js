import mongoose from "mongoose";
import User from "../models/user.js";

// Separate from the default connection used for all dashboard operations.
// No schema/index creation, account copies, updates or session writes.
export async function previewAccounts(uri) {
  const connection = await mongoose.createConnection(uri, {
    autoCreate: false,
    autoIndex: false,
    maxPoolSize: 3,
    serverSelectionTimeoutMS: 8000,
  }).asPromise();
  const accounts = connection.model(User.modelName, User.schema);
  if (!await accounts.exists({ isActive: true })) {
    await connection.close();
    throw new Error("No active admin in the configured account database");
  }
  console.log("Active admin found. Account lookups only. Dashboard data stays local.");
  return Object.freeze({ findOne: (filter) => accounts.findOne(filter) });
}
