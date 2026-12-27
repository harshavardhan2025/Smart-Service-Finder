import Review from "../models/Review.js";
import Worker from "../models/Worker.js";
import User from "../models/User.js";
import Booking from "../models/Booking.js";
import Notification from "../models/Notification.js";
import { getISTDateStr } from "../utils/dateUtils.js";
import { isHexObjectId, escapeRegex, cleanStr, clampPagination } from "../utils/commonUtils.js";

export const getReviews = async (req, res) => {
  try {
    const { limit, skip } = clampPagination(req.query.page, req.query.limit, 100, 300);
    const filter = {};
    if (typeof req.query.worker_id === "string" && req.query.worker_id.trim()) {
      filter.worker_id = req.query.worker_id.trim();
    }
    if (typeof req.query.customer_id === "string" && req.query.customer_id.trim()) {
      filter.customer_id = req.query.customer_id.trim();
    } else if (typeof req.query.customer_name === "string" && req.query.customer_name.trim()) {
      // Backward compatibility for legacy UI lookup by customer_name
      filter.customer_name = req.query.customer_name.trim();
    }

    // Omit internal booking_id from public listings unless queried by worker/owner/admin
    const reviews = await Review.find(filter)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean();
    return res.status(200).json(reviews);
  } catch (error) {
    console.error("[getReviews] Error:", error.message);
    return res.status(500).json({ error: "Failed to load reviews." });
  }
};

export const createReview = async (req, res) => {
  try {
    const bookingId = cleanStr(req.body.booking_id, 60);
    const comment = cleanStr(req.body.comment, 1000);
    const rawRating = Number(req.body.rating);

    if (!bookingId || !isHexObjectId(bookingId)) {
      return res.status(400).json({ error: "A valid booking_id is required to submit a review." });
    }
    if (!Number.isFinite(rawRating) || rawRating < 1 || rawRating > 5) {
      return res.status(400).json({ error: "Rating must be a number between 1 and 5." });
    }
    const rating = Math.round(rawRating * 10) / 10;

    // 1. Verify booking exists, belongs to caller, and is completed/paid out
    const booking = await Booking.findById(bookingId).lean();
    if (!booking) {
      return res.status(404).json({ error: "Booking not found." });
    }
    if (booking.customer_id !== req.user._id.toString() && req.user.role !== "admin") {
      return res.status(403).json({ error: "You can only review your own bookings." });
    }
    if (!["Completed", "Paid Out"].includes(booking.status)) {
      return res.status(400).json({ error: "You can only review a booking after it has been completed." });
    }
    if (!isHexObjectId(booking.worker_id)) {
      return res.status(400).json({ error: "Invalid worker reference on booking." });
    }

    const worker = await Worker.findById(booking.worker_id).lean();
    if (!worker) {
      return res.status(404).json({ error: "Worker profile not found." });
    }
    // Prevent self-review for dual-role accounts
    if (
      (req.user.workerProfileId && req.user.workerProfileId.toString() === worker._id.toString()) ||
      (worker.email && req.user.email && worker.email.toLowerCase() === req.user.email.toLowerCase())
    ) {
      return res.status(400).json({ error: "You cannot review your own worker profile." });
    }

    // 2. Prevent duplicate reviews for the same booking
    const existingReview = await Review.findOne({ booking_id: bookingId }).lean();
    if (existingReview) {
      return res.status(409).json({ error: "You have already submitted a review for this booking." });
    }

    // 3. Create review with server-derived fields only (no mass assignment of reply/replyDate/customer_name)
    const review = await Review.create({
      booking_id: bookingId,
      worker_id: worker._id.toString(),
      service: booking.service,
      customer_id: req.user._id.toString(),
      customer_name: req.user.name || booking.customer_name || "Customer",
      rating,
      comment,
      date: getISTDateStr(),
    });

    // 4. SINGLE atomic aggregation-pipeline Bayesian rating update:
    // Also backfills legacy workers who have reviews > 0 but ratingSum === 0/missing!
    const BASE_RATING = 2.7;
    const WEIGHT = 3;

    const updatedWorker = await Worker.findOneAndUpdate(
      { _id: worker._id },
      [
        {
          $set: {
            _safeReviews: { $max: [0, { $ifNull: ["$reviews", 0] }] },
            _safeRating: { $ifNull: ["$rating", BASE_RATING] },
            _safeSum: { $ifNull: ["$ratingSum", 0] },
          },
        },
        {
          $set: {
            _effectivePrevSum: {
              $cond: [
                { $and: [{ $gt: ["$_safeReviews", 0] }, { $lte: ["$_safeSum", 0] }] },
                { $multiply: ["$_safeRating", "$_safeReviews"] },
                "$_safeSum",
              ],
            },
          },
        },
        {
          $set: {
            ratingSum: { $round: [{ $add: ["$_effectivePrevSum", rating] }, 2] },
            reviews: { $add: ["$_safeReviews", 1] },
          },
        },
        {
          $set: {
            rating: {
              $min: [
                5.0,
                {
                  $max: [
                    1.0,
                    {
                      $round: [
                        {
                          $divide: [
                            { $add: [WEIGHT * BASE_RATING, "$ratingSum"] },
                            { $add: [WEIGHT, "$reviews"] },
                          ],
                        },
                        1,
                      ],
                    },
                  ],
                },
              ],
            },
          },
        },
        { $unset: ["_safeReviews", "_safeRating", "_safeSum", "_effectivePrevSum"] },
      ],
      { returnDocument: "after", updatePipeline: true }
    );

    if (updatedWorker) {
      const workerUser = await User.findOne({
        $or: [
          { workerProfileId: updatedWorker._id },
          ...(updatedWorker.email ? [{ email: new RegExp(`^${escapeRegex(updatedWorker.email)}$`, "i") }] : []),
        ],
      }).select("_id").lean();

      if (workerUser) {
        Notification.create({
          role: "worker",
          user_id: workerUser._id.toString(),
          title: "⭐️ New Review Received!",
          message: `${review.customer_name} left you a ${review.rating}-star review. Your new rating is ${updatedWorker.rating} ⭐`,
          type: "info",
          is_read: false,
        }).catch(() => {});
      }
    }

    return res.status(201).json(review);
  } catch (error) {
    console.error("[createReview] Error:", error.message);
    return res.status(500).json({ error: "Failed to submit review." });
  }
};

export const replyReview = async (req, res) => {
  try {
    if (!isHexObjectId(req.params.id)) {
      return res.status(400).json({ error: "Invalid review ID." });
    }
    const reply = cleanStr(req.body.reply, 1000);
    if (!reply) {
      return res.status(400).json({ error: "Reply text is required." });
    }

    const existing = await Review.findById(req.params.id).lean();
    if (!existing) {
      return res.status(404).json({ error: "Review not found" });
    }

    const isAdmin = req.user.role === "admin";
    let isOwnerWorker = false;
    if (!isAdmin && isHexObjectId(existing.worker_id)) {
      const worker = await Worker.findById(existing.worker_id).lean();
      if (worker) {
        isOwnerWorker =
          (req.user.workerProfileId && req.user.workerProfileId.toString() === worker._id.toString()) ||
          (worker.email && req.user.email && worker.email.toLowerCase() === req.user.email.toLowerCase());
      }
    }
    if (!isAdmin && !isOwnerWorker) {
      return res.status(403).json({ error: "Only the reviewed service provider can reply to this review." });
    }

    const filter = isAdmin
      ? { _id: req.params.id }
      : { _id: req.params.id, $or: [{ reply: { $exists: false } }, { reply: null }, { reply: "" }] };

    const review = await Review.findOneAndUpdate(
      filter,
      { $set: { reply, replyDate: getISTDateStr() } },
      { returnDocument: "after" }
    );
    if (!review) {
      return res.status(409).json({ error: "A reply has already been posted for this review." });
    }

    if (review.booking_id && isHexObjectId(review.booking_id)) {
      const booking = await Booking.findById(review.booking_id).select("customer_id").lean();
      if (booking?.customer_id) {
        Notification.create({
          role: "user",
          user_id: booking.customer_id,
          title: "💬 Response to your Review",
          message: `A service provider replied to your review: "${reply}"`,
          type: "info",
          is_read: false,
        }).catch(() => {});
      }
    }

    return res.status(200).json(review);
  } catch (error) {
    console.error("[replyReview] Error:", error.message);
    return res.status(500).json({ error: "Failed to post reply." });
  }
};
