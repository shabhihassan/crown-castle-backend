import mongoose from "mongoose";
import { Collections } from "../../../utils/common/enums/collections.js";
import {
  MARKET_LIST,
  MARKET_CURRENCY,
  CURRENCIES,
  SIZE_UNITS,
  PROPERTY_TYPES,
  PROJECT_STATUS,
} from "../../../utils/common/enums/markets.js";

const ProjectSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: [true, "Project title is required"],
      trim: true,
      maxlength: [150, "Project title cannot exceed 150 characters"],
    },

    // URL-friendly id used for /[market]/projects/[slug]
    slug: {
      type: String,
      trim: true,
      lowercase: true,
      unique: true,
      sparse: true,
    },

    market: {
      type: String,
      enum: { values: MARKET_LIST, message: "Market must be one of: " + MARKET_LIST.join(", ") },
      required: [true, "Market is required"],
      index: true,
    },

    city: {
      type: String,
      trim: true,
      maxlength: [60, "City cannot exceed 60 characters"],
    },

    // Community / society, e.g. "Dubai Marina" or "DHA Phase 9"
    area: {
      type: String,
      trim: true,
      maxlength: [100, "Area cannot exceed 100 characters"],
    },

    developer: {
      type: String,
      trim: true,
      maxlength: [100, "Developer cannot exceed 100 characters"],
    },

    propertyType: {
      type: String,
      enum: { values: Object.values(PROPERTY_TYPES), message: "Invalid property type" },
    },

    status: {
      type: String,
      enum: { values: Object.values(PROJECT_STATUS), message: "Invalid project status" },
    },

    // Starting price, stored as a plain number in the market's currency
    priceFrom: {
      type: Number,
      min: [0, "Price cannot be negative"],
    },

    // Always derived from the market (see pre-validate hook)
    currency: {
      type: String,
      enum: CURRENCIES,
    },

    size: {
      type: Number,
      min: [0, "Size cannot be negative"],
    },

    sizeUnit: {
      type: String,
      enum: { values: Object.values(SIZE_UNITS), message: "Invalid size unit" },
    },

    featured: {
      type: Boolean,
      default: false,
    },

    tagline: {
      type: String,
      required: [true, "Tag line is required"],
      trim: true,
      maxlength: [1000, "Tag line cannot exceed 1000 characters"],
    },

    description: {
      type: String,
      required: [true, "Project description is required"],
      trim: true,
      maxlength: [2000, "Project description cannot exceed 2000 characters"],
    },

    image: {
      type: String,
      required: [true, "Project image is required"],
      trim: true,
    },
  },
  {
    timestamps: true,
  }
);

ProjectSchema.index({ market: 1, createdAt: -1 });

// Currency always follows the market, so it can't get out of sync
ProjectSchema.pre("validate", function () {
  if (this.market) this.currency = MARKET_CURRENCY[this.market];
  if (this.market === "AE" && this.sizeUnit && this.sizeUnit !== SIZE_UNITS.SQFT) {
    this.invalidate("sizeUnit", "Use square feet for UAE properties");
  }
});

export default mongoose.model(Collections.PROJECTS, ProjectSchema);
