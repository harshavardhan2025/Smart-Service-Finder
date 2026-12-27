import express from "express";
import { getOffers, createOffer, updateOffer, deleteOffer, validateOffer } from "../controllers/offerController.js";
import { protect, adminOnly, optionalProtect } from "../middleware/authMiddleware.js";

const router = express.Router();

router.get("/", optionalProtect, getOffers);
router.post("/validate", protect, validateOffer);
router.post("/", protect, adminOnly, createOffer);
router.patch("/:id", protect, adminOnly, updateOffer);
router.delete("/:id", protect, adminOnly, deleteOffer);

export default router;
