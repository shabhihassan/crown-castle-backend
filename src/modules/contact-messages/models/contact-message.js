import mongoose from "mongoose";
import { Collections } from "../../../utils/common/enums/collections.js";
import { MARKET_LIST } from "../../../utils/common/enums/markets.js";

const ContactMessagesSchema = new mongoose.Schema(
  {
    firstName: {
      type: String,
      required: [true, "First name is required"],
      trim: true,
      maxlength: [50, "First name cannot exceed 50 characters"],
    },

    lastName: {
      type: String,
      required: [true, "Last name is required"],
      trim: true,
      maxlength: [50, "Last name cannot exceed 50 characters"],
    },

    emailAddress: {
      type: String,
      required: [true, "Email address is required"],
      lowercase: true,
      maxlength: 254,
      trim: true,
      match: [/^\S+@\S+\.\S+$/, "Please enter a valid email address"],
    },

    phone: {
      type: String,
      trim: true,
      validate: {
        validator: (value) => /^\d{7,15}$/.test(value.replace(/\D/g, "")),
        message: "Phone numbers must have 7 to 15 digits",
      },
      maxlength: [30, "Phone number cannot exceed 30 characters"],
      match: [/^\+?[\d\s()-]{7,25}$/, "Please enter a valid phone number"],
    },

    // Market the visitor was browsing when they sent the enquiry
    market: {
      type: String,
      required: true,
      enum: { values: MARKET_LIST, message: "Invalid market" },
    },

    // Page the enquiry was sent from, e.g. /pakistan/projects/dha-phase-9
    sourcePage: {
      type: String,
      trim: true,
      maxlength: [200, "Source page cannot exceed 200 characters"],
    },

    message: {
      type: String,
      required: [true, "Message is required"],
      trim: true,
      minlength: [10, "Message must be at least 10 characters"],
      maxlength: [1000, "Message cannot exceed 1000 characters"],
    },
  },
  {
    timestamps: true,
  }
);

export default mongoose.model(
  Collections.CONTACT_MESSAGES,
  ContactMessagesSchema
);
