// config/session.js
// Session configuration using PostgreSQL store

const session = require("express-session");
const pgSession = require("connect-pg-simple")(session);
const { pool } = require("./database");

console.log("[Session] Configuring session middleware...");

const sessionConfig = {
  store: new pgSession({
    pool: pool,
    tableName: "session",
    createTableIfMissing: false, // we create it in schema.sql
  }),
  secret: process.env.SESSION_SECRET,
  resave: false,
  saveUninitialized: false,
  name: "unifood.sid", // custom cookie name (not default 'connect.sid')
  cookie: {
    httpOnly: true, // not accessible via JavaScript
    secure: process.env.NODE_ENV === "production", // HTTPS only in production
    sameSite: "strict", // CSRF protection
    maxAge: parseInt(process.env.SESSION_MAX_AGE) || 86400000, // 24 hours
  },
};

console.log("[Session] Session store: PostgreSQL");
console.log(`[Session] Cookie secure: ${sessionConfig.cookie.secure}`);
console.log(`[Session] Cookie maxAge: ${sessionConfig.cookie.maxAge}ms`);

module.exports = sessionConfig;
