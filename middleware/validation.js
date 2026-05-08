// middleware/validation.js
// ============================================================
// INPUT VALIDATION HELPERS
// ============================================================

/**
 * Validate email format
 */
function validateEmail(email) {
  if (!email || typeof email !== "string") return false;
  const emailRegex = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;
  const valid = emailRegex.test(email.trim());
  console.log(`[VALIDATE] Email "${email}": ${valid ? "✓" : "✗"}`);
  return valid;
}

/**
 * Validate phone number (international format, 10-15 digits)
 */
function validatePhone(phone) {
  if (!phone || typeof phone !== "string") return false;
  const phoneRegex = /^\+?[\d\s\-()]{10,15}$/;
  const valid = phoneRegex.test(phone.trim());
  console.log(`[VALIDATE] Phone "${phone}": ${valid ? "✓" : "✗"}`);
  return valid;
}

/**
 * Validate name (letters, spaces, hyphens, apostrophes only — no numbers)
 */
function validateName(name) {
  if (!name || typeof name !== "string") return false;
  const nameRegex = /^[a-zA-ZÀ-ÿ\s'\-]{2,50}$/;
  const valid = nameRegex.test(name.trim());
  console.log(`[VALIDATE] Name "${name}": ${valid ? "✓" : "✗"}`);
  return valid;
}

/**
 * Validate business name (letters, numbers, spaces, basic punctuation)
 */
function validateBusinessName(name) {
  if (!name || typeof name !== "string") return false;
  const nameRegex = /^[a-zA-ZÀ-ÿ0-9\s'&\-.,!]{2,100}$/;
  const valid = nameRegex.test(name.trim());
  console.log(`[VALIDATE] Business name "${name}": ${valid ? "✓" : "✗"}`);
  return valid;
}

/**
 * Validate password strength
 * Returns object with validity, strength score, and individual checks
 */
function validatePassword(password) {
  if (!password || typeof password !== "string") {
    return {
      valid: false,
      strength: 0,
      checks: {
        minLength: false,
        hasUpper: false,
        hasLower: false,
        hasNumber: false,
        hasSpecial: false,
      },
    };
  }

  const checks = {
    minLength: password.length >= 8,
    hasUpper: /[A-Z]/.test(password),
    hasLower: /[a-z]/.test(password),
    hasNumber: /[0-9]/.test(password),
    hasSpecial: /[!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?`~]/.test(password),
  };

  const strength = Object.values(checks).filter(Boolean).length;
  const valid = strength === 5; // All checks must pass

  console.log(
    `[VALIDATE] Password strength: ${strength}/5 ${valid ? "✓" : "✗"}`,
  );

  return { valid, strength, checks };
}

/**
 * Sanitize text input — removes potential XSS vectors
 */
function sanitizeInput(input) {
  if (typeof input !== "string") return input;
  return input
    .trim()
    .replace(/[<>]/g, "") // Remove angle brackets
    .replace(/javascript:/gi, "") // Remove JS protocol
    .replace(/on\w+=/gi, ""); // Remove event handlers
}

/**
 * Sanitize object — applies sanitization to all string properties
 */
function sanitizeObject(obj) {
  const sanitized = {};
  for (const [key, value] of Object.entries(obj)) {
    if (typeof value === "string") {
      sanitized[key] = sanitizeInput(value);
    } else {
      sanitized[key] = value;
    }
  }
  return sanitized;
}

/**
 * Validate price (positive number, max 2 decimal places)
 */
function validatePrice(price) {
  const num = parseFloat(price);
  if (isNaN(num) || num < 0) return false;
  // Check max 2 decimal places
  const decimalPart = price.toString().split(".")[1];
  if (decimalPart && decimalPart.length > 2) return false;
  return true;
}

/**
 * Validate integer (positive whole number)
 */
function validatePositiveInteger(value) {
  const num = parseInt(value);
  return !isNaN(num) && num >= 0 && Number.isInteger(num);
}

module.exports = {
  validateEmail,
  validatePhone,
  validateName,
  validateBusinessName,
  validatePassword,
  sanitizeInput,
  sanitizeObject,
  validatePrice,
  validatePositiveInteger,
};
