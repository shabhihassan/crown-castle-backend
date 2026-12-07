import mongoose from "mongoose";
import status from "http-status";
import ResponseHandler from "../utils/ResponseHandler.js";
import { commonResponses } from "../utils/responseMessages.js";

/**
 * router.param handler: reject malformed :id values with 400 instead of a 500 CastError.
 * Usage: router.param("id", validateObjectId);
 */
export const validateObjectId = (req, res, next, id) => {
  if (!mongoose.isValidObjectId(id)) {
    return ResponseHandler.fail(res, commonResponses.fail.INVALID_ID, status.BAD_REQUEST);
  }
  next();
};
