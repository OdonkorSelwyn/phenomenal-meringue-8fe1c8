// server.js
// Main application entry point

require("dotenv").config();
const express = require("express");
const helmet = require("helmet");
const path = require("path");
const session = require("express-session");

console.log("========================================");
console.log("  UniFood Platform Starting...");
console.log(`  Environment: ${process.env.NODE_ENV}`);
console.log(`  Port: ${process.env.PORT || 3000}`);
console.log("========================================");

// Import configs
const sessionConfig = require("./config/session");
const { apiLimiter } = require("./middleware/rateLimiter");

// Import routes
const authRoutes = require("./routes/auth");
const buyerRoutes = require("./routes/buyer");
const vendorRoutes = require("./routes/vendor");
const adminRoutes = require("./routes/admin");

const app = express();

// ============================================================
// SECURITY MIDDLEWARE
// ============================================================
app.use(
  helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: [
          "'self'",
          "'unsafe-inline'", // needed for inline scripts
          "https://cdnjs.cloudflare.com", // Font Awesome
          "https://cdn.jsdelivr.net", // Chart.js
        ],
        styleSrc: [
          "'self'",
          "'unsafe-inline'",
          "https://cdnjs.cloudflare.com",
          "https://fonts.googleapis.com",
        ],
        fontSrc: [
          "'self'",
          "https://fonts.gstatic.com",
          "https://cdnjs.cloudflare.com",
        ],
        imgSrc: ["'self'", "data:", "blob:"],
        connectSrc: ["'self'"],
      },
    },
    hsts: {
      maxAge: 31536000, // 1 year
      includeSubDomains: true,
      preload: true,
    },
  }),
);

console.log("[Server] ✅ Helmet security headers configured");

// ============================================================
// BODY PARSING MIDDLEWARE
// ============================================================
app.use(express.json({ limit: "10mb" }));
app.use(express.urlencoded({ extended: true, limit: "10mb" }));
console.log("[Server] ✅ Body parsers configured");

// ============================================================
// SESSION MIDDLEWARE
// ============================================================
app.use(session(sessionConfig));
console.log("[Server] ✅ Session middleware configured");

// ============================================================
// STATIC FILES
// ============================================================
app.use(
  express.static(path.join(__dirname, "public"), {
    maxAge: process.env.NODE_ENV === "production" ? "1d" : 0,
  }),
);
console.log("[Server] ✅ Static files configured");

// ============================================================
// RATE LIMITING
// ============================================================
app.use("/api/", apiLimiter);
console.log("[Server] ✅ API rate limiting applied");

// ============================================================
// REQUEST LOGGING (Development)
// ============================================================
if (process.env.NODE_ENV === "development") {
  app.use((req, res, next) => {
    console.log(`[Request] ${req.method} ${req.originalUrl} - IP: ${req.ip}`);
    next();
  });
}

// ============================================================
// API ROUTES
// ============================================================
app.use("/api/auth", authRoutes);
app.use("/api/buyer", buyerRoutes);
app.use("/api/vendor", vendorRoutes);
app.use("/api/admin", adminRoutes);

console.log("[Server] ✅ API routes registered");

// ============================================================
// PAGE ROUTES (serve HTML files)
// ============================================================

// Landing page
app.get("/", (req, res) => {
  console.log("[Route] Landing page requested");
  res.sendFile(path.join(__dirname, "public", "index.html"));
});

// Auth pages
app.get("/login", (req, res) => {
  res.sendFile(path.join(__dirname, "public", "auth", "login.html"));
});
app.get("/signup", (req, res) => {
  res.sendFile(path.join(__dirname, "public", "auth", "signup.html"));
});

// Shared pages
app.get("/terms", (req, res) => {
  res.sendFile(path.join(__dirname, "public", "shared", "terms.html"));
});
app.get("/privacy", (req, res) => {
  res.sendFile(path.join(__dirname, "public", "shared", "privacy.html"));
});

// ============================================================
// SESSION CHECK API
// (frontend checks this to verify session is still valid)
// ============================================================
app.get("/api/session", (req, res) => {
  if (req.session && req.session.userId) {
    console.log(
      `[Session] Valid session for: ${req.session.userId} (${req.session.role})`,
    );
    return res.json({
      success: true,
      user: {
        id: req.session.userId,
        role: req.session.role,
        name: req.session.name,
        isApproved: req.session.isApproved || false,
      },
    });
  }
  return res.json({ success: false, message: "No active session" });
});

// ============================================================
// 404 HANDLER
// ============================================================
app.use((req, res) => {
  console.log(`[404] Not found: ${req.originalUrl}`);
  if (req.originalUrl.startsWith("/api/")) {
    return res.status(404).json({
      success: false,
      message: "API endpoint not found",
    });
  }
  res.status(404).sendFile(path.join(__dirname, "public", "index.html"));
});

// ============================================================
// GLOBAL ERROR HANDLER
// ============================================================
app.use((err, req, res, next) => {
  console.error("[Error] ❌ Unhandled error:", err.message);
  console.error("[Error] Stack:", err.stack);

  if (req.originalUrl.startsWith("/api/")) {
    return res.status(500).json({
      success: false,
      message:
        process.env.NODE_ENV === "development"
          ? err.message
          : "An internal server error occurred",
    });
  }

  res.status(500).send("Internal Server Error");
});

// ============================================================
// START SERVER
// ============================================================
const PORT = parseInt(process.env.PORT) || 3000;

app.listen(PORT, () => {
  console.log("========================================");
  console.log(`  ✅ UniFood Server Running`);
  console.log(`  🌐 URL: http://localhost:${PORT}`);
  console.log(`  📦 Environment: ${process.env.NODE_ENV}`);
  console.log("========================================");
});

// Handle unhandled promise rejections
process.on("unhandledRejection", (reason, promise) => {
  console.error("[Process] ❌ Unhandled Rejection at:", promise);
  console.error("[Process] Reason:", reason);
});

// Handle uncaught exceptions
process.on("uncaughtException", (error) => {
  console.error("[Process] ❌ Uncaught Exception:", error.message);
  process.exit(1);
});

module.exports = app;
