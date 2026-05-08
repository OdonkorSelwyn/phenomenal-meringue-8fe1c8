// routes/notifications.js
// =============================================================
// NOTIFICATIONS API — Bell icon, dropdown, mark read
// =============================================================

const express = require("express");
const router = express.Router();
const { db } = require("../database/init");
const { requireAuth } = require("../middleware/auth");

router.use(requireAuth);

console.log("[NOTIFICATIONS] Routes loading...");

// =============================================================
// 1. GET /api/notifications — Get user's notifications
// =============================================================
router.get("/", (req, res) => {
  console.log(`[NOTIFICATIONS] GET / for user ${req.user.id}`);
  try {
    const notifications = db
      .prepare(
        `SELECT * FROM notifications
         WHERE user_id = ?
         ORDER BY created_at DESC
         LIMIT 50`,
      )
      .all(req.user.id);

    const unread = db
      .prepare(
        "SELECT COUNT(*) as count FROM notifications WHERE user_id = ? AND is_read = 0",
      )
      .get(req.user.id);

    console.log(
      `[NOTIFICATIONS] Loaded ${notifications.length} notifications (${unread.count} unread)`,
    );

    res.json({
      notifications,
      unread: unread.count,
      total: notifications.length,
    });
  } catch (err) {
    console.error("[NOTIFICATIONS] Load error:", err.message);
    res.status(500).json({ error: "Failed to load notifications." });
  }
});

// =============================================================
// 2. GET /api/notifications/unread-count — Just the count
// =============================================================
router.get("/unread-count", (req, res) => {
  try {
    const result = db
      .prepare(
        "SELECT COUNT(*) as count FROM notifications WHERE user_id = ? AND is_read = 0",
      )
      .get(req.user.id);

    res.json({ count: result.count });
  } catch (err) {
    console.error("[NOTIFICATIONS] Count error:", err.message);
    res.status(500).json({ error: "Failed to get notification count." });
  }
});

// =============================================================
// 3. PUT /api/notifications/:id/read — Mark single as read
// =============================================================
router.put("/:id/read", (req, res) => {
  console.log(`[NOTIFICATIONS] PUT /${req.params.id}/read`);
  try {
    const notif = db
      .prepare("SELECT * FROM notifications WHERE id = ? AND user_id = ?")
      .get(req.params.id, req.user.id);

    if (!notif) {
      return res.status(404).json({ error: "Notification not found." });
    }

    db.prepare("UPDATE notifications SET is_read = 1 WHERE id = ?").run(
      req.params.id,
    );

    console.log(`[NOTIFICATIONS] Marked as read: ${req.params.id}`);
    res.json({ success: true, message: "Notification marked as read." });
  } catch (err) {
    console.error("[NOTIFICATIONS] Mark read error:", err.message);
    res.status(500).json({ error: "Failed to mark notification as read." });
  }
});

// =============================================================
// 4. PUT /api/notifications/mark-all-read — Mark all as read
// =============================================================
router.put("/mark-all-read", (req, res) => {
  console.log(`[NOTIFICATIONS] PUT /mark-all-read for user ${req.user.id}`);
  try {
    const result = db
      .prepare(
        "UPDATE notifications SET is_read = 1 WHERE user_id = ? AND is_read = 0",
      )
      .run(req.user.id);

    console.log(`[NOTIFICATIONS] Marked ${result.changes} as read`);
    res.json({
      success: true,
      message: `${result.changes} notifications marked as read.`,
      count: result.changes,
    });
  } catch (err) {
    console.error("[NOTIFICATIONS] Mark all read error:", err.message);
    res.status(500).json({ error: "Failed to mark notifications as read." });
  }
});

// =============================================================
// 5. DELETE /api/notifications/:id — Delete single notification
// =============================================================
router.delete("/:id", (req, res) => {
  console.log(`[NOTIFICATIONS] DELETE /${req.params.id}`);
  try {
    const notif = db
      .prepare("SELECT * FROM notifications WHERE id = ? AND user_id = ?")
      .get(req.params.id, req.user.id);

    if (!notif) {
      return res.status(404).json({ error: "Notification not found." });
    }

    db.prepare("DELETE FROM notifications WHERE id = ?").run(req.params.id);

    console.log(`[NOTIFICATIONS] Deleted: ${req.params.id}`);
    res.json({ success: true, message: "Notification deleted." });
  } catch (err) {
    console.error("[NOTIFICATIONS] Delete error:", err.message);
    res.status(500).json({ error: "Failed to delete notification." });
  }
});

// =============================================================
// 6. DELETE /api/notifications — Clear all notifications
// =============================================================
router.delete("/", (req, res) => {
  console.log(`[NOTIFICATIONS] DELETE all for user ${req.user.id}`);
  try {
    const result = db
      .prepare("DELETE FROM notifications WHERE user_id = ?")
      .run(req.user.id);

    console.log(`[NOTIFICATIONS] Cleared ${result.changes} notifications`);
    res.json({
      success: true,
      message: `${result.changes} notifications cleared.`,
    });
  } catch (err) {
    console.error("[NOTIFICATIONS] Clear error:", err.message);
    res.status(500).json({ error: "Failed to clear notifications." });
  }
});

// =============================================================
// 7. GET /api/notifications/all — Full page view (paginated)
// =============================================================
router.get("/all", (req, res) => {
  console.log(`[NOTIFICATIONS] GET /all for user ${req.user.id}`);
  try {
    const { page = 1, limit = 20 } = req.query;
    const offset = (parseInt(page) - 1) * parseInt(limit);

    const total = db
      .prepare("SELECT COUNT(*) as c FROM notifications WHERE user_id = ?")
      .get(req.user.id).c;

    const notifications = db
      .prepare(
        `SELECT * FROM notifications
         WHERE user_id = ?
         ORDER BY created_at DESC
         LIMIT ? OFFSET ?`,
      )
      .all(req.user.id, parseInt(limit), offset);

    res.json({
      notifications,
      pagination: {
        total,
        page: parseInt(page),
        limit: parseInt(limit),
        pages: Math.ceil(total / parseInt(limit)),
      },
    });
  } catch (err) {
    console.error("[NOTIFICATIONS] All error:", err.message);
    res.status(500).json({ error: "Failed to load notifications." });
  }
});

console.log("[NOTIFICATIONS] ✓ Routes loaded");

module.exports = router;
