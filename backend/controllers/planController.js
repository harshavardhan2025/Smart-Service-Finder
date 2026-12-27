import Plan from "../models/Plan.js";
import { getISTDateStr, parseDateToISTDay, isOfferOrPlanActive } from "../utils/dateUtils.js";
import { isHexObjectId, escapeRegex, parseMoney, cleanStr, normalizePlanPeriod } from "../utils/commonUtils.js";

function sanitizePlanColor(color) {
  const col = typeof color === "string" ? color.trim().toLowerCase() : "";
  if (!col || ["#ffffff", "#fff", "white", "#f8fafc", "#f1f5f9", "transparent"].includes(col)) {
    return "#2563eb";
  }
  return typeof color === "string" ? color.trim().slice(0, 40) : "#2563eb";
}

function sanitizePlanPayload(body, isUpdate = false) {
  const out = {};

  if (body.title !== undefined) {
    if (typeof body.title !== "string" || !body.title.trim()) {
      return { error: "Plan title must be a non-empty string." };
    }
    out.title = body.title.trim().slice(0, 120);
  } else if (!isUpdate) {
    return { error: "Plan title is required." };
  }

  if (body.price !== undefined) {
    const parsedPrice = parseMoney(body.price);
    if (!Number.isFinite(parsedPrice) || parsedPrice <= 0 || parsedPrice > 1000000) {
      return { error: "Plan price must be a positive finite amount." };
    }
    out.price = typeof body.price === "string" && body.price.trim().startsWith("₹")
      ? body.price.trim().slice(0, 30)
      : `₹${parsedPrice}`;
  } else if (!isUpdate) {
    return { error: "Plan price is required." };
  }

  if (body.period !== undefined) {
    if (typeof body.period !== "string" || !body.period.trim()) {
      return { error: "Invalid plan period." };
    }
    out.period = normalizePlanPeriod(body.period);
  }

  if (body.popular !== undefined) out.popular = Boolean(body.popular);
  if (body.isActive !== undefined) out.isActive = Boolean(body.isActive);
  if (body.desc !== undefined) out.desc = cleanStr(body.desc, 500);
  if (body.color !== undefined) out.color = sanitizePlanColor(body.color);
  if (body.btnText !== undefined) out.btnText = cleanStr(body.btnText, 80);
  if (body.workerId !== undefined) out.workerId = cleanStr(String(body.workerId ?? ""), 500);
  if (body.terms !== undefined) out.terms = cleanStr(body.terms, 1000);
  if (body.cancellationPolicy !== undefined) out.cancellationPolicy = cleanStr(body.cancellationPolicy, 600);
  if (body.city !== undefined) out.city = cleanStr(body.city, 300);

  if (body.features !== undefined) {
    if (Array.isArray(body.features)) {
      out.features = body.features.map((f) => cleanStr(String(f ?? ""), 200)).filter(Boolean).slice(0, 30);
    } else if (typeof body.features === "string") {
      out.features = body.features.split(",").map((f) => f.trim().slice(0, 200)).filter(Boolean).slice(0, 30);
    } else {
      return { error: "features must be an array of strings or comma-separated string." };
    }
  }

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

  if (body.limitPerUser !== undefined) {
    if (body.limitPerUser === "" || body.limitPerUser === null) {
      out.limitPerUser = null;
    } else {
      const lim = Number(body.limitPerUser);
      if (!Number.isInteger(lim) || lim < 1 || lim > 1000) {
        return { error: "limitPerUser must be a positive integer or null." };
      }
      out.limitPerUser = lim;
    }
  }

  return { data: out };
}

export const getPlans = async (req, res) => {
  try {
    const isAdminView = req.query.adminView === "true" && req.user?.role === "admin";
    const allPlans = await Plan.find({}).sort({ createdAt: -1 }).lean();
    const todayIST = getISTDateStr();

    const filtered = isAdminView
      ? allPlans
      : allPlans.filter((p) => isOfferOrPlanActive(p, todayIST));

    const sanitizedPlans = filtered.map((doc) => ({
      ...doc,
      color: sanitizePlanColor(doc.color),
      ...(isAdminView ? { currentlyActive: isOfferOrPlanActive(doc, todayIST) } : {}),
    }));
    return res.status(200).json(sanitizedPlans);
  } catch (error) {
    console.error("[getPlans] Error:", error.message);
    return res.status(500).json({ error: "Failed to load plans." });
  }
};

export const createPlan = async (req, res) => {
  try {
    const { data, error } = sanitizePlanPayload(req.body, false);
    if (error) return res.status(400).json({ error });

    const existingPlan = await Plan.findOne({ title: new RegExp(`^${escapeRegex(data.title)}$`, "i") });
    if (existingPlan) {
      return res.status(409).json({ error: "A subscription plan with this title already exists." });
    }

    const plan = await Plan.create(data);
    return res.status(201).json({ success: true, plan });
  } catch (error) {
    console.error("[createPlan] Error:", error.message);
    return res.status(400).json({ error: "Failed to create plan." });
  }
};

export const updatePlan = async (req, res) => {
  try {
    if (!isHexObjectId(req.params.id)) {
      return res.status(400).json({ error: "Invalid plan ID." });
    }
    const existing = await Plan.findById(req.params.id).lean();
    if (!existing) {
      return res.status(404).json({ error: "Plan not found." });
    }

    const { data, error } = sanitizePlanPayload(req.body, true);
    if (error) return res.status(400).json({ error });

    const mergedStart = data.startDate !== undefined ? data.startDate : (existing.startDate || "");
    const mergedEnd = data.endDate !== undefined ? data.endDate : (existing.endDate || "");
    if (mergedStart && mergedEnd) {
      const s = parseDateToISTDay(mergedStart);
      const e = parseDateToISTDay(mergedEnd);
      if (s && e && s !== "invalid" && e !== "invalid" && s > e) {
        return res.status(400).json({ error: "startDate cannot be after endDate." });
      }
    }

    if (data.title) {
      const dup = await Plan.findOne({
        _id: { $ne: req.params.id },
        title: new RegExp(`^${escapeRegex(data.title)}$`, "i")
      });
      if (dup) {
        return res.status(409).json({ error: "A subscription plan with this title already exists." });
      }
    }

    const plan = await Plan.findByIdAndUpdate(
      req.params.id,
      { $set: data },
      { returnDocument: "after", runValidators: true }
    );
    return res.status(200).json({ success: true, plan });
  } catch (error) {
    console.error("[updatePlan] Error:", error.message);
    return res.status(400).json({ error: "Failed to update plan." });
  }
};

export const deletePlan = async (req, res) => {
  try {
    if (!isHexObjectId(req.params.id)) {
      return res.status(400).json({ error: "Invalid plan ID." });
    }
    const deleted = await Plan.findByIdAndDelete(req.params.id);
    if (!deleted) {
      return res.status(404).json({ error: "Plan not found." });
    }
    return res.status(200).json({ success: true, message: "Plan deleted" });
  } catch (error) {
    console.error("[deletePlan] Error:", error.message);
    return res.status(400).json({ error: "Failed to delete plan." });
  }
};
