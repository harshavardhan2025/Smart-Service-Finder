import Transaction from "../models/Transaction.js";
import Worker from "../models/Worker.js";
import { parseLegacyExpiryDate, addCalendarPeriodUTC } from "../utils/dateUtils.js";
import {
  escapeRegex,
  isHexObjectId,
  parseStrictPositiveAmount,
  cleanStr,
  normalizePlanPeriod,
  clampPagination,
} from "../utils/commonUtils.js";

const ALLOWED_TXN_STATUSES = new Set([
  "Paid", "Refunded", "Paid Out", "Declined", "Pending", "Added", "Failed"
]);

/**
 * Annotates legacy subscription transaction docs with non-destructive `isExpired` & `expiresAt`
 * WITHOUT deleting paid financial ledger rows!
 */
function annotateSubscriptionExpiry(tx, now = new Date()) {
  if (!tx || typeof tx.service !== "string" || !/^plan subscription:/i.test(tx.service.trim())) {
    return tx;
  }
  if (tx.isExpired === true) return tx;

  let expiresAt = parseLegacyExpiryDate(tx.expiresAt);
  if (!expiresAt && tx.createdAt) {
    const created = new Date(tx.createdAt);
    if (!Number.isNaN(created.getTime())) {
      const planTitle = tx.service.replace(/^plan subscription:\s*/i, "").trim();
      const period = normalizePlanPeriod(tx.period, planTitle);
      expiresAt = addCalendarPeriodUTC(created, period);
    }
  }
  if (!expiresAt) return tx;
  return {
    ...tx,
    expiresAt,
    isExpired: expiresAt.getTime() <= now.getTime(),
  };
}

export const getTransactions = async (req, res) => {
  try {
    const { limit, skip } = clampPagination(req.query.page, req.query.limit, 200, 500);
    const isAdmin = req.user?.role === "admin";
    let filter = {};

    if (isAdmin) {
      const customerQuery = typeof req.query.customer === "string"
        ? req.query.customer.trim()
        : (typeof req.query.user === "string" ? req.query.user.trim() : "");
      const workerQuery = typeof req.query.worker === "string" ? req.query.worker.trim() : "";
      if (customerQuery) filter.customer = customerQuery;
      if (workerQuery) filter.worker = workerQuery;
    } else {
      // Strictly scope non-admin reads to the authenticated user's own records
      // (supports legacy rows keyed only by name/email as well as new ID-based rows)
      const uid = req.user._id.toString();
      const orConditions = [{ customer_id: uid }, { worker_id: uid }];

      const nameSet = [req.user.name, req.user.email].filter((s) => typeof s === "string" && s.trim().length > 0);
      if (nameSet.length > 0) {
        orConditions.push({ customer: { $in: nameSet } });
      }

      if (req.user.role === "worker" || req.user.isWorker === true) {
        let workerDoc = null;
        if (req.user.workerProfileId && isHexObjectId(String(req.user.workerProfileId))) {
          workerDoc = await Worker.findById(req.user.workerProfileId).select("_id name").lean();
        }
        if (!workerDoc && req.user.email) {
          workerDoc = await Worker.findOne({ email: new RegExp(`^${escapeRegex(req.user.email)}$`, "i") }).select("_id name").lean();
        }
        if (workerDoc) {
          orConditions.push({ worker_id: workerDoc._id.toString() });
          if (workerDoc.name) orConditions.push({ worker: workerDoc.name });
        }
      }

      filter = { $or: orConditions };
    }

    const txns = await Transaction.find(filter)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean();

    const now = new Date();
    const annotated = txns.map((t) => annotateSubscriptionExpiry(t, now));
    return res.status(200).json(annotated);
  } catch (error) {
    console.error("[getTransactions] Error:", error.message);
    return res.status(500).json({ error: "Failed to load transactions." });
  }
};

export const createTransaction = async (req, res) => {
  try {
    // Only admins can invoke POST /api/transactions directly; customers go through server-side booking/subscription endpoints.
    const amount = parseStrictPositiveAmount(req.body.amount, 1000000);
    if (amount === null) {
      return res.status(400).json({ error: "amount must be a positive finite number." });
    }

    const status = cleanStr(req.body.status, 40) || "Paid";
    if (!ALLOWED_TXN_STATUSES.has(status)) {
      return res.status(400).json({ error: "Invalid transaction status." });
    }

    const idempotencyKey = cleanStr(req.headers["idempotency-key"] || req.body.idempotencyKey, 120) || undefined;
    if (idempotencyKey) {
      const existing = await Transaction.findOne({ idempotencyKey }).lean();
      if (existing) {
        return res.status(200).json({ success: true, transaction: existing, duplicate: true });
      }
    }

    const doc = {
      customer: cleanStr(req.body.customer, 120),
      worker: cleanStr(req.body.worker, 120),
      service: cleanStr(req.body.service, 200),
      amount,
      status,
      method: cleanStr(req.body.method, 60) || "Admin Adjustment",
      customer_id: isHexObjectId(req.body.customer_id) ? req.body.customer_id : undefined,
      worker_id: isHexObjectId(req.body.worker_id) ? req.body.worker_id : undefined,
      booking_id: isHexObjectId(req.body.booking_id) ? req.body.booking_id : undefined,
      idempotencyKey,
    };

    const txn = await Transaction.create(doc);
    return res.status(201).json({ success: true, transaction: txn });
  } catch (error) {
    if (error?.code === 11000) {
      return res.status(409).json({ error: "Duplicate transaction (idempotency key already used)." });
    }
    console.error("[createTransaction] Error:", error.message);
    return res.status(400).json({ error: "Failed to create transaction." });
  }
};
