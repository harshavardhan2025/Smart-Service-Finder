import express from "express";
import { getTransactions, createTransaction } from "../controllers/transactionController.js";
import { protect, adminOnly } from "../middleware/authMiddleware.js";

const router = express.Router();

router.get("/", protect, getTransactions);
router.post("/", protect, adminOnly, createTransaction);

export default router;
