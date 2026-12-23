/**
 * Markets served by the website ("one website, two markets").
 * Codes are ISO 3166-1 alpha-2 country codes.
 */
export const MARKETS = {
  PK: "PK", // Pakistan
  AE: "AE", // United Arab Emirates
};

export const MARKET_LIST = Object.values(MARKETS);

// Currency used for prices in each market
export const MARKET_CURRENCY = {
  [MARKETS.PK]: "PKR",
  [MARKETS.AE]: "AED",
};

export const CURRENCIES = Object.values(MARKET_CURRENCY);

// Units used for property size
export const SIZE_UNITS = {
  SQFT: "sqft",
  SQYD: "sqyd",
  MARLA: "marla",
  KANAL: "kanal",
};

export const PROPERTY_TYPES = {
  APARTMENT: "apartment",
  VILLA: "villa",
  TOWNHOUSE: "townhouse",
  PENTHOUSE: "penthouse",
  HOUSE: "house",
  PLOT: "plot",
  COMMERCIAL: "commercial",
};

export const PROJECT_STATUS = {
  OFF_PLAN: "off-plan",
  UNDER_CONSTRUCTION: "under-construction",
  READY: "ready",
};
