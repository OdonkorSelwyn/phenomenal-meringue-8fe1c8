// routes/vendor.js
// =============================================================
// VENDOR API ROUTES — Orders, Menu, Analytics, Settings
// =============================================================

const express = require("express");
const router = express.Router();
const bcrypt = require("bcrypt");
const path = require("path");
const fs = require("fs");
const { db, createNotification, createAuditLog } = require("../database/init");
const {
  requireAuth,
  requireRole,
  requireApprovedVendor,
} = require("../middleware/auth");
const {
  validateBusinessName,
  validatePhone,
  validatePassword,
  validatePrice,
  validatePositiveInteger,
  sanitizeInput,
} = require("../middleware/validation");

// All vendor routes require authentication + vendor role
router.use(requireAuth);
router.use(requireRole("vendor"));

console.log("[VENDOR] Vendor routes loading...");

// =============================================================
// HELPER: Get vendor record from user
// =============================================================
function getVendor(userId) {
  return db.prepare("SELECT * FROM vendors WHERE user_id = ?").get(userId);
}

// =============================================================
// 1. GET /api/vendor/profile — Dashboard profile data
// =============================================================
router.get("/profile", (req, res) => {
  console.log("[VENDOR] GET /profile");
  try {
    const vendor = getVendor(req.user.id);
    if (!vendor) {
      return res.status(404).json({ error: "Vendor profile not found." });
    }

    // Get today's stats
    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);
    const todayISO = todayStart.toISOString();

    const todayOrders = db
      .prepare(
        `SELECT COUNT(*) as count, COALESCE(SUM(total_amount), 0) as revenue
         FROM orders WHERE vendor_id = ? AND created_at >= ? AND status != 'cancelled'`,
      )
      .get(vendor.id, todayISO);

    const pendingOrders = db
      .prepare(
        "SELECT COUNT(*) as count FROM orders WHERE vendor_id = ? AND status = 'pending'",
      )
      .get(vendor.id);

    const preparingOrders = db
      .prepare(
        "SELECT COUNT(*) as count FROM orders WHERE vendor_id = ? AND status = 'preparing'",
      )
      .get(vendor.id);

    const readyOrders = db
      .prepare(
        "SELECT COUNT(*) as count FROM orders WHERE vendor_id = ? AND status = 'ready'",
      )
      .get(vendor.id);

    console.log(`[VENDOR] Profile loaded for: ${vendor.business_name}`);

    res.json({
      vendor: {
        id: vendor.id,
        user_id: vendor.user_id,
        business_name: vendor.business_name,
        contact_number: vendor.contact_number,
        location: vendor.location,
        logo: vendor.logo,
        description: vendor.description,
        is_verified: vendor.is_verified,
        approval_status: vendor.approval_status,
        rating_avg: vendor.rating_avg,
        total_ratings: vendor.total_ratings,
        hygiene_score: vendor.hygiene_score,
        operating_hours_start: vendor.operating_hours_start,
        operating_hours_end: vendor.operating_hours_end,
        is_open: vendor.is_open,
        total_sales: vendor.total_sales,
        total_orders: vendor.total_orders,
        created_at: vendor.created_at,
      },
      user: {
        unique_id: req.user.unique_id,
        email: req.user.email,
        first_name: req.user.first_name,
        last_name: req.user.last_name,
        phone: req.user.phone,
        profile_image: req.user.profile_image,
      },
      today: {
        orders: todayOrders.count,
        revenue: todayOrders.revenue,
      },
      active: {
        pending: pendingOrders.count,
        preparing: preparingOrders.count,
        ready: readyOrders.count,
      },
    });
  } catch (err) {
    console.error("[VENDOR] Profile error:", err.message);
    res.status(500).json({ error: "Failed to load vendor profile." });
  }
});

// =============================================================
// 2. GET /api/vendor/orders — Get orders with filters
// =============================================================
router.get("/orders", (req, res) => {
  console.log("[VENDOR] GET /orders");
  try {
    const vendor = getVendor(req.user.id);
    if (!vendor) return res.status(404).json({ error: "Vendor not found." });

    const { status, period, page = 1, limit = 50 } = req.query;
    const offset = (parseInt(page) - 1) * parseInt(limit);

    let whereClause = "WHERE o.vendor_id = ?";
    const params = [vendor.id];

    // Status filter
    if (status && status !== "all") {
      whereClause += " AND o.status = ?";
      params.push(status);
    }

    // Time period filter
    if (period) {
      const now = new Date();
      let startDate;
      switch (period) {
        case "today":
          startDate = new Date(
            now.getFullYear(),
            now.getMonth(),
            now.getDate(),
          );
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
        default:
          startDate = null;
      }
      if (startDate) {
        whereClause += " AND o.created_at >= ?";
        params.push(startDate.toISOString());
      }
    }

    // Get total count
    const countResult = db
      .prepare(`SELECT COUNT(*) as total FROM orders o ${whereClause}`)
      .get(...params);

    // Get orders with student info
    const orders = db
      .prepare(
        `SELECT o.*, u.first_name as student_first_name, u.last_name as student_last_name,
                u.phone as student_phone, u.profile_image as student_image
         FROM orders o
         JOIN users u ON o.student_id = u.id
         ${whereClause}
         ORDER BY
           CASE o.status
             WHEN 'pending' THEN 1
             WHEN 'preparing' THEN 2
             WHEN 'ready' THEN 3
             WHEN 'completed' THEN 4
             WHEN 'cancelled' THEN 5
           END,
           o.created_at DESC
         LIMIT ? OFFSET ?`,
      )
      .all(...params, parseInt(limit), offset);

    // Get order items for each order
    const ordersWithItems = orders.map((order) => {
      const items = db
        .prepare(
          `SELECT oi.*, mi.image as item_image
           FROM order_items oi
           LEFT JOIN menu_items mi ON oi.item_id = mi.id
           WHERE oi.order_id = ?`,
        )
        .all(order.id);

      // Check urgency (pickup time approaching)
      let urgency = "normal";
      if (
        order.pickup_time &&
        (order.status === "pending" || order.status === "preparing")
      ) {
        const pickupTime = new Date(order.pickup_time);
        const now = new Date();
        const diffMinutes = (pickupTime - now) / (1000 * 60);
        if (diffMinutes < 0) urgency = "overdue";
        else if (diffMinutes < 10) urgency = "urgent";
      }

      return { ...order, items, urgency };
    });

    // Get status counts
    const statusCounts = db
      .prepare(
        `SELECT status, COUNT(*) as count
         FROM orders WHERE vendor_id = ?
         GROUP BY status`,
      )
      .all(vendor.id);

    const counts = {
      all: 0,
      pending: 0,
      preparing: 0,
      ready: 0,
      completed: 0,
      cancelled: 0,
    };
    statusCounts.forEach((s) => {
      counts[s.status] = s.count;
      counts.all += s.count;
    });

    console.log(`[VENDOR] Loaded ${ordersWithItems.length} orders`);

    res.json({
      orders: ordersWithItems,
      counts,
      pagination: {
        total: countResult.total,
        page: parseInt(page),
        limit: parseInt(limit),
        pages: Math.ceil(countResult.total / parseInt(limit)),
      },
    });
  } catch (err) {
    console.error("[VENDOR] Orders error:", err.message);
    res.status(500).json({ error: "Failed to load orders." });
  }
});

// =============================================================
// 3. GET /api/vendor/orders/:orderId — Single order detail
// =============================================================
router.get("/orders/:orderId", (req, res) => {
  console.log(`[VENDOR] GET /orders/${req.params.orderId}`);
  try {
    const vendor = getVendor(req.user.id);
    if (!vendor) return res.status(404).json({ error: "Vendor not found." });

    const order = db
      .prepare(
        `SELECT o.*, u.first_name as student_first_name, u.last_name as student_last_name,
                u.phone as student_phone, u.email as student_email,
                u.profile_image as student_image
         FROM orders o
         JOIN users u ON o.student_id = u.id
         WHERE o.id = ? AND o.vendor_id = ?`,
      )
      .get(req.params.orderId, vendor.id);

    if (!order) {
      return res.status(404).json({ error: "Order not found." });
    }

    const items = db
      .prepare(
        `SELECT oi.*, mi.image as item_image
         FROM order_items oi
         LEFT JOIN menu_items mi ON oi.item_id = mi.id
         WHERE oi.order_id = ?`,
      )
      .all(order.id);

    // Get review if exists
    const review = db
      .prepare("SELECT * FROM reviews WHERE order_id = ?")
      .get(order.id);

    console.log(`[VENDOR] Order detail loaded: ${order.order_code}`);
    res.json({ order: { ...order, items, review } });
  } catch (err) {
    console.error("[VENDOR] Order detail error:", err.message);
    res.status(500).json({ error: "Failed to load order details." });
  }
});

// =============================================================
// 4. PUT /api/vendor/orders/:orderId/status — Update order status
// =============================================================
router.put("/orders/:orderId/status", (req, res) => {
  console.log(`[VENDOR] PUT /orders/${req.params.orderId}/status`);
  try {
    const vendor = getVendor(req.user.id);
    if (!vendor) return res.status(404).json({ error: "Vendor not found." });

    const { status } = req.body;
    const validTransitions = {
      pending: ["preparing", "cancelled"],
      preparing: ["ready"],
      ready: ["completed"],
    };

    const order = db
      .prepare("SELECT * FROM orders WHERE id = ? AND vendor_id = ?")
      .get(req.params.orderId, vendor.id);

    if (!order) {
      return res.status(404).json({ error: "Order not found." });
    }

    // Validate status transition
    const allowed = validTransitions[order.status];
    if (!allowed || !allowed.includes(status)) {
      console.log(`[VENDOR] Invalid transition: ${order.status} → ${status}`);
      return res.status(400).json({
        error: `Cannot change status from '${order.status}' to '${status}'.`,
      });
    }

    // Update order status
    db.prepare(
      "UPDATE orders SET status = ?, updated_at = datetime('now') WHERE id = ?",
    ).run(status, order.id);

    // Update vendor totals if completed
    if (status === "completed") {
      db.prepare(
        `UPDATE vendors SET
           total_orders = total_orders + 1,
           total_sales = total_sales + ?,
           updated_at = datetime('now')
         WHERE id = ?`,
      ).run(order.total_amount, vendor.id);

      // Update payment status to paid on completion
      db.prepare(
        "UPDATE orders SET payment_status = 'paid', updated_at = datetime('now') WHERE id = ?",
      ).run(order.id);
    }

    // Create notification for student
    const statusMessages = {
      preparing: `Your order ${order.order_code} is being prepared! 🍳`,
      ready: `Your order ${order.order_code} is ready for pickup! 🎉`,
      completed: `Order ${order.order_code} completed. Enjoy your meal! 😋`,
      cancelled: `Your order ${order.order_code} has been cancelled.`,
    };

    const notifTypes = {
      preparing: "order",
      ready: "order",
      completed: "order",
      cancelled: "alert",
    };

    createNotification(
      order.student_id,
      `Order ${status.charAt(0).toUpperCase() + status.slice(1)}`,
      statusMessages[status],
      notifTypes[status],
      order.id,
      "order",
    );

    console.log(
      `[VENDOR] Order ${order.order_code}: ${order.status} → ${status}`,
    );

    res.json({
      success: true,
      message: `Order status updated to '${status}'.`,
      order_code: order.order_code,
      new_status: status,
    });
  } catch (err) {
    console.error("[VENDOR] Status update error:", err.message);
    res.status(500).json({ error: "Failed to update order status." });
  }
});

// =============================================================
// 5. GET /api/vendor/menu — Get all menu items for this vendor
// =============================================================
router.get("/menu", (req, res) => {
  console.log("[VENDOR] GET /menu");
  try {
    const vendor = getVendor(req.user.id);
    if (!vendor) return res.status(404).json({ error: "Vendor not found." });

    const { include_deleted } = req.query;

    let query = `
      SELECT mi.*, c.name as category_name, c.icon as category_icon
      FROM menu_items mi
      JOIN categories c ON mi.category_id = c.id
      WHERE mi.vendor_id = ?`;

    if (!include_deleted || include_deleted !== "true") {
      query += " AND mi.is_deleted = 0";
    }

    query += " ORDER BY mi.is_deleted ASC, c.display_order ASC, mi.name ASC";

    const items = db.prepare(query).all(vendor.id);

    // Get sizes for each item
    const itemsWithSizes = items.map((item) => {
      const sizes = db
        .prepare(
          "SELECT * FROM item_sizes WHERE item_id = ? ORDER BY CASE size_name WHEN 'Small' THEN 1 WHEN 'Medium' THEN 2 WHEN 'Large' THEN 3 END",
        )
        .all(item.id);
      return { ...item, sizes };
    });

    // Get categories
    const categories = db
      .prepare(
        "SELECT * FROM categories WHERE is_active = 1 ORDER BY display_order",
      )
      .all();

    console.log(`[VENDOR] Menu loaded: ${itemsWithSizes.length} items`);
    res.json({ items: itemsWithSizes, categories });
  } catch (err) {
    console.error("[VENDOR] Menu error:", err.message);
    res.status(500).json({ error: "Failed to load menu." });
  }
});

// =============================================================
// 6. POST /api/vendor/menu — Add new menu item
// =============================================================
router.post("/menu", (req, res) => {
  console.log("[VENDOR] POST /menu");
  try {
    const vendor = getVendor(req.user.id);
    if (!vendor) return res.status(404).json({ error: "Vendor not found." });

    if (vendor.approval_status !== "approved") {
      return res
        .status(403)
        .json({ error: "Your vendor account must be approved first." });
    }

    const {
      name,
      description,
      category_id,
      sizes,
      stock_count,
      preparation_time,
      image,
    } = req.body;

    // Validate required fields
    if (!name || !name.trim()) {
      return res.status(400).json({ error: "Item name is required." });
    }
    if (!category_id) {
      return res.status(400).json({ error: "Category is required." });
    }
    if (!sizes || !Array.isArray(sizes) || sizes.length === 0) {
      return res
        .status(400)
        .json({ error: "At least one size with price is required." });
    }

    // Validate sizes
    for (const size of sizes) {
      if (!["Small", "Medium", "Large"].includes(size.name)) {
        return res.status(400).json({
          error: `Invalid size: ${size.name}. Must be Small, Medium, or Large.`,
        });
      }
      if (!validatePrice(String(size.price))) {
        return res
          .status(400)
          .json({ error: `Invalid price for ${size.name}.` });
      }
    }

    // Validate category exists
    const category = db
      .prepare("SELECT id FROM categories WHERE id = ? AND is_active = 1")
      .get(category_id);
    if (!category) {
      return res.status(400).json({ error: "Invalid category." });
    }

    // Insert menu item
    const result = db
      .prepare(
        `INSERT INTO menu_items (vendor_id, category_id, name, description, image, stock_count, preparation_time, is_available)
         VALUES (?, ?, ?, ?, ?, ?, ?, 1)`,
      )
      .run(
        vendor.id,
        category_id,
        sanitizeInput(name.trim()),
        sanitizeInput((description || "").trim()),
        image || null,
        parseInt(stock_count) || 0,
        parseInt(preparation_time) || 15,
      );

    const itemId = result.lastInsertRowid;

    // Insert sizes
    const insertSize = db.prepare(
      "INSERT INTO item_sizes (item_id, size_name, price, is_available) VALUES (?, ?, ?, 1)",
    );
    const insertSizes = db.transaction((sizesArr) => {
      for (const size of sizesArr) {
        insertSize.run(itemId, size.name, parseFloat(size.price));
      }
    });
    insertSizes(sizes);

    console.log(`[VENDOR] Menu item added: ${name} (ID: ${itemId})`);

    // Create notification for vendor
    createNotification(
      req.user.id,
      "Menu Item Added",
      `"${name}" has been added to your menu.`,
      "info",
    );

    res.status(201).json({
      success: true,
      message: "Menu item added successfully.",
      item_id: itemId,
    });
  } catch (err) {
    console.error("[VENDOR] Add menu item error:", err.message);
    res.status(500).json({ error: "Failed to add menu item." });
  }
});

// =============================================================
// 7. PUT /api/vendor/menu/:itemId — Update menu item
// =============================================================
router.put("/menu/:itemId", (req, res) => {
  console.log(`[VENDOR] PUT /menu/${req.params.itemId}`);
  try {
    const vendor = getVendor(req.user.id);
    if (!vendor) return res.status(404).json({ error: "Vendor not found." });

    const item = db
      .prepare("SELECT * FROM menu_items WHERE id = ? AND vendor_id = ?")
      .get(req.params.itemId, vendor.id);

    if (!item) {
      return res.status(404).json({ error: "Menu item not found." });
    }

    const {
      name,
      description,
      category_id,
      sizes,
      stock_count,
      preparation_time,
      image,
      is_available,
    } = req.body;

    // Update item
    db.prepare(
      `UPDATE menu_items SET
         name = COALESCE(?, name),
         description = COALESCE(?, description),
         category_id = COALESCE(?, category_id),
         image = COALESCE(?, image),
         stock_count = COALESCE(?, stock_count),
         preparation_time = COALESCE(?, preparation_time),
         is_available = COALESCE(?, is_available),
         updated_at = datetime('now')
       WHERE id = ? AND vendor_id = ?`,
    ).run(
      name ? sanitizeInput(name.trim()) : null,
      description !== undefined ? sanitizeInput(description.trim()) : null,
      category_id || null,
      image !== undefined ? image : null,
      stock_count !== undefined ? parseInt(stock_count) : null,
      preparation_time !== undefined ? parseInt(preparation_time) : null,
      is_available !== undefined ? (is_available ? 1 : 0) : null,
      req.params.itemId,
      vendor.id,
    );

    // Update sizes if provided
    if (sizes && Array.isArray(sizes) && sizes.length > 0) {
      // Remove existing sizes
      db.prepare("DELETE FROM item_sizes WHERE item_id = ?").run(
        req.params.itemId,
      );

      // Insert new sizes
      const insertSize = db.prepare(
        "INSERT INTO item_sizes (item_id, size_name, price, is_available) VALUES (?, ?, ?, 1)",
      );
      const insertSizes = db.transaction((sizesArr) => {
        for (const size of sizesArr) {
          if (
            ["Small", "Medium", "Large"].includes(size.name) &&
            validatePrice(String(size.price))
          ) {
            insertSize.run(
              req.params.itemId,
              size.name,
              parseFloat(size.price),
            );
          }
        }
      });
      insertSizes(sizes);
    }

    // Check low stock notification
    const updatedItem = db
      .prepare("SELECT * FROM menu_items WHERE id = ?")
      .get(req.params.itemId);
    if (updatedItem.stock_count <= 3 && updatedItem.stock_count > 0) {
      createNotification(
        req.user.id,
        "Low Stock Alert",
        `"${updatedItem.name}" has only ${updatedItem.stock_count} left in stock!`,
        "alert",
        updatedItem.id,
        "menu_item",
      );
    }

    console.log(`[VENDOR] Menu item updated: ${item.name} (ID: ${item.id})`);

    res.json({
      success: true,
      message: "Menu item updated successfully.",
    });
  } catch (err) {
    console.error("[VENDOR] Update menu item error:", err.message);
    res.status(500).json({ error: "Failed to update menu item." });
  }
});

// =============================================================
// 8. DELETE /api/vendor/menu/:itemId — Delete menu item (soft/hard)
// =============================================================
router.delete("/menu/:itemId", (req, res) => {
  console.log(`[VENDOR] DELETE /menu/${req.params.itemId}`);
  try {
    const vendor = getVendor(req.user.id);
    if (!vendor) return res.status(404).json({ error: "Vendor not found." });

    const item = db
      .prepare("SELECT * FROM menu_items WHERE id = ? AND vendor_id = ?")
      .get(req.params.itemId, vendor.id);

    if (!item) {
      return res.status(404).json({ error: "Menu item not found." });
    }

    // Check if item has any orders
    const orderCount = db
      .prepare("SELECT COUNT(*) as count FROM order_items WHERE item_id = ?")
      .get(item.id);

    if (orderCount.count === 0) {
      // Hard delete — no orders reference this item
      db.prepare("DELETE FROM item_sizes WHERE item_id = ?").run(item.id);
      db.prepare("DELETE FROM menu_items WHERE id = ?").run(item.id);
      console.log(`[VENDOR] Hard deleted item: ${item.name}`);
      res.json({
        success: true,
        message: `"${item.name}" permanently deleted.`,
        delete_type: "hard",
      });
    } else {
      // Soft delete — mark as unavailable and deleted
      db.prepare(
        "UPDATE menu_items SET is_deleted = 1, is_available = 0, updated_at = datetime('now') WHERE id = ?",
      ).run(item.id);
      console.log(
        `[VENDOR] Soft deleted item: ${item.name} (has ${orderCount.count} orders)`,
      );
      res.json({
        success: true,
        message: `"${item.name}" hidden from menu. Order history preserved.`,
        delete_type: "soft",
      });
    }
  } catch (err) {
    console.error("[VENDOR] Delete menu item error:", err.message);
    res.status(500).json({ error: "Failed to delete menu item." });
  }
});

// =============================================================
// 9. PUT /api/vendor/menu/:itemId/restore — Restore soft-deleted item
// =============================================================
router.put("/menu/:itemId/restore", (req, res) => {
  console.log(`[VENDOR] PUT /menu/${req.params.itemId}/restore`);
  try {
    const vendor = getVendor(req.user.id);
    if (!vendor) return res.status(404).json({ error: "Vendor not found." });

    const item = db
      .prepare(
        "SELECT * FROM menu_items WHERE id = ? AND vendor_id = ? AND is_deleted = 1",
      )
      .get(req.params.itemId, vendor.id);

    if (!item) {
      return res.status(404).json({ error: "Deleted item not found." });
    }

    db.prepare(
      "UPDATE menu_items SET is_deleted = 0, is_available = 1, updated_at = datetime('now') WHERE id = ?",
    ).run(item.id);

    console.log(`[VENDOR] Restored item: ${item.name}`);
    res.json({
      success: true,
      message: `"${item.name}" restored to menu.`,
    });
  } catch (err) {
    console.error("[VENDOR] Restore item error:", err.message);
    res.status(500).json({ error: "Failed to restore menu item." });
  }
});

// =============================================================
// 10. POST /api/vendor/menu/:itemId/image — Upload item image
// =============================================================
router.post("/menu/:itemId/image", (req, res) => {
  console.log(`[VENDOR] POST /menu/${req.params.itemId}/image`);

  const upload = req.app.locals.upload;
  upload.single("item_image")(req, res, (err) => {
    if (err) {
      console.error("[VENDOR] Image upload error:", err.message);
      return res.status(400).json({ error: err.message });
    }

    try {
      const vendor = getVendor(req.user.id);
      if (!vendor) return res.status(404).json({ error: "Vendor not found." });

      const item = db
        .prepare("SELECT * FROM menu_items WHERE id = ? AND vendor_id = ?")
        .get(req.params.itemId, vendor.id);

      if (!item) {
        return res.status(404).json({ error: "Menu item not found." });
      }

      if (!req.file) {
        return res.status(400).json({ error: "No image file provided." });
      }

      // Delete old image if exists
      if (item.image) {
        const oldPath = path.join(__dirname, "..", item.image);
        if (fs.existsSync(oldPath)) {
          fs.unlinkSync(oldPath);
          console.log(`[VENDOR] Deleted old image: ${item.image}`);
        }
      }

      const imagePath = `/uploads/items/${req.file.filename}`;
      db.prepare(
        "UPDATE menu_items SET image = ?, updated_at = datetime('now') WHERE id = ?",
      ).run(imagePath, item.id);

      console.log(`[VENDOR] Image uploaded for item: ${item.name}`);
      res.json({
        success: true,
        message: "Image uploaded successfully.",
        image: imagePath,
      });
    } catch (error) {
      console.error("[VENDOR] Image save error:", error.message);
      res.status(500).json({ error: "Failed to save image." });
    }
  });
});

// =============================================================
// 11. PUT /api/vendor/toggle-open — Toggle vendor open/closed
// =============================================================
router.put("/toggle-open", (req, res) => {
  console.log("[VENDOR] PUT /toggle-open");
  try {
    const vendor = getVendor(req.user.id);
    if (!vendor) return res.status(404).json({ error: "Vendor not found." });

    const newStatus = vendor.is_open ? 0 : 1;
    db.prepare(
      "UPDATE vendors SET is_open = ?, updated_at = datetime('now') WHERE id = ?",
    ).run(newStatus, vendor.id);

    const statusText = newStatus ? "open" : "closed";
    console.log(`[VENDOR] ${vendor.business_name} is now ${statusText}`);

    res.json({
      success: true,
      is_open: newStatus,
      message: `Store is now ${statusText}.`,
    });
  } catch (err) {
    console.error("[VENDOR] Toggle open error:", err.message);
    res.status(500).json({ error: "Failed to toggle store status." });
  }
});

// =============================================================
// 12. GET /api/vendor/analytics — Revenue & order analytics
// =============================================================
router.get("/analytics", (req, res) => {
  console.log("[VENDOR] GET /analytics");
  try {
    const vendor = getVendor(req.user.id);
    if (!vendor) return res.status(404).json({ error: "Vendor not found." });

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

    // Overview stats
    const overview = db
      .prepare(
        `SELECT
           COUNT(*) as total_orders,
           COALESCE(SUM(total_amount), 0) as total_revenue,
           COALESCE(AVG(total_amount), 0) as avg_order_value,
           COUNT(CASE WHEN status = 'completed' THEN 1 END) as completed_orders,
           COUNT(CASE WHEN status = 'cancelled' THEN 1 END) as cancelled_orders
         FROM orders
         WHERE vendor_id = ? AND created_at >= ? AND status != 'cancelled'`,
      )
      .get(vendor.id, startISO);

    // Revenue by category
    const revenueByCategory = db
      .prepare(
        `SELECT c.name as category, COALESCE(SUM(oi.unit_price * oi.quantity), 0) as revenue, COUNT(oi.id) as item_count
         FROM order_items oi
         JOIN orders o ON oi.order_id = o.id
         JOIN menu_items mi ON oi.item_id = mi.id
         JOIN categories c ON mi.category_id = c.id
         WHERE o.vendor_id = ? AND o.created_at >= ? AND o.status = 'completed'
         GROUP BY c.id
         ORDER BY revenue DESC`,
      )
      .all(vendor.id, startISO);

    // Daily revenue for chart (last 7 days or period)
    const dailyRevenue = db
      .prepare(
        `SELECT DATE(created_at) as date,
                COUNT(*) as orders,
                COALESCE(SUM(total_amount), 0) as revenue
         FROM orders
         WHERE vendor_id = ? AND created_at >= ? AND status = 'completed'
         GROUP BY DATE(created_at)
         ORDER BY date ASC`,
      )
      .all(vendor.id, startISO);

    // Top selling items
    const topItems = db
      .prepare(
        `SELECT oi.item_name, SUM(oi.quantity) as total_sold,
                SUM(oi.unit_price * oi.quantity) as total_revenue
         FROM order_items oi
         JOIN orders o ON oi.order_id = o.id
         WHERE o.vendor_id = ? AND o.created_at >= ? AND o.status = 'completed'
         GROUP BY oi.item_name
         ORDER BY total_sold DESC
         LIMIT 10`,
      )
      .all(vendor.id, startISO);

    // Orders by hour (peak hours)
    const ordersByHour = db
      .prepare(
        `SELECT CAST(strftime('%H', created_at) AS INTEGER) as hour,
                COUNT(*) as orders
         FROM orders
         WHERE vendor_id = ? AND created_at >= ? AND status != 'cancelled'
         GROUP BY hour
         ORDER BY hour`,
      )
      .all(vendor.id, startISO);

    // Average rating
    const avgRating = db
      .prepare(
        `SELECT COALESCE(AVG(rating), 0) as avg, COUNT(*) as count
         FROM reviews WHERE vendor_id = ?`,
      )
      .get(vendor.id);

    console.log(`[VENDOR] Analytics loaded for period: ${period}`);

    res.json({
      period,
      overview,
      revenueByCategory,
      dailyRevenue,
      topItems,
      ordersByHour,
      rating: avgRating,
    });
  } catch (err) {
    console.error("[VENDOR] Analytics error:", err.message);
    res.status(500).json({ error: "Failed to load analytics." });
  }
});

// =============================================================
// 13. GET /api/vendor/reviews — Get vendor reviews
// =============================================================
router.get("/reviews", (req, res) => {
  console.log("[VENDOR] GET /reviews");
  try {
    const vendor = getVendor(req.user.id);
    if (!vendor) return res.status(404).json({ error: "Vendor not found." });

    const reviews = db
      .prepare(
        `SELECT r.*, u.first_name, u.last_name, u.profile_image,
                o.order_code
         FROM reviews r
         JOIN users u ON r.student_id = u.id
         JOIN orders o ON r.order_id = o.id
         WHERE r.vendor_id = ?
         ORDER BY r.created_at DESC
         LIMIT 50`,
      )
      .all(vendor.id);

    // Rating distribution
    const distribution = db
      .prepare(
        `SELECT rating, COUNT(*) as count
         FROM reviews WHERE vendor_id = ?
         GROUP BY rating ORDER BY rating DESC`,
      )
      .all(vendor.id);

    res.json({ reviews, distribution });
  } catch (err) {
    console.error("[VENDOR] Reviews error:", err.message);
    res.status(500).json({ error: "Failed to load reviews." });
  }
});

// =============================================================
// 14. GET /api/vendor/inventory — Get inventory status
// =============================================================
router.get("/inventory", (req, res) => {
  console.log("[VENDOR] GET /inventory");
  try {
    const vendor = getVendor(req.user.id);
    if (!vendor) return res.status(404).json({ error: "Vendor not found." });

    const items = db
      .prepare(
        `SELECT mi.id, mi.name, mi.stock_count, mi.is_available, mi.image,
                c.name as category_name
         FROM menu_items mi
         JOIN categories c ON mi.category_id = c.id
         WHERE mi.vendor_id = ? AND mi.is_deleted = 0
         ORDER BY mi.stock_count ASC`,
      )
      .all(vendor.id);

    const lowStock = items.filter(
      (i) => i.stock_count <= 3 && i.stock_count > 0,
    );
    const outOfStock = items.filter((i) => i.stock_count === 0);

    console.log(
      `[VENDOR] Inventory: ${items.length} items, ${lowStock.length} low, ${outOfStock.length} out`,
    );

    res.json({ items, lowStock, outOfStock });
  } catch (err) {
    console.error("[VENDOR] Inventory error:", err.message);
    res.status(500).json({ error: "Failed to load inventory." });
  }
});

// =============================================================
// 15. PUT /api/vendor/inventory/:itemId — Update stock count
// =============================================================
router.put("/inventory/:itemId", (req, res) => {
  console.log(`[VENDOR] PUT /inventory/${req.params.itemId}`);
  try {
    const vendor = getVendor(req.user.id);
    if (!vendor) return res.status(404).json({ error: "Vendor not found." });

    const { stock_count } = req.body;

    if (!validatePositiveInteger(String(stock_count))) {
      return res
        .status(400)
        .json({ error: "Stock count must be a positive number." });
    }

    const item = db
      .prepare("SELECT * FROM menu_items WHERE id = ? AND vendor_id = ?")
      .get(req.params.itemId, vendor.id);

    if (!item) {
      return res.status(404).json({ error: "Menu item not found." });
    }

    const newCount = parseInt(stock_count);
    const isAvailable = newCount > 0 ? 1 : 0;

    db.prepare(
      "UPDATE menu_items SET stock_count = ?, is_available = ?, updated_at = datetime('now') WHERE id = ?",
    ).run(newCount, isAvailable, item.id);

    if (newCount <= 3 && newCount > 0) {
      createNotification(
        req.user.id,
        "Low Stock Warning ⚠️",
        `"${item.name}" has only ${newCount} left in stock.`,
        "alert",
        item.id,
        "menu_item",
      );
    }

    if (newCount === 0) {
      createNotification(
        req.user.id,
        "Item Sold Out",
        `"${item.name}" is now sold out and hidden from the menu.`,
        "alert",
        item.id,
        "menu_item",
      );
    }

    console.log(`[VENDOR] Stock updated: ${item.name} → ${newCount}`);
    res.json({
      success: true,
      message: `Stock updated to ${newCount}.`,
      is_available: isAvailable,
    });
  } catch (err) {
    console.error("[VENDOR] Stock update error:", err.message);
    res.status(500).json({ error: "Failed to update stock." });
  }
});

// =============================================================
// 16. PUT /api/vendor/settings/profile — Update vendor profile
// =============================================================
router.put("/settings/profile", (req, res) => {
  console.log("[VENDOR] PUT /settings/profile");
  try {
    const vendor = getVendor(req.user.id);
    if (!vendor) return res.status(404).json({ error: "Vendor not found." });

    const { business_name, contact_number, location, description } = req.body;

    if (business_name && !validateBusinessName(business_name)) {
      return res.status(400).json({ error: "Invalid business name." });
    }
    if (contact_number && !validatePhone(contact_number)) {
      return res.status(400).json({ error: "Invalid contact number." });
    }

    db.prepare(
      `UPDATE vendors SET
         business_name = COALESCE(?, business_name),
         contact_number = COALESCE(?, contact_number),
         location = COALESCE(?, location),
         description = COALESCE(?, description),
         updated_at = datetime('now')
       WHERE id = ?`,
    ).run(
      business_name ? sanitizeInput(business_name.trim()) : null,
      contact_number ? contact_number.trim() : null,
      location ? sanitizeInput(location.trim()) : null,
      description !== undefined ? sanitizeInput(description.trim()) : null,
      vendor.id,
    );

    // Also update user's first_name to business_name for display
    if (business_name) {
      db.prepare(
        "UPDATE users SET first_name = ?, updated_at = datetime('now') WHERE id = ?",
      ).run(sanitizeInput(business_name.trim()), req.user.id);
    }

    console.log(`[VENDOR] Profile updated: ${vendor.business_name}`);
    res.json({ success: true, message: "Profile updated successfully." });
  } catch (err) {
    console.error("[VENDOR] Profile update error:", err.message);
    res.status(500).json({ error: "Failed to update profile." });
  }
});

// =============================================================
// 17. PUT /api/vendor/settings/password — Change password
// =============================================================
router.put("/settings/password", (req, res) => {
  console.log("[VENDOR] PUT /settings/password");
  try {
    const { current_password, new_password } = req.body;

    if (!current_password || !new_password) {
      return res
        .status(400)
        .json({ error: "Both current and new password are required." });
    }

    // Get current password hash
    const user = db
      .prepare("SELECT password_hash FROM users WHERE id = ?")
      .get(req.user.id);

    // Verify current password
    const isValid = bcrypt.compareSync(current_password, user.password_hash);
    if (!isValid) {
      return res.status(400).json({ error: "Current password is incorrect." });
    }

    // Validate new password strength
    const passwordCheck = validatePassword(new_password);
    if (!passwordCheck.valid) {
      return res.status(400).json({
        error: "New password does not meet requirements.",
        checks: passwordCheck.checks,
      });
    }

    // Hash and save new password
    const newHash = bcrypt.hashSync(
      new_password,
      parseInt(process.env.BCRYPT_ROUNDS) || 12,
    );

    db.prepare(
      "UPDATE users SET password_hash = ?, updated_at = datetime('now') WHERE id = ?",
    ).run(newHash, req.user.id);

    createAuditLog(
      req.user.id,
      "Password changed",
      "user",
      req.user.id,
      null,
      null,
      req.ip,
    );

    console.log(`[VENDOR] Password changed for user: ${req.user.email}`);
    res.json({ success: true, message: "Password changed successfully." });
  } catch (err) {
    console.error("[VENDOR] Password change error:", err.message);
    res.status(500).json({ error: "Failed to change password." });
  }
});

// =============================================================
// 18. POST /api/vendor/settings/logo — Upload vendor logo
// =============================================================
router.post("/settings/logo", (req, res) => {
  console.log("[VENDOR] POST /settings/logo");

  const upload = req.app.locals.upload;
  upload.single("logo")(req, res, (err) => {
    if (err) {
      console.error("[VENDOR] Logo upload error:", err.message);
      return res.status(400).json({ error: err.message });
    }

    try {
      const vendor = getVendor(req.user.id);
      if (!vendor) return res.status(404).json({ error: "Vendor not found." });

      if (!req.file) {
        return res.status(400).json({ error: "No image file provided." });
      }

      // Delete old logo
      if (vendor.logo) {
        const oldPath = path.join(__dirname, "..", vendor.logo);
        if (fs.existsSync(oldPath)) {
          fs.unlinkSync(oldPath);
          console.log(`[VENDOR] Deleted old logo: ${vendor.logo}`);
        }
      }

      const logoPath = `/uploads/profiles/${req.file.filename}`;
      db.prepare(
        "UPDATE vendors SET logo = ?, updated_at = datetime('now') WHERE id = ?",
      ).run(logoPath, vendor.id);

      // Also update user profile image
      db.prepare(
        "UPDATE users SET profile_image = ?, updated_at = datetime('now') WHERE id = ?",
      ).run(logoPath, req.user.id);

      console.log(`[VENDOR] Logo uploaded: ${logoPath}`);
      res.json({
        success: true,
        message: "Logo updated successfully.",
        logo: logoPath,
      });
    } catch (error) {
      console.error("[VENDOR] Logo save error:", error.message);
      res.status(500).json({ error: "Failed to save logo." });
    }
  });
});

// =============================================================
// 19. DELETE /api/vendor/settings/logo — Remove vendor logo
// =============================================================
router.delete("/settings/logo", (req, res) => {
  console.log("[VENDOR] DELETE /settings/logo");
  try {
    const vendor = getVendor(req.user.id);
    if (!vendor) return res.status(404).json({ error: "Vendor not found." });

    if (vendor.logo) {
      const oldPath = path.join(__dirname, "..", vendor.logo);
      if (fs.existsSync(oldPath)) {
        fs.unlinkSync(oldPath);
      }
    }

    db.prepare(
      "UPDATE vendors SET logo = NULL, updated_at = datetime('now') WHERE id = ?",
    ).run(vendor.id);
    db.prepare(
      "UPDATE users SET profile_image = NULL, updated_at = datetime('now') WHERE id = ?",
    ).run(req.user.id);

    console.log(`[VENDOR] Logo removed for: ${vendor.business_name}`);
    res.json({ success: true, message: "Logo removed." });
  } catch (err) {
    console.error("[VENDOR] Logo remove error:", err.message);
    res.status(500).json({ error: "Failed to remove logo." });
  }
});

// =============================================================
// 20. DELETE /api/vendor/settings/account — Delete vendor account
// =============================================================
router.delete("/settings/account", (req, res) => {
  console.log("[VENDOR] DELETE /settings/account");
  try {
    const { password } = req.body;

    if (!password) {
      return res
        .status(400)
        .json({ error: "Password is required to delete account." });
    }

    const user = db
      .prepare("SELECT password_hash FROM users WHERE id = ?")
      .get(req.user.id);

    const isValid = bcrypt.compareSync(password, user.password_hash);
    if (!isValid) {
      return res.status(400).json({ error: "Incorrect password." });
    }

    // Check for active orders
    const vendor = getVendor(req.user.id);
    const activeOrders = db
      .prepare(
        "SELECT COUNT(*) as count FROM orders WHERE vendor_id = ? AND status IN ('pending', 'preparing', 'ready')",
      )
      .get(vendor.id);

    if (activeOrders.count > 0) {
      return res.status(400).json({
        error: `Cannot delete account with ${activeOrders.count} active order(s). Complete or cancel them first.`,
      });
    }

    createAuditLog(
      req.user.id,
      "Account deleted (vendor)",
      "user",
      req.user.id,
      null,
      null,
      req.ip,
    );

    // Deactivate account (soft delete for data preservation)
    db.prepare(
      "UPDATE users SET is_active = 0, updated_at = datetime('now') WHERE id = ?",
    ).run(req.user.id);
    db.prepare(
      "UPDATE vendors SET is_open = 0, updated_at = datetime('now') WHERE id = ?",
    ).run(vendor.id);

    // Destroy session
    req.session.destroy(() => {});

    console.log(`[VENDOR] Account deactivated: ${req.user.email}`);
    res.json({ success: true, message: "Account deleted successfully." });
  } catch (err) {
    console.error("[VENDOR] Account delete error:", err.message);
    res.status(500).json({ error: "Failed to delete account." });
  }
});

// =============================================================
// 21. PUT /api/vendor/operating-hours — Update vendor hours
// =============================================================
router.put("/operating-hours", (req, res) => {
  console.log("[VENDOR] PUT /operating-hours");
  try {
    const vendor = getVendor(req.user.id);
    if (!vendor) return res.status(404).json({ error: "Vendor not found." });

    const { start, end } = req.body;

    if (!start || !end) {
      return res
        .status(400)
        .json({ error: "Start and end times are required." });
    }

    db.prepare(
      `UPDATE vendors SET
         operating_hours_start = ?,
         operating_hours_end = ?,
         updated_at = datetime('now')
       WHERE id = ?`,
    ).run(start, end, vendor.id);

    console.log(`[VENDOR] Hours updated: ${start} - ${end}`);
    res.json({ success: true, message: "Operating hours updated." });
  } catch (err) {
    console.error("[VENDOR] Hours update error:", err.message);
    res.status(500).json({ error: "Failed to update operating hours." });
  }
});

// =============================================================
// 22. GET /api/vendor/dashboard-stats — Quick widget stats
// =============================================================
router.get("/dashboard-stats", (req, res) => {
  console.log("[VENDOR] GET /dashboard-stats");
  try {
    const vendor = getVendor(req.user.id);
    if (!vendor) return res.status(404).json({ error: "Vendor not found." });

    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);
    const todayISO = todayStart.toISOString();

    // Today stats
    const today = db
      .prepare(
        `SELECT COUNT(*) as orders, COALESCE(SUM(total_amount), 0) as revenue
         FROM orders WHERE vendor_id = ? AND created_at >= ? AND status != 'cancelled'`,
      )
      .get(vendor.id, todayISO);

    // New (pending) orders
    const newOrders = db
      .prepare(
        "SELECT COUNT(*) as count FROM orders WHERE vendor_id = ? AND status = 'pending'",
      )
      .get(vendor.id);

    // This week
    const weekStart = new Date();
    weekStart.setDate(weekStart.getDate() - weekStart.getDay());
    weekStart.setHours(0, 0, 0, 0);

    const thisWeek = db
      .prepare(
        `SELECT COUNT(*) as orders, COALESCE(SUM(total_amount), 0) as revenue
         FROM orders WHERE vendor_id = ? AND created_at >= ? AND status = 'completed'`,
      )
      .get(vendor.id, weekStart.toISOString());

    // This month
    const monthStart = new Date();
    monthStart.setDate(1);
    monthStart.setHours(0, 0, 0, 0);

    const thisMonth = db
      .prepare(
        `SELECT COUNT(*) as orders, COALESCE(SUM(total_amount), 0) as revenue
         FROM orders WHERE vendor_id = ? AND created_at >= ? AND status = 'completed'`,
      )
      .get(vendor.id, monthStart.toISOString());

    res.json({
      today,
      newOrders: newOrders.count,
      thisWeek,
      thisMonth,
      allTime: {
        orders: vendor.total_orders,
        revenue: vendor.total_sales,
      },
      rating: vendor.rating_avg,
      totalRatings: vendor.total_ratings,
      is_open: vendor.is_open,
    });
  } catch (err) {
    console.error("[VENDOR] Dashboard stats error:", err.message);
    res.status(500).json({ error: "Failed to load dashboard stats." });
  }
});
// =============================================================
// 23. POST /api/vendor/reports — Report a student or issue
// =============================================================
router.post("/reports", (req, res) => {
  console.log("[VENDOR] POST /reports");
  try {
    const vendor = getVendor(req.user.id);
    if (!vendor) return res.status(404).json({ error: "Vendor not found." });

    const { order_id, type, description } = req.body;

    if (!type || !description) {
      return res
        .status(400)
        .json({ error: "Report type and description are required." });
    }

    const validTypes = [
      "no_show",
      "inappropriate",
      "wrong_order",
      "hygiene",
      "other",
    ];
    if (!validTypes.includes(type)) {
      return res.status(400).json({ error: "Invalid report type." });
    }

    // If order_id provided, verify it belongs to this vendor
    if (order_id) {
      const order = db
        .prepare("SELECT id FROM orders WHERE id = ? AND vendor_id = ?")
        .get(order_id, vendor.id);
      if (!order) {
        return res.status(404).json({ error: "Order not found." });
      }
    }

    const result = db
      .prepare(
        `INSERT INTO reports (reporter_id, reported_vendor_id, reported_order_id, type, description, status)
         VALUES (?, NULL, ?, ?, ?, 'pending')`,
      )
      .run(req.user.id, order_id || null, type, sanitizeInput(description));

    // Notify admins
    const admins = db
      .prepare("SELECT id FROM users WHERE role = 'admin' AND is_active = 1")
      .all();
    admins.forEach((admin) => {
      createNotification(
        admin.id,
        "New Vendor Report 📋",
        `Vendor "${vendor.business_name}" filed a ${type} report: "${description.slice(0, 80)}..."`,
        "alert",
        result.lastInsertRowid,
        "report",
      );
    });

    createNotification(
      req.user.id,
      "Report Submitted",
      "Your report has been received. Our team will investigate.",
      "info",
    );

    createAuditLog(
      req.user.id,
      "Vendor filed report",
      "report",
      result.lastInsertRowid,
      null,
      JSON.stringify({ type, order_id }),
      req.ip,
    );

    console.log(`[VENDOR] ✓ Report filed: type=${type}`);
    res.status(201).json({
      success: true,
      message: "Report submitted. Our team will investigate.",
    });
  } catch (err) {
    console.error("[VENDOR] Report error:", err.message);
    res.status(500).json({ error: "Could not submit report." });
  }
});

// =============================================================
// 24. POST /api/vendor/support — Create support ticket
// =============================================================
router.post("/support", (req, res) => {
  console.log("[VENDOR] POST /support");
  try {
    const vendor = getVendor(req.user.id);
    if (!vendor) return res.status(404).json({ error: "Vendor not found." });

    const { subject, description, priority } = req.body;

    if (!subject || !description) {
      return res
        .status(400)
        .json({ error: "Subject and description are required." });
    }

    const validPriority = ["low", "normal", "high", "urgent"].includes(priority)
      ? priority
      : "normal";

    const result = db
      .prepare(
        `INSERT INTO support_tickets (user_id, subject, description, priority, status)
         VALUES (?, ?, ?, ?, 'open')`,
      )
      .run(
        req.user.id,
        sanitizeInput(subject),
        sanitizeInput(description),
        validPriority,
      );

    // Notify admins
    const admins = db
      .prepare("SELECT id FROM users WHERE role = 'admin' AND is_active = 1")
      .all();
    admins.forEach((admin) => {
      createNotification(
        admin.id,
        "New Vendor Support Ticket 🎫",
        `${vendor.business_name}: "${subject}" (${validPriority})`,
        "system",
        result.lastInsertRowid,
        "support_ticket",
      );
    });

    createNotification(
      req.user.id,
      "Ticket Created 🎫",
      `Your support ticket "${subject}" has been submitted. We'll respond within 2 business days.`,
      "info",
      result.lastInsertRowid,
      "support_ticket",
    );

    createAuditLog(
      req.user.id,
      "Vendor support ticket created",
      "support_ticket",
      result.lastInsertRowid,
      null,
      JSON.stringify({ subject, priority: validPriority }),
      req.ip,
    );

    console.log(`[VENDOR] ✓ Support ticket created: ${subject}`);
    res.status(201).json({
      success: true,
      message: "Support ticket submitted.",
    });
  } catch (err) {
    console.error("[VENDOR] Support ticket error:", err.message);
    res.status(500).json({ error: "Could not create support ticket." });
  }
});

console.log("[VENDOR] ✓ Vendor routes loaded");

module.exports = router;
