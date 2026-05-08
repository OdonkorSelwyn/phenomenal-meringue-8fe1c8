// routes/auth.js
// ============================================================
// AUTHENTICATION ROUTES
// Student Signup, Vendor Signup, Login, Logout, Session Check,
// Password Change
// ============================================================

const express = require("express");
const router = express.Router();
const bcrypt = require("bcrypt");
const { v4: uuidv4 } = require("uuid");
const path = require("path");
const fs = require("fs");
const { db, createNotification, createAuditLog } = require("../database/init");
const { requireAuth } = require("../middleware/auth");
const {
  validateEmail,
  validatePhone,
  validateName,
  validateBusinessName,
  validatePassword,
  sanitizeInput,
} = require("../middleware/validation");

const BCRYPT_ROUNDS = parseInt(process.env.BCRYPT_ROUNDS) || 12;

console.log("[AUTH] Auth routes initializing...");
console.log(`[AUTH] Bcrypt rounds: ${BCRYPT_ROUNDS}`);

// ============================================================
// POST /api/auth/signup/student
// ============================================================
router.post("/signup/student", (req, res) => {
  console.log("[AUTH] ── Student Signup Request ──");
  console.log("[AUTH] Body keys:", Object.keys(req.body));

  try {
    const { first_name, last_name, phone, email, password, terms_agreed } =
      req.body;

    // ---- Validate all fields ----
    const errors = [];

    if (!first_name || !first_name.trim()) {
      errors.push("First name is required");
    } else if (!validateName(first_name)) {
      errors.push(
        "First name must contain only letters (no numbers or special characters)",
      );
    }

    if (!last_name || !last_name.trim()) {
      errors.push("Last name is required");
    } else if (!validateName(last_name)) {
      errors.push(
        "Last name must contain only letters (no numbers or special characters)",
      );
    }

    if (!phone || !phone.trim()) {
      errors.push("Phone number is required");
    } else if (!validatePhone(phone)) {
      errors.push("Please enter a valid phone number (10-15 digits)");
    }

    if (!email || !email.trim()) {
      errors.push("Email is required");
    } else if (!validateEmail(email)) {
      errors.push("Please enter a valid email address");
    }

    if (!password) {
      errors.push("Password is required");
    } else {
      const passwordCheck = validatePassword(password);
      if (!passwordCheck.valid) {
        errors.push(
          "Password must be at least 8 characters with uppercase, lowercase, number, and special character",
        );
      }
    }

    if (!terms_agreed) {
      errors.push("You must agree to the Terms of Service and Privacy Policy");
    }

    if (errors.length > 0) {
      console.log("[AUTH] Validation errors:", errors);
      return res.status(400).json({ error: errors[0], errors });
    }

    // ---- Check if email already exists ----
    const existing = db
      .prepare("SELECT id FROM users WHERE email = ?")
      .get(email.trim().toLowerCase());
    if (existing) {
      console.log(`[AUTH] Email already registered: ${email}`);
      return res.status(409).json({
        error: "An account with this email already exists. Please log in.",
      });
    }

    // ---- Hash password ----
    console.log(`[AUTH] Hashing password with ${BCRYPT_ROUNDS} rounds...`);
    const hashedPassword = bcrypt.hashSync(password, BCRYPT_ROUNDS);

    // ---- Generate unique ID ----
    const uniqueId = "STU-" + uuidv4().split("-")[0].toUpperCase();
    console.log(`[AUTH] Generated unique ID: ${uniqueId}`);

    // ---- Get terms version ----
    const termsRow = db
      .prepare(
        "SELECT setting_value FROM platform_settings WHERE setting_key = 'terms_version'",
      )
      .get();
    const termsVersion = termsRow ? termsRow.setting_value : "1.0";

    // ---- Insert user ----
    const result = db
      .prepare(
        `
            INSERT INTO users (unique_id, email, password_hash, role, first_name, last_name, phone, is_active, terms_version, terms_agreed_at)
            VALUES (?, ?, ?, 'student', ?, ?, ?, 1, ?, datetime('now'))
        `,
      )
      .run(
        uniqueId,
        sanitizeInput(email.trim().toLowerCase()),
        hashedPassword,
        sanitizeInput(first_name.trim()),
        sanitizeInput(last_name.trim()),
        sanitizeInput(phone.trim()),
        termsVersion,
      );

    console.log(
      `[AUTH] ✓ Student created: ID=${result.lastInsertRowid}, UID=${uniqueId}`,
    );

    // ---- Create welcome notification ----
    createNotification(
      result.lastInsertRowid,
      "Welcome to UniFood! 🍔",
      "Your account has been created successfully. Browse vendors and place your first order!",
      "info",
    );

    // ---- Audit log ----
    createAuditLog(
      result.lastInsertRowid,
      "Student account created",
      "user",
      result.lastInsertRowid,
      null,
      null,
      req.ip,
    );

    res.status(201).json({
      success: true,
      message: "Account created successfully! Please log in.",
      uniqueId: uniqueId,
    });
  } catch (err) {
    console.error("[AUTH] Student signup error:", err.message);
    console.error("[AUTH] Stack:", err.stack);
    res.status(500).json({ error: "Registration failed. Please try again." });
  }
});

// ============================================================
// POST /api/auth/signup/vendor
// ============================================================
router.post("/signup/vendor", (req, res) => {
  console.log("[AUTH] ── Vendor Signup Request ──");

  // Handle file upload via multer (set up in server.js)
  const upload = req.app.locals.upload;
  const uploadFields = upload.fields([
    { name: "logo", maxCount: 1 },
    { name: "id_document", maxCount: 1 },
  ]);

  uploadFields(req, res, (uploadErr) => {
    if (uploadErr) {
      console.error("[AUTH] File upload error:", uploadErr.message);
      return res.status(400).json({ error: uploadErr.message });
    }

    try {
      console.log("[AUTH] Body keys:", Object.keys(req.body));
      console.log("[AUTH] Files:", req.files ? Object.keys(req.files) : "none");

      const {
        business_name,
        contact_number,
        location,
        email,
        password,
        business_reg_number,
        terms_agreed,
      } = req.body;

      // ---- Validate all fields ----
      const errors = [];

      if (!business_name || !business_name.trim()) {
        errors.push("Business name is required");
      } else if (!validateBusinessName(business_name)) {
        errors.push("Business name contains invalid characters");
      }

      if (!contact_number || !contact_number.trim()) {
        errors.push("Contact number is required");
      } else if (!validatePhone(contact_number)) {
        errors.push("Please enter a valid contact number");
      }

      if (!location || !location.trim()) {
        errors.push("Campus location is required");
      }

      if (!email || !email.trim()) {
        errors.push("Email is required");
      } else if (!validateEmail(email)) {
        errors.push("Please enter a valid email address");
      }

      if (!password) {
        errors.push("Password is required");
      } else {
        const passwordCheck = validatePassword(password);
        if (!passwordCheck.valid) {
          errors.push(
            "Password must be at least 8 characters with uppercase, lowercase, number, and special character",
          );
        }
      }

      if (!terms_agreed) {
        errors.push(
          "You must agree to the Terms of Service and Privacy Policy",
        );
      }

      if (errors.length > 0) {
        console.log("[AUTH] Validation errors:", errors);
        // Clean up uploaded files if validation fails
        if (req.files) {
          Object.values(req.files)
            .flat()
            .forEach((file) => {
              try {
                fs.unlinkSync(file.path);
              } catch (e) {
                /* ignore */
              }
            });
        }
        return res.status(400).json({ error: errors[0], errors });
      }

      // ---- Check if email already exists ----
      const existing = db
        .prepare("SELECT id FROM users WHERE email = ?")
        .get(email.trim().toLowerCase());
      if (existing) {
        console.log(`[AUTH] Email already registered: ${email}`);
        if (req.files) {
          Object.values(req.files)
            .flat()
            .forEach((file) => {
              try {
                fs.unlinkSync(file.path);
              } catch (e) {
                /* ignore */
              }
            });
        }
        return res
          .status(409)
          .json({ error: "An account with this email already exists." });
      }

      // ---- Hash password ----
      console.log(`[AUTH] Hashing password with ${BCRYPT_ROUNDS} rounds...`);
      const hashedPassword = bcrypt.hashSync(password, BCRYPT_ROUNDS);

      // ---- Generate unique ID ----
      const uniqueId = "VEN-" + uuidv4().split("-")[0].toUpperCase();
      console.log(`[AUTH] Generated unique ID: ${uniqueId}`);

      // ---- Get terms version ----
      const termsRow = db
        .prepare(
          "SELECT setting_value FROM platform_settings WHERE setting_key = 'terms_version'",
        )
        .get();
      const termsVersion = termsRow ? termsRow.setting_value : "1.0";

      // ---- Process uploaded files ----
      let logoPath = null;
      let idDocPath = null;

      if (req.files && req.files.logo && req.files.logo[0]) {
        logoPath = "/uploads/profiles/" + req.files.logo[0].filename;
        console.log(`[AUTH] Logo uploaded: ${logoPath}`);
      }

      if (req.files && req.files.id_document && req.files.id_document[0]) {
        idDocPath = "/uploads/documents/" + req.files.id_document[0].filename;
        console.log(`[AUTH] ID document uploaded: ${idDocPath}`);
      }

      // ---- Use transaction for user + vendor creation ----
      const createVendor = db.transaction(() => {
        // Create user record
        const userResult = db
          .prepare(
            `
                    INSERT INTO users (unique_id, email, password_hash, role, first_name, last_name, phone, profile_image, is_active, terms_version, terms_agreed_at)
                    VALUES (?, ?, ?, 'vendor', ?, NULL, ?, ?, 1, ?, datetime('now'))
                `,
          )
          .run(
            uniqueId,
            sanitizeInput(email.trim().toLowerCase()),
            hashedPassword,
            sanitizeInput(business_name.trim()),
            sanitizeInput(contact_number.trim()),
            logoPath,
            termsVersion,
          );

        const userId = userResult.lastInsertRowid;
        console.log(`[AUTH] User record created: ID=${userId}`);

        // Create vendor profile
        const vendorResult = db
          .prepare(
            `
                    INSERT INTO vendors (user_id, business_name, contact_number, location, logo, business_reg_number, id_document, approval_status)
                    VALUES (?, ?, ?, ?, ?, ?, ?, 'pending')
                `,
          )
          .run(
            userId,
            sanitizeInput(business_name.trim()),
            sanitizeInput(contact_number.trim()),
            sanitizeInput(location.trim()),
            logoPath,
            business_reg_number
              ? sanitizeInput(business_reg_number.trim())
              : null,
            idDocPath,
          );

        console.log(
          `[AUTH] Vendor profile created: ID=${vendorResult.lastInsertRowid}`,
        );

        return { userId, vendorId: vendorResult.lastInsertRowid };
      });

      const { userId, vendorId } = createVendor();

      // ---- Create notifications ----
      createNotification(
        userId,
        "Application Received! 📋",
        "Your vendor application is under review. We will notify you once it is approved.",
        "vendor",
      );

      // Notify all admins about new vendor application
      const admins = db
        .prepare("SELECT id FROM users WHERE role = 'admin' AND is_active = 1")
        .all();
      admins.forEach((admin) => {
        createNotification(
          admin.id,
          "New Vendor Application 🏪",
          `${business_name} has applied to become a vendor. Review their application.`,
          "vendor",
          vendorId,
          "vendor",
        );
      });

      // ---- Audit log ----
      createAuditLog(
        userId,
        "Vendor account created (pending approval)",
        "vendor",
        vendorId,
        null,
        null,
        req.ip,
      );

      console.log(
        `[AUTH] ✓ Vendor signup complete: ${business_name} (${uniqueId})`,
      );

      res.status(201).json({
        success: true,
        message:
          "Vendor application submitted! Your account is pending approval. You will be notified once approved.",
        uniqueId: uniqueId,
      });
    } catch (err) {
      console.error("[AUTH] Vendor signup error:", err.message);
      console.error("[AUTH] Stack:", err.stack);
      // Clean up files on error
      if (req.files) {
        Object.values(req.files)
          .flat()
          .forEach((file) => {
            try {
              fs.unlinkSync(file.path);
            } catch (e) {
              /* ignore */
            }
          });
      }
      res.status(500).json({ error: "Registration failed. Please try again." });
    }
  });
});

// ============================================================
// POST /api/auth/login
// ============================================================
router.post("/login", (req, res) => {
  console.log("[AUTH] ── Login Request ──");

  try {
    const { email, password } = req.body;

    // ---- Basic validation ----
    if (!email || !password) {
      console.log("[AUTH] Missing email or password");
      return res
        .status(400)
        .json({ error: "Email and password are required." });
    }

    // ---- Find user ----
    const user = db
      .prepare(
        "SELECT id, unique_id, email, password_hash, role, first_name, last_name, phone, profile_image, is_active, created_at FROM users WHERE email = ?",
      )
      .get(email.trim().toLowerCase());

    if (!user) {
      console.log(`[AUTH] User not found: ${email}`);
      return res.status(401).json({ error: "Invalid email or password." });
    }

    // ---- Check if account is active ----
    if (!user.is_active) {
      console.log(`[AUTH] Account deactivated: ${email}`);
      return res.status(403).json({
        error: "Your account has been deactivated. Please contact support.",
      });
    }

    // ---- Verify password ----
    console.log("[AUTH] Verifying password...");
    const passwordMatch = bcrypt.compareSync(password, user.password_hash);

    if (!passwordMatch) {
      console.log(`[AUTH] Invalid password for: ${email}`);
      return res.status(401).json({ error: "Invalid email or password." });
    }

    console.log(`[AUTH] ✓ Password verified for: ${email}`);

    // ---- For vendors: check approval status ----
    let vendorData = null;
    if (user.role === "vendor") {
      vendorData = db
        .prepare("SELECT * FROM vendors WHERE user_id = ?")
        .get(user.id);

      if (!vendorData) {
        console.log(`[AUTH] No vendor profile for user: ${user.id}`);
        return res
          .status(500)
          .json({ error: "Vendor profile not found. Contact support." });
      }

      if (vendorData.approval_status === "pending") {
        console.log(`[AUTH] Vendor pending: ${vendorData.business_name}`);
        // Allow login but frontend will show pending state
      }

      if (vendorData.approval_status === "rejected") {
        console.log(`[AUTH] Vendor rejected: ${vendorData.business_name}`);
        return res.status(403).json({
          error: "Your vendor application was rejected.",
          reason: vendorData.rejection_reason || "No reason provided.",
          status: "rejected",
        });
      }
    }

    // ---- Create session ----
    req.session.userId = user.id;
    req.session.uniqueId = user.unique_id;
    req.session.role = user.role;
    req.session.email = user.email;

    console.log(`[AUTH] Session created: userId=${user.id}, role=${user.role}`);

    // ---- Update last login ----
    db.prepare(
      "UPDATE users SET last_login = datetime('now') WHERE id = ?",
    ).run(user.id);

    // ---- Build response ----
    const response = {
      success: true,
      message: "Login successful!",
      user: {
        id: user.id,
        uniqueId: user.unique_id,
        email: user.email,
        role: user.role,
        firstName: user.first_name,
        lastName: user.last_name,
        phone: user.phone,
        profileImage: user.profile_image,
        createdAt: user.created_at,
      },
    };

    // Add vendor-specific data
    if (vendorData) {
      response.vendor = {
        id: vendorData.id,
        businessName: vendorData.business_name,
        location: vendorData.location,
        logo: vendorData.logo,
        isVerified: vendorData.is_verified === 1,
        approvalStatus: vendorData.approval_status,
        ratingAvg: vendorData.rating_avg,
        isOpen: vendorData.is_open === 1,
      };
    }

    console.log(`[AUTH] ✓ Login successful: ${user.email} (${user.role})`);
    res.json(response);
  } catch (err) {
    console.error("[AUTH] Login error:", err.message);
    console.error("[AUTH] Stack:", err.stack);
    res.status(500).json({ error: "Login failed. Please try again." });
  }
});

// ============================================================
// POST /api/auth/logout
// ============================================================
router.post("/logout", (req, res) => {
  console.log("[AUTH] ── Logout Request ──");

  const userEmail = req.session ? req.session.email : "unknown";

  req.session.destroy((err) => {
    if (err) {
      console.error("[AUTH] Session destroy error:", err.message);
      return res.status(500).json({ error: "Logout failed." });
    }

    res.clearCookie("unifood.sid", {
      path: "/",
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
    });

    console.log(`[AUTH] ✓ Logged out: ${userEmail}`);
    res.json({ success: true, message: "Logged out successfully." });
  });
});

// ============================================================
// GET /api/auth/check — Check current session
// ============================================================
router.get("/check", (req, res) => {
  console.log("[AUTH] ── Session Check ──");

  if (!req.session || !req.session.userId) {
    console.log("[AUTH] No active session");
    return res.json({ authenticated: false });
  }

  const user = db
    .prepare(
      "SELECT id, unique_id, email, role, first_name, last_name, phone, profile_image, is_active, created_at FROM users WHERE id = ? AND is_active = 1",
    )
    .get(req.session.userId);

  if (!user) {
    console.log(`[AUTH] Session user not found: ${req.session.userId}`);
    return res.json({ authenticated: false });
  }

  let vendorData = null;
  if (user.role === "vendor") {
    vendorData = db
      .prepare("SELECT * FROM vendors WHERE user_id = ?")
      .get(user.id);
  }

  const response = {
    authenticated: true,
    user: {
      id: user.id,
      uniqueId: user.unique_id,
      email: user.email,
      role: user.role,
      firstName: user.first_name,
      lastName: user.last_name,
      phone: user.phone,
      profileImage: user.profile_image,
      createdAt: user.created_at,
    },
  };

  if (vendorData) {
    response.vendor = {
      id: vendorData.id,
      businessName: vendorData.business_name,
      location: vendorData.location,
      logo: vendorData.logo,
      isVerified: vendorData.is_verified === 1,
      approvalStatus: vendorData.approval_status,
      ratingAvg: vendorData.rating_avg,
      isOpen: vendorData.is_open === 1,
    };
  }

  console.log(`[AUTH] ✓ Session valid: ${user.email} (${user.role})`);
  res.json(response);
});

// ============================================================
// POST /api/auth/change-password
// ============================================================
router.post("/change-password", requireAuth, (req, res) => {
  console.log("[AUTH] ── Password Change Request ──");

  try {
    const { current_password, new_password } = req.body;

    if (!current_password || !new_password) {
      return res
        .status(400)
        .json({ error: "Current password and new password are required." });
    }

    // Validate new password strength
    const passwordCheck = validatePassword(new_password);
    if (!passwordCheck.valid) {
      return res.status(400).json({
        error:
          "New password must be at least 8 characters with uppercase, lowercase, number, and special character.",
        strength: passwordCheck,
      });
    }

    // Get current password hash
    const user = db
      .prepare("SELECT password_hash FROM users WHERE id = ?")
      .get(req.user.id);

    if (!user) {
      return res.status(404).json({ error: "User not found." });
    }

    // Verify current password
    const isCurrentValid = bcrypt.compareSync(
      current_password,
      user.password_hash,
    );
    if (!isCurrentValid) {
      console.log(`[AUTH] Current password incorrect for user: ${req.user.id}`);
      return res.status(401).json({ error: "Current password is incorrect." });
    }

    // Hash new password
    const newHash = bcrypt.hashSync(new_password, BCRYPT_ROUNDS);

    // Update password
    db.prepare(
      "UPDATE users SET password_hash = ?, updated_at = datetime('now') WHERE id = ?",
    ).run(newHash, req.user.id);

    // Notification
    createNotification(
      req.user.id,
      "Password Changed 🔒",
      "Your password was successfully changed. If you did not make this change, contact support immediately.",
      "alert",
    );

    // Audit log
    createAuditLog(
      req.user.id,
      "Password changed",
      "user",
      req.user.id,
      null,
      null,
      req.ip,
    );

    console.log(`[AUTH] ✓ Password changed for user: ${req.user.email}`);
    res.json({ success: true, message: "Password changed successfully." });
  } catch (err) {
    console.error("[AUTH] Password change error:", err.message);
    res
      .status(500)
      .json({ error: "Failed to change password. Please try again." });
  }
});

// ============================================================
// POST /api/auth/check-email — Check if email is available
// ============================================================
router.post("/check-email", (req, res) => {
  try {
    const { email } = req.body;
    if (!email) return res.json({ available: false });

    const existing = db
      .prepare("SELECT id FROM users WHERE email = ?")
      .get(email.trim().toLowerCase());
    console.log(
      `[AUTH] Email check: ${email} → ${existing ? "taken" : "available"}`,
    );
    res.json({ available: !existing });
  } catch (err) {
    console.error("[AUTH] Email check error:", err.message);
    res.json({ available: false });
  }
});

console.log("[AUTH] ✓ Auth routes loaded");

// TEMPORARY: Quick vendor approval for testing
router.post("/temp-approve-vendor", (req, res) => {
  try {
    db.prepare(
      "UPDATE vendors SET approval_status = 'approved', is_verified = 1 WHERE approval_status = 'pending'",
    ).run();
    console.log("[TEMP] All pending vendors approved");
    res.json({ success: true, message: "All pending vendors approved." });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});
module.exports = router;
