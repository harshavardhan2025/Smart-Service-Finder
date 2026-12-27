/**
 * Strict 24-hex MongoDB ObjectId check.
 * Unlike mongoose.Types.ObjectId.isValid(), this rejects arbitrary 12-char ASCII strings.
 */
export function isHexObjectId(val) {
  return typeof val === "string" && /^[0-9a-fA-F]{24}$/.test(val.trim());
}

/**
 * Safely escapes a string for use inside `new RegExp(...)`.
 */
export function escapeRegex(str) {
  if (typeof str !== "string") return "";
  return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * Parses numeric or legacy formatted currency strings (e.g. "₹1,200.50", "500")
 * into a finite number rounded to 2 decimal places.
 * Returns NaN for null, undefined, empty string, booleans, arrays, objects, Infinity, or garbage.
 */
export function parseMoney(val) {
  if (typeof val === "number") {
    return Number.isFinite(val) ? Math.round(val * 100) / 100 : NaN;
  }
  if (typeof val === "string") {
    const cleaned = val.replace(/[₹,\s]/g, "");
    if (cleaned === "" || !/^-?\d+(\.\d+)?$/.test(cleaned)) return NaN;
    const n = Number(cleaned);
    return Number.isFinite(n) ? Math.round(n * 100) / 100 : NaN;
  }
  return NaN;
}

/**
 * Parses a strictly positive finite monetary amount with an optional upper cap.
 */
export function parseStrictPositiveAmount(val, max = 1000000) {
  if (typeof val !== "number" && typeof val !== "string") return null;
  if (typeof val === "string" && val.trim() === "") return null;
  const num = parseMoney(val);
  if (!Number.isFinite(num) || num <= 0 || num > max) return null;
  return num;
}

/**
 * Safely trims a string value, returning "" for non-strings.
 */
export function cleanStr(val, maxLen = 500) {
  if (typeof val !== "string") return "";
  return val.trim().slice(0, maxLen);
}

/**
 * Exact normalized city matching for offers/plans.
 * - Empty or "all" docCity matches globally.
 * - Trailing commas / empty tokens are stripped so "" never matches everything.
 * - If docCity is restricted and userCity is empty, returns false.
 */
export function matchesCity(docCity, userCity) {
  if (docCity === undefined || docCity === null) return true;
  if (typeof docCity !== "string") return false;
  const trimmedDoc = docCity.trim();
  if (trimmedDoc === "" || trimmedDoc.toLowerCase() === "all") return true;

  const allowedCities = trimmedDoc
    .split(",")
    .map((c) => c.trim().toLowerCase())
    .filter(Boolean);
  if (allowedCities.length === 0 || allowedCities.includes("all")) return true;

  if (typeof userCity !== "string" || !userCity.trim()) return false;
  const primaryUserCity = userCity.split(",")[0].trim().toLowerCase();
  if (!primaryUserCity) return false;

  return allowedCities.includes(primaryUserCity);
}

/**
 * Resolves a plan's canonical billing period ("month" | "quarter" | "half-year" | "year").
 * Always prefers the authoritative `plan.period` field over title substring heuristics.
 */
export function normalizePlanPeriod(period, title = "") {
  const rawP = String(period || "").toLowerCase().trim();
  if (rawP === "year" || rawP === "annual" || rawP === "yearly" || rawP === "12months" || rawP === "yr") {
    return "year";
  }
  if (rawP === "half-year" || rawP === "half_year" || rawP === "halfyear" || rawP === "6months" || rawP === "biannual") {
    return "half-year";
  }
  if (rawP === "quarter" || rawP === "quarterly" || rawP === "3months") {
    return "quarter";
  }
  if (rawP === "week" || rawP === "weekly") {
    return "week";
  }
  if (rawP === "day" || rawP === "daily") {
    return "day";
  }
  if (rawP === "month" || rawP === "monthly" || rawP === "mo") {
    return "month";
  }
  // Fallback ONLY for legacy records missing `period` completely
  const lowerTitle = String(title || "").toLowerCase();
  if (lowerTitle.includes("annual") || lowerTitle.includes("yearly") || lowerTitle.includes("year")) {
    return "year";
  }
  if (lowerTitle.includes("half-year") || lowerTitle.includes("6 month")) {
    return "half-year";
  }
  if (lowerTitle.includes("quarter") || lowerTitle.includes("3 month")) {
    return "quarter";
  }
  return "month";
}

/**
 * Computes discount amount safely from an Offer document against a subtotal.
 * Handles percentage ("20%", "20% OFF") and flat ("₹100", "Flat ₹100 Off (min ₹500)")
 * without merging multiple numbers together. Honors `minPrice`, `maxDiscount`,
 * `validServices`, `validPeriods`, and `city`.
 */
export function computeOfferDiscount(offer, subtotal, opts = {}) {
  const numSubtotal = parseMoney(subtotal);
  if (!offer || !Number.isFinite(numSubtotal) || numSubtotal <= 0) {
    return { valid: false, reason: "Invalid subtotal", discountAmount: 0 };
  }

  // City restriction
  if (opts.city !== undefined && !matchesCity(offer.city, opts.city)) {
    return { valid: false, reason: `Offer is not valid in your city (${opts.city || "unknown"}).`, discountAmount: 0 };
  }

  // Service restriction
  if (typeof offer.validServices === "string" && offer.validServices.trim() !== "") {
    const allowedServices = offer.validServices
      .split(",")
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean);
    if (allowedServices.length > 0 && !allowedServices.includes("all")) {
      const targetService = String(opts.service || "").trim().toLowerCase();
      const matched = targetService && allowedServices.some((s) => targetService === s || targetService.includes(s));
      if (!matched) {
        return { valid: false, reason: `Offer is only valid for: ${offer.validServices}.`, discountAmount: 0 };
      }
    }
  }

  // Period restriction (for plan subscriptions)
  if (typeof offer.validPeriods === "string" && offer.validPeriods.trim() !== "") {
    const allowedPeriods = offer.validPeriods
      .split(",")
      .map((p) => p.trim().toLowerCase())
      .filter(Boolean);
    if (allowedPeriods.length > 0 && !allowedPeriods.includes("all")) {
      const targetPeriod = normalizePlanPeriod(opts.period);
      const normalizedAllowed = allowedPeriods.map((p) => normalizePlanPeriod(p));
      if (!opts.period || !normalizedAllowed.includes(targetPeriod)) {
        return { valid: false, reason: `Offer is only valid for billing periods: ${offer.validPeriods}.`, discountAmount: 0 };
      }
    }
  }

  // Min price check (handles legacy string minPrice like "₹500")
  const minPriceRaw = offer.minPrice;
  const minPrice = minPriceRaw !== undefined && minPriceRaw !== null && String(minPriceRaw).trim() !== ""
    ? parseMoney(minPriceRaw)
    : 0;
  if (Number.isFinite(minPrice) && minPrice > 0 && numSubtotal < minPrice) {
    return {
      valid: false,
      reason: `Minimum order value of ₹${minPrice} required for coupon ${offer.code}.`,
      discountAmount: 0,
    };
  }

  const rawDisc = String(offer.discount ?? "").trim();
  let discountAmount = 0;

  // Percentage match first: e.g. "20%", "12.5% OFF", "Save 15%"
  const pctMatch = rawDisc.match(/(\d+(?:\.\d+)?)\s*%/);
  if (pctMatch) {
    const pct = Number(pctMatch[1]);
    if (!Number.isFinite(pct) || pct <= 0 || pct > 100) {
      return { valid: false, reason: "Invalid offer percentage.", discountAmount: 0 };
    }
    discountAmount = (numSubtotal * pct) / 100;
    // Honor optional maxDiscount cap from schema or text "up to ₹200"
    const schemaMax = offer.maxDiscount !== undefined && offer.maxDiscount !== null
      ? parseMoney(offer.maxDiscount)
      : NaN;
    if (Number.isFinite(schemaMax) && schemaMax > 0) {
      discountAmount = Math.min(discountAmount, schemaMax);
    } else {
      const uptoMatch = rawDisc.match(/(?:up\s*to|upto|max)\s*₹?\s*(\d+(?:,\d{3})*(?:\.\d+)?)/i);
      if (uptoMatch) {
        const cap = parseMoney(uptoMatch[1]);
        if (Number.isFinite(cap) && cap > 0) {
          discountAmount = Math.min(discountAmount, cap);
        }
      }
    }
  } else {
    // Flat currency match: prefer number immediately after ₹ or Rs, else first standalone number
    const rsMatch = rawDisc.match(/(?:₹|rs\.?|inr)\s*(\d+(?:,\d{3})*(?:\.\d+)?)/i);
    const firstNumMatch = rawDisc.match(/(\d+(?:,\d{3})*(?:\.\d+)?)/);
    const valStr = rsMatch ? rsMatch[1] : firstNumMatch ? firstNumMatch[1] : "";
    const flatVal = parseMoney(valStr);
    if (!Number.isFinite(flatVal) || flatVal <= 0) {
      return { valid: false, reason: "Invalid offer discount format.", discountAmount: 0 };
    }
    discountAmount = flatVal;
  }

  discountAmount = Math.round(Math.min(discountAmount, numSubtotal) * 100) / 100;
  return { valid: true, discountAmount, reason: "" };
}

/**
 * Redacts sensitive fields before writing AuditLog entries.
 */
const REDACT_KEYS = new Set([
  "password",
  "token",
  "authToken",
  "accessToken",
  "idToken",
  "secret",
  "jwt",
  "offer_sdp",
  "answer_sdp",
  "caller_ice",
  "callee_ice",
]);

export function redactSensitive(value, depth = 0) {
  if (depth > 4 || value === null || value === undefined) return value;
  if (typeof value !== "object") return value;
  if (value instanceof Date) return value.toISOString();
  if (Array.isArray(value)) return value.slice(0, 50).map((item) => redactSensitive(item, depth + 1));

  const plain = typeof value.toObject === "function" ? value.toObject() : value;
  const out = {};
  for (const [k, v] of Object.entries(plain)) {
    if (REDACT_KEYS.has(k)) {
      out[k] = "[REDACTED]";
    } else if (k === "walletBalance" && typeof v === "number") {
      out[k] = v;
    } else {
      out[k] = redactSensitive(v, depth + 1);
    }
  }
  return out;
}

/**
 * Safe pagination clamping for list endpoints.
 */
export function clampPagination(rawPage, rawLimit, defaultLimit = 50, maxLimit = 200) {
  const page = Math.max(1, Number.parseInt(String(rawPage ?? "1"), 10) || 1);
  const parsedLimit = Number.parseInt(String(rawLimit ?? String(defaultLimit)), 10);
  const limit = Number.isFinite(parsedLimit) && parsedLimit > 0
    ? Math.min(parsedLimit, maxLimit)
    : defaultLimit;
  const skip = (page - 1) * limit;
  return { page, limit, skip };
}
