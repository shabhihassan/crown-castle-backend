import mongoose from "mongoose";
import { Collections } from "../../../utils/common/enums/collections.js";
import { MARKET_LIST } from "../../../utils/common/enums/markets.js";

const TeamSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, "Team member name is required"],
      trim: true,
      maxlength: [100, "Name cannot exceed 100 characters"],
    },

    role: {
      type: String,
      required: [true, "Team member role is required"],
      trim: true,
      maxlength: [100, "Role cannot exceed 100 characters"],
    },

    // Keep the indexed key so equality filters also match older single-market records.
    market: {
      type: [{ type: String, enum: MARKET_LIST }],
      required: true,
      validate: {
        validator: (codes) => codes.length > 0 && codes.every((code) => MARKET_LIST.includes(code)),
        message: "Select at least one valid market",
      },
      index: true,
    },

    description: {
      type: String,
      trim: true,
      maxlength: [2000, "Description cannot exceed 2000 characters"],
    },

    image: {
      type: String,
      required: [true, "Team member image is required"],
      trim: true,
    },
  },
  {
    timestamps: true,
  }
);

export default mongoose.model(
  Collections.TEAM_MEMBERS,
  TeamSchema
);
