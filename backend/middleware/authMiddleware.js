import { verifyAuthToken } from "../config/jwt.js";
import { isHexObjectId } from "../utils/commonUtils.js";
import User from "../models/User.js";

function extractBearerToken(authHeader) {
  if (typeof authHeader !== "string" || !authHeader.startsWith("Bearer ")) {
    return null;
  }
  const token = authHeader.slice(7).trim();
  return token.length > 0 ? token : null;
}

function isUserBlocked(user) {
  return typeof user?.status === "string" && user.status.trim().toLowerCase() === "blocked";
}

export const protect = async (req, res, next) => {
  const token = extractBearerToken(req.headers.authorization);
  if (!token) {
    return res.status(401).json({ error: "Not authorized, no token present" });
  }

  try {
    const decoded = verifyAuthToken(token);
    if (!decoded?.id || !isHexObjectId(String(decoded.id))) {
      return res.status(401).json({ error: "Not authorized, invalid token payload" });
    }

    const user = await User.findById(decoded.id).select("-password");
    if (!user) {
      return res.status(401).json({ error: "Not authorized, user not found" });
    }
    if (isUserBlocked(user)) {
      return res.status(403).json({ error: "Your account has been blocked by admin." });
    }
    const tokenVersion = Number.isInteger(decoded.tv) ? decoded.tv : 0;
    const currentVersion = Number.isInteger(user.tokenVersion) ? user.tokenVersion : 0;
    if (tokenVersion !== currentVersion) {
      return res.status(401).json({ error: "Session expired. Please log in again." });
    }

    req.user = user;
    return next();
  } catch (error) {
    return res.status(401).json({ error: "Not authorized, token failed" });
  }
};

export const adminOnly = (req, res, next) => {
  if (req.user && req.user.role === "admin") {
    return next();
  }
  return res.status(403).json({ error: "Access denied. Admins only." });
};

export const workerOnly = (req, res, next) => {
  if (req.user && (req.user.role === "worker" || req.user.isWorker === true)) {
    return next();
  }
  return res.status(403).json({ error: "Access denied. Workers only." });
};

export const adminOrWorker = (req, res, next) => {
  if (req.user && (req.user.role === "admin" || req.user.role === "worker" || req.user.isWorker === true)) {
    return next();
  }
  return res.status(403).json({ error: "Access denied." });
};

export const optionalProtect = async (req, res, next) => {
  const token = extractBearerToken(req.headers.authorization);
  if (token) {
    try {
      const decoded = verifyAuthToken(token);
      if (decoded?.id && isHexObjectId(String(decoded.id))) {
        const user = await User.findById(decoded.id).select("-password");
        if (user && !isUserBlocked(user)) {
          const tokenVersion = Number.isInteger(decoded.tv) ? decoded.tv : 0;
          const currentVersion = Number.isInteger(user.tokenVersion) ? user.tokenVersion : 0;
          if (tokenVersion === currentVersion) {
            req.user = user;
          }
        }
      }
    } catch {
      // Allow through without req.user
    }
  }
  return next();
};
