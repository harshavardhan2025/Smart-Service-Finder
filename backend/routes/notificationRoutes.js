import express from "express";
import {
  getNotifications,
  createNotification,
  markAllRead,
  updateNotification,
  getNotificationById,
} from "../controllers/notificationController.js";
import { protect, adminOnly } from "../middleware/authMiddleware.js";

const router = express.Router();

router.get("/", protect, getNotifications);
router.patch("/mark-read", protect, markAllRead);
router.get("/:id", protect, getNotificationById);
router.patch("/:id", protect, updateNotification);
router.post("/", protect, adminOnly, createNotification);

export default router;
