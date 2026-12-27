import mongoose from "mongoose";
import bcrypt from "bcryptjs";

const userSchema = new mongoose.Schema({
  name: { type: String, required: true },
  email: { type: String, required: true, unique: true },
  password: { type: String, required: true, select: false },
  role: { type: String, enum: ["user", "worker", "admin"], default: "user" },
  phone: { type: String },
  city: { type: String },
  walletBalance: { type: Number, default: 1000 },
  status: { type: String, default: "Active" },
  tokenVersion: { type: Number, default: 0 },
  // Dual-role support: a regular user can also be a service provider
  isWorker: { type: Boolean, default: false },
  workerProfileId: { type: mongoose.Schema.Types.ObjectId, ref: "Worker", default: null },
  subscriptions: [{
    planTitle: String,
    planId: String,
    period: String,
    amount: Number,
    paymentMethod: String,
    startDate: Date,
    expiryDate: Date,
    expiredAt: Date,
    status: { type: String, enum: ["Active", "Expired"] }
  }]
}, { timestamps: true });

userSchema.index({ "subscriptions.status": 1, "subscriptions.expiryDate": 1 });

// Pre-save middleware to hash passwords (Mongoose 9 async hook — no next callback)
userSchema.pre("save", async function () {
  if (!this.isModified("password") || !this.password) return;
  const salt = await bcrypt.genSalt(10);
  this.password = await bcrypt.hash(this.password, salt);
});

userSchema.methods.comparePassword = async function (enteredPassword) {
  if (typeof enteredPassword !== "string" || !enteredPassword || typeof this.password !== "string" || !this.password) {
    return false;
  }
  return bcrypt.compare(enteredPassword, this.password);
};

const User = mongoose.model("User", userSchema);
export default User;
