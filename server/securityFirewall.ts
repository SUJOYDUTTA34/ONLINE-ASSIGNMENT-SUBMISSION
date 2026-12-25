import crypto from "crypto";
import express from "express";
import { extractClientIp } from "./emailService";
import { getSessionSecret } from "./authSession";

function getFirewallSecret(): string {
  return process.env.FIREWALL_SECRET?.trim() || getSessionSecret();
}

interface IpWindowRecord {
  timestamps: number[];
  blockedUntil?: number;
  violations: number;
}

const globalIpBuckets = new Map<string, IpWindowRecord>();
const authIpBuckets = new Map<string, IpWindowRecord>();
const usedChallengeNonces = new Map<string, number>();

const SCANNER_UA_PATTERN =
  /(sqlmap|nikto|nmap|masscan|zgrab|gobuster|dirbuster|nuclei|hydra|wpscan|acunetix|nessus|burpsuite)/i;

const DANGEROUS_KEYS = new Set(["__proto__", "constructor", "prototype"]);

function sanitizeObjectKeys(obj: unknown, depth = 0): void {
  if (!obj || typeof obj !== "object" || depth > 8) return;
  if (Array.isArray(obj)) {
    for (const item of obj) sanitizeObjectKeys(item, depth + 1);
    return;
  }
  const record = obj as Record<string, unknown>;
  for (const key of Object.keys(record)) {
    if (DANGEROUS_KEYS.has(key)) {
      delete record[key];
    } else {
      sanitizeObjectKeys(record[key], depth + 1);
    }
  }
}

function evaluateIpBucket(
  store: Map<string, IpWindowRecord>,
  ip: string,
  maxRequests: number,
  windowMs: number,
  baseBlockMs: number
): { allowed: boolean; retryAfterSeconds?: number; remaining: number } {
  const now = Date.now();
  let entry = store.get(ip);
  if (!entry) {
    entry = { timestamps: [], violations: 0 };
    store.set(ip, entry);
  }

  if (entry.blockedUntil && now < entry.blockedUntil) {
    return {
      allowed: false,
      retryAfterSeconds: Math.max(1, Math.ceil((entry.blockedUntil - now) / 1000)),
      remaining: 0,
    };
  }

  entry.timestamps = entry.timestamps.filter((ts) => now - ts < windowMs);
  entry.timestamps.push(now);

  if (entry.timestamps.length > maxRequests) {
    entry.violations += 1;
    const blockDuration = Math.min(30 * 60 * 1000, baseBlockMs * entry.violations);
    entry.blockedUntil = now + blockDuration;
    return {
      allowed: false,
      retryAfterSeconds: Math.ceil(blockDuration / 1000),
      remaining: 0,
    };
  }

  // Periodic cleanup when map grows large
  if (store.size > 5000) {
    for (const [k, v] of store.entries()) {
      const latest = v.timestamps[v.timestamps.length - 1] || 0;
      if ((!v.blockedUntil || now > v.blockedUntil) && now - latest > windowMs) {
        store.delete(k);
      }
    }
  }

  return {
    allowed: true,
    remaining: Math.max(0, maxRequests - entry.timestamps.length),
  };
}

/**
 * Security headers + DDoS / bot / prototype-pollution API firewall middleware.
 */
export function apiFirewallMiddleware(
  req: express.Request,
  res: express.Response,
  next: express.NextFunction
) {
  // Hardened HTTP security headers
  res.setHeader("X-Content-Type-Options", "nosniff");
  const isApkDownload =
    req.path === "/downloads/Scholaris.apk" || req.path === "/api/downloads/Scholaris.apk";
  if (!isApkDownload) {
    res.setHeader("X-Frame-Options", "DENY");
  }
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  res.setHeader("Permissions-Policy", "geolocation=(self), microphone=(), camera=()");
  res.setHeader("X-Permitted-Cross-Domain-Policies", "none");
  res.setHeader("Cross-Origin-Opener-Policy", "same-origin");

  const isBehindTrustedProxy = Boolean(
    process.env.RENDER || process.env.TRUST_PROXY === "true" || process.env.TRUST_PROXY_HOPS
  );
  const isHttpsRequest =
    req.secure || (isBehindTrustedProxy && req.headers["x-forwarded-proto"] === "https");
  if (isHttpsRequest) {
    res.setHeader("Strict-Transport-Security", "max-age=31536000; includeSubDomains");
  }

  // Apply global CSP for app/API responses (preserve /api/files/preview/* strict sandbox CSP)
  if (!req.path.startsWith("/api/files/preview/") && !res.getHeader("Content-Security-Policy")) {
    const isProd = process.env.NODE_ENV === "production";
    const scriptSrc = isProd ? "'self' 'unsafe-inline'" : "'self' 'unsafe-inline' 'unsafe-eval'";
    const connectSrc = isProd ? "'self' https:" : "'self' https: http: ws: wss:";
    res.setHeader(
      "Content-Security-Policy",
      `default-src 'self'; script-src ${scriptSrc}; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' data: https://fonts.gstatic.com; img-src 'self' data: blob: https:; connect-src ${connectSrc}; frame-ancestors 'none'; base-uri 'self'; form-action 'self'; object-src 'none'`
    );
  }

  if (!req.path.startsWith("/api")) {
    return next();
  }

  // Skip preflight CORS
  if (req.method === "OPTIONS") {
    return next();
  }

  const clientIp = extractClientIp(req);
  const userAgent = String(req.headers["user-agent"] || "").trim();

  // Block known vulnerability scanners & empty User-Agent on auth endpoints
  if (SCANNER_UA_PATTERN.test(userAgent)) {
    return res.status(403).json({
      success: false,
      error: "Request blocked by security firewall.",
    });
  }

  const isAuthSensitive =
    req.path.startsWith("/api/db/auth/") ||
    req.path === "/api/send-email" ||
    req.path === "/api/email/inquiry" ||
    req.path === "/api/db/feedback" ||
    (req.path === "/api/db/users" && req.method === "POST");

  if (isAuthSensitive && req.method === "POST" && !userAgent) {
    return res.status(403).json({
      success: false,
      error: "Automated requests without a valid browser client are blocked.",
    });
  }

  // Sanitize prototype-pollution vectors in JSON body
  if (req.body && typeof req.body === "object") {
    sanitizeObjectKeys(req.body);
  }

  // Health, status & real-time read polling endpoints get a generous limit
  if (
    req.path === "/api/db/health" ||
    req.path === "/api/db/email-status" ||
    (req.method === "GET" &&
      (req.path === "/api/db/bootstrap" ||
        req.path === "/api/db/live-activity" ||
        req.path === "/api/db/feedback" ||
        req.path === "/api/db/portal-statistics" ||
        req.path === "/api/db/auth/session" ||
        req.path === "/api/db/auth/verify-login-location" ||
        req.path === "/api/db/auth/verify-login-location/status" ||
        req.path === "/api/db/visitor-logs" ||
        req.path === "/api/db/login-sessions" ||
        req.path === "/api/db/account-deletion-requests"))
  ) {
    const check = evaluateIpBucket(globalIpBuckets, clientIp, 600, 60_000, 30_000);
    if (!check.allowed) {
      res.setHeader("Retry-After", String(check.retryAfterSeconds || 30));
      return res.status(429).json({
        success: false,
        error: `Too many requests. Please wait ${check.retryAfterSeconds}s.`,
      });
    }
    return next();
  }

  // General API DDoS protection: max 240 write/mutation requests / 60s per IP
  const globalCheck = evaluateIpBucket(globalIpBuckets, clientIp, 240, 60_000, 2 * 60_000);
  if (!globalCheck.allowed) {
    res.setHeader("Retry-After", String(globalCheck.retryAfterSeconds || 180));
    return res.status(429).json({
      success: false,
      code: "RATE_LIMIT_EXCEEDED",
      error: `Too many requests from your network. Firewall blocked temporarily for ${globalCheck.retryAfterSeconds} seconds.`,
    });
  }

  // Strict Auth / Email flood firewall: max 25 requests / 5 minutes per IP
  if (isAuthSensitive && req.method === "POST") {
    const authCheck = evaluateIpBucket(authIpBuckets, clientIp, 25, 5 * 60_000, 5 * 60_000);
    if (!authCheck.allowed) {
      res.setHeader("Retry-After", String(authCheck.retryAfterSeconds || 300));
      return res.status(429).json({
        success: false,
        code: "AUTH_FIREWALL_BLOCKED",
        error: `Too many authentication or OTP attempts. Please wait ${authCheck.retryAfterSeconds} seconds before trying again.`,
      });
    }
  }

  return next();
}

function pruneUsedNonces(): void {
  const now = Date.now();
  if (usedChallengeNonces.size < 2000) return;
  for (const [nonce, exp] of usedChallengeNonces.entries()) {
    if (now > exp) usedChallengeNonces.delete(nonce);
  }
}

function signChallengePayload(payloadB64: string): string {
  return crypto
    .createHmac("sha256", getFirewallSecret())
    .update(payloadB64)
    .digest("hex");
}

/**
 * Generates an HMAC-signed, IP-bound, single-use "I am not a robot" challenge.
 */
export function issueHumanChallenge(clientIp: string): {
  challengeToken: string;
  prompt: string;
  expiresAt: number;
} {
  const a = crypto.randomInt(1, 10);
  const b = crypto.randomInt(1, 10);
  const answer = String(a + b);
  const nonce = crypto.randomBytes(16).toString("hex");
  const issuedAt = Date.now();
  const expiresAt = issuedAt + 5 * 60 * 1000;

  const payload = {
    n: nonce,
    ans: crypto.createHash("sha256").update(`${nonce}:${answer}`).digest("hex"),
    ip: clientIp,
    iat: issuedAt,
    exp: expiresAt,
  };
  const payloadB64 = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const sig = signChallengePayload(payloadB64);

  return {
    challengeToken: `${payloadB64}.${sig}`,
    prompt: `${a} + ${b} = ?`,
    expiresAt,
  };
}

/**
 * Verifies the "I am not a robot" challenge token, answer, honeypot, and single-use nonce.
 */
export function verifyHumanChallenge(params: {
  challengeToken?: string;
  challengeAnswer?: string;
  honeypot?: string;
  clientIp: string;
}): { valid: boolean; error?: string } {
  // Honeypot trap: automated bots fill hidden inputs
  if (params.honeypot && String(params.honeypot).trim() !== "") {
    return { valid: false, error: "Bot activity detected and blocked by firewall." };
  }

  const token = String(params.challengeToken || "").trim();
  const answer = String(params.challengeAnswer || "").trim();
  if (!token || !answer) {
    return {
      valid: false,
      error: 'Please complete the "I\'m not a robot" verification check first.',
    };
  }

  const parts = token.split(".");
  if (parts.length !== 2) {
    return { valid: false, error: "Invalid verification token. Please refresh the robot check." };
  }

  const [payloadB64, providedSig] = parts;
  const expectedSig = signChallengePayload(payloadB64);

  try {
    const aBuf = Buffer.from(providedSig, "hex");
    const bBuf = Buffer.from(expectedSig, "hex");
    if (aBuf.length !== bBuf.length || !crypto.timingSafeEqual(aBuf, bBuf)) {
      return { valid: false, error: "Security challenge signature mismatch. Please try again." };
    }
  } catch {
    return { valid: false, error: "Invalid security challenge signature." };
  }

  let payload: { n: string; ans: string; ip: string; iat: number; exp: number };
  try {
    payload = JSON.parse(Buffer.from(payloadB64, "base64url").toString("utf8"));
  } catch {
    return { valid: false, error: "Corrupt security challenge payload." };
  }

  const now = Date.now();
  if (now > payload.exp) {
    return {
      valid: false,
      error: "Human verification expired. Please complete the robot check again.",
    };
  }

  // Enforce minimal human reaction window (>= 350ms) to deter instant script replay
  if (now - payload.iat < 350) {
    return {
      valid: false,
      error: "Verification submitted too quickly. Please try again.",
    };
  }

  if (usedChallengeNonces.has(payload.n)) {
    return {
      valid: false,
      error: "This verification check was already used. Please complete a fresh check.",
    };
  }

  const expectedHash = crypto
    .createHash("sha256")
    .update(`${payload.n}:${answer}`)
    .digest("hex");
  if (expectedHash !== payload.ans) {
    return {
      valid: false,
      error: 'Incorrect "I\'m not a robot" answer. Please solve the quick check again.',
    };
  }

  // Consume nonce atomically so this verification cannot be replayed by a bot
  pruneUsedNonces();
  usedChallengeNonces.set(payload.n, payload.exp);

  return { valid: true };
}
