import mongoose from "mongoose";

const reviewSchema = new mongoose.Schema({
  booking_id: { type: String },
  service: { type: String },
  customer_id: { type: String },
  customer_name: { type: String },
  worker_id: { type: String },
  rating: { type: Number, required: true },
  comment: { type: String },
  date: { type: String },
  reply: { type: String },
  replyDate: { type: String }
}, { timestamps: true });

reviewSchema.index({ booking_id: 1 });
reviewSchema.index({ worker_id: 1, createdAt: -1 });
reviewSchema.index({ customer_id: 1, createdAt: -1 });

const Review = mongoose.model("Review", reviewSchema);
export default Review;
