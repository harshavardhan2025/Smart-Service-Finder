import Offer from "../models/Offer.js";
import Booking from "../models/Booking.js";
import User from "../models/User.js";
import { getISTDateStr, parseDateToISTDay, isOfferOrPlanActive } from "../utils/dateUtils.js";
import { isHexObjectId, escapeRegex, parseMoney, cleanStr, computeOfferDiscount } from "../utils/commonUtils.js";

function sanitizeOfferPayload(body, isUpdate = false) {
  const out = {};

  if (body.code !== undefined) {
    if (typeof body.code !== "string" || !body.code.trim()) {
      return { error: "Offer code must be a non-empty string." };
    }
    const normalized = body.code.trim().toUpperCase();
    if (!/^[A-Z0-9_-]{2,40}$/.test(normalized)) {
      return { error: "Offer code may only contain letters, numbers, underscores, or hyphens (2-40 chars)." };
    }
    out.code = normalized;
  } else if (!isUpdate) {
    return { error: "Offer code is required." };
  }

  if (body.discount !== undefined) {
    if (typeof body.discount !== "string" || !body.discount.trim()) {
      return { error: "Offer discount must be a non-empty string (e.g., '20% Off' or 'Flat ₹100 Off')." };
    }
    out.discount = body.discount.trim().slice(0, 80);
  } else if (!isUpdate) {
    return { error: "Offer discount is required." };
  }

  if (body.desc !== undefined) out.desc = cleanStr(body.desc, 400);
  if (body.expiry !== undefined) out.expiry = cleanStr(body.expiry, 120);
  if (body.terms !== undefined) out.terms = cleanStr(body.terms, 1000);
  if (body.cancellationPolicy !== undefined) out.cancellationPolicy = cleanStr(body.cancellationPolicy, 600);
  if (body.city !== undefined) out.city = cleanStr(body.city, 300);
  if (body.validServices !== undefined) out.validServices = cleanStr(body.validServices, 500);
  if (body.validPeriods !== undefined) out.validPeriods = cleanStr(body.validPeriods, 120);
  if (body.isActive !== undefined) out.isActive = Boolean(body.isActive);

  if (body.startDate !== undefined) {
    if (body.startDate === "" || body.startDate === null) {
      out.startDate = "";
    } else {
      const parsed = parseDateToISTDay(body.startDate);
      if (parsed === "invalid") return { error: "Invalid startDate format. Use YYYY-MM-DD." };
      out.startDate = parsed || "";
    }
  }

  if (body.endDate !== undefined) {
    if (body.endDate === "" || body.endDate === null) {
      out.endDate = "";
    } else {
      const parsed = parseDateToISTDay(body.endDate);
      if (parsed === "invalid") return { error: "Invalid endDate format. Use YYYY-MM-DD." };
      out.endDate = parsed || "";
    }
  }

  if (body.expiryDate !== undefined) {
    if (body.expiryDate === "" || body.expiryDate === null) {
      out.expiryDate = null;
    } else {
      const parsedDay = parseDateToISTDay(body.expiryDate);
      if (parsedDay === "invalid") return { error: "Invalid expiryDate." };
      out.expiryDate = parsedDay ? new Date(`${parsedDay}T23:59:59.999+05:30`) : null;
    }
  }

  if (out.startDate && out.endDate && out.startDate > out.endDate) {
    return { error: "startDate cannot be after endDate." };
  }

  if (body.minPrice !== undefined) {
    if (body.minPrice === "" || body.minPrice === null) {
      out.minPrice = 0;
    } else {
      const mp = parseMoney(body.minPrice);
      if (!Number.isFinite(mp) || mp < 0 || mp > 1000000) {
        return { error: "minPrice must be a non-negative finite number." };
      }
      out.minPrice = mp;
    }
  }

  if (body.maxDiscount !== undefined) {
    if (body.maxDiscount === "" || body.maxDiscount === null) {
      out.maxDiscount = null;
    } else {
      const md = parseMoney(body.maxDiscount);
      if (!Number.isFinite(md) || md <= 0 || md > 1000000) {
        return { error: "maxDiscount must be a positive finite number or null." };
      }
      out.maxDiscount = md;
    }
  }

  if (body.limitPerUser !== undefined) {
    if (body.limitPerUser === "" || body.limitPerUser === null) {
      out.limitPerUser = null;
    } else {
      const lim = Number(body.limitPerUser);
      if (!Number.isInteger(lim) || lim < 1 || lim > 1000) {
        return { error: "limitPerUser must be a positive integer or null (unlimited)." };
      }
      out.limitPerUser = lim;
    }
  }

  return { data: out };
}

export const getOffers = async (req, res) => {
  try {
    const isAdminView = req.query.adminView === "true" && req.user?.role === "admin";
    const allOffers = await Offer.find({}).sort({ createdAt: -1 }).lean();

    if (isAdminView) {
      const todayIST = getISTDateStr();
      const annotated = allOffers.map((o) => ({
        ...o,
        currentlyActive: isOfferOrPlanActive(o, todayIST),
      }));
      return res.status(200).json(annotated);
    }

    const todayIST = getISTDateStr();
    const activeOffers = allOffers.filter((o) => isOfferOrPlanActive(o, todayIST));
    return res.status(200).json(activeOffers);
  } catch (error) {
    console.error("[getOffers] Error:", error.message);
    return res.status(500).json({ error: "Failed to load offers." });
  }
};

/**
 * Server-side offer validation preview (booking checkout & plans checkout).
 * Enforces IST startDate/endDate/expiryDate, isActive, minPrice, city, service, period, and limitPerUser.
 */
export const validateOffer = async (req, res) => {
  try {
    const code = cleanStr(req.body.code, 40).toUpperCase();
    if (!code) return res.status(400).json({ valid: false, error: "Coupon code is required." });

    const offer = await Offer.findOne({ code: new RegExp(`^${escapeRegex(code)}$`, "i") }).lean();
    if (!offer) return res.status(404).json({ valid: false, error: "Invalid coupon code." });

    const todayIST = getISTDateStr();
    if (!isOfferOrPlanActive(offer, todayIST)) {
      return res.status(400).json({ valid: false, error: "This offer has expired or is not active yet." });
    }

    const subtotal = parseMoney(req.body.subtotal);
    const service = cleanStr(req.body.service, 100);
    const city = cleanStr(req.body.city, 100);
    const period = cleanStr(req.body.period, 40);

    const calc = computeOfferDiscount(offer, subtotal, { service, city, period });
    if (!calc.valid) {
      return res.status(400).json({ valid: false, error: calc.reason });
    }

    // Check per-user usage limit across non-cancelled/non-rejected bookings
    if (typeof offer.limitPerUser === "number" && offer.limitPerUser > 0) {
      const uid = req.user._id.toString();
      const usedCount = await Booking.countDocuments({
        customer_id: uid,
        couponCode: new RegExp(`^${escapeRegex(offer.code)}$`, "i"),
        status: { $nin: ["Cancelled", "Rejected"] }
      });
      if (usedCount >= offer.limitPerUser) {
        return res.status(400).json({
          valid: false,
          error: `Usage limit reached: coupon ${offer.code} can only be used ${offer.limitPerUser} time(s) per account.`
        });
      }
    }

    // Ensure user still exists cleanly (optional guard)
    void User;
    return res.status(200).json({
      valid: true,
      code: offer.code,
      discount: offer.discount,
      discountAmount: calc.discountAmount,
      finalAmount: Math.max(0, Math.round((subtotal - calc.discountAmount) * 100) / 100),
      offer,
    });
  } catch (error) {
    console.error("[validateOffer] Error:", error.message);
    return res.status(500).json({ valid: false, error: "Failed to validate coupon." });
  }
};

export const createOffer = async (req, res) => {
  try {
    const { data, error } = sanitizeOfferPayload(req.body, false);
    if (error) return res.status(400).json({ error });

    const existingOffer = await Offer.findOne({ code: new RegExp(`^${escapeRegex(data.code)}$`, "i") });
    if (existingOffer) {
      return res.status(409).json({ error: "An offer with this code already exists." });
    }

    const offer = await Offer.create(data);
    return res.status(201).json({ success: true, offer });
  } catch (error) {
    if (error?.code === 11000) {
      return res.status(409).json({ error: "An offer with this code already exists." });
    }
    console.error("[createOffer] Error:", error.message);
    return res.status(400).json({ error: "Failed to create offer." });
  }
};

export const updateOffer = async (req, res) => {
  try {
    if (!isHexObjectId(req.params.id)) {
      return res.status(400).json({ error: "Invalid offer ID." });
    }
    const existing = await Offer.findById(req.params.id).lean();
    if (!existing) {
      return res.status(404).json({ error: "Offer not found." });
    }

    const { data, error } = sanitizeOfferPayload(req.body, true);
    if (error) return res.status(400).json({ error });

    // Validate combined startDate/endDate range against existing values
    const mergedStart = data.startDate !== undefined ? data.startDate : (existing.startDate || "");
    const mergedEnd = data.endDate !== undefined ? data.endDate : (existing.endDate || "");
    if (mergedStart && mergedEnd) {
      const s = parseDateToISTDay(mergedStart);
      const e = parseDateToISTDay(mergedEnd);
      if (s && e && s !== "invalid" && e !== "invalid" && s > e) {
        return res.status(400).json({ error: "startDate cannot be after endDate." });
      }
    }

    if (data.code) {
      const dup = await Offer.findOne({
        _id: { $ne: req.params.id },
        code: new RegExp(`^${escapeRegex(data.code)}$`, "i")
      });
      if (dup) {
        return res.status(409).json({ error: "An offer with this code already exists." });
      }
    }

    const offer = await Offer.findByIdAndUpdate(
      req.params.id,
      { $set: data },
      { returnDocument: "after", runValidators: true }
    );
    return res.status(200).json({ success: true, offer });
  } catch (error) {
    if (error?.code === 11000) {
      return res.status(409).json({ error: "An offer with this code already exists." });
    }
    console.error("[updateOffer] Error:", error.message);
    return res.status(400).json({ error: "Failed to update offer." });
  }
};

export const deleteOffer = async (req, res) => {
  try {
    if (!isHexObjectId(req.params.id)) {
      return res.status(400).json({ error: "Invalid offer ID." });
    }
    const deleted = await Offer.findByIdAndDelete(req.params.id);
    if (!deleted) {
      return res.status(404).json({ error: "Offer not found." });
    }
    return res.status(200).json({ success: true, message: "Offer deleted" });
  } catch (error) {
    console.error("[deleteOffer] Error:", error.message);
    return res.status(400).json({ error: "Failed to delete offer." });
  }
};
