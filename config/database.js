// config/database.js
// PostgreSQL connection pool configuration

const { Pool } = require("pg");

console.log("[DB] Initializing PostgreSQL connection pool...");

const pool = new Pool({
  host: process.env.DB_HOST,
  port: parseInt(process.env.DB_PORT) || 5432,
  database: process.env.DB_NAME,
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  max: 20, // maximum pool connections
  idleTimeoutMillis: 30000, // close idle connections after 30s
  connectionTimeoutMillis: 2000, // error after 2s if no connection
});

// Test connection on startup
pool.connect((err, client, release) => {
  if (err) {
    console.error("[DB] ❌ Failed to connect to PostgreSQL:", err.message);
    process.exit(1);
  } else {
    console.log("[DB] ✅ PostgreSQL connected successfully");
    console.log(`[DB] Database: ${process.env.DB_NAME}`);
    release();
  }
});

// Log all queries in development
const query = async (text, params) => {
  const start = Date.now();
  try {
    const result = await pool.query(text, params);
    const duration = Date.now() - start;

    if (process.env.NODE_ENV === "development") {
      console.log(`[DB] Query executed in ${duration}ms`);
      console.log(`[DB] Rows returned: ${result.rowCount}`);
    }

    return result;
  } catch (error) {
    console.error("[DB] ❌ Query error:", error.message);
    console.error("[DB] Query:", text);
    throw error;
  }
};

// Transaction helper
const transaction = async (callback) => {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    console.log("[DB] Transaction started");
    const result = await callback(client);
    await client.query("COMMIT");
    console.log("[DB] Transaction committed");
    return result;
  } catch (error) {
    await client.query("ROLLBACK");
    console.error("[DB] Transaction rolled back:", error.message);
    throw error;
  } finally {
    client.release();
  }
};

module.exports = { pool, query, transaction };
