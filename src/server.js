import dotenv from "dotenv";
// Load environment variables before anything reads process.env
dotenv.config();

import express from "express";
import cors from "cors";
import morgan from "morgan";
import helmet from "helmet";
import hpp from "hpp";
import multer from "multer";
import status from "http-status";
import routes from "./routes/index.js";
import ResponseHandler from "./utils/ResponseHandler.js";
import { commonResponses } from "./utils/responseMessages.js";
import { connectDB } from "./utils/db/connection.js";
import { allowedDomains } from "./utils/config/config.js";
import { applyRateLimiters } from "./middleware/rateLimiters.js";

const app = express();
const port = process.env.PORT || 3000;
const local = process.env.CC_LOCAL_PREVIEW === "1";

// Behind a reverse proxy / load balancer (DigitalOcean, NGINX) the client IP is in
// X-Forwarded-For. Without this, every visitor shares the proxy's IP and the rate
// limiter would block everyone at once. Set TRUST_PROXY=0 if the API is exposed directly.
app.set("trust proxy", local ? false : Number(process.env.TRUST_PROXY ?? 1));
app.disable("x-powered-by");

app.use(morgan(":method :url :status :res[content-length] - :response-time ms"));
app.use(
  cors({
    origin: allowedDomains,
    credentials: true,
    optionsSuccessStatus: 200,
  })
);
app.use(express.json({ limit: "2mb" }));
app.use(express.urlencoded({ limit: "2mb", extended: false }));
app.use(helmet());
app.use(hpp());

// All rate limits (global, login, contact form) are configured in one place
applyRateLimiters(app);

app.use("/api", routes);

// Catch-all route for invalid routes
app.use((req, res) => {
  ResponseHandler.fail(res, commonResponses.fail.ROUTE_NOT_FOUND, status.NOT_FOUND);
});

// Global error handler
// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  // Upload errors (wrong type, too large, too many files) are the client's fault
  if (err?.code === "INVALID_FILE_TYPE") {
    return ResponseHandler.fail(res, commonResponses.fail.INVALID_FILE_TYPE, status.BAD_REQUEST);
  }
  if (err instanceof multer.MulterError) {
    const uploadMessages = {
      LIMIT_FILE_SIZE: commonResponses.fail.FILE_TOO_LARGE,
      LIMIT_FILE_COUNT: commonResponses.fail.TOO_MANY_FILES,
      LIMIT_UNEXPECTED_FILE: commonResponses.fail.TOO_MANY_FILES,
    };
    return ResponseHandler.fail(res, uploadMessages[err.code] || commonResponses.fail.FILE_UPLOAD_FAILED, status.BAD_REQUEST);
  }
  // Malformed JSON body
  if (err?.type === "entity.parse.failed") {
    return ResponseHandler.fail(res, commonResponses.fail.VALIDATION_ERROR, status.BAD_REQUEST);
  }
  console.error(err.stack || err);
  // Never leak internal error details to the client
  ResponseHandler.fail(res, commonResponses.fail.INTERNAL_SERVER_ERROR, status.INTERNAL_SERVER_ERROR);
});

await connectDB();
if (local) {
  const { previewAccounts } = await import("./modules/auth/services/previewAccounts.js");
  app.locals.accounts = await previewAccounts(process.env.CC_ACCOUNT_SOURCE);
}

app.listen(port, local ? "127.0.0.1" : process.env.LISTEN_HOST, () => {
  console.log(`Server is running on port ${port}`);
});
