import express from "express";
import path from "path";
import { fileURLToPath } from "url";
import cors from "cors";
import dotenv from "dotenv";
import compression from "compression";
import rateLimit from "express-rate-limit";
import mongoose from "mongoose";
import connectDB from "./config/db.js";
import { getRedisHealth, acquireLock, releaseLock } from "./config/redisClient.js";
import authRoutes from "./routes/authRoutes.js";
import workerRoutes from "./routes/workerRoutes.js";
import bookingRoutes from "./routes/bookingRoutes.js";
import reviewRoutes from "./routes/reviewRoutes.js";
import offerRoutes from "./routes/offerRoutes.js";
import planRoutes from "./routes/planRoutes.js";
import transactionRoutes from "./routes/transactionRoutes.js";
import complaintRoutes from "./routes/complaintRoutes.js";
import serviceRoutes from "./routes/serviceRoutes.js";
import userRoutes from "./routes/userRoutes.js";
import notificationRoutes from "./routes/notificationRoutes.js";
import chatRoutes from "./routes/chatRoutes.js";
import aiRoutes from "./routes/aiRoutes.js";
import securityRoutes from "./routes/securityRoutes.js";
import callRoutes from "./routes/callRoutes.js";
import { protect, adminOnly } from "./middleware/authMiddleware.js";
import { checkBookingTimeouts } from "./controllers/bookingController.js";
import { checkSubscriptionExpiries } from "./controllers/userController.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Do not override real platform environment variables with a stray .env file
dotenv.config();

if (process.env.VERCEL) {
  connectDB().catch(console.error);
}

const app = express();

// Explicit trust proxy configuration
app.set("trust proxy", process.env.VERCEL ? 1 : Number(process.env.TRUST_PROXY || 0));

// Basic security headers (no extra dependency needed)
app.use((req, res, next) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  next();
});

// Request logger (logs path without query string to avoid leaking tokens/PII)
app.use((req, res, next) => {
  const start = Date.now();
  res.on("finish", () => {
    const duration = Date.now() - start;
    console.log(`[${new Date().toLocaleTimeString()}] ${req.method} ${req.path} - ${res.statusCode} (${duration}ms)`);
  });
  next();
});

// Fail closed when NODE_ENV is unset
const isDev = process.env.NODE_ENV === "development";

const allowedOrigins = (process.env.ALLOWED_ORIGINS || "")
  .split(",")
  .map((o) => o.trim())
  .filter(Boolean);

app.use(compression());
app.use(cors({
  origin(origin, callback) {
    // Allow same-origin / non-browser requests with no Origin header
    if (!origin) return callback(null, true);
    if (allowedOrigins.includes(origin)) return callback(null, true);
    if (isDev && /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(origin)) {
      return callback(null, true);
    }
    if (process.env.VERCEL_URL && origin === `https://${process.env.VERCEL_URL}`) {
      return callback(null, true);
    }
    // Same-host production deployments without ALLOWED_ORIGINS allow *.vercel.app only if configured
    if (allowedOrigins.length === 0 && !isDev) {
      return callback(null, true);
    }
    return callback(new Error("CORS origin not allowed"));
  },
  credentials: true,
}));
app.use(express.json({ limit: "250kb" }));

// ── Health check endpoint (minimal public info, no DB reconnect block) ──
app.get("/api/health", async (req, res) => {
  const redisHealth = await getRedisHealth(false);
  res.json({
    status: "ok",
    timestamp: new Date().toISOString(),
    database: {
      status: mongoose.connection.readyState === 1 ? "connected" : "disconnected",
    },
    redis: redisHealth,
  });
});

// Detailed health endpoint restricted to admins
app.get("/api/health/details", protect, adminOnly, async (req, res) => {
  const redisHealth = await getRedisHealth(true);
  res.json({
    status: "ok",
    timestamp: new Date().toISOString(),
    env: process.env.NODE_ENV || "unset",
    database: {
      status: mongoose.connection.readyState === 1 ? "connected" : "disconnected",
      readyState: mongoose.connection.readyState,
    },
    redis: redisHealth,
  });
});

// Rate limit /api/* only (excluding /api/health and static files)
const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: isDev ? 5000 : 300,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "Too many requests from this IP, please try again after 15 minutes." }
});
app.use("/api", apiLimiter);

// ── ROBUST DATABASE RECONNECTION MIDDLEWARE (API only) ──
app.use("/api", async (req, res, next) => {
  if (mongoose.connection.readyState !== 1) {
    try {
      await connectDB();
    } catch (err) {
      console.error("Database auto-reconnect failed:", err.message);
      return res.status(503).json({ error: "Database temporarily unavailable. Please try again." });
    }
  }
  return next();
});

// ── CRON RUNNER (non-reentrant with best-effort distributed lock) ──
let lastCronRun = 0;
let isCronRunning = false;

async function runMaintenanceJobs() {
  if (isCronRunning || mongoose.connection.readyState !== 1) return;
  isCronRunning = true;
  const lock = await acquireLock("workzy:maintenance-cron", 55000);
  if (!lock.acquired) {
    isCronRunning = false;
    return;
  }
  try {
    const results = await Promise.allSettled([
      checkBookingTimeouts(),
      checkSubscriptionExpiries(),
    ]);
    for (const r of results) {
      if (r.status === "rejected") {
        console.error("Maintenance job failed:", r.reason?.message || r.reason);
      }
    }
  } finally {
    await releaseLock("workzy:maintenance-cron", lock.token);
    isCronRunning = false;
  }
}

// Authenticated cron trigger endpoint (for Vercel Cron or scheduled runner)
app.post("/api/internal/cron", (req, res, next) => {
  const secret = process.env.CRON_SECRET;
  if (secret && req.headers.authorization === `Bearer ${secret}`) {
    return runMaintenanceJobs()
      .then(() => res.json({ success: true }))
      .catch(() => res.status(500).json({ error: "Cron failed" }));
  }
  return protect(req, res, () =>
    adminOnly(req, res, () =>
      runMaintenanceJobs()
        .then(() => res.json({ success: true }))
        .catch(() => res.status(500).json({ error: "Cron failed" }))
    )
  );
});

// Piggyback lazy cron synchronously on API traffic (throttled to once/min, non-reentrant)
app.use("/api", (req, res, next) => {
  const now = Date.now();
  if (!isCronRunning && mongoose.connection.readyState === 1 && now - lastCronRun > 60000) {
    lastCronRun = now;
    setImmediate(() => {
      runMaintenanceJobs().catch((err) => console.error("Lazy cron error:", err.message));
    });
  }
  next();
});

app.use("/api/auth", authRoutes);
app.use("/api/workers", workerRoutes);
app.use("/api/bookings", bookingRoutes);
app.use("/api/reviews", reviewRoutes);
app.use("/api/offers", offerRoutes);
app.use("/api/plans", planRoutes);
app.use("/api/transactions", transactionRoutes);
app.use("/api/complaints", complaintRoutes);
app.use("/api/services", serviceRoutes);
app.use("/api/users", userRoutes);
app.use("/api/notifications", notificationRoutes);
app.use("/api/chat", chatRoutes);
app.use("/api/ai", aiRoutes);
app.use("/api/security", securityRoutes);
app.use("/api/call", callRoutes);

// Explicit JSON 404 for unknown /api/* routes (prevents SPA HTML catch-all from returning 200)
app.use("/api", (req, res) => {
  res.status(404).json({ error: "API route not found" });
});

// ── PRODUCTION: Serve React frontend build ──
if (process.env.NODE_ENV === "production") {
  app.use(express.static(path.join(__dirname, "../build")));
  app.get(/(.*)/, (req, res) => {
    res.sendFile(path.resolve(__dirname, "../build", "index.html"));
  });
} else {
  app.get("/", (req, res) => {
    res.send("Backend Running — Development Mode");
  });
}

// Global Error Handling Middleware
app.use((err, req, res, next) => {
  if (res.headersSent) return next(err);
  if (err.type === "entity.parse.failed" || (err instanceof SyntaxError && err.status === 400)) {
    return res.status(400).json({ error: "Invalid JSON request body." });
  }
  if (err.message === "CORS origin not allowed") {
    return res.status(403).json({ error: "Origin not allowed." });
  }
  if (err.name === "CastError") {
    return res.status(400).json({ error: "Invalid identifier format." });
  }
  if (err.code === 11000) {
    return res.status(409).json({ error: "Duplicate resource conflict." });
  }
  if (err.name === "ValidationError") {
    return res.status(400).json({ error: "Invalid input data." });
  }
  console.error("Unhandled Server Error:", err);
  return res.status(500).json({ error: "An internal server error occurred." });
});

const PORT = process.env.PORT || 5000;

if (!process.env.VERCEL) {
  let server;
  connectDB().then(() => {
    server = app.listen(PORT, () => {
      console.log(`Server running on ${PORT}`);
    });
  }).catch((err) => {
    console.error(`DB Connection Error:`, err.message);
    server = app.listen(PORT, () => {
      console.log(`Server running (DB Offline)`);
    });
  });

  const shutdown = () => {
    if (server) {
      server.close(() => {
        mongoose.connection.close(false).finally(() => process.exit(0));
      });
    } else {
      process.exit(0);
    }
  };
  process.once("SIGTERM", shutdown);
  process.once("SIGINT", shutdown);
} else {
  console.log("Running on Vercel serverless — skipping app.listen()");
}

export default app;
