import express from "express";
import {
  getWorkers,
  getMyWorkerProfile,
  getNearbyWorkers,
  updateWorker,
  deleteWorker,
  createWorker,
  geocodeLocation,
  sendMoneyToWorker,
  getIpLocation,
} from "../controllers/workerController.js";
import { protect, adminOnly, optionalProtect } from "../middleware/authMiddleware.js";

const router = express.Router();

router.get("/me", protect, getMyWorkerProfile);
router.get("/geocode", geocodeLocation);
router.get("/ip-location", getIpLocation);
router.get("/nearby", getNearbyWorkers);
router.get("/", optionalProtect, getWorkers);
router.post("/", protect, adminOnly, createWorker);
router.patch("/:id", protect, updateWorker);
router.delete("/:id", protect, adminOnly, deleteWorker);
router.post("/:id/send-money", protect, adminOnly, sendMoneyToWorker);

export default router;
