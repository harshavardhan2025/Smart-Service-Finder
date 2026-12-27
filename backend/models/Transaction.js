import mongoose from "mongoose";

const transactionSchema = new mongoose.Schema({
  customer: { type: String },
  worker: { type: String },
  service: { type: String },
  amount: { type: Number, required: true },
  status: { type: String, default: "Paid" },
  method: { type: String, default: "Wallet" },
  customer_id: { type: String },
  worker_id: { type: String },
  booking_id: { type: String },
  planId: { type: String },
  period: { type: String },
  expiresAt: { type: Date },
  isExpired: { type: Boolean, default: false },
  expiredAt: { type: Date },
  idempotencyKey: { type: String }
}, { timestamps: true });

transactionSchema.index({ customer_id: 1, createdAt: -1 });
transactionSchema.index({ worker_id: 1, createdAt: -1 });
transactionSchema.index({ booking_id: 1 });
transactionSchema.index({ idempotencyKey: 1 }, { unique: true, sparse: true });

const Transaction = mongoose.model("Transaction", transactionSchema);
export default Transaction;
