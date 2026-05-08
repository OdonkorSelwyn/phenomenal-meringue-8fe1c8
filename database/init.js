// database/init.js
// ============================================================
// DATABASE INITIALIZATION — Complete Schema (22 Tables)
// ============================================================

const Database = require("better-sqlite3");
const path = require("path");
const fs = require("fs");

// Ensure database directory exists
const dbDir = path.join(__dirname);
if (!fs.existsSync(dbDir)) {
  fs.mkdirSync(dbDir, { recursive: true });
  console.log("[DB] Created database directory");
}

const dbPath = path.join(__dirname, "unifood.db");
const db = new Database(dbPath);

// Performance & safety pragmas
db.pragma("journal_mode = WAL");
db.pragma("foreign_keys = ON");
db.pragma("busy_timeout = 5000");

console.log("[DB] Database connection established");

// ============================================================
// SCHEMA INITIALIZATION
// ============================================================
function initializeDatabase() {
  console.log("[DB] ──────────────────────────────────────");
  console.log("[DB] Starting database initialization...");
  console.log("[DB] ──────────────────────────────────────");

  // --------------------------------------------------------
  // TABLE 1: users
  // Shared table for students, vendors, and admins
  // --------------------------------------------------------
  db.exec(`
        CREATE TABLE IF NOT EXISTS users (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            unique_id TEXT UNIQUE NOT NULL,
            email TEXT UNIQUE NOT NULL COLLATE NOCASE,
            password_hash TEXT NOT NULL,
            role TEXT NOT NULL CHECK(role IN ('student', 'vendor', 'admin')),
            first_name TEXT,
            last_name TEXT,
            phone TEXT,
            profile_image TEXT,
            is_active INTEGER DEFAULT 1,
            terms_version TEXT,
            terms_agreed_at TEXT,
            last_login TEXT,
            created_at TEXT DEFAULT (datetime('now')),
            updated_at TEXT DEFAULT (datetime('now'))
        )
    `);
  console.log("[DB] ✓ Table: users");

  // --------------------------------------------------------
  // TABLE 2: vendors (extends users for vendor-specific data)
  // --------------------------------------------------------
  db.exec(`
        CREATE TABLE IF NOT EXISTS vendors (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id INTEGER UNIQUE NOT NULL,
            business_name TEXT NOT NULL,
            contact_number TEXT NOT NULL,
            location TEXT NOT NULL,
            logo TEXT,
            business_reg_number TEXT,
            id_document TEXT,
            description TEXT DEFAULT '',
            is_verified INTEGER DEFAULT 0,
            approval_status TEXT DEFAULT 'pending' CHECK(approval_status IN ('pending', 'approved', 'rejected')),
            rejection_reason TEXT,
            rating_avg REAL DEFAULT 0.0,
            total_ratings INTEGER DEFAULT 0,
            hygiene_score REAL DEFAULT 0.0,
            operating_hours_start TEXT DEFAULT '07:00',
            operating_hours_end TEXT DEFAULT '22:00',
            is_open INTEGER DEFAULT 1,
            total_sales REAL DEFAULT 0.0,
            total_orders INTEGER DEFAULT 0,
            created_at TEXT DEFAULT (datetime('now')),
            updated_at TEXT DEFAULT (datetime('now')),
            FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
        )
    `);
  console.log("[DB] ✓ Table: vendors");

  // --------------------------------------------------------
  // TABLE 3: categories
  // --------------------------------------------------------
  db.exec(`
        CREATE TABLE IF NOT EXISTS categories (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            name TEXT UNIQUE NOT NULL,
            icon TEXT DEFAULT 'fas fa-utensils',
            display_order INTEGER DEFAULT 0,
            is_active INTEGER DEFAULT 1,
            created_at TEXT DEFAULT (datetime('now'))
        )
    `);
  console.log("[DB] ✓ Table: categories");

  // --------------------------------------------------------
  // TABLE 4: menu_items
  // --------------------------------------------------------
  db.exec(`
        CREATE TABLE IF NOT EXISTS menu_items (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            vendor_id INTEGER NOT NULL,
            category_id INTEGER NOT NULL,
            name TEXT NOT NULL,
            description TEXT DEFAULT '',
            image TEXT,
            is_available INTEGER DEFAULT 1,
            is_deleted INTEGER DEFAULT 0,
            stock_count INTEGER DEFAULT 0,
            preparation_time INTEGER DEFAULT 15,
            total_orders INTEGER DEFAULT 0,
            created_at TEXT DEFAULT (datetime('now')),
            updated_at TEXT DEFAULT (datetime('now')),
            FOREIGN KEY (vendor_id) REFERENCES vendors(id) ON DELETE CASCADE,
            FOREIGN KEY (category_id) REFERENCES categories(id)
        )
    `);
  console.log("[DB] ✓ Table: menu_items");

  // --------------------------------------------------------
  // TABLE 5: item_sizes (Small / Medium / Large pricing)
  // --------------------------------------------------------
  db.exec(`
        CREATE TABLE IF NOT EXISTS item_sizes (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            item_id INTEGER NOT NULL,
            size_name TEXT NOT NULL CHECK(size_name IN ('Small', 'Medium', 'Large')),
            price REAL NOT NULL CHECK(price >= 0),
            is_available INTEGER DEFAULT 1,
            FOREIGN KEY (item_id) REFERENCES menu_items(id) ON DELETE CASCADE
        )
    `);
  console.log("[DB] ✓ Table: item_sizes");

  // --------------------------------------------------------
  // TABLE 6: orders
  // --------------------------------------------------------
  db.exec(`
        CREATE TABLE IF NOT EXISTS orders (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            order_code TEXT UNIQUE NOT NULL,
            student_id INTEGER NOT NULL,
            vendor_id INTEGER NOT NULL,
            status TEXT DEFAULT 'pending' CHECK(status IN ('pending', 'preparing', 'ready', 'completed', 'cancelled')),
            order_type TEXT DEFAULT 'immediate' CHECK(order_type IN ('immediate', 'preorder')),
            pickup_time TEXT,
            special_instructions TEXT,
            total_amount REAL NOT NULL CHECK(total_amount >= 0),
            payment_status TEXT DEFAULT 'pending' CHECK(payment_status IN ('pending', 'paid')),
            rated INTEGER DEFAULT 0,
            created_at TEXT DEFAULT (datetime('now')),
            updated_at TEXT DEFAULT (datetime('now')),
            FOREIGN KEY (student_id) REFERENCES users(id),
            FOREIGN KEY (vendor_id) REFERENCES vendors(id)
        )
    `);
  console.log("[DB] ✓ Table: orders");

  // --------------------------------------------------------
  // TABLE 7: order_items
  // Stores snapshot of item details at time of order
  // --------------------------------------------------------
  db.exec(`
        CREATE TABLE IF NOT EXISTS order_items (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            order_id INTEGER NOT NULL,
            item_id INTEGER NOT NULL,
            item_name TEXT NOT NULL,
            size_name TEXT NOT NULL,
            quantity INTEGER NOT NULL DEFAULT 1 CHECK(quantity > 0),
            unit_price REAL NOT NULL CHECK(unit_price >= 0),
            special_instructions TEXT,
            FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE,
            FOREIGN KEY (item_id) REFERENCES menu_items(id)
        )
    `);
  console.log("[DB] ✓ Table: order_items");

  // --------------------------------------------------------
  // TABLE 8: reviews
  // --------------------------------------------------------
  db.exec(`
        CREATE TABLE IF NOT EXISTS reviews (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            order_id INTEGER NOT NULL,
            student_id INTEGER NOT NULL,
            vendor_id INTEGER NOT NULL,
            item_id INTEGER,
            rating INTEGER NOT NULL CHECK(rating BETWEEN 1 AND 5),
            comment TEXT,
            is_edited INTEGER DEFAULT 0,
            is_helpful_count INTEGER DEFAULT 0,
            created_at TEXT DEFAULT (datetime('now')),
            updated_at TEXT DEFAULT (datetime('now')),
            FOREIGN KEY (order_id) REFERENCES orders(id),
            FOREIGN KEY (student_id) REFERENCES users(id),
            FOREIGN KEY (vendor_id) REFERENCES vendors(id),
            FOREIGN KEY (item_id) REFERENCES menu_items(id)
        )
    `);
  console.log("[DB] ✓ Table: reviews");

  // --------------------------------------------------------
  // TABLE 9: review_helpful (tracks who marked reviews helpful)
  // --------------------------------------------------------
  db.exec(`
        CREATE TABLE IF NOT EXISTS review_helpful (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            review_id INTEGER NOT NULL,
            user_id INTEGER NOT NULL,
            created_at TEXT DEFAULT (datetime('now')),
            UNIQUE(review_id, user_id),
            FOREIGN KEY (review_id) REFERENCES reviews(id) ON DELETE CASCADE,
            FOREIGN KEY (user_id) REFERENCES users(id)
        )
    `);
  console.log("[DB] ✓ Table: review_helpful");

  // --------------------------------------------------------
  // TABLE 10: notifications (in-app notification system)
  // --------------------------------------------------------
  db.exec(`
        CREATE TABLE IF NOT EXISTS notifications (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id INTEGER NOT NULL,
            title TEXT NOT NULL,
            message TEXT NOT NULL,
            type TEXT DEFAULT 'info' CHECK(type IN ('info', 'order', 'alert', 'achievement', 'system', 'vendor')),
            is_read INTEGER DEFAULT 0,
            reference_id INTEGER,
            reference_type TEXT,
            created_at TEXT DEFAULT (datetime('now')),
            FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
        )
    `);
  console.log("[DB] ✓ Table: notifications");

  // --------------------------------------------------------
  // TABLE 11: budgets (student spending budgets)
  // --------------------------------------------------------
  db.exec(`
        CREATE TABLE IF NOT EXISTS budgets (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            student_id INTEGER UNIQUE NOT NULL,
            amount REAL NOT NULL CHECK(amount > 0),
            period TEXT NOT NULL CHECK(period IN ('weekly', 'monthly')),
            rollover INTEGER DEFAULT 0,
            alert_threshold INTEGER DEFAULT 80 CHECK(alert_threshold BETWEEN 50 AND 100),
            start_date TEXT NOT NULL,
            created_at TEXT DEFAULT (datetime('now')),
            updated_at TEXT DEFAULT (datetime('now')),
            FOREIGN KEY (student_id) REFERENCES users(id) ON DELETE CASCADE
        )
    `);
  console.log("[DB] ✓ Table: budgets");

  // --------------------------------------------------------
  // TABLE 12: carts (vendor-separated carts)
  // --------------------------------------------------------
  db.exec(`
        CREATE TABLE IF NOT EXISTS carts (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            student_id INTEGER NOT NULL,
            vendor_id INTEGER NOT NULL,
            created_at TEXT DEFAULT (datetime('now')),
            updated_at TEXT DEFAULT (datetime('now')),
            UNIQUE(student_id, vendor_id),
            FOREIGN KEY (student_id) REFERENCES users(id) ON DELETE CASCADE,
            FOREIGN KEY (vendor_id) REFERENCES vendors(id) ON DELETE CASCADE
        )
    `);
  console.log("[DB] ✓ Table: carts");

  // --------------------------------------------------------
  // TABLE 13: cart_items
  // --------------------------------------------------------
  db.exec(`
        CREATE TABLE IF NOT EXISTS cart_items (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            cart_id INTEGER NOT NULL,
            item_id INTEGER NOT NULL,
            size_id INTEGER NOT NULL,
            quantity INTEGER NOT NULL DEFAULT 1 CHECK(quantity > 0),
            special_instructions TEXT,
            FOREIGN KEY (cart_id) REFERENCES carts(id) ON DELETE CASCADE,
            FOREIGN KEY (item_id) REFERENCES menu_items(id),
            FOREIGN KEY (size_id) REFERENCES item_sizes(id)
        )
    `);
  console.log("[DB] ✓ Table: cart_items");

  // --------------------------------------------------------
  // TABLE 14: achievements (gamification badges)
  // --------------------------------------------------------
  db.exec(`
        CREATE TABLE IF NOT EXISTS achievements (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            student_id INTEGER NOT NULL,
            achievement_key TEXT NOT NULL,
            unlocked_at TEXT DEFAULT (datetime('now')),
            UNIQUE(student_id, achievement_key),
            FOREIGN KEY (student_id) REFERENCES users(id) ON DELETE CASCADE
        )
    `);
  console.log("[DB] ✓ Table: achievements");

  // --------------------------------------------------------
  // TABLE 15: favorites
  // --------------------------------------------------------
  db.exec(`
        CREATE TABLE IF NOT EXISTS favorites (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            student_id INTEGER NOT NULL,
            item_id INTEGER,
            vendor_id INTEGER,
            created_at TEXT DEFAULT (datetime('now')),
            FOREIGN KEY (student_id) REFERENCES users(id) ON DELETE CASCADE,
            FOREIGN KEY (item_id) REFERENCES menu_items(id) ON DELETE SET NULL,
            FOREIGN KEY (vendor_id) REFERENCES vendors(id) ON DELETE SET NULL
        )
    `);
  console.log("[DB] ✓ Table: favorites");

  // --------------------------------------------------------
  // TABLE 16: disputes
  // --------------------------------------------------------
  db.exec(`
        CREATE TABLE IF NOT EXISTS disputes (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            order_id INTEGER NOT NULL,
            reporter_id INTEGER NOT NULL,
            type TEXT NOT NULL CHECK(type IN ('wrong_order', 'missing_items', 'quality', 'hygiene', 'no_show', 'other')),
            description TEXT NOT NULL,
            status TEXT DEFAULT 'open' CHECK(status IN ('open', 'investigating', 'resolved', 'dismissed')),
            resolution TEXT,
            admin_id INTEGER,
            created_at TEXT DEFAULT (datetime('now')),
            updated_at TEXT DEFAULT (datetime('now')),
            FOREIGN KEY (order_id) REFERENCES orders(id),
            FOREIGN KEY (reporter_id) REFERENCES users(id),
            FOREIGN KEY (admin_id) REFERENCES users(id)
        )
    `);
  console.log("[DB] ✓ Table: disputes");

  // --------------------------------------------------------
  // TABLE 17: audit_logs
  // --------------------------------------------------------
  db.exec(`
        CREATE TABLE IF NOT EXISTS audit_logs (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id INTEGER,
            action TEXT NOT NULL,
            entity_type TEXT,
            entity_id INTEGER,
            old_value TEXT,
            new_value TEXT,
            ip_address TEXT,
            created_at TEXT DEFAULT (datetime('now')),
            FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
        )
    `);
  console.log("[DB] ✓ Table: audit_logs");

  // --------------------------------------------------------
  // TABLE 18: platform_settings
  // --------------------------------------------------------
  db.exec(`
        CREATE TABLE IF NOT EXISTS platform_settings (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            setting_key TEXT UNIQUE NOT NULL,
            setting_value TEXT,
            updated_at TEXT DEFAULT (datetime('now'))
        )
    `);
  console.log("[DB] ✓ Table: platform_settings");

  // --------------------------------------------------------
  // TABLE 19: reports (flag vendors/orders)
  // --------------------------------------------------------
  db.exec(`
        CREATE TABLE IF NOT EXISTS reports (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            reporter_id INTEGER NOT NULL,
            reported_vendor_id INTEGER,
            reported_order_id INTEGER,
            type TEXT NOT NULL CHECK(type IN ('hygiene', 'wrong_order', 'no_show', 'inappropriate', 'other')),
            description TEXT NOT NULL,
            status TEXT DEFAULT 'pending' CHECK(status IN ('pending', 'reviewing', 'resolved', 'dismissed')),
            admin_notes TEXT,
            created_at TEXT DEFAULT (datetime('now')),
            updated_at TEXT DEFAULT (datetime('now')),
            FOREIGN KEY (reporter_id) REFERENCES users(id),
            FOREIGN KEY (reported_vendor_id) REFERENCES vendors(id),
            FOREIGN KEY (reported_order_id) REFERENCES orders(id)
        )
    `);
  console.log("[DB] ✓ Table: reports");

  // --------------------------------------------------------
  // TABLE 20: support_tickets
  // --------------------------------------------------------
  db.exec(`
        CREATE TABLE IF NOT EXISTS support_tickets (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id INTEGER NOT NULL,
            subject TEXT NOT NULL,
            description TEXT NOT NULL,
            status TEXT DEFAULT 'open' CHECK(status IN ('open', 'in_progress', 'resolved', 'closed')),
            priority TEXT DEFAULT 'normal' CHECK(priority IN ('low', 'normal', 'high', 'urgent')),
            admin_response TEXT,
            admin_id INTEGER,
            created_at TEXT DEFAULT (datetime('now')),
            updated_at TEXT DEFAULT (datetime('now')),
            FOREIGN KEY (user_id) REFERENCES users(id),
            FOREIGN KEY (admin_id) REFERENCES users(id)
        )
    `);
  console.log("[DB] ✓ Table: support_tickets");

  // --------------------------------------------------------
  // TABLE 21: operating_hours (platform-wide)
  // --------------------------------------------------------
  db.exec(`
        CREATE TABLE IF NOT EXISTS operating_hours (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            day_of_week INTEGER NOT NULL CHECK(day_of_week BETWEEN 0 AND 6),
            is_open INTEGER DEFAULT 1,
            open_time TEXT DEFAULT '07:00',
            close_time TEXT DEFAULT '22:00',
            order_cutoff_minutes INTEGER DEFAULT 30,
            UNIQUE(day_of_week)
        )
    `);
  console.log("[DB] ✓ Table: operating_hours");

  // --------------------------------------------------------
  // TABLE 22: holidays
  // --------------------------------------------------------
  db.exec(`
        CREATE TABLE IF NOT EXISTS holidays (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            date TEXT NOT NULL UNIQUE,
            name TEXT NOT NULL,
            is_closed INTEGER DEFAULT 1,
            special_open_time TEXT,
            special_close_time TEXT,
            created_at TEXT DEFAULT (datetime('now'))
        )
    `);
  console.log("[DB] ✓ Table: holidays");

  // --------------------------------------------------------
  // TABLE 23: sessions (for express-session store)
  // --------------------------------------------------------
  db.exec(`
        CREATE TABLE IF NOT EXISTS sessions (
            sid TEXT PRIMARY KEY NOT NULL,
            sess TEXT NOT NULL,
            expired INTEGER NOT NULL
        )
    `);
  console.log("[DB] ✓ Table: sessions");

  // ============================================================
  // INDEXES for query performance
  // ============================================================
  console.log("[DB] Creating indexes...");

  const indexes = [
    "CREATE INDEX IF NOT EXISTS idx_users_email ON users(email)",
    "CREATE INDEX IF NOT EXISTS idx_users_role ON users(role)",
    "CREATE INDEX IF NOT EXISTS idx_users_unique_id ON users(unique_id)",
    "CREATE INDEX IF NOT EXISTS idx_vendors_user_id ON vendors(user_id)",
    "CREATE INDEX IF NOT EXISTS idx_vendors_approval ON vendors(approval_status)",
    "CREATE INDEX IF NOT EXISTS idx_menu_items_vendor ON menu_items(vendor_id)",
    "CREATE INDEX IF NOT EXISTS idx_menu_items_category ON menu_items(category_id)",
    "CREATE INDEX IF NOT EXISTS idx_menu_items_available ON menu_items(is_available, is_deleted)",
    "CREATE INDEX IF NOT EXISTS idx_item_sizes_item ON item_sizes(item_id)",
    "CREATE INDEX IF NOT EXISTS idx_orders_student ON orders(student_id)",
    "CREATE INDEX IF NOT EXISTS idx_orders_vendor ON orders(vendor_id)",
    "CREATE INDEX IF NOT EXISTS idx_orders_status ON orders(status)",
    "CREATE INDEX IF NOT EXISTS idx_orders_code ON orders(order_code)",
    "CREATE INDEX IF NOT EXISTS idx_orders_created ON orders(created_at)",
    "CREATE INDEX IF NOT EXISTS idx_order_items_order ON order_items(order_id)",
    "CREATE INDEX IF NOT EXISTS idx_reviews_vendor ON reviews(vendor_id)",
    "CREATE INDEX IF NOT EXISTS idx_reviews_student ON reviews(student_id)",
    "CREATE INDEX IF NOT EXISTS idx_reviews_order ON reviews(order_id)",
    "CREATE INDEX IF NOT EXISTS idx_notifications_user ON notifications(user_id, is_read)",
    "CREATE INDEX IF NOT EXISTS idx_carts_student ON carts(student_id)",
    "CREATE INDEX IF NOT EXISTS idx_cart_items_cart ON cart_items(cart_id)",
    "CREATE INDEX IF NOT EXISTS idx_achievements_student ON achievements(student_id)",
    "CREATE INDEX IF NOT EXISTS idx_favorites_student ON favorites(student_id)",
    "CREATE INDEX IF NOT EXISTS idx_disputes_order ON disputes(order_id)",
    "CREATE INDEX IF NOT EXISTS idx_audit_logs_user ON audit_logs(user_id)",
    "CREATE INDEX IF NOT EXISTS idx_audit_logs_created ON audit_logs(created_at)",
    "CREATE INDEX IF NOT EXISTS idx_reports_status ON reports(status)",
    "CREATE INDEX IF NOT EXISTS idx_sessions_expired ON sessions(expired)",
  ];

  indexes.forEach((sql) => db.exec(sql));
  console.log(`[DB] ✓ ${indexes.length} indexes created`);

  // ============================================================
  // SEED DEFAULT DATA
  // ============================================================
  console.log("[DB] Seeding default data...");

  // --- Default Categories ---
  const catCount = db.prepare("SELECT COUNT(*) as count FROM categories").get();
  if (catCount.count === 0) {
    const insertCat = db.prepare(
      "INSERT INTO categories (name, icon, display_order) VALUES (?, ?, ?)",
    );
    const defaultCategories = [
      ["Food", "fas fa-utensils", 1],
      ["Beverages", "fas fa-mug-hot", 2],
      ["Snacks", "fas fa-cookie-bite", 3],
      ["Desserts", "fas fa-ice-cream", 4],
      ["Breakfast", "fas fa-egg", 5],
      ["Local Dishes", "fas fa-drumstick-bite", 6],
      ["Salads", "fas fa-leaf", 7],
      ["Combo Meals", "fas fa-hamburger", 8],
    ];
    const insertMany = db.transaction((cats) => {
      for (const c of cats) insertCat.run(c[0], c[1], c[2]);
    });
    insertMany(defaultCategories);
    console.log(`[DB] ✓ Seeded ${defaultCategories.length} categories`);
  }

  // --- Default Platform Settings ---
  const setCount = db
    .prepare("SELECT COUNT(*) as count FROM platform_settings")
    .get();
  if (setCount.count === 0) {
    const insertSetting = db.prepare(
      "INSERT INTO platform_settings (setting_key, setting_value) VALUES (?, ?)",
    );
    const defaults = [
      ["platform_name", "UniFood"],
      ["tagline", "Food for students, by students"],
      ["contact_email", "support@unifood.edu"],
      ["contact_phone", "+233 XX XXX XXXX"],
      ["physical_address", "Student Affairs Building, Level 2"],
      ["primary_color", "#e74c3c"],
      ["secondary_color", "#2c3e50"],
      ["footer_text", "© 2024 UniFood. All rights reserved."],
      ["maintenance_mode", "false"],
      ["maintenance_message", "We are upgrading! Back soon 🍔"],
      ["timezone", "Africa/Accra"],
      ["currency_symbol", "GH₵"],
      ["currency_code", "GHS"],
      ["max_order_items", "20"],
      ["preorder_min_minutes", "15"],
      ["order_cutoff_minutes", "30"],
      ["terms_version", "1.0"],
      ["facebook_url", ""],
      ["instagram_url", ""],
      ["twitter_url", ""],
    ];
    const insertMany = db.transaction((settings) => {
      for (const s of settings) insertSetting.run(s[0], s[1]);
    });
    insertMany(defaults);
    console.log(`[DB] ✓ Seeded ${defaults.length} platform settings`);
  }

  // --- Default Operating Hours (Mon=1 through Sun=0) ---
  const hoursCount = db
    .prepare("SELECT COUNT(*) as count FROM operating_hours")
    .get();
  if (hoursCount.count === 0) {
    const insertHours = db.prepare(
      "INSERT INTO operating_hours (day_of_week, is_open, open_time, close_time, order_cutoff_minutes) VALUES (?, ?, ?, ?, ?)",
    );
    const insertMany = db.transaction(() => {
      for (let day = 0; day <= 6; day++) {
        insertHours.run(day, 1, "07:00", "22:00", 30);
      }
    });
    insertMany();
    console.log("[DB] ✓ Seeded operating hours (Mon-Sun)");
  }

  // --- Default Admin Account ---
  const adminCount = db
    .prepare("SELECT COUNT(*) as count FROM users WHERE role = 'admin'")
    .get();
  if (adminCount.count === 0) {
    const bcrypt = require("bcrypt");
    const { v4: uuidv4 } = require("uuid");
    const hashedPassword = bcrypt.hashSync(
      "Admin@123456",
      parseInt(process.env.BCRYPT_ROUNDS) || 12,
    );
    db.prepare(
      `
            INSERT INTO users (unique_id, email, password_hash, role, first_name, last_name, phone, is_active, terms_version, terms_agreed_at)
            VALUES (?, ?, ?, 'admin', 'System', 'Administrator', '+233000000000', 1, '1.0', datetime('now'))
        `,
    ).run(uuidv4(), "admin@unifood.edu", hashedPassword);
    console.log("[DB] ✓ Default admin created");
    console.log("[DB]   Email:    admin@unifood.edu");
    console.log("[DB]   Password: Admin@123456");
    console.log("[DB]   ⚠️  CHANGE THIS PASSWORD IMMEDIATELY IN PRODUCTION");
  }

  console.log("[DB] ──────────────────────────────────────");
  console.log("[DB] ✅ Database initialization complete!");
  console.log("[DB] ──────────────────────────────────────");
}

// ============================================================
// HELPER: Create notification (used throughout the app)
// ============================================================
function createNotification(
  userId,
  title,
  message,
  type = "info",
  referenceId = null,
  referenceType = null,
) {
  try {
    db.prepare(
      `
            INSERT INTO notifications (user_id, title, message, type, reference_id, reference_type)
            VALUES (?, ?, ?, ?, ?, ?)
        `,
    ).run(userId, title, message, type, referenceId, referenceType);
    console.log(`[NOTIFY] Created notification for user ${userId}: ${title}`);
  } catch (err) {
    console.error(`[NOTIFY] Error creating notification: ${err.message}`);
  }
}

// ============================================================
// HELPER: Create audit log entry
// ============================================================
function createAuditLog(
  userId,
  action,
  entityType = null,
  entityId = null,
  oldValue = null,
  newValue = null,
  ipAddress = null,
) {
  try {
    db.prepare(
      `
            INSERT INTO audit_logs (user_id, action, entity_type, entity_id, old_value, new_value, ip_address)
            VALUES (?, ?, ?, ?, ?, ?, ?)
        `,
    ).run(userId, action, entityType, entityId, oldValue, newValue, ipAddress);
    console.log(`[AUDIT] ${action} by user ${userId}`);
  } catch (err) {
    console.error(`[AUDIT] Error creating audit log: ${err.message}`);
  }
}

// ============================================================
// HELPER: Generate unique order code (e.g., UF-A3X9K2)
// ============================================================
function generateOrderCode() {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // No I,O,0,1 to avoid confusion
  let code = "UF-";
  for (let i = 0; i < 6; i++) {
    code += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  // Verify uniqueness
  const existing = db
    .prepare("SELECT id FROM orders WHERE order_code = ?")
    .get(code);
  if (existing) return generateOrderCode(); // Recursive retry (extremely rare collision)
  return code;
}

module.exports = {
  db,
  initializeDatabase,
  createNotification,
  createAuditLog,
  generateOrderCode,
};
