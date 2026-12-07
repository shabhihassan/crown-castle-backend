import rateLimit from "express-rate-limit";
import status from "http-status";
import ResponseHandler from "../utils/ResponseHandler.js";
import { commonResponses } from "../utils/responseMessages.js";
import { RATE_LIMITS } from "../utils/config/config.js";

/**
 * Build a limiter that answers with the standard API response shape.
 */
const createLimiter = ({ windowMs, limit, message, methods }) =>
  rateLimit({
    windowMs,
    limit,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    // Only count the listed HTTP methods (e.g. POST for form submissions)
    skip: methods ? (req) => !methods.includes(req.method) : undefined,
    handler: (req, res) => ResponseHandler.fail(res, message, status.TOO_MANY_REQUESTS),
  });

/**
 * Register every rate limiter on the app in one place.
 * Specific limiters run in addition to the global one.
 */
export const applyRateLimiters = (app) => {
  app.use(
    "/api",
    createLimiter({ ...RATE_LIMITS.GLOBAL, message: commonResponses.fail.TOO_MANY_REQUESTS })
  );
  app.use(
    "/api/auth/login",
    createLimiter({ ...RATE_LIMITS.LOGIN, methods: ["POST"], message: commonResponses.fail.TOO_MANY_LOGIN_ATTEMPTS })
  );
  app.use(
    "/api/contact",
    createLimiter({ ...RATE_LIMITS.CONTACT, methods: ["POST"], message: commonResponses.fail.TOO_MANY_CONTACT_MESSAGES })
  );
};
