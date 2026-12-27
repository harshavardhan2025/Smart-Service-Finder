import mongoose from "mongoose";

const ACTIVE_SLOT_STATUSES = [
  "Pending",
  "Upcoming",
  "Accepted",
  "On the Way",
  "Started",
  "Cancellation Pending",
];

const bookingSchema = new mongoose.Schema({
  customer_id: { type: String, required: true },
  customer_name: { type: String, default: "Active Client" },
  worker_id: { type: String, required: true },
  date: { type: String, required: true },
  time: { type: String, required: true },
  service: { type: String, required: true },
  price: { type: Number, required: true },
  originalPrice: { type: Number },
  couponCode: { type: String, default: "" },
  discountAmount: { type: Number, default: 0 },
  address: { type: String, default: "Pending Dispatch Location" },
  status: { type: String, default: "Upcoming" },
  cancelReason: { type: String },
  rejectReason: { type: String },
  declineReason: { type: String },
  rescheduleCount: { type: Number, default: 0 },
  // Optional fields for atomic financial safety & timezone-exact scheduling (legacy docs unaffected)
  scheduledAt: { type: Date },
  acceptedAt: { type: Date },
  startedAt: { type: Date },
  completedAt: { type: Date },
  slotKey: { type: String },
  paymentStatus: { type: String },
  paymentMethod: { type: String },
  refunded: { type: Boolean, default: false },
  refundedAt: { type: Date },
  refundProcessedBy: { type: String },
  escrowReleased: { type: Boolean, default: false },
  escrowReleasedAt: { type: Date },
  escrowReleasedBy: { type: String },
  idempotencyKey: { type: String },
}, { timestamps: true });

bookingSchema.index({ customer_id: 1 });
bookingSchema.index({ worker_id: 1 });
bookingSchema.index({ status: 1, createdAt: 1 });
bookingSchema.index({ status: 1, startedAt: 1, updatedAt: 1 });
bookingSchema.index({ worker_id: 1, date: 1, time: 1, status: 1 });
bookingSchema.index(
  { worker_id: 1, slotKey: 1 },
  {
    unique: true,
    partialFilterExpression: {
      slotKey: { $type: "string" },
      status: { $in: ACTIVE_SLOT_STATUSES },
    },
  }
);
bookingSchema.index({ idempotencyKey: 1 }, { unique: true, sparse: true });

const Booking = mongoose.model("Booking", bookingSchema);
export default Booking;
