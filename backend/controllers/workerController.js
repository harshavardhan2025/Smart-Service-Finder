import net from "net";
import Worker from "../models/Worker.js";
import User from "../models/User.js";
import Transaction from "../models/Transaction.js";
import Notification from "../models/Notification.js";
import AuditLog from "../models/AuditLog.js";
import { haversineKm, geocodeCity, getPriceMultiplier, isValidCoords } from "../utils/geoUtils.js";
import { getCache, setCache, getVersion, invalidateVersion } from "../config/redisClient.js";
import {
  isHexObjectId,
  escapeRegex,
  parseMoney,
  parseStrictPositiveAmount,
  cleanStr,
  clampPagination,
  redactSensitive,
} from "../utils/commonUtils.js";

// Bounded LRU spatial cache (prevents OOM & Object.prototype collisions)
const AI_RADIUS_CACHE_MAX = 200;
const AI_RADIUS_CACHE_TTL_MS = 24 * 60 * 60 * 1000;
const aiRadiusCache = new Map();

function getCachedAreas(key) {
  const entry = aiRadiusCache.get(key);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    aiRadiusCache.delete(key);
    return null;
  }
  aiRadiusCache.delete(key);
  aiRadiusCache.set(key, entry);
  return entry.value;
}

function setCachedAreas(key, value) {
  if (aiRadiusCache.size >= AI_RADIUS_CACHE_MAX) {
    const oldest = aiRadiusCache.keys().next().value;
    if (oldest !== undefined) aiRadiusCache.delete(oldest);
  }
  aiRadiusCache.set(key, { value, expiresAt: Date.now() + AI_RADIUS_CACHE_TTL_MS });
}

const LOCAL_CLUSTER_FALLBACKS = {
  "rajahmundry": ["rajahmundry", "kovvur", "dowleswaram", "diwancheruvu", "hukumpeeta", "kadiam", "morampudi", "bomuru", "lalacheruvu", "pidimgoyyi"],
  "kakinada": ["kakinada", "samalkot", "peddapuram", "pithapuram", "karanampetta", "sarpavaram", "chollangi", "ramanayyapeta", "turangi", "yanam"],
  "new delhi": ["new delhi", "noida", "gurugram", "ghaziabad", "faridabad", "dwarka", "rohini", "saket", "vasant kunj", "connaught place", "karol bagh"],
  "hyderabad": ["hyderabad", "secunderabad", "gachibowli", "hitech city", "madhapur", "kondapur", "kukatpally", "begumpet", "banjara hills", "jubilee hills"],
};

const PUBLIC_WORKER_FIELDS = "_id name service city location lat lon rating reviews price status experience";
const ADMIN_WORKER_FIELDS = "_id name email phone service city location lat lon rating reviews price status experience walletBalance";

const getSurroundingAreasDynamically = async (cityName, lat, lon) => {
  const normName = cityName.toLowerCase().trim();
  const areas = [normName];
  try {
    const offsets = [
      { dLat: 0.012, dLon: 0.012 },
      { dLat: -0.012, dLon: -0.012 },
      { dLat: 0.02, dLon: -0.02 },
      { dLat: -0.02, dLon: 0.02 },
    ];

    const results = await Promise.all(
      offsets.map(async (offset) => {
        try {
          const reverseUrl = `https://photon.komoot.io/reverse?lon=${lon + offset.dLon}&lat=${lat + offset.dLat}`;
          const res = await fetch(reverseUrl, { signal: AbortSignal.timeout(1200) });
          if (res.ok) {
            const data = await res.json();
            const f = data?.features?.[0];
            if (f?.properties) {
              return f.properties.name || f.properties.street || f.properties.district || f.properties.city;
            }
          }
        } catch {
          // ignore individual lookup timeouts
        }
        return null;
      })
    );

    for (const name of results) {
      if (typeof name === "string" && name.length > 2 && !areas.includes(name.toLowerCase())) {
        areas.push(name.toLowerCase());
      }
    }
  } catch (err) {
    console.warn("Failed to dynamically fetch surrounding areas:", err.message);
  }
  return [...new Set(areas)].slice(0, 15);
};

const analyzeLocationWithAi = async (cityName) => {
  const normName = cityName.toLowerCase().trim().slice(0, 80);
  if (!normName) return [];

  const cached = getCachedAreas(normName);
  if (cached) return cached;

  if (Object.hasOwn(LOCAL_CLUSTER_FALLBACKS, normName)) {
    setCachedAreas(normName, LOCAL_CLUSTER_FALLBACKS[normName]);
    return LOCAL_CLUSTER_FALLBACKS[normName];
  }

  const coords = await geocodeCity(normName);
  if (coords && isValidCoords(coords.lat, coords.lon)) {
    const dynamicAreas = await getSurroundingAreasDynamically(normName, coords.lat, coords.lon);
    if (dynamicAreas.length > 1) {
      setCachedAreas(normName, dynamicAreas);
      return dynamicAreas;
    }
  }

  setCachedAreas(normName, [normName]);
  return [normName];
};

/**
 * GET /api/workers/me — authenticated worker's own full profile (including walletBalance & status).
 */
export const getMyWorkerProfile = async (req, res) => {
  try {
    let worker = null;
    if (req.user.workerProfileId && isHexObjectId(String(req.user.workerProfileId))) {
      worker = await Worker.findById(req.user.workerProfileId).lean();
    }
    if (!worker && req.user.email) {
      worker = await Worker.findOne({ email: new RegExp(`^${escapeRegex(req.user.email)}$`, "i") }).lean();
    }
    if (!worker) {
      return res.status(404).json({ error: "No worker profile associated with this account." });
    }
    return res.status(200).json(worker);
  } catch (error) {
    console.error("[getMyWorkerProfile] Error:", error.message);
    return res.status(500).json({ error: "Failed to load worker profile." });
  }
};

export const getWorkers = async (req, res) => {
  try {
    const city = typeof req.query.city === "string" ? req.query.city.trim().slice(0, 80) : "";
    const service = typeof req.query.service === "string" ? req.query.service.trim().slice(0, 80) : "";
    const isAdminView = req.query.adminView === "true" && req.user?.role === "admin";
    const hasPagination = req.query.page !== undefined || req.query.limit !== undefined;
    const { page, limit, skip } = clampPagination(req.query.page, req.query.limit, 100, 300);

    const version = await getVersion("workers");
    const cacheKey = `workers:list:v${version}:${encodeURIComponent(city)}:${encodeURIComponent(service)}:${isAdminView ? "admin" : "pub"}:${hasPagination ? `${page}:${limit}` : "all"}`;

    const cachedData = await getCache(cacheKey);
    if (Array.isArray(cachedData)) {
      return res.status(200).json(cachedData);
    }

    const andConditions = [];

    if (city) {
      const aiGeneratedLocations = await analyzeLocationWithAi(city);
      const targetLocations = aiGeneratedLocations
        .map((loc) => loc.trim())
        .filter(Boolean)
        .map((loc) => new RegExp(escapeRegex(loc), "i"));

      if (targetLocations.length > 0) {
        andConditions.push({
          $or: [
            { city: { $in: targetLocations } },
            { location: { $in: targetLocations } },
          ],
        });
      }
    }

    if (service) {
      // Escaped regex ensures "Two-Wheeler (Bikes)", "Four-Wheeler (Cars)", "Others (Heavy)" match accurately!
      andConditions.push({ service: new RegExp(escapeRegex(service), "i") });
    }

    if (!isAdminView) {
      andConditions.push({ status: "Active" });
    }

    const filter = andConditions.length > 0 ? { $and: andConditions } : {};
    const fields = isAdminView ? ADMIN_WORKER_FIELDS : PUBLIC_WORKER_FIELDS;

    let query = Worker.find(filter).select(fields).sort({ rating: -1 });
    if (hasPagination) {
      query = query.skip(skip).limit(limit);
    } else {
      query = query.limit(500);
    }

    const workers = await query.lean();
    await setCache(cacheKey, workers, workers.length > 0 ? 120 : 30);

    return res.status(200).json(workers);
  } catch (error) {
    console.error("[getWorkers] Error:", error.message);
    return res.status(500).json({ error: "Failed to load workers." });
  }
};

export const getNearbyWorkers = async (req, res) => {
  try {
    const userLat = Number.parseFloat(String(req.query.lat ?? ""));
    const userLng = Number.parseFloat(String(req.query.lng ?? ""));
    const rawRadius = Number.parseFloat(String(req.query.radius ?? "40"));
    const radius = Number.isFinite(rawRadius) ? Math.min(200, Math.max(1, rawRadius)) : 40;
    const service = typeof req.query.service === "string" ? req.query.service.trim().slice(0, 80) : "";
    const targetCity = typeof req.query.city === "string" ? req.query.city.trim().slice(0, 80) : "";

    if (!isValidCoords(userLat, userLng)) {
      return res.status(400).json({ error: "Valid lat (-90..90) and lng (-180..180) query params are required." });
    }

    const version = await getVersion("workers");
    const cacheKey = `workers:nearby:v${version}:${userLat.toFixed(3)}:${userLng.toFixed(3)}:${radius}:${encodeURIComponent(service)}:${encodeURIComponent(targetCity)}`;
    const cachedData = await getCache(cacheKey);
    if (Array.isArray(cachedData)) {
      return res.status(200).json(cachedData);
    }

    const filter = { status: "Active" };
    if (service) {
      filter.service = new RegExp(escapeRegex(service), "i");
    }

    const allWorkers = await Worker.find(filter).select(PUBLIC_WORKER_FIELDS).limit(500).lean();

    // Cap background auto-healing to max 5 geocoder calls per request to prevent external API storms
    let healBudget = 5;
    const targetCityLower = targetCity.split(",")[0].trim().toLowerCase();

    const withCoords = [];
    for (const w of allWorkers) {
      let lat = w.lat;
      let lon = w.lon;

      if (!isValidCoords(lat, lon) && healBudget > 0) {
        let cityStr = "";
        if (w.location && w.city) {
          cityStr = w.location.toLowerCase().trim() !== w.city.toLowerCase().trim()
            ? `${w.location}, ${w.city}`
            : w.city;
        } else {
          cityStr = w.location || w.city || "";
        }
        if (cityStr) {
          healBudget--;
          try {
            const coords = (await geocodeCity(cityStr)) || (w.city ? await geocodeCity(w.city) : null);
            if (coords && isValidCoords(coords.lat, coords.lon)) {
              lat = coords.lat;
              lon = coords.lon;
              Worker.findByIdAndUpdate(w._id, { $set: { lat, lon } }).catch(() => {});
            }
          } catch {
            // non-fatal
          }
        }
      }

      const distanceKm = isValidCoords(lat, lon) ? haversineKm(userLat, userLng, lat, lon) : null;
      const workerCityLower = String(w.city || "").split(",")[0].trim().toLowerCase();
      const cityMatch = targetCityLower.length >= 2 && workerCityLower === targetCityLower;

      if (distanceKm === null && !cityMatch) continue;
      if (distanceKm !== null && distanceKm > radius) continue;

      withCoords.push({
        ...w,
        ...(isValidCoords(lat, lon) ? { lat, lon, lng: lon } : {}),
        distanceKm: distanceKm !== null ? Math.round(distanceKm * 10) / 10 : null,
      });
    }

    const nearby = withCoords.sort((a, b) => {
      if (a.distanceKm === null && b.distanceKm === null) return (b.rating || 0) - (a.rating || 0);
      if (a.distanceKm === null) return 1;
      if (b.distanceKm === null) return -1;
      return a.distanceKm - b.distanceKm;
    });

    await setCache(cacheKey, nearby, nearby.length > 0 ? 120 : 30);
    return res.status(200).json(nearby);
  } catch (error) {
    console.error("[getNearbyWorkers] Error:", error.message);
    return res.status(500).json({ error: "Failed to load nearby workers." });
  }
};

export const updateWorker = async (req, res) => {
  try {
    if (!isHexObjectId(req.params.id)) {
      return res.status(400).json({ error: "Invalid worker ID." });
    }
    const worker = await Worker.findById(req.params.id);
    if (!worker) {
      return res.status(404).json({ error: "Worker profile not found." });
    }

    const isAdmin = req.user.role === "admin";
    const isOwner =
      (req.user.workerProfileId && req.user.workerProfileId.toString() === worker._id.toString()) ||
      (Boolean(req.user.email) && Boolean(worker.email) && req.user.email.toLowerCase() === worker.email.toLowerCase());

    if (!isAdmin && !isOwner) {
      return res.status(403).json({ error: "Access denied. You can only update your own profile." });
    }

    const oldSnapshot = { name: worker.name, city: worker.city, price: worker.price, status: worker.status, service: worker.service };

    if (!isAdmin) {
      if (req.body.name !== undefined) {
        const name = cleanStr(req.body.name, 120);
        if (!name) return res.status(400).json({ error: "Name cannot be empty." });
        worker.name = name;
      }
      if (req.body.city !== undefined) {
        const city = cleanStr(req.body.city, 100);
        if (!city) return res.status(400).json({ error: "City cannot be empty." });
        worker.city = city;
      }
      if (req.body.status !== undefined) {
        if (typeof worker.status === "string" && worker.status.trim().toLowerCase() === "blocked") {
          return res.status(403).json({ error: "Blocked accounts cannot be self-reactivated. Contact admin." });
        }
        if (["Active", "Inactive"].includes(req.body.status)) {
          worker.status = req.body.status;
        }
      }
    } else {
      // Explicit allowlist for admin — prevents mutating _id, walletBalance, ratingSum, __proto__
      if (req.body.name !== undefined) {
        const name = cleanStr(req.body.name, 120);
        if (!name) return res.status(400).json({ error: "Name cannot be empty." });
        worker.name = name;
      }
      if (req.body.city !== undefined) {
        const city = cleanStr(req.body.city, 100);
        if (city) worker.city = city;
      }
      if (req.body.location !== undefined) worker.location = cleanStr(req.body.location, 150);
      if (req.body.service !== undefined) {
        const s = cleanStr(req.body.service, 100);
        if (s) worker.service = s;
      }
      if (req.body.phone !== undefined) worker.phone = cleanStr(String(req.body.phone ?? ""), 20);
      if (req.body.experience !== undefined) worker.experience = cleanStr(String(req.body.experience ?? ""), 50);
      if (req.body.status !== undefined) {
        if (!["Active", "Inactive", "Blocked"].includes(req.body.status)) {
          return res.status(400).json({ error: "Invalid worker status." });
        }
        worker.status = req.body.status;
      }
      if (req.body.price !== undefined) {
        const price = parseMoney(req.body.price);
        if (!Number.isFinite(price) || price <= 0 || price > 1000000) {
          return res.status(400).json({ error: "Worker price must be a positive finite amount." });
        }
        worker.price = price;
      }
    }

    await worker.save();

    if (req.body.name !== undefined && worker.email) {
      await User.findOneAndUpdate(
        { email: new RegExp(`^${escapeRegex(worker.email)}$`, "i") },
        { $set: { name: worker.name } }
      ).catch(() => {});
    }

    if (isAdmin && worker.status === "Blocked" && worker.email) {
      await User.findOneAndUpdate(
        { email: new RegExp(`^${escapeRegex(worker.email)}$`, "i") },
        { $set: { status: "Blocked" }, $inc: { tokenVersion: 1 } }
      ).catch(() => {});
    }

    if (isAdmin) {
      AuditLog.create({
        performed_by: req.user.email || req.user._id.toString(),
        action_type: "WORKER_UPDATE",
        target_id: worker._id.toString(),
        old_value: redactSensitive(oldSnapshot),
        new_value: { name: worker.name, city: worker.city, price: worker.price, status: worker.status, service: worker.service },
      }).catch(() => {});
    }

    await invalidateVersion("workers");
    return res.status(200).json({ success: true, worker });
  } catch (error) {
    console.error("[updateWorker] Error:", error.message);
    return res.status(400).json({ error: "Failed to update worker profile." });
  }
};

export const deleteWorker = async (req, res) => {
  try {
    if (!isHexObjectId(req.params.id)) {
      return res.status(400).json({ error: "Invalid worker ID." });
    }
    const deleted = await Worker.findByIdAndDelete(req.params.id);
    if (!deleted) {
      return res.status(404).json({ error: "Worker not found." });
    }

    await User.updateOne(
      { workerProfileId: deleted._id },
      { $set: { isWorker: false, workerProfileId: null } }
    ).catch(() => {});

    AuditLog.create({
      performed_by: req.user.email || req.user._id.toString(),
      action_type: "WORKER_DELETION",
      target_id: req.params.id,
      old_value: { name: deleted.name, email: deleted.email, service: deleted.service },
    }).catch(() => {});

    await invalidateVersion("workers");
    return res.status(200).json({ success: true, message: "Worker profile deleted" });
  } catch (error) {
    console.error("[deleteWorker] Error:", error.message);
    return res.status(400).json({ error: "Failed to delete worker." });
  }
};

export const createWorker = async (req, res) => {
  try {
    const name = cleanStr(req.body.name, 120);
    const service = cleanStr(req.body.service, 100);
    const email = typeof req.body.email === "string" ? req.body.email.trim().toLowerCase() : "";
    const city = cleanStr(req.body.city, 100) || "Kakinada";
    const location = cleanStr(req.body.location, 150) || undefined;
    const phone = cleanStr(String(req.body.phone ?? ""), 20);
    const experience = cleanStr(String(req.body.experience ?? "2+ Years"), 50);

    if (!name || !service) {
      return res.status(400).json({ error: "Worker name and service are required." });
    }

    let price = 350;
    if (req.body.price !== undefined && req.body.price !== null && req.body.price !== "") {
      const parsed = parseMoney(req.body.price);
      if (!Number.isFinite(parsed) || parsed <= 0 || parsed > 1000000) {
        return res.status(400).json({ error: "Worker price must be a positive finite amount." });
      }
      price = parsed;
    }

    const status = ["Active", "Inactive", "Blocked"].includes(req.body.status) ? req.body.status : "Active";

    const worker = await Worker.create({
      name,
      ...(email ? { email } : {}),
      phone,
      service,
      city,
      location,
      experience,
      price,
      rating: 2.7,
      ratingSum: 0,
      reviews: 0,
      walletBalance: 0,
      status,
    });

    await invalidateVersion("workers");
    return res.status(201).json(worker);
  } catch (error) {
    if (error?.code === 11000) {
      return res.status(409).json({ error: "A worker with this email already exists." });
    }
    console.error("[createWorker] Error:", error.message);
    return res.status(400).json({ error: "Failed to create worker." });
  }
};

export const geocodeLocation = async (req, res) => {
  try {
    const query = typeof req.query.q === "string" ? req.query.q.trim().slice(0, 120) : "";
    if (!query) {
      return res.status(400).json({ error: "q query param is required." });
    }

    const coords = await geocodeCity(query);
    if (coords) {
      const city = coords.city || query.charAt(0).toUpperCase() + query.slice(1);
      const label = coords.label || city;
      const priceMultiplier = getPriceMultiplier(city);
      return res.status(200).json({ lat: coords.lat, lon: coords.lon, label, city, priceMultiplier });
    }
    return res.status(404).json({ error: "Location not found." });
  } catch (error) {
    console.error("[geocodeLocation] Error:", error.message);
    return res.status(500).json({ error: "Geocoding failed." });
  }
};

export const sendMoneyToWorker = async (req, res) => {
  try {
    if (!isHexObjectId(req.params.id)) {
      return res.status(400).json({ error: "Invalid worker ID." });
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
        const w = await Worker.findById(req.params.id).select("walletBalance").lean();
        return res.status(200).json({
          success: true,
          duplicate: true,
          message: "Transfer already processed.",
          walletBalance: w?.walletBalance ?? 0,
        });
      }
    }

    // Atomic pipeline update — prevents lost updates & skips unnecessary pre("save") geocoding!
    const worker = await Worker.findOneAndUpdate(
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
    );

    if (!worker) {
      return res.status(404).json({ error: "Worker not found." });
    }

    await Transaction.create({
      customer: "Admin Deposit",
      worker: worker.name,
      worker_id: worker._id.toString(),
      service: reason,
      amount: numAmount,
      status: "Paid Out",
      method: "Admin Adjustment",
      idempotencyKey,
    }).catch((err) => console.error("[sendMoneyToWorker] Transaction log failed:", err.message));

    const workerUser = await User.findOne({
      $or: [
        { workerProfileId: worker._id },
        ...(worker.email ? [{ email: new RegExp(`^${escapeRegex(worker.email)}$`, "i") }] : []),
      ],
    }).select("_id").lean();

    if (workerUser) {
      Notification.create({
        role: "worker",
        user_id: workerUser._id.toString(),
        title: "💰 Money Received from Admin",
        message: `Admin has credited ₹${numAmount} to your wallet. Note: ${reason}`,
        type: "success",
        is_read: false,
      }).catch(() => {});
    }

    AuditLog.create({
      performed_by: req.user.email || req.user._id.toString(),
      action_type: "ADMIN_WORKER_CREDIT",
      target_id: worker._id.toString(),
      new_value: { amount: numAmount, reason, newBalance: worker.walletBalance },
    }).catch(() => {});

    await invalidateVersion("workers");
    return res.status(200).json({
      success: true,
      message: `Successfully sent ₹${numAmount} to worker ${worker.name}.`,
      walletBalance: worker.walletBalance,
    });
  } catch (error) {
    console.error("[sendMoneyToWorker] Error:", error.message);
    return res.status(500).json({ error: "Failed to transfer funds." });
  }
};

export const getIpLocation = async (req, res) => {
  const defaultLoc = {
    lat: 16.98906,
    lon: 82.24747,
    city: "Kakinada",
    label: "Kakinada, Andhra Pradesh, India",
  };
  try {
    let ip = req.ip || req.socket?.remoteAddress || "";
    if (ip.startsWith("::ffff:")) {
      ip = ip.slice(7);
    }
    if (ip.includes(",")) {
      ip = ip.split(",")[0].trim();
    }
    // Validate strictly with net.isIP to eliminate SSRF/path injection
    if (!net.isIP(ip) || ip === "::1" || ip === "127.0.0.1" || ip.startsWith("10.") || ip.startsWith("192.168.") || ip.startsWith("172.16.")) {
      return res.status(200).json(defaultLoc);
    }

    const response = await fetch(`https://ipapi.co/${encodeURIComponent(ip)}/json/`, {
      signal: AbortSignal.timeout(2000),
    });
    if (response.ok) {
      const data = await response.json();
      const lat = Number(data.latitude);
      const lon = Number(data.longitude);
      if (isValidCoords(lat, lon)) {
        return res.status(200).json({
          lat,
          lon,
          city: data.city || "Kakinada",
          label: [data.city, data.region, data.country_name || "India"].filter(Boolean).join(", "),
        });
      }
    }
    return res.status(200).json(defaultLoc);
  } catch {
    return res.status(200).json(defaultLoc);
  }
};
