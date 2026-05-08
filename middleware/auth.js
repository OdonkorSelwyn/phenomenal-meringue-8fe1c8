// middleware/auth.js
// ============================================================
// AUTHENTICATION & AUTHORIZATION MIDDLEWARE
// ============================================================

const { db } = require("../database/init");

/**
 * requireAuth — Verifies user is logged in with a valid session
 */
function requireAuth(req, res, next) {
  console.log("[AUTH] Checking authentication...");

  if (!req.session || !req.session.userId) {
    console.log("[AUTH] ✗ No valid session found");
    if (req.url.startsWith("/api/") || req.xhr) {
      return res
        .status(401)
        .json({ error: "Authentication required. Please log in." });
    }
    return res.redirect("/login");
  }

  // Fetch fresh user data from DB (ensures account is still active)
  const user = db
    .prepare(
      "SELECT id, unique_id, email, role, first_name, last_name, phone, profile_image, is_active, created_at FROM users WHERE id = ?",
    )
    .get(req.session.userId);

  if (!user) {
    console.log(`[AUTH] ✗ User ID ${req.session.userId} not found in database`);
    req.session.destroy(() => {});
    if (req.url.startsWith("/api/")) {
      return res
        .status(401)
        .json({ error: "Account not found. Please log in again." });
    }
    return res.redirect("/login");
  }

  if (!user.is_active) {
    console.log(`[AUTH] ✗ User ${user.email} account is deactivated`);
    req.session.destroy(() => {});
    if (req.url.startsWith("/api/")) {
      return res
        .status(403)
        .json({ error: "Your account has been deactivated. Contact support." });
    }
    return res.redirect("/login");
  }

  // Attach user to request
  req.user = user;
  console.log(`[AUTH] ✓ Authenticated: ${user.email} (${user.role})`);
  next();
}

/**
 * requireRole — Checks if authenticated user has one of the allowed roles
 * Usage: requireRole('student'), requireRole('vendor', 'admin')
 */
function requireRole(...roles) {
  return (req, res, next) => {
    console.log(
      `[AUTH] Checking role: need [${roles.join(", ")}], have [${req.user ? req.user.role : "none"}]`,
    );

    if (!req.user) {
      return res.status(401).json({ error: "Authentication required." });
    }

    if (!roles.includes(req.user.role)) {
      console.log(
        `[AUTH] ✗ Role mismatch: ${req.user.role} not in [${roles.join(", ")}]`,
      );
      return res
        .status(403)
        .json({ error: "You do not have permission to access this resource." });
    }

    console.log(`[AUTH] ✓ Role verified: ${req.user.role}`);
    next();
  };
}

/**
 * requireApprovedVendor — Ensures vendor is approved and loads vendor profile
 * Must be used AFTER requireAuth and requireRole('vendor')
 */
function requireApprovedVendor(req, res, next) {
  console.log("[AUTH] Checking vendor approval status...");

  if (!req.user || req.user.role !== "vendor") {
    return res.status(403).json({ error: "Vendor access required." });
  }

  const vendor = db
    .prepare("SELECT * FROM vendors WHERE user_id = ?")
    .get(req.user.id);

  if (!vendor) {
    console.log(`[AUTH] ✗ No vendor profile found for user ${req.user.id}`);
    return res
      .status(404)
      .json({ error: "Vendor profile not found. Please contact support." });
  }

  if (vendor.approval_status === "pending") {
    console.log(`[AUTH] ✗ Vendor ${vendor.business_name} is pending approval`);
    return res.status(403).json({
      error:
        "Your vendor account is pending approval. You will be notified once approved.",
      status: "pending",
    });
  }

  if (vendor.approval_status === "rejected") {
    console.log(`[AUTH] ✗ Vendor ${vendor.business_name} was rejected`);
    return res.status(403).json({
      error: "Your vendor application was rejected.",
      reason: vendor.rejection_reason || "No reason provided.",
      status: "rejected",
    });
  }

  // Attach vendor profile to request
  req.vendor = vendor;
  console.log(`[AUTH] ✓ Approved vendor: ${vendor.business_name}`);
  next();
}

/**
 * optionalAuth — Attaches user to request if logged in, but doesn't block
 * Useful for pages that show different content based on login state
 */
function optionalAuth(req, res, next) {
  if (req.session && req.session.userId) {
    const user = db
      .prepare(
        "SELECT id, unique_id, email, role, first_name, last_name, profile_image, is_active FROM users WHERE id = ? AND is_active = 1",
      )
      .get(req.session.userId);
    if (user) {
      req.user = user;
      console.log(`[AUTH] Optional auth: ${user.email}`);
    }
  }
  next();
}

module.exports = {
  requireAuth,
  requireRole,
  requireApprovedVendor,
  optionalAuth,
};
