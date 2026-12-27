import Service from "../models/Service.js";
import { getCache, setCache, getVersion, invalidateVersion } from "../config/redisClient.js";
import { isHexObjectId, escapeRegex, cleanStr, parseMoney } from "../utils/commonUtils.js";

export const getServices = async (req, res) => {
  try {
    const version = await getVersion("services");
    const cacheKey = `services:list:v${version}`;

    const cachedData = await getCache(cacheKey);
    if (Array.isArray(cachedData)) {
      return res.status(200).json(cachedData);
    }

    const services = await Service.find({}).limit(200).lean();
    await setCache(cacheKey, services, 300);

    return res.status(200).json(services);
  } catch (error) {
    console.error("[getServices] Error:", error.message);
    return res.status(500).json({ error: "Failed to load services." });
  }
};

export const createService = async (req, res) => {
  try {
    const name = cleanStr(req.body.name, 100);
    if (!name) {
      return res.status(400).json({ error: "Service name must be a non-empty string." });
    }

    const existingService = await Service.findOne({ name: new RegExp(`^${escapeRegex(name)}$`, "i") });
    if (existingService) {
      return res.status(409).json({ error: "A service category with this name already exists." });
    }

    const payload = {
      name,
      icon: cleanStr(req.body.icon, 40) || undefined,
      provider: cleanStr(req.body.provider, 120) || undefined,
      location: cleanStr(req.body.location, 120) || undefined,
      parent_id: typeof req.body.parent_id === "string" ? cleanStr(req.body.parent_id, 60) : undefined,
    };

    if (req.body.price !== undefined && req.body.price !== null && req.body.price !== "") {
      const price = parseMoney(req.body.price);
      if (!Number.isFinite(price) || price < 0 || price > 1000000) {
        return res.status(400).json({ error: "Service price must be a non-negative finite number." });
      }
      payload.price = price;
    }

    if (req.body.rating !== undefined && req.body.rating !== null && req.body.rating !== "") {
      const rating = Number(req.body.rating);
      if (!Number.isFinite(rating) || rating < 0 || rating > 5) {
        return res.status(400).json({ error: "Service rating must be between 0 and 5." });
      }
      payload.rating = rating;
    }

    const service = await Service.create(payload);
    await invalidateVersion("services");

    return res.status(201).json({ success: true, service });
  } catch (error) {
    console.error("[createService] Error:", error.message);
    return res.status(400).json({ error: "Failed to create service." });
  }
};

export const deleteService = async (req, res) => {
  try {
    if (!isHexObjectId(req.params.id)) {
      return res.status(400).json({ error: "Invalid service ID." });
    }
    const deleted = await Service.findByIdAndDelete(req.params.id);
    if (!deleted) {
      return res.status(404).json({ error: "Service category not found." });
    }

    await invalidateVersion("services");
    return res.status(200).json({ success: true, message: "Service category deleted" });
  } catch (error) {
    console.error("[deleteService] Error:", error.message);
    return res.status(400).json({ error: "Failed to delete service." });
  }
};
