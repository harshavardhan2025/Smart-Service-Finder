import CallSession from "../models/CallSession.js";
import Booking from "../models/Booking.js";
import Worker from "../models/Worker.js";
import User from "../models/User.js";
import Message from "../models/Message.js";
import { isHexObjectId, escapeRegex } from "../utils/commonUtils.js";

const MAX_SDP_LEN = 65536;
const MAX_ICE_CANDIDATES = 100;
const MAX_ICE_ITEM_LEN = 2048;

async function resolveWorkerUser(worker) {
  if (!worker) return null;
  const orConds = [{ workerProfileId: worker._id }];
  if (worker.email) {
    orConds.push({ email: new RegExp(`^${escapeRegex(worker.email)}$`, "i") });
  }
  return User.findOne({ $or: orConds }).select("_id").lean();
}

async function resolveCallRole(reqUser, session) {
  const uid = reqUser._id.toString();
  if (reqUser.role === "admin") return "admin";
  if (session.caller_id === uid) return "caller";
  if (session.callee_id === uid) return "callee";
  if (reqUser.workerProfileId && session.callee_id === reqUser.workerProfileId.toString()) {
    return "callee";
  }

  // Fallback check via booking + worker email for legacy sessions
  if (isHexObjectId(session.booking_id)) {
    const booking = await Booking.findById(session.booking_id).select("customer_id worker_id").lean();
    if (booking) {
      if (booking.customer_id === uid) {
        return session.caller_id === booking.customer_id ? "caller" : "callee";
      }
      if (isHexObjectId(booking.worker_id)) {
        const worker = await Worker.findById(booking.worker_id).select("_id email").lean();
        const isWorker = worker && (
          (reqUser.workerProfileId && reqUser.workerProfileId.toString() === worker._id.toString()) ||
          (worker.email && reqUser.email && worker.email.toLowerCase() === reqUser.email.toLowerCase())
        );
        if (isWorker) {
          return session.caller_id === worker._id.toString() ? "caller" : "callee";
        }
      }
    }
  }
  return null;
}

export const initiateCall = async (req, res) => {
  try {
    const bookingId = typeof req.body.bookingId === "string" ? req.body.bookingId.trim() : "";
    const offerSdp = typeof req.body.offerSdp === "string" ? req.body.offerSdp : "";
    if (!bookingId || !isHexObjectId(bookingId) || !offerSdp || offerSdp.length > MAX_SDP_LEN) {
      return res.status(400).json({ error: "Valid bookingId and offerSdp are required." });
    }

    const booking = await Booking.findById(bookingId).lean();
    if (!booking) return res.status(404).json({ error: "Booking not found" });

    if (!["Accepted", "On the Way", "Started"].includes(booking.status)) {
      return res.status(400).json({ error: "Calls are only available during active job execution." });
    }

    const callerId = req.user._id.toString();
    const callerEmail = (req.user.email || "").toLowerCase();

    const worker = isHexObjectId(booking.worker_id) ? await Worker.findById(booking.worker_id).lean() : null;
    const workerUser = worker ? await resolveWorkerUser(worker) : null;

    const isCallerCustomer = callerId === booking.customer_id?.toString();
    const isCallerWorker = Boolean(
      worker && (
        (req.user.workerProfileId && req.user.workerProfileId.toString() === worker._id.toString()) ||
        (worker.email && callerEmail && callerEmail === worker.email.toLowerCase()) ||
        callerId === worker._id.toString()
      )
    );

    // AUTHORIZATION CHECK STRICTLY BEFORE ending any existing active calls!
    if (!isCallerCustomer && !isCallerWorker) {
      return res.status(403).json({ error: "You are not a participant in this booking." });
    }

    let calleeId, callerName, calleeName;
    if (isCallerCustomer && !isCallerWorker) {
      calleeId = workerUser ? workerUser._id.toString() : booking.worker_id;
      callerName = booking.customer_name || "Customer";
      calleeName = worker ? worker.name : "Service Provider";
    } else if (isCallerWorker && !isCallerCustomer) {
      calleeId = booking.customer_id;
      callerName = worker ? worker.name : "Service Provider";
      calleeName = booking.customer_name || "Customer";
    } else {
      return res.status(400).json({ error: "Cannot initiate a call with yourself." });
    }

    await CallSession.updateMany(
      { booking_id: bookingId, status: { $in: ["ringing", "connected"] } },
      { $set: { status: "ended", ended_at: new Date() } }
    );

    const session = await CallSession.create({
      booking_id: bookingId,
      caller_id: callerId,
      callee_id: calleeId,
      caller_name: callerName,
      callee_name: calleeName,
      status: "ringing",
      offer_sdp: offerSdp,
      caller_ice: [],
      callee_ice: [],
    });

    return res.status(201).json({ sessionId: session._id, status: "ringing" });
  } catch (err) {
    console.error("Error initiating call:", err.message);
    return res.status(500).json({ error: "Failed to initiate call." });
  }
};

export const checkIncomingCall = async (req, res) => {
  try {
    const userId = req.user._id.toString();
    const userEmail = (req.user.email || "").toLowerCase();
    const cutoff30 = new Date(Date.now() - 30000);

    // Opportunistically expire stale ringing calls atomically
    const staleCalls = await CallSession.find({
      status: "ringing",
      createdAt: { $lte: cutoff30 },
    }).limit(20).lean();

    for (const stale of staleCalls) {
      const missed = await CallSession.findOneAndUpdate(
        { _id: stale._id, status: "ringing" },
        { $set: { status: "missed", ended_at: new Date() } }
      );
      if (missed) {
        Message.create({
          booking_id: stale.booking_id,
          sender_id: stale.caller_id,
          receiver_id: stale.callee_id,
          text: "📞 App Call Missed",
        }).catch(() => {});
      }
    }

    const calleeIds = [userId];
    if (req.user.workerProfileId) calleeIds.push(req.user.workerProfileId.toString());

    let call = await CallSession.findOne({
      callee_id: { $in: calleeIds },
      status: "ringing",
      createdAt: { $gt: cutoff30 },
    }).sort({ createdAt: -1 }).lean();

    if (!call) {
      const ringingCalls = await CallSession.find({
        status: "ringing",
        caller_id: { $ne: userId },
        createdAt: { $gt: cutoff30 },
      }).sort({ createdAt: -1 }).limit(20).lean();

      for (const c of ringingCalls) {
        if (!isHexObjectId(c.booking_id)) continue;
        const booking = await Booking.findById(c.booking_id).select("customer_id worker_id status").lean();
        if (!booking || !["Accepted", "On the Way", "Started"].includes(booking.status)) continue;

        let isCalleeWorker = false;
        if (isHexObjectId(booking.worker_id)) {
          const worker = await Worker.findById(booking.worker_id).select("_id email").lean();
          isCalleeWorker = Boolean(
            worker && (
              (req.user.workerProfileId && req.user.workerProfileId.toString() === worker._id.toString()) ||
              (worker.email && userEmail && userEmail === worker.email.toLowerCase())
            )
          );
        }
        const isCalleeCustomer = userId === booking.customer_id?.toString();
        if (isCalleeWorker || isCalleeCustomer) {
          call = c;
          break;
        }
      }
    }

    if (!call) {
      return res.status(200).json({ hasIncoming: false });
    }

    return res.status(200).json({
      hasIncoming: true,
      sessionId: call._id,
      callerName: call.caller_name,
      bookingId: call.booking_id,
      offerSdp: call.offer_sdp,
    });
  } catch (err) {
    console.error("Error checking incoming call:", err.message);
    return res.status(500).json({ error: "Failed to check incoming calls." });
  }
};

export const answerCall = async (req, res) => {
  try {
    const { sessionId } = req.params;
    const answerSdp = typeof req.body.answerSdp === "string" ? req.body.answerSdp : "";
    if (!isHexObjectId(sessionId) || !answerSdp || answerSdp.length > MAX_SDP_LEN) {
      return res.status(400).json({ error: "Valid sessionId and answerSdp are required." });
    }

    const session = await CallSession.findById(sessionId).lean();
    if (!session) return res.status(404).json({ error: "Call session not found" });

    const role = await resolveCallRole(req.user, session);
    if (role !== "callee") {
      return res.status(403).json({ error: "Only the callee can answer this call." });
    }

    const cutoff30 = new Date(Date.now() - 30000);
    const updated = await CallSession.findOneAndUpdate(
      { _id: sessionId, status: "ringing", createdAt: { $gt: cutoff30 } },
      { $set: { answer_sdp: answerSdp, status: "connected", started_at: new Date() } },
      { returnDocument: "after" }
    );

    if (!updated) {
      return res.status(400).json({ error: "Call is no longer ringing or has expired." });
    }
    return res.status(200).json({ status: "connected" });
  } catch (err) {
    console.error("Error answering call:", err.message);
    return res.status(500).json({ error: "Failed to answer call." });
  }
};

export const addIceCandidate = async (req, res) => {
  try {
    const { sessionId } = req.params;
    const { candidate } = req.body;
    if (!isHexObjectId(sessionId) || !candidate) {
      return res.status(400).json({ error: "Valid sessionId and candidate are required." });
    }
    const serialized = JSON.stringify(candidate);
    if (!serialized || serialized.length > MAX_ICE_ITEM_LEN) {
      return res.status(400).json({ error: "Invalid ICE candidate payload." });
    }

    const session = await CallSession.findById(sessionId).lean();
    if (!session) return res.status(404).json({ error: "Call session not found" });
    if (!["ringing", "connected"].includes(session.status)) {
      return res.status(400).json({ error: "Call session is not active." });
    }

    // Derive ICE list strictly from authenticated participant role (ignore client-supplied role!)
    const role = await resolveCallRole(req.user, session);
    if (role !== "caller" && role !== "callee") {
      return res.status(403).json({ error: "Access denied." });
    }

    const field = role === "caller" ? "caller_ice" : "callee_ice";
    await CallSession.updateOne(
      {
        _id: sessionId,
        status: { $in: ["ringing", "connected"] },
        $expr: { $lt: [{ $size: { $ifNull: [`$${field}`, []] } }, MAX_ICE_CANDIDATES] },
      },
      { $push: { [field]: serialized } }
    );

    return res.status(200).json({ ok: true });
  } catch (err) {
    console.error("Error adding ICE candidate:", err.message);
    return res.status(500).json({ error: "Failed to add ICE candidate." });
  }
};

export const getCallSession = async (req, res) => {
  try {
    const { sessionId } = req.params;
    if (!isHexObjectId(sessionId)) {
      return res.status(400).json({ error: "Invalid sessionId." });
    }
    const session = await CallSession.findById(sessionId).lean();
    if (!session) return res.status(404).json({ error: "Call session not found" });

    const role = await resolveCallRole(req.user, session);
    if (!role) {
      return res.status(403).json({ error: "Access denied." });
    }
    return res.status(200).json(session);
  } catch (err) {
    console.error("Error getting call session:", err.message);
    return res.status(500).json({ error: "Failed to load call session." });
  }
};

export const endCall = async (req, res) => {
  try {
    const { sessionId } = req.params;
    if (!isHexObjectId(sessionId)) {
      return res.status(400).json({ error: "Invalid sessionId." });
    }
    const existing = await CallSession.findById(sessionId).lean();
    if (!existing) return res.status(404).json({ error: "Call session not found" });

    const role = await resolveCallRole(req.user, existing);
    if (!role) return res.status(403).json({ error: "Access denied." });

    const endedAt = new Date();
    const updated = await CallSession.findOneAndUpdate(
      { _id: sessionId, status: { $in: ["ringing", "connected"] } },
      { $set: { status: "ended", ended_at: endedAt } },
      { returnDocument: "after" }
    );

    if (!updated) {
      return res.status(200).json({ status: existing.status, message: "Call already ended" });
    }

    let durationStr = "";
    if (updated.started_at) {
      const durationSec = Math.max(0, Math.round((endedAt.getTime() - new Date(updated.started_at).getTime()) / 1000));
      const minutes = Math.floor(durationSec / 60);
      const seconds = durationSec % 60;
      durationStr = ` (${minutes}m ${seconds}s)`;
    }
    Message.create({
      booking_id: updated.booking_id,
      sender_id: updated.caller_id,
      receiver_id: updated.callee_id,
      text: `📞 Call Ended${durationStr}`,
    }).catch(() => {});

    return res.status(200).json({ status: "ended" });
  } catch (err) {
    console.error("Error ending call:", err.message);
    return res.status(500).json({ error: "Failed to end call." });
  }
};

export const declineCall = async (req, res) => {
  try {
    const { sessionId } = req.params;
    if (!isHexObjectId(sessionId)) {
      return res.status(400).json({ error: "Invalid sessionId." });
    }
    const existing = await CallSession.findById(sessionId).lean();
    if (!existing) return res.status(404).json({ error: "Call session not found" });

    const role = await resolveCallRole(req.user, existing);
    if (role !== "callee" && role !== "admin") {
      return res.status(403).json({ error: "Only the callee can decline this call." });
    }

    const updated = await CallSession.findOneAndUpdate(
      { _id: sessionId, status: { $in: ["ringing", "connected"] } },
      { $set: { status: "declined", ended_at: new Date() } },
      { returnDocument: "after" }
    );

    if (!updated) {
      return res.status(200).json({ status: existing.status, message: "Call already ended or declined" });
    }

    Message.create({
      booking_id: updated.booking_id,
      sender_id: updated.callee_id,
      receiver_id: updated.caller_id,
      text: `📞 Call Declined by ${updated.callee_name}`,
    }).catch(() => {});

    return res.status(200).json({ status: "declined" });
  } catch (err) {
    console.error("Error declining call:", err.message);
    return res.status(500).json({ error: "Failed to decline call." });
  }
};
