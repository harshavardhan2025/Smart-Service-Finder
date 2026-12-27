import Booking from "../models/Booking.js";
import Worker from "../models/Worker.js";
import Transaction from "../models/Transaction.js";
import User from "../models/User.js";
import Offer from "../models/Offer.js";
import ActivityLog from "../models/ActivityLog.js";
import Notification from "../models/Notification.js";
import { haversineKm, isValidCoords } from "../utils/geoUtils.js";
import {
  getISTDateStr,
  addDaysToISTDateStr,
  parseDateToISTDay,
  parseLegacyExpiryDate,
  parseBookingDateTimeIST,
  normalizeBookingSlot,
  isInstantTimeLabel,
  isOfferOrPlanActive,
} from "../utils/dateUtils.js";
import {
  isHexObjectId,
  escapeRegex,
  parseMoney,
  cleanStr,
  computeOfferDiscount,
  clampPagination,
} from "../utils/commonUtils.js";

const ACTIVE_SLOT_STATUSES = [
  "Pending",
  "Upcoming",
  "Accepted",
  "On the Way",
  "Started",
  "Cancellation Pending",
];

const WORKER_TRANSITIONS = {
  Pending: new Set(["Accepted", "Rejected"]),
  Upcoming: new Set(["Accepted", "Rejected"]),
  Accepted: new Set(["On the Way", "Started"]),
  "On the Way": new Set(["Started"]),
  Started: new Set(["Completed"]),
};

const ADMIN_ALLOWED_PATCH_STATUSES = new Set([
  "Pending",
  "Upcoming",
  "Accepted",
  "On the Way",
  "Started",
  "Completed",
  "Rejected",
  "Cancelled",
]);

function isBookingPaidForRefund(booking) {
  // Legacy records lack paymentStatus — keep them refundable for backward compatibility.
  return booking?.paymentStatus !== "Unpaid";
}

function computeDistanceFee(distanceKm) {
  if (!Number.isFinite(distanceKm) || distanceKm <= 5) return 0;
  if (distanceKm > 33) return 350;
  if (distanceKm > 25) return 220;
  if (distanceKm > 13) return 120;
  return 50;
}

async function resolveWorkerForUser(user) {
  if (!user) return null;
  if (user.workerProfileId && isHexObjectId(String(user.workerProfileId))) {
    const byProfile = await Worker.findById(user.workerProfileId).lean();
    if (byProfile) return byProfile;
  }
  if (user.email) {
    return Worker.findOne({ email: new RegExp(`^${escapeRegex(user.email)}$`, "i") }).lean();
  }
  return null;
}

async function resolveWorkerUser(worker) {
  if (!worker) return null;
  const orConditions = [{ workerProfileId: worker._id }];
  if (worker.email) {
    orConditions.push({ email: new RegExp(`^${escapeRegex(worker.email)}$`, "i") });
  }
  return User.findOne({ $or: orConditions }).select("_id email name").lean();
}

async function safeNotify(payload) {
  if (payload.role !== "admin" && (!payload.user_id || String(payload.user_id).trim() === "")) {
    return; // Never accidentally broadcast a private notification to every user
  }
  try {
    await Notification.create(payload);
  } catch (err) {
    console.warn("[Booking Notify] Failed:", err.message);
  }
}

async function safeLogActivity(payload) {
  try {
    await ActivityLog.create(payload);
  } catch (err) {
    console.warn("[Booking ActivityLog] Failed:", err.message);
  }
}

function isInstantBooking(booking) {
  if (isInstantTimeLabel(booking?.time)) return true;
  if (!booking?.createdAt) return false;
  const createdTime = new Date(booking.createdAt);
  if (Number.isNaN(createdTime.getTime())) return false;
  const scheduledDateTime = parseBookingDateTimeIST(booking.date, booking.time, booking.scheduledAt);
  if (scheduledDateTime && !Number.isNaN(scheduledDateTime.getTime())) {
    const timeGapMinutes = (scheduledDateTime.getTime() - createdTime.getTime()) / 60000;
    if (timeGapMinutes >= -15 && timeGapMinutes <= 60) {
      return true;
    }
  }
  return false;
}

function validateCancellationTime(booking, actor = "customer") {
  const now = new Date();
  const isInstant = isInstantBooking(booking);

  if (isInstant) {
    if (!booking.createdAt) {
      return {
        allowed: false,
        error: "Unable to verify creation timestamp for instant booking. Please request admin assistance.",
      };
    }
    const createdTime = new Date(booking.createdAt);
    if (Number.isNaN(createdTime.getTime())) {
      return {
        allowed: false,
        error: "Invalid booking timestamp. Please request admin assistance.",
      };
    }
    const elapsedMinutes = (now.getTime() - createdTime.getTime()) / 60000;
    // Allow workers to reject pending instant jobs within the 20m acceptance window; customers have 5m
    const limitMinutes = actor === "worker" && ["Pending", "Upcoming"].includes(booking.status) ? 20 : 5;
    if (elapsedMinutes < 0 || elapsedMinutes > limitMinutes) {
      return {
        allowed: false,
        error: `Instant orders can only be cancelled or rejected within ${limitMinutes} minutes of booking creation.`,
      };
    }
    return { allowed: true };
  }

  const scheduledDateTime = parseBookingDateTimeIST(booking.date, booking.time, booking.scheduledAt);
  if (!scheduledDateTime || Number.isNaN(scheduledDateTime.getTime())) {
    // Fail closed for unparseable scheduled times unless actor is admin
    if (actor === "admin") return { allowed: true };
    return {
      allowed: false,
      error: "Booking schedule could not be verified automatically. Please contact support for cancellation.",
    };
  }

  const minutesBeforeScheduled = (scheduledDateTime.getTime() - now.getTime()) / 60000;
  if (minutesBeforeScheduled < 60) {
    return {
      allowed: false,
      error: "Scheduled orders can only be cancelled or rejected at least 1 hour prior to the scheduled service time.",
    };
  }
  return { allowed: true };
}

function hasActiveUserSubscription(userDoc, now = new Date()) {
  if (!userDoc || !Array.isArray(userDoc.subscriptions)) return false;
  return userDoc.subscriptions.some((sub) => {
    if (!sub || String(sub.status || "").trim().toLowerCase() !== "active") return false;
    const exp = parseLegacyExpiryDate(sub.expiryDate ?? sub.endDate);
    // Treat missing legacy expiry as active only if status is Active; valid dates must be in the future
    return exp === null || exp.getTime() > now.getTime();
  });
}

async function checkSlotConflict(workerId, normalizedSlot, excludeBookingId = null) {
  const activeQuery = {
    worker_id: workerId,
    status: { $in: ACTIVE_SLOT_STATUSES },
    ...(excludeBookingId ? { _id: { $ne: excludeBookingId } } : {}),
  };

  if (normalizedSlot.isInstant) {
    const existingActive = await Booking.find(activeQuery)
      .select("_id date time scheduledAt createdAt status")
      .lean();
    const nowMs = normalizedSlot.scheduledAt.getTime();
    for (const b of existingActive) {
      if (isInstantTimeLabel(b.time)) {
        const bDay = parseDateToISTDay(b.date);
        if (bDay === normalizedSlot.date) return true;
      }
      const bSched = parseBookingDateTimeIST(b.date, b.time, b.scheduledAt);
      if (bSched) {
        const diffMin = (bSched.getTime() - nowMs) / 60000;
        if (diffMin >= -15 && diffMin <= 60) return true;
      }
    }
    return false;
  }

  // Exact canonical slotKey match (new bookings) OR overlapping legacy date+time (±59 min)
  const exactKeyMatch = await Booking.findOne({
    ...activeQuery,
    slotKey: normalizedSlot.slotKey,
  }).select("_id").lean();
  if (exactKeyMatch) return true;

  const sameDayBookings = await Booking.find({
    ...activeQuery,
    date: normalizedSlot.date,
  }).select("_id date time scheduledAt createdAt").lean();

  const targetMs = normalizedSlot.scheduledAt.getTime();
  for (const b of sameDayBookings) {
    const bNorm = normalizeBookingSlot(b.date, b.time, b.createdAt ? new Date(b.createdAt) : new Date());
    if (bNorm && bNorm.slotKey === normalizedSlot.slotKey) return true;
    const bSched = isInstantTimeLabel(b.time)
      ? (b.scheduledAt ? new Date(b.scheduledAt) : (b.createdAt ? new Date(b.createdAt) : null))
      : parseBookingDateTimeIST(b.date, b.time, b.scheduledAt);
    if (bSched && !Number.isNaN(bSched.getTime())) {
      if (Math.abs(bSched.getTime() - targetMs) < 60 * 60 * 1000) return true;
    }
  }
  return false;
}

/**
 * Sanitized worker slot availability endpoint (no customer PII!).
 */
export const getWorkerAvailability = async (req, res) => {
  try {
    const workerId = typeof req.query.worker_id === "string" ? req.query.worker_id.trim() : "";
    if (!workerId || !isHexObjectId(workerId)) {
      return res.status(400).json({ error: "Valid worker_id is required." });
    }
    const filter = {
      worker_id: workerId,
      status: { $in: ACTIVE_SLOT_STATUSES },
    };
    if (typeof req.query.date === "string" && req.query.date.trim()) {
      const normalizedDate = parseDateToISTDay(req.query.date);
      if (normalizedDate && normalizedDate !== "invalid") {
        filter.date = normalizedDate;
      }
    }
    const slots = await Booking.find(filter)
      .select("date time status slotKey scheduledAt")
      .limit(200)
      .lean();
    return res.status(200).json(slots);
  } catch (error) {
    console.error("[getWorkerAvailability] Error:", error.message);
    return res.status(500).json({ error: "Failed to check availability." });
  }
};

export const createBooking = async (req, res) => {
  let debitedAmount = 0;
  let debitedUserId = null;

  try {
    const customerId = req.user._id.toString();
    const customerName = req.user.name || "Active Client";

    const idempotencyKey = cleanStr(req.headers["idempotency-key"] || req.body.idempotencyKey, 120) || undefined;
    if (idempotencyKey) {
      const existing = await Booking.findOne({ idempotencyKey }).lean();
      if (existing) {
        if (existing.customer_id !== customerId && req.user.role !== "admin") {
          return res.status(409).json({ success: false, error: "Idempotency key already used." });
        }
        return res.status(200).json({ success: true, booking: existing, duplicate: true });
      }
    }

    const workerId = typeof req.body.worker_id === "string" ? req.body.worker_id.trim() : "";
    const rawDate = typeof req.body.date === "string" ? req.body.date.trim() : "";
    const rawTime = typeof req.body.time === "string" ? req.body.time.trim() : "";
    const rawAddress = cleanStr(req.body.address, 400);
    const couponCode = cleanStr(req.body.couponCode, 40).toUpperCase();
    const isEmergency = Boolean(req.body.isEmergency) || isInstantTimeLabel(rawTime);
    const paymentMethod = cleanStr(req.body.paymentMethod, 40) || "Wallet";

    if (!workerId || !isHexObjectId(workerId)) {
      return res.status(400).json({ success: false, error: "A valid worker_id is required." });
    }
    if (!rawTime) {
      return res.status(400).json({ success: false, error: "Booking time slot is required." });
    }
    if (paymentMethod !== "Wallet") {
      return res.status(400).json({
        success: false,
        error: "Direct online UPI/Card payment verification is not enabled yet. Please pay securely with your Workzy Wallet balance.",
      });
    }

    // 1. Validate Worker existence, Active status & prevent self-booking
    const worker = await Worker.findById(workerId).lean();
    if (!worker) {
      return res.status(404).json({ success: false, error: "Selected professional was not found." });
    }
    if (typeof worker.status === "string" && worker.status.trim().toLowerCase() !== "active") {
      return res.status(400).json({ success: false, error: "This professional is currently unavailable for new bookings." });
    }
    if (
      (req.user.workerProfileId && req.user.workerProfileId.toString() === worker._id.toString()) ||
      (worker.email && req.user.email && worker.email.toLowerCase() === req.user.email.toLowerCase())
    ) {
      return res.status(400).json({ success: false, error: "You cannot book your own service profile." });
    }

    // 2. Validate & normalize date/time strictly in IST (+05:30)
    const now = new Date();
    const normalizedSlot = normalizeBookingSlot(rawDate, rawTime, now);
    if (!normalizedSlot) {
      return res.status(400).json({ success: false, error: "Invalid booking date or time slot format." });
    }

    const todayIST = getISTDateStr(now);
    const maxDateIST = addDaysToISTDateStr(todayIST, 9);

    if (!normalizedSlot.isInstant) {
      if (normalizedSlot.date < todayIST) {
        return res.status(400).json({ success: false, error: "Cannot book a date in the past." });
      }
      if (maxDateIST && normalizedSlot.date > maxDateIST) {
        return res.status(400).json({
          success: false,
          error: "Advance service scheduling is strictly limited to 9 days into the future.",
        });
      }
      if (normalizedSlot.scheduledAt.getTime() <= now.getTime()) {
        return res.status(400).json({
          success: false,
          error: "Selected time slot has already passed. Please choose an upcoming time slot.",
        });
      }
    }

    // 3. Check double-booking / overlap conflict BEFORE charging wallet
    const hasConflict = await checkSlotConflict(workerId, normalizedSlot);
    if (hasConflict) {
      return res.status(409).json({
        success: false,
        error: "This worker is already booked for the selected date and time slot. Please choose a different time or another professional.",
      });
    }

    // 4. Authoritative server-side pricing (NEVER trust client price/discount/originalPrice!)
    const basePrice = parseMoney(worker.price);
    if (!Number.isFinite(basePrice) || basePrice <= 0) {
      return res.status(500).json({ success: false, error: "Invalid worker pricing configuration." });
    }

    let distanceKm = 0;
    const uLat = req.body.userLat !== undefined ? Number(req.body.userLat) : NaN;
    const uLng = req.body.userLng !== undefined ? Number(req.body.userLng) : NaN;
    if (isValidCoords(uLat, uLng) && isValidCoords(worker.lat, worker.lon)) {
      const d = haversineKm(uLat, uLng, worker.lat, worker.lon);
      if (d !== null) distanceKm = d;
    }
    const distanceFee = computeDistanceFee(distanceKm);
    const emergencyFee = isEmergency ? 150 : 0;
    const rawSubTotal = Math.round((basePrice + distanceFee + emergencyFee) * 100) / 100;

    // Subscription benefit verified from DB (waives basePrice only if user truly has an active subscription)
    const userDoc = await User.findById(req.user._id).select("walletBalance subscriptions city").lean();
    if (!userDoc) {
      return res.status(401).json({ success: false, error: "User account not found." });
    }
    const planDiscount = hasActiveUserSubscription(userDoc, now) ? basePrice : 0;
    const payableAfterPlan = Math.max(0, Math.round((rawSubTotal - planDiscount) * 100) / 100);

    // Server-side coupon validation (single coupon, applied ONLY to remaining payable amount — no double-dipping!)
    let discountAmount = 0;
    let appliedCode = "";
    if (couponCode) {
      const offer = await Offer.findOne({ code: new RegExp(`^${escapeRegex(couponCode)}$`, "i") }).lean();
      if (!offer || !isOfferOrPlanActive(offer, todayIST)) {
        return res.status(400).json({ success: false, error: `Coupon "${couponCode}" is invalid or expired.` });
      }
      const calc = computeOfferDiscount(offer, payableAfterPlan, {
        service: worker.service,
        city: userDoc.city || worker.city,
      });
      if (!calc.valid) {
        return res.status(400).json({ success: false, error: calc.reason });
      }
      if (typeof offer.limitPerUser === "number" && offer.limitPerUser > 0) {
        const usedCount = await Booking.countDocuments({
          customer_id: customerId,
          couponCode: new RegExp(`^${escapeRegex(offer.code)}$`, "i"),
          status: { $nin: ["Cancelled", "Rejected"] },
        });
        if (usedCount >= offer.limitPerUser) {
          return res.status(400).json({
            success: false,
            error: `Coupon "${offer.code}" usage limit (${offer.limitPerUser}) has been reached for your account.`,
          });
        }
      }
      discountAmount = calc.discountAmount;
      appliedCode = offer.code;
    }

    const finalPrice = Math.max(0, Math.round((payableAfterPlan - discountAmount) * 100) / 100);
    const totalDiscountRecorded = Math.round((planDiscount + discountAmount) * 100) / 100;

    // 5. Atomic wallet debit (only if finalPrice > 0)
    let updatedBalance = typeof userDoc.walletBalance === "number" ? userDoc.walletBalance : 0;
    if (finalPrice > 0) {
      const debited = await User.findOneAndUpdate(
        { _id: req.user._id, walletBalance: { $type: "number", $gte: finalPrice } },
        { $inc: { walletBalance: -finalPrice } },
        { returnDocument: "after" }
      ).select("walletBalance");

      if (!debited) {
        return res.status(400).json({
          success: false,
          error: `Insufficient wallet balance. Required: ₹${finalPrice}, Available: ₹${updatedBalance}.`,
        });
      }
      debitedAmount = finalPrice;
      debitedUserId = req.user._id;
      updatedBalance = debited.walletBalance;
    }

    // 6. Create booking atomically with explicit allowlist (force status: "Pending")
    const finalAddress =
      !rawAddress || rawAddress === "Pending Dispatch Location" || rawAddress === "Kakinada Main Road, 533001"
        ? `${worker.location || "Central Area"}, ${worker.city || "Kakinada"}`
        : rawAddress;

    const booking = await Booking.create({
      customer_id: customerId,
      customer_name: customerName,
      worker_id: worker._id.toString(),
      date: normalizedSlot.date,
      time: normalizedSlot.time,
      slotKey: normalizedSlot.slotKey,
      scheduledAt: normalizedSlot.scheduledAt,
      service: worker.service,
      price: finalPrice,
      originalPrice: rawSubTotal,
      couponCode: appliedCode,
      discountAmount: totalDiscountRecorded,
      address: finalAddress,
      status: "Pending",
      paymentStatus: "Paid",
      paymentMethod: "Wallet",
      refunded: false,
      escrowReleased: false,
      rescheduleCount: 0,
      idempotencyKey,
    });

    // Once booking is committed, clear rollback marker
    debitedAmount = 0;
    debitedUserId = null;

    // 7. Record authoritative Transaction ledger entry
    if (finalPrice > 0) {
      await Transaction.create({
        customer: customerName,
        customer_id: customerId,
        worker: worker.name,
        worker_id: worker._id.toString(),
        booking_id: booking._id.toString(),
        service: booking.service,
        amount: finalPrice,
        status: "Paid",
        method: "Wallet",
      }).catch((err) => console.error("[createBooking] Transaction log failed:", err.message));
    }

    // 8. Non-blocking ActivityLog & Notifications
    await safeLogActivity({
      user_id: customerId,
      email: req.user.email || "",
      role: "user",
      action: "BOOKING_CREATED",
      device: cleanStr(req.headers["user-agent"] || "Generic Web Client", 250),
      ip: req.ip || "unknown",
      city: userDoc.city || worker.city || "Unknown",
    });

    await safeNotify({
      role: "user",
      user_id: customerId,
      title: "📅 Booking Request Submitted",
      message: `Your booking request for ${booking.service} on ${booking.date} at ${booking.time} has been submitted and is pending acceptance.`,
      type: "success",
      is_read: false,
    });

    const workerUser = await resolveWorkerUser(worker);
    if (workerUser) {
      await safeNotify({
        role: "worker",
        user_id: workerUser._id.toString(),
        title: "📅 New Job Request",
        message: `You have a new booking request for ${booking.service} from ${customerName} on ${booking.date} at ${booking.time}.`,
        type: "info",
        is_read: false,
      });
    }

    return res.status(201).json({ success: true, booking, walletBalance: updatedBalance });
  } catch (error) {
    // Compensate-refund wallet debit if booking insert failed (e.g., E11000 slot race!)
    if (debitedAmount > 0 && debitedUserId) {
      await User.findByIdAndUpdate(debitedUserId, { $inc: { walletBalance: debitedAmount } }).catch((err) =>
        console.error("[createBooking] CRITICAL compensation refund failed:", err.message)
      );
    }
    if (error?.code === 11000) {
      return res.status(409).json({
        success: false,
        error: "This worker was just booked for that slot. Please choose another time.",
      });
    }
    console.error("[createBooking] Error:", error.message);
    return res.status(500).json({ success: false, error: "Failed to create booking. Please try again." });
  }
};

export const getBookings = async (req, res) => {
  try {
    const { limit, skip } = clampPagination(req.query.page, req.query.limit, 200, 500);
    const isAdmin = req.user?.role === "admin";
    const uid = req.user._id.toString();
    let filter = {};

    if (isAdmin) {
      if (typeof req.query.customer_id === "string" && req.query.customer_id.trim()) {
        filter.customer_id = req.query.customer_id.trim();
      }
      if (typeof req.query.worker_id === "string" && req.query.worker_id.trim()) {
        filter.worker_id = req.query.worker_id.trim();
      }
    } else {
      const ownedWorker = (req.user.role === "worker" || req.user.isWorker === true)
        ? await resolveWorkerForUser(req.user)
        : null;
      const ownedWorkerId = ownedWorker ? ownedWorker._id.toString() : null;

      const reqCustId = typeof req.query.customer_id === "string" ? req.query.customer_id.trim() : "";
      const reqWorkerId = typeof req.query.worker_id === "string" ? req.query.worker_id.trim() : "";

      if (reqWorkerId) {
        if (ownedWorkerId && reqWorkerId === ownedWorkerId) {
          filter.worker_id = ownedWorkerId;
        } else {
          return res.status(403).json({ error: "Access denied. Use /api/bookings/availability for slot checks." });
        }
      } else if (reqCustId) {
        if (reqCustId === uid) {
          filter.customer_id = uid;
        } else {
          return res.status(403).json({ error: "Access denied." });
        }
      } else {
        const orConds = [{ customer_id: uid }];
        if (ownedWorkerId) orConds.push({ worker_id: ownedWorkerId });
        filter = { $or: orConds };
      }
    }

    const bookings = await Booking.find(filter)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean();

    // Filter strictly to valid 24-hex ObjectIds so one legacy string ID never crashes $in!
    const workerIds = [...new Set(bookings.map((b) => String(b.worker_id || "")).filter(isHexObjectId))];
    const customerIds = [...new Set(bookings.map((b) => String(b.customer_id || "")).filter(isHexObjectId))];

    const [workers, customers] = await Promise.all([
      workerIds.length > 0 ? Worker.find({ _id: { $in: workerIds } }).select("_id name").lean() : [],
      customerIds.length > 0
        ? User.find({ _id: { $in: customerIds } })
            .select(isAdmin ? "_id email phone city walletBalance" : "_id phone city email")
            .lean()
        : [],
    ]);

    const workerMap = new Map(workers.map((w) => [w._id.toString(), w]));
    const customerMap = new Map(customers.map((c) => [c._id.toString(), c]));

    const populatedBookings = bookings.map((b) => {
      const w = b.worker_id ? workerMap.get(String(b.worker_id)) : null;
      if (w) {
        b.workerName = w.name;
        b.worker_name = w.name;
      }
      const c = b.customer_id ? customerMap.get(String(b.customer_id)) : null;
      if (c) {
        b.customerCity = c.city;
        if (isAdmin) {
          b.customerEmail = c.email;
          b.customerPhone = c.phone;
          b.customerWallet = c.walletBalance;
        } else if (String(b.customer_id) === uid) {
          b.customerEmail = c.email;
          b.customerPhone = c.phone;
        } else {
          // Assigned worker sees phone/city for dispatch, never customer wallet or email
          b.customerPhone = c.phone;
        }
      }
      return b;
    });

    return res.status(200).json(populatedBookings);
  } catch (error) {
    console.error("[getBookings] Error:", error.message);
    return res.status(500).json({ error: "Failed to load bookings." });
  }
};

export const updateBookingStatus = async (req, res) => {
  try {
    if (!isHexObjectId(req.params.id)) {
      return res.status(400).json({ error: "Invalid booking ID." });
    }
    const newStatus = cleanStr(req.body.status, 40);
    const rejectReason = cleanStr(req.body.rejectReason, 300);

    if (!newStatus) {
      return res.status(400).json({ error: "Status is required." });
    }

    const existing = await Booking.findById(req.params.id).lean();
    if (!existing) {
      return res.status(404).json({ error: "Booking not found" });
    }

    const isAdmin = req.user.role === "admin";
    const ownedWorker = !isAdmin ? await resolveWorkerForUser(req.user) : null;
    const isAssignedWorker = Boolean(ownedWorker && existing.worker_id === ownedWorker._id.toString());

    if (!isAdmin && !isAssignedWorker) {
      return res.status(403).json({
        error: "Access denied. Customers must use /cancel or /reschedule endpoints.",
      });
    }

    // Validate role-based transition
    if (isAdmin) {
      if (!ADMIN_ALLOWED_PATCH_STATUSES.has(newStatus)) {
        return res.status(400).json({ error: `Status "${newStatus}" cannot be set directly.` });
      }
      if (["Paid Out", "Escrow Declined", "Refund Declined"].includes(newStatus)) {
        return res.status(400).json({ error: "Use dedicated escrow/refund endpoints for financial transitions." });
      }
    } else {
      const allowedNext = WORKER_TRANSITIONS[existing.status];
      if (!allowedNext || !allowedNext.has(newStatus)) {
        return res.status(400).json({
          error: `Cannot transition booking from "${existing.status}" to "${newStatus}".`,
        });
      }
      if (newStatus === "Rejected") {
        const check = validateCancellationTime(existing, "worker");
        if (!check.allowed) {
          return res.status(400).json({ error: check.error });
        }
      }
    }

    const isRefundTransition = newStatus === "Cancelled" || newStatus === "Rejected";
    const now = new Date();
    const setFields = { status: newStatus };
    if (newStatus === "Accepted") setFields.acceptedAt = now;
    if (newStatus === "Started") setFields.startedAt = now;
    if (newStatus === "Completed") setFields.completedAt = now;
    if (rejectReason && newStatus === "Rejected") setFields.rejectReason = rejectReason;
    if (isRefundTransition) {
      setFields.refunded = true;
      setFields.refundedAt = now;
      setFields.refundProcessedBy = req.user._id.toString();
    }

    const atomicFilter = {
      _id: req.params.id,
      status: existing.status,
      ...(isRefundTransition ? { refunded: { $ne: true } } : {}),
    };

    const updated = await Booking.findOneAndUpdate(
      atomicFilter,
      { $set: setFields },
      { returnDocument: "after" }
    );

    if (!updated) {
      return res.status(409).json({
        error: "Booking state changed concurrently or was already refunded. Please refresh and try again.",
      });
    }

    // Perform atomic refund strictly once when transitioning to Cancelled / Rejected
    let refundedAmount = 0;
    if (isRefundTransition && isBookingPaidForRefund(existing)) {
      const parsedPrice = parseMoney(existing.price);
      if (Number.isFinite(parsedPrice) && parsedPrice > 0 && isHexObjectId(existing.customer_id)) {
        const customer = await User.findOneAndUpdate(
          { _id: existing.customer_id },
          [
            {
              $set: {
                walletBalance: {
                  $round: [
                    {
                      $add: [
                        { $convert: { input: "$walletBalance", to: "double", onError: 0, onNull: 0 } },
                        parsedPrice,
                      ],
                    },
                    2,
                  ],
                },
              },
            },
          ],
          { returnDocument: "after", updatePipeline: true }
        ).select("name");

        if (customer) {
          refundedAmount = parsedPrice;
          await Transaction.create({
            customer: customer.name || updated.customer_name,
            customer_id: existing.customer_id,
            worker: "Workzy Refunds",
            booking_id: updated._id.toString(),
            service: `Refund: ${updated.service} (${newStatus})`,
            amount: parsedPrice,
            status: "Refunded",
            method: "Wallet Topup",
          }).catch((err) => console.error("[updateBookingStatus] Refund txn failed:", err.message));
        }
      }
    }

    await safeLogActivity({
      user_id: req.user._id.toString(),
      email: req.user.email || "",
      role: req.user.role,
      action: newStatus === "Cancelled" ? "BOOKING_CANCELLED" : "BOOKING_STATUS_UPDATED",
      device: cleanStr(req.headers["user-agent"] || "Generic Web Client", 250),
      ip: req.ip || "unknown",
      city: req.user.city || "Unknown",
    });

    if (updated.customer_id) {
      let customerMsg = `Your booking for ${updated.service} has been updated to: ${newStatus}.`;
      if (isRefundTransition) {
        customerMsg = refundedAmount > 0
          ? `Your booking for ${updated.service} was ${newStatus.toLowerCase()}. A refund of ₹${refundedAmount} has been credited to your wallet.`
          : `Your booking for ${updated.service} was ${newStatus.toLowerCase()}.`;
      }
      await safeNotify({
        role: "user",
        user_id: updated.customer_id,
        title: `Booking ${newStatus}`,
        message: customerMsg,
        type: isRefundTransition ? "warning" : "info",
        is_read: false,
      });
    }

    return res.status(200).json({ success: true, booking: updated, refundedAmount });
  } catch (error) {
    console.error("[updateBookingStatus] Error:", error.message);
    return res.status(500).json({ error: "Failed to update booking status." });
  }
};

export const releaseEscrow = async (req, res) => {
  try {
    if (!isHexObjectId(req.params.id)) {
      return res.status(400).json({ error: "Invalid booking ID." });
    }
    const existing = await Booking.findById(req.params.id).lean();
    if (!existing) return res.status(404).json({ error: "Booking not found" });

    if (existing.status !== "Completed" || existing.escrowReleased === true) {
      return res.status(400).json({
        error: `Escrow can only be released once for Completed bookings (current status: ${existing.status}).`,
      });
    }

    const payoutAmount = parseMoney(existing.price);
    if (!Number.isFinite(payoutAmount) || payoutAmount <= 0) {
      return res.status(400).json({ error: "Invalid booking payout amount." });
    }
    if (!isHexObjectId(existing.worker_id)) {
      return res.status(400).json({ error: "Booking has invalid worker_id." });
    }

    const workerExists = await Worker.findById(existing.worker_id).lean();
    if (!workerExists) {
      return res.status(404).json({ error: "Assigned worker profile no longer exists." });
    }

    const adminActor = req.user?._id?.toString() || "admin";
    const claimed = await Booking.findOneAndUpdate(
      { _id: req.params.id, status: "Completed", escrowReleased: { $ne: true } },
      {
        $set: {
          status: "Paid Out",
          escrowReleased: true,
          escrowReleasedAt: new Date(),
          escrowReleasedBy: adminActor,
        },
      },
      { returnDocument: "after" }
    );

    if (!claimed) {
      return res.status(409).json({ error: "Escrow was already released or booking status changed." });
    }

    // Atomically credit Worker.walletBalance (preserves legacy string coercion safety!)
    let updatedWorker;
    try {
      updatedWorker = await Worker.findOneAndUpdate(
        { _id: existing.worker_id },
        [
          {
            $set: {
              walletBalance: {
                $round: [
                  {
                    $add: [
                      { $convert: { input: "$walletBalance", to: "double", onError: 0, onNull: 0 } },
                      payoutAmount,
                    ],
                  },
                  2,
                ],
              },
            },
          },
        ],
        { returnDocument: "after", updatePipeline: true }
      );
      if (!updatedWorker) throw new Error("Worker disappeared during payout");
    } catch (payoutErr) {
      // Revert escrow claim so funds/status never desync
      await Booking.findByIdAndUpdate(req.params.id, {
        $set: { status: "Completed", escrowReleased: false },
        $unset: { escrowReleasedAt: "", escrowReleasedBy: "" },
      }).catch(() => {});
      throw payoutErr;
    }

    await Transaction.create({
      customer: claimed.customer_name,
      customer_id: isHexObjectId(claimed.customer_id) ? claimed.customer_id : undefined,
      worker: updatedWorker.name,
      worker_id: updatedWorker._id.toString(),
      booking_id: claimed._id.toString(),
      service: claimed.service,
      amount: payoutAmount,
      status: "Paid Out",
      method: "Escrow Release",
    }).catch((err) => console.error("[releaseEscrow] Transaction log failed:", err.message));

    if (claimed.customer_id) {
      await safeNotify({
        role: "user",
        user_id: claimed.customer_id,
        title: "Escrow Released",
        message: `Your payment of ₹${payoutAmount} for ${claimed.service} has been released to ${updatedWorker.name}.`,
        type: "success",
        is_read: false,
      });
    }

    const workerUser = await resolveWorkerUser(updatedWorker);
    if (workerUser) {
      await safeNotify({
        role: "worker",
        user_id: workerUser._id.toString(),
        title: "💰 Payout Credited!",
        message: `₹${payoutAmount} escrow payout for ${claimed.service} has been credited to your worker wallet.`,
        type: "success",
        is_read: false,
      });
    }

    return res.status(200).json({ success: true, booking: claimed, payoutAmount });
  } catch (error) {
    console.error("[releaseEscrow] Error:", error.message);
    return res.status(500).json({ error: "Failed to release escrow." });
  }
};

export const declineEscrow = async (req, res) => {
  try {
    if (!isHexObjectId(req.params.id)) {
      return res.status(400).json({ error: "Invalid booking ID." });
    }
    const reason = cleanStr(req.body.reason, 300) || "Declined by admin";
    const booking = await Booking.findOneAndUpdate(
      { _id: req.params.id, status: "Completed", escrowReleased: { $ne: true } },
      { $set: { status: "Escrow Declined", declineReason: reason } },
      { returnDocument: "after" }
    );

    if (!booking) {
      const existing = await Booking.findById(req.params.id).lean();
      if (!existing) return res.status(404).json({ error: "Booking not found" });
      return res.status(400).json({ error: `Cannot decline escrow for booking in status "${existing.status}".` });
    }

    const amount = parseMoney(booking.price);
    const worker = isHexObjectId(booking.worker_id) ? await Worker.findById(booking.worker_id).lean() : null;

    await Transaction.create({
      customer: booking.customer_name,
      customer_id: isHexObjectId(booking.customer_id) ? booking.customer_id : undefined,
      worker: worker?.name || "Worker",
      worker_id: worker ? worker._id.toString() : undefined,
      booking_id: booking._id.toString(),
      service: `Escrow Declined: ${booking.service}`,
      amount: Number.isFinite(amount) && amount > 0 ? amount : 0,
      status: "Declined",
      method: "Escrow Hold",
    }).catch(() => {});

    if (booking.customer_id) {
      await safeNotify({
        role: "user",
        user_id: booking.customer_id,
        title: "Escrow Hold Review",
        message: `The payout for your ${booking.service} booking has been declined by admin. Reason: ${reason}`,
        type: "warning",
        is_read: false,
      });
    }

    if (worker) {
      const workerUser = await resolveWorkerUser(worker);
      if (workerUser) {
        await safeNotify({
          role: "worker",
          user_id: workerUser._id.toString(),
          title: "Escrow Payout Declined",
          message: `Escrow payout for ${booking.service} was declined by admin. Reason: ${reason}`,
          type: "warning",
          is_read: false,
        });
      }
    }

    return res.status(200).json({ success: true, booking });
  } catch (error) {
    console.error("[declineEscrow] Error:", error.message);
    return res.status(500).json({ error: "Failed to decline escrow." });
  }
};

export const cancelBooking = async (req, res) => {
  try {
    if (!isHexObjectId(req.params.id)) {
      return res.status(400).json({ error: "Invalid booking ID." });
    }
    const existing = await Booking.findById(req.params.id).lean();
    if (!existing) {
      return res.status(404).json({ error: "Booking not found" });
    }

    const isAdmin = req.user.role === "admin";
    const isOwner = existing.customer_id === req.user._id.toString();
    if (!isAdmin && !isOwner) {
      return res.status(403).json({ error: "Access denied. You can only cancel your own bookings." });
    }

    const cancellableStatuses = ["Pending", "Upcoming", "Accepted", "On the Way"];
    if (!cancellableStatuses.includes(existing.status)) {
      return res.status(400).json({
        error: `Booking in status "${existing.status}" cannot be cancelled.`,
      });
    }

    const timeCheck = validateCancellationTime(existing, isAdmin ? "admin" : "customer");
    if (!timeCheck.allowed) {
      return res.status(400).json({ error: timeCheck.error });
    }

    const reason = cleanStr(req.body.reason, 300) || "Cancelled by customer";
    const booking = await Booking.findOneAndUpdate(
      { _id: req.params.id, status: { $in: cancellableStatuses } },
      { $set: { status: "Cancellation Pending", cancelReason: reason } },
      { returnDocument: "after" }
    );

    if (!booking) {
      return res.status(409).json({ error: "Booking status changed concurrently. Please refresh." });
    }

    await safeNotify({
      role: "admin",
      user_id: "",
      title: "⚠️ Refund Approval Required",
      message: `${booking.customer_name} requested cancellation for ${booking.service} (₹${booking.price}). Reason: ${reason}`,
      type: "warning",
      is_read: false,
    });

    if (booking.customer_id) {
      await safeNotify({
        role: "user",
        user_id: booking.customer_id,
        title: "Cancellation Request Sent",
        message: `Your cancellation request for ${booking.service} is pending admin review.`,
        type: "info",
        is_read: false,
      });
    }

    if (isHexObjectId(booking.worker_id)) {
      const worker = await Worker.findById(booking.worker_id).lean();
      const workerUser = await resolveWorkerUser(worker);
      if (workerUser) {
        await safeNotify({
          role: "worker",
          user_id: workerUser._id.toString(),
          title: "⚠️ Booking Cancellation Requested",
          message: `${booking.customer_name} requested cancellation for ${booking.service} on ${booking.date}.`,
          type: "warning",
          is_read: false,
        });
      }
    }

    return res.status(200).json({ success: true, booking });
  } catch (error) {
    console.error("[cancelBooking] Error:", error.message);
    return res.status(500).json({ error: "Failed to request cancellation." });
  }
};

export const adminForceCancelBooking = async (req, res) => {
  try {
    if (!isHexObjectId(req.params.id)) {
      return res.status(400).json({ error: "Invalid booking ID." });
    }
    const existing = await Booking.findById(req.params.id).lean();
    if (!existing) {
      return res.status(404).json({ error: "Booking not found" });
    }
    if (existing.status !== "Started" || existing.refunded === true) {
      return res.status(400).json({ error: "Only active un-refunded 'Started' jobs can be force-cancelled." });
    }

    const startRefRaw = existing.startedAt || existing.updatedAt || existing.createdAt;
    const startRef = startRefRaw ? new Date(startRefRaw) : null;
    if (!startRef || Number.isNaN(startRef.getTime())) {
      return res.status(400).json({ error: "Cannot verify start timestamp for 24-hour overdue rule." });
    }

    const hoursSinceStart = (Date.now() - startRef.getTime()) / (1000 * 60 * 60);
    if (hoursSinceStart < 24) {
      return res.status(400).json({
        error: `Force cancellation requires the job to be stalled in 'Started' for at least 24 hours (${Math.floor(hoursSinceStart)}h elapsed).`,
      });
    }

    const reason = cleanStr(req.body.reason, 300) || "Force cancelled by admin (overdue >24h)";
    const claimed = await Booking.findOneAndUpdate(
      { _id: req.params.id, status: "Started", refunded: { $ne: true } },
      {
        $set: {
          status: "Cancelled",
          cancelReason: reason,
          refunded: true,
          refundedAt: new Date(),
          refundProcessedBy: req.user?._id?.toString() || "admin",
        },
      },
      { returnDocument: "after" }
    );
    if (!claimed) {
      return res.status(409).json({ error: "Booking state changed concurrently." });
    }

    let refundedAmount = 0;
    const parsedPrice = parseMoney(claimed.price);
    if (isBookingPaidForRefund(existing) && Number.isFinite(parsedPrice) && parsedPrice > 0 && isHexObjectId(claimed.customer_id)) {
      const customer = await User.findOneAndUpdate(
        { _id: claimed.customer_id },
        [
          {
            $set: {
              walletBalance: {
                $round: [
                  {
                    $add: [
                      { $convert: { input: "$walletBalance", to: "double", onError: 0, onNull: 0 } },
                      parsedPrice,
                    ],
                  },
                  2,
                ],
              },
            },
          },
        ],
        { returnDocument: "after", updatePipeline: true }
      ).select("name");

      if (customer) {
        refundedAmount = parsedPrice;
        await Transaction.create({
          customer: customer.name || claimed.customer_name,
          customer_id: claimed.customer_id,
          worker: "Workzy Refunds",
          booking_id: claimed._id.toString(),
          service: `Force-Cancel Refund: ${claimed.service}`,
          amount: parsedPrice,
          status: "Refunded",
          method: "Wallet Topup",
        }).catch(() => {});
      }
    }

    await safeLogActivity({
      user_id: req.user?._id?.toString() || "admin",
      email: req.user?.email || "admin",
      role: "admin",
      action: "BOOKING_CANCELLED",
      device: cleanStr(req.headers["user-agent"] || "Admin Panel", 250),
      ip: req.ip || "unknown",
      city: req.user?.city || "Admin",
    });

    if (claimed.customer_id) {
      await safeNotify({
        role: "user",
        user_id: claimed.customer_id,
        title: "⚠️ Booking Force Cancelled",
        message: refundedAmount > 0
          ? `Your overdue booking for ${claimed.service} (#${claimed._id.toString().slice(-6)}) was cancelled by admin and ₹${refundedAmount} was refunded.`
          : `Your overdue booking for ${claimed.service} (#${claimed._id.toString().slice(-6)}) was cancelled by admin.`,
        type: "warning",
        is_read: false,
      });
    }

    if (isHexObjectId(claimed.worker_id)) {
      const worker = await Worker.findById(claimed.worker_id).lean();
      const workerUser = await resolveWorkerUser(worker);
      if (workerUser) {
        await safeNotify({
          role: "worker",
          user_id: workerUser._id.toString(),
          title: "⚠️ Overdue Job Force Cancelled",
          message: `Job ${claimed.service} (#${claimed._id.toString().slice(-6)}) was force cancelled by admin after >24h stalled.`,
          type: "warning",
          is_read: false,
        });
      }
    }

    return res.status(200).json({ success: true, booking: claimed, refundedAmount });
  } catch (error) {
    console.error("[adminForceCancelBooking] Error:", error.message);
    return res.status(500).json({ error: "Failed to force-cancel booking." });
  }
};

export const getOverdueBookings = async (req, res) => {
  try {
    const oneDayAgo = new Date(Date.now() - 24 * 60 * 60 * 1000);
    const list = await Booking.find({
      status: "Started",
      $or: [
        { startedAt: { $lt: oneDayAgo } },
        { startedAt: { $exists: false }, updatedAt: { $lt: oneDayAgo } },
        { startedAt: { $exists: false }, updatedAt: { $exists: false }, createdAt: { $lt: oneDayAgo } },
      ],
    })
      .sort({ startedAt: 1, updatedAt: 1, createdAt: 1 })
      .limit(200)
      .lean();
    return res.status(200).json(list);
  } catch (error) {
    console.error("[getOverdueBookings] Error:", error.message);
    return res.status(500).json({ error: "Failed to load overdue bookings." });
  }
};

export const approveRefund = async (req, res) => {
  try {
    if (!isHexObjectId(req.params.id)) {
      return res.status(400).json({ error: "Invalid booking ID." });
    }
    const existing = await Booking.findById(req.params.id).lean();
    if (!existing) return res.status(404).json({ error: "Booking not found" });

    if (existing.status !== "Cancellation Pending" || existing.refunded === true) {
      return res.status(400).json({ error: "Booking is not awaiting refund approval." });
    }

    const refundAmount = parseMoney(existing.price);
    if (!Number.isFinite(refundAmount) || refundAmount <= 0) {
      return res.status(400).json({ error: "Invalid booking refund amount." });
    }
    if (!isHexObjectId(existing.customer_id)) {
      return res.status(400).json({ error: "Invalid customer_id on booking." });
    }

    const adminActor = req.user?._id?.toString() || "admin";
    const claimed = await Booking.findOneAndUpdate(
      {
        _id: req.params.id,
        status: "Cancellation Pending",
        refunded: { $ne: true },
        escrowReleased: { $ne: true },
      },
      {
        $set: {
          status: "Cancelled",
          refunded: true,
          refundedAt: new Date(),
          refundProcessedBy: adminActor,
        },
      },
      { returnDocument: "after" }
    );

    if (!claimed) {
      return res.status(409).json({ error: "Refund was already processed or declined concurrently." });
    }

    let customer;
    try {
      customer = await User.findOneAndUpdate(
        { _id: existing.customer_id },
        [
          {
            $set: {
              walletBalance: {
                $round: [
                  {
                    $add: [
                      { $convert: { input: "$walletBalance", to: "double", onError: 0, onNull: 0 } },
                      refundAmount,
                    ],
                  },
                  2,
                ],
              },
            },
          },
        ],
        { returnDocument: "after", updatePipeline: true }
      ).select("name walletBalance");
      if (!customer) throw new Error("Customer not found");
    } catch (creditErr) {
      await Booking.findByIdAndUpdate(req.params.id, {
        $set: { status: "Cancellation Pending", refunded: false },
        $unset: { refundedAt: "", refundProcessedBy: "" },
      }).catch(() => {});
      return res.status(404).json({ error: "Customer account not found; refund rolled back." });
    }

    await Transaction.create({
      customer: customer.name || claimed.customer_name,
      customer_id: existing.customer_id,
      worker: "Workzy Refunds",
      booking_id: claimed._id.toString(),
      service: `Approved Refund: ${claimed.service}`,
      amount: refundAmount,
      status: "Refunded",
      method: "Wallet Topup",
    }).catch(() => {});

    await safeNotify({
      role: "user",
      user_id: existing.customer_id,
      title: "✅ Refund Approved",
      message: `Your cancellation refund of ₹${refundAmount} for ${claimed.service} has been credited to your wallet.`,
      type: "success",
      is_read: false,
    });

    return res.status(200).json({ success: true, booking: claimed, refundedAmount: refundAmount });
  } catch (error) {
    console.error("[approveRefund] Error:", error.message);
    return res.status(500).json({ error: "Failed to approve refund." });
  }
};

export const declineRefund = async (req, res) => {
  try {
    if (!isHexObjectId(req.params.id)) {
      return res.status(400).json({ error: "Invalid booking ID." });
    }
    const reason = cleanStr(req.body.reason, 300) || "Cancellation policy violation";
    const adminActor = req.user?._id?.toString() || "admin";

    const claimed = await Booking.findOneAndUpdate(
      {
        _id: req.params.id,
        status: "Cancellation Pending",
        refunded: { $ne: true },
        escrowReleased: { $ne: true },
      },
      {
        $set: {
          status: "Refund Declined",
          declineReason: reason,
          refundProcessedBy: adminActor,
        },
      },
      { returnDocument: "after" }
    );

    if (!claimed) {
      const existing = await Booking.findById(req.params.id).lean();
      if (!existing) return res.status(404).json({ error: "Booking not found" });
      return res.status(409).json({ error: "Booking refund was already approved or declined." });
    }

    const retainedAmount = parseMoney(claimed.price);
    if (Number.isFinite(retainedAmount) && retainedAmount > 0) {
      const adminFilter = req.user?._id && req.user.role === "admin"
        ? { _id: req.user._id }
        : { role: "admin" };

      await User.findOneAndUpdate(
        adminFilter,
        [
          {
            $set: {
              walletBalance: {
                $round: [
                  {
                    $add: [
                      { $convert: { input: "$walletBalance", to: "double", onError: 0, onNull: 0 } },
                      retainedAmount,
                    ],
                  },
                  2,
                ],
              },
            },
          },
        ],
        { updatePipeline: true }
      ).catch(() => {});

      await Transaction.create({
        customer: claimed.customer_name,
        customer_id: isHexObjectId(claimed.customer_id) ? claimed.customer_id : undefined,
        worker: "Platform Retention",
        booking_id: claimed._id.toString(),
        service: `Retained (Refund Declined): ${claimed.service}`,
        amount: retainedAmount,
        status: "Declined",
        method: "Policy Retention",
      }).catch(() => {});
    }

    if (claimed.customer_id) {
      await safeNotify({
        role: "user",
        user_id: claimed.customer_id,
        title: "Refund Request Declined",
        message: `Your refund request for ${claimed.service} was declined. Reason: ${reason}`,
        type: "warning",
        is_read: false,
      });
    }

    return res.status(200).json({ success: true, booking: claimed });
  } catch (error) {
    console.error("[declineRefund] Error:", error.message);
    return res.status(500).json({ error: "Failed to decline refund." });
  }
};

// ⏰ AUTOMATIC ACCEPTANCE TIMEOUT ROUTINE
// Atomic conditional claim prevents double refunds across concurrent crons & worker-accept races!
// Legacy-safe: guards every ObjectId with `isHexObjectId` & parses formatted prices safely.
export const checkBookingTimeouts = async () => {
  try {
    const now = new Date();
    const instantCutoff = new Date(now.getTime() - 20 * 60 * 1000);
    const normalCutoff = new Date(now.getTime() - 45 * 60 * 1000);

    const pendingBookings = await Booking.find({
      status: { $in: ["Pending", "Upcoming"] },
      refunded: { $ne: true },
      createdAt: { $lte: instantCutoff },
    })
      .sort({ createdAt: 1 })
      .limit(100)
      .lean();

    if (pendingBookings.length === 0) return 0;

    const workerIds = [...new Set(pendingBookings.map((b) => String(b.worker_id || "")).filter(isHexObjectId))];
    const workers = workerIds.length > 0
      ? await Worker.find({ _id: { $in: workerIds } }).select("_id name email").lean()
      : [];
    const workerMap = new Map(workers.map((w) => [w._id.toString(), w]));

    let cancelledCount = 0;

    for (const booking of pendingBookings) {
      try {
        if (!booking.createdAt) continue;
        const createdAt = new Date(booking.createdAt);
        if (Number.isNaN(createdAt.getTime())) continue;

        const isInstant = isInstantBooking(booking);
        const cutoff = isInstant ? instantCutoff : normalCutoff;
        if (createdAt.getTime() > cutoff.getTime()) continue;

        // Atomic conditional claim FIRST — guarantees at most ONE refund ever!
        const claimed = await Booking.findOneAndUpdate(
          {
            _id: booking._id,
            status: { $in: ["Pending", "Upcoming"] },
            refunded: { $ne: true },
          },
          {
            $set: {
              status: "Cancelled",
              cancelReason: "Booking acceptance timeout. Customer refunded.",
              refunded: true,
              refundedAt: now,
            },
          },
          { returnDocument: "after" }
        );

        if (!claimed) continue;
        cancelledCount++;

        let refundedAmount = 0;
        const refundAmt = parseMoney(claimed.price);
        if (isBookingPaidForRefund(booking) && Number.isFinite(refundAmt) && refundAmt > 0 && isHexObjectId(claimed.customer_id)) {
          const customer = await User.findOneAndUpdate(
            { _id: claimed.customer_id },
            [
              {
                $set: {
                  walletBalance: {
                    $round: [
                      {
                        $add: [
                          { $convert: { input: "$walletBalance", to: "double", onError: 0, onNull: 0 } },
                          refundAmt,
                        ],
                      },
                      2,
                    ],
                  },
                },
              },
            ],
            { returnDocument: "after", updatePipeline: true }
          ).select("name");

          if (customer) {
            refundedAmount = refundAmt;
            await Transaction.create({
              customer: customer.name || claimed.customer_name,
              customer_id: claimed.customer_id,
              worker: "Workzy Refunds",
              booking_id: claimed._id.toString(),
              service: `Timeout Refund: ${claimed.service}`,
              amount: refundAmt,
              status: "Refunded",
              method: "Wallet Topup",
            }).catch(() => {});
          }
        }

        if (claimed.customer_id) {
          await safeNotify({
            role: "user",
            user_id: claimed.customer_id,
            title: "❌ Booking Cancelled & Refunded",
            message: refundedAmount > 0
              ? `No worker accepted your ${claimed.service} booking in time. ₹${refundedAmount} has been refunded to your wallet.`
              : `No worker accepted your ${claimed.service} booking in time, so it has been cancelled.`,
            type: "warning",
            is_read: false,
          });
        }

        const worker = workerMap.get(String(claimed.worker_id || ""));
        if (worker) {
          const workerUser = await resolveWorkerUser(worker);
          if (workerUser) {
            await safeNotify({
              role: "worker",
              user_id: workerUser._id.toString(),
              title: "🚫 Booking Request Expired",
              message: `The ${claimed.service} request from ${claimed.customer_name} expired because it was not accepted in time.`,
              type: "info",
              is_read: false,
            });
          }
        }
      } catch (itemErr) {
        console.error(`[checkBookingTimeouts] Failed for booking ${booking._id}:`, itemErr.message);
      }
    }

    return cancelledCount;
  } catch (error) {
    console.error("Error in checkBookingTimeouts:", error.message);
    return 0;
  }
};

export const rescheduleBooking = async (req, res) => {
  try {
    const rawId = typeof req.params.id === "string" ? req.params.id.trim() : "";
    const newDate = typeof req.body.date === "string" ? req.body.date.trim() : "";
    const newTime = typeof req.body.time === "string" ? req.body.time.trim() : "";

    if (!rawId || !newDate || !newTime) {
      return res.status(400).json({ error: "Booking ID, new date, and new time are required." });
    }

    // Strict lookup — NEVER use Booking.findOne({ id }) which Mongoose 9 strips to {} and hijacks arbitrary bookings!
    let booking = null;
    if (isHexObjectId(rawId)) {
      booking = await Booking.findById(rawId).lean();
    } else {
      const legacyRaw = await Booking.collection.findOne({ id: rawId });
      if (legacyRaw?._id) {
        booking = await Booking.findById(legacyRaw._id).lean();
      }
    }
    if (!booking) {
      return res.status(404).json({ error: "Booking not found." });
    }

    const isAdmin = req.user.role === "admin";
    if (!isAdmin && booking.customer_id !== req.user._id.toString()) {
      return res.status(403).json({ error: "Access denied. You can only reschedule your own bookings." });
    }

    const reschedulableStatuses = ["Pending", "Upcoming", "Accepted"];
    if (!reschedulableStatuses.includes(booking.status)) {
      return res.status(400).json({
        error: `Bookings in status "${booking.status}" cannot be rescheduled.`,
      });
    }

    if ((booking.rescheduleCount || 0) >= 2) {
      return res.status(400).json({ error: "Maximum reschedule limit (2) reached for this booking." });
    }

    // Cannot convert a normal booking to Instant/Emergency via reschedule
    if (isInstantTimeLabel(newTime)) {
      return res.status(400).json({ error: "Please select a standard scheduled time slot when rescheduling." });
    }

    const now = new Date();
    const todayIST = getISTDateStr(now);
    const maxDateIST = addDaysToISTDateStr(todayIST, 9);

    const normalizedNew = normalizeBookingSlot(newDate, newTime, now);
    if (!normalizedNew || normalizedNew.isInstant) {
      return res.status(400).json({ error: "Invalid new date or time format." });
    }
    if (normalizedNew.date < todayIST) {
      return res.status(400).json({ error: "Cannot reschedule to a past date." });
    }
    if (maxDateIST && normalizedNew.date > maxDateIST) {
      return res.status(400).json({ error: "Rescheduled date must be within the next 9 days." });
    }
    if (normalizedNew.scheduledAt.getTime() <= now.getTime()) {
      return res.status(400).json({ error: "Selected time slot has already passed." });
    }

    // Enforce 2-hour cutoff before EXISTING scheduled appointment (fail closed if unparseable unless admin)
    if (!isAdmin && !isInstantBooking(booking)) {
      const existingScheduled = parseBookingDateTimeIST(booking.date, booking.time, booking.scheduledAt);
      if (!existingScheduled || Number.isNaN(existingScheduled.getTime())) {
        return res.status(400).json({ error: "Could not verify current appointment time. Contact support to reschedule." });
      }
      const hoursUntil = (existingScheduled.getTime() - now.getTime()) / (1000 * 60 * 60);
      if (hoursUntil < 2) {
        return res.status(400).json({ error: "Rescheduling is only permitted at least 2 hours before the scheduled appointment." });
      }
    }

    // No-op check (don't waste a reschedule count!)
    const existingNorm = normalizeBookingSlot(booking.date, booking.time, booking.createdAt ? new Date(booking.createdAt) : now);
    if (existingNorm && existingNorm.slotKey === normalizedNew.slotKey) {
      return res.status(400).json({ error: "Please select a different date or time slot." });
    }

    // Check slot conflict for worker
    const hasConflict = await checkSlotConflict(booking.worker_id, normalizedNew, booking._id);
    if (hasConflict) {
      return res.status(409).json({
        error: "This professional is already booked for the selected new slot. Please choose another time.",
      });
    }

    // Atomic update enforcing rescheduleCount < 2 and valid status
    const updated = await Booking.findOneAndUpdate(
      {
        _id: booking._id,
        status: { $in: reschedulableStatuses },
        $or: [
          { rescheduleCount: { $lt: 2 } },
          { rescheduleCount: { $exists: false } },
          { rescheduleCount: null },
        ],
      },
      {
        $set: {
          date: normalizedNew.date,
          time: normalizedNew.time,
          slotKey: normalizedNew.slotKey,
          scheduledAt: normalizedNew.scheduledAt,
        },
        $inc: { rescheduleCount: 1 },
      },
      { returnDocument: "after" }
    );

    if (!updated) {
      return res.status(409).json({ error: "Reschedule limit reached or booking status changed concurrently." });
    }

    if (updated.customer_id) {
      await safeNotify({
        role: "user",
        user_id: updated.customer_id,
        title: "📅 Booking Rescheduled",
        message: `Your ${updated.service} booking has been rescheduled to ${updated.date} at ${updated.time}.`,
        type: "success",
        is_read: false,
      });
    }

    if (isHexObjectId(updated.worker_id)) {
      const worker = await Worker.findById(updated.worker_id).lean();
      const workerUser = await resolveWorkerUser(worker);
      if (workerUser) {
        await safeNotify({
          role: "worker",
          user_id: workerUser._id.toString(),
          title: "📅 Job Rescheduled",
          message: `${updated.customer_name} rescheduled ${updated.service} to ${updated.date} at ${updated.time}.`,
          type: "info",
          is_read: false,
        });
      }
    }

    return res.status(200).json({ success: true, booking: updated });
  } catch (error) {
    if (error?.code === 11000) {
      return res.status(409).json({ error: "That time slot was just taken. Please pick another slot." });
    }
    console.error("[rescheduleBooking] Error:", error.message);
    return res.status(500).json({ error: "Failed to reschedule booking." });
  }
};
