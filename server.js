// server.js
// ============================================================
// UNIFOOD — University Food Ordering Platform
// Main Server Entry Point
// ============================================================

require("dotenv").config();
const express = require("express");
const session = require("express-session");
const helmet = require("helmet");
const rateLimit = require("express-rate-limit");
const path = require("path");
const fs = require("fs");
const { db, initializeDatabase } = require("./database/init");

const app = express();
const PORT = process.env.PORT || 3000;

// ============================================================
// 1. DIRECTORY SETUP — Ensure upload folders exist
// ============================================================
const requiredDirs = [
  "uploads",
  "uploads/profiles",
  "uploads/items",
  "uploads/documents",
];
requiredDirs.forEach((dir) => {
  const fullPath = path.join(__dirname, dir);
  if (!fs.existsSync(fullPath)) {
    fs.mkdirSync(fullPath, { recursive: true });
    console.log(`[SETUP] Created directory: ${dir}`);
  }
});

// ============================================================
// 2. DATABASE INITIALIZATION
// ============================================================
initializeDatabase();

// ============================================================
// 3. SECURITY MIDDLEWARE (Helmet + HSTS)
// ============================================================
app.use(
  helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: [
          "'self'",
          "'unsafe-inline'",
          "https://cdn.jsdelivr.net",
          "https://cdnjs.cloudflare.com",
          "https://cdn.canvasjs.com",
        ],
        scriptSrcAttr: ["'unsafe-inline'"],
        styleSrc: [
          "'self'",
          "'unsafe-inline'",
          "https://cdn.jsdelivr.net",
          "https://cdnjs.cloudflare.com",
          "https://fonts.googleapis.com",
        ],
        fontSrc: [
          "'self'",
          "https://fonts.gstatic.com",
          "https://cdnjs.cloudflare.com",
        ],
        imgSrc: ["'self'", "data:", "blob:"],
        connectSrc: ["'self'", "https://cdn.jsdelivr.net"],
      },
    },
    hsts: {
      maxAge: 31536000,
      includeSubDomains: true,
      preload: true,
    },
    referrerPolicy: { policy: "strict-origin-when-cross-origin" },
  }),
);
// ============================================================
// 4. BODY PARSERS
// ============================================================
app.use(express.json({ limit: "10mb" }));
app.use(express.urlencoded({ extended: true, limit: "10mb" }));

// ============================================================
// 5. CUSTOM SESSION STORE (using better-sqlite3)
// ============================================================
const Store = session.Store;

class SQLiteSessionStore extends Store {
  constructor(database, options = {}) {
    super(options);
    this.db = database;
    this.ttl = options.ttl || 86400; // 24 hours default
    console.log("[SESSION] SQLite session store initialized");
    // Clean expired sessions on startup
    this._cleanup();
    // Periodic cleanup every 15 minutes
    this._cleanupInterval = setInterval(() => this._cleanup(), 15 * 60 * 1000);
  }

  _cleanup() {
    try {
      const result = this.db
        .prepare("DELETE FROM sessions WHERE expired < ?")
        .run(Date.now());
      if (result.changes > 0) {
        console.log(`[SESSION] Cleaned up ${result.changes} expired sessions`);
      }
    } catch (err) {
      console.error("[SESSION] Cleanup error:", err.message);
    }
  }

  get(sid, callback) {
    try {
      const row = this.db
        .prepare("SELECT sess FROM sessions WHERE sid = ? AND expired >= ?")
        .get(sid, Date.now());
      if (row) {
        const sess = JSON.parse(row.sess);
        callback(null, sess);
      } else {
        callback(null, null);
      }
    } catch (err) {
      console.error("[SESSION] Get error:", err.message);
      callback(err);
    }
  }

  set(sid, sess, callback) {
    try {
      const maxAge =
        sess.cookie && sess.cookie.maxAge
          ? sess.cookie.maxAge
          : this.ttl * 1000;
      const expired = Date.now() + maxAge;
      this.db
        .prepare(
          "INSERT OR REPLACE INTO sessions (sid, sess, expired) VALUES (?, ?, ?)",
        )
        .run(sid, JSON.stringify(sess), expired);
      callback(null);
    } catch (err) {
      console.error("[SESSION] Set error:", err.message);
      callback(err);
    }
  }

  destroy(sid, callback) {
    try {
      this.db.prepare("DELETE FROM sessions WHERE sid = ?").run(sid);
      callback(null);
    } catch (err) {
      console.error("[SESSION] Destroy error:", err.message);
      callback(err);
    }
  }

  touch(sid, sess, callback) {
    try {
      const maxAge =
        sess.cookie && sess.cookie.maxAge
          ? sess.cookie.maxAge
          : this.ttl * 1000;
      const expired = Date.now() + maxAge;
      this.db
        .prepare("UPDATE sessions SET expired = ? WHERE sid = ?")
        .run(expired, sid);
      callback(null);
    } catch (err) {
      console.error("[SESSION] Touch error:", err.message);
      callback(err);
    }
  }
}

// ============================================================
// 6. SESSION CONFIGURATION (HttpOnly, Secure, SameSite)
// ============================================================
app.use(
  session({
    store: new SQLiteSessionStore(db),
    secret: process.env.SESSION_SECRET || "CHANGE-THIS-IN-PRODUCTION-please",
    resave: false,
    saveUninitialized: false,
    name: "unifood.sid", // Custom cookie name (hides Express)
    cookie: {
      httpOnly: true, // JS cannot access cookie
      secure: process.env.NODE_ENV === "production", // HTTPS only in prod
      sameSite: "lax", // CSRF protection (lax allows top-level navigations)
      maxAge: 24 * 60 * 60 * 1000, // 24 hours
      path: "/",
    },
  }),
);
console.log("[SERVER] ✓ Session middleware configured");

// ============================================================
// 7. STATIC FILES
// ============================================================
app.use(express.static(path.join(__dirname, "public")));
app.use("/uploads", express.static(path.join(__dirname, "uploads")));
console.log("[SERVER] ✓ Static file serving configured");

// ============================================================
// 8. RATE LIMITING
// ============================================================
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15-minute window
  max: 10, // 10 attempts per window
  message: {
    error:
      "Too many authentication attempts. Please try again after 15 minutes.",
  },
  standardHeaders: true,
  legacyHeaders: false,
  handler: (req, res) => {
    console.log(`[RATE-LIMIT] Auth limit exceeded for IP: ${req.ip}`);
    res.status(429).json({
      error:
        "Too many authentication attempts. Please try again after 15 minutes.",
    });
  },
});

const generalLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 200,
  standardHeaders: true,
  legacyHeaders: false,
});

app.use("/api/", generalLimiter);
app.use("/api/auth/login", authLimiter);
app.use("/api/auth/signup", authLimiter);
console.log("[SERVER] ✓ Rate limiting configured");

// ============================================================
// 9. FILE UPLOAD CONFIGURATION (Multer)
// ============================================================
const multer = require("multer");

const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    let uploadDir = path.join(__dirname, "uploads");
    if (file.fieldname === "profile_image" || file.fieldname === "logo") {
      uploadDir = path.join(uploadDir, "profiles");
    } else if (file.fieldname === "item_image") {
      uploadDir = path.join(uploadDir, "items");
    } else if (file.fieldname === "id_document") {
      uploadDir = path.join(uploadDir, "documents");
    }
    console.log(
      `[UPLOAD] Destination: ${uploadDir} for field: ${file.fieldname}`,
    );
    cb(null, uploadDir);
  },
  filename: (req, file, cb) => {
    const uniqueSuffix = Date.now() + "-" + Math.round(Math.random() * 1e9);
    const filename =
      uniqueSuffix + path.extname(file.originalname).toLowerCase();
    console.log(`[UPLOAD] Generated filename: ${filename}`);
    cb(null, filename);
  },
});

const fileFilter = (req, file, cb) => {
  const allowedImageTypes = ["image/jpeg", "image/png", "image/webp"];
  const allowedDocTypes = [...allowedImageTypes, "application/pdf"];

  const allowed =
    file.fieldname === "id_document" ? allowedDocTypes : allowedImageTypes;

  if (allowed.includes(file.mimetype)) {
    console.log(`[UPLOAD] Accepted: ${file.originalname} (${file.mimetype})`);
    cb(null, true);
  } else {
    console.log(`[UPLOAD] Rejected: ${file.originalname} (${file.mimetype})`);
    cb(
      new Error(
        `Invalid file type: ${file.mimetype}. Allowed: JPEG, PNG, WebP${file.fieldname === "id_document" ? ", PDF" : ""}`,
      ),
      false,
    );
  }
};

const upload = multer({
  storage,
  fileFilter,
  limits: {
    fileSize: parseInt(process.env.MAX_FILE_SIZE) || 5 * 1024 * 1024, // 5MB
  },
});

// Make upload middleware available to route files
app.locals.upload = upload;
console.log("[SERVER] ✓ File upload middleware configured");

// ============================================================
// 10. REQUEST LOGGING MIDDLEWARE
// ============================================================
app.use((req, res, next) => {
  const start = Date.now();
  const timestamp = new Date().toISOString();

  // Log request
  console.log(`[REQ] ${timestamp} | ${req.method} ${req.url} | IP: ${req.ip}`);

  // Log response on finish
  res.on("finish", () => {
    const duration = Date.now() - start;
    const statusColor = res.statusCode >= 400 ? "\x1b[31m" : "\x1b[32m"; // Red for errors, green for success
    console.log(
      `[RES] ${statusColor}${res.statusCode}\x1b[0m | ${req.method} ${req.url} | ${duration}ms`,
    );
  });

  next();
});

// ============================================================
// 11. MAINTENANCE MODE CHECK
// ============================================================
app.use((req, res, next) => {
  // Skip for: admin routes, static files, auth routes, and the maintenance page itself
  const skipPaths = [
    "/api/admin",
    "/api/auth",
    "/css",
    "/js",
    "/images",
    "/uploads",
    "/pages/maintenance.html",
  ];
  if (skipPaths.some((p) => req.url.startsWith(p))) {
    return next();
  }

  try {
    const maintenance = db
      .prepare(
        "SELECT setting_value FROM platform_settings WHERE setting_key = 'maintenance_mode'",
      )
      .get();
    if (maintenance && maintenance.setting_value === "true") {
      // Allow admins through
      if (req.session && req.session.role === "admin") {
        return next();
      }

      console.log(`[MAINTENANCE] Blocked request: ${req.method} ${req.url}`);

      if (req.url.startsWith("/api/")) {
        const msg = db
          .prepare(
            "SELECT setting_value FROM platform_settings WHERE setting_key = 'maintenance_message'",
          )
          .get();
        return res.status(503).json({
          error: "Platform under maintenance",
          message: msg ? msg.setting_value : "We'll be back soon!",
        });
      }
      return res.sendFile(
        path.join(__dirname, "public", "pages", "maintenance.html"),
      );
    }
  } catch (err) {
    console.error("[MAINTENANCE] Check error:", err.message);
  }
  next();
});

// ============================================================
// 12. API ROUTES
// ============================================================
console.log("[SERVER] Loading routes...");

app.use("/api/auth", require("./routes/auth"));
console.log("[SERVER] ✓ Route: /api/auth");

app.use("/api/student", require("./routes/student"));
console.log("[SERVER] ✓ Route: /api/student");

app.use("/api/vendor", require("./routes/vendor"));
console.log("[SERVER] ✓ Route: /api/vendor");

app.use("/api/admin", require("./routes/admin"));
console.log("[SERVER] ✓ Route: /api/admin");

app.use("/api/notifications", require("./routes/notifications"));
console.log("[SERVER] ✓ Route: /api/notifications");

// ============================================================
// 13. PAGE ROUTES — Serve HTML pages
// ============================================================

// Landing page
app.get("/", (req, res) => {
  console.log("[PAGE] Serving landing page");
  res.sendFile(path.join(__dirname, "public", "pages", "index.html"));
});

// Auth pages
app.get("/login", (req, res) => {
  if (req.session && req.session.userId) {
    console.log("[PAGE] User already logged in, redirecting to dashboard");
    return res.redirect(`/dashboard/${req.session.role}`);
  }
  res.sendFile(path.join(__dirname, "public", "pages", "login.html"));
});

app.get("/signup/student", (req, res) => {
  res.sendFile(path.join(__dirname, "public", "pages", "signup-student.html"));
});

app.get("/signup/vendor", (req, res) => {
  res.sendFile(path.join(__dirname, "public", "pages", "signup-vendor.html"));
});

// Legal pages
app.get("/terms", (req, res) => {
  res.sendFile(path.join(__dirname, "public", "pages", "terms.html"));
});

app.get("/privacy", (req, res) => {
  res.sendFile(path.join(__dirname, "public", "pages", "privacy.html"));
});

// Protected dashboard pages
app.get("/dashboard/student", (req, res) => {
  if (!req.session || !req.session.userId || req.session.role !== "student") {
    console.log("[PAGE] Unauthorized access to student dashboard");
    return res.redirect("/login");
  }
  res.sendFile(
    path.join(__dirname, "public", "pages", "student-dashboard.html"),
  );
});

app.get("/dashboard/vendor", (req, res) => {
  if (!req.session || !req.session.userId || req.session.role !== "vendor") {
    console.log("[PAGE] Unauthorized access to vendor dashboard");
    return res.redirect("/login");
  }
  res.sendFile(
    path.join(__dirname, "public", "pages", "vendor-dashboard.html"),
  );
});

app.get("/dashboard/admin", (req, res) => {
  if (!req.session || !req.session.userId || req.session.role !== "admin") {
    console.log("[PAGE] Unauthorized access to admin dashboard");
    return res.redirect("/login");
  }
  res.sendFile(path.join(__dirname, "public", "pages", "admin-dashboard.html"));
});

// Checkout page (student only)
app.get("/checkout", (req, res) => {
  if (!req.session || !req.session.userId || req.session.role !== "student") {
    return res.redirect("/login");
  }
  res.sendFile(path.join(__dirname, "public", "pages", "checkout.html"));
});

// ============================================================
// 14. 404 HANDLER
// ============================================================
app.use((req, res) => {
  console.log(`[404] Not Found: ${req.method} ${req.url}`);
  if (req.url.startsWith("/api/")) {
    return res.status(404).json({ error: "Endpoint not found" });
  }
  res
    .status(404)
    .sendFile(path.join(__dirname, "public", "pages", "index.html"));
});

// ============================================================
// 15. ERROR HANDLER
// ============================================================
app.use((err, req, res, next) => {
  console.error("╔══════════════════════════════════════╗");
  console.error("║          SERVER ERROR                ║");
  console.error("╚══════════════════════════════════════╝");
  console.error(`[ERROR] ${err.message}`);
  console.error(`[ERROR] Stack: ${err.stack}`);

  // Multer file upload errors
  if (err instanceof multer.MulterError) {
    if (err.code === "LIMIT_FILE_SIZE") {
      return res.status(400).json({
        error: "File too large. Maximum size is 5MB.",
        code: "FILE_TOO_LARGE",
      });
    }
    return res.status(400).json({ error: err.message });
  }

  // Custom file filter errors
  if (err.message && err.message.includes("Invalid file type")) {
    return res.status(400).json({ error: err.message });
  }

  // Generic error
  res.status(err.status || 500).json({
    error:
      process.env.NODE_ENV === "production"
        ? "Something went wrong. Please try again later."
        : err.message,
  });
});

// ============================================================
// 16. START SERVER
// ============================================================
app.listen(PORT, () => {
  console.log("");
  console.log("╔══════════════════════════════════════════════════╗");
  console.log("║                                                  ║");
  console.log("║     🍔  UniFood Server Started!  🍔             ║");
  console.log("║                                                  ║");
  console.log(`║     Local:   http://localhost:${PORT}               ║`);
  console.log(
    `║     Mode:    ${(process.env.NODE_ENV || "development").padEnd(20)}         ║`,
  );
  console.log("║                                                  ║");
  console.log("║     Admin:   admin@unifood.edu                   ║");
  console.log("║     Pass:    Admin@123456                        ║");
  console.log("║                                                  ║");
  console.log("╚══════════════════════════════════════════════════╝");
  console.log("");
});

module.exports = app;
