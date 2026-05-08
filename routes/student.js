// routes/student.js
// ============================================================
// STUDENT API ROUTES
// Part 1: Vendors, Menu, Orders
// ============================================================

const express = require("express");
const router = express.Router();
const path = require("path");
const fs = require("fs");
const {
  db,
  createNotification,
  createAuditLog,
  generateOrderCode,
} = require("../database/init");
const { requireAuth, requireRole } = require("../middleware/auth");
const {
  sanitizeInput,
  validateName,
  validatePhone,
} = require("../middleware/validation");

// All student routes require authentication + student role
router.use(requireAuth);
router.use(requireRole("student"));

console.log("[STUDENT-ROUTES] Loading student routes...");

// ============================================================
// GET /api/student/vendors — List all approved, active vendors
// ============================================================
router.get("/vendors", (req, res) => {
  console.log("[STUDENT] ── Get Vendors ──");
  try {
    const vendors = db
      .prepare(
        `
            SELECT 
                v.id,
                v.business_name,
                v.contact_number,
                v.location,
                v.logo,
                v.description,
                v.is_verified,
                v.rating_avg,
                v.total_ratings,
                v.total_orders,
                v.is_open,
                v.operating_hours_start,
                v.operating_hours_end,
                u.email
            FROM vendors v
            JOIN users u ON v.user_id = u.id
            WHERE v.approval_status = 'approved'
              AND u.is_active = 1
            ORDER BY v.is_open DESC, v.rating_avg DESC, v.total_orders DESC
        `,
      )
      .all();

    console.log(`[STUDENT] Found ${vendors.length} approved vendors`);
    res.json({ vendors });
  } catch (err) {
    console.error("[STUDENT] Vendors error:", err.message);
    res.status(500).json({ error: "Could not load vendors." });
  }
});

// ============================================================
// GET /api/student/vendors/:id/menu — Get vendor menu items
// ============================================================
router.get("/vendors/:id/menu", (req, res) => {
  const vendorId = parseInt(req.params.id);
  console.log(`[STUDENT] ── Get Menu for Vendor ${vendorId} ──`);

  try {
    // Verify vendor exists and is approved
    const vendor = db
      .prepare(
        `
            SELECT v.id, v.business_name FROM vendors v
            JOIN users u ON v.user_id = u.id
            WHERE v.id = ? AND v.approval_status = 'approved' AND u.is_active = 1
        `,
      )
      .get(vendorId);

    if (!vendor) {
      console.log(`[STUDENT] Vendor ${vendorId} not found or not approved`);
      return res.status(404).json({ error: "Vendor not found." });
    }

    // Get menu items (exclude soft-deleted)
    const items = db
      .prepare(
        `
            SELECT 
                mi.id,
                mi.vendor_id,
                mi.category_id,
                mi.name,
                mi.description,
                mi.image,
                mi.is_available,
                mi.stock_count,
                mi.preparation_time,
                mi.total_orders,
                c.name as category_name,
                c.icon as category_icon
            FROM menu_items mi
            JOIN categories c ON mi.category_id = c.id
            WHERE mi.vendor_id = ?
              AND mi.is_deleted = 0
            ORDER BY c.display_order ASC, mi.total_orders DESC
        `,
      )
      .all(vendorId);

    // Get sizes for each item
    const sizeStmt = db.prepare(`
            SELECT id, size_name, price, is_available
            FROM item_sizes
            WHERE item_id = ?
            ORDER BY 
                CASE size_name 
                    WHEN 'Small' THEN 1 
                    WHEN 'Medium' THEN 2 
                    WHEN 'Large' THEN 3 
                END
        `);

    // Get average rating per item
    const ratingStmt = db.prepare(`
            SELECT AVG(rating) as avg_rating, COUNT(*) as count
            FROM reviews
            WHERE item_id = ?
        `);

    items.forEach((item) => {
      item.sizes = sizeStmt.all(item.id);
      const ratingData = ratingStmt.get(item.id);
      item.rating_avg =
        ratingData && ratingData.avg_rating
          ? parseFloat(ratingData.avg_rating.toFixed(1))
          : 0;
      item.rating_count = ratingData ? ratingData.count : 0;
    });

    // Get categories used by this vendor
    const categories = db
      .prepare(
        `
            SELECT DISTINCT c.id, c.name, c.icon, c.display_order
            FROM categories c
            JOIN menu_items mi ON mi.category_id = c.id
            WHERE mi.vendor_id = ? AND mi.is_deleted = 0
            ORDER BY c.display_order ASC
        `,
      )
      .all(vendorId);

    console.log(
      `[STUDENT] Menu loaded: ${items.length} items, ${categories.length} categories`,
    );
    res.json({ items, categories, vendor: vendor.business_name });
  } catch (err) {
    console.error("[STUDENT] Menu error:", err.message);
    res.status(500).json({ error: "Could not load menu." });
  }
});

// ============================================================
// GET /api/student/orders — Get student's orders
// ============================================================
router.get("/orders", (req, res) => {
  console.log("[STUDENT] ── Get Orders ──");
  try {
    const orders = db
      .prepare(
        `
            SELECT 
                o.id,
                o.order_code,
                o.vendor_id,
                o.status,
                o.order_type,
                o.pickup_time,
                o.special_instructions,
                o.total_amount,
                o.payment_status,
                o.rated,
                o.created_at,
                o.updated_at,
                v.business_name as vendor_name,
                v.logo as vendor_logo,
                v.location as vendor_location
            FROM orders o
            JOIN vendors v ON o.vendor_id = v.id
            WHERE o.student_id = ?
            ORDER BY o.created_at DESC
        `,
      )
      .all(req.user.id);

    // Get items for each order
    const itemStmt = db.prepare(`
            SELECT 
                oi.id,
                oi.item_id,
                oi.item_name,
                oi.size_name,
                oi.quantity,
                oi.unit_price,
                oi.special_instructions
            FROM order_items oi
            WHERE oi.order_id = ?
        `);

    orders.forEach((order) => {
      order.items = itemStmt.all(order.id);
    });

    console.log(`[STUDENT] Found ${orders.length} orders`);
    res.json({ orders });
  } catch (err) {
    console.error("[STUDENT] Orders error:", err.message);
    res.status(500).json({ error: "Could not load orders." });
  }
});

// ============================================================
// POST /api/student/orders — Place a new order
// ============================================================
router.post("/orders", (req, res) => {
  console.log("[STUDENT] ── Place Order ──");

  try {
    const { vendor_id, items, order_type, pickup_time, special_instructions } =
      req.body;

    // Validate
    if (!vendor_id)
      return res.status(400).json({ error: "Vendor is required." });
    if (!items || !Array.isArray(items) || items.length === 0) {
      return res
        .status(400)
        .json({ error: "Order must contain at least one item." });
    }

    // Verify vendor
    const vendor = db
      .prepare(
        `
            SELECT v.id, v.business_name, v.is_open, v.user_id
            FROM vendors v
            JOIN users u ON v.user_id = u.id
            WHERE v.id = ? AND v.approval_status = 'approved' AND u.is_active = 1
        `,
      )
      .get(vendor_id);

    if (!vendor)
      return res
        .status(404)
        .json({ error: "Vendor not found or not available." });
    if (!vendor.is_open)
      return res
        .status(400)
        .json({ error: `${vendor.business_name} is currently closed.` });

    // Validate order type
    const validOrderType = ["immediate", "preorder"].includes(order_type)
      ? order_type
      : "immediate";

    if (validOrderType === "preorder" && !pickup_time) {
      return res
        .status(400)
        .json({ error: "Pre-orders require a pickup time." });
    }

    // Validate and calculate items
    let totalAmount = 0;
    const validatedItems = [];

    for (const item of items) {
      if (
        !item.item_id ||
        !item.size_id ||
        !item.quantity ||
        item.quantity < 1
      ) {
        return res.status(400).json({
          error: "Each item must have item_id, size_id, and quantity.",
        });
      }

      // Get item details
      const menuItem = db
        .prepare(
          `
                SELECT mi.id, mi.name, mi.vendor_id, mi.is_available, mi.stock_count, mi.is_deleted
                FROM menu_items mi
                WHERE mi.id = ? AND mi.vendor_id = ?
            `,
        )
        .get(item.item_id, vendor_id);

      if (!menuItem) {
        return res
          .status(400)
          .json({ error: `Item not found: ${item.item_id}` });
      }

      if (menuItem.is_deleted || !menuItem.is_available) {
        return res
          .status(400)
          .json({ error: `"${menuItem.name}" is no longer available.` });
      }

      if (
        menuItem.stock_count !== null &&
        menuItem.stock_count < item.quantity
      ) {
        return res.status(400).json({
          error: `Not enough stock for "${menuItem.name}". Only ${menuItem.stock_count} left.`,
        });
      }

      // Get size details
      const sizeInfo = db
        .prepare(
          `
                SELECT id, size_name, price, is_available
                FROM item_sizes
                WHERE id = ? AND item_id = ?
            `,
        )
        .get(item.size_id, item.item_id);

      if (!sizeInfo) {
        return res
          .status(400)
          .json({ error: `Size not found for "${menuItem.name}".` });
      }

      if (!sizeInfo.is_available) {
        return res.status(400).json({
          error: `"${sizeInfo.size_name}" size is unavailable for "${menuItem.name}".`,
        });
      }

      const lineTotal = sizeInfo.price * item.quantity;
      totalAmount += lineTotal;

      validatedItems.push({
        item_id: menuItem.id,
        item_name: menuItem.name,
        size_name: sizeInfo.size_name,
        quantity: item.quantity,
        unit_price: sizeInfo.price,
        special_instructions: item.special_instructions
          ? sanitizeInput(item.special_instructions)
          : null,
        stock_count: menuItem.stock_count,
      });
    }

    // Generate order code
    const orderCode = generateOrderCode();
    console.log(`[STUDENT] Generated order code: ${orderCode}`);

    // Create order in transaction
    const placeOrder = db.transaction(() => {
      // Insert order
      const orderResult = db
        .prepare(
          `
                INSERT INTO orders (order_code, student_id, vendor_id, status, order_type, pickup_time, special_instructions, total_amount, payment_status)
                VALUES (?, ?, ?, 'pending', ?, ?, ?, ?, 'pending')
            `,
        )
        .run(
          orderCode,
          req.user.id,
          vendor_id,
          validOrderType,
          pickup_time || null,
          special_instructions ? sanitizeInput(special_instructions) : null,
          totalAmount,
        );

      const orderId = orderResult.lastInsertRowid;

      // Insert order items
      const insertItem = db.prepare(`
                INSERT INTO order_items (order_id, item_id, item_name, size_name, quantity, unit_price, special_instructions)
                VALUES (?, ?, ?, ?, ?, ?, ?)
            `);

      for (const item of validatedItems) {
        insertItem.run(
          orderId,
          item.item_id,
          item.item_name,
          item.size_name,
          item.quantity,
          item.unit_price,
          item.special_instructions,
        );

        // Decrement stock
        if (item.stock_count !== null) {
          db.prepare(
            `
                        UPDATE menu_items SET stock_count = stock_count - ? WHERE id = ? AND stock_count >= ?
                    `,
          ).run(item.quantity, item.item_id, item.quantity);

          // Check low stock
          const updatedItem = db
            .prepare("SELECT stock_count, name FROM menu_items WHERE id = ?")
            .get(item.item_id);
          if (
            updatedItem &&
            updatedItem.stock_count <= 3 &&
            updatedItem.stock_count > 0
          ) {
            createNotification(
              vendor.user_id,
              "Low Stock Alert ⚠️",
              `"${updatedItem.name}" has only ${updatedItem.stock_count} left in stock.`,
              "alert",
              item.item_id,
              "menu_item",
            );
          }
          if (updatedItem && updatedItem.stock_count === 0) {
            db.prepare(
              "UPDATE menu_items SET is_available = 0 WHERE id = ?",
            ).run(item.item_id);
            createNotification(
              vendor.user_id,
              "Item Sold Out! 🚫",
              `"${updatedItem.name}" is now sold out and has been marked unavailable.`,
              "alert",
              item.item_id,
              "menu_item",
            );
          }
        }

        // Increment item order count
        db.prepare(
          "UPDATE menu_items SET total_orders = total_orders + ? WHERE id = ?",
        ).run(item.quantity, item.item_id);
      }

      return orderId;
    });

    const orderId = placeOrder();

    // Notify vendor
    createNotification(
      vendor.user_id,
      "New Order! 🔔",
      `New order ${orderCode} from ${req.user.first_name || "Student"} — ${formatCurrency(totalAmount)}.`,
      "order",
      orderId,
      "order",
    );

    // Notify student
    createNotification(
      req.user.id,
      "Order Placed! ✅",
      `Your order ${orderCode} has been sent to ${vendor.business_name}. Total: ${formatCurrency(totalAmount)}.`,
      "order",
      orderId,
      "order",
    );

    // Audit
    createAuditLog(
      req.user.id,
      "Order placed",
      "order",
      orderId,
      null,
      JSON.stringify({ orderCode, totalAmount, items: validatedItems.length }),
      req.ip,
    );

    console.log(
      `[STUDENT] ✓ Order placed: ${orderCode}, Total: ${totalAmount}`,
    );
    res.status(201).json({
      success: true,
      message: "Order placed successfully!",
      order: {
        id: orderId,
        order_code: orderCode,
        total_amount: totalAmount,
        status: "pending",
      },
    });
  } catch (err) {
    console.error("[STUDENT] Place order error:", err.message);
    console.error("[STUDENT] Stack:", err.stack);
    res.status(500).json({ error: "Could not place order. Please try again." });
  }
});

function formatCurrency(amount) {
  return `GH₵${parseFloat(amount || 0).toFixed(2)}`;
}

// ============================================================
// POST /api/student/orders/:id/cancel — Cancel pending order
// ============================================================
router.post("/orders/:id/cancel", (req, res) => {
  const orderId = parseInt(req.params.id);
  console.log(`[STUDENT] ── Cancel Order ${orderId} ──`);

  try {
    const order = db
      .prepare(
        `
            SELECT o.*, v.user_id as vendor_user_id, v.business_name
            FROM orders o
            JOIN vendors v ON o.vendor_id = v.id
            WHERE o.id = ? AND o.student_id = ?
        `,
      )
      .get(orderId, req.user.id);

    if (!order) return res.status(404).json({ error: "Order not found." });

    if (order.status !== "pending") {
      return res.status(400).json({
        error:
          "Only pending orders can be cancelled. Your order is already being prepared.",
      });
    }

    // Cancel the order
    const cancelOrder = db.transaction(() => {
      db.prepare(
        "UPDATE orders SET status = 'cancelled', updated_at = datetime('now') WHERE id = ?",
      ).run(orderId);

      // Restore stock
      const orderItems = db
        .prepare("SELECT item_id, quantity FROM order_items WHERE order_id = ?")
        .all(orderId);
      orderItems.forEach((item) => {
        db.prepare(
          "UPDATE menu_items SET stock_count = stock_count + ?, is_available = 1 WHERE id = ?",
        ).run(item.quantity, item.item_id);
      });
    });

    cancelOrder();

    // Notify vendor
    createNotification(
      order.vendor_user_id,
      "Order Cancelled ❌",
      `Order ${order.order_code} has been cancelled by the customer.`,
      "order",
      orderId,
      "order",
    );

    // Notify student
    createNotification(
      req.user.id,
      "Order Cancelled",
      `Your order ${order.order_code} has been cancelled.`,
      "order",
      orderId,
      "order",
    );

    createAuditLog(
      req.user.id,
      "Order cancelled",
      "order",
      orderId,
      "pending",
      "cancelled",
      req.ip,
    );

    console.log(`[STUDENT] ✓ Order ${order.order_code} cancelled`);
    res.json({ success: true, message: "Order cancelled successfully." });
  } catch (err) {
    console.error("[STUDENT] Cancel error:", err.message);
    res.status(500).json({ error: "Could not cancel order." });
  }
});

// ============================================================
// POST /api/student/orders/rate — Rate a completed order
// ============================================================
router.post("/orders/rate", (req, res) => {
  console.log("[STUDENT] ── Rate Order ──");

  try {
    const { order_id, rating, comment } = req.body;

    if (!order_id || !rating)
      return res
        .status(400)
        .json({ error: "Order ID and rating are required." });
    if (rating < 1 || rating > 5)
      return res.status(400).json({ error: "Rating must be between 1 and 5." });

    // Verify order
    const order = db
      .prepare(
        `
            SELECT o.*, v.id as vid, v.user_id as vendor_user_id
            FROM orders o
            JOIN vendors v ON o.vendor_id = v.id
            WHERE o.id = ? AND o.student_id = ? AND o.status = 'completed'
        `,
      )
      .get(order_id, req.user.id);

    if (!order)
      return res.status(404).json({ error: "Completed order not found." });
    if (order.rated)
      return res
        .status(400)
        .json({ error: "You have already rated this order." });

    // Create review
    const createReview = db.transaction(() => {
      // Insert vendor review
      db.prepare(
        `
                INSERT INTO reviews (order_id, student_id, vendor_id, rating, comment)
                VALUES (?, ?, ?, ?, ?)
            `,
      ).run(
        order_id,
        req.user.id,
        order.vid,
        rating,
        comment ? sanitizeInput(comment) : null,
      );

      // Mark order as rated
      db.prepare(
        "UPDATE orders SET rated = 1, updated_at = datetime('now') WHERE id = ?",
      ).run(order_id);

      // Update vendor rating average
      const avgResult = db
        .prepare(
          `
                SELECT AVG(rating) as avg_rating, COUNT(*) as total
                FROM reviews
                WHERE vendor_id = ?
            `,
        )
        .get(order.vid);

      if (avgResult) {
        db.prepare(
          `
                    UPDATE vendors SET rating_avg = ?, total_ratings = ?, updated_at = datetime('now')
                    WHERE id = ?
                `,
        ).run(
          parseFloat(avgResult.avg_rating.toFixed(2)),
          avgResult.total,
          order.vid,
        );
      }
    });

    createReview();

    // Notify vendor
    createNotification(
      order.vendor_user_id,
      `New ${rating}⭐ Review`,
      `${req.user.first_name || "A customer"} rated order ${order.order_code}: ${rating}/5 stars.${comment ? ' "' + comment.slice(0, 50) + '..."' : ""}`,
      "info",
      order_id,
      "order",
    );

    console.log(`[STUDENT] ✓ Order ${order.order_code} rated: ${rating}/5`);
    res.json({ success: true, message: "Rating submitted. Thank you!" });
  } catch (err) {
    console.error("[STUDENT] Rating error:", err.message);
    res.status(500).json({ error: "Could not submit rating." });
  }
});
// ============================================================
// STUDENT API ROUTES — Part 2
// Budget, Profile, Account
// ============================================================

// ============================================================
// GET /api/student/budget — Get budget and spending data
// ============================================================
router.get("/budget", (req, res) => {
  console.log("[STUDENT] ── Get Budget ──");

  try {
    // Get budget settings
    const budget = db
      .prepare(
        `
            SELECT * FROM budgets WHERE student_id = ?
        `,
      )
      .get(req.user.id);

    if (!budget) {
      console.log("[STUDENT] No budget set");
      return res.json({ budget: null });
    }

    // Calculate current period start date
    const now = new Date();
    let periodStart;

    if (budget.period === "weekly") {
      // Start of current week (Monday)
      const dayOfWeek = now.getDay();
      const diff = dayOfWeek === 0 ? 6 : dayOfWeek - 1; // Adjust so Monday = 0
      periodStart = new Date(now);
      periodStart.setDate(now.getDate() - diff);
      periodStart.setHours(0, 0, 0, 0);
    } else {
      // Start of current month
      periodStart = new Date(now.getFullYear(), now.getMonth(), 1);
    }

    const periodStartStr = periodStart.toISOString().split("T")[0];
    console.log(
      `[STUDENT] Budget period start: ${periodStartStr} (${budget.period})`,
    );

    // Total spent in current period
    const spentResult = db
      .prepare(
        `
            SELECT COALESCE(SUM(total_amount), 0) as total_spent
            FROM orders
            WHERE student_id = ?
              AND status IN ('pending', 'preparing', 'ready', 'completed')
              AND created_at >= ?
        `,
      )
      .get(req.user.id, periodStartStr);

    const totalSpent = spentResult ? spentResult.total_spent : 0;

    // Overall stats
    const statsResult = db
      .prepare(
        `
            SELECT 
                COUNT(*) as total_orders,
                COALESCE(SUM(total_amount), 0) as all_time_spent,
                COALESCE(AVG(total_amount), 0) as avg_order
            FROM orders
            WHERE student_id = ?
              AND status IN ('completed', 'preparing', 'ready', 'pending')
        `,
      )
      .get(req.user.id);

    // Favorite vendor
    const favVendor = db
      .prepare(
        `
            SELECT v.business_name, COUNT(*) as order_count
            FROM orders o
            JOIN vendors v ON o.vendor_id = v.id
            WHERE o.student_id = ?
              AND o.status IN ('completed', 'preparing', 'ready', 'pending')
            GROUP BY o.vendor_id
            ORDER BY order_count DESC
            LIMIT 1
        `,
      )
      .get(req.user.id);

    // Spending by category (for doughnut chart)
    const categorySpending = db
      .prepare(
        `
            SELECT 
                c.name as category,
                COALESCE(SUM(oi.unit_price * oi.quantity), 0) as total
            FROM order_items oi
            JOIN orders o ON oi.order_id = o.id
            JOIN menu_items mi ON oi.item_id = mi.id
            JOIN categories c ON mi.category_id = c.id
            WHERE o.student_id = ?
              AND o.status IN ('completed', 'preparing', 'ready', 'pending')
              AND o.created_at >= ?
            GROUP BY c.name
            ORDER BY total DESC
        `,
      )
      .all(req.user.id, periodStartStr);

    // Weekly spending (for line chart — last 7 days)
    const weeklySpending = db
      .prepare(
        `
            SELECT 
                CAST(strftime('%w', created_at) AS INTEGER) as day,
                COALESCE(SUM(total_amount), 0) as total
            FROM orders
            WHERE student_id = ?
              AND status IN ('completed', 'preparing', 'ready', 'pending')
              AND created_at >= date('now', '-7 days')
            GROUP BY day
            ORDER BY day
        `,
      )
      .all(req.user.id);

    // Recent 5 orders
    const recentOrders = db
      .prepare(
        `
            SELECT 
                o.id,
                o.order_code,
                o.total_amount,
                o.status,
                o.created_at,
                v.business_name as vendor_name
            FROM orders o
            JOIN vendors v ON o.vendor_id = v.id
            WHERE o.student_id = ?
            ORDER BY o.created_at DESC
            LIMIT 5
        `,
      )
      .all(req.user.id);

    const response = {
      budget: {
        id: budget.id,
        amount: budget.amount,
        period: budget.period,
        rollover: budget.rollover === 1,
        alert_threshold: budget.alert_threshold,
        start_date: budget.start_date,
      },
      stats: {
        totalSpent: totalSpent,
        totalOrders: statsResult ? statsResult.total_orders : 0,
        allTimeSpent: statsResult ? statsResult.all_time_spent : 0,
        avgOrder: statsResult
          ? parseFloat(statsResult.avg_order.toFixed(2))
          : 0,
        favoriteVendor: favVendor ? favVendor.business_name : null,
      },
      categorySpending,
      weeklySpending,
      recentOrders,
    };

    console.log(
      `[STUDENT] Budget: ${formatCurrency(budget.amount)} ${budget.period}, Spent: ${formatCurrency(totalSpent)}`,
    );
    res.json(response);
  } catch (err) {
    console.error("[STUDENT] Budget error:", err.message);
    res.status(500).json({ error: "Could not load budget data." });
  }
});

// ============================================================
// POST /api/student/budget — Set or update budget
// ============================================================
router.post("/budget", (req, res) => {
  console.log("[STUDENT] ── Set Budget ──");

  try {
    const { period, amount, rollover, alert_threshold } = req.body;

    // Validate
    if (!period || !["weekly", "monthly"].includes(period)) {
      return res
        .status(400)
        .json({ error: 'Period must be "weekly" or "monthly".' });
    }

    const budgetAmount = parseFloat(amount);
    if (isNaN(budgetAmount) || budgetAmount <= 0) {
      return res
        .status(400)
        .json({ error: "Budget amount must be a positive number." });
    }

    const threshold = parseInt(alert_threshold) || 80;
    if (threshold < 50 || threshold > 100) {
      return res
        .status(400)
        .json({ error: "Alert threshold must be between 50 and 100." });
    }

    const rolloverVal = rollover ? 1 : 0;
    const startDate = new Date().toISOString().split("T")[0];

    // Check if budget exists
    const existing = db
      .prepare("SELECT id FROM budgets WHERE student_id = ?")
      .get(req.user.id);

    if (existing) {
      // Update
      db.prepare(
        `
                UPDATE budgets 
                SET amount = ?, period = ?, rollover = ?, alert_threshold = ?, start_date = ?, updated_at = datetime('now')
                WHERE student_id = ?
            `,
      ).run(
        budgetAmount,
        period,
        rolloverVal,
        threshold,
        startDate,
        req.user.id,
      );
      console.log(
        `[STUDENT] Budget updated: ${formatCurrency(budgetAmount)} ${period}`,
      );
    } else {
      // Insert
      db.prepare(
        `
                INSERT INTO budgets (student_id, amount, period, rollover, alert_threshold, start_date)
                VALUES (?, ?, ?, ?, ?, ?)
            `,
      ).run(
        req.user.id,
        budgetAmount,
        period,
        rolloverVal,
        threshold,
        startDate,
      );
      console.log(
        `[STUDENT] Budget created: ${formatCurrency(budgetAmount)} ${period}`,
      );
    }

    createNotification(
      req.user.id,
      "Budget Set! 💰",
      `Your ${period} budget of ${formatCurrency(budgetAmount)} has been ${existing ? "updated" : "set"}. Alert at ${threshold}%.`,
      "info",
    );

    createAuditLog(
      req.user.id,
      `Budget ${existing ? "updated" : "created"}`,
      "budget",
      null,
      null,
      JSON.stringify({ amount: budgetAmount, period, threshold }),
      req.ip,
    );

    res.json({
      success: true,
      message: `Budget ${existing ? "updated" : "set"} successfully.`,
    });
  } catch (err) {
    console.error("[STUDENT] Budget save error:", err.message);
    res.status(500).json({ error: "Could not save budget." });
  }
});

// ============================================================
// PUT /api/student/profile — Update profile info
// ============================================================
router.put("/profile", (req, res) => {
  console.log("[STUDENT] ── Update Profile ──");

  try {
    const { first_name, last_name, phone } = req.body;

    // Validate name fields (no numbers allowed)
    if (first_name !== undefined && first_name !== "") {
      if (!validateName(first_name)) {
        return res.status(400).json({
          error:
            "First name must contain only letters (no numbers or special characters).",
        });
      }
    }

    if (last_name !== undefined && last_name !== "") {
      if (!validateName(last_name)) {
        return res.status(400).json({
          error:
            "Last name must contain only letters (no numbers or special characters).",
        });
      }
    }

    if (phone !== undefined && phone !== "") {
      if (!validatePhone(phone)) {
        return res
          .status(400)
          .json({ error: "Please enter a valid phone number." });
      }
    }

    // Build update
    const updates = [];
    const values = [];

    if (first_name !== undefined) {
      updates.push("first_name = ?");
      values.push(sanitizeInput(first_name.trim()));
    }
    if (last_name !== undefined) {
      updates.push("last_name = ?");
      values.push(sanitizeInput(last_name.trim()));
    }
    if (phone !== undefined) {
      updates.push("phone = ?");
      values.push(sanitizeInput(phone.trim()));
    }

    if (updates.length === 0) {
      return res.status(400).json({ error: "No fields to update." });
    }

    updates.push("updated_at = datetime('now')");
    values.push(req.user.id);

    db.prepare(`UPDATE users SET ${updates.join(", ")} WHERE id = ?`).run(
      ...values,
    );

    createAuditLog(
      req.user.id,
      "Profile updated",
      "user",
      req.user.id,
      null,
      null,
      req.ip,
    );

    console.log(`[STUDENT] ✓ Profile updated for user ${req.user.id}`);
    res.json({ success: true, message: "Profile updated successfully." });
  } catch (err) {
    console.error("[STUDENT] Profile update error:", err.message);
    res.status(500).json({ error: "Could not update profile." });
  }
});

// ============================================================
// POST /api/student/profile/photo — Upload profile photo
// ============================================================
router.post("/profile/photo", (req, res) => {
  console.log("[STUDENT] ── Upload Profile Photo ──");

  const upload = req.app.locals.upload;
  const uploadSingle = upload.single("profile_image");

  uploadSingle(req, res, (uploadErr) => {
    if (uploadErr) {
      console.error("[STUDENT] Photo upload error:", uploadErr.message);
      return res.status(400).json({ error: uploadErr.message });
    }

    try {
      if (!req.file) {
        return res.status(400).json({ error: "No file uploaded." });
      }

      const imageUrl = "/uploads/profiles/" + req.file.filename;

      // Delete old profile image if exists
      const user = db
        .prepare("SELECT profile_image FROM users WHERE id = ?")
        .get(req.user.id);
      if (user && user.profile_image) {
        const oldPath = path.join(
          __dirname,
          "..",
          "public",
          user.profile_image,
        );
        const altOldPath = path.join(__dirname, "..", user.profile_image);
        try {
          if (fs.existsSync(oldPath)) fs.unlinkSync(oldPath);
          else if (fs.existsSync(altOldPath)) fs.unlinkSync(altOldPath);
          console.log("[STUDENT] Old profile image deleted");
        } catch (e) {
          console.log("[STUDENT] Could not delete old image:", e.message);
        }
      }

      // Update database
      db.prepare(
        "UPDATE users SET profile_image = ?, updated_at = datetime('now') WHERE id = ?",
      ).run(imageUrl, req.user.id);

      console.log(`[STUDENT] ✓ Profile photo updated: ${imageUrl}`);
      res.json({ success: true, message: "Profile photo updated.", imageUrl });
    } catch (err) {
      console.error("[STUDENT] Photo save error:", err.message);
      res.status(500).json({ error: "Could not save profile photo." });
    }
  });
});

// ============================================================
// DELETE /api/student/profile/photo — Remove profile photo
// ============================================================
router.delete("/profile/photo", (req, res) => {
  console.log("[STUDENT] ── Remove Profile Photo ──");

  try {
    const user = db
      .prepare("SELECT profile_image FROM users WHERE id = ?")
      .get(req.user.id);

    if (user && user.profile_image) {
      // Delete file
      const filePath = path.join(__dirname, "..", user.profile_image);
      try {
        if (fs.existsSync(filePath)) {
          fs.unlinkSync(filePath);
          console.log("[STUDENT] Profile image file deleted");
        }
      } catch (e) {
        console.log("[STUDENT] Could not delete file:", e.message);
      }

      // Clear from database
      db.prepare(
        "UPDATE users SET profile_image = NULL, updated_at = datetime('now') WHERE id = ?",
      ).run(req.user.id);
    }

    console.log("[STUDENT] ✓ Profile photo removed");
    res.json({ success: true, message: "Profile photo removed." });
  } catch (err) {
    console.error("[STUDENT] Photo remove error:", err.message);
    res.status(500).json({ error: "Could not remove profile photo." });
  }
});

// ============================================================
// DELETE /api/student/account — Delete student account
// ============================================================
router.delete("/account", (req, res) => {
  console.log("[STUDENT] ── Delete Account ──");

  try {
    const userId = req.user.id;

    // Check for active orders
    const activeOrders = db
      .prepare(
        `
            SELECT COUNT(*) as count FROM orders 
            WHERE student_id = ? AND status IN ('pending', 'preparing', 'ready')
        `,
      )
      .get(userId);

    if (activeOrders && activeOrders.count > 0) {
      return res.status(400).json({
        error: `You have ${activeOrders.count} active order(s). Please wait for them to be completed or cancelled before deleting your account.`,
      });
    }

    // Delete account in transaction
    const deleteAccount = db.transaction(() => {
      // Delete profile image file
      const user = db
        .prepare("SELECT profile_image FROM users WHERE id = ?")
        .get(userId);
      if (user && user.profile_image) {
        const filePath = path.join(__dirname, "..", user.profile_image);
        try {
          if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
        } catch (e) {
          /* ignore */
        }
      }

      // Anonymize order history (keep for vendor records)
      db.prepare(
        `
                UPDATE orders SET special_instructions = NULL, updated_at = datetime('now')
                WHERE student_id = ?
            `,
      ).run(userId);

      // Delete related data
      db.prepare("DELETE FROM budgets WHERE student_id = ?").run(userId);
      db.prepare("DELETE FROM carts WHERE student_id = ?").run(userId);
      db.prepare("DELETE FROM achievements WHERE student_id = ?").run(userId);
      db.prepare("DELETE FROM favorites WHERE student_id = ?").run(userId);
      db.prepare("DELETE FROM notifications WHERE user_id = ?").run(userId);

      // Anonymize reviews (keep the review text and rating)
      db.prepare(
        `
                UPDATE reviews SET comment = comment, updated_at = datetime('now')
                WHERE student_id = ?
            `,
      ).run(userId);

      // Audit log before deletion
      createAuditLog(
        userId,
        "Account deleted by user",
        "user",
        userId,
        null,
        null,
        req.ip,
      );

      // Delete sessions
      db.prepare("DELETE FROM sessions WHERE sess LIKE ?").run(
        `%"userId":${userId}%`,
      );

      // Finally, delete user (cascades to some tables)
      db.prepare("DELETE FROM users WHERE id = ?").run(userId);
    });

    deleteAccount();

    // Destroy session
    req.session.destroy(() => {
      res.clearCookie("unifood.sid");
      console.log(`[STUDENT] ✓ Account ${userId} permanently deleted`);
      res.json({
        success: true,
        message: "Your account has been permanently deleted.",
      });
    });
  } catch (err) {
    console.error("[STUDENT] Delete account error:", err.message);
    res
      .status(500)
      .json({ error: "Could not delete account. Please try again." });
  }
});

// ============================================================
// GET /api/student/achievements — Get student achievements
// ============================================================
router.get("/achievements", (req, res) => {
  console.log("[STUDENT] ── Get Achievements ──");

  try {
    const unlocked = db
      .prepare(
        `
            SELECT achievement_key, unlocked_at
            FROM achievements
            WHERE student_id = ?
            ORDER BY unlocked_at DESC
        `,
      )
      .all(req.user.id);

    console.log(`[STUDENT] Found ${unlocked.length} achievements`);
    res.json({ achievements: unlocked });
  } catch (err) {
    console.error("[STUDENT] Achievements error:", err.message);
    res.status(500).json({ error: "Could not load achievements." });
  }
});

// ============================================================
// GET /api/student/favorites — Get favorited items/vendors
// ============================================================
router.get("/favorites", (req, res) => {
  console.log("[STUDENT] ── Get Favorites ──");

  try {
    const favorites = db
      .prepare(
        `
            SELECT 
                f.id,
                f.item_id,
                f.vendor_id,
                f.created_at,
                mi.name as item_name,
                mi.image as item_image,
                v.business_name as vendor_name,
                v.logo as vendor_logo
            FROM favorites f
            LEFT JOIN menu_items mi ON f.item_id = mi.id
            LEFT JOIN vendors v ON f.vendor_id = v.id
            WHERE f.student_id = ?
            ORDER BY f.created_at DESC
        `,
      )
      .all(req.user.id);

    console.log(`[STUDENT] Found ${favorites.length} favorites`);
    res.json({ favorites });
  } catch (err) {
    console.error("[STUDENT] Favorites error:", err.message);
    res.status(500).json({ error: "Could not load favorites." });
  }
});

// ============================================================
// POST /api/student/favorites — Add a favorite
// ============================================================
router.post("/favorites", (req, res) => {
  console.log("[STUDENT] ── Add Favorite ──");

  try {
    const { item_id, vendor_id } = req.body;

    if (!item_id && !vendor_id) {
      return res
        .status(400)
        .json({ error: "Item ID or Vendor ID is required." });
    }

    // Check if already favorited
    let existing;
    if (item_id) {
      existing = db
        .prepare(
          "SELECT id FROM favorites WHERE student_id = ? AND item_id = ?",
        )
        .get(req.user.id, item_id);
    } else {
      existing = db
        .prepare(
          "SELECT id FROM favorites WHERE student_id = ? AND vendor_id = ?",
        )
        .get(req.user.id, vendor_id);
    }

    if (existing) {
      return res.status(409).json({ error: "Already in favorites." });
    }

    db.prepare(
      `
            INSERT INTO favorites (student_id, item_id, vendor_id) VALUES (?, ?, ?)
        `,
    ).run(req.user.id, item_id || null, vendor_id || null);

    console.log(
      `[STUDENT] ✓ Favorite added: item=${item_id}, vendor=${vendor_id}`,
    );
    res.json({ success: true, message: "Added to favorites." });
  } catch (err) {
    console.error("[STUDENT] Favorite add error:", err.message);
    res.status(500).json({ error: "Could not add favorite." });
  }
});

// ============================================================
// DELETE /api/student/favorites/:id — Remove a favorite
// ============================================================
router.delete("/favorites/:id", (req, res) => {
  const favId = parseInt(req.params.id);
  console.log(`[STUDENT] ── Remove Favorite ${favId} ──`);

  try {
    const result = db
      .prepare("DELETE FROM favorites WHERE id = ? AND student_id = ?")
      .run(favId, req.user.id);

    if (result.changes === 0) {
      return res.status(404).json({ error: "Favorite not found." });
    }

    console.log(`[STUDENT] ✓ Favorite ${favId} removed`);
    res.json({ success: true, message: "Removed from favorites." });
  } catch (err) {
    console.error("[STUDENT] Favorite remove error:", err.message);
    res.status(500).json({ error: "Could not remove favorite." });
  }
});

// ============================================================
// POST /api/student/disputes — Report an order issue
// ============================================================
router.post("/disputes", (req, res) => {
  console.log("[STUDENT] ── File Dispute ──");

  try {
    const { order_id, type, description } = req.body;

    if (!order_id || !type || !description) {
      return res
        .status(400)
        .json({ error: "Order ID, type, and description are required." });
    }

    const validTypes = [
      "wrong_order",
      "missing_items",
      "quality",
      "hygiene",
      "no_show",
      "other",
    ];
    if (!validTypes.includes(type)) {
      return res.status(400).json({ error: "Invalid dispute type." });
    }

    // Verify the order belongs to this student
    const order = db
      .prepare(
        `
            SELECT o.id, o.order_code, o.vendor_id, v.user_id as vendor_user_id
            FROM orders o
            JOIN vendors v ON o.vendor_id = v.id
            WHERE o.id = ? AND o.student_id = ?
        `,
      )
      .get(order_id, req.user.id);

    if (!order) return res.status(404).json({ error: "Order not found." });

    // Check for existing dispute
    const existing = db
      .prepare(
        `
            SELECT id FROM disputes WHERE order_id = ? AND reporter_id = ? AND status IN ('open', 'investigating')
        `,
      )
      .get(order_id, req.user.id);

    if (existing) {
      return res.status(409).json({
        error: "A dispute for this order is already being processed.",
      });
    }

    // Create dispute
    const result = db
      .prepare(
        `
            INSERT INTO disputes (order_id, reporter_id, type, description, status)
            VALUES (?, ?, ?, ?, 'open')
        `,
      )
      .run(order_id, req.user.id, type, sanitizeInput(description));

    // Notify admins
    const admins = db
      .prepare("SELECT id FROM users WHERE role = 'admin' AND is_active = 1")
      .all();
    admins.forEach((admin) => {
      createNotification(
        admin.id,
        "New Dispute Filed 🚨",
        `Dispute for order ${order.order_code}: ${type}. "${description.slice(0, 80)}..."`,
        "alert",
        result.lastInsertRowid,
        "dispute",
      );
    });

    // Notify student
    createNotification(
      req.user.id,
      "Dispute Submitted",
      `Your dispute for order ${order.order_code} has been filed. Our team will review it shortly.`,
      "info",
      result.lastInsertRowid,
      "dispute",
    );

    createAuditLog(
      req.user.id,
      "Dispute filed",
      "dispute",
      result.lastInsertRowid,
      null,
      JSON.stringify({ order_id, type }),
      req.ip,
    );

    console.log(
      `[STUDENT] ✓ Dispute filed: order=${order.order_code}, type=${type}`,
    );
    res.status(201).json({
      success: true,
      message: "Dispute filed. Our team will review it.",
    });
  } catch (err) {
    console.error("[STUDENT] Dispute error:", err.message);
    res.status(500).json({ error: "Could not file dispute." });
  }
});

// ============================================================
// POST /api/student/reports — Report a vendor or order
// ============================================================
router.post("/reports", (req, res) => {
  console.log("[STUDENT] ── File Report ──");

  try {
    const { vendor_id, order_id, type, description } = req.body;

    if (!type || !description) {
      return res
        .status(400)
        .json({ error: "Report type and description are required." });
    }

    const validTypes = [
      "hygiene",
      "wrong_order",
      "no_show",
      "inappropriate",
      "other",
    ];
    if (!validTypes.includes(type)) {
      return res.status(400).json({ error: "Invalid report type." });
    }

    const result = db
      .prepare(
        `
            INSERT INTO reports (reporter_id, reported_vendor_id, reported_order_id, type, description, status)
            VALUES (?, ?, ?, ?, ?, 'pending')
        `,
      )
      .run(
        req.user.id,
        vendor_id || null,
        order_id || null,
        type,
        sanitizeInput(description),
      );

    // Notify admins
    const admins = db
      .prepare("SELECT id FROM users WHERE role = 'admin' AND is_active = 1")
      .all();
    admins.forEach((admin) => {
      createNotification(
        admin.id,
        "New Report 📋",
        `${type} report filed by ${req.user.first_name || "User"}: "${description.slice(0, 80)}..."`,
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

    console.log(`[STUDENT] ✓ Report filed: type=${type}`);
    res.status(201).json({
      success: true,
      message: "Report submitted. Thank you for helping keep UniFood safe.",
    });
  } catch (err) {
    console.error("[STUDENT] Report error:", err.message);
    res.status(500).json({ error: "Could not submit report." });
  }
});

// ============================================================
// POST /api/student/support — Create support ticket
// ============================================================
router.post("/support", (req, res) => {
  console.log("[STUDENT] ── Create Support Ticket ──");

  try {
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
        `
            INSERT INTO support_tickets (user_id, subject, description, priority, status)
            VALUES (?, ?, ?, ?, 'open')
        `,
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
        "New Support Ticket 🎫",
        `${req.user.first_name || "User"}: "${subject}" (${validPriority})`,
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

    console.log(`[STUDENT] ✓ Support ticket created: ${subject}`);
    res
      .status(201)
      .json({ success: true, message: "Support ticket submitted." });
  } catch (err) {
    console.error("[STUDENT] Support ticket error:", err.message);
    res.status(500).json({ error: "Could not create support ticket." });
  }
});

console.log("[STUDENT-ROUTES] ✓ All student routes loaded");
module.exports = router;
