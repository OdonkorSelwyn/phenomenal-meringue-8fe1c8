// routes/admin.js
// =============================================================
// ADMIN API ROUTES — Dashboard, Users, Vendors, Orders, Settings
// =============================================================

const express = require("express");
const router = express.Router();
const bcrypt = require("bcrypt");
const path = require("path");
const fs = require("fs");
const { db, createNotification, createAuditLog } = require("../database/init");
const { requireAuth, requireRole } = require("../middleware/auth");
const {
  validateEmail,
  validatePassword,
  sanitizeInput,
} = require("../middleware/validation");

// All admin routes require auth + admin role
router.use(requireAuth);
router.use(requireRole("admin"));

console.log("[ADMIN] Admin routes loading...");

// =============================================================
// 1. GET /api/admin/dashboard — Overview statistics
// =============================================================
router.get("/dashboard", (req, res) => {
  console.log("[ADMIN] GET /dashboard");
  try {
    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);
    const todayISO = todayStart.toISOString();

    const weekStart = new Date();
    weekStart.setDate(weekStart.getDate() - 7);
    const weekISO = weekStart.toISOString();

    // Total users
    const totalStudents = db
      .prepare(
        "SELECT COUNT(*) as c FROM users WHERE role = 'student' AND is_active = 1",
      )
      .get().c;
    const totalVendors = db
      .prepare(
        "SELECT COUNT(*) as c FROM users WHERE role = 'vendor' AND is_active = 1",
      )
      .get().c;
    const totalUsers = totalStudents + totalVendors;

    // Vendor approvals
    const pendingVendors = db
      .prepare(
        "SELECT COUNT(*) as c FROM vendors WHERE approval_status = 'pending'",
      )
      .get().c;
    const approvedVendors = db
      .prepare(
        "SELECT COUNT(*) as c FROM vendors WHERE approval_status = 'approved'",
      )
      .get().c;

    // Orders
    const todayOrders = db
      .prepare(
        "SELECT COUNT(*) as c, COALESCE(SUM(total_amount),0) as rev FROM orders WHERE created_at >= ? AND status != 'cancelled'",
      )
      .get(todayISO);
    const weekOrders = db
      .prepare(
        "SELECT COUNT(*) as c, COALESCE(SUM(total_amount),0) as rev FROM orders WHERE created_at >= ? AND status != 'cancelled'",
      )
      .get(weekISO);
    const allOrders = db
      .prepare(
        "SELECT COUNT(*) as c, COALESCE(SUM(total_amount),0) as rev FROM orders WHERE status != 'cancelled'",
      )
      .get();
    const totalRevenue = db
      .prepare(
        "SELECT COALESCE(SUM(total_amount),0) as rev FROM orders WHERE status = 'completed'",
      )
      .get().rev;

    // Popular items
    const popularItems = db
      .prepare(
        `SELECT oi.item_name, SUM(oi.quantity) as total_sold, SUM(oi.unit_price * oi.quantity) as revenue
       FROM order_items oi
       JOIN orders o ON oi.order_id = o.id
       WHERE o.status = 'completed'
       GROUP BY oi.item_name
       ORDER BY total_sold DESC LIMIT 5`,
      )
      .all();

    // Recent activity
    const recentOrders = db
      .prepare(
        `SELECT o.order_code, o.status, o.total_amount, o.created_at,
              u.first_name as student_name, v.business_name as vendor_name
       FROM orders o
       JOIN users u ON o.student_id = u.id
       JOIN vendors v ON o.vendor_id = v.id
       ORDER BY o.created_at DESC LIMIT 10`,
      )
      .all();

    // Active orders by status
    const ordersByStatus = db
      .prepare("SELECT status, COUNT(*) as count FROM orders GROUP BY status")
      .all();

    // Open disputes/reports
    const openDisputes = db
      .prepare("SELECT COUNT(*) as c FROM disputes WHERE status = 'open'")
      .get().c;
    const openReports = db
      .prepare("SELECT COUNT(*) as c FROM reports WHERE status = 'pending'")
      .get().c;
    const openTickets = db
      .prepare(
        "SELECT COUNT(*) as c FROM support_tickets WHERE status IN ('open','in_progress')",
      )
      .get().c;

    console.log("[ADMIN] Dashboard data loaded");

    res.json({
      users: {
        total: totalUsers,
        students: totalStudents,
        vendors: totalVendors,
      },
      vendors: { pending: pendingVendors, approved: approvedVendors },
      orders: {
        today: { count: todayOrders.c, revenue: todayOrders.rev },
        week: { count: weekOrders.c, revenue: weekOrders.rev },
        allTime: { count: allOrders.c, revenue: allOrders.rev },
        totalRevenue,
        byStatus: ordersByStatus,
      },
      popularItems,
      recentOrders,
      support: {
        disputes: openDisputes,
        reports: openReports,
        tickets: openTickets,
      },
    });
  } catch (err) {
    console.error("[ADMIN] Dashboard error:", err.message);
    res.status(500).json({ error: "Failed to load dashboard." });
  }
});

// =============================================================
// 2. GET /api/admin/users — List all users
// =============================================================
router.get("/users", (req, res) => {
  console.log("[ADMIN] GET /users");
  try {
    const { role, search, status, page = 1, limit = 50 } = req.query;
    const offset = (parseInt(page) - 1) * parseInt(limit);

    let where = "WHERE 1=1";
    const params = [];

    if (role && role !== "all") {
      where += " AND u.role = ?";
      params.push(role);
    }

    if (status === "active") {
      where += " AND u.is_active = 1";
    } else if (status === "inactive") {
      where += " AND u.is_active = 0";
    }

    if (search) {
      where +=
        " AND (u.first_name LIKE ? OR u.last_name LIKE ? OR u.email LIKE ? OR u.unique_id LIKE ?)";
      const s = `%${search}%`;
      params.push(s, s, s, s);
    }

    const total = db
      .prepare(`SELECT COUNT(*) as c FROM users u ${where}`)
      .get(...params).c;

    const users = db
      .prepare(
        `SELECT u.id, u.unique_id, u.email, u.role, u.first_name, u.last_name, u.phone,
              u.profile_image, u.is_active, u.created_at, u.last_login,
              v.business_name, v.approval_status, v.is_verified, v.location
       FROM users u
       LEFT JOIN vendors v ON u.id = v.user_id AND u.role = 'vendor'
       ${where}
       ORDER BY u.created_at DESC
       LIMIT ? OFFSET ?`,
      )
      .all(...params, parseInt(limit), offset);

    res.json({
      users,
      pagination: {
        total,
        page: parseInt(page),
        limit: parseInt(limit),
        pages: Math.ceil(total / parseInt(limit)),
      },
    });
  } catch (err) {
    console.error("[ADMIN] Users list error:", err.message);
    res.status(500).json({ error: "Failed to load users." });
  }
});

// =============================================================
// 3. GET /api/admin/users/:userId — User detail
// =============================================================
router.get("/users/:userId", (req, res) => {
  console.log(`[ADMIN] GET /users/${req.params.userId}`);
  try {
    const user = db
      .prepare(
        `SELECT u.*, v.business_name, v.contact_number, v.location, v.approval_status,
              v.is_verified, v.rating_avg, v.total_ratings, v.total_sales, v.total_orders as vendor_orders,
              v.description, v.logo, v.business_reg_number, v.hygiene_score
       FROM users u
       LEFT JOIN vendors v ON u.id = v.user_id
       WHERE u.id = ?`,
      )
      .get(req.params.userId);

    if (!user) return res.status(404).json({ error: "User not found." });

    // Order history
    const orders = db
      .prepare(
        `SELECT o.id, o.order_code, o.status, o.total_amount, o.created_at, o.payment_status
       FROM orders o
       WHERE o.student_id = ? OR o.vendor_id = (SELECT id FROM vendors WHERE user_id = ?)
       ORDER BY o.created_at DESC LIMIT 20`,
      )
      .all(user.id, user.id);

    // Remove password hash
    delete user.password_hash;

    res.json({ user, orders });
  } catch (err) {
    console.error("[ADMIN] User detail error:", err.message);
    res.status(500).json({ error: "Failed to load user details." });
  }
});

// =============================================================
// 4. PUT /api/admin/users/:userId/toggle — Enable/Disable user
// =============================================================
router.put("/users/:userId/toggle", (req, res) => {
  console.log(`[ADMIN] PUT /users/${req.params.userId}/toggle`);
  try {
    const user = db
      .prepare("SELECT * FROM users WHERE id = ?")
      .get(req.params.userId);
    if (!user) return res.status(404).json({ error: "User not found." });

    if (user.role === "admin") {
      return res.status(400).json({ error: "Cannot disable admin accounts." });
    }

    const newStatus = user.is_active ? 0 : 1;
    db.prepare(
      "UPDATE users SET is_active = ?, updated_at = datetime('now') WHERE id = ?",
    ).run(newStatus, user.id);

    const action = newStatus ? "Account enabled" : "Account disabled";
    createAuditLog(
      req.user.id,
      `${action}: ${user.email}`,
      "user",
      user.id,
      String(user.is_active),
      String(newStatus),
      req.ip,
    );

    createNotification(
      user.id,
      newStatus ? "Account Activated" : "Account Suspended",
      newStatus
        ? "Your account has been reactivated."
        : "Your account has been suspended. Contact support.",
      "system",
    );

    console.log(`[ADMIN] User ${user.email}: ${action}`);
    res.json({ success: true, message: action, is_active: newStatus });
  } catch (err) {
    console.error("[ADMIN] Toggle user error:", err.message);
    res.status(500).json({ error: "Failed to toggle user status." });
  }
});

// =============================================================
// 5. PUT /api/admin/users/:userId/reset-password — Reset password
// =============================================================
router.put("/users/:userId/reset-password", (req, res) => {
  console.log(`[ADMIN] PUT /users/${req.params.userId}/reset-password`);
  try {
    const user = db
      .prepare("SELECT * FROM users WHERE id = ?")
      .get(req.params.userId);
    if (!user) return res.status(404).json({ error: "User not found." });

    const tempPassword =
      "Reset@" + Math.random().toString(36).slice(-6).toUpperCase();
    const hash = bcrypt.hashSync(
      tempPassword,
      parseInt(process.env.BCRYPT_ROUNDS) || 12,
    );

    db.prepare(
      "UPDATE users SET password_hash = ?, updated_at = datetime('now') WHERE id = ?",
    ).run(hash, user.id);

    createAuditLog(
      req.user.id,
      `Password reset for: ${user.email}`,
      "user",
      user.id,
      null,
      null,
      req.ip,
    );

    createNotification(
      user.id,
      "Password Reset",
      "Your password has been reset by an administrator. Please login with your new temporary password and change it immediately.",
      "system",
    );

    console.log(`[ADMIN] Password reset for: ${user.email}`);
    res.json({
      success: true,
      message: "Password reset successfully.",
      temp_password: tempPassword,
    });
  } catch (err) {
    console.error("[ADMIN] Reset password error:", err.message);
    res.status(500).json({ error: "Failed to reset password." });
  }
});

// =============================================================
// 6. GET /api/admin/vendors/pending — Pending vendor approvals
// =============================================================
router.get("/vendors/pending", (req, res) => {
  console.log("[ADMIN] GET /vendors/pending");
  try {
    const vendors = db
      .prepare(
        `SELECT v.*, u.email, u.first_name, u.last_name, u.phone, u.created_at as user_created
       FROM vendors v
       JOIN users u ON v.user_id = u.id
       WHERE v.approval_status = 'pending'
       ORDER BY v.created_at ASC`,
      )
      .all();

    res.json({ vendors });
  } catch (err) {
    console.error("[ADMIN] Pending vendors error:", err.message);
    res.status(500).json({ error: "Failed to load pending vendors." });
  }
});

// =============================================================
// 7. PUT /api/admin/vendors/:vendorId/approve — Approve vendor
// =============================================================
router.put("/vendors/:vendorId/approve", (req, res) => {
  console.log(`[ADMIN] PUT /vendors/${req.params.vendorId}/approve`);
  try {
    const vendor = db
      .prepare("SELECT * FROM vendors WHERE id = ?")
      .get(req.params.vendorId);
    if (!vendor) return res.status(404).json({ error: "Vendor not found." });

    if (vendor.approval_status === "approved") {
      return res.status(400).json({ error: "Vendor is already approved." });
    }

    db.prepare(
      "UPDATE vendors SET approval_status = 'approved', is_verified = 1, updated_at = datetime('now') WHERE id = ?",
    ).run(vendor.id);

    createNotification(
      vendor.user_id,
      "Vendor Approved! 🎉",
      "Your vendor account has been approved. You can now add menu items and start receiving orders!",
      "vendor",
    );

    createAuditLog(
      req.user.id,
      `Vendor approved: ${vendor.business_name}`,
      "vendor",
      vendor.id,
      "pending",
      "approved",
      req.ip,
    );

    console.log(`[ADMIN] Vendor approved: ${vendor.business_name}`);
    res.json({
      success: true,
      message: `${vendor.business_name} has been approved.`,
    });
  } catch (err) {
    console.error("[ADMIN] Approve vendor error:", err.message);
    res.status(500).json({ error: "Failed to approve vendor." });
  }
});

// =============================================================
// 8. PUT /api/admin/vendors/:vendorId/reject — Reject vendor
// =============================================================
router.put("/vendors/:vendorId/reject", (req, res) => {
  console.log(`[ADMIN] PUT /vendors/${req.params.vendorId}/reject`);
  try {
    const vendor = db
      .prepare("SELECT * FROM vendors WHERE id = ?")
      .get(req.params.vendorId);
    if (!vendor) return res.status(404).json({ error: "Vendor not found." });

    const { reason } = req.body;

    db.prepare(
      "UPDATE vendors SET approval_status = 'rejected', rejection_reason = ?, updated_at = datetime('now') WHERE id = ?",
    ).run(reason || "Application did not meet requirements.", vendor.id);

    createNotification(
      vendor.user_id,
      "Vendor Application Rejected",
      `Your vendor application was rejected. Reason: ${reason || "Application did not meet requirements."}`,
      "vendor",
    );

    createAuditLog(
      req.user.id,
      `Vendor rejected: ${vendor.business_name}`,
      "vendor",
      vendor.id,
      "pending",
      "rejected",
      req.ip,
    );

    console.log(`[ADMIN] Vendor rejected: ${vendor.business_name}`);
    res.json({
      success: true,
      message: `${vendor.business_name} has been rejected.`,
    });
  } catch (err) {
    console.error("[ADMIN] Reject vendor error:", err.message);
    res.status(500).json({ error: "Failed to reject vendor." });
  }
});

// =============================================================
// 9. GET /api/admin/orders — All orders with filters
// =============================================================
router.get("/orders", (req, res) => {
  console.log("[ADMIN] GET /orders");
  try {
    const {
      status,
      vendor_id,
      student_id,
      search,
      period,
      page = 1,
      limit = 50,
    } = req.query;
    const offset = (parseInt(page) - 1) * parseInt(limit);

    let where = "WHERE 1=1";
    const params = [];

    if (status && status !== "all") {
      where += " AND o.status = ?";
      params.push(status);
    }
    if (vendor_id) {
      where += " AND o.vendor_id = ?";
      params.push(vendor_id);
    }
    if (student_id) {
      where += " AND o.student_id = ?";
      params.push(student_id);
    }
    if (search) {
      where +=
        " AND (o.order_code LIKE ? OR u.first_name LIKE ? OR v.business_name LIKE ?)";
      const s = `%${search}%`;
      params.push(s, s, s);
    }
    if (period) {
      const now = new Date();
      let start;
      if (period === "today")
        start = new Date(now.getFullYear(), now.getMonth(), now.getDate());
      else if (period === "7days")
        start = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
      else if (period === "30days")
        start = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
      if (start) {
        where += " AND o.created_at >= ?";
        params.push(start.toISOString());
      }
    }

    const total = db
      .prepare(
        `SELECT COUNT(*) as c FROM orders o
       JOIN users u ON o.student_id = u.id
       JOIN vendors v ON o.vendor_id = v.id
       ${where}`,
      )
      .get(...params).c;

    const orders = db
      .prepare(
        `SELECT o.*, u.first_name as student_name, u.last_name as student_last,
              u.email as student_email, v.business_name as vendor_name
       FROM orders o
       JOIN users u ON o.student_id = u.id
       JOIN vendors v ON o.vendor_id = v.id
       ${where}
       ORDER BY o.created_at DESC
       LIMIT ? OFFSET ?`,
      )
      .all(...params, parseInt(limit), offset);

    // Add items to each order
    const ordersWithItems = orders.map((order) => {
      const items = db
        .prepare("SELECT * FROM order_items WHERE order_id = ?")
        .all(order.id);
      return { ...order, items };
    });

    res.json({
      orders: ordersWithItems,
      pagination: {
        total,
        page: parseInt(page),
        limit: parseInt(limit),
        pages: Math.ceil(total / parseInt(limit)),
      },
    });
  } catch (err) {
    console.error("[ADMIN] Orders error:", err.message);
    res.status(500).json({ error: "Failed to load orders." });
  }
});

// =============================================================
// 10. GET /api/admin/analytics — Platform-wide analytics
// =============================================================
router.get("/analytics", (req, res) => {
  console.log("[ADMIN] GET /analytics");
  try {
    const { period = "30days" } = req.query;
    const now = new Date();
    let startDate;

    switch (period) {
      case "today":
        startDate = new Date(now.getFullYear(), now.getMonth(), now.getDate());
        break;
      case "7days":
        startDate = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
        break;
      case "30days":
        startDate = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
        break;
      case "90days":
        startDate = new Date(now.getTime() - 90 * 24 * 60 * 60 * 1000);
        break;
      case "all":
        startDate = new Date("2000-01-01");
        break;
      default:
        startDate = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
    }
    const startISO = startDate.toISOString();

    // Revenue over time
    const dailyRevenue = db
      .prepare(
        `SELECT DATE(created_at) as date, COUNT(*) as orders, COALESCE(SUM(total_amount),0) as revenue
       FROM orders WHERE created_at >= ? AND status = 'completed'
       GROUP BY DATE(created_at) ORDER BY date ASC`,
      )
      .all(startISO);

    // Revenue by vendor
    const vendorRevenue = db
      .prepare(
        `SELECT v.business_name, COUNT(o.id) as orders, COALESCE(SUM(o.total_amount),0) as revenue
       FROM orders o JOIN vendors v ON o.vendor_id = v.id
       WHERE o.created_at >= ? AND o.status = 'completed'
       GROUP BY v.id ORDER BY revenue DESC LIMIT 10`,
      )
      .all(startISO);

    // Revenue by category
    const categoryRevenue = db
      .prepare(
        `SELECT c.name as category, COALESCE(SUM(oi.unit_price * oi.quantity),0) as revenue
       FROM order_items oi
       JOIN orders o ON oi.order_id = o.id
       JOIN menu_items mi ON oi.item_id = mi.id
       JOIN categories c ON mi.category_id = c.id
       WHERE o.created_at >= ? AND o.status = 'completed'
       GROUP BY c.id ORDER BY revenue DESC`,
      )
      .all(startISO);

    // Peak hours
    const peakHours = db
      .prepare(
        `SELECT CAST(strftime('%H', created_at) AS INTEGER) as hour, COUNT(*) as orders
       FROM orders WHERE created_at >= ? AND status != 'cancelled'
       GROUP BY hour ORDER BY hour`,
      )
      .all(startISO);

    // Most active students
    const activeStudents = db
      .prepare(
        `SELECT u.first_name, u.last_name, COUNT(o.id) as orders, SUM(o.total_amount) as spent
       FROM orders o JOIN users u ON o.student_id = u.id
       WHERE o.created_at >= ? AND o.status = 'completed'
       GROUP BY u.id ORDER BY orders DESC LIMIT 10`,
      )
      .all(startISO);

    // Top items
    const topItems = db
      .prepare(
        `SELECT oi.item_name, SUM(oi.quantity) as sold, SUM(oi.unit_price * oi.quantity) as revenue
       FROM order_items oi JOIN orders o ON oi.order_id = o.id
       WHERE o.created_at >= ? AND o.status = 'completed'
       GROUP BY oi.item_name ORDER BY sold DESC LIMIT 10`,
      )
      .all(startISO);

    // Cancelled orders analysis
    const cancelledOrders = db
      .prepare(
        `SELECT COUNT(*) as count, COALESCE(SUM(total_amount),0) as lost_revenue
       FROM orders WHERE created_at >= ? AND status = 'cancelled'`,
      )
      .get(startISO);

    // User growth
    const newUsers = db
      .prepare(
        `SELECT DATE(created_at) as date, COUNT(*) as count, role
       FROM users WHERE created_at >= ?
       GROUP BY DATE(created_at), role ORDER BY date ASC`,
      )
      .all(startISO);

    res.json({
      period,
      dailyRevenue,
      vendorRevenue,
      categoryRevenue,
      peakHours,
      activeStudents,
      topItems,
      cancelledOrders,
      newUsers,
    });
  } catch (err) {
    console.error("[ADMIN] Analytics error:", err.message);
    res.status(500).json({ error: "Failed to load analytics." });
  }
});

// =============================================================
// 11. GET /api/admin/settings — Platform settings
// =============================================================
router.get("/settings", (req, res) => {
  console.log("[ADMIN] GET /settings");
  try {
    const settings = db.prepare("SELECT * FROM platform_settings").all();
    const settingsObj = {};
    settings.forEach((s) => {
      settingsObj[s.setting_key] = s.setting_value;
    });

    const operatingHours = db
      .prepare("SELECT * FROM operating_hours ORDER BY day_of_week")
      .all();
    const holidays = db.prepare("SELECT * FROM holidays ORDER BY date").all();

    res.json({ settings: settingsObj, operatingHours, holidays });
  } catch (err) {
    console.error("[ADMIN] Settings error:", err.message);
    res.status(500).json({ error: "Failed to load settings." });
  }
});

// =============================================================
// 12. PUT /api/admin/settings — Update platform settings
// =============================================================
router.put("/settings", (req, res) => {
  console.log("[ADMIN] PUT /settings");
  try {
    const { settings } = req.body;
    if (!settings || typeof settings !== "object") {
      return res.status(400).json({ error: "Invalid settings data." });
    }

    const updateStmt = db.prepare(
      "UPDATE platform_settings SET setting_value = ?, updated_at = datetime('now') WHERE setting_key = ?",
    );

    const updateAll = db.transaction((settingsObj) => {
      for (const [key, value] of Object.entries(settingsObj)) {
        const oldSetting = db
          .prepare(
            "SELECT setting_value FROM platform_settings WHERE setting_key = ?",
          )
          .get(key);
        if (oldSetting) {
          updateStmt.run(String(value), key);
          createAuditLog(
            req.user.id,
            `Updated setting: ${key}`,
            "platform_settings",
            null,
            oldSetting.setting_value,
            String(value),
            req.ip,
          );
        }
      }
    });

    updateAll(settings);

    console.log("[ADMIN] Platform settings updated");
    res.json({ success: true, message: "Settings updated successfully." });
  } catch (err) {
    console.error("[ADMIN] Settings update error:", err.message);
    res.status(500).json({ error: "Failed to update settings." });
  }
});

// =============================================================
// 13. PUT /api/admin/settings/maintenance — Toggle maintenance
// =============================================================
router.put("/settings/maintenance", (req, res) => {
  console.log("[ADMIN] PUT /settings/maintenance");
  try {
    const { enabled, message } = req.body;

    const oldVal = db
      .prepare(
        "SELECT setting_value FROM platform_settings WHERE setting_key = 'maintenance_mode'",
      )
      .get();

    db.prepare(
      "UPDATE platform_settings SET setting_value = ?, updated_at = datetime('now') WHERE setting_key = 'maintenance_mode'",
    ).run(enabled ? "true" : "false");

    if (message) {
      db.prepare(
        "UPDATE platform_settings SET setting_value = ?, updated_at = datetime('now') WHERE setting_key = 'maintenance_message'",
      ).run(message);
    }

    createAuditLog(
      req.user.id,
      `Maintenance mode ${enabled ? "enabled" : "disabled"}`,
      "platform_settings",
      null,
      oldVal ? oldVal.setting_value : null,
      enabled ? "true" : "false",
      req.ip,
    );

    console.log(`[ADMIN] Maintenance mode: ${enabled ? "ON" : "OFF"}`);
    res.json({
      success: true,
      message: `Maintenance mode ${enabled ? "enabled" : "disabled"}.`,
    });
  } catch (err) {
    console.error("[ADMIN] Maintenance error:", err.message);
    res.status(500).json({ error: "Failed to update maintenance mode." });
  }
});

// =============================================================
// 14. PUT /api/admin/settings/operating-hours — Update hours
// =============================================================
router.put("/settings/operating-hours", (req, res) => {
  console.log("[ADMIN] PUT /settings/operating-hours");
  try {
    const { hours } = req.body;
    if (!Array.isArray(hours)) {
      return res.status(400).json({ error: "Invalid hours data." });
    }

    const updateStmt = db.prepare(
      "UPDATE operating_hours SET is_open = ?, open_time = ?, close_time = ?, order_cutoff_minutes = ? WHERE day_of_week = ?",
    );

    const updateAll = db.transaction((hoursArr) => {
      hoursArr.forEach((h) => {
        updateStmt.run(
          h.is_open ? 1 : 0,
          h.open_time,
          h.close_time,
          h.order_cutoff_minutes || 30,
          h.day_of_week,
        );
      });
    });

    updateAll(hours);

    createAuditLog(
      req.user.id,
      "Updated operating hours",
      "operating_hours",
      null,
      null,
      null,
      req.ip,
    );

    console.log("[ADMIN] Operating hours updated");
    res.json({ success: true, message: "Operating hours updated." });
  } catch (err) {
    console.error("[ADMIN] Hours update error:", err.message);
    res.status(500).json({ error: "Failed to update operating hours." });
  }
});

// =============================================================
// 15. POST /api/admin/settings/holidays — Add holiday
// =============================================================
router.post("/settings/holidays", (req, res) => {
  console.log("[ADMIN] POST /settings/holidays");
  try {
    const { date, name, is_closed, special_open_time, special_close_time } =
      req.body;
    if (!date || !name) {
      return res.status(400).json({ error: "Date and name are required." });
    }

    db.prepare(
      "INSERT OR REPLACE INTO holidays (date, name, is_closed, special_open_time, special_close_time) VALUES (?, ?, ?, ?, ?)",
    ).run(
      date,
      sanitizeInput(name),
      is_closed !== false ? 1 : 0,
      special_open_time || null,
      special_close_time || null,
    );

    createAuditLog(
      req.user.id,
      `Added holiday: ${name} (${date})`,
      "holidays",
      null,
      null,
      null,
      req.ip,
    );

    res.json({ success: true, message: "Holiday added." });
  } catch (err) {
    console.error("[ADMIN] Add holiday error:", err.message);
    res.status(500).json({ error: "Failed to add holiday." });
  }
});

// =============================================================
// 16. DELETE /api/admin/settings/holidays/:id — Remove holiday
// =============================================================
router.delete("/settings/holidays/:id", (req, res) => {
  console.log(`[ADMIN] DELETE /settings/holidays/${req.params.id}`);
  try {
    db.prepare("DELETE FROM holidays WHERE id = ?").run(req.params.id);
    res.json({ success: true, message: "Holiday removed." });
  } catch (err) {
    console.error("[ADMIN] Delete holiday error:", err.message);
    res.status(500).json({ error: "Failed to remove holiday." });
  }
});

// =============================================================
// 17. GET /api/admin/categories — Manage categories
// =============================================================
router.get("/categories", (req, res) => {
  try {
    const categories = db
      .prepare("SELECT * FROM categories ORDER BY display_order")
      .all();
    res.json({ categories });
  } catch (err) {
    res.status(500).json({ error: "Failed to load categories." });
  }
});

// =============================================================
// 18. POST /api/admin/categories — Add category
// =============================================================
router.post("/categories", (req, res) => {
  console.log("[ADMIN] POST /categories");
  try {
    const { name, icon } = req.body;
    if (!name)
      return res.status(400).json({ error: "Category name is required." });

    const maxOrder =
      db.prepare("SELECT MAX(display_order) as m FROM categories").get().m || 0;

    db.prepare(
      "INSERT INTO categories (name, icon, display_order) VALUES (?, ?, ?)",
    ).run(sanitizeInput(name.trim()), icon || "fas fa-utensils", maxOrder + 1);

    createAuditLog(
      req.user.id,
      `Added category: ${name}`,
      "categories",
      null,
      null,
      null,
      req.ip,
    );

    res.status(201).json({ success: true, message: "Category added." });
  } catch (err) {
    console.error("[ADMIN] Add category error:", err.message);
    if (err.message.includes("UNIQUE")) {
      return res.status(400).json({ error: "Category already exists." });
    }
    res.status(500).json({ error: "Failed to add category." });
  }
});

// =============================================================
// 19. PUT /api/admin/categories/:id — Update category
// =============================================================
router.put("/categories/:id", (req, res) => {
  try {
    const { name, icon, is_active } = req.body;
    db.prepare(
      "UPDATE categories SET name = COALESCE(?,name), icon = COALESCE(?,icon), is_active = COALESCE(?,is_active) WHERE id = ?",
    ).run(
      name || null,
      icon || null,
      is_active !== undefined ? (is_active ? 1 : 0) : null,
      req.params.id,
    );

    res.json({ success: true, message: "Category updated." });
  } catch (err) {
    res.status(500).json({ error: "Failed to update category." });
  }
});

// =============================================================
// 20. DELETE /api/admin/categories/:id — Delete category
// =============================================================
router.delete("/categories/:id", (req, res) => {
  try {
    const itemCount = db
      .prepare("SELECT COUNT(*) as c FROM menu_items WHERE category_id = ?")
      .get(req.params.id).c;
    if (itemCount > 0) {
      return res.status(400).json({
        error: `Cannot delete: ${itemCount} menu items use this category.`,
      });
    }
    db.prepare("DELETE FROM categories WHERE id = ?").run(req.params.id);
    res.json({ success: true, message: "Category deleted." });
  } catch (err) {
    res.status(500).json({ error: "Failed to delete category." });
  }
});

// =============================================================
// 21. GET /api/admin/menu — All menu items across vendors
// =============================================================
router.get("/menu", (req, res) => {
  console.log("[ADMIN] GET /menu");
  try {
    const { vendor_id, category_id, search } = req.query;
    let where = "WHERE mi.is_deleted = 0";
    const params = [];

    if (vendor_id) {
      where += " AND mi.vendor_id = ?";
      params.push(vendor_id);
    }
    if (category_id) {
      where += " AND mi.category_id = ?";
      params.push(category_id);
    }
    if (search) {
      where += " AND mi.name LIKE ?";
      params.push(`%${search}%`);
    }

    const items = db
      .prepare(
        `SELECT mi.*, c.name as category_name, v.business_name as vendor_name
       FROM menu_items mi
       JOIN categories c ON mi.category_id = c.id
       JOIN vendors v ON mi.vendor_id = v.id
       ${where}
       ORDER BY v.business_name, mi.name`,
      )
      .all(...params);

    res.json({ items });
  } catch (err) {
    res.status(500).json({ error: "Failed to load menu items." });
  }
});

// =============================================================
// 22. PUT /api/admin/menu/:itemId/flag — Flag/unflag item
// =============================================================
router.put("/menu/:itemId/flag", (req, res) => {
  try {
    const { is_available } = req.body;
    db.prepare(
      "UPDATE menu_items SET is_available = ?, updated_at = datetime('now') WHERE id = ?",
    ).run(is_available ? 1 : 0, req.params.itemId);

    const item = db
      .prepare("SELECT name, vendor_id FROM menu_items WHERE id = ?")
      .get(req.params.itemId);
    if (item) {
      const vendor = db
        .prepare("SELECT user_id FROM vendors WHERE id = ?")
        .get(item.vendor_id);
      if (vendor) {
        createNotification(
          vendor.user_id,
          is_available ? "Item Restored by Admin" : "Item Flagged by Admin",
          `"${item.name}" has been ${is_available ? "restored" : "flagged as inappropriate"} by an administrator.`,
          "system",
        );
      }
    }

    res.json({
      success: true,
      message: `Item ${is_available ? "restored" : "flagged"}.`,
    });
  } catch (err) {
    res.status(500).json({ error: "Failed to update item." });
  }
});
// DELETE /api/admin/menu/:id — Hard delete or soft delete based on order history
router.delete("/menu/:id", requireAuth, requireRole("admin"), (req, res) => {
  console.log(`[ADMIN] DELETE /menu/${req.params.id}`);
  try {
    const itemId = parseInt(req.params.id);

    // Check if item exists
    const item = db
      .prepare("SELECT * FROM menu_items WHERE id = ?")
      .get(itemId);
    if (!item) {
      return res.status(404).json({ error: "Menu item not found." });
    }

    // Check if item has any orders
    const orderCheck = db
      .prepare("SELECT COUNT(*) as count FROM order_items WHERE item_id = ?")
      .get(itemId);

    if (orderCheck.count > 0) {
      // Soft delete — has order history, preserve for receipts
      db.prepare(
        "UPDATE menu_items SET is_deleted = 1, is_available = 0 WHERE id = ?",
      ).run(itemId);

      createAuditLog(
        req.user.id,
        "Soft deleted menu item",
        "menu_item",
        itemId,
        item.name,
        "hidden",
        req.ip,
      );

      return res.json({
        success: true,
        message: `"${item.name}" has been hidden from the menu (has order history, preserved for receipts).`,
        type: "soft",
      });
    } else {
      // Hard delete — no orders, safe to fully remove
      db.prepare("DELETE FROM item_sizes WHERE item_id = ?").run(itemId);
      db.prepare("DELETE FROM menu_items WHERE id = ?").run(itemId);

      createAuditLog(
        req.user.id,
        "Hard deleted menu item",
        "menu_item",
        itemId,
        item.name,
        "deleted",
        req.ip,
      );

      return res.json({
        success: true,
        message: `"${item.name}" has been permanently deleted.`,
        type: "hard",
      });
    }
  } catch (err) {
    console.error("[ADMIN] Delete menu item error:", err.message);
    res.status(500).json({ error: "Failed to delete menu item." });
  }
});

// =============================================================
// 23. GET /api/admin/disputes — All disputes
// =============================================================
router.get("/disputes", (req, res) => {
  try {
    const { status } = req.query;
    let where = "";
    const params = [];
    if (status && status !== "all") {
      where = "WHERE d.status = ?";
      params.push(status);
    }

    const disputes = db
      .prepare(
        `SELECT d.*, u.first_name as reporter_name, u.email as reporter_email,
              o.order_code, o.total_amount
       FROM disputes d
       JOIN users u ON d.reporter_id = u.id
       JOIN orders o ON d.order_id = o.id
       ${where}
       ORDER BY d.created_at DESC`,
      )
      .all(...params);

    res.json({ disputes });
  } catch (err) {
    res.status(500).json({ error: "Failed to load disputes." });
  }
});

// =============================================================
// 24. PUT /api/admin/disputes/:id — Resolve dispute
// =============================================================
router.put("/disputes/:id", (req, res) => {
  try {
    const { status, resolution } = req.body;
    db.prepare(
      "UPDATE disputes SET status = ?, resolution = ?, admin_id = ?, updated_at = datetime('now') WHERE id = ?",
    ).run(status, resolution || null, req.user.id, req.params.id);

    const dispute = db
      .prepare("SELECT * FROM disputes WHERE id = ?")
      .get(req.params.id);
    if (dispute) {
      createNotification(
        dispute.reporter_id,
        "Dispute Updated",
        `Your dispute has been ${status}.`,
        "system",
      );
    }

    res.json({ success: true, message: "Dispute updated." });
  } catch (err) {
    res.status(500).json({ error: "Failed to update dispute." });
  }
});

// =============================================================
// 25. GET /api/admin/reports — All reports
// =============================================================
router.get("/reports", (req, res) => {
  try {
    const { status } = req.query;
    let where = "";
    const params = [];
    if (status && status !== "all") {
      where = "WHERE r.status = ?";
      params.push(status);
    }

    const reports = db
      .prepare(
        `SELECT r.*, u.first_name as reporter_name, u.email as reporter_email,
              v.business_name as vendor_name
       FROM reports r
       JOIN users u ON r.reporter_id = u.id
       LEFT JOIN vendors v ON r.reported_vendor_id = v.id
       ${where}
       ORDER BY r.created_at DESC`,
      )
      .all(...params);

    res.json({ reports });
  } catch (err) {
    res.status(500).json({ error: "Failed to load reports." });
  }
});

// =============================================================
// 26. PUT /api/admin/reports/:id — Handle report
// =============================================================
router.put("/reports/:id", (req, res) => {
  try {
    const { status, admin_notes } = req.body;
    db.prepare(
      "UPDATE reports SET status = ?, admin_notes = ?, updated_at = datetime('now') WHERE id = ?",
    ).run(status, admin_notes || null, req.params.id);

    res.json({ success: true, message: "Report updated." });
  } catch (err) {
    res.status(500).json({ error: "Failed to update report." });
  }
});

// =============================================================
// 27. GET /api/admin/support-tickets — Support tickets
// =============================================================
router.get("/support-tickets", (req, res) => {
  try {
    const { status } = req.query;
    let where = "";
    const params = [];
    if (status && status !== "all") {
      where = "WHERE st.status = ?";
      params.push(status);
    }

    const tickets = db
      .prepare(
        `SELECT st.*, u.first_name, u.last_name, u.email, u.role
       FROM support_tickets st
       JOIN users u ON st.user_id = u.id
       ${where}
       ORDER BY
         CASE st.priority WHEN 'urgent' THEN 1 WHEN 'high' THEN 2 WHEN 'normal' THEN 3 WHEN 'low' THEN 4 END,
         st.created_at DESC`,
      )
      .all(...params);

    res.json({ tickets });
  } catch (err) {
    res.status(500).json({ error: "Failed to load support tickets." });
  }
});

// =============================================================
// 28. PUT /api/admin/support-tickets/:id — Respond to ticket
// =============================================================
router.put("/support-tickets/:id", (req, res) => {
  try {
    const { status, admin_response } = req.body;
    db.prepare(
      "UPDATE support_tickets SET status = ?, admin_response = ?, admin_id = ?, updated_at = datetime('now') WHERE id = ?",
    ).run(status, admin_response || null, req.user.id, req.params.id);

    const ticket = db
      .prepare("SELECT * FROM support_tickets WHERE id = ?")
      .get(req.params.id);
    if (ticket) {
      createNotification(
        ticket.user_id,
        "Support Ticket Updated",
        `Your ticket "${ticket.subject}" has been updated.`,
        "system",
      );
    }

    res.json({ success: true, message: "Ticket updated." });
  } catch (err) {
    res.status(500).json({ error: "Failed to update ticket." });
  }
});

// =============================================================
// 29. GET /api/admin/audit-logs — Audit log
// =============================================================
router.get("/audit-logs", (req, res) => {
  console.log("[ADMIN] GET /audit-logs");
  try {
    const { page = 1, limit = 50 } = req.query;
    const offset = (parseInt(page) - 1) * parseInt(limit);

    const total = db.prepare("SELECT COUNT(*) as c FROM audit_logs").get().c;

    const logs = db
      .prepare(
        `SELECT al.*, u.email as user_email, u.first_name, u.role
       FROM audit_logs al
       LEFT JOIN users u ON al.user_id = u.id
       ORDER BY al.created_at DESC
       LIMIT ? OFFSET ?`,
      )
      .all(parseInt(limit), offset);

    res.json({
      logs,
      pagination: {
        total,
        page: parseInt(page),
        limit: parseInt(limit),
        pages: Math.ceil(total / parseInt(limit)),
      },
    });
  } catch (err) {
    console.error("[ADMIN] Audit logs error:", err.message);
    res.status(500).json({ error: "Failed to load audit logs." });
  }
});

// =============================================================
// 30. GET /api/admin/financial — Financial overview
// =============================================================
router.get("/financial", (req, res) => {
  console.log("[ADMIN] GET /financial");
  try {
    // Vendor payouts
    const vendorEarnings = db
      .prepare(
        `SELECT v.id, v.business_name, v.total_sales, v.total_orders,
              u.email, v.contact_number
       FROM vendors v
       JOIN users u ON v.user_id = u.id
       WHERE v.approval_status = 'approved'
       ORDER BY v.total_sales DESC`,
      )
      .all();

    // Transaction summary
    const totalCompleted = db
      .prepare(
        "SELECT COUNT(*) as c, COALESCE(SUM(total_amount),0) as total FROM orders WHERE status = 'completed'",
      )
      .get();

    const totalPending = db
      .prepare(
        "SELECT COUNT(*) as c, COALESCE(SUM(total_amount),0) as total FROM orders WHERE payment_status = 'pending' AND status != 'cancelled'",
      )
      .get();

    const totalPaid = db
      .prepare(
        "SELECT COUNT(*) as c, COALESCE(SUM(total_amount),0) as total FROM orders WHERE payment_status = 'paid'",
      )
      .get();

    // Monthly revenue
    const monthlyRevenue = db
      .prepare(
        `SELECT strftime('%Y-%m', created_at) as month,
              COUNT(*) as orders, COALESCE(SUM(total_amount),0) as revenue
       FROM orders WHERE status = 'completed'
       GROUP BY month ORDER BY month DESC LIMIT 12`,
      )
      .all();

    res.json({
      vendorEarnings,
      summary: {
        completed: totalCompleted,
        pending: totalPending,
        paid: totalPaid,
      },
      monthlyRevenue,
    });
  } catch (err) {
    console.error("[ADMIN] Financial error:", err.message);
    res.status(500).json({ error: "Failed to load financial data." });
  }
});

// =============================================================
// 31. PUT /api/admin/settings/password — Admin change own password
// =============================================================
router.put("/settings/password", (req, res) => {
  console.log("[ADMIN] PUT /settings/password");
  try {
    const { current_password, new_password } = req.body;
    if (!current_password || !new_password) {
      return res.status(400).json({ error: "Both passwords required." });
    }

    const user = db
      .prepare("SELECT password_hash FROM users WHERE id = ?")
      .get(req.user.id);
    if (!bcrypt.compareSync(current_password, user.password_hash)) {
      return res.status(400).json({ error: "Current password is incorrect." });
    }

    const check = validatePassword(new_password);
    if (!check.valid) {
      return res.status(400).json({
        error: "Password does not meet requirements.",
        checks: check.checks,
      });
    }

    const hash = bcrypt.hashSync(
      new_password,
      parseInt(process.env.BCRYPT_ROUNDS) || 12,
    );
    db.prepare(
      "UPDATE users SET password_hash = ?, updated_at = datetime('now') WHERE id = ?",
    ).run(hash, req.user.id);

    createAuditLog(
      req.user.id,
      "Admin password changed",
      "user",
      req.user.id,
      null,
      null,
      req.ip,
    );

    res.json({ success: true, message: "Password changed successfully." });
  } catch (err) {
    console.error("[ADMIN] Password change error:", err.message);
    res.status(500).json({ error: "Failed to change password." });
  }
});

// =============================================================
// 32. GET /api/admin/export/:type — Export data
// =============================================================
router.get("/export/:type", (req, res) => {
  console.log(`[ADMIN] GET /export/${req.params.type}`);
  try {
    const { type } = req.params;
    const { period } = req.query;

    let data;
    let filename;

    switch (type) {
      case "orders":
        data = db
          .prepare(
            `SELECT o.order_code, o.status, o.total_amount, o.payment_status, o.order_type,
                  o.created_at, u.first_name || ' ' || u.last_name as student, v.business_name as vendor
           FROM orders o
           JOIN users u ON o.student_id = u.id
           JOIN vendors v ON o.vendor_id = v.id
           ORDER BY o.created_at DESC`,
          )
          .all();
        filename = "orders_export.json";
        break;

      case "vendors":
        data = db
          .prepare(
            `SELECT v.business_name, v.contact_number, v.location, v.approval_status,
                  v.total_sales, v.total_orders, v.rating_avg, u.email
           FROM vendors v JOIN users u ON v.user_id = u.id
           ORDER BY v.business_name`,
          )
          .all();
        filename = "vendors_export.json";
        break;

      case "students":
        data = db
          .prepare(
            `SELECT u.unique_id, u.first_name, u.last_name, u.email, u.phone, u.created_at,
                  COUNT(o.id) as total_orders, COALESCE(SUM(o.total_amount),0) as total_spent
           FROM users u
           LEFT JOIN orders o ON u.id = o.student_id AND o.status = 'completed'
           WHERE u.role = 'student'
           GROUP BY u.id ORDER BY u.first_name`,
          )
          .all();
        filename = "students_export.json";
        break;

      default:
        return res.status(400).json({ error: "Invalid export type." });
    }

    res.setHeader("Content-Type", "application/json");
    res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
    res.json({
      exported_at: new Date().toISOString(),
      count: data.length,
      data,
    });
  } catch (err) {
    console.error("[ADMIN] Export error:", err.message);
    res.status(500).json({ error: "Failed to export data." });
  }
});

console.log("[ADMIN] ✓ Admin routes loaded");

module.exports = router;
