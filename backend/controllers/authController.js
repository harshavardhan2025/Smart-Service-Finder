import crypto from "crypto";
import mongoose from "mongoose";
import User from "../models/User.js";
import Worker from "../models/Worker.js";
import ActivityLog from "../models/ActivityLog.js";
import connectDB from "../config/db.js";
import { signAuthToken } from "../config/jwt.js";
import { getPriceMultiplier } from "../utils/geoUtils.js";
import { escapeRegex, cleanStr } from "../utils/commonUtils.js";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function isBlockedStatus(status) {
  return typeof status === "string" && status.trim().toLowerCase() === "blocked";
}

function normalizeEmail(email) {
  if (typeof email !== "string") return "";
  return email.trim().toLowerCase();
}

function isValidPhone(phone) {
  const clean = String(phone).replace(/\D/g, "");
  return clean.length === 10 && /^[6-9]\d{9}$/.test(clean) ? clean : null;
}

// Lookup user by exact lowercase email first (fast index path), falling back to case-insensitive for legacy records
async function findUserByEmail(email, includePassword = false) {
  const query = { email };
  const exact = includePassword
    ? await User.findOne(query).select("+password")
    : await User.findOne(query);
  if (exact) return exact;

  const ciQuery = { email: new RegExp(`^${escapeRegex(email)}$`, "i") };
  return includePassword
    ? await User.findOne(ciQuery).select("+password")
    : await User.findOne(ciQuery);
}

async function findWorkerByEmailOrProfile(user) {
  const conditions = [];
  if (user.workerProfileId) {
    conditions.push({ _id: user.workerProfileId });
  }
  if (user.email) {
    conditions.push({ email: user.email });
    conditions.push({ email: new RegExp(`^${escapeRegex(user.email)}$`, "i") });
  }
  if (conditions.length === 0) return null;
  return Worker.findOne({ $or: conditions });
}

// Ensure DB connection directly (instead of blind polling)
const ensureDbConnection = async () => {
  if (mongoose.connection.readyState === 1) return;
  await connectDB();
};

// Retry only transient network/topology errors (never duplicate keys, validation, or cast errors)
const executeWithRetry = async (fn, retries = 3, initialDelay = 300) => {
  let lastError;
  for (let attempt = 1; attempt <= retries; attempt++) {
    try {
      return await fn();
    } catch (error) {
      lastError = error;
      const isPermanent =
        error?.code === 11000 ||
        error?.name === "ValidationError" ||
        error?.name === "CastError";
      if (isPermanent || attempt === retries) throw error;
      const delay = initialDelay * Math.pow(2, attempt - 1);
      await new Promise((resolve) => setTimeout(resolve, delay));
    }
  }
  throw lastError;
};

async function safeLogActivity(payload) {
  try {
    await ActivityLog.create(payload);
  } catch (err) {
    console.warn("[ActivityLog] Non-blocking write failed:", err.message);
  }
}

// Base prices per service category (Tier-2 city baseline)
const SERVICE_BASE_PRICES = {
  "Plumbing": 350,
  "Electrical": 400,
  "Carpentry": 600,
  "Haircut (Men)": 250,
  "Two-Wheeler (Bikes)": 500,
  "Car Wash": 300,
  "House Cleaning": 1500,
  "Photography": 2500,
  "Doctors & Medical": 539,
  "Interior Painting": 2000,
  "Packers & Movers": 10000,
  "AC Repair": 700,
  "Mechanic": 500,
  "Events": 5000,
  "Beauty, Salon & Spa": 800,
};

function buildAuthResponse(user, associatedWorker, loginContext, message) {
  return {
    success: true,
    message,
    loginContext,
    user: {
      id: user._id,
      name: user.name,
      email: user.email,
      role: loginContext === "provider" ? "worker" : user.role,
      actualRole: user.role,
      city: user.city,
      phone: user.phone || "",
      walletBalance: typeof user.walletBalance === "number" && Number.isFinite(user.walletBalance) ? user.walletBalance : 0,
      isWorker: Boolean(user.isWorker || associatedWorker),
      workerProfileId: user.workerProfileId || (associatedWorker ? associatedWorker._id : null),
    },
    worker: associatedWorker
      ? {
          id: associatedWorker._id,
          name: associatedWorker.name,
          service: associatedWorker.service,
          city: associatedWorker.city,
          price: associatedWorker.price,
          status: associatedWorker.status,
        }
      : null,
    token: signAuthToken(user._id, user.tokenVersion || 0),
  };
}

export const registerUser = async (req, res) => {
  try {
    const email = normalizeEmail(req.body.email);
    const password = typeof req.body.password === "string" ? req.body.password : "";
    const name = cleanStr(req.body.name, 120);
    const rawRole = typeof req.body.role === "string" ? req.body.role.trim().toLowerCase() : "user";
    const profession = cleanStr(req.body.profession, 80) || "Plumbing";
    const city = cleanStr(req.body.city, 100) || "Kakinada";
    const rawPhone = req.body.phone;

    if (!name) {
      return res.status(400).json({ error: "Name is required." });
    }
    if (!email || !EMAIL_RE.test(email)) {
      return res.status(400).json({ error: "Please enter a valid email address." });
    }
    if (password.length < 6 || password.length > 72) {
      return res.status(400).json({ error: "Password must be between 6 and 72 characters." });
    }
    if (rawRole === "admin") {
      return res.status(403).json({ error: "Admin account creation is not permitted via public signup." });
    }
    if (!["user", "worker"].includes(rawRole)) {
      return res.status(400).json({ error: "Invalid role specified. Allowed roles: user, worker." });
    }
    const role = rawRole;

    let phone = "";
    if (rawPhone !== undefined && rawPhone !== null && String(rawPhone).trim() !== "") {
      const cleaned = isValidPhone(rawPhone);
      if (!cleaned) {
        return res.status(400).json({ error: "Invalid phone number. Please enter a valid 10-digit mobile number starting with 6, 7, 8, or 9." });
      }
      phone = cleaned;
    }

    await ensureDbConnection();

    const userExists = await findUserByEmail(email);
    if (userExists) {
      return res.status(409).json({
        error: "An account with this email already exists. Please sign in directly."
      });
    }

    if (role === "worker") {
      const workerExists = await Worker.findOne({ email: new RegExp(`^${escapeRegex(email)}$`, "i") });
      if (workerExists) {
        return res.status(409).json({
          error: "A service provider profile with this email already exists."
        });
      }
    }

    const user = await User.create({
      name,
      email,
      password,
      role,
      city,
      phone,
      isWorker: role === "worker",
    });

    let associatedWorker = null;
    if (role === "worker") {
      const basePrice = SERVICE_BASE_PRICES[profession] || 350;
      const multiplier = getPriceMultiplier(city);
      const locationPrice = Math.round(basePrice * multiplier);

      try {
        associatedWorker = await Worker.create({
          name,
          email,
          phone,
          service: profession,
          city,
          rating: 2.7,
          ratingSum: 0,
          reviews: 0,
          price: locationPrice,
          status: "Active"
        });
        user.isWorker = true;
        user.workerProfileId = associatedWorker._id;
        await user.save();
      } catch (workerErr) {
        // Compensate orphaned User document if Worker creation fails
        await User.findByIdAndDelete(user._id).catch(() => {});
        throw workerErr;
      }
    }

    await safeLogActivity({
      user_id: user._id.toString(),
      email: user.email,
      role: user.role,
      action: "SIGNUP",
      device: cleanStr(req.headers["user-agent"] || "Generic Web Client", 250),
      ip: req.ip || "unknown",
      city
    });

    return res.status(201).json(
      buildAuthResponse(user, associatedWorker, role === "worker" ? "provider" : "user", "User registered successfully")
    );
  } catch (error) {
    if (error?.code === 11000) {
      return res.status(409).json({ error: "An account with this email already exists." });
    }
    console.error("[registerUser] Error:", error.message);
    return res.status(500).json({ error: "Failed to register account. Please try again." });
  }
};

export const loginUser = async (req, res) => {
  try {
    const email = normalizeEmail(req.body.email);
    const password = typeof req.body.password === "string" ? req.body.password : "";
    const loginAs = typeof req.body.loginAs === "string" ? req.body.loginAs.trim().toLowerCase() : "";

    if (!email || !password) {
      return res.status(400).json({ error: "Email and password are required." });
    }

    await ensureDbConnection();

    const user = await findUserByEmail(email, true);
    if (!user || !(await user.comparePassword(password))) {
      return res.status(401).json({ error: "Invalid email or password" });
    }

    if (isBlockedStatus(user.status)) {
      return res.status(403).json({ error: "Your account has been blocked by admin. Please contact support." });
    }

    const associatedWorker = await findWorkerByEmailOrProfile(user);
    let loginContext = "user";

    if (user.role === "admin") {
      loginContext = "admin";
    } else if (loginAs === "provider") {
      const hasWorkerAccount = Boolean(associatedWorker) || user.role === "worker" || user.isWorker === true;
      if (!hasWorkerAccount) {
        return res.status(404).json({
          error: "No service provider profile found for this email. This account is registered as a Customer. Please switch to the User tab to sign in."
        });
      }
      loginContext = "provider";
    } else if (loginAs === "user") {
      if (user.role === "worker" || user.isWorker === true || Boolean(associatedWorker)) {
        return res.status(403).json({
          error: "This account is registered as a Service Provider only. Please switch to the Service Provider tab to sign in."
        });
      }
      loginContext = "user";
    } else {
      loginContext = (user.role === "worker" || user.isWorker === true || Boolean(associatedWorker))
        ? "provider"
        : "user";
    }

    // Always check blocked worker status regardless of loginAs branch
    if (loginContext === "provider" && associatedWorker && isBlockedStatus(associatedWorker.status)) {
      return res.status(403).json({
        error: "Your worker account has been permanently blocked by admin control."
      });
    }

    await safeLogActivity({
      user_id: user._id.toString(),
      email: user.email,
      role: user.role,
      action: loginContext === "provider" ? "LOGIN_PROVIDER" : "LOGIN",
      device: cleanStr(req.headers["user-agent"] || "Generic Web Client", 250),
      ip: req.ip || "unknown",
      city: user.city || "Unknown"
    });

    return res.json(buildAuthResponse(user, associatedWorker, loginContext, "Login successful"));
  } catch (error) {
    console.error("[loginUser] Error:", error.message);
    return res.status(500).json({ error: "Login failed. Please try again." });
  }
};

// ── JOIN AS WORKER: existing user registers as a service provider ──────────
export const joinAsWorker = async (req, res) => {
  try {
    const email = normalizeEmail(req.body.email);
    const password = typeof req.body.password === "string" ? req.body.password : "";
    const profession = cleanStr(req.body.profession, 80);
    const city = cleanStr(req.body.city, 100);

    if (!email || !password || !profession || !city) {
      return res.status(400).json({ error: "Email, password, profession and city are required." });
    }

    await ensureDbConnection();

    const user = await findUserByEmail(email, true);
    if (!user) {
      return res.status(404).json({ error: "No account found with this email. Please sign up first." });
    }
    if (isBlockedStatus(user.status)) {
      return res.status(403).json({ error: "Your account has been blocked by admin." });
    }
    if (user.role === "admin") {
      return res.status(403).json({ error: "Admin accounts cannot register as service providers." });
    }

    const passwordValid = await user.comparePassword(password);
    if (!passwordValid) {
      return res.status(401).json({ error: "Invalid password. Please check your credentials." });
    }

    let worker = await findWorkerByEmailOrProfile(user);
    if (worker && isBlockedStatus(worker.status)) {
      return res.status(403).json({ error: "Your worker profile has been blocked by admin." });
    }

    if (!worker) {
      const basePrice = SERVICE_BASE_PRICES[profession] || 350;
      const multiplier = getPriceMultiplier(city);
      const locationPrice = Math.round(basePrice * multiplier);

      worker = await Worker.create({
        name: user.name,
        email: user.email.toLowerCase(),
        phone: user.phone || "",
        service: profession,
        city,
        rating: 2.7,
        ratingSum: 0,
        reviews: 0,
        price: locationPrice,
        status: "Active"
      });
    } else {
      // Do not silently overwrite an existing worker profile's core fields without explicit admin action
      worker.city = worker.city || city;
      worker.service = worker.service || profession;
      if (user.phone && !worker.phone) worker.phone = user.phone;
      await worker.save();
    }

    user.isWorker = true;
    user.workerProfileId = worker._id;
    await user.save();

    await safeLogActivity({
      user_id: user._id.toString(),
      email: user.email,
      role: user.role,
      action: "JOIN_AS_WORKER",
      device: cleanStr(req.headers["user-agent"] || "Generic Web Client", 250),
      ip: req.ip || "unknown",
      city
    });

    return res.status(200).json(
      buildAuthResponse(user, worker, "provider", "Service provider profile ready!")
    );
  } catch (error) {
    console.error("[joinAsWorker] Error:", error.message);
    return res.status(500).json({ error: "Failed to create service provider profile." });
  }
};

export const googleAuth = async (req, res) => {
  try {
    const accessToken = typeof req.body.accessToken === "string" ? req.body.accessToken.trim() : "";
    const idTokenRaw = typeof req.body.idToken === "string" ? req.body.idToken.trim() : "";
    const credentialRaw = typeof req.body.credential === "string" ? req.body.credential.trim() : "";
    const rawRole = typeof req.body.role === "string" ? req.body.role.trim().toLowerCase() : "";
    const profession = cleanStr(req.body.profession, 80) || "Carpentry";
    const city = cleanStr(req.body.city, 100) || "Kakinada";
    const customName = cleanStr(req.body.name, 120);
    const loginAs = typeof req.body.loginAs === "string" ? req.body.loginAs.trim().toLowerCase() : "";
    let phone = req.body.phone;

    if (rawRole && !["user", "worker"].includes(rawRole)) {
      return res.status(400).json({ error: "Invalid role for Google signup. Allowed roles: user, worker." });
    }

    const expectedClientId = (process.env.GOOGLE_CLIENT_ID || process.env.REACT_APP_GOOGLE_CLIENT_ID || "").trim();
    const allowMock = process.env.NODE_ENV === "development" && process.env.ENABLE_MOCK_AUTH === "true";

    let email = "";
    let name = "";

    if (accessToken) {
      if (allowMock && (accessToken.startsWith("mock_") || accessToken === "mock_token")) {
        email = normalizeEmail(req.body.email);
        name = customName || "Google User";
      } else {
        // Verify access token audience when GOOGLE_CLIENT_ID is configured
        if (expectedClientId) {
          let tokenInfoRes;
          try {
            tokenInfoRes = await executeWithRetry(
              () => fetch("https://oauth2.googleapis.com/tokeninfo", {
                method: "POST",
                headers: { "Content-Type": "application/x-www-form-urlencoded" },
                body: new URLSearchParams({ access_token: accessToken }),
                signal: AbortSignal.timeout(5000),
              }),
              2,
              300
            );
          } catch {
            return res.status(503).json({ error: "Could not reach Google servers. Please try again." });
          }
          if (!tokenInfoRes.ok) {
            return res.status(401).json({ error: "Google authentication failed. Please try again." });
          }
          const tokenInfo = await tokenInfoRes.json();
          const audMatch = tokenInfo.aud === expectedClientId || tokenInfo.azp === expectedClientId;
          if (!audMatch) {
            return res.status(401).json({ error: "Google token audience mismatch." });
          }
        }

        // Fetch userinfo using Authorization header (never query string or logs)
        let googleRes;
        try {
          googleRes = await executeWithRetry(
            () => fetch("https://www.googleapis.com/oauth2/v3/userinfo", {
              headers: { Authorization: `Bearer ${accessToken}` },
              signal: AbortSignal.timeout(5000),
            }),
            2,
            300
          );
        } catch {
          return res.status(503).json({ error: "Could not reach Google servers. Please try again." });
        }

        if (!googleRes.ok) {
          return res.status(401).json({ error: "Google authentication failed. Your session may have expired." });
        }

        const googleUser = await googleRes.json();
        if (googleUser.email_verified !== true && googleUser.email_verified !== "true") {
          return res.status(401).json({ error: "Google email address is not verified." });
        }
        email = normalizeEmail(googleUser.email);
        name = cleanStr(googleUser.name, 120);
      }
    } else if (idTokenRaw || credentialRaw) {
      const token = idTokenRaw || credentialRaw;
      let googleRes;
      try {
        googleRes = await executeWithRetry(
          () => fetch("https://oauth2.googleapis.com/tokeninfo", {
            method: "POST",
            headers: { "Content-Type": "application/x-www-form-urlencoded" },
            body: new URLSearchParams({ id_token: token }),
            signal: AbortSignal.timeout(5000),
          }),
          2,
          300
        );
      } catch {
        return res.status(503).json({ error: "Could not reach Google servers. Please try again." });
      }

      if (!googleRes.ok) {
        return res.status(401).json({ error: "Google authentication failed. Invalid token." });
      }

      const tokenPayload = await googleRes.json();
      const validIss =
        tokenPayload.iss === "accounts.google.com" ||
        tokenPayload.iss === "https://accounts.google.com";
      if (!validIss) {
        return res.status(401).json({ error: "Invalid Google token issuer." });
      }
      if (expectedClientId && tokenPayload.aud !== expectedClientId) {
        return res.status(401).json({ error: "Google token audience mismatch." });
      }
      if (tokenPayload.email_verified !== true && tokenPayload.email_verified !== "true") {
        return res.status(401).json({ error: "Google email address is not verified." });
      }
      email = normalizeEmail(tokenPayload.email);
      name = cleanStr(tokenPayload.name, 120);
    } else {
      return res.status(400).json({ error: "Missing Google access token or credential." });
    }

    if (!email || !EMAIL_RE.test(email)) {
      return res.status(400).json({ error: "Google account does not have a valid verified email address." });
    }

    await ensureDbConnection();

    let user = await executeWithRetry(() => findUserByEmail(email));
    const isSignupFlow = Boolean(rawRole);
    let loginContext = "user";
    let associatedWorker = null;

    if (isSignupFlow) {
      if (user) {
        return res.status(409).json({
          error: "An account with this email already exists. Please go to the login page and sign in instead."
        });
      }

      let cleanPhone = "";
      if (phone !== undefined && phone !== null && String(phone).trim() !== "") {
        const validated = isValidPhone(phone);
        if (!validated) {
          return res.status(400).json({ error: "Invalid phone number. Please enter a valid 10-digit mobile number starting with 6, 7, 8, or 9." });
        }
        cleanPhone = validated;
      }

      // Unique cryptographically random password per Google account (never a shared hardcoded password)
      const randomPassword = crypto.randomBytes(32).toString("hex");
      const finalName = customName || name || email.split("@")[0];

      user = await executeWithRetry(() => User.create({
        name: finalName,
        email,
        password: randomPassword,
        role: rawRole,
        city,
        phone: cleanPhone,
        isWorker: rawRole === "worker",
      }));

      if (rawRole === "worker") {
        const basePrice = SERVICE_BASE_PRICES[profession] || 350;
        const multiplier = getPriceMultiplier(city);
        const locationPrice = Math.round(basePrice * multiplier);

        try {
          associatedWorker = await executeWithRetry(() => Worker.create({
            name: user.name,
            email,
            phone: cleanPhone,
            service: profession,
            city,
            rating: 2.7,
            ratingSum: 0,
            reviews: 0,
            price: locationPrice,
            status: "Active"
          }));
          user.isWorker = true;
          user.workerProfileId = associatedWorker._id;
          await user.save();
        } catch (workerErr) {
          await User.findByIdAndDelete(user._id).catch(() => {});
          throw workerErr;
        }
        loginContext = "provider";
      }

      await safeLogActivity({
        user_id: user._id.toString(),
        email: user.email,
        role: user.role,
        action: "SIGNUP",
        device: cleanStr(req.headers["user-agent"] || "Generic Web Client", 250),
        ip: req.ip || "unknown",
        city
      });
    } else {
      if (!user) {
        return res.status(404).json({ error: "No account found with this Google email. Please sign up first." });
      }
      if (isBlockedStatus(user.status)) {
        return res.status(403).json({ error: "Your account has been blocked by admin. Please contact support." });
      }

      associatedWorker = await findWorkerByEmailOrProfile(user);

      if (user.role === "admin") {
        loginContext = "admin";
      } else if (loginAs === "provider") {
        const hasWorkerAccount = Boolean(associatedWorker) || user.role === "worker" || user.isWorker === true;
        if (!hasWorkerAccount) {
          return res.status(404).json({
            error: "No service provider profile found for this Google email. This account is registered as a Customer. Please switch to the User tab to sign in."
          });
        }
        loginContext = "provider";
      } else if (loginAs === "user") {
        if (user.role === "worker" || user.isWorker === true || Boolean(associatedWorker)) {
          return res.status(403).json({
            error: "This account is registered as a Service Provider only. Please switch to the Service Provider tab to sign in."
          });
        }
        loginContext = "user";
      } else {
        loginContext = (user.role === "worker" || user.isWorker === true || Boolean(associatedWorker))
          ? "provider"
          : "user";
      }

      if (loginContext === "provider" && associatedWorker && isBlockedStatus(associatedWorker.status)) {
        return res.status(403).json({ error: "Your worker account has been blocked by admin. Please contact support." });
      }

      await safeLogActivity({
        user_id: user._id.toString(),
        email: user.email,
        role: user.role,
        action: loginContext === "provider" ? "LOGIN_PROVIDER" : "LOGIN",
        device: cleanStr(req.headers["user-agent"] || "Generic Web Client", 250),
        ip: req.ip || "unknown",
        city: user.city || "Unknown"
      });
    }

    return res.status(200).json(
      buildAuthResponse(user, associatedWorker, loginContext, "Authentication successful")
    );
  } catch (error) {
    if (error?.code === 11000) {
      return res.status(409).json({ error: "An account with this email already exists." });
    }
    console.error("[googleAuth] Error:", error.message);
    return res.status(500).json({ error: "Server error during Google authentication." });
  }
};

export const googleMockAuth = async (req, res) => {
  if (process.env.NODE_ENV !== "development" || process.env.ENABLE_MOCK_AUTH !== "true") {
    return res.status(404).json({ error: "Not found" });
  }
  try {
    const email = normalizeEmail(req.body.email);
    const name = cleanStr(req.body.name, 120);
    const rawRole = typeof req.body.role === "string" ? req.body.role.trim().toLowerCase() : "";
    const profession = cleanStr(req.body.profession, 80) || "Carpentry";
    const city = cleanStr(req.body.city, 100) || "Kakinada";
    const loginAs = typeof req.body.loginAs === "string" ? req.body.loginAs.trim().toLowerCase() : "";

    if (rawRole && !["user", "worker"].includes(rawRole)) {
      return res.status(400).json({ error: "Invalid role for mock Google signup." });
    }
    if (!email || !name) {
      return res.status(400).json({ error: "Email and name are required for mock Google auth." });
    }

    await ensureDbConnection();

    let user = await findUserByEmail(email);
    let loginContext = "user";
    let associatedWorker = null;

    if (rawRole) {
      if (user) {
        return res.status(409).json({ error: "An account with this email already exists." });
      }
      user = await User.create({
        name,
        email,
        password: crypto.randomBytes(32).toString("hex"),
        role: rawRole,
        city,
        phone: isValidPhone(req.body.phone) || "",
        isWorker: rawRole === "worker",
      });
      if (rawRole === "worker") {
        const basePrice = SERVICE_BASE_PRICES[profession] || 350;
        const multiplier = getPriceMultiplier(city);
        associatedWorker = await Worker.create({
          name,
          email,
          phone: user.phone || "",
          service: profession,
          city,
          rating: 2.7,
          ratingSum: 0,
          reviews: 0,
          price: Math.round(basePrice * multiplier),
          status: "Active"
        });
        user.workerProfileId = associatedWorker._id;
        await user.save();
        loginContext = "provider";
      }
    } else {
      if (!user) return res.status(404).json({ error: "No account found. Please sign up first." });
      if (isBlockedStatus(user.status)) return res.status(403).json({ error: "Account blocked." });
      associatedWorker = await findWorkerByEmailOrProfile(user);
      loginContext = user.role === "admin"
        ? "admin"
        : (loginAs === "provider" || user.role === "worker" || user.isWorker || associatedWorker ? "provider" : "user");
      if (loginContext === "provider" && associatedWorker && isBlockedStatus(associatedWorker.status)) {
        return res.status(403).json({ error: "Your worker account has been blocked by admin." });
      }
    }

    return res.status(200).json(
      buildAuthResponse(user, associatedWorker, loginContext, "Google Mock Authentication successful")
    );
  } catch (error) {
    console.error("[googleMockAuth] Error:", error.message);
    return res.status(500).json({ error: "Mock Google auth failed." });
  }
};
