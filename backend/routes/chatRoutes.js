import express from "express";
import rateLimit from "express-rate-limit";
import { proxyChat, getBookingMessages, sendBookingMessage } from "../controllers/chatController.js";
import { protect } from "../middleware/authMiddleware.js";

const router = express.Router();

const isDev = process.env.NODE_ENV === "development";
const aiChatLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: isDev ? 300 : 40,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "Too many AI chat requests. Please wait a bit and try again." },
});

router.post("/", aiChatLimiter, proxyChat);
router.get("/booking/:bookingId", protect, getBookingMessages);
router.post("/booking/:bookingId", protect, sendBookingMessage);

export default router;
