// middleware/rateLimiter.js
// Rate limiting for authentication endpoints

const rateLimit = require("express-rate-limit");

console.log("[RateLimiter] Loading rate limiting middleware...");

// Auth rate limiter (login/signup)
const authLimiter = rateLimit({
  windowMs: parseInt(process.env.RATE_LIMIT_WINDOW_MS) || 15 * 60 * 1000, // 15 mins
  max: parseInt(process.env.RATE_LIMIT_MAX_REQUESTS) || 10,
  message: {
    success: false,
    message: "Too many attempts. Please try again in 15 minutes.",
  },
  standardHeaders: true,
  legacyHeaders: false,
  handler: (req, res, next, options) => {
    console.log(`[RateLimiter] ⚠️ Rate limit exceeded for IP: ${req.ip}`);
    console.log(`[RateLimiter] Route: ${req.originalUrl}`);
    res.status(429).json(options.message);
  },
  skip: (req) => process.env.NODE_ENV === "development", // skip in development
});

// Password reset rate limiter (stricter)
const passwordResetLimiter = rateLimit({
  windowMs: 60 * 60 * 1000, // 1 hour
  max: 3, // only 3 attempts per hour
  message: {
    success: false,
    message: "Too many password reset attempts. Please try again in 1 hour.",
  },
  standardHeaders: true,
  legacyHeaders: false,
  handler: (req, res, next, options) => {
    console.log(
      `[RateLimiter] ⚠️ Password reset limit exceeded for IP: ${req.ip}`,
    );
    res.status(429).json(options.message);
  },
});

// General API rate limiter
const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 mins
  max: 200, // 200 requests per 15 mins
  message: {
    success: false,
    message: "Too many requests. Please slow down.",
  },
  standardHeaders: true,
  legacyHeaders: false,
});

// Upload rate limiter
const uploadLimiter = rateLimit({
  windowMs: 60 * 60 * 1000, // 1 hour
  max: 20, // 20 uploads per hour
  message: {
    success: false,
    message: "Too many file uploads. Please try again later.",
  },
});

console.log("[RateLimiter] ✅ Rate limiters configured");

module.exports = {
  authLimiter,
  passwordResetLimiter,
  apiLimiter,
  uploadLimiter,
};
