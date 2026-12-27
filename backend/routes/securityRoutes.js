import express from "express";
import mongoose from "mongoose";
import rateLimit from "express-rate-limit";
import SosAlert from "../models/SosAlert.js";
import ActivityLog from "../models/ActivityLog.js";
import AuditLog from "../models/AuditLog.js";
import Notification from "../models/Notification.js";
import Booking from "../models/Booking.js";
import Worker from "../models/Worker.js";
import User from "../models/User.js";
import { protect, adminOnly } from "../middleware/authMiddleware.js";
import { isHexObjectId, escapeRegex, cleanStr, clampPagination, redactSensitive } from "../utils/commonUtils.js";
import { getISTDateStr } from "../utils/dateUtils.js";

const router = express.Router();

const isDev = process.env.NODE_ENV === "development";
const sosLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: isDev ? 30 : 5,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "Too many SOS requests. Please wait a moment." }
});

const ALLOWED_LOG_ACTIONS = new Set([
  "LOGIN", "LOGIN_PROVIDER", "LOGOUT", "SIGNUP", "JOIN_AS_WORKER",
  "PROFILE_UPDATE", "PASSWORD_CHANGE", "SOS_TRIGGERED", "BOOKING_CREATED",
  "BOOKING_CANCELLED", "BOOKING_RESCHEDULED", "SUBSCRIPTION_PURCHASED", "WALLET_UPDATE"
]);

function isValidLatLng(lat, lng) {
  return (
    typeof lat === "number" && Number.isFinite(lat) && lat >= -90 && lat <= 90 &&
    typeof lng === "number" && Number.isFinite(lng) && lng >= -180 && lng <= 180
  );
}

// 🚨 SOS EMERGENCY DECLARATION TRIGGER (strictly authenticated — identity derived from JWT)
router.post("/sos", protect, sosLimiter, async (req, res) => {
  try {
    const authUser = req.user;
    const user_id = authUser._id.toString();
    const name = authUser.name || "Unknown User";
    const requestedRole = typeof req.body.role === "string" ? req.body.role.trim().toLowerCase() : "";

    let role = "user";
    if (authUser.role === "admin" && requestedRole === "admin") {
      role = "admin";
    } else if (requestedRole === "worker" && (authUser.role === "worker" || authUser.isWorker === true)) {
      role = "worker";
    } else if (authUser.role === "worker" && requestedRole !== "user") {
      role = "worker";
    }

    const rawBookingId = typeof req.body.booking_id === "string" ? req.body.booking_id.trim() : "";
    const hasCoords = req.body.lat !== undefined && req.body.lng !== undefined && req.body.lat !== null && req.body.lng !== null;
    const lat = hasCoords ? Number(req.body.lat) : undefined;
    const lng = hasCoords ? Number(req.body.lng) : undefined;
    if (hasCoords && !isValidLatLng(lat, lng)) {
      return res.status(400).json({ error: "Invalid GPS coordinates." });
    }
    const location_name = cleanStr(req.body.location_name, 200) || "Coordinates-based SOS Location";

    let worker_name = "N/A";
    let worker_phone = "N/A";
    let worker_email = "N/A";
    let worker_profession = "N/A";
    let worker_location = "N/A";

    let customer_name = "N/A";
    let customer_phone = "N/A";
    let customer_email = "N/A";

    let booking_address = "N/A";
    let linked_booking_id = "N/A";
    let booking_service = "N/A";

    let booking = null;

    if (role === "user") {
      customer_name = authUser.name || "N/A";
      customer_phone = authUser.phone || "N/A";
      customer_email = authUser.email || "N/A";

      if (rawBookingId && isHexObjectId(rawBookingId)) {
        booking = await Booking.findOne({ _id: rawBookingId, customer_id: user_id });
      }
      if (!booking) {
        booking = await Booking.findOne({
          customer_id: user_id,
          status: { $in: ["Accepted", "On the Way", "Started"] }
        }).sort({ updatedAt: -1 });
      }
      if (!booking) {
        booking = await Booking.findOne({ customer_id: user_id }).sort({ createdAt: -1 });
      }

      if (booking) {
        linked_booking_id = booking._id.toString();
        booking_address = booking.address || "N/A";
        booking_service = booking.service || "N/A";

        if (isHexObjectId(booking.worker_id)) {
          const worker = await Worker.findById(booking.worker_id);
          if (worker) {
            worker_name = worker.name;
            worker_email = worker.email || "N/A";
            worker_profession = worker.service || "N/A";
            worker_location = worker.location || worker.city || "N/A";

            const workerUser = await User.findOne({
              $or: [
                { workerProfileId: worker._id },
                ...(worker.email ? [{ email: new RegExp(`^${escapeRegex(worker.email)}$`, "i") }] : [])
              ]
            }).select("phone");
            if (workerUser?.phone) worker_phone = workerUser.phone;
          }
        }
      }
    } else if (role === "worker") {
      worker_phone = authUser.phone || "N/A";
      worker_email = authUser.email || "N/A";

      let worker = null;
      if (authUser.workerProfileId && isHexObjectId(String(authUser.workerProfileId))) {
        worker = await Worker.findById(authUser.workerProfileId);
      }
      if (!worker && authUser.email) {
        worker = await Worker.findOne({ email: new RegExp(`^${escapeRegex(authUser.email)}$`, "i") });
      }

      if (worker) {
        worker_name = worker.name;
        worker_email = worker.email || worker_email;
        worker_profession = worker.service || "N/A";
        worker_location = worker.location || worker.city || "N/A";
        const workerIdStr = worker._id.toString();

        if (rawBookingId && isHexObjectId(rawBookingId)) {
          booking = await Booking.findOne({ _id: rawBookingId, worker_id: workerIdStr });
        }
        if (!booking) {
          booking = await Booking.findOne({
            worker_id: workerIdStr,
            status: { $in: ["Accepted", "On the Way", "Started"] }
          }).sort({ updatedAt: -1 });
        }
        if (!booking) {
          booking = await Booking.findOne({ worker_id: workerIdStr }).sort({ createdAt: -1 });
        }

        if (booking) {
          linked_booking_id = booking._id.toString();
          booking_address = booking.address || "N/A";
          booking_service = booking.service || "N/A";
          customer_name = booking.customer_name || "N/A";

          if (isHexObjectId(booking.customer_id)) {
            const customerUser = await User.findById(booking.customer_id).select("phone email name");
            if (customerUser) {
              customer_name = customerUser.name || customer_name;
              customer_phone = customerUser.phone || "N/A";
              customer_email = customerUser.email || "N/A";
            }
          }
        }
      } else {
        worker_name = name;
      }
    }

    const alert = await SosAlert.create({
      user_id,
      name,
      role,
      booking_id: linked_booking_id !== "N/A" ? linked_booking_id : undefined,
      lat,
      lng,
      location_name,
      worker_name,
      worker_phone,
      worker_email,
      worker_profession,
      worker_location,
      customer_name,
      customer_phone,
      customer_email,
      booking_address,
      status: "Triggered"
    });

    const reportedAtIST = new Date().toLocaleString("en-IN", { timeZone: "Asia/Kolkata" });
    const notification = await Notification.create({
      role: "admin",
      user_id: "",
      title: `🚨 SOS EMERGENCY SIGNAL FROM ${role.toUpperCase()}: ${name}`,
      message: `⚠️ EMERGENCY SOS ACTIVATED!
----------------------------------------
Distress Initiator: ${name} (${role.toUpperCase()})
Real-time Location: ${location_name}
Booking Address: ${booking_address}
Assigned Worker: ${worker_name} (${worker_profession})
Worker Contact: Phone: ${worker_phone} | Email: ${worker_email}
Customer: ${customer_name}
Customer Contact: Phone: ${customer_phone} | Email: ${customer_email}
Linked Booking: ${linked_booking_id} (${booking_service})
Reported At (IST): ${reportedAtIST} (${getISTDateStr()})`,
      type: "emergency",
      is_read: false,
      lat,
      lng
    });

    // Return minimal non-PII confirmation to caller; full details remain admin-only
    return res.status(201).json({
      success: true,
      alertId: alert._id,
      notificationId: notification._id,
      status: alert.status,
      alert: { _id: alert._id, status: alert.status, createdAt: alert.createdAt },
      notification: { _id: notification._id, is_read: notification.is_read }
    });
  } catch (error) {
    console.error("[SOS Trigger] Error:", error.message);
    return res.status(500).json({ error: "Failed to trigger SOS alert." });
  }
});

// 🆘 ADMIN: FETCH ALL ACTIVE & HISTORIC SOS SIGNALS
router.get("/sos", protect, adminOnly, async (req, res) => {
  try {
    const { limit, skip } = clampPagination(req.query.page, req.query.limit, 50, 200);
    const list = await SosAlert.find().sort({ createdAt: -1 }).skip(skip).limit(limit).lean();
    return res.status(200).json(list);
  } catch (error) {
    console.error("[SOS List] Error:", error.message);
    return res.status(500).json({ error: "Failed to load SOS alerts." });
  }
});

// ⚖️ ADMIN: RESOLVE SOS ALERT
router.patch("/sos/:id/resolve", protect, adminOnly, async (req, res) => {
  try {
    if (!isHexObjectId(req.params.id)) {
      return res.status(400).json({ error: "Invalid alert ID." });
    }
    const alert = await SosAlert.findOneAndUpdate(
      { _id: req.params.id, status: "Triggered" },
      { $set: { status: "Resolved", resolvedAt: new Date() } },
      { returnDocument: "after" }
    );
    if (!alert) {
      const existing = await SosAlert.findById(req.params.id).lean();
      if (!existing) return res.status(404).json({ error: "Emergency incident profile not found" });
      return res.status(200).json({ success: true, resolved: existing, alreadyResolved: true });
    }

    AuditLog.create({
      action_type: "SOS_RESOLVED",
      target_id: alert._id.toString(),
      performed_by: req.user.email || req.user._id.toString(),
      old_value: { status: "Triggered" },
      new_value: { status: "Resolved", resolvedAt: alert.resolvedAt }
    }).catch(() => {});

    return res.status(200).json({ success: true, resolved: alert });
  } catch (error) {
    console.error("[SOS Resolve] Error:", error.message);
    return res.status(500).json({ error: "Failed to resolve SOS alert." });
  }
});

// 🛡️ SECURITY AUDITS: FETCH USER SECURITY ACTIVITY LOGS (owner or admin)
router.get("/logs/:userId", protect, async (req, res) => {
  try {
    const requestedId = String(req.params.userId || "").trim();
    const isAdmin = req.user.role === "admin";
    const isOwner = req.user._id.toString() === requestedId;
    if (!isAdmin && !isOwner) {
      return res.status(403).json({ error: "Access denied." });
    }
    if (!requestedId) {
      return res.status(400).json({ error: "Invalid user ID." });
    }
    const logs = await ActivityLog.find({ user_id: requestedId })
      .sort({ timestamp: -1 })
      .limit(30)
      .lean();
    return res.status(200).json(logs);
  } catch (error) {
    console.error("[Security Logs User] Error:", error.message);
    return res.status(500).json({ error: "Failed to fetch security logs." });
  }
});

// 🛡️ GLOBAL ADMIN SECURITY AUDIT HISTORY
router.get("/logs", protect, adminOnly, async (req, res) => {
  try {
    const { limit, skip } = clampPagination(req.query.page, req.query.limit, 100, 200);
    const logs = await ActivityLog.find().sort({ timestamp: -1 }).skip(skip).limit(limit).lean();
    return res.status(200).json(logs);
  } catch (error) {
    console.error("[Security Logs Global] Error:", error.message);
    return res.status(500).json({ error: "Failed to fetch audit logs." });
  }
});

// 📥 AUDIT INGESTION: Authenticated only, identity derived from JWT
router.post("/logs", protect, async (req, res) => {
  try {
    const rawAction = cleanStr(req.body.action, 60).toUpperCase();
    const action = ALLOWED_LOG_ACTIONS.has(rawAction) ? rawAction : "PROFILE_UPDATE";
    const log = await ActivityLog.create({
      user_id: req.user._id.toString(),
      email: req.user.email,
      role: req.user.role,
      action,
      device: cleanStr(req.headers["user-agent"] || "Generic Web Client", 250),
      ip: req.ip || "unknown",
      city: cleanStr(req.body.city || req.user.city || "Unknown City", 100)
    });
    return res.status(201).json({ success: true, log: redactSensitive(log) });
  } catch (error) {
    console.error("[Security Log Create] Error:", error.message);
    return res.status(500).json({ error: "Failed to record security log." });
  }
});

// Suppress unused import lint while keeping mongoose ready
void mongoose;

export default router;
