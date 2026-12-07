import crypto from "crypto";
import express from "express";
import fs from "fs";
import path from "path";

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
let warnedMissingSecret = false;

function getOrCreatePersistedSecret(): string {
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
    return FALLBACK_RUNTIME_SECRET;
  }
}

function getSessionSecret(): string {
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

  if (process.env.REQUIRE_SESSION_SECRET === "true") {
    throw new Error("[AuthSession] SESSION_SECRET is required when REQUIRE_SESSION_SECRET=true.");
  }

  if (process.env.NODE_ENV === "production" && !warnedMissingSecret) {
    warnedMissingSecret = true;
    console.warn(
      "[AuthSession] Warning: SESSION_SECRET is not set; using persisted private_storage secret."
    );
  }
  return getOrCreatePersistedSecret();
}

const revokedTokenIds = new Map<string, number>();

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

    if (revokedTokenIds.has(decoded.jti)) {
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

export function attachAuthSession(
  req: express.Request,
  _res: express.Response,
  next: express.NextFunction
): void {
  const rawToken = extractBearerOrQueryToken(req);
  if (rawToken) {
    const verified = verifySessionToken(rawToken);
    if (verified) {
      req.authUser = verified;
    }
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
