import Complaint from "../models/Complaint.js";
import Booking from "../models/Booking.js";
import Worker from "../models/Worker.js";
import User from "../models/User.js";
import Notification from "../models/Notification.js";
import Transaction from "../models/Transaction.js";
import AuditLog from "../models/AuditLog.js";
import { invalidateVersion } from "../config/redisClient.js";
import { isHexObjectId, escapeRegex, parseMoney, cleanStr, clampPagination } from "../utils/commonUtils.js";

const ALLOWED_VERDICTS = new Set([
  "Dismissed",
  "Warning Issued",
  "Refund Approved",
  "Block Worker",
  "Block User",
  "Resolved",
  "Partial Refund",
  "Full Refund",
]);

export const getComplaints = async (req, res) => {
  try {
    const { limit, skip } = clampPagination(req.query.page, req.query.limit, 100, 300);
    let filter = {};

    if (req.user.role === "admin") {
      if (typeof req.query.reported_by === "string" && req.query.reported_by.trim()) {
        filter.reported_by = req.query.reported_by.trim();
      }
    } else {
      // Strictly scoped to authenticated caller — NEVER accept req.query.reported_by from non-admins!
      const uid = req.user._id.toString();
      const orConds = [
        { reported_by_id: uid },
        { reported_by: uid },
      ];
      if (req.user.email) orConds.push({ reported_by: req.user.email });
      if (req.user.name) orConds.push({ reported_by: req.user.name });
      filter = { $or: orConds };
    }

    const list = await Complaint.find(filter)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean();
    return res.status(200).json(list);
  } catch (error) {
    console.error("[getComplaints] Error:", error.message);
    return res.status(500).json({ error: "Failed to load complaints." });
  }
};

export const submitComplaint = async (req, res) => {
  try {
    const issueType = cleanStr(req.body.issue_type, 120);
    const description = cleanStr(req.body.description, 2000);
    const rawBookingId = typeof req.body.booking_id === "string" ? req.body.booking_id.trim() : "";

    if (!issueType) {
      return res.status(400).json({ error: "issue_type is required." });
    }

    const isRealBooking =
      rawBookingId &&
      rawBookingId !== "NON-BOOKING-INQUIRY" &&
      !rawBookingId.startsWith("NON-BOOKING");

    let validBookingId = undefined;
    if (isRealBooking) {
      if (!isHexObjectId(rawBookingId)) {
        return res.status(400).json({ error: "Invalid booking_id format." });
      }
      const booking = await Booking.findById(rawBookingId).lean();
      if (!booking) {
        return res.status(404).json({ error: "Referenced booking was not found." });
      }

      // Verify caller is a participant in the referenced booking (prevents cross-user griefing!)
      const uid = req.user._id.toString();
      let isParticipant = req.user.role === "admin" || booking.customer_id === uid;
      if (!isParticipant && isHexObjectId(booking.worker_id)) {
        const worker = await Worker.findById(booking.worker_id).select("_id email").lean();
        if (worker) {
          isParticipant =
            (req.user.workerProfileId && req.user.workerProfileId.toString() === worker._id.toString()) ||
            (worker.email && req.user.email && worker.email.toLowerCase() === req.user.email.toLowerCase());
        }
      }
      if (!isParticipant) {
        return res.status(403).json({ error: "You can only submit complaints for your own bookings." });
      }

      const existingComplaint = await Complaint.findOne({
        booking_id: rawBookingId,
        status: { $ne: "Resolved" },
      }).lean();
      if (existingComplaint) {
        return res.status(409).json({ error: "A complaint is already active/under review for this booking." });
      }
      validBookingId = rawBookingId;
    }

    // Strict field allowlist — force status, admin_verdict, and reporter identity server-side
    const complaint = await Complaint.create({
      booking_id: validBookingId,
      issue_type: issueType,
      description,
      reported_by: req.user._id.toString(),
      reported_by_id: req.user._id.toString(),
      reported_by_name: req.user.name || req.user.email || "User",
      status: "Under Review",
      admin_verdict: "Pending",
      refundAmount: 0,
    });

    Notification.create({
      role: "admin",
      user_id: "",
      title: `⚠️ New Complaint Filed: ${complaint.issue_type}`,
      message: `${req.user.name || "A client"} reported an issue: "${description.slice(0, 300)}"`,
      type: "warning",
      is_read: false,
    }).catch(() => {});

    return res.status(201).json({ success: true, complaint });
  } catch (error) {
    console.error("[submitComplaint] Error:", error.message);
    return res.status(400).json({ error: "Failed to submit complaint." });
  }
};

export const resolveComplaint = async (req, res) => {
  try {
    if (!isHexObjectId(req.params.id)) {
      return res.status(400).json({ error: "Invalid complaint ID." });
    }

    const verdict = cleanStr(req.body.verdict, 120);
    if (!verdict || (!ALLOWED_VERDICTS.has(verdict) && verdict.length > 100)) {
      return res.status(400).json({ error: "Valid admin verdict is required." });
    }

    let refundVal = 0;
    if (req.body.refundAmount !== undefined && req.body.refundAmount !== null && req.body.refundAmount !== "") {
      const parsed = parseMoney(req.body.refundAmount);
      if (!Number.isFinite(parsed) || parsed < 0 || parsed > 100000) {
        return res.status(400).json({ error: "refundAmount must be a finite amount between ₹0 and ₹1,00,000." });
      }
      refundVal = parsed;
    }

    // Load & validate linked booking BEFORE flipping complaint status (avoids partial state corruption)
    const preCheck = await Complaint.findById(req.params.id).lean();
    if (!preCheck) return res.status(404).json({ error: "Complaint not found" });
    if (preCheck.status === "Resolved") {
      return res.status(409).json({ error: "This complaint has already been resolved." });
    }

    let booking = null;
    if (preCheck.booking_id && isHexObjectId(preCheck.booking_id)) {
      booking = await Booking.findById(preCheck.booking_id).lean();
    }
    if (booking && refundVal > 0) {
      const bPrice = parseMoney(booking.price);
      if (Number.isFinite(bPrice) && bPrice > 0 && refundVal > bPrice) {
        return res.status(400).json({
          error: `Refund amount (₹${refundVal}) cannot exceed booking value (₹${bPrice}).`,
        });
      }
    }

    // Atomic conditional transition — guarantees at most ONE resolution & refund!
    const complaint = await Complaint.findOneAndUpdate(
      { _id: req.params.id, status: { $ne: "Resolved" } },
      {
        $set: {
          admin_verdict: verdict,
          status: "Resolved",
          refundAmount: refundVal,
          resolvedAt: new Date(),
          resolvedBy: req.user._id.toString(),
        },
      },
      { returnDocument: "after" }
    );

    if (!complaint) {
      return res.status(409).json({ error: "Complaint was already resolved concurrently." });
    }

    // Enforcement actions on linked booking
    if (booking) {
      if (verdict === "Block Worker" && isHexObjectId(booking.worker_id)) {
        const worker = await Worker.findByIdAndUpdate(booking.worker_id, { $set: { status: "Blocked" } });
        if (worker?.email) {
          await User.findOneAndUpdate(
            { email: new RegExp(`^${escapeRegex(worker.email)}$`, "i") },
            { $set: { status: "Blocked" }, $inc: { tokenVersion: 1 } }
          ).catch(() => {});
        }
        await invalidateVersion("workers");
      } else if (verdict === "Block User" && isHexObjectId(booking.customer_id)) {
        await User.findByIdAndUpdate(booking.customer_id, {
          $set: { status: "Blocked" },
          $inc: { tokenVersion: 1 },
        }).catch(() => {});
      }
    }

    // Safely resolve reporter User across modern IDs and legacy email/name formats
    let customer = null;
    const reporterKey = typeof complaint.reported_by_id === "string" && complaint.reported_by_id.trim()
      ? complaint.reported_by_id.trim()
      : (typeof complaint.reported_by === "string" ? complaint.reported_by.trim() : "");

    if (isHexObjectId(reporterKey)) {
      customer = await User.findById(reporterKey).select("_id name email").lean();
    }
    if (!customer && reporterKey && reporterKey.includes("@")) {
      customer = await User.findOne({ email: new RegExp(`^${escapeRegex(reporterKey)}$`, "i") }).select("_id name email").lean();
    }
    if (!customer && reporterKey) {
      const nameMatches = await User.find({ name: reporterKey }).select("_id name email").limit(2).lean();
      if (nameMatches.length === 1) {
        customer = nameMatches[0]; // Only match by name when unambiguous!
      }
    }
    if (!customer && booking && isHexObjectId(booking.customer_id)) {
      customer = await User.findById(booking.customer_id).select("_id name email").lean();
    }

    let refundMsg = "";
    if (refundVal > 0 && customer) {
      await User.findOneAndUpdate(
        { _id: customer._id },
        [
          {
            $set: {
              walletBalance: {
                $round: [
                  {
                    $add: [
                      { $convert: { input: "$walletBalance", to: "double", onError: 0, onNull: 0 } },
                      refundVal,
                    ],
                  },
                  2,
                ],
              },
            },
          },
        ],
        { updatePipeline: true }
      );

      await Transaction.create({
        customer: customer.name || "Customer",
        customer_id: customer._id.toString(),
        worker: "System Refund",
        booking_id: booking ? booking._id.toString() : undefined,
        service: `Complaint Refund: ${complaint.issue_type}`,
        amount: refundVal,
        status: "Refunded",
        method: "Admin Complaint Resolution",
      }).catch(() => {});

      refundMsg = ` Additionally, a refund of ₹${refundVal} has been credited to your wallet.`;
    }

    if (customer) {
      Notification.create({
        role: "user",
        user_id: customer._id.toString(),
        title: "⚖️ Complaint Resolution Update",
        message: `Your complaint regarding "${complaint.issue_type}" has been resolved by Admin. Verdict: "${verdict}".${refundMsg}`,
        type: "success",
        is_read: false,
      }).catch(() => {});
    }

    AuditLog.create({
      performed_by: req.user.email || req.user._id.toString(),
      action_type: "COMPLAINT_RESOLVED",
      target_id: complaint._id.toString(),
      new_value: { verdict, refundAmount: refundVal, booking_id: complaint.booking_id || null },
      description: `Resolved complaint "${complaint.issue_type}" with verdict "${verdict}"`,
    }).catch(() => {});

    return res.status(200).json({ success: true, resolved: complaint });
  } catch (error) {
    console.error("[resolveComplaint] Error:", error.message);
    return res.status(500).json({ error: "Failed to resolve complaint." });
  }
};
