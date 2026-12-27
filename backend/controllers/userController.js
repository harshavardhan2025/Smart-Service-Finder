import User from "../models/User.js";
import Worker from "../models/Worker.js";
import Plan from "../models/Plan.js";
import Offer from "../models/Offer.js";
import Transaction from "../models/Transaction.js";
import Notification from "../models/Notification.js";
import AuditLog from "../models/AuditLog.js";
import {
  getISTDateStr,
  addCalendarPeriodUTC,
  parseLegacyExpiryDate,
  isOfferOrPlanActive,
} from "../utils/dateUtils.js";
import {
  isHexObjectId,
  escapeRegex,
  parseMoney,
  parseStrictPositiveAmount,
  cleanStr,
  matchesCity,
  normalizePlanPeriod,
  computeOfferDiscount,
  clampPagination,
  redactSensitive,
} from "../utils/commonUtils.js";

const ALLOWED_ROLES = new Set(["user", "worker", "admin"]);
const ALLOWED_STATUSES = new Set(["Active", "Inactive", "Blocked"]);

function annotateUserSubscriptions(userObj, now = new Date()) {
  if (!userObj || !Array.isArray(userObj.subscriptions)) return userObj;
  const subs = userObj.subscriptions.map((sub) => {
    const rawExpiry = sub.expiryDate ?? sub.endDate;
    const expDate = parseLegacyExpiryDate(rawExpiry);
    const isActiveStatus = String(sub.status || "").trim().toLowerCase() === "active";
    const expiredNow = isActiveStatus && expDate !== null && expDate.getTime() <= now.getTime();
    return {
      ...sub,
      status: expiredNow ? "Expired" : sub.status,
      ...(expDate ? { parsedExpiry: expDate.toISOString() } : {}),
    };
  });
  return { ...userObj, subscriptions: subs };
}

export const getUsers = async (req, res) => {
  try {
    const { limit, skip } = clampPagination(req.query.page, req.query.limit, 100, 500);
    const filter = {};
    if (typeof req.query.role === "string" && ALLOWED_ROLES.has(req.query.role.trim().toLowerCase())) {
      filter.role = req.query.role.trim().toLowerCase();
    }
    const users = await User.find(filter)
      .select("-password")
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean();
    const now = new Date();
    return res.status(200).json(users.map((u) => annotateUserSubscriptions(u, now)));
  } catch (error) {
    console.error("[getUsers] Error:", error.message);
    return res.status(500).json({ error: "Failed to load users." });
  }
};

export const updateUser = async (req, res) => {
  try {
    if (!isHexObjectId(req.params.id)) {
      return res.status(400).json({ error: "Invalid user ID." });
    }
    const isAdmin = req.user.role === "admin";
    const isSelf = req.user._id.toString() === req.params.id;
    if (!isAdmin && !isSelf) {
      return res.status(403).json({ error: "Access denied. You can only update your own profile." });
    }

    const existing = await User.findById(req.params.id).select("-password").lean();
    if (!existing) {
      return res.status(404).json({ error: "User not found." });
    }

    // Strict allowlist — blocks password bypass, $inc/$set injection, walletBalance forgery, subscription forgery
    const allowedUpdates = {};
    if (req.body.name !== undefined) {
      const trimmedName = cleanStr(req.body.name, 120);
      if (!trimmedName) return res.status(400).json({ error: "Name cannot be empty." });
      allowedUpdates.name = trimmedName;
    }
    if (req.body.city !== undefined) {
      const trimmedCity = cleanStr(req.body.city, 100);
      if (!trimmedCity) return res.status(400).json({ error: "City cannot be empty." });
      allowedUpdates.city = trimmedCity;
    }

    let bumpTokenVersion = false;
    if (isAdmin) {
      if (req.body.phone !== undefined) {
        const cleanPhone = String(req.body.phone ?? "").replace(/\D/g, "");
        if (cleanPhone && !/^[6-9]\d{9}$/.test(cleanPhone)) {
          return res.status(400).json({ error: "Invalid phone number." });
        }
        allowedUpdates.phone = cleanPhone;
      }
      if (req.body.role !== undefined) {
        const r = cleanStr(req.body.role, 20).toLowerCase();
        if (!ALLOWED_ROLES.has(r)) return res.status(400).json({ error: "Invalid role." });
        allowedUpdates.role = r;
        if (r !== existing.role) bumpTokenVersion = true;
      }
      if (req.body.status !== undefined) {
        const s = cleanStr(req.body.status, 20);
        if (!ALLOWED_STATUSES.has(s)) return res.status(400).json({ error: "Invalid status." });
        allowedUpdates.status = s;
        if (s === "Blocked" && existing.status !== "Blocked") bumpTokenVersion = true;
      }
      if (req.body.isWorker !== undefined) {
        allowedUpdates.isWorker = Boolean(req.body.isWorker);
      }
    }

    if (Object.keys(allowedUpdates).length === 0) {
      return res.status(400).json({ error: "No valid fields provided for update." });
    }

    const updateOp = bumpTokenVersion
      ? { $set: allowedUpdates, $inc: { tokenVersion: 1 } }
      : { $set: allowedUpdates };

    const user = await User.findByIdAndUpdate(
      req.params.id,
      updateOp,
      { returnDocument: "after", runValidators: true }
    ).select("-password");

    if (isAdmin) {
      AuditLog.create({
        performed_by: req.user.email || req.user._id.toString(),
        action_type: "USER_UPDATE",
        target_id: req.params.id,
        old_value: redactSensitive(existing),
        new_value: redactSensitive(allowedUpdates),
        description: `Admin updated user ${existing.email}`
      }).catch(() => {});
    }

    return res.status(200).json({ success: true, user });
  } catch (error) {
    console.error("[updateUser] Error:", error.message);
    return res.status(400).json({ error: "Failed to update user." });
  }
};

export const deleteUser = async (req, res) => {
  try {
    if (!isHexObjectId(req.params.id)) {
      return res.status(400).json({ error: "Invalid user ID." });
    }
    if (req.user._id.toString() === req.params.id) {
      return res.status(400).json({ error: "Admins cannot delete their own active account." });
    }
    const deleted = await User.findByIdAndDelete(req.params.id).select("-password");
    if (!deleted) {
      return res.status(404).json({ error: "User not found." });
    }

    // Soft-deactivate any linked worker profile to preserve historical booking references
    if (deleted.workerProfileId && isHexObjectId(String(deleted.workerProfileId))) {
      await Worker.findByIdAndUpdate(deleted.workerProfileId, { $set: { status: "Inactive" } }).catch(() => {});
    } else if (deleted.email) {
      await Worker.findOneAndUpdate(
        { email: new RegExp(`^${escapeRegex(deleted.email)}$`, "i") },
        { $set: { status: "Inactive" } }
      ).catch(() => {});
    }

    AuditLog.create({
      performed_by: req.user.email || req.user._id.toString(),
      action_type: "USER_DELETION",
      target_id: req.params.id,
      old_value: redactSensitive(deleted),
      description: `Admin deleted user ${deleted.email}`
    }).catch(() => {});

    return res.status(200).json({ success: true, message: "User account deleted" });
  } catch (error) {
    console.error("[deleteUser] Error:", error.message);
    return res.status(400).json({ error: "Failed to delete user." });
  }
};

export const sendMoneyToCustomer = async (req, res) => {
  try {
    if (!isHexObjectId(req.params.id)) {
      return res.status(400).json({ error: "Invalid customer ID." });
    }
    const numAmount = parseStrictPositiveAmount(req.body.amount, 500000);
    if (numAmount === null) {
      return res.status(400).json({ error: "Amount must be a positive finite number up to ₹5,00,000." });
    }
    const reason = cleanStr(req.body.reason, 200) || "Admin Top-up / Compensation";
    const idempotencyKey = cleanStr(req.headers["idempotency-key"] || req.body.idempotencyKey, 120) || undefined;

    if (idempotencyKey) {
      const existingTxn = await Transaction.findOne({ idempotencyKey }).lean();
      if (existingTxn) {
        const cust = await User.findById(req.params.id).select("walletBalance name").lean();
        return res.status(200).json({
          success: true,
          duplicate: true,
          message: "Transfer already processed.",
          walletBalance: cust?.walletBalance ?? 0,
        });
      }
    }

    // Atomic pipeline update safely converts any legacy string walletBalance without string concatenation!
    const customer = await User.findOneAndUpdate(
      { _id: req.params.id },
      [
        {
          $set: {
            walletBalance: {
              $round: [
                {
                  $add: [
                    { $convert: { input: "$walletBalance", to: "double", onError: 0, onNull: 0 } },
                    numAmount,
                  ],
                },
                2,
              ],
            },
          },
        },
      ],
      { returnDocument: "after", updatePipeline: true }
    ).select("-password");

    if (!customer) {
      return res.status(404).json({ error: "Customer not found." });
    }

    await Transaction.create({
      customer: customer.name,
      customer_id: customer._id.toString(),
      worker: "Admin Deposit",
      service: reason,
      amount: numAmount,
      status: "Refunded",
      method: "Admin Adjustment",
      idempotencyKey,
    }).catch((err) => console.error("[sendMoneyToCustomer] Transaction log failed:", err.message));

    Notification.create({
      role: "user",
      user_id: customer._id.toString(),
      title: "💰 Money Received from Admin",
      message: `Admin has credited ₹${numAmount} to your wallet. Note: ${reason}`,
      type: "success",
      is_read: false,
    }).catch(() => {});

    AuditLog.create({
      performed_by: req.user.email || req.user._id.toString(),
      action_type: "ADMIN_WALLET_CREDIT",
      target_id: customer._id.toString(),
      new_value: { amount: numAmount, reason, newBalance: customer.walletBalance },
      description: `Credited ₹${numAmount} to ${customer.name}`,
    }).catch(() => {});

    return res.status(200).json({
      success: true,
      message: `Successfully sent ₹${numAmount} to customer ${customer.name}.`,
      walletBalance: customer.walletBalance,
    });
  } catch (error) {
    console.error("[sendMoneyToCustomer] Error:", error.message);
    return res.status(500).json({ error: "Failed to transfer funds." });
  }
};

export const getUserProfile = async (req, res) => {
  try {
    const user = await User.findById(req.user._id).select("-password").lean();
    if (!user) return res.status(404).json({ error: "User not found" });
    return res.status(200).json(annotateUserSubscriptions(user));
  } catch (error) {
    console.error("[getUserProfile] Error:", error.message);
    return res.status(500).json({ error: "Failed to load user profile." });
  }
};

export const subscribeToPlan = async (req, res) => {
  try {
    const rawPlanId = cleanStr(req.body.planId, 40);
    const rawPlanTitle = cleanStr(req.body.planTitle, 120);
    const paymentMethod = cleanStr(req.body.paymentMethod, 40) || "Wallet";
    const couponCode = cleanStr(req.body.couponCode, 40).toUpperCase();

    if (!["Wallet"].includes(paymentMethod)) {
      return res.status(400).json({
        error: "Direct online UPI/Card payment verification is not enabled yet. Please pay securely using your Workzy Wallet balance.",
      });
    }

    // 1. Authoritative server-side Plan lookup (never trust client amount/period!)
    let plan = null;
    if (rawPlanId && isHexObjectId(rawPlanId)) {
      plan = await Plan.findById(rawPlanId).lean();
    }
    if (!plan && rawPlanTitle) {
      plan = await Plan.findOne({ title: new RegExp(`^${escapeRegex(rawPlanTitle)}$`, "i") }).lean();
    }
    if (!plan) {
      return res.status(404).json({ error: "Selected subscription plan was not found." });
    }

    const todayIST = getISTDateStr();
    if (!isOfferOrPlanActive(plan, todayIST)) {
      return res.status(400).json({ error: "This subscription plan has expired or is not currently active." });
    }

    const userSnapshot = await User.findById(req.user._id).select("-password").lean();
    if (!userSnapshot) return res.status(404).json({ error: "User not found" });

    // 2. Enforce city restriction if set on the plan
    if (!matchesCity(plan.city, userSnapshot.city)) {
      return res.status(400).json({ error: `This plan is not available in your city (${userSnapshot.city || "unknown"}).` });
    }

    // 3. Prevent duplicate active subscription for the same plan & enforce limitPerUser
    const now = new Date();
    const existingSubs = Array.isArray(userSnapshot.subscriptions) ? userSnapshot.subscriptions : [];
    const samePlanSubs = existingSubs.filter(
      (s) => String(s.planTitle || "").trim().toLowerCase() === plan.title.trim().toLowerCase()
    );
    const hasActiveSamePlan = samePlanSubs.some((s) => {
      if (String(s.status || "").trim().toLowerCase() !== "active") return false;
      const exp = parseLegacyExpiryDate(s.expiryDate ?? s.endDate);
      return exp === null || exp.getTime() > now.getTime();
    });
    if (hasActiveSamePlan) {
      return res.status(409).json({ error: `You already have an active "${plan.title}" subscription.` });
    }
    if (typeof plan.limitPerUser === "number" && plan.limitPerUser > 0 && samePlanSubs.length >= plan.limitPerUser) {
      return res.status(400).json({ error: `Subscription limit reached for "${plan.title}".` });
    }

    // 4. Authoritative price & period calculation
    const basePrice = parseMoney(plan.price);
    if (!Number.isFinite(basePrice) || basePrice <= 0) {
      return res.status(500).json({ error: "Invalid plan price configuration." });
    }
    const period = normalizePlanPeriod(plan.period, plan.title);

    // 5. Optional server-side coupon validation (single coupon, no stacking)
    let discountAmount = 0;
    let appliedOfferCode = "";
    if (couponCode) {
      const offer = await Offer.findOne({ code: new RegExp(`^${escapeRegex(couponCode)}$`, "i") }).lean();
      if (!offer || !isOfferOrPlanActive(offer, todayIST)) {
        return res.status(400).json({ error: "Coupon code is invalid or expired." });
      }
      const calc = computeOfferDiscount(offer, basePrice, {
        city: userSnapshot.city,
        period,
      });
      if (!calc.valid) {
        return res.status(400).json({ error: calc.reason });
      }
      discountAmount = calc.discountAmount;
      appliedOfferCode = offer.code;
    }

    const finalPrice = Math.max(0, Math.round((basePrice - discountAmount) * 100) / 100);
    const expiryDate = addCalendarPeriodUTC(now, period);
    if (!expiryDate) {
      return res.status(500).json({ error: "Could not compute subscription expiry date." });
    }

    const newSub = {
      planTitle: plan.title,
      planId: plan._id.toString(),
      period,
      amount: finalPrice,
      paymentMethod,
      startDate: now,
      expiryDate,
      status: "Active",
    };

    // 6. Atomic conditional debit + subscription push (prevents TOCTOU double-spend race!)
    const updatedUser = await User.findOneAndUpdate(
      {
        _id: req.user._id,
        walletBalance: { $type: "number", $gte: finalPrice },
      },
      {
        $inc: { walletBalance: -finalPrice },
        $push: { subscriptions: newSub },
      },
      { returnDocument: "after" }
    ).select("-password");

    if (!updatedUser) {
      return res.status(400).json({
        error: `Insufficient wallet balance. Required: ₹${finalPrice}, Available: ₹${typeof userSnapshot.walletBalance === "number" ? userSnapshot.walletBalance : 0}.`,
      });
    }

    // 7. Record authoritative Transaction ledger entry server-side
    await Transaction.create({
      customer: updatedUser.name,
      customer_id: updatedUser._id.toString(),
      worker: "Workzy Plans",
      service: `Plan Subscription: ${plan.title}${appliedOfferCode ? ` (Coupon: ${appliedOfferCode})` : ""}`,
      amount: finalPrice,
      status: "Paid",
      method: paymentMethod,
      planId: plan._id.toString(),
      period,
      expiresAt: expiryDate,
      isExpired: false,
    }).catch((err) => console.error("[subscribeToPlan] Transaction log failed:", err.message));

    Notification.create({
      role: "user",
      user_id: updatedUser._id.toString(),
      title: "✨ Subscription Active!",
      message: `You have successfully subscribed to "${plan.title}" (valid until ${getISTDateStr(expiryDate)}).`,
      type: "success",
      is_read: false,
    }).catch(() => {});

    return res.status(200).json({
      success: true,
      user: updatedUser,
      subscription: newSub,
      walletBalance: updatedUser.walletBalance,
    });
  } catch (error) {
    console.error("[subscribeToPlan] Error:", error.message);
    return res.status(500).json({ error: "Failed to process subscription." });
  }
};

// ⏰ AUTOMATIC SUBSCRIPTION EXPIRY BACKGROUND ROUTINE
// Zero DB migration required: safely handles legacy Date, ISO string, YYYY-MM-DD, DD-MM-YYYY,
// epoch seconds/ms, `endDate` alias, and mixed-case `status`. Never expires null/"" dates,
// and performs atomic status flip BEFORE creating notifications to prevent infinite spam loops.
export const checkSubscriptionExpiries = async () => {
  try {
    const now = new Date();
    let expiredCount = 0;

    // 1. Scan User.subscriptions in bounded batches using cursor pagination
    let lastId = null;
    const batchSize = 100;
    const maxBatches = 20;

    for (let batch = 0; batch < maxBatches; batch++) {
      const query = {
        subscriptions: {
          $elemMatch: {
            status: { $in: ["Active", "active", "ACTIVE"] },
            $or: [
              { expiryDate: { $lte: now } },
              { expiryDate: { $type: "string" } },
              { expiryDate: { $type: ["int", "long", "double", "decimal"] } },
              { endDate: { $exists: true } },
            ],
          },
        },
        ...(lastId ? { _id: { $gt: lastId } } : {}),
      };

      const users = await User.find(query)
        .select("_id subscriptions")
        .sort({ _id: 1 })
        .limit(batchSize)
        .lean();

      if (users.length === 0) break;
      lastId = users[users.length - 1]._id;

      for (const user of users) {
        if (!Array.isArray(user.subscriptions)) continue;

        for (let idx = 0; idx < user.subscriptions.length; idx++) {
          const sub = user.subscriptions[idx];
          if (!sub || String(sub.status || "").trim().toLowerCase() !== "active") continue;

          const expDate = parseLegacyExpiryDate(sub.expiryDate ?? sub.endDate);
          // Never falsely expire missing / null / empty / invalid expiryDate values
          if (!expDate || expDate.getTime() > now.getTime()) continue;

          const planTitle = sub.planTitle || sub.title || sub.plan || "Membership Plan";

          // Atomic conditional flip FIRST — prevents both lost updates and repeat notifications!
          let res;
          if (sub._id) {
            res = await User.updateOne(
              {
                _id: user._id,
                subscriptions: { $elemMatch: { _id: sub._id, status: sub.status } },
              },
              {
                $set: {
                  "subscriptions.$.status": "Expired",
                  "subscriptions.$.expiredAt": now,
                },
              }
            );
          } else {
            res = await User.updateOne(
              {
                _id: user._id,
                [`subscriptions.${idx}.status`]: sub.status,
              },
              {
                $set: {
                  [`subscriptions.${idx}.status`]: "Expired",
                  [`subscriptions.${idx}.expiredAt`]: now,
                },
              }
            );
          }

          if (res?.modifiedCount === 1) {
            expiredCount++;
            console.log(`[SUBSCRIPTION EXPIRED] User ${user._id} plan "${planTitle}" expired.`);
            await Notification.create({
              role: "user",
              user_id: user._id.toString(),
              title: "⚠️ Subscription Expired",
              message: `Your subscription to "${planTitle}" has expired. Please renew to keep enjoying premium benefits!`,
              type: "warning",
              is_read: false,
            }).catch(() => {});
          }
        }
      }

      if (users.length < batchSize) break;
    }

    // 2. Soft-mark expired legacy Transaction subscription records (NEVER delete financial ledger rows!)
    const activeTxSubs = await Transaction.find({
      service: { $regex: /^plan subscription:/i },
      isExpired: { $ne: true },
    })
      .select("_id service period expiresAt createdAt")
      .limit(200)
      .lean();

    const expiredTxIds = [];
    for (const tx of activeTxSubs) {
      let expDate = parseLegacyExpiryDate(tx.expiresAt);
      if (!expDate && tx.createdAt) {
        const created = new Date(tx.createdAt);
        if (!Number.isNaN(created.getTime())) {
          const title = String(tx.service || "").replace(/^plan subscription:\s*/i, "").trim();
          const period = normalizePlanPeriod(tx.period, title);
          expDate = addCalendarPeriodUTC(created, period);
        }
      }
      if (expDate && expDate.getTime() <= now.getTime()) {
        expiredTxIds.push(tx._id);
      }
    }

    if (expiredTxIds.length > 0) {
      await Transaction.updateMany(
        { _id: { $in: expiredTxIds }, isExpired: { $ne: true } },
        { $set: { isExpired: true, expiredAt: now } }
      );
    }

    return expiredCount;
  } catch (error) {
    console.error("Error in checkSubscriptionExpiries:", error.message);
    return 0;
  }
};
