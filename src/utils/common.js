// Shared frontend utilities for auth, dates (local/IST safe), currency parsing, and legacy data safety

export function getAuthToken() {
  try {
    const t = sessionStorage.getItem("authToken") || sessionStorage.getItem("token") || "";
    if (!t || t === "undefined" || t === "null") return "";
    return t;
  } catch {
    return "";
  }
}

export function getAuthHeaders(extra = {}) {
  const token = getAuthToken();
  return {
    "Content-Type": "application/json",
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...extra,
  };
}

export function clearAuthState() {
  try {
    sessionStorage.clear();
  } catch {}
  try {
    const keysToRemove = [
      "authSession",
      "userSubscriptions",
      "userWalletBalance",
      "selected_worker",
      "manualLocationSet",
    ];
    keysToRemove.forEach((k) => localStorage.removeItem(k));
    Object.keys(localStorage).forEach((k) => {
      if (k.startsWith("aiBanner_") || k.startsWith("reviews_rewards_redeemed")) {
        localStorage.removeItem(k);
      }
    });
  } catch {}
}

export function safeJsonParse(raw, fallback = null) {
  if (typeof raw !== "string" || !raw.trim()) return fallback;
  try {
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

/**
 * Safely parses numbers or formatted currency strings ("₹1,200.50", "500") into finite numbers.
 */
export function parsePrice(val, fallback = 0) {
  if (typeof val === "number") return Number.isFinite(val) ? val : fallback;
  if (typeof val === "string") {
    const cleaned = val.replace(/[₹,\s]/g, "");
    if (!cleaned || !/^-?\d+(\.\d+)?$/.test(cleaned)) return fallback;
    const n = Number(cleaned);
    return Number.isFinite(n) ? n : fallback;
  }
  return fallback;
}

/**
 * Returns local calendar date string "YYYY-MM-DD" (avoids UTC shift from toISOString().split("T")[0]).
 */
export function getLocalYMD(date = new Date()) {
  const d = date instanceof Date ? date : new Date(date);
  if (Number.isNaN(d.getTime())) {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
  }
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/**
 * Normalizes a legacy/modern date value to "YYYY-MM-DD" or null (or "invalid").
 */
export function normalizeToYMD(val) {
  if (val === undefined || val === null) return null;
  if (val instanceof Date) return Number.isNaN(val.getTime()) ? "invalid" : getLocalYMD(val);
  if (typeof val !== "string") return "invalid";
  const s = val.trim();
  if (!s) return null;
  let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (m) return `${m[1]}-${m[2].padStart(2, "0")}-${m[3].padStart(2, "0")}`;
  m = s.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/);
  if (m) {
    const a = Number(m[1]), b = Number(m[2]);
    const day = a <= 12 && b > 12 ? b : a;
    const month = a <= 12 && b > 12 ? a : b;
    return `${m[3]}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
  }
  const dt = new Date(s);
  return Number.isNaN(dt.getTime()) ? "invalid" : getLocalYMD(dt);
}

/**
 * Client-side mirror of backend Offer/Plan active check (AND semantics, local date).
 */
export function isOfferOrPlanActiveLocal(doc, todayYMD = getLocalYMD()) {
  if (!doc || typeof doc !== "object") return false;
  if (doc.isActive === false) return false;
  if (doc.startDate && String(doc.startDate).trim()) {
    const s = normalizeToYMD(doc.startDate);
    if (s === "invalid" || (s && todayYMD < s)) return false;
  }
  if (doc.endDate && String(doc.endDate).trim()) {
    const e = normalizeToYMD(doc.endDate);
    if (e === "invalid" || (e && todayYMD > e)) return false;
  }
  if (doc.expiryDate && String(doc.expiryDate).trim()) {
    const x = normalizeToYMD(doc.expiryDate);
    if (x === "invalid" || (x && todayYMD > x)) return false;
  }
  return true;
}

/**
 * Parses booking date + time strings safely across "9 AM", "10:00 AM", "10:00AM", "14:30", DD-MM-YYYY, ISO.
 */
export function parseBookingDateTimeLocal(dateStr, timeStr) {
  const ymd = normalizeToYMD(dateStr);
  if (!ymd || ymd === "invalid" || typeof timeStr !== "string" || !timeStr.trim()) return null;
  const trimmed = timeStr.trim();
  const startPart = trimmed.split(/\s*[-–to]+\s*/i)[0].trim();

  let hours = null;
  let minutes = 0;
  let match = startPart.match(/^(\d{1,2})(?::(\d{2}))?\s*(AM|PM)$/i);
  if (match) {
    hours = Number(match[1]);
    minutes = match[2] ? Number(match[2]) : 0;
    const ampm = match[3].toUpperCase();
    if (hours < 1 || hours > 12 || minutes > 59) return null;
    if (ampm === "PM" && hours !== 12) hours += 12;
    if (ampm === "AM" && hours === 12) hours = 0;
  } else {
    match = startPart.match(/^(\d{1,2}):(\d{2})(?::\d{2})?$/);
    if (match) {
      hours = Number(match[1]);
      minutes = Number(match[2]);
      if (hours > 23 || minutes > 59) return null;
    } else {
      return null;
    }
  }
  const [y, m, d] = ymd.split("-").map(Number);
  const dt = new Date(y, m - 1, d, hours, minutes, 0, 0);
  return Number.isNaN(dt.getTime()) ? null : dt;
}

export const ACTIVE_BOOKING_STATUSES = [
  "Pending",
  "Upcoming",
  "Accepted",
  "On the Way",
  "Started",
  "Cancellation Pending",
];

export const INACTIVE_SLOT_STATUSES = [
  "Cancelled",
  "Rejected",
  "Completed",
  "Paid Out",
  "Refund Declined",
  "Escrow Declined",
];

export function formatSafeDate(val, fallback = "—") {
  if (!val) return fallback;
  const d = val instanceof Date ? val : new Date(val);
  return Number.isNaN(d.getTime()) ? fallback : d.toLocaleDateString();
}

export function formatSafeDateTime(val, fallback = "—") {
  if (!val) return fallback;
  const d = val instanceof Date ? val : new Date(val);
  return Number.isNaN(d.getTime()) ? fallback : d.toLocaleString();
}

export function toStringArray(val) {
  if (Array.isArray(val)) return val.map((x) => String(x ?? "").trim()).filter(Boolean);
  if (typeof val === "string") return val.split(",").map((x) => x.trim()).filter(Boolean);
  return [];
}
