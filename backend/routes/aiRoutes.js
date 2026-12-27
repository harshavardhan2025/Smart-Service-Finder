import express from "express";
import Booking from "../models/Booking.js";
import { protect } from "../middleware/authMiddleware.js";
import { findBestServiceMatch } from "../controllers/chatController.js";

const router = express.Router();

// 🧠 AI RECOMMENDATION SYSTEM (strictly authenticated — protects user booking/medical history!)
router.get("/recommendations", protect, async (req, res) => {
  try {
    const requestedId = typeof req.query.user_id === "string" ? req.query.user_id.trim() : req.user._id.toString();
    const isAdmin = req.user.role === "admin";
    if (!isAdmin && requestedId !== req.user._id.toString()) {
      return res.status(403).json({ error: "Access denied." });
    }

    const userBookings = await Booking.find({
      customer_id: requestedId,
      status: { $nin: ["Cancelled", "Rejected"] },
    })
      .select("service")
      .sort({ createdAt: -1 })
      .limit(200)
      .lean();

    const fallbackRecs = ["House Cleaning", "Electrical", "AC Repair"];
    if (!userBookings || userBookings.length === 0) {
      return res.status(200).json({
        success: true,
        recommendations: fallbackRecs,
        basis: "Popular trending services in your city",
      });
    }

    const serviceCounts = new Map();
    for (const b of userBookings) {
      const s = typeof b.service === "string" ? b.service.trim() : "";
      if (!s) continue;
      serviceCounts.set(s, (serviceCounts.get(s) || 0) + 1);
    }

    let favoriteService = "";
    let maxCount = 0;
    for (const [s, count] of serviceCounts.entries()) {
      if (count > maxCount) {
        maxCount = count;
        favoriteService = s;
      }
    }

    const rules = new Map([
      ["Carpentry", ["Interior Painting", "House Cleaning"]],
      ["Plumbing", ["House Cleaning", "Electrical"]],
      ["Electrical", ["AC Repair", "Washing Machine"]],
      ["AC Repair", ["Electrical", "House Cleaning"]],
      ["House Cleaning", ["Plumbing", "Carpentry"]],
      ["Doctors", ["House Cleaning", "Water Purifier"]],
      ["Doctors & Medical", ["House Cleaning", "Water Purifier"]],
      ["Interior Painting", ["Carpentry", "House Cleaning"]],
      ["Painting", ["Carpentry", "House Cleaning"]],
    ]);

    const recs = rules.get(favoriteService) || ["House Cleaning", "Electrical"];
    return res.status(200).json({
      success: true,
      recommendations: recs,
      basis: favoriteService ? `Based on your frequent booking of ${favoriteService} services` : "Popular trending services",
    });
  } catch (error) {
    console.error("[AI Recommendations] Error:", error.message);
    return res.status(500).json({ error: "Failed to generate recommendations." });
  }
});

// 🤖 AI SEMANTIC SEARCH QUERY EXPANSION
router.get("/search", async (req, res) => {
  try {
    const rawQ = typeof req.query.q === "string" ? req.query.q.trim().slice(0, 100) : "";
    if (!rawQ) {
      return res.status(200).json({ success: true, services: [] });
    }
    const qLower = rawQ.toLowerCase();
    const matchedServices = [];

    const fuzzyMatch = findBestServiceMatch(qLower);
    if (fuzzyMatch) matchedServices.push(fuzzyMatch);

    const semanticMap = {
      plumb: ["Plumbing"], pipe: ["Plumbing"], leak: ["Plumbing"], clog: ["Plumbing"],
      sink: ["Plumbing"], water: ["Plumbing", "Water Purifier"], tap: ["Plumbing"],
      drain: ["Plumbing"], basin: ["Plumbing"], toilet: ["Plumbing"], shower: ["Plumbing"], faucet: ["Plumbing"],
      electr: ["Electrical"], wire: ["Electrical"], short: ["Electrical"], switch: ["Electrical"],
      light: ["Electrical"], fan: ["Electrical"], power: ["Electrical"], current: ["Electrical"],
      shock: ["Electrical"], bulb: ["Electrical"], fuse: ["Electrical"], socket: ["Electrical"], meter: ["Electrical"],
      carpen: ["Carpentry"], wood: ["Carpentry", "Wood Polishing"], door: ["Carpentry"], table: ["Carpentry"],
      chair: ["Carpentry"], sofa: ["Carpentry"], furniture: ["Carpentry"], wardrobe: ["Carpentry"],
      cabinet: ["Carpentry"], latch: ["Carpentry"], lock: ["Carpentry"], handle: ["Carpentry"], polish: ["Wood Polishing"],
      paint: ["Interior Painting", "Exterior Painting", "Wood Polishing"],
      wall: ["Interior Painting", "Exterior Painting", "Wall Putty Coating", "Wallpaper Installation"],
      putty: ["Wall Putty Coating"], wallpaper: ["Wallpaper Installation"],
      color: ["Interior Painting", "Exterior Painting"], texture: ["Texture & Designer Finishers"],
      clean: ["House Cleaning", "Floor cleaning", "Utensils Cleaning", "Car Wash", "Bike Wash"],
      sweep: ["House Cleaning", "Floor cleaning"], mop: ["Floor cleaning", "House Cleaning"],
      floor: ["Floor cleaning", "House Cleaning"], house: ["House Cleaning"], vacuum: ["House Cleaning"],
      dish: ["Utensils Cleaning"], utensil: ["Utensils Cleaning"],
      wash: ["Car Wash", "Bike Wash", "Utensils Cleaning", "Washing Machine"],
      car: ["Car Wash", "Four-Wheeler (Cars)"], bike: ["Bike Wash", "Two-Wheeler (Bikes)"],
      scooter: ["Bike Wash", "Two-Wheeler (Bikes)"], mechanic: ["Two-Wheeler (Bikes)", "Four-Wheeler (Cars)", "Others (Heavy)"],
      puncture: ["Two-Wheeler (Bikes)", "Four-Wheeler (Cars)"], heavy: ["Others (Heavy)"], truck: ["Others (Heavy)"],
      ac: ["AC Repair"], conditioner: ["AC Repair"], cool: ["AC Repair", "Refrigerator"],
      hot: ["Geyser"], fridge: ["Refrigerator"], refrigerator: ["Refrigerator"], freezer: ["Refrigerator"],
      geyser: ["Geyser"], heater: ["Geyser"], boiler: ["Geyser"],
      machine: ["Washing Machine"], washing: ["Washing Machine"], dryer: ["Washing Machine"],
      grinder: ["Grinder"], mixer: ["Mixer"], juicer: ["Mixer"], purifier: ["Water Purifier"], filter: ["Water Purifier"],
      doctor: ["Doctors"], medical: ["Doctors"], physician: ["Doctors"], clinic: ["Doctors"],
      hospital: ["Doctors"], medicine: ["Doctors"], fever: ["Doctors"], sick: ["Doctors"], pain: ["Doctors"],
      beauty: ["Beauty, Salon & Spa"], salon: ["Beauty, Salon & Spa"], spa: ["Beauty, Salon & Spa"],
      makeup: ["Makeup", "Beauty, Salon & Spa"], facial: ["Beauty, Salon & Spa"], haircut: ["Beauty, Salon & Spa"],
      massage: ["Beauty, Salon & Spa"], bride: ["Makeup", "Mehandi", "Photography"],
      henna: ["Mehandi"], mehandi: ["Mehandi"], mehendi: ["Mehandi"],
      photo: ["Photography"], video: ["Photography"], camera: ["Photography"], shoot: ["Photography"],
      wedding: ["Photography", "Decor", "Mehandi", "Makeup"], decor: ["Decor"], decoration: ["Decor"],
      purohit: ["Purohit"], priest: ["Purohit"], pandit: ["Purohit"], pooja: ["Purohit"],
    };

    for (const [keyword, services] of Object.entries(semanticMap)) {
      const kwMatch = keyword.length <= 3
        ? new RegExp(`\\b${keyword}\\b`, "i").test(qLower)
        : qLower.includes(keyword);
      const revMatch = qLower.length >= 3 && keyword.includes(qLower);
      if (kwMatch || revMatch) {
        for (const s of services) {
          if (!matchedServices.includes(s)) matchedServices.push(s);
        }
      }
    }

    return res.status(200).json({ success: true, services: matchedServices });
  } catch (error) {
    console.error("[AI Search] Error:", error.message);
    return res.status(500).json({ error: "Search failed." });
  }
});

export default router;
