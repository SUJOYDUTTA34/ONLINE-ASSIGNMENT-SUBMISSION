import mysql from "mysql2/promise";

const DB_HOST = process.env.DB_HOST || "localhost";
const DB_PORT = Number(process.env.DB_PORT) || 3306;
const DB_USER = process.env.DB_USER || "root";
const DB_PASSWORD = process.env.DB_PASSWORD || "";
const DB_NAME = process.env.DB_NAME || "online_assignment_submission";
const DB_SSL = process.env.DB_SSL === "true" || DB_PORT === 4000 || DB_HOST.includes("tidbcloud.com");

let pool: mysql.Pool | null = null;

/**
 * Returns a lazy-initialized MySQL connection pool.
 */
export function getDbPool(): mysql.Pool {
  if (!pool) {
    pool = mysql.createPool({
      host: DB_HOST,
      port: DB_PORT,
      user: DB_USER,
      password: DB_PASSWORD,
      database: DB_NAME,
      waitForConnections: true,
      connectionLimit: 10,
      queueLimit: 0,
      charset: "utf8mb4",
      ...(DB_SSL
        ? {
            ssl: {
              minVersion: "TLSv1.2",
              rejectUnauthorized: process.env.DB_SSL_REJECT_UNAUTHORIZED !== "false",
            },
          }
        : {}),
    });
  }
  return pool;
}

/**
 * Verifies connectivity to the configured MySQL database.
 */
export async function testDbConnection(): Promise<{ connected: boolean; database: string; error?: string }> {
  try {
    const db = getDbPool();
    await db.query("SELECT 1");
    return { connected: true, database: DB_NAME };
  } catch (err: any) {
    return {
      connected: false,
      database: DB_NAME,
      error: err?.message || "Unable to connect to MySQL",
    };
  }
}

/**
 * Converts an ISO timestamp or Date to MySQL DATETIME format ('YYYY-MM-DD HH:MM:SS').
 */
export function toMysqlDatetime(value?: string | Date | null): string | null {
  if (!value) return null;
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return date.toISOString().slice(0, 19).replace("T", " ");
}

/**
 * Converts a date string to MySQL DATE format ('YYYY-MM-DD').
 */
export function toMysqlDate(value?: string | null): string | null {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return date.toISOString().slice(0, 10);
}

/**
 * Parses a JSON string or returns an already-parsed value safely.
 */
export function safeJsonParse<T>(value: unknown, fallback: T): T {
  if (value === null || value === undefined) return fallback;
  if (typeof value !== "string") return value as T;
  try {
    return JSON.parse(value) as T;
  } catch {
    return fallback;
  }
}
