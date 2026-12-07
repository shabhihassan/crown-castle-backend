import express from "express";
import { login, getUser, getDashboardStats } from "../services/authService.js";
import { asyncHandler } from "../../../utils/asyncHandler.js";
import { authenticate } from "../../../middleware/authMiddleware.js";

const router = express.Router();

// NOTE: public signup was removed — it let anyone create an admin account.
// Create admins with: node scripts/create-admin.js <email> <password>
// Rate limiting for /login is applied app-wide in middleware/rateLimiters.js

router.post("/login", asyncHandler(login));
router.get("/user", authenticate, asyncHandler(getUser));
router.get("/stats", authenticate, asyncHandler(getDashboardStats));

export default router;
