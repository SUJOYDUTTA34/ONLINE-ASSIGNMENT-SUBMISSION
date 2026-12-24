import crypto from "crypto";
import express from "express";
import fs from "fs";
import path from "path";
import { getDbPool, isMysqlAvailable } from "./db";

export type SessionRole = "student" | "faculty" | "admin";

export interface AuthSessionUser {
  id: string;
  role: SessionRole;
  email: string;
  name: string;
  jti: string;
  iat: number;
  exp: number;
}

declare global {
  namespace Express {
    interface Request {
      authUser?: AuthSessionUser;
    }
  }
}

const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30 days
const FALLBACK_RUNTIME_SECRET = crypto.randomBytes(32).toString("hex");
const PERSISTED_SECRET_PATH = path.resolve(process.cwd(), "private_storage", ".session_secret");
let cachedPersistedSecret: string | null = null;
let secretInitPromise: Promise<string> | null = null;
let secretInitialized = false;
let warnedMissingSecret = false;

function readOrCreateLocalSecret(): string {
  if (cachedPersistedSecret) return cachedPersistedSecret;
  try {
    const dir = path.dirname(PERSISTED_SECRET_PATH);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    if (fs.existsSync(PERSISTED_SECRET_PATH)) {
      const existing = fs.readFileSync(PERSISTED_SECRET_PATH, "utf8").trim();
      if (existing.length >= 32) {
        cachedPersistedSecret = existing;
        return existing;
      }
    }
    const generated = crypto.randomBytes(32).toString("hex");
    fs.writeFileSync(PERSISTED_SECRET_PATH, generated, { encoding: "utf8", mode: 0o600 });
    cachedPersistedSecret = generated;
    return generated;
  } catch {
    cachedPersistedSecret = FALLBACK_RUNTIME_SECRET;
    return FALLBACK_RUNTIME_SECRET;
  }
}

function getConfiguredEnvSecret(): string | null {
  const configured =
    process.env.SESSION_SECRET?.trim() ||
    process.env.AUTH_TOKEN_SECRET?.trim() ||
    process.env.FIREWALL_SECRET?.trim();
  if (configured) {
    if (configured.length < 32 && !warnedMissingSecret) {
      warnedMissingSecret = true;
      console.warn(
        "[AuthSession] Warning: Configured SESSION_SECRET is shorter than 32 characters."
      );
    }
    return configured;
  }
  return null;
}

/**
 * Loads or initializes the canonical session signing secret.
 * When SESSION_SECRET env var is unset (e.g. Render ephemeral disks), persists the generated
 * secret in MySQL (`app_runtime_config`) so active user tokens survive container restarts/redeploys.
 */
export async function initAuthSessionSecret(): Promise<string> {
  const configured = getConfiguredEnvSecret();
  if (configured) {
    secretInitialized = true;
    return configured;
  }

  if (secretInitialized && cachedPersistedSecret) {
    return cachedPersistedSecret;
  }

  if (secretInitPromise) {
    return secretInitPromise;
  }

  secretInitPromise = (async () => {
    const localCandidate = readOrCreateLocalSecret();
    if (await isMysqlAvailable()) {
      try {
        const db = getDbPool();
        await db.query(`
          CREATE TABLE IF NOT EXISTS app_runtime_config (
            config_key VARCHAR(64) PRIMARY KEY,
            config_value TEXT NOT NULL,
            updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
          ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
        `);
        await db.query(
          `INSERT IGNORE INTO app_runtime_config (config_key, config_value, updated_at)
           VALUES ('session_secret', ?, NOW())`,
          [localCandidate]
        );
        const [rows]: any = await db.query(
          `SELECT config_value FROM app_runtime_config WHERE config_key = 'session_secret' LIMIT 1`
        );
        const dbSecret = typeof rows?.[0]?.config_value === "string" ? rows[0].config_value.trim() : "";
        if (dbSecret.length >= 32) {
          cachedPersistedSecret = dbSecret;
          try {
            const dir = path.dirname(PERSISTED_SECRET_PATH);
            if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
            fs.writeFileSync(PERSISTED_SECRET_PATH, dbSecret, { encoding: "utf8", mode: 0o600 });
          } catch {}
          secretInitialized = true;
          return dbSecret;
        }
      } catch (err: any) {
        console.warn("[AuthSession] Could not sync secret with MySQL:", err?.message || err);
      }
    }

    if (process.env.REQUIRE_SESSION_SECRET === "true") {
      throw new Error("[AuthSession] SESSION_SECRET is required when REQUIRE_SESSION_SECRET=true.");
    }

    if (process.env.NODE_ENV === "production" && !warnedMissingSecret) {
      warnedMissingSecret = true;
      console.warn(
        "[AuthSession] Warning: SESSION_SECRET is not set; using persisted secret fallback."
      );
    }
    secretInitialized = true;
    return localCandidate;
  })();

  try {
    return await secretInitPromise;
  } finally {
    secretInitPromise = null;
  }
}

export function getSessionSecret(): string {
  const configured = getConfiguredEnvSecret();
  if (configured) return configured;

  if (process.env.REQUIRE_SESSION_SECRET === "true" && !cachedPersistedSecret) {
    throw new Error("[AuthSession] SESSION_SECRET is required when REQUIRE_SESSION_SECRET=true.");
  }

  return readOrCreateLocalSecret();
}

const revokedTokenIds = new Map<string, number>();
const revokedAccountSessions = new Map<string, number>();

function pruneRevokedTokens(): void {
  if (revokedTokenIds.size < 1000) return;
  const now = Date.now();
  for (const [jti, exp] of revokedTokenIds.entries()) {
    if (now > exp) revokedTokenIds.delete(jti);
  }
}

function normalizeRole(role: unknown): SessionRole {
  if (role === "admin") return "admin";
  if (role === "faculty") return "faculty";
  return "student";
}

function signPayloadB64(payloadB64: string): string {
  return crypto
    .createHmac("sha256", getSessionSecret())
    .update(payloadB64)
    .digest("base64url");
}

/**
 * Issues an HMAC-SHA256 signed session token bound to the authenticated user & role.
 */
export function issueSessionToken(
  user: { id: string; role: string; email: string; name?: string },
  ttlMs = SESSION_TTL_MS
): string {
  const now = Date.now();
  const payload: AuthSessionUser = {
    id: String(user.id),
    role: normalizeRole(user.role),
    email: String(user.email || "").trim(),
    name: String(user.name || "Portal User").trim(),
    jti: crypto.randomBytes(16).toString("hex"),
    iat: now,
    exp: now + ttlMs,
  };
  const payloadB64 = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const sigB64 = signPayloadB64(payloadB64);
  return `${payloadB64}.${sigB64}`;
}

/**
 * Verifies a server-issued session token in constant time and enforces expiration & revocation.
 */
export function verifySessionToken(token: string): AuthSessionUser | null {
  try {
    const clean = String(token || "").trim();
    const dotIdx = clean.indexOf(".");
    if (dotIdx <= 0) return null;

    const payloadB64 = clean.slice(0, dotIdx);
    const sigB64 = clean.slice(dotIdx + 1);
    if (!payloadB64 || !sigB64) return null;

    const expectedSig = signPayloadB64(payloadB64);
    const bufGot = Buffer.from(sigB64, "utf8");
    const bufExp = Buffer.from(expectedSig, "utf8");
    if (bufGot.length !== bufExp.length || !crypto.timingSafeEqual(bufGot, bufExp)) {
      return null;
    }

    const decoded = JSON.parse(
      Buffer.from(payloadB64, "base64url").toString("utf8")
    ) as Partial<AuthSessionUser>;

    if (!decoded || !decoded.id || !decoded.role || !decoded.jti || !decoded.exp) {
      return null;
    }

    if (Date.now() > Number(decoded.exp)) {
      return null;
    }

    if (revokedTokenIds.has(decoded.jti) || Number(decoded.iat || 0) <= (revokedAccountSessions.get(decoded.id) ?? -1)) {
      return null;
    }

    return {
      id: String(decoded.id),
      role: normalizeRole(decoded.role),
      email: String(decoded.email || ""),
      name: String(decoded.name || "Portal User"),
      jti: String(decoded.jti),
      iat: Number(decoded.iat) || 0,
      exp: Number(decoded.exp),
    };
  } catch {
    return null;
  }
}

export function revokeSessionToken(jti: string, exp?: number): void {
  if (!jti) return;
  pruneRevokedTokens();
  revokedTokenIds.set(jti, exp && exp > Date.now() ? exp : Date.now() + SESSION_TTL_MS);
}

export function revokeSessionsForAccount(userId: string): void {
  const now = Date.now();
  for (const [id, revokedAt] of revokedAccountSessions) {
    if (now - revokedAt > SESSION_TTL_MS) revokedAccountSessions.delete(id);
  }
  revokedAccountSessions.set(userId, now);
}

export function extractBearerOrQueryToken(req: express.Request): string | null {
  const authHeader = req.headers.authorization;
  if (typeof authHeader === "string" && authHeader.startsWith("Bearer ")) {
    const token = authHeader.slice(7).trim();
    if (token) return token;
  }

  // Allow query ?token=... strictly on GET requests (e.g. file downloads/previews opened in a browser tab)
  if (req.method === "GET" && typeof req.query.token === "string" && req.query.token.trim()) {
    return req.query.token.trim();
  }

  return null;
}

export async function attachAuthSession(
  req: express.Request,
  _res: express.Response,
  next: express.NextFunction
): Promise<void> {
  try {
    if (!secretInitialized) {
      await initAuthSessionSecret();
    }
    const rawToken = extractBearerOrQueryToken(req);
    if (rawToken) {
      const verified = verifySessionToken(rawToken);
      if (verified) {
        req.authUser = verified;
      }
    }
  } catch {
    // Non-fatal; proceed unauthenticated if verification fails
  }
  next();
}

export function requireAuth(
  req: express.Request,
  res: express.Response,
  next: express.NextFunction
) {
  if (!req.authUser) {
    return res.status(401).json({
      success: false,
      error: "Authentication required. Please sign in again.",
    });
  }
  return next();
}

export function requireRole(...allowedRoles: SessionRole[]) {
  return (req: express.Request, res: express.Response, next: express.NextFunction) => {
    if (!req.authUser) {
      return res.status(401).json({
        success: false,
        error: "Authentication required. Please sign in again.",
      });
    }
    if (!allowedRoles.includes(req.authUser.role)) {
      return res.status(403).json({
        success: false,
        error: "Forbidden: You do not have permission to perform this action.",
      });
    }
    return next();
  };
}
