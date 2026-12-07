import dotenv from "dotenv";
dotenv.config();

export const allowedDomains = [
  "http://localhost:3000",
  "http://localhost:3001",
  "http://localhost:5173",
  "https://crowncastleproperties.com",
  "http://crowncastleproperties.com",
  "http://www.crowncastleproperties.com",
  "https://www.crowncastleproperties.com",
  "https://admin.crowncastleproperties.com",
  "http://admin.crowncastleproperties.com",
];

// Comma-separated list in ADMIN_EMAILS; falls back to the previous hardcoded address
// Fallback when ADMIN_EMAILS is not set: the public contact address shown on the website
const DEFAULT_ADMIN_EMAIL = "hello@crowncastleproperties.com";

// Comma-separated list in ADMIN_EMAILS (receives contact-form leads)
export const adminEmails = (process.env.ADMIN_EMAILS || DEFAULT_ADMIN_EMAIL)
  .split(",")
  .map((email) => email.trim())
  .filter(Boolean);

// Rate limits per client IP (applied in middleware/rateLimiters.js)
export const RATE_LIMITS = {
  GLOBAL: { windowMs: 10 * 60 * 1000, limit: 300 }, // all /api routes: 300 per 10 min
  LOGIN: { windowMs: 15 * 60 * 1000, limit: 10 }, // POST /api/auth/login: 10 per 15 min
  CONTACT: { windowMs: 60 * 60 * 1000, limit: 5 }, // POST /api/contact: 5 per hour
};
