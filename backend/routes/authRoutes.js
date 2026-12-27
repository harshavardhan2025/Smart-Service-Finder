import express from "express";
import rateLimit from "express-rate-limit";
import { registerUser, loginUser, googleAuth, googleMockAuth, joinAsWorker } from "../controllers/authController.js";

const router = express.Router();

const isDev = process.env.NODE_ENV === "development";
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: isDev ? 200 : 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "Too many authentication attempts. Please try again later." }
});

router.post("/register", authLimiter, registerUser);
router.post("/login", authLimiter, loginUser);
router.post("/google", authLimiter, googleAuth);
router.post("/join-as-worker", authLimiter, joinAsWorker);

// Strictly disable mock auth unless explicitly enabled in local development
if (process.env.NODE_ENV === "development" && process.env.ENABLE_MOCK_AUTH === "true") {
  router.post("/google-mock", authLimiter, googleMockAuth);
}

export default router;
