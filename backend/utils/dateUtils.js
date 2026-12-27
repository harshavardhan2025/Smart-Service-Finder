const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;
const IST_DATE_FMT = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Kolkata",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

function isValidYMD(year, month, day) {
  if (
    !Number.isInteger(year) ||
    !Number.isInteger(month) ||
    !Number.isInteger(day) ||
    year < 1970 ||
    year > 2200 ||
    month < 1 ||
    month > 12 ||
    day < 1 ||
    day > 31
  ) {
    return false;
  }
  const dt = new Date(Date.UTC(year, month - 1, day));
  return (
    dt.getUTCFullYear() === year &&
    dt.getUTCMonth() === month - 1 &&
    dt.getUTCDate() === day
  );
}

function formatYMD(year, month, day) {
  return `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

/**
 * Returns today's (or given Date's) calendar date string "YYYY-MM-DD" in IST (Asia/Kolkata).
 */
export function getISTDateStr(date = new Date()) {
  const d = date instanceof Date ? date : new Date(date);
  if (Number.isNaN(d.getTime())) return IST_DATE_FMT.format(new Date());
  const parts = IST_DATE_FMT.formatToParts(d);
  const y = parts.find((p) => p.type === "year")?.value;
  const m = parts.find((p) => p.type === "month")?.value;
  const day = parts.find((p) => p.type === "day")?.value;
  return `${y}-${m}-${day}`;
}

/**
 * Adds `days` calendar days to an IST "YYYY-MM-DD" date string safely in UTC arithmetic.
 */
export function addDaysToISTDateStr(dateStr, days) {
  const parsed = parseDateToISTDay(dateStr);
  if (!parsed || parsed === "invalid") return null;
  const [y, m, d] = parsed.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  return formatYMD(dt.getUTCFullYear(), dt.getUTCMonth() + 1, dt.getUTCDate());
}

/**
 * Adds a subscription period to a base Date in UTC, clamping day-of-month to prevent
 * month-end overflow (e.g., Jan 31 + 1 month -> Feb 28/29, Feb 29 -> Feb 28 next year).
 */
export function addCalendarPeriodUTC(baseDate = new Date(), period = "month") {
  const d = baseDate instanceof Date ? new Date(baseDate.getTime()) : new Date(baseDate);
  if (Number.isNaN(d.getTime())) return null;

  const year = d.getUTCFullYear();
  const month = d.getUTCMonth();
  const day = d.getUTCDate();
  const hours = d.getUTCHours();
  const minutes = d.getUTCMinutes();
  const seconds = d.getUTCSeconds();
  const ms = d.getUTCMilliseconds();

  const p = String(period || "month").toLowerCase().trim();
  let monthsToAdd = 1;
  if (p === "year" || p === "annual" || p === "yearly" || p === "12months") {
    monthsToAdd = 12;
  } else if (p === "half-year" || p === "half_year" || p === "halfyear" || p === "6months" || p === "biannual") {
    monthsToAdd = 6;
  } else if (p === "quarter" || p === "quarterly" || p === "3months") {
    monthsToAdd = 3;
  } else if (p === "week" || p === "weekly") {
    return new Date(d.getTime() + 7 * 24 * 60 * 60 * 1000);
  } else if (p === "day" || p === "daily") {
    return new Date(d.getTime() + 24 * 60 * 60 * 1000);
  }

  const targetTotalMonths = year * 12 + month + monthsToAdd;
  const targetYear = Math.floor(targetTotalMonths / 12);
  const targetMonth = targetTotalMonths % 12;
  const lastDayOfTarget = new Date(Date.UTC(targetYear, targetMonth + 1, 0)).getUTCDate();
  const clampedDay = Math.min(day, lastDayOfTarget);

  return new Date(Date.UTC(targetYear, targetMonth, clampedDay, hours, minutes, seconds, ms));
}

/**
 * Parses a legacy or modern date value into an IST calendar day string "YYYY-MM-DD".
 * Returns:
 * - null if missing / empty / null / undefined
 * - "invalid" if a non-empty value cannot be parsed into a valid calendar date
 * - "YYYY-MM-DD" otherwise
 */
export function parseDateToISTDay(val) {
  if (val === undefined || val === null) return null;
  if (typeof val === "boolean" || Array.isArray(val)) return "invalid";

  if (val instanceof Date) {
    if (Number.isNaN(val.getTime())) return "invalid";
    return getISTDateStr(val);
  }

  if (typeof val === "number") {
    if (!Number.isFinite(val) || val <= 0) return "invalid";
    const ms = val < 1e12 ? val * 1000 : val;
    const d = new Date(ms);
    return Number.isNaN(d.getTime()) ? "invalid" : getISTDateStr(d);
  }

  if (typeof val !== "string") return "invalid";
  const s = val.trim();
  if (!s) return null;

  // YYYY-MM-DD or YYYY-M-D
  let match = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (match) {
    const [, yStr, mStr, dStr] = match;
    const y = Number(yStr), m = Number(mStr), d = Number(dStr);
    return isValidYMD(y, m, d) ? formatYMD(y, m, d) : "invalid";
  }

  // DD-MM-YYYY or DD/MM/YYYY
  match = s.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/);
  if (match) {
    const [, aStr, bStr, yStr] = match;
    const a = Number(aStr), b = Number(bStr), y = Number(yStr);
    // Prefer DD-MM-YYYY (Indian convention); only swap if second > 12 and first <= 12
    const day = a <= 12 && b > 12 ? b : a;
    const month = a <= 12 && b > 12 ? a : b;
    return isValidYMD(y, month, day) ? formatYMD(y, month, day) : "invalid";
  }

  // Numeric timestamp string
  if (/^\d{10,13}$/.test(s)) {
    const num = Number(s);
    const ms = s.length <= 10 ? num * 1000 : num;
    const d = new Date(ms);
    return Number.isNaN(d.getTime()) ? "invalid" : getISTDateStr(d);
  }

  // ISO timestamp or human-readable date string (e.g., "31 Dec 2026", "2026-12-31T00:00:00Z")
  // Check ISO date-time with leading YYYY-MM-DD first to reject invalid rollover like "2026-02-31T00:00:00Z"
  const isoLead = s.match(/^(\d{4})-(\d{2})-(\d{2})T/);
  if (isoLead) {
    const y = Number(isoLead[1]), m = Number(isoLead[2]), d = Number(isoLead[3]);
    if (!isValidYMD(y, m, d)) return "invalid";
  }
  const dt = new Date(s);
  if (Number.isNaN(dt.getTime())) return "invalid";
  return getISTDateStr(dt);
}

/**
 * Parses a legacy or modern expiryDate into an exact UTC Date instant.
 * Date-only strings ("YYYY-MM-DD", "DD-MM-YYYY", etc.) are treated as end-of-day IST
 * (23:59:59.999+05:30) so customers in India never lose their final day early.
 * Returns null if missing, empty, boolean, array, or unparseable (never treats null as epoch 0).
 */
export function parseLegacyExpiryDate(val) {
  if (val === undefined || val === null || val === "" || typeof val === "boolean" || Array.isArray(val)) {
    return null;
  }

  if (val instanceof Date) {
    return Number.isNaN(val.getTime()) ? null : val;
  }

  if (typeof val === "number") {
    if (!Number.isFinite(val) || val <= 0) return null;
    const ms = val < 1e12 ? val * 1000 : val;
    const d = new Date(ms);
    return Number.isNaN(d.getTime()) ? null : d;
  }

  if (typeof val !== "string") return null;
  const s = val.trim();
  if (!s) return null;

  // Date-only formats -> end of day IST
  if (/^\d{4}-\d{1,2}-\d{1,2}$/.test(s) || /^\d{1,2}[-/]\d{1,2}[-/]\d{4}$/.test(s)) {
    const dayStr = parseDateToISTDay(s);
    if (!dayStr || dayStr === "invalid") return null;
    const d = new Date(`${dayStr}T23:59:59.999+05:30`);
    return Number.isNaN(d.getTime()) ? null : d;
  }

  // Numeric string epoch
  if (/^\d{10,13}$/.test(s)) {
    const num = Number(s);
    const ms = s.length <= 10 ? num * 1000 : num;
    const d = new Date(ms);
    return Number.isNaN(d.getTime()) ? null : d;
  }

  const isoLead = s.match(/^(\d{4})-(\d{2})-(\d{2})T/);
  if (isoLead) {
    const y = Number(isoLead[1]), m = Number(isoLead[2]), d = Number(isoLead[3]);
    if (!isValidYMD(y, m, d)) return null;
  }

  // If timestamp string has no timezone specifier, treat as IST rather than host local TZ
  if (/^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}(:\d{2}(\.\d{1,3})?)?$/.test(s)) {
    const normalized = s.replace(" ", "T");
    const dt = new Date(`${normalized}+05:30`);
    return Number.isNaN(dt.getTime()) ? null : dt;
  }

  const dt = new Date(s);
  return Number.isNaN(dt.getTime()) ? null : dt;
}

/**
 * Evaluates whether an Offer or Plan document is currently active (AND semantics across
 * ALL present fields). Fully backward-compatible with legacy documents that only have
 * `expiryDate`, only `endDate`, only `expiry` text, or none of them.
 */
export function isOfferOrPlanActive(doc, todayIST = getISTDateStr()) {
  if (!doc || typeof doc !== "object") return false;
  if (doc.isActive === false) return false;

  // Check startDate (inclusive)
  if (doc.startDate !== undefined && doc.startDate !== null && String(doc.startDate).trim() !== "") {
    const startDay = parseDateToISTDay(doc.startDate);
    if (startDay === "invalid") return false;
    if (startDay && todayIST < startDay) return false;
  }

  // Check endDate (inclusive end-of-day IST)
  if (doc.endDate !== undefined && doc.endDate !== null && String(doc.endDate).trim() !== "") {
    const endDay = parseDateToISTDay(doc.endDate);
    if (endDay === "invalid") return false;
    if (endDay && todayIST > endDay) return false;
  }

  // Check expiryDate (Date or legacy string/timestamp) — inclusive end-of-day IST
  if (doc.expiryDate !== undefined && doc.expiryDate !== null && String(doc.expiryDate).trim() !== "") {
    const expDay = parseDateToISTDay(doc.expiryDate);
    if (expDay === "invalid") return false;
    if (expDay && todayIST > expDay) return false;
  }

  // Check legacy text `expiry` only when neither endDate nor expiryDate is set
  const hasStructuredEnd =
    (doc.endDate !== undefined && doc.endDate !== null && String(doc.endDate).trim() !== "") ||
    (doc.expiryDate !== undefined && doc.expiryDate !== null && String(doc.expiryDate).trim() !== "");

  if (!hasStructuredEnd && typeof doc.expiry === "string" && doc.expiry.trim() !== "") {
    const lowerExp = doc.expiry.toLowerCase().trim();
    if (lowerExp === "expired") return false;
    const maybeDay = parseDateToISTDay(doc.expiry);
    if (maybeDay && maybeDay !== "invalid" && todayIST > maybeDay) return false;
  }

  return true;
}

/**
 * Parses a time string into 24-hour { hours, minutes }.
 * Supports: "9 AM", "10:30 AM", "10:00AM", "10:00 AM - 12:00 PM", "14:30", "9:05 pm".
 */
export function parseTimeStr(timeStr) {
  if (typeof timeStr !== "string") return null;
  const trimmed = timeStr.trim();
  if (!trimmed) return null;

  // Handle slot ranges like "10:00 AM - 12:00 PM" by taking start time
  const startPart = trimmed.split(/\s*[-–to]+\s*/i)[0].trim();

  // 12-hour format with optional minutes and optional space
  let match = startPart.match(/^(\d{1,2})(?::(\d{2}))?\s*(AM|PM)$/i);
  if (match) {
    let hours = Number(match[1]);
    const minutes = match[2] ? Number(match[2]) : 0;
    const ampm = match[3].toUpperCase();
    if (hours < 1 || hours > 12 || minutes < 0 || minutes > 59) return null;
    if (ampm === "PM" && hours !== 12) hours += 12;
    if (ampm === "AM" && hours === 12) hours = 0;
    return { hours, minutes };
  }

  // 24-hour format HH:mm (or H:mm)
  match = startPart.match(/^(\d{1,2}):(\d{2})(?::\d{2})?$/);
  if (match) {
    const hours = Number(match[1]);
    const minutes = Number(match[2]);
    if (hours < 0 || hours > 23 || minutes < 0 || minutes > 59) return null;
    return { hours, minutes };
  }

  // Fallback embedded time match inside descriptive labels like "Morning 9 AM"
  match = trimmed.match(/(\d{1,2})(?::(\d{2}))?\s*(AM|PM)\b/i);
  if (match) {
    let hours = Number(match[1]);
    const minutes = match[2] ? Number(match[2]) : 0;
    const ampm = match[3].toUpperCase();
    if (hours < 1 || hours > 12 || minutes < 0 || minutes > 59) return null;
    if (ampm === "PM" && hours !== 12) hours += 12;
    if (ampm === "AM" && hours === 12) hours = 0;
    return { hours, minutes };
  }

  return null;
}

/**
 * Formats 24-hour { hours, minutes } into a canonical 12-hour slot label like "9 AM" or "10:30 AM".
 */
export function formatTimeSlot(hours, minutes) {
  const ampm = hours >= 12 ? "PM" : "AM";
  const h12 = hours % 12 === 0 ? 12 : hours % 12;
  if (minutes === 0) return `${h12} ${ampm}`;
  return `${h12}:${String(minutes).padStart(2, "0")} ${ampm}`;
}

/**
 * Checks whether a time string represents an Instant / Emergency booking.
 */
export function isInstantTimeLabel(timeStr) {
  return typeof timeStr === "string" && /\b(instant|emergency)\b/i.test(timeStr);
}

/**
 * Parses a booking's date and time strictly in IST (+05:30).
 * Prefers `booking.scheduledAt` when provided as a valid Date on new records.
 */
export function parseBookingDateTimeIST(dateStr, timeStr, fallbackScheduledAt = null) {
  if (fallbackScheduledAt) {
    const s = fallbackScheduledAt instanceof Date ? fallbackScheduledAt : new Date(fallbackScheduledAt);
    if (!Number.isNaN(s.getTime())) return s;
  }

  const dayStr = parseDateToISTDay(dateStr);
  if (!dayStr || dayStr === "invalid") return null;

  if (isInstantTimeLabel(timeStr)) {
    return null; // Caller should use booking.createdAt for instant bookings
  }

  const parsedTime = parseTimeStr(timeStr);
  if (!parsedTime) return null;

  const hh = String(parsedTime.hours).padStart(2, "0");
  const mm = String(parsedTime.minutes).padStart(2, "0");
  const dt = new Date(`${dayStr}T${hh}:${mm}:00+05:30`);
  return Number.isNaN(dt.getTime()) ? null : dt;
}

/**
 * Normalizes a booking date & time input into canonical IST fields and a unique slotKey.
 * Returns null if invalid.
 */
export function normalizeBookingSlot(dateStr, timeStr, now = new Date()) {
  if (typeof timeStr !== "string" || !timeStr.trim()) return null;

  if (isInstantTimeLabel(timeStr)) {
    const todayIST = getISTDateStr(now);
    const instantDate = new Date(now.getTime());
    return {
      date: todayIST,
      time: timeStr.trim().slice(0, 60),
      slotKey: `${todayIST}|INSTANT`,
      scheduledAt: instantDate,
      isInstant: true,
    };
  }

  const dayStr = parseDateToISTDay(dateStr);
  if (!dayStr || dayStr === "invalid") return null;

  const parsedTime = parseTimeStr(timeStr);
  if (!parsedTime) return null;

  const hh = String(parsedTime.hours).padStart(2, "0");
  const mm = String(parsedTime.minutes).padStart(2, "0");
  const scheduledAt = new Date(`${dayStr}T${hh}:${mm}:00+05:30`);
  if (Number.isNaN(scheduledAt.getTime())) return null;

  return {
    date: dayStr,
    time: formatTimeSlot(parsedTime.hours, parsedTime.minutes),
    slotKey: `${dayStr}|${hh}:${mm}`,
    scheduledAt,
    isInstant: false,
  };
}

/**
 * Computes the IST-adjusted current hour/minute (0..23, 0..59) for accurate local comparisons.
 */
export function getISTClock(date = new Date()) {
  const shifted = new Date(date.getTime() + IST_OFFSET_MS);
  return {
    dateStr: formatYMD(shifted.getUTCFullYear(), shifted.getUTCMonth() + 1, shifted.getUTCDate()),
    hours: shifted.getUTCHours(),
    minutes: shifted.getUTCMinutes(),
  };
}
