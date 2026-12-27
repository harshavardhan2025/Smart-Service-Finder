import Notification from "../models/Notification.js";
import { isHexObjectId, cleanStr, clampPagination } from "../utils/commonUtils.js";

function buildUserScopedFilter(user) {
  const uid = user._id.toString();
  if (user.role === "admin") {
    return {
      $or: [
        { role: "admin" },
        { role: "all" },
        { user_id: uid },
      ],
    };
  }
  const effectiveRole = user.role === "worker" || user.isWorker === true ? "worker" : "user";
  const roles = effectiveRole === "worker" ? ["worker", "user"] : ["user"];
  return {
    $or: [
      { user_id: uid },
      { role: { $in: [...roles, "all"] }, user_id: { $exists: false } },
      { role: { $in: [...roles, "all"] }, user_id: "" },
      { role: { $in: [...roles, "all"] }, user_id: null },
    ],
  };
}

export const getNotifications = async (req, res) => {
  try {
    const { limit, skip } = clampPagination(req.query.page, req.query.limit, 100, 200);
    const isAdmin = req.user.role === "admin";
    let filter;

    if (isAdmin) {
      const role = typeof req.query.role === "string" ? req.query.role.trim() : "";
      const userId = typeof req.query.user_id === "string" ? req.query.user_id.trim() : "";
      if (role && userId) {
        filter = {
          $or: [
            { role, user_id: userId },
            { role, user_id: { $exists: false } },
            { role, user_id: "" },
            { role, user_id: null },
            { role: "all", user_id: { $exists: false } },
            { role: "all", user_id: "" },
            { role: "all", user_id: null },
          ],
        };
      } else if (role) {
        filter = { $or: [{ role }, { role: "all" }] };
      } else if (userId) {
        filter = { user_id: userId };
      } else {
        filter = {};
      }
    } else {
      // Strictly scoped to authenticated user — prevents reading admin SOS alerts or other users' notifications!
      filter = buildUserScopedFilter(req.user);
    }

    const list = await Notification.find(filter)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean();
    return res.status(200).json(list);
  } catch (error) {
    console.error("[getNotifications] Error:", error.message);
    return res.status(500).json({ error: "Failed to load notifications." });
  }
};

export const createNotification = async (req, res) => {
  try {
    const title = cleanStr(req.body.title, 200);
    const message = cleanStr(req.body.message, 2000);
    if (!title || !message) {
      return res.status(400).json({ error: "title and message are required." });
    }
    const role = cleanStr(req.body.role, 20) || "all";
    const type = cleanStr(req.body.type, 30) || "info";
    const userId = typeof req.body.user_id === "string" ? cleanStr(req.body.user_id, 60) : "";

    const alert = await Notification.create({
      role,
      title,
      message,
      type,
      user_id: userId,
      is_read: false,
    });
    return res.status(201).json({ success: true, notification: alert });
  } catch (error) {
    console.error("[createNotification] Error:", error.message);
    return res.status(400).json({ error: "Failed to create notification." });
  }
};

export const markAllRead = async (req, res) => {
  try {
    const baseFilter = req.user.role === "admin" && typeof req.body.role === "string"
      ? { $or: [{ role: req.body.role.trim() }, { role: "all" }] }
      : buildUserScopedFilter(req.user);

    const filter = { $and: [baseFilter, { is_read: false }] };
    const result = await Notification.updateMany(filter, { $set: { is_read: true } });
    return res.status(200).json({ success: true, count: result.modifiedCount });
  } catch (error) {
    console.error("[markAllRead] Error:", error.message);
    return res.status(500).json({ error: "Failed to mark notifications as read." });
  }
};

export const updateNotification = async (req, res) => {
  try {
    if (!isHexObjectId(req.params.id)) {
      return res.status(400).json({ error: "Invalid notification ID." });
    }
    const existing = await Notification.findById(req.params.id).lean();
    if (!existing) return res.status(404).json({ error: "Notification not found." });

    const isAdmin = req.user.role === "admin";
    const uid = req.user._id.toString();
    const isOwner = existing.user_id === uid;
    if (!isAdmin && !isOwner) {
      return res.status(403).json({ error: "Access denied." });
    }

    // Strict allowlist — only `is_read` may be toggled (no overwriting title/message/role/user_id)
    const isRead = typeof req.body.is_read === "boolean" ? req.body.is_read : true;
    const updated = await Notification.findByIdAndUpdate(
      req.params.id,
      { $set: { is_read: isRead } },
      { returnDocument: "after" }
    );
    return res.status(200).json({ success: true, notification: updated });
  } catch (error) {
    console.error("[updateNotification] Error:", error.message);
    return res.status(500).json({ error: "Failed to update notification." });
  }
};

export const getNotificationById = async (req, res) => {
  try {
    if (!isHexObjectId(req.params.id)) {
      return res.status(400).json({ error: "Invalid notification ID." });
    }
    const alert = await Notification.findById(req.params.id).lean();
    if (!alert) return res.status(404).json({ error: "Notification not found." });

    const isAdmin = req.user.role === "admin";
    const uid = req.user._id.toString();
    const isOwner = alert.user_id === uid;
    const isPublicBroadcast = (!alert.user_id || alert.user_id === "") && alert.role !== "admin";
    if (!isAdmin && !isOwner && !isPublicBroadcast) {
      return res.status(403).json({ error: "Access denied." });
    }
    return res.status(200).json({ success: true, notification: alert });
  } catch (error) {
    console.error("[getNotificationById] Error:", error.message);
    return res.status(500).json({ error: "Failed to load notification." });
  }
};
