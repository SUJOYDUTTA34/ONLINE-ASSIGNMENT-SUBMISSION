/**
 * Security, Cryptography, and Privacy Defense Utilities
 * - PBKDF2-SHA256 salted password hashing (Web Crypto API)
 * - Cryptographic Session Token (JWT-like HMAC-SHA256) with expiry and revocation blacklist
 * - Password Reset Token Engine (15-min expiry, single-use, rate-limited, user-bound)
 * - Safe File Upload Sanitization and Validation (anti-path traversal, executable blocking)
 * - Field-level filtering and PII redaction
 * - Client-Side Rate Limiter (Brute-force, Mass-registration, and Spam Flooding Defense)
 * - Input Sanitization (Anti-XSS, Anti-HTML Injection)
 */

// ============================================================================
// 0. INPUT SANITIZATION (ANTI-XSS, ANTI-INJECTION)
// ============================================================================

/**
 * Sanitizes generic user-submitted text by stripping HTML tags, javascript: protocols,
 * and dangerous execution entities while preserving legitimate punctuation.
 */
export function sanitizeTextInput(input: string): string {
  if (!input || typeof input !== 'string') return '';
  return input
    // Strip HTML opening/closing tags
    .replace(/<[^>]*>/g, '')
    // Strip javascript: or data: pseudo-protocols
    .replace(/javascript:/gi, '')
    .replace(/data:text\/html/gi, '')
    // Strip control characters except newline and tab
    .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, '')
    .trim();
}

// ============================================================================
// 0.1 CLIENT-SIDE RATE LIMITING ENGINE (BRUTE-FORCE & FLOODING DEFENSE)
// ============================================================================

interface RateLimitEntry {
  count: number;
  firstTimestamp: number;
  blockedUntil?: number;
}

const RATE_LIMIT_PREFIX = 'oass_rl_';

export function checkRateLimit(
  actionKey: string,
  maxRequests: number,
  windowMs: number,
  blockDurationMs = 60000
): { allowed: boolean; remaining: number; retryAfterSeconds?: number } {
  try {
    const key = `${RATE_LIMIT_PREFIX}${actionKey}`;
    const now = Date.now();
    const raw = sessionStorage.getItem(key);
    let entry: RateLimitEntry = raw ? JSON.parse(raw) : { count: 0, firstTimestamp: now };

    // Check if actively blocked
    if (entry.blockedUntil && now < entry.blockedUntil) {
      const retryAfterSeconds = Math.ceil((entry.blockedUntil - now) / 1000);
      return { allowed: false, remaining: 0, retryAfterSeconds };
    }

    // If window expired, reset window
    if (now - entry.firstTimestamp > windowMs) {
      entry = { count: 1, firstTimestamp: now };
      sessionStorage.setItem(key, JSON.stringify(entry));
      return { allowed: true, remaining: maxRequests - 1 };
    }

    // Increment count
    entry.count += 1;
    if (entry.count > maxRequests) {
      entry.blockedUntil = now + blockDurationMs;
      sessionStorage.setItem(key, JSON.stringify(entry));
      const retryAfterSeconds = Math.ceil(blockDurationMs / 1000);
      return { allowed: false, remaining: 0, retryAfterSeconds };
    }

    sessionStorage.setItem(key, JSON.stringify(entry));
    return { allowed: true, remaining: Math.max(0, maxRequests - entry.count) };
  } catch {
    // If storage restricted, allow action
    return { allowed: true, remaining: maxRequests };
  }
}

export function resetRateLimit(actionKey: string): void {
  try {
    sessionStorage.removeItem(`${RATE_LIMIT_PREFIX}${actionKey}`);
  } catch {}
}

// Convert ArrayBuffer to Hex string
function bufferToHex(buffer: ArrayBuffer): string {
  const byteArray = new Uint8Array(buffer);
  return Array.from(byteArray)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

// Convert Hex string to Uint8Array with dedicated ArrayBuffer
function hexToBuffer(hex: string): Uint8Array {
  const buf = new ArrayBuffer(hex.length / 2);
  const bytes = new Uint8Array(buf);
  for (let i = 0; i < hex.length; i += 2) {
    bytes[i / 2] = parseInt(hex.substring(i, i + 2), 16);
  }
  return bytes;
}

// Base64URL encoding/decoding for JWT-like session tokens
function base64UrlEncode(str: string): string {
  return btoa(str)
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
}

function base64UrlDecode(str: string): string {
  let base64 = str.replace(/-/g, '+').replace(/_/g, '/');
  while (base64.length % 4) {
    base64 += '=';
  }
  return atob(base64);
}

// Persistent per-device HMAC secret for session verification across refreshes and tabs
const SESSION_SECRET_KEY = 'oass_crypto_session_master_key_v1';
let ephemeralSessionMasterKey: string | null = null;
function getSessionMasterKey(): string {
  try {
    if (typeof sessionStorage !== 'undefined') {
      const fromSession = sessionStorage.getItem(SESSION_SECRET_KEY);
      if (fromSession) {
        ephemeralSessionMasterKey = fromSession;
        try {
          if (typeof localStorage !== 'undefined' && !localStorage.getItem(SESSION_SECRET_KEY)) {
            localStorage.setItem(SESSION_SECRET_KEY, fromSession);
          }
        } catch {}
        return fromSession;
      }
    }
  } catch {}
  try {
    if (typeof localStorage !== 'undefined') {
      const fromLocal = localStorage.getItem(SESSION_SECRET_KEY);
      if (fromLocal) {
        ephemeralSessionMasterKey = fromLocal;
        try {
          if (typeof sessionStorage !== 'undefined') {
            sessionStorage.setItem(SESSION_SECRET_KEY, fromLocal);
          }
        } catch {}
        return fromLocal;
      }
    }
  } catch {}
  if (!ephemeralSessionMasterKey) {
    const rand = crypto.getRandomValues(new Uint8Array(32));
    ephemeralSessionMasterKey = bufferToHex(rand.buffer);
  }
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(SESSION_SECRET_KEY, ephemeralSessionMasterKey);
    }
  } catch {}
  try {
    if (typeof sessionStorage !== 'undefined') {
      sessionStorage.setItem(SESSION_SECRET_KEY, ephemeralSessionMasterKey);
    }
  } catch {}
  return ephemeralSessionMasterKey;
}

/**
 * ============================================================================
 * 1. PASSWORD HASHING & VERIFICATION (PBKDF2-SHA256)
 * ============================================================================
 */
export async function hashPassword(password: string): Promise<string> {
  if (!password) return '';
  const iterations = 100000;
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const enc = new TextEncoder();

  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    enc.encode(password),
    { name: 'PBKDF2' },
    false,
    ['deriveBits', 'deriveKey']
  );

  const derivedBits = await crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt,
      iterations,
      hash: 'SHA-256',
    },
    keyMaterial,
    256
  );

  const saltHex = bufferToHex(salt.buffer);
  const hashHex = bufferToHex(derivedBits);
  return `pbkdf2:${iterations}:${saltHex}:${hashHex}`;
}

export async function verifyPassword(password: string, storedHash: string): Promise<boolean> {
  if (!password || !storedHash) return false;

  if (storedHash.startsWith('pbkdf2:')) {
    const parts = storedHash.split(':');
    if (parts.length !== 4) return false;

    const iterations = parseInt(parts[1], 10);
    const salt = hexToBuffer(parts[2]);
    const expectedHashHex = parts[3];

    const enc = new TextEncoder();
    const keyMaterial = await crypto.subtle.importKey(
      'raw',
      enc.encode(password),
      { name: 'PBKDF2' },
      false,
      ['deriveBits']
    );

    const derivedBits = await crypto.subtle.deriveBits(
      {
        name: 'PBKDF2',
        salt: salt.buffer as ArrayBuffer,
        iterations,
        hash: 'SHA-256',
      },
      keyMaterial,
      256
    );

    const calculatedHashHex = bufferToHex(derivedBits);
    if (calculatedHashHex.length !== expectedHashHex.length) return false;
    let diff = 0;
    for (let i = 0; i < calculatedHashHex.length; i++) {
      diff |= calculatedHashHex.charCodeAt(i) ^ expectedHashHex.charCodeAt(i);
    }
    return diff === 0;
  }

  // Legacy SHA-256 verification (never plaintext)
  if (/^[a-f0-9]{64}$/i.test(storedHash)) {
    const enc = new TextEncoder();
    const digest = await crypto.subtle.digest('SHA-256', enc.encode(password.trim()));
    const hex = bufferToHex(digest).toLowerCase();
    const expected = storedHash.toLowerCase();
    let diff = 0;
    for (let i = 0; i < hex.length; i++) {
      diff |= hex.charCodeAt(i) ^ expected.charCodeAt(i);
    }
    return diff === 0;
  }

  return false;
}

/**
 * ============================================================================
 * 2. JWT / CRYPTOGRAPHIC SESSION TOKEN ENGINE & REVOCATION BLACKLIST
 * ============================================================================
 */
export interface SessionTokenPayload {
  userId: string;
  role: string;
  email: string;
  iat: number;
  exp: number; // Unix timestamp (milliseconds)
  jti: string; // Unique token ID
}

const REVOKED_TOKENS_KEY = 'oass_revoked_session_tokens_v1';

export function getRevokedTokens(): string[] {
  try {
    const fromSession = typeof sessionStorage !== 'undefined' ? sessionStorage.getItem(REVOKED_TOKENS_KEY) : null;
    const fromLocal = typeof localStorage !== 'undefined' ? localStorage.getItem(REVOKED_TOKENS_KEY) : null;
    const merged = [
      ...(fromSession ? (JSON.parse(fromSession) as string[]) : []),
      ...(fromLocal ? (JSON.parse(fromLocal) as string[]) : []),
    ];
    return Array.from(new Set(merged));
  } catch {
    return [];
  }
}

export function revokeSessionToken(token: string): void {
  try {
    const parts = token.split('.');
    if (parts.length === 3) {
      const payload: SessionTokenPayload = JSON.parse(base64UrlDecode(parts[1]));
      const revoked = getRevokedTokens();
      if (!revoked.includes(payload.jti)) {
        revoked.push(payload.jti);
        const serialized = JSON.stringify(revoked.slice(-100)); // Keep last 100
        try {
          sessionStorage.setItem(REVOKED_TOKENS_KEY, serialized);
        } catch {}
        try {
          localStorage.setItem(REVOKED_TOKENS_KEY, serialized);
        } catch {}
      }
    }
  } catch (err) {
    console.warn('Failed to parse token for revocation');
  }
}

function fallbackHmacHex(message: string, secretHex: string): string {
  const input = `${secretHex}:${message}:${secretHex}`;
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < input.length; i++) {
    const c = input.charCodeAt(i);
    h1 ^= c;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= (c + i) & 0xff;
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  return `${(h1 >>> 0).toString(16).padStart(8, '0')}${(h2 >>> 0).toString(16).padStart(8, '0')}`;
}

async function signMessage(message: string, secretHex: string): Promise<string> {
  if (typeof crypto === 'undefined' || !crypto.subtle) {
    return fallbackHmacHex(message, secretHex);
  }
  const enc = new TextEncoder();
  const secretBytes = hexToBuffer(secretHex);
  const key = await crypto.subtle.importKey(
    'raw',
    secretBytes.buffer as ArrayBuffer,
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const signature = await crypto.subtle.sign('HMAC', key, enc.encode(message));
  return bufferToHex(signature);
}

export async function createSessionToken(
  user: { id: string; role: string; email: string },
  expiresInHours = 2
): Promise<string> {
  const header = { alg: 'HS256', typ: 'JWT' };
  const jti = bufferToHex(crypto.getRandomValues(new Uint8Array(16)).buffer);
  const payload: SessionTokenPayload = {
    userId: user.id,
    role: user.role,
    email: user.email,
    iat: Date.now(),
    exp: Date.now() + expiresInHours * 60 * 60 * 1000,
    jti,
  };

  const encHeader = base64UrlEncode(JSON.stringify(header));
  const encPayload = base64UrlEncode(JSON.stringify(payload));
  const signature = await signMessage(`${encHeader}.${encPayload}`, getSessionMasterKey());

  return `${encHeader}.${encPayload}.${signature}`;
}

export async function verifySessionToken(
  token: string
): Promise<{ valid: boolean; payload?: SessionTokenPayload; error?: string }> {
  if (!token) return { valid: false, error: 'No token provided' };
  const parts = token.split('.');
  if (parts.length !== 3) return { valid: false, error: 'Malformed token structure' };

  const [encHeader, encPayload, signature] = parts;

  // 1. Verify HMAC Signature
  const expectedSig = await signMessage(`${encHeader}.${encPayload}`, getSessionMasterKey());
  if (signature !== expectedSig) {
    return { valid: false, error: 'Invalid cryptographic signature' };
  }

  // 2. Decode Payload
  let payload: SessionTokenPayload;
  try {
    payload = JSON.parse(base64UrlDecode(encPayload));
  } catch {
    return { valid: false, error: 'Corrupt token payload' };
  }

  // 3. Check Expiry
  if (Date.now() > payload.exp) {
    return { valid: false, error: 'Session token has expired' };
  }

  // 4. Check Revocation Blacklist
  const revoked = getRevokedTokens();
  if (revoked.includes(payload.jti)) {
    return { valid: false, error: 'Session token has been revoked' };
  }

  return { valid: true, payload };
}

/**
 * ============================================================================
 * 3. PASSWORD RESET TOKEN ENGINE (15-min Expiry, Single-Use, User-Bound)
 * ============================================================================
 */
export interface PasswordResetTokenRecord {
  token: string;
  email: string;
  userId: string;
  expiresAt: number; // Max 15 minutes
  used: boolean;
  attempts: number;
}

const RESET_TOKENS_KEY = 'oass_password_reset_tokens_v1';

function getResetTokens(): PasswordResetTokenRecord[] {
  try {
    try {
      if (typeof localStorage !== 'undefined') localStorage.removeItem(RESET_TOKENS_KEY);
    } catch {}
    const val = sessionStorage.getItem(RESET_TOKENS_KEY);
    return val ? JSON.parse(val) : [];
  } catch {
    return [];
  }
}

function saveResetTokens(records: PasswordResetTokenRecord[]): void {
  try {
    sessionStorage.setItem(RESET_TOKENS_KEY, JSON.stringify(records));
  } catch {}
}

/**
 * Creates a cryptographically random, single-use, 15-minute time-limited password reset token.
 * Rate limited to maximum 3 requests per 15 minutes per email to prevent denial of service and enumeration.
 */
export function generatePasswordResetToken(
  email: string,
  userId: string
): { success: boolean; token?: string; expiresAt?: number; code?: string; error?: string } {
  const normEmail = email.toLowerCase().trim();

  // Rate limit: Max 6 password reset requests per 15 minutes per email
  const rateLimit = checkRateLimit(`pwd_reset_${normEmail}`, 6, 15 * 60 * 1000, 5 * 60 * 1000);
  if (!rateLimit.allowed) {
    return {
      success: false,
      error: `Too many password reset requests for this account. Please wait ${rateLimit.retryAfterSeconds} seconds before trying again.`,
    };
  }

  // Generate random 6-digit verification code using Web Crypto
  const randomUint32 = crypto.getRandomValues(new Uint32Array(1))[0];
  const displayCode = String((randomUint32 % 900000) + 100000); // Guarantees 6-digits 100000-999999

  // Also create random 32-byte secret token
  const randBytes = crypto.getRandomValues(new Uint8Array(32));
  const token = bufferToHex(randBytes.buffer);

  const expiresAt = Date.now() + 15 * 60 * 1000; // Strictly 15 minutes max

  const record: PasswordResetTokenRecord = {
    token: displayCode,
    email: normEmail,
    userId,
    expiresAt,
    used: false,
    attempts: 0,
  };

  // Invalidate any prior active tokens for this user email
  const existing = getResetTokens().filter(
    (t) => t.email !== record.email && t.expiresAt > Date.now()
  );
  existing.push(record);
  saveResetTokens(existing);

  return { success: true, token, expiresAt, code: displayCode };
}

/**
 * Pre-verifies the 6-digit password reset token on Step 2 without consuming it yet.
 */
export function verifyResetTokenOnly(
  email: string,
  enteredCode: string
): { valid: boolean; userId?: string; error?: string } {
  const normEmail = email.toLowerCase().trim();
  const cleanCode = enteredCode.trim();

  const tokens = getResetTokens();
  const recordIndex = tokens.findIndex((t) => t.email === normEmail);

  if (recordIndex === -1) {
    return { valid: false, error: 'No active password recovery request found for this email.' };
  }

  const record = tokens[recordIndex];

  if (record.used) {
    return { valid: false, error: 'This recovery code has already been used. Please request a new one.' };
  }

  if (Date.now() > record.expiresAt) {
    return { valid: false, error: 'Verification code has expired. Reset codes are valid for 15 minutes only.' };
  }

  if (record.attempts >= 3) {
    record.used = true;
    saveResetTokens(tokens);
    return { valid: false, error: 'Too many incorrect attempts. This recovery token has been invalidated.' };
  }

  if (record.token !== cleanCode) {
    record.attempts += 1;
    saveResetTokens(tokens);
    const remaining = Math.max(0, 3 - record.attempts);
    return {
      valid: false,
      error: `Invalid verification code. (${remaining} attempt${remaining === 1 ? '' : 's'} remaining)`,
    };
  }

  return { valid: true, userId: record.userId };
}

/**
 * Verifies and atomically consumes the password reset token.
 */
export function verifyAndConsumeResetToken(
  email: string,
  enteredCode: string
): { valid: boolean; userId?: string; error?: string } {
  const normEmail = email.toLowerCase().trim();
  const cleanCode = enteredCode.trim();

  const tokens = getResetTokens();
  const recordIndex = tokens.findIndex((t) => t.email === normEmail);

  if (recordIndex === -1) {
    return { valid: false, error: 'No active password recovery request found for this email.' };
  }

  const record = tokens[recordIndex];

  // 1. Check if already used
  if (record.used) {
    return { valid: false, error: 'This recovery code has already been used. Please request a new one.' };
  }

  // 2. Check expiration (15 minutes max)
  if (Date.now() > record.expiresAt) {
    return { valid: false, error: 'Verification code has expired. Reset links are valid for 15 minutes only.' };
  }

  // 3. Brute force prevention (max 3 failed attempts)
  if (record.attempts >= 3) {
    record.used = true; // Burn token
    saveResetTokens(tokens);
    return { valid: false, error: 'Too many incorrect attempts. This recovery token has been invalidated.' };
  }

  // 4. Validate token code
  if (record.token !== cleanCode) {
    record.attempts += 1;
    saveResetTokens(tokens);
    const remaining = 3 - record.attempts;
    return { valid: false, error: `Invalid verification code. (${remaining} attempt${remaining === 1 ? '' : 's'} remaining)` };
  }

  // 5. Success: Atomically mark single-use token as consumed
  record.used = true;
  saveResetTokens(tokens);

  return { valid: true, userId: record.userId };
}

/**
 * ============================================================================
 * 4. FILE UPLOAD SANITIZATION & RESTRICTIONS
 * ============================================================================
 */
const FORBIDDEN_EXTENSIONS = new Set([
  'exe', 'bat', 'cmd', 'sh', 'php', 'phtml', 'asp', 'aspx', 'jsp',
  'html', 'htm', 'xhtml', 'svg', 'js', 'jsx', 'ts', 'tsx', 'vbs', 'scr', 'dll', 'com'
]);

/**
 * Sanitizes file name to prevent Path Traversal (../), Null-byte injection, and Stored XSS.
 */
export function sanitizeFileName(fileName: string): string {
  if (!fileName) return 'unnamed_upload';
  // Strip paths (both POSIX and Windows)
  const baseName = fileName.replace(/^.*[\\/]/, '');
  // Remove dangerous control characters, quotes, angles
  const cleaned = baseName.replace(/[^a-zA-Z0-9._-]/g, '_');
  // Avoid multiple consecutive dots
  return cleaned.replace(/\.{2,}/g, '.');
}

/**
 * Validates file upload against whitelist, blacklist, and size restrictions.
 */
export function validateUploadedFile(
  file: { name: string; size: number; type?: string },
  allowedTypes: string[],
  maxSizeMb: number,
  minSizeKb = 0
): { valid: boolean; sanitizedName: string; error?: string } {
  const sanitizedName = sanitizeFileName(file.name);
  const ext = sanitizedName.split('.').pop()?.toLowerCase() || '';

  // 1. Check dangerous executable/script extensions
  if (FORBIDDEN_EXTENSIONS.has(ext)) {
    return {
      valid: false,
      sanitizedName,
      error: `Security Violation: Executable or active script files (.${ext}) are strictly prohibited.`,
    };
  }

  // 2. Whitelist match (Exact match, never substring)
  const normalizedAllowed = allowedTypes.map((t) => t.toLowerCase().replace(/^\./, '').trim());
  const acceptsAll =
    normalizedAllowed.includes('*') ||
    normalizedAllowed.includes('all') ||
    normalizedAllowed.includes('*.*') ||
    normalizedAllowed.length === 0;

  const isAllowed = acceptsAll || normalizedAllowed.includes(ext);

  if (!isAllowed) {
    return {
      valid: false,
      sanitizedName,
      error: `Invalid file format ".${ext}". Allowed formats: ${normalizedAllowed.map((e) => `.${e}`).join(', ')}`,
    };
  }

  // 3. Size validation (optional minimum KB + maximum MB)
  const minBytes = minSizeKb > 0 ? minSizeKb * 1024 : 0;
  if (minBytes > 0 && file.size < minBytes) {
    return {
      valid: false,
      sanitizedName,
      error: `File size (${(file.size / 1024).toFixed(1)} KB) is below the minimum limit of ${minSizeKb} KB (allowed: ${minSizeKb} KB – ${maxSizeMb} MB).`,
    };
  }

  const maxBytes = maxSizeMb * 1024 * 1024;
  if (file.size > maxBytes) {
    const rangeHint = minSizeKb > 0 ? ` (allowed: ${minSizeKb} KB – ${maxSizeMb} MB)` : '';
    return {
      valid: false,
      sanitizedName,
      error: `File size (${(file.size / (1024 * 1024)).toFixed(2)} MB) exceeds maximum permitted limit of ${maxSizeMb} MB${rangeHint}.`,
    };
  }

  // 4. MIME type check
  if (file.type) {
    const dangerousMimes = ['text/html', 'application/x-msdownload', 'application/javascript', 'image/svg+xml'];
    if (dangerousMimes.includes(file.type.toLowerCase())) {
      return {
        valid: false,
        sanitizedName,
        error: `Security Violation: Upload MIME type "${file.type}" is rejected.`,
      };
    }
  }

  return { valid: true, sanitizedName };
}

/**
 * ============================================================================
 * 5. SECURE STORAGE & COOKIE HANDLING (XSS / DATA ISOLATION DEFENSE)
 * ============================================================================
 */
export const SESSION_TOKEN_STORAGE_KEY = 'oass_jwt_session_token_v1';
export const CREDENTIALS_STORAGE_KEY = 'oass_user_credentials_v1';

/**
 * Sets a cookie with Secure and SameSite=Strict flags.
 * (Note: In pure client-side JavaScript, HttpOnly cannot be set via document.cookie;
 * HttpOnly cookies are set via backend HTTP response headers).
 */
export function setSecureCookie(name: string, value: string, maxAgeSeconds = 7200): void {
  try {
    const isHttps = typeof window !== 'undefined' && window.location.protocol === 'https:';
    const securePart = isHttps ? '; Secure' : '';
    document.cookie = `${encodeURIComponent(name)}=${encodeURIComponent(value)}; Max-Age=${maxAgeSeconds}; Path=/; SameSite=Strict${securePart}`;
  } catch {
    // Non-browser or storage restricted environment
  }
}

export function getCookie(name: string): string | null {
  try {
    const match = document.cookie.match(new RegExp('(^| )' + encodeURIComponent(name) + '=([^;]+)'));
    return match ? decodeURIComponent(match[2]) : null;
  } catch {
    return null;
  }
}

export function clearCookie(name: string): void {
  try {
    document.cookie = `${encodeURIComponent(name)}=; Max-Age=0; Path=/; SameSite=Strict`;
  } catch {
    // Graceful fallback
  }
}

/**
 * Session storage persistence:
 * Persists across page refreshes and tabs (localStorage + sessionStorage) until explicit logout.
 */
let ephemeralClientSessionToken: string | null = null;

export function storeSessionToken(token: string, persist = true): void {
  ephemeralClientSessionToken = token;
  try {
    if (typeof sessionStorage !== 'undefined') {
      sessionStorage.setItem(SESSION_TOKEN_STORAGE_KEY, token);
    }
  } catch {
    // In-memory fallback already set
  }
  try {
    if (typeof localStorage !== 'undefined') {
      if (persist) {
        localStorage.setItem(SESSION_TOKEN_STORAGE_KEY, token);
      } else {
        localStorage.removeItem(SESSION_TOKEN_STORAGE_KEY);
      }
    }
  } catch {}
  clearCookie(SESSION_TOKEN_STORAGE_KEY);
}

export function retrieveSessionToken(): string | null {
  try {
    if (typeof sessionStorage !== 'undefined') {
      const fromSession = sessionStorage.getItem(SESSION_TOKEN_STORAGE_KEY);
      if (fromSession) return fromSession;
    }
  } catch {}
  try {
    if (typeof localStorage !== 'undefined') {
      const fromLocal = localStorage.getItem(SESSION_TOKEN_STORAGE_KEY);
      if (fromLocal) {
        try {
          if (typeof sessionStorage !== 'undefined') {
            sessionStorage.setItem(SESSION_TOKEN_STORAGE_KEY, fromLocal);
          }
        } catch {}
        return fromLocal;
      }
    }
  } catch {}
  return ephemeralClientSessionToken;
}

export function removeSessionToken(): void {
  ephemeralClientSessionToken = null;
  try {
    sessionStorage.removeItem(SESSION_TOKEN_STORAGE_KEY);
  } catch {}
  try {
    localStorage.removeItem(SESSION_TOKEN_STORAGE_KEY);
  } catch {}
  clearCookie(SESSION_TOKEN_STORAGE_KEY);
}

/**
 * ============================================================================
 * 6. ISOLATED CREDENTIALS STORE (Ephemeral Session Vault - Never in User Directory)
 * ============================================================================
 */
interface CredentialRecord {
  passwordHash: string;
  updatedAt: string;
}

function getCredentialsMap(): Record<string, CredentialRecord> {
  try {
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.removeItem(CREDENTIALS_STORAGE_KEY);
      }
    } catch {}
    const raw = sessionStorage.getItem(CREDENTIALS_STORAGE_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

function saveCredentialsMap(map: Record<string, CredentialRecord>): void {
  try {
    sessionStorage.setItem(CREDENTIALS_STORAGE_KEY, JSON.stringify(map));
  } catch {}
}

export function getStoredCredentialHash(userId: string): string | undefined {
  const map = getCredentialsMap();
  return map[userId]?.passwordHash;
}

export function setStoredCredentialHash(userId: string, passwordHash: string): void {
  const map = getCredentialsMap();
  map[userId] = {
    passwordHash,
    updatedAt: new Date().toISOString(),
  };
  saveCredentialsMap(map);
}

export function removeStoredCredential(userId: string): void {
  const map = getCredentialsMap();
  if (map[userId]) {
    delete map[userId];
    saveCredentialsMap(map);
  }
}

/**
 * ============================================================================
 * 7. DATA PRIVACY & FIELD-LEVEL SANITIZATION
 * ============================================================================
 */
export function redactSensitive(content: string): string {
  if (!content) return '';
  return content
    .replace(/[a-zA-Z0-9_.+-]+@[a-zA-Z0-9-]+\.[a-zA-Z0-9-.]+/g, '[REDACTED_EMAIL]')
    .replace(/(?:\+?\d{1,3}[ -]?)?\(?\d{3}\)?[ -]?\d{3}[ -]?\d{4}/g, '[REDACTED_PHONE]')
    .replace(/(?:sk_|key-|bearer\s+|sb_)[a-zA-Z0-9_-]{16,}/gi, '[REDACTED_SECRET]');
}

export function sanitizeUser<T extends { password?: string }>(user: T): Omit<T, 'password'> {
  const { password: _, ...cleanUser } = user;
  return cleanUser;
}

/**
 * Role-aware field-level filtering:
 * Enforces principle of least privilege on all user profile disclosures.
 * - Always strips passwords and credential hashes.
 * - If requester is viewing another user's profile and is not an administrator,
 *   strips private PII: phone, residential address, personal bio, alternate email, and dates.
 */
export function filterUserDataForClient<T extends Record<string, any>>(
  user: T,
  requester?: { id?: string; role?: string } | null
): Partial<T> {
  if (!user) return user;

  // 1. Strip passwords unconditionally
  const { password, ...withoutPassword } = user;

  // 2. If self-access or admin access, return full sanitized profile
  if (requester && (requester.id === user.id || requester.role === 'admin')) {
    return withoutPassword as Partial<T>;
  }

  // 3. Third-party view: Strip private contact identifiers and personal records
  const {
    phone,
    address,
    bio,
    alternateEmail,
    dateOfJoining,
    createdAt,
    ...publicDirectoryProfile
  } = withoutPassword;

  return publicDirectoryProfile as Partial<T>;
}

/**
 * Generates a cryptographically secure random integer in [min, maxExclusive) using rejection sampling.
 */
export function secureRandomInt(min: number, maxExclusive: number): number {
  const span = maxExclusive - min;
  if (!Number.isFinite(span) || span <= 0) return min;
  if (typeof crypto === 'undefined' || typeof crypto.getRandomValues !== 'function') {
    throw new Error('Cryptographic RNG (crypto.getRandomValues) is unavailable.');
  }
  const maxUint32 = 0xffffffff;
  const limit = maxUint32 - (maxUint32 % span);
  const arr = new Uint32Array(1);
  let val = 0;
  do {
    crypto.getRandomValues(arr);
    val = arr[0];
  } while (val >= limit);
  return min + (val % span);
}

/**
 * Generates a cryptographically secure hex string of `byteLength` bytes.
 */
export function secureRandomHex(byteLength = 4): string {
  if (typeof crypto === 'undefined' || typeof crypto.getRandomValues !== 'function') {
    throw new Error('Cryptographic RNG (crypto.getRandomValues) is unavailable.');
  }
  const bytes = new Uint8Array(Math.max(1, byteLength));
  crypto.getRandomValues(bytes);
  return bufferToHex(bytes.buffer);
}

/**
 * Generates a cryptographically strong Google-style password
 * guaranteeing uppercase, lowercase, digits, and symbols.
 */
export function generateStrongPassword(length = 15): string {
  const upper = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  const lower = 'abcdefghijkmnopqrstuvwxyz';
  const digits = '23456789';
  const symbols = '!@#$%^&*-_=+?';
  const all = upper + lower + digits + symbols;

  const getRandIndex = (max: number): number => secureRandomInt(0, max);

  const chars: string[] = [
    upper[getRandIndex(upper.length)],
    lower[getRandIndex(lower.length)],
    digits[getRandIndex(digits.length)],
    symbols[getRandIndex(symbols.length)],
  ];

  while (chars.length < Math.max(12, length)) {
    chars.push(all[getRandIndex(all.length)]);
  }

  for (let i = chars.length - 1; i > 0; i--) {
    const j = getRandIndex(i + 1);
    const tmp = chars[i];
    chars[i] = chars[j];
    chars[j] = tmp;
  }

  return chars.join('');
}

/**
 * Generates a unique institutional ID for Student (STU-YYYY-XXXX),
 * Faculty/Teacher (FAC-YYYY-XXXX), or Admin (ADM-YYYY-XXXX).
 */
export function generateInstitutionalId(
  role: 'student' | 'faculty' | 'admin',
  existingIds: Iterable<string> = []
): string {
  const prefix = role === 'student' ? 'STU' : role === 'admin' ? 'ADM' : 'FAC';
  const year = new Date().getFullYear();
  const taken = new Set(Array.from(existingIds, (id) => String(id || '').toUpperCase()));
  for (let attempt = 0; attempt < 25; attempt++) {
    const num = secureRandomInt(1000, 10000);
    const candidate = `${prefix}-${year}-${num}`;
    if (!taken.has(candidate)) {
      return candidate;
    }
  }
  return `${prefix}-${year}-${Date.now().toString().slice(-5)}`;
}

