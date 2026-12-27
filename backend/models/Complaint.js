import mongoose from "mongoose";

const complaintSchema = new mongoose.Schema({
  booking_id: { type: String },
  issue_type: { type: String, required: true },
  description: { type: String },
  reported_by: { type: String },
  reported_by_id: { type: String },
  reported_by_name: { type: String },
  status: { type: String, default: "Under Review" },
  admin_verdict: { type: String, default: "Pending" },
  refundAmount: { type: Number, default: 0 },
  resolvedAt: { type: Date },
  resolvedBy: { type: String }
}, { timestamps: true });

complaintSchema.index({ booking_id: 1, status: 1 });
complaintSchema.index({ reported_by_id: 1, createdAt: -1 });

const Complaint = mongoose.model("Complaint", complaintSchema);
export default Complaint;
