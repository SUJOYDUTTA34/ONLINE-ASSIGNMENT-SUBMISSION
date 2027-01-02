import express from "express";
import type { PortalStatistics } from "../src/types";
import crypto from "crypto";
import {
  AuthSessionUser,
  issueSessionToken,
  revokeSessionToken,
  revokeSessionsForAccount,
  requireAuth,
  requireRole,
} from "./authSession";
import {
  getDbPool,
  hasMysqlConfig,
  testDbConnection,
  isMysqlAvailable,
  markMysqlUnavailable,
  toMysqlDatetime,
  toMysqlDate,
  safeJsonParse,
} from "./db";
import {
  getLocalStore,
  saveLocalStore,
  getSanitizedBootstrapFromLocalStore,
  normalizeLegacyCourseSeed,
} from "./localStore";
import {
  extractClientIp,
  lookupIpLocation,
  getRequestTelemetry,
  sendHtmlEmail,
  isEmailConfigured,
  getEmailProviderName,
  buildLoginAlertEmail,
  buildLogoutAlertEmail,
  buildForgotPasswordEmail,
  buildLoginTwoFactorEmail,
  buildNewLoginLocationEmail,
  buildAccountCreatedEmail,
  buildAccountDeletedEmail,
  buildDeletionRequestAdminEmail,
  buildDeletionDecisionStudentEmail,
  buildFacultyPermissionEmail,
  buildPasswordChangedEmail,
  buildSecurityAlertEmail,
  isSmsConfigured,
  sendSmsOtp,
  isTelegramConfigured,
  getTelegramBotUsername,
  sendTelegramMessage,
  sendTelegramOtp,
  fetchTelegramRecentUpdates,
} from "./emailService";
import { issueHumanChallenge, verifyHumanChallenge } from "./securityFirewall";

function formatFileSize(bytes: number): string {
  if (!bytes || bytes <= 0) return "0 KB";
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function parseFileSizeToBytes(sizeLabel?: string | number): number {
  if (typeof sizeLabel === "number") return sizeLabel;
  if (!sizeLabel) return 0;
  const match = String(sizeLabel).match(/([\d.]+)\s*(B|KB|MB|GB)/i);
  if (!match) return 0;
  const num = parseFloat(match[1]);
  const unit = match[2].toUpperCase();
  if (unit === "B") return Math.round(num);
  if (unit === "KB") return Math.round(num * 1024);
  if (unit === "MB") return Math.round(num * 1024 * 1024);
  if (unit === "GB") return Math.round(num * 1024 * 1024 * 1024);
  return 0;
}

function toIsoString(val: unknown): string {
  if (!val) return new Date().toISOString();
  const d = val instanceof Date ? val : new Date(String(val));
  return Number.isNaN(d.getTime()) ? new Date().toISOString() : d.toISOString();
}

function timingSafeEqualHex(a: string, b: string): boolean {
  if (!a || !b || a.length !== b.length || a.length % 2 !== 0) return false;
  try {
    const bufA = Buffer.from(a, "hex");
    const bufB = Buffer.from(b, "hex");
    if (bufA.length !== bufB.length || bufA.length === 0) return false;
    return crypto.timingSafeEqual(bufA, bufB);
  } catch {
    return false;
  }
}

function verifyPasswordHash(plainPassword: string, storedHash: string): boolean {
  const cleanPass = String(plainPassword || "").trim();
  const hashStr = String(storedHash || "").trim();
  if (!cleanPass || !hashStr) return false;

  if (hashStr.startsWith("pbkdf2:")) {
    const parts = hashStr.split(":");
    if (parts.length === 4) {
      const iterations = parseInt(parts[1], 10);
      if (!Number.isFinite(iterations) || iterations < 10000 || iterations > 2_000_000) {
        return false;
      }
      const saltBuf = Buffer.from(parts[2], "hex");
      const expectedHex = parts[3];
      if (saltBuf.length === 0 || !/^[a-f0-9]+$/i.test(expectedHex)) return false;
      const derived = crypto.pbkdf2Sync(cleanPass, saltBuf, iterations, 32, "sha256").toString("hex");
      return timingSafeEqualHex(derived.toLowerCase(), expectedHex.toLowerCase());
    }
    return false;
  }

  // Legacy SHA-256 verification for existing accounts (migrated to PBKDF2 upon valid sign-in).
  // Plaintext password comparisons are intentionally rejected.
  if (/^[a-f0-9]{64}$/i.test(hashStr)) {
    const sha256Hex = crypto.createHash("sha256").update(cleanPass).digest("hex");
    return timingSafeEqualHex(sha256Hex.toLowerCase(), hashStr.toLowerCase());
  }

  return false;
}

export function createDbRouter(): express.Router {
  const router = express.Router();
  const accountDeletionListeners = new Map<string, Set<() => void>>();

  function notifyAccountDeleted(userId: string) {
    revokeSessionsForAccount(userId);
    for (const notify of accountDeletionListeners.get(userId) || []) notify();
  }

  let twoFactorColsEnsured = false;
  async function ensureTwoFactorColumns(): Promise<void> {
    if (twoFactorColsEnsured) return;
    if (!(await isMysqlAvailable())) return;
    try {
      const db = getDbPool();
      const [colEnabled]: any = await db.query(
        "SHOW COLUMNS FROM users LIKE 'two_factor_enabled'"
      );
      if (colEnabled.length === 0) {
        await db.query(
          "ALTER TABLE users ADD COLUMN two_factor_enabled TINYINT(1) NOT NULL DEFAULT 0"
        );
      }
      const [colMethod]: any = await db.query(
        "SHOW COLUMNS FROM users LIKE 'two_factor_method'"
      );
      if (colMethod.length === 0) {
        await db.query(
          "ALTER TABLE users ADD COLUMN two_factor_method VARCHAR(64) NOT NULL DEFAULT 'email'"
        );
      } else {
        await db.query(
          "ALTER TABLE users MODIFY COLUMN two_factor_method VARCHAR(64) NOT NULL DEFAULT 'email'"
        ).catch(() => {});
      }
      const [colTgId]: any = await db.query(
        "SHOW COLUMNS FROM users LIKE 'telegram_chat_id'"
      );
      if (colTgId.length === 0) {
        await db.query(
          "ALTER TABLE users ADD COLUMN telegram_chat_id VARCHAR(64) NULL"
        );
      }
      const [colTgUser]: any = await db.query(
        "SHOW COLUMNS FROM users LIKE 'telegram_username'"
      );
      if (colTgUser.length === 0) {
        await db.query(
          "ALTER TABLE users ADD COLUMN telegram_username VARCHAR(120) NULL"
        );
      }
      twoFactorColsEnsured = true;
    } catch {
      // Non-fatal: continue gracefully
    }
  }

  let facultyInviteSchemaEnsured = false;
  async function ensureFacultyInviteSchema(): Promise<void> {
    if (facultyInviteSchemaEnsured) return;
    if (!(await isMysqlAvailable())) return;
    try {
      const db = getDbPool();
      const [colInvite]: any = await db.query(
        "SHOW COLUMNS FROM users LIKE 'faculty_invite_code'"
      );
      if (colInvite.length === 0) {
        await db.query(
          "ALTER TABLE users ADD COLUMN faculty_invite_code VARCHAR(64) NULL"
        );
      }
      await db.query(`
        CREATE TABLE IF NOT EXISTS faculty_invite_codes (
          id VARCHAR(64) PRIMARY KEY,
          code VARCHAR(64) NOT NULL UNIQUE,
          status ENUM('active', 'used', 'revoked') NOT NULL DEFAULT 'active',
          created_by_admin_id VARCHAR(64) NULL,
          created_by_admin_name VARCHAR(150) NULL,
          used_by_user_id VARCHAR(64) NULL,
          used_by_name VARCHAR(150) NULL,
          used_by_email VARCHAR(180) NULL,
          created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
          used_at DATETIME NULL
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
      `);
      await db.query(`
        CREATE TABLE IF NOT EXISTS faculty_invite_rate_limits (
          admin_id VARCHAR(64) PRIMARY KEY,
          usage_date VARCHAR(16) NOT NULL,
          generate_count INT NOT NULL DEFAULT 0,
          revoke_count INT NOT NULL DEFAULT 0,
          locked_until DATETIME NULL,
          updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
      `);
      facultyInviteSchemaEnsured = true;
    } catch {
      // Non-fatal: continue gracefully
    }
  }

  // Pre-warm schema columns in background so first sign-in isn't delayed by SHOW COLUMNS
  void ensureTwoFactorColumns();
  void ensureFacultyInviteSchema();

  function formatIstFull(dateInput: Date | string | number = new Date()): string {
    const d = dateInput instanceof Date ? dateInput : new Date(dateInput);
    try {
      return (
        d.toLocaleString("en-IN", {
          timeZone: "Asia/Kolkata",
          day: "2-digit",
          month: "short",
          year: "numeric",
          hour: "2-digit",
          minute: "2-digit",
          second: "2-digit",
          hour12: true,
        }) + " IST"
      );
    } catch {
      return d.toISOString();
    }
  }

  function formatIstShort(dateInput: Date | string | number = new Date(), includeDate = true): string {
    const d = dateInput instanceof Date ? dateInput : new Date(dateInput);
    try {
      return d.toLocaleString("en-IN", {
        timeZone: "Asia/Kolkata",
        ...(includeDate ? { day: "2-digit", month: "short" } : {}),
        hour: "2-digit",
        minute: "2-digit",
        hour12: true,
      });
    } catch {
      return d.toISOString().slice(11, 16);
    }
  }

  function formatDurationHm(loginDate: Date, logoutDate: Date): { durationMinutes: number; durationHm: string } {
    const diffMs = Math.max(0, logoutDate.getTime() - loginDate.getTime());
    const totalMinutes = Math.floor(diffMs / 60_000);
    const hours = Math.floor(totalMinutes / 60);
    const minutes = totalMinutes % 60;
    return {
      durationMinutes: totalMinutes,
      durationHm: `${hours}h ${minutes}m`,
    };
  }

  function maskOtpSafe(code: string): string {
    const clean = String(code || "").trim();
    if (clean.length < 4) return "******";
    return `${clean.slice(0, 2)}****`;
  }

  function detectHashAlgorithm(hashStr: string): string {
    if (hashStr.startsWith("pbkdf2:")) return "pbkdf2-sha256";
    if (/^[a-f0-9]{64}$/i.test(hashStr)) return "sha256";
    return "legacy";
  }

  let extendedAuditTablesEnsured = false;
  async function ensureExtendedAuditTables(): Promise<void> {
    if (extendedAuditTablesEnsured) return;
    if (!(await isMysqlAvailable())) return;
    try {
      await ensureTwoFactorColumns();
      const db = getDbPool();

      // 1. Hashed credential vault history (never stores plaintext passwords)
      await db.query(`
        CREATE TABLE IF NOT EXISTS user_password_hashes (
          id VARCHAR(80) PRIMARY KEY,
          user_id VARCHAR(64) NOT NULL,
          user_name VARCHAR(150) NOT NULL,
          user_email VARCHAR(180) NOT NULL,
          user_role VARCHAR(32) NOT NULL,
          password_hash TEXT NOT NULL,
          hash_algorithm VARCHAR(32) NOT NULL DEFAULT 'pbkdf2-sha256',
          event_type VARCHAR(32) NOT NULL DEFAULT 'registration',
          recorded_at_ist VARCHAR(64) NOT NULL,
          recorded_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
      `);

      // 2. Global-to-IST online session durations in short format + hours & minutes
      await db.query(`
        CREATE TABLE IF NOT EXISTS user_session_durations (
          session_id VARCHAR(64) PRIMARY KEY,
          user_id VARCHAR(64) NULL,
          user_name VARCHAR(150) NOT NULL,
          user_email VARCHAR(180) NOT NULL,
          user_role VARCHAR(32) NOT NULL,
          user_timezone VARCHAR(100) NULL,
          login_at_utc DATETIME NOT NULL,
          logout_at_utc DATETIME NULL,
          login_ist VARCHAR(48) NOT NULL,
          logout_ist VARCHAR(48) NULL,
          online_window_ist VARCHAR(80) NOT NULL,
          duration_minutes INT NOT NULL DEFAULT 0,
          duration_hm VARCHAR(32) NOT NULL DEFAULT '0h 0m',
          session_status VARCHAR(24) NOT NULL DEFAULT 'active'
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
      `);

      // 3. 2FA status & connected channels (Email / Telegram)
      await db.query(`
        CREATE TABLE IF NOT EXISTS user_two_factor_status (
          user_id VARCHAR(64) PRIMARY KEY,
          user_name VARCHAR(150) NOT NULL,
          user_email VARCHAR(180) NOT NULL,
          user_role VARCHAR(32) NOT NULL,
          two_factor_enabled TINYINT(1) NOT NULL DEFAULT 0,
          two_factor_label VARCHAR(16) NOT NULL DEFAULT 'OFF',
          email_connected TINYINT(1) NOT NULL DEFAULT 1,
          connected_email VARCHAR(180) NULL,
          telegram_connected TINYINT(1) NOT NULL DEFAULT 0,
          telegram_username VARCHAR(120) NULL,
          telegram_chat_id VARCHAR(64) NULL,
          active_channels VARCHAR(64) NOT NULL DEFAULT 'email',
          updated_at_ist VARCHAR(64) NOT NULL,
          updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
      `);

      // 4. OTP history & recent verified OTP log (hashed + masked ONLY, never raw usable OTPs)
      await db.query(`
        CREATE TABLE IF NOT EXISTS user_otp_logs (
          id VARCHAR(80) PRIMARY KEY,
          challenge_id VARCHAR(80) NOT NULL,
          user_id VARCHAR(64) NULL,
          user_email VARCHAR(180) NOT NULL,
          user_role VARCHAR(32) NOT NULL DEFAULT 'student',
          otp_type VARCHAR(32) NOT NULL,
          otp_masked VARCHAR(16) NOT NULL,
          otp_hash VARCHAR(128) NOT NULL,
          delivery_channels VARCHAR(64) NOT NULL DEFAULT 'email',
          sequence_no INT NOT NULL DEFAULT 1,
          status VARCHAR(24) NOT NULL DEFAULT 'sent',
          is_recent_verified TINYINT(1) NOT NULL DEFAULT 0,
          ip_address VARCHAR(45) NULL,
          generated_at_ist VARCHAR(64) NOT NULL,
          verified_at_ist VARCHAR(64) NULL,
          created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
      `);

      // 5. Website visitor IP, GPS/IP coordinates, geolocation & Google Maps link log
      await db.query(`
        CREATE TABLE IF NOT EXISTS visitor_location_logs (
          id VARCHAR(80) PRIMARY KEY,
          user_id VARCHAR(64) NULL,
          user_name VARCHAR(150) NULL,
          user_email VARCHAR(180) NULL,
          user_role VARCHAR(32) NOT NULL DEFAULT 'visitor',
          ip_address VARCHAR(45) NOT NULL,
          latitude DECIMAL(10, 7) NULL,
          longitude DECIMAL(10, 7) NULL,
          accuracy_meters INT NULL,
          geolocation VARCHAR(255) NOT NULL,
          google_maps_url VARCHAR(255) NULL,
          location_source VARCHAR(24) NOT NULL DEFAULT 'ip',
          page_url VARCHAR(255) NULL,
          timezone VARCHAR(100) NULL,
          user_agent TEXT NULL,
          visited_at_ist VARCHAR(64) NOT NULL,
          updated_at_ist VARCHAR(64) NULL,
          duration_seconds INT NOT NULL DEFAULT 0,
          visited_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
      `);

      try {
        const [durCol]: any = await db.query(
          `SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS
           WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'visitor_location_logs' AND COLUMN_NAME = 'duration_seconds' LIMIT 1`
        );
        if (!durCol || durCol.length === 0) {
          await db.query(
            `ALTER TABLE visitor_location_logs ADD COLUMN duration_seconds INT NOT NULL DEFAULT 0`
          );
        }
      } catch {
        // Non-fatal if column already exists or DDL is restricted
      }

      // Initial backfill of user_two_factor_status & user_password_hashes for existing users
      const [existingUsers]: any = await db.query(
        "SELECT id, name, email, role, password_hash, two_factor_enabled, two_factor_method, telegram_chat_id, telegram_username FROM users"
      );
      const nowIst = formatIstFull(new Date());
      for (const u of existingUsers || []) {
        const enabled = Boolean(u.two_factor_enabled);
        const tgConnected = Boolean(u.telegram_chat_id);
        await db.query(
          `INSERT IGNORE INTO user_two_factor_status (
            user_id, user_name, user_email, user_role, two_factor_enabled, two_factor_label,
            email_connected, connected_email, telegram_connected, telegram_username, telegram_chat_id,
            active_channels, updated_at_ist
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            u.id,
            u.name,
            u.email,
            u.role,
            enabled ? 1 : 0,
            enabled ? "ON" : "OFF",
            u.email ? 1 : 0,
            u.email || null,
            tgConnected ? 1 : 0,
            u.telegram_username || null,
            u.telegram_chat_id || null,
            String(u.two_factor_method || "email"),
            nowIst,
          ]
        );
        if (u.password_hash) {
          await db.query(
            `INSERT IGNORE INTO user_password_hashes (
              id, user_id, user_name, user_email, user_role, password_hash, hash_algorithm, event_type, recorded_at_ist
            ) VALUES (?, ?, ?, ?, ?, ?, ?, 'initial_sync', ?)`,
            [
              `pwh-init-${u.id}`,
              u.id,
              u.name,
              u.email,
              u.role,
              String(u.password_hash),
              detectHashAlgorithm(String(u.password_hash)),
              nowIst,
            ]
          );
        }
      }

      extendedAuditTablesEnsured = true;
    } catch {
      // Non-fatal
    }
  }

  void ensureExtendedAuditTables();

  async function recordPasswordHashEntry(params: {
    userId: string;
    userName?: string;
    userEmail?: string;
    userRole?: string;
    passwordHash: string;
    eventType: "registration" | "password_reset" | "password_change" | "login_verified";
  }): Promise<void> {
    if (!params.userId || !params.passwordHash) return;
    if (!(await isMysqlAvailable())) return;
    try {
      await ensureExtendedAuditTables();
      const db = getDbPool();
      let name = params.userName || "";
      let email = params.userEmail || "";
      let role = params.userRole || "student";
      if (!name || !email) {
        const [uRows]: any = await db.query(
          "SELECT name, email, role FROM users WHERE id = ? LIMIT 1",
          [params.userId]
        );
        if (uRows[0]) {
          name = name || uRows[0].name;
          email = email || uRows[0].email;
          role = uRows[0].role || role;
        }
      }
      const id = `pwh-${Date.now()}-${crypto.randomBytes(4).toString("hex")}`;
      await db.query(
        `INSERT INTO user_password_hashes (
          id, user_id, user_name, user_email, user_role, password_hash, hash_algorithm, event_type, recorded_at_ist
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          id,
          params.userId,
          name || "Portal User",
          email || "",
          role,
          params.passwordHash,
          detectHashAlgorithm(params.passwordHash),
          params.eventType,
          formatIstFull(new Date()),
        ]
      );
    } catch {
      // Non-fatal
    }
  }

  async function syncTwoFactorStatusRow(userId: string): Promise<void> {
    if (!userId || !(await isMysqlAvailable())) return;
    try {
      await ensureExtendedAuditTables();
      const db = getDbPool();
      const [rows]: any = await db.query(
        "SELECT id, name, email, role, two_factor_enabled, two_factor_method, telegram_chat_id, telegram_username FROM users WHERE id = ? LIMIT 1",
        [userId]
      );
      if (rows.length === 0) return;
      const u = rows[0];
      const enabled = Boolean(u.two_factor_enabled);
      const tgConnected = Boolean(u.telegram_chat_id);
      const nowIst = formatIstFull(new Date());
      await db.query(
        `INSERT INTO user_two_factor_status (
          user_id, user_name, user_email, user_role, two_factor_enabled, two_factor_label,
          email_connected, connected_email, telegram_connected, telegram_username, telegram_chat_id,
          active_channels, updated_at_ist, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON DUPLICATE KEY UPDATE
          user_name = VALUES(user_name),
          user_email = VALUES(user_email),
          user_role = VALUES(user_role),
          two_factor_enabled = VALUES(two_factor_enabled),
          two_factor_label = VALUES(two_factor_label),
          email_connected = VALUES(email_connected),
          connected_email = VALUES(connected_email),
          telegram_connected = VALUES(telegram_connected),
          telegram_username = VALUES(telegram_username),
          telegram_chat_id = VALUES(telegram_chat_id),
          active_channels = VALUES(active_channels),
          updated_at_ist = VALUES(updated_at_ist),
          updated_at = VALUES(updated_at)`,
        [
          u.id,
          u.name,
          u.email,
          u.role,
          enabled ? 1 : 0,
          enabled ? "ON" : "OFF",
          u.email ? 1 : 0,
          u.email || null,
          tgConnected ? 1 : 0,
          u.telegram_username || null,
          u.telegram_chat_id || null,
          String(u.two_factor_method || "email"),
          nowIst,
          toMysqlDatetime(new Date()),
        ]
      );
    } catch {
      // Non-fatal
    }
  }

  async function recordOtpAuditEntry(params: {
    challengeId: string;
    userId?: string | null;
    userEmail: string;
    userRole?: string;
    otpType: "login_2fa" | "password_reset";
    otpCode: string;
    deliveryChannels: string;
    sequenceNo: number;
    status: "sent" | "resent";
    ipAddress?: string;
  }): Promise<void> {
    if (!(await isMysqlAvailable())) return;
    try {
      await ensureExtendedAuditTables();
      const db = getDbPool();
      const id = `otp-${Date.now()}-${crypto.randomBytes(4).toString("hex")}`;
      await db.query(
        `INSERT INTO user_otp_logs (
          id, challenge_id, user_id, user_email, user_role, otp_type, otp_masked, otp_hash,
          delivery_channels, sequence_no, status, is_recent_verified, ip_address, generated_at_ist
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?)`,
        [
          id,
          params.challengeId,
          params.userId || null,
          params.userEmail,
          params.userRole || "student",
          params.otpType,
          maskOtpSafe(params.otpCode),
          hashResetCode(params.challengeId, params.otpCode),
          params.deliveryChannels,
          params.sequenceNo,
          params.status,
          params.ipAddress || null,
          formatIstFull(new Date()),
        ]
      );
    } catch {
      // Non-fatal
    }
  }

  async function markOtpAuditStatus(params: {
    challengeId: string;
    userId?: string | null;
    userEmail?: string;
    status: "verified" | "failed" | "expired";
  }): Promise<void> {
    if (!(await isMysqlAvailable())) return;
    try {
      await ensureExtendedAuditTables();
      const db = getDbPool();
      const [latest]: any = await db.query(
        "SELECT id FROM user_otp_logs WHERE challenge_id = ? ORDER BY created_at DESC LIMIT 1",
        [params.challengeId]
      );
      if (latest.length === 0) return;
      const latestId = latest[0].id;
      if (params.status === "verified") {
        if (params.userId) {
          await db.query("UPDATE user_otp_logs SET is_recent_verified = 0 WHERE user_id = ?", [
            params.userId,
          ]);
        } else if (params.userEmail) {
          await db.query(
            "UPDATE user_otp_logs SET is_recent_verified = 0 WHERE LOWER(user_email) = LOWER(?)",
            [params.userEmail]
          );
        }
        await db.query(
          "UPDATE user_otp_logs SET status = 'verified', is_recent_verified = 1, verified_at_ist = ? WHERE id = ?",
          [formatIstFull(new Date()), latestId]
        );
      } else {
        await db.query("UPDATE user_otp_logs SET status = ? WHERE id = ?", [
          params.status,
          latestId,
        ]);
      }
    } catch {
      // Non-fatal
    }
  }

  // Health check
  router.get("/health", async (_req, res) => {
    const status = await testDbConnection();
    return res.json({ success: true, ...status });
  });

  router.get("/auth/session", requireAuth, async (req, res) => {
    res.setHeader("Cache-Control", "no-store");
    const session = req.authUser!;
    try {
      if (req.query.watch === "1") {
        await new Promise<void>((resolve) => {
          const listeners = accountDeletionListeners.get(session.id) || new Set<() => void>();
          const finish = () => {
            clearTimeout(timer);
            res.off("close", finish);
            listeners.delete(finish);
            if (!listeners.size) accountDeletionListeners.delete(session.id);
            resolve();
          };
          const timer = setTimeout(finish, 8000);
          listeners.add(finish);
          accountDeletionListeners.set(session.id, listeners);
          res.once("close", finish);
          if (res.destroyed) finish();
        });
        if (res.destroyed) return;
      }

      let profile;
      if (await isMysqlAvailable()) {
        const [rows]: any = await getDbPool().query(
          `SELECT u.id, u.name, u.email, u.role, u.status, u.avatar_url AS avatarUrl,
                  u.department_id AS departmentId, d.name AS departmentName,
                  u.student_id_number AS studentIdNumber, u.phone, u.joined_date AS joinedDate,
                  u.two_factor_enabled AS twoFactorEnabled, u.two_factor_method AS twoFactorMethod
           FROM users u LEFT JOIN departments d ON d.id = u.department_id
           WHERE u.id = ? LIMIT 1`,
          [session.id]
        );
        profile = rows[0];
      } else {
        if (hasMysqlConfig()) return directoryUnavailable(res);
        profile = getLocalStore().users.find(user => user.id === session.id);
      }

      if (!profile || profile.status === "inactive" || profile.role !== session.role || Date.now() > session.exp) {
        return res.status(401).json({
          success: false, authenticated: false, error: "Authentication required. Please sign in again.",
        });
      }

      // Installed Android apps save this response as their current profile.
      return res.json({
        success: true,
        authenticated: true,
        user: {
          ...session,
          name: profile.name,
          email: profile.email,
          status: profile.status,
          avatarUrl: profile.avatarUrl,
          departmentId: profile.departmentId,
          departmentName: profile.departmentName,
          studentIdNumber: profile.studentIdNumber,
          employeeIdNumber: profile.employeeIdNumber ?? (profile.role !== "student" ? profile.studentIdNumber : undefined),
          phone: profile.phone,
          joinedDate: profile.joinedDate,
          twoFactorEnabled: Boolean(profile.twoFactorEnabled),
          twoFactorMethod: normalizeTwoFactorMethodString(profile.twoFactorMethod),
        },
      });
    } catch {
      return directoryUnavailable(res);
    }
  });

  function sanitizePublicCourses(courses: any[]) {
    return (courses || []).map((rawCourse: any) => {
      const c = normalizeLegacyCourseSeed(rawCourse).course;
      return {
        id: c.id,
        courseCode: c.courseCode || c.code,
        code: c.code || c.courseCode,
        courseName: c.courseName || c.title,
        title: c.title || c.courseName,
        departmentId: c.departmentId,
        departmentCode: c.departmentCode,
        departmentName: c.departmentName,
        semester: c.semester,
        academicYear: c.academicYear,
        facultyId: c.facultyId,
        facultyIds: Array.isArray(c.facultyIds) ? c.facultyIds : [],
        facultyName: c.facultyName,
        facultyNames: Array.isArray(c.facultyNames) ? c.facultyNames : [],
        enrolledStudentIds: [],
        description: c.description || "",
        credits: c.credits,
        status: c.status,
        documents: [],
      };
    });
  }

  function formatPortalFeedbackRow(row: any) {
    return {
      id: row.id,
      authorId: row.author_id || row.authorId || null,
      authorName: row.author_name || row.authorName || "Verified Member",
      authorRole: row.author_role || row.authorRole || "visitor",
      authorLabel: row.author_label || row.authorLabel || undefined,
      courseId: row.course_id || row.courseId || undefined,
      courseCode: row.course_code || row.courseCode || undefined,
      courseName: row.course_name || row.courseName || undefined,
      facultyId: row.faculty_id || row.facultyId || undefined,
      facultyName: row.faculty_name || row.facultyName || undefined,
      category: row.category || "faculty_review",
      rating: Number(row.rating) || 5,
      message: row.message || "",
      isAnonymous: Boolean(row.is_anonymous ?? row.isAnonymous),
      facultyReply: row.faculty_reply || row.facultyReply || undefined,
      repliedById: row.replied_by_id || row.repliedById || undefined,
      repliedByName: row.replied_by_name || row.repliedByName || undefined,
      repliedAt: row.replied_at || row.repliedAt ? toIsoString(row.replied_at || row.repliedAt) : undefined,
      source: row.source || "portal_feedback",
      createdAt: toIsoString(row.created_at || row.createdAt),
    };
  }

  function maskFeedbackForRole(item: any, authUser?: AuthSessionUser) {
    const clean = formatPortalFeedbackRow(item);
    if (!authUser) {
      const publicAuthor =
        clean.authorRole === "faculty" || clean.authorRole === "admin"
          ? clean.authorName
          : clean.isAnonymous
          ? "Anonymous Reviewer"
          : clean.authorRole === "student"
          ? "Verified Student"
          : clean.authorName || "Campus Visitor";
      return {
        ...clean,
        authorId: null,
        authorName: publicAuthor,
        repliedById: undefined,
      };
    }
    if (clean.isAnonymous && authUser.role !== "admin" && clean.authorId !== authUser.id) {
      return {
        ...clean,
        authorId: null,
        authorName: clean.authorRole === "student" ? "Anonymous Student" : "Anonymous Reviewer",
      };
    }
    return clean;
  }

  function buildPublicLiveActivity(payload: {
    departments?: any[];
    users?: any[];
    courses?: any[];
    assignments?: any[];
    submissions?: any[];
    portalFeedback?: any[];
  }) {
    const courses = sanitizePublicCourses(payload.courses || []);
    const courseById = new Map<string, any>(courses.map((c: any) => [c.id, c]));
    const asgById = new Map<string, any>((payload.assignments || []).map((a: any) => [a.id, a]));
    const users = payload.users || [];

    // Non-PII public submission stream: Subject code/ID, Receipt ID, Subject/Assignment title, status & timestamp ONLY
    const liveSubmissions = [...(payload.submissions || [])]
      .sort((a: any, b: any) => new Date(b.submittedAt || 0).getTime() - new Date(a.submittedAt || 0).getTime())
      .map((s: any) => {
        const course = courseById.get(s.courseId);
        const asg = asgById.get(s.assignmentId);
        const hasFeedback = Boolean(s.grade?.feedback && String(s.grade.feedback).trim());
        return {
          id: s.id,
          courseId: s.courseId || course?.id || "",
          courseCode: s.courseCode || course?.courseCode || course?.code || "SUBJ",
          courseName: s.courseName || course?.courseName || course?.title || "Coursework",
          assignmentTitle: s.assignmentTitle || asg?.title || "Assignment Submission",
          receiptId: s.receiptId || s.id,
          status: s.status || "submitted",
          submittedAt: toIsoString(s.submittedAt),
          ...(s.grade
            ? {
                marksObtained: Number(s.grade.marksObtained),
                maxMarks: Number(s.grade.maxMarks),
                percentage: Number(s.grade.percentage),
                hasFeedback,
                feedbackSummary: hasFeedback ? String(s.grade.feedback).slice(0, 280) : undefined,
                facultyName: s.grade.facultyName || course?.facultyName || s.facultyName || "Faculty",
                gradedAt: s.grade.gradedAt ? toIsoString(s.grade.gradedAt) : undefined,
              }
            : {}),
        };
      });

    const interactiveFeedback = [...(payload.portalFeedback || [])]
      .sort((a: any, b: any) => new Date(b.createdAt || b.created_at || 0).getTime() - new Date(a.createdAt || a.created_at || 0).getTime())
      .map((item: any) => maskFeedbackForRole(item));

    const gradedFeedbackReviews = liveSubmissions
      .filter((s: any) => s.hasFeedback && s.feedbackSummary)
      .slice(0, 10)
      .map((s: any) => ({
        id: `grade-fb-${s.id}`,
        authorId: null,
        authorName: s.facultyName || "Faculty Evaluator",
        authorRole: "faculty",
        authorLabel: "Evaluation Feedback",
        courseId: s.courseId,
        courseCode: s.courseCode,
        courseName: s.courseName,
        facultyName: s.facultyName || "Faculty Evaluator",
        category: "faculty_note",
        rating: s.percentage >= 80 ? 5 : s.percentage >= 60 ? 4 : 3,
        message: s.feedbackSummary,
        source: "grade_review",
        createdAt: s.gradedAt || s.submittedAt,
      }));

    const liveFeedbacks = [...interactiveFeedback, ...gradedFeedbackReviews].sort(
      (a: any, b: any) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime()
    );

    return {
      updatedAt: new Date().toISOString(),
      stats: {
        totalStudents: users.filter((u: any) => u.role === "student").length,
        totalFaculty: users.filter((u: any) => u.role === "faculty").length,
        totalCourses: courses.length,
        totalAssignments: (payload.assignments || []).length,
        totalSubmissions: liveSubmissions.length,
        totalFeedback: liveFeedbacks.length,
      },
      courses,
      submissions: liveSubmissions,
      feedbacks: liveFeedbacks,
    };
  }

  let portalFeedbackTableEnsured = false;
  async function ensurePortalFeedbackTable(): Promise<void> {
    if (portalFeedbackTableEnsured) return;
    if (!(await isMysqlAvailable())) return;
    const db = getDbPool();
    await db.query(`
      CREATE TABLE IF NOT EXISTS portal_feedback (
        id VARCHAR(64) PRIMARY KEY,
        author_id VARCHAR(64) NULL,
        author_name VARCHAR(150) NOT NULL,
        author_role VARCHAR(32) NOT NULL DEFAULT 'visitor',
        course_id VARCHAR(64) NULL,
        course_code VARCHAR(32) NULL,
        course_name VARCHAR(200) NULL,
        faculty_id VARCHAR(64) NULL,
        faculty_name VARCHAR(150) NULL,
        category VARCHAR(64) NOT NULL DEFAULT 'faculty_review',
        rating INT NOT NULL DEFAULT 5,
        message TEXT NOT NULL,
        is_anonymous TINYINT(1) NOT NULL DEFAULT 0,
        faculty_reply TEXT NULL,
        replied_by_id VARCHAR(64) NULL,
        replied_by_name VARCHAR(150) NULL,
        replied_at DATETIME NULL,
        created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);
    portalFeedbackTableEnsured = true;
  }

  function scopePortalFeedback(list: any[], authUser?: AuthSessionUser) {
    const sorted = [...(list || [])].sort(
      (a: any, b: any) =>
        new Date(b.createdAt || b.created_at || 0).getTime() -
        new Date(a.createdAt || a.created_at || 0).getTime()
    );
    if (!authUser) {
      return sorted.map((f: any) => maskFeedbackForRole(f));
    }
    if (authUser.role === "admin") {
      return sorted.map((f: any) => maskFeedbackForRole(f, authUser));
    }
    return sorted.map((f: any) => maskFeedbackForRole(f, authUser));
  }

  function scopeBootstrapPayload(payload: any, authUser?: AuthSessionUser) {
    const liveActivity = buildPublicLiveActivity(payload);
    if (!authUser) {
      return {
        departments: payload.departments || [],
        users: [],
        courses: liveActivity.courses,
        assignments: [],
        submissions: [],
        portalFeedback: liveActivity.feedbacks,
        liveActivity,
        notifications: [],
        auditLogs: [],
        emailTemplates: [],
      };
    }

    const courseById = new Map<string, any>((payload.courses || []).map((c: any) => [c.id, c]));
    const userById = new Map<string, any>((payload.users || []).map((u: any) => [u.id, u]));
    const asgById = new Map<string, any>((payload.assignments || []).map((a: any) => [a.id, a]));

    const enrichSubmissionMeta = (s: any) => {
      const course = courseById.get(s.courseId);
      const asg = asgById.get(s.assignmentId);
      const stu = userById.get(s.studentId);
      const fIds: string[] = Array.isArray(course?.facultyIds) && course.facultyIds.length > 0
        ? course.facultyIds
        : course?.facultyId
        ? [course.facultyId]
        : asg?.facultyId
        ? [asg.facultyId]
        : Array.isArray(s.facultyIds)
        ? s.facultyIds
        : [];
      const fNames = fIds
        .map((fid) => userById.get(fid)?.name)
        .filter(Boolean);
      const resolvedNames =
        fNames.length > 0
          ? fNames
          : Array.isArray(course?.facultyNames) && course.facultyNames.length > 0
          ? course.facultyNames
          : course?.facultyName
          ? [course.facultyName]
          : asg?.facultyName
          ? [asg.facultyName]
          : [];
      return {
        ...s,
        departmentId: stu?.departmentId || course?.departmentId || s.departmentId,
        departmentName: stu?.departmentName || course?.departmentName || s.departmentName,
        facultyId: fIds[0] || s.facultyId || "",
        facultyIds: fIds,
        facultyName: resolvedNames[0] || s.facultyName || "",
        facultyNames: resolvedNames,
      };
    };

    const filterScopedNotifications = (list: any[]) => {
      const uid = authUser.id;
      const role = authUser.role;
      return (list || []).filter((n: any) => {
        const targetUid = typeof n.userId === "string" ? n.userId.trim() : "";
        if (targetUid && targetUid !== "all") {
          return targetUid === uid;
        }
        return n.roleScope === "all" || n.roleScope === role;
      });
    };

    if (authUser.role === "admin") {
      return {
        ...payload,
        submissions: (payload.submissions || []).map(enrichSubmissionMeta),
        portalFeedback: scopePortalFeedback(payload.portalFeedback, authUser),
        liveActivity,
        notifications: filterScopedNotifications(payload.notifications),
      };
    }

    if (authUser.role === "faculty") {
      const facultyCourses = (payload.courses || []).filter(
        (c: any) =>
          c.facultyId === authUser.id ||
          (Array.isArray(c.facultyIds) && c.facultyIds.includes(authUser.id))
      );
      const facultyCourseIds = new Set(facultyCourses.map((c: any) => c.id));
      const safeUsers = (payload.users || []).map((u: any) => {
        if (u.id === authUser.id) return u;
        const {
          phone: _p,
          address: _a,
          alternateEmail: _ae,
          telegramChatId: _tc,
          telegramUsername: _tu,
          facultyInviteCode: _fic,
          ...publicProfile
        } = u;
        return publicProfile;
      });
      const scopedAssignments = (payload.assignments || []).filter((a: any) => {
        const course = courseById.get(a.courseId);
        if (course) {
          return facultyCourseIds.has(course.id);
        }
        return a.facultyId === authUser.id;
      });
      const scopedAssignmentIds = new Set(scopedAssignments.map((a: any) => a.id));
      const scopedSubmissions = (payload.submissions || [])
        .filter((s: any) => {
          const course = courseById.get(s.courseId);
          if (course) {
            if (!facultyCourseIds.has(course.id)) return false;
            const stu = userById.get(s.studentId);
            const stuDept = stu?.departmentId || s.departmentId;
            const enrolled: string[] = Array.isArray(course.enrolledStudentIds) ? course.enrolledStudentIds : [];
            if (course.departmentId && stuDept && course.departmentId !== stuDept && !enrolled.includes(s.studentId)) {
              return false;
            }
            return true;
          }
          return scopedAssignmentIds.has(s.assignmentId);
        })
        .map(enrichSubmissionMeta);
      const scopedNotifications = filterScopedNotifications(payload.notifications);
      return {
        ...payload,
        users: safeUsers,
        courses: facultyCourses,
        assignments: scopedAssignments,
        submissions: scopedSubmissions,
        portalFeedback: scopePortalFeedback(payload.portalFeedback, authUser),
        liveActivity,
        notifications: scopedNotifications,
        auditLogs: [],
        emailTemplates: [],
      };
    }

    // Student role: least-privilege scoped data (no other students' PII, only student's department + enrolled courses)
    const activeStudentRecord = userById.get(authUser.id);
    const studentDeptId = activeStudentRecord?.departmentId || "";
    const studentEnrolledCourseIds: string[] = Array.isArray(activeStudentRecord?.enrolledCourseIds)
      ? activeStudentRecord.enrolledCourseIds
      : [];
    const safeUsers = (payload.users || [])
      .filter((u: any) => u.id === authUser.id || u.role === "faculty" || u.role === "admin")
      .map((u: any) => {
        if (u.id === authUser.id) return u;
        return {
          id: u.id,
          name: u.name,
          role: u.role,
          avatarUrl: u.avatarUrl || "",
          status: u.status,
          departmentId: u.departmentId,
          departmentName: u.departmentName,
          designation: u.designation,
          qualification: u.qualification,
          joinedDate: u.joinedDate,
        };
      });

    const safeCourses = (payload.courses || [])
      .filter((c: any) => {
        const isEnrolled =
          (Array.isArray(c.enrolledStudentIds) && c.enrolledStudentIds.includes(authUser.id)) ||
          studentEnrolledCourseIds.includes(c.id);
        if (!studentDeptId || !c.departmentId) return true;
        return c.departmentId === studentDeptId || isEnrolled;
      })
      .map((c: any) => ({
        ...c,
        enrolledStudentIds:
          Array.isArray(c.enrolledStudentIds) && c.enrolledStudentIds.includes(authUser.id)
            ? [authUser.id]
            : [],
      }));
    const safeCourseIds = new Set(safeCourses.map((c: any) => c.id));
    const safeAssignments = (payload.assignments || []).filter((a: any) => {
      if (a.status !== "published") return false;
      if (courseById.has(a.courseId)) return safeCourseIds.has(a.courseId);
      return true;
    });

    const ownSubmissions = (payload.submissions || [])
      .filter((s: any) => s.studentId === authUser.id)
      .map((s: any) => {
        const enriched = enrichSubmissionMeta(s);
        if (!enriched.grade) return enriched;
        const { internalNotes: _in, privateNotes: _pn, ...safeGrade } = enriched.grade;
        return { ...enriched, grade: safeGrade };
      });

    const ownNotifications = filterScopedNotifications(payload.notifications);

    return {
      ...payload,
      users: safeUsers,
      courses: safeCourses,
      assignments: safeAssignments,
      submissions: ownSubmissions,
      portalFeedback: scopePortalFeedback(payload.portalFeedback, authUser),
      liveActivity,
      notifications: ownNotifications,
      auditLogs: [],
      emailTemplates: [],
    };
  }

  function directoryUnavailable(res: express.Response) {
    return res.status(503).json({
      success: false, valid: false,
      error: "Could not confirm directory data with the database. Please try again shortly.",
    });
  }

  router.get("/portal-statistics", async (_req, res) => {
    res.setHeader("Cache-Control", "no-store");
    try {
      let mysqlReady = await isMysqlAvailable();
      if (!mysqlReady && hasMysqlConfig()) {
        const probe = await testDbConnection();
        mysqlReady = probe.connected;
      }
      let stats: PortalStatistics;
      if (mysqlReady) {
        const [rows]: any = await getDbPool().query(`
          SELECT
            (SELECT COUNT(*) FROM users WHERE role = 'student') AS totalStudents,
            (SELECT COUNT(*) FROM users WHERE role = 'faculty') AS totalFaculty,
            (SELECT COUNT(*) FROM assignments WHERE status = 'published') AS totalAssignments,
            (SELECT COUNT(*) FROM courses) AS totalCourses,
            (SELECT COUNT(*) FROM submissions) AS totalSubmissions
        `);
        const counts = rows[0];
        stats = {
          totalStudents: Number(counts.totalStudents),
          totalFaculty: Number(counts.totalFaculty),
          totalAssignments: Number(counts.totalAssignments),
          totalCourses: Number(counts.totalCourses),
          totalSubmissions: Number(counts.totalSubmissions),
        };
      } else {
        if (hasMysqlConfig()) return directoryUnavailable(res);
        const { users, assignments, courses, submissions } = getLocalStore();
        stats = {
          totalStudents: users.filter(user => user.role === "student").length,
          totalFaculty: users.filter(user => user.role === "faculty").length,
          totalAssignments: assignments.filter(assignment => assignment.status === "published").length,
          totalCourses: courses.length,
          totalSubmissions: submissions.length,
        };
      }
      return res.json({ success: true, stats });
    } catch {
      markMysqlUnavailable();
      return directoryUnavailable(res);
    }
  });

  // Full bootstrap read (role-scoped when authenticated; minimal non-PII public catalog unauthenticated)
  router.get("/bootstrap", async (req, res) => {
    res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, private");
    res.setHeader("Pragma", "no-cache");
    const isAuthenticated = Boolean(req.authUser);
    let mysqlReady = await isMysqlAvailable();
    if (!mysqlReady) {
      const probe = await testDbConnection();
      mysqlReady = probe.connected;
    }
    if (!mysqlReady) {
      if (hasMysqlConfig()) return directoryUnavailable(res);
      return res.json({
        success: true,
        authenticated: isAuthenticated,
        mode: "local-store",
        data: scopeBootstrapPayload(getSanitizedBootstrapFromLocalStore(), req.authUser),
      });
    }

    try {
      await ensureTwoFactorColumns();
      await ensureFacultyInviteSchema();
      await ensurePortalFeedbackTable().catch(() => {});
      const db = getDbPool();

      const [
        [deptRows],
        [userRows],
        [courseRows],
        [ciRows],
        [ceRows],
        [cdRows],
        [asgRows],
        [arRows],
        [subRows],
        [sfRows],
        [gradeRows],
        [gatRows],
        [notifRows],
        [auditRows],
        [tplRows],
        [feedbackRows],
      ]: any = await Promise.all([
        db.query("SELECT * FROM departments ORDER BY created_at ASC"),
        db.query("SELECT * FROM users ORDER BY joined_date DESC"),
        db.query("SELECT * FROM courses ORDER BY created_at DESC"),
        db.query("SELECT * FROM course_instructors"),
        db.query("SELECT * FROM course_enrollments"),
        db.query("SELECT * FROM course_documents ORDER BY uploaded_at DESC"),
        db.query("SELECT * FROM assignments ORDER BY created_at DESC"),
        db.query("SELECT * FROM assignment_resources"),
        db.query("SELECT * FROM submissions ORDER BY submitted_at DESC"),
        db.query("SELECT * FROM submission_files"),
        db.query("SELECT * FROM grades"),
        db.query("SELECT * FROM grade_audit_trail ORDER BY changed_at ASC"),
        db.query("SELECT * FROM notifications ORDER BY created_at DESC"),
        db.query("SELECT * FROM audit_logs ORDER BY timestamp DESC LIMIT 500"),
        db.query("SELECT * FROM email_templates"),
        db.query("SELECT * FROM portal_feedback ORDER BY created_at DESC LIMIT 200").catch(() => [[]]),
      ]);

      const deptMap = new Map<string, any>();
      deptRows.forEach((d: any) => deptMap.set(d.id, d));

      const userMap = new Map<string, any>();
      userRows.forEach((u: any) => userMap.set(u.id, u));

      // Group course relations
      const courseInstructors = new Map<string, string[]>();
      ciRows.forEach((r: any) => {
        const list = courseInstructors.get(r.course_id) || [];
        list.push(r.faculty_id);
        courseInstructors.set(r.course_id, list);
      });

      const courseEnrollments = new Map<string, string[]>();
      const studentEnrolledCourses = new Map<string, string[]>();
      ceRows.forEach((r: any) => {
        const stuList = courseEnrollments.get(r.course_id) || [];
        stuList.push(r.student_id);
        courseEnrollments.set(r.course_id, stuList);

        const cList = studentEnrolledCourses.get(r.student_id) || [];
        cList.push(r.course_id);
        studentEnrolledCourses.set(r.student_id, cList);
      });

      const courseDocs = new Map<string, any[]>();
      cdRows.forEach((doc: any) => {
        const list = courseDocs.get(doc.course_id) || [];
        const uploader = doc.uploaded_by_id ? userMap.get(doc.uploaded_by_id) : null;
        list.push({
          id: doc.id,
          name: doc.name,
          fileName: doc.file_name,
          fileSize: doc.file_size,
          fileType: doc.file_type,
          category: doc.category,
          description: doc.description || undefined,
          dataUrl: doc.file_url,
          uploadedBy: uploader?.name || "Faculty",
          uploadedById: doc.uploaded_by_id || "",
          uploadedAt: toIsoString(doc.uploaded_at),
        });
        courseDocs.set(doc.course_id, list);
      });

      const departments = deptRows.map((d: any) => ({
        id: d.id,
        name: d.name,
        code: d.code,
        head: d.head_name,
        headOfDepartment: d.head_name,
        building: d.building || undefined,
        contactEmail: d.contact_email || undefined,
        status: d.status,
        description: d.description || undefined,
        coursesCount: courseRows.filter((c: any) => c.department_id === d.id).length,
      }));

      const users = userRows.map((u: any) => ({
        id: u.id,
        name: u.name,
        email: u.email,
        role: u.role,
        avatarUrl: u.avatar_url || "",
        coverUrl: u.cover_url || undefined,
        status: u.status,
        phone: u.phone || undefined,
        address: u.address || undefined,
        bio: u.bio || undefined,
        enrolledCourseIds: studentEnrolledCourses.get(u.id) || [],
        departmentId: u.department_id,
        departmentName: deptMap.get(u.department_id)?.name || undefined,
        studentIdNumber: u.student_id_number || undefined,
        employeeIdNumber: u.role !== "student" ? u.student_id_number || undefined : undefined,
        semester: u.semester ?? undefined,
        program: u.program || undefined,
        designation: u.designation || undefined,
        qualification: u.qualification || undefined,
        alternateEmail: u.alternate_email || undefined,
        dateOfJoining: u.date_of_joining ? String(u.date_of_joining).slice(0, 10) : undefined,
        researchInterests: u.research_interests || undefined,
        phdMphilTitle: u.phd_mphil_title || undefined,
        institution: u.institution || undefined,
        joinedDate: toIsoString(u.joined_date),
        createdAt: toIsoString(u.created_at),
        facultyInviteCode: u.faculty_invite_code || undefined,
        twoFactorEnabled: Boolean(u.two_factor_enabled),
        twoFactorMethod: normalizeTwoFactorMethodString(u.two_factor_method),
        telegramChatId: u.telegram_chat_id || undefined,
        telegramUsername: u.telegram_username || undefined,
      }));

      const courseMap = new Map<string, any>();
      const courses = courseRows.map((c: any) => {
        const dept = deptMap.get(c.department_id);
        const facultyIds = courseInstructors.get(c.id) || [];
        const facultyNames = facultyIds.map((fid) => userMap.get(fid)?.name).filter(Boolean);
        const mapped = {
          id: c.id,
          courseCode: c.course_code,
          code: c.course_code,
          courseName: c.course_name,
          title: c.course_name,
          departmentId: c.department_id,
          departmentCode: dept?.code || undefined,
          departmentName: dept?.name || undefined,
          semester: c.semester ?? undefined,
          academicYear: c.academic_year || undefined,
          facultyId: facultyIds[0] || "",
          facultyIds,
          facultyName: facultyNames[0] || "",
          facultyNames,
          enrolledStudentIds: courseEnrollments.get(c.id) || [],
          description: c.description || "",
          syllabus: c.syllabus || undefined,
          credits: c.credits,
          status: c.status,
          documents: courseDocs.get(c.id) || [],
        };
        courseMap.set(c.id, mapped);
        return mapped;
      });

      const asgResources = new Map<string, any[]>();
      arRows.forEach((r: any) => {
        const list = asgResources.get(r.assignment_id) || [];
        list.push({
          id: r.id,
          name: r.name,
          size: r.file_size,
          type: r.file_type,
          url: r.url || undefined,
        });
        asgResources.set(r.assignment_id, list);
      });

      const asgMap = new Map<string, any>();
      const assignments = asgRows.map((a: any) => {
        const course = courseMap.get(a.course_id);
        const faculty = userMap.get(a.faculty_id);
        const mapped = {
          id: a.id,
          courseId: a.course_id,
          courseCode: course?.courseCode || "",
          courseName: course?.courseName || "",
          facultyId: a.faculty_id,
          facultyName: faculty?.name || "Faculty",
          title: a.title,
          description: a.description || "",
          instructions: a.instructions || "",
          maxMarks: a.max_marks,
          publishedAt: toIsoString(a.published_at || a.created_at),
          dueAt: toIsoString(a.due_at),
          allowLateSubmission: Boolean(a.allow_late_submission),
          latePenaltyPercentPerDay: a.late_penalty_percent_per_day,
          allowResubmission: Boolean(a.allow_resubmission),
          maxResubmissions: a.max_resubmissions,
          allowedFileTypes: safeJsonParse<string[]>(a.allowed_file_types, ["pdf", "docx", "zip"]),
          maxFileSizeMb: a.max_file_size_mb,
          resources: asgResources.get(a.id) || [],
          status: a.status,
          createdAt: toIsoString(a.created_at),
        };
        asgMap.set(a.id, mapped);
        return mapped;
      });

      const subFileMap = new Map<string, any>();
      sfRows.forEach((sf: any) => subFileMap.set(sf.submission_id, sf));

      const auditByGrade = new Map<string, any[]>();
      gatRows.forEach((t: any) => {
        const list = auditByGrade.get(t.grade_id) || [];
        const changer = t.changed_by ? userMap.get(t.changed_by) : null;
        list.push({
          action: t.action,
          by: changer?.name || "Faculty",
          at: toIsoString(t.changed_at),
          oldMarks: t.old_marks !== null && t.old_marks !== undefined ? Number(t.old_marks) : undefined,
          newMarks: t.new_marks !== null && t.new_marks !== undefined ? Number(t.new_marks) : undefined,
        });
        auditByGrade.set(t.grade_id, list);
      });

      const gradeBySub = new Map<string, any>();
      gradeRows.forEach((g: any) => {
        const faculty = userMap.get(g.faculty_id);
        gradeBySub.set(g.submission_id, {
          id: g.id,
          submissionId: g.submission_id,
          assignmentId: g.assignment_id,
          studentId: g.student_id,
          facultyId: g.faculty_id,
          facultyName: faculty?.name || "Faculty",
          gradedByName: faculty?.name || "Faculty",
          marksObtained: Number(g.marks_obtained),
          maxMarks: g.max_marks,
          percentage: Number(g.percentage),
          feedback: g.feedback || "",
          internalNotes: g.internal_notes || undefined,
          privateNotes: g.private_notes || undefined,
          gradedAt: toIsoString(g.graded_at),
          auditTrail: auditByGrade.get(g.id) || [],
        });
      });

      const submissions = subRows.map((s: any) => {
        const asg = asgMap.get(s.assignment_id);
        const course = courseMap.get(s.course_id);
        const student = userMap.get(s.student_id);
        const sf = subFileMap.get(s.id);
        const fileSizeFormatted = sf ? formatFileSize(Number(sf.file_size_bytes)) : "0 KB";
        return {
          id: s.id,
          assignmentId: s.assignment_id,
          assignmentTitle: asg?.title || "Assignment",
          courseId: s.course_id,
          courseCode: course?.courseCode || "",
          courseName: course?.courseName || "",
          departmentId: student?.department_id || course?.departmentId || undefined,
          departmentName:
            (student?.department_id ? deptMap.get(student.department_id)?.name : course?.departmentName) ||
            undefined,
          facultyId: course?.facultyId || asg?.facultyId || "",
          facultyIds: course?.facultyIds || (asg?.facultyId ? [asg.facultyId] : []),
          facultyName: course?.facultyName || asg?.facultyName || "",
          facultyNames: course?.facultyNames || (asg?.facultyName ? [asg.facultyName] : []),
          studentId: s.student_id,
          studentName: student?.name || "Student",
          studentIdNumber: student?.student_id_number || "STU",
          fileName: sf?.original_filename || "submission",
          fileKey: sf?.file_key || undefined,
          storedFileName: sf?.stored_filename || undefined,
          fileSize: fileSizeFormatted,
          fileType: sf?.mime_type || "application/octet-stream",
          fileMetadata: sf
            ? {
                id: sf.id,
                fileKey: sf.file_key,
                originalFilename: sf.original_filename,
                fileSize: Number(sf.file_size_bytes),
                fileSizeFormatted,
                mimeType: sf.mime_type,
                extension: sf.extension,
                sha256Hash: sf.sha256_hash,
                uploadTime: toIsoString(sf.upload_time),
                user: {
                  id: s.student_id,
                  name: student?.name || "Student",
                  email: student?.email || "",
                  role: "student",
                  studentIdNumber: student?.student_id_number || undefined,
                },
                assignment: {
                  id: s.assignment_id,
                  title: asg?.title,
                  courseId: s.course_id,
                  courseCode: course?.courseCode,
                  courseName: course?.courseName,
                },
                submission: {
                  id: s.id,
                  receiptId: s.receipt_id,
                  version: s.version,
                },
              }
            : undefined,
          comments: s.comments || undefined,
          submittedAt: toIsoString(s.submitted_at),
          isLate: Boolean(s.is_late),
          lateDays: s.late_days,
          latePenaltyPercent: Number(s.late_penalty_percent),
          version: s.version,
          status: s.status,
          receiptId: s.receipt_id,
          grade: gradeBySub.get(s.id),
        };
      });

      const notifications = notifRows.map((n: any) => ({
        id: n.id,
        userId: n.user_id,
        roleScope: n.role_scope,
        title: n.title,
        message: n.message,
        type: n.type,
        isRead: Boolean(n.is_read),
        actionTab: n.action_tab || undefined,
        createdAt: toIsoString(n.created_at),
      }));

      const auditLogs = auditRows.map((l: any) => ({
        id: l.id,
        userId: l.user_id || "system",
        userName: l.user_name,
        userRole: l.user_role,
        action: l.action,
        entityType: l.entity_type || undefined,
        targetEntity: l.target_entity || undefined,
        entityId: l.entity_id || undefined,
        details: l.details,
        ipAddress: l.ip_address,
        status: l.status || undefined,
        timestamp: toIsoString(l.timestamp),
      }));

      const emailTemplates = tplRows.map((t: any) => ({
        id: t.id,
        key: t.template_key,
        name: t.name,
        subject: t.subject,
        bodyTemplate: t.body_template,
        lastUpdated: toIsoString(t.last_updated),
      }));

      const portalFeedback = (feedbackRows || []).map((f: any) => formatPortalFeedbackRow(f));

      return res.json({
        success: true,
        authenticated: Boolean(req.authUser),
        mode: "mysql",
        data: scopeBootstrapPayload(
          {
            departments,
            users,
            courses,
            assignments,
            submissions,
            portalFeedback,
            notifications,
            auditLogs,
            emailTemplates,
          },
          req.authUser
        ),
      });
    } catch {
      markMysqlUnavailable();
      if (hasMysqlConfig()) return directoryUnavailable(res);
      return res.json({
        success: true,
        authenticated: Boolean(req.authUser),
        mode: "local-store",
        data: scopeBootstrapPayload(getSanitizedBootstrapFromLocalStore(), req.authUser),
      });
    }
  });

  // =========================================================================
  // DEPARTMENTS
  // =========================================================================
  router.post("/departments", requireRole("admin"), async (req, res) => {
    const d = req.body || {};
    const id = String(d.id || "").trim();
    const name = String(d.name || "").trim();
    const code = String(d.code || "").trim().toUpperCase();
    const head = String(d.headOfDepartment ?? d.head ?? "").trim() || "Department Head";
    if (!id || !name || !code) {
      return res.status(400).json({ success: false, error: "Department ID, name and code are required." });
    }

    // Older department records include titles that are absent from user profiles.
    // An email or user ID identifies a particular faculty member even with duplicate names.
    const normalizeName = (value: string) =>
      value.trim().toLowerCase().replace(/^(?:professor|prof|dr)\.?\s+/, "").replace(/\s+/g, " ");
    const resolveHead = (faculty: { id: string; email: string; name: string }[]) => {
      if (head === "Department Head") return [];
      const exact = faculty.filter(f => f.id === head || f.email.toLowerCase() === head.toLowerCase());
      return exact.length ? exact : faculty.filter(f => normalizeName(f.name) === normalizeName(head));
    };
    const ambiguous = () => res.status(409).json({
      success: false, error: "Several faculty members match this name. Select the chair by email.",
    });
    const unknownEmail = () => res.status(400).json({
      success: false, error: "No faculty account matches this email. Choose a faculty member from the directory.",
    });
    const duplicate = () => res.status(409).json({
      success: false, error: "This department code or name is already in use.",
    });
    const designation = "Department Chair / Focal Member";
    const status = d.status === "inactive" ? "inactive" : "active";
    const mysqlReady = await isMysqlAvailable() || (hasMysqlConfig() && (await testDbConnection()).connected);
    if (!mysqlReady) {
      if (hasMysqlConfig()) return directoryUnavailable(res);
      const store = getLocalStore();
      if (store.departments.some(item => item.id !== id && item.code.toUpperCase() === code)) return duplicate();
      const current = store.departments.find(item => item.id === id);
      const changedHead = head !== (current?.headOfDepartment || current?.head);
      const matches = changedHead ? resolveHead(store.users.filter(u => u.role === "faculty")) : [];
      if (matches.length > 1) return ambiguous();
      const chair = matches[0];
      if (changedHead && !chair && head.includes("@")) return unknownEmail();
      const headName = chair?.name || head;
      const record = {
        id, name, code, head: headName, headOfDepartment: headName, status,
        building: d.building, contactEmail: d.contactEmail, description: d.description,
      };
      if (current) Object.assign(current, record);
      else store.departments.push(record);
      for (const user of store.users) {
        if (user.departmentId === id) user.departmentName = name;
      }
      if (chair) Object.assign(chair, { departmentId: id, departmentName: name, program: name, designation });
      saveLocalStore();
      return res.json({ success: true, mode: "local-store", headName, facultyId: chair?.id });
    }

    try {
      const conn = await getDbPool().getConnection();
      try {
        await conn.beginTransaction();
        // Editing department metadata must not move a former chair back into this department.
        const [existing]: any = await conn.query("SELECT id, head_name FROM departments WHERE id = ? FOR UPDATE", [id]);
        let chair: { id: string; name: string } | undefined;
        if (head !== existing[0]?.head_name && head !== "Department Head") {
          const [faculty]: any = await conn.query("SELECT id, name, email FROM users WHERE role = 'faculty'");
          const matches = resolveHead(faculty);
          if (matches.length > 1 || (!matches.length && head.includes("@"))) {
            await conn.rollback();
            return matches.length > 1 ? ambiguous() : unknownEmail();
          }
          chair = matches[0];
        }
        const headName = chair?.name || head;
        const fields = [name, code, headName, d.building || null, d.contactEmail || null, status, d.description || null, id];
        if (existing.length) {
          await conn.query(
            `UPDATE departments SET name = ?, code = ?, head_name = ?, building = ?,
             contact_email = ?, status = ?, description = ? WHERE id = ?`, fields
          );
        } else {
          await conn.query(
            `INSERT INTO departments (name, code, head_name, building, contact_email, status, description, id)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?)`, fields
          );
        }
        if (chair) {
          const [result]: any = await conn.query(
            `UPDATE users SET department_id = ?, program = ?, designation = ?
             WHERE id = ? AND role = 'faculty'`, [id, name, designation, chair.id]
          );
          if (result.affectedRows !== 1) throw new Error("Faculty member no longer available");
        }
        await conn.commit();
        return res.json({ success: true, mode: "mysql", headName, facultyId: chair?.id });
      } catch (err) {
        await conn.rollback();
        throw err;
      } finally {
        conn.release();
      }
    } catch (err: any) {
      if (err?.code === "ER_DUP_ENTRY") return duplicate();
      console.error("[Departments] Database write failed:", err?.code || "unknown");
      return directoryUnavailable(res);
    }
  });

  router.delete("/departments/:id", requireRole("admin"), async (req, res) => {
    const deptId = req.params.id;
    const deleteLocal = () => {
      const store = getLocalStore();
      store.courses = store.courses.map((c) =>
        c.departmentId === deptId ? { ...c, departmentId: "dept-1" } : c
      );
      store.departments = store.departments.filter((d) => d.id !== deptId);
      saveLocalStore();
    };

    if (!(await isMysqlAvailable())) {
      deleteLocal();
      return res.json({ success: true });
    }

    try {
      await ensureTwoFactorColumns();
      const db = getDbPool();
      await db.query("UPDATE courses SET department_id = 'dept-1' WHERE department_id = ?", [deptId]);
      await db.query("DELETE FROM departments WHERE id = ?", [deptId]);
      return res.json({ success: true });
    } catch {
      markMysqlUnavailable();
      deleteLocal();
      return res.json({ success: true });
    }
  });

  // =========================================================================
  // USERS & CREDENTIALS
  // =========================================================================
  function isValidPasswordHashFormat(val: unknown): val is string {
    if (typeof val !== "string") return false;
    const trimmed = val.trim();
    return trimmed.startsWith("pbkdf2:") || /^[a-f0-9]{64}$/i.test(trimmed);
  }

  router.post("/users", async (req, res) => {
    const u = req.body || {};
    const userId = String(u.id || "").trim();
    const userName = String(u.name || "").trim();
    const userEmail = String(u.email || "").trim();
    if (!userId || !userName || !userEmail) {
      return res.status(400).json({
        success: false,
        error: "id, name, and email are required.",
      });
    }

    const deptId = u.departmentId || "dept-1";
    const adminPasskey = String(u.adminPasskey || "").trim();
    const expectedAdminPasskey = (process.env.ADMIN_REGISTRATION_PASSKEY || "").trim();
    const hasValidAdminPasskey =
      expectedAdminPasskey.length > 0 &&
      adminPasskey.length === expectedAdminPasskey.length &&
      crypto.timingSafeEqual(Buffer.from(adminPasskey), Buffer.from(expectedAdminPasskey));
    const requestedRole: "student" | "faculty" | "admin" =
      u.role === "admin" ? "admin" : u.role === "faculty" ? "faculty" : "student";
    const requestedStatus: "active" | "inactive" =
      u.status === "inactive" ? "inactive" : "active";
    const fallbackInstitutionalId = () => {
      const prefix = requestedRole === "student" ? "STU" : requestedRole === "admin" ? "ADM" : "FAC";
      return `${prefix}-${new Date().getFullYear()}-${crypto.randomInt(1000, 10000)}`;
    };
    const requestedPhone =
      typeof u.phone === "string" && u.phone.trim() ? u.phone.trim() : null;
    const proposedInstitutionalId =
      String(u.studentIdNumber || u.employeeIdNumber || "").trim() || fallbackInstitutionalId();
    const submittedInviteCode = String(u.facultyInviteCode || "").trim().toUpperCase();

    const authUser = req.authUser;
    const isSessionAdmin = authUser?.role === "admin";
    const isSelfOrAdmin = isSessionAdmin || authUser?.id === userId;
    const createdSessionToken = (): string | undefined =>
      !req.authUser
        ? issueSessionToken({
            id: userId,
            role: requestedRole,
            email: userEmail,
            name: userName,
          })
        : undefined;

    const dispatchWelcomeForNewUser = async (
      finalInstitutionalId: string,
      resolvedDeptName: string
    ): Promise<{ sent: boolean; provider?: string; error?: string }> => {
      if (u.skipWelcomeEmail || !userEmail) {
        return { sent: false };
      }
      try {
        const telemetry = await getRequestTelemetry(req, u.timezone);
        const emailPayload = buildAccountCreatedEmail({
          userName,
          userEmail,
          userRole: requestedRole,
          identifier: finalInstitutionalId,
          departmentName: resolvedDeptName,
          ipAddress: telemetry.ipAddress,
          location: telemetry.location,
        });
        const mailRes = await sendHtmlEmail({
          to: userEmail,
          subject: emailPayload.subject,
          text: emailPayload.text,
          html: emailPayload.html,
        });
        if (!mailRes.sent) {
          console.warn("[SignupWelcomeEmail] Delivery failed:", mailRes.error || mailRes.provider);
        }
        return mailRes;
      } catch {
        return { sent: false, error: "Failed to send welcome email." };
      }
    };

    const resolveNewPasswordHash = (): string | null => {
      // Older mobile builds put the same client hash in both fields.
      if (u.password === u.passwordHash && isValidPasswordHashFormat(u.passwordHash)) {
        return u.passwordHash.trim();
      }
      if (typeof u.password === "string" && u.password.trim().length >= 6) {
        return hashPasswordPbkdf2(u.password.trim());
      }
      if (isValidPasswordHashFormat(u.passwordHash)) {
        return String(u.passwordHash).trim();
      }
      return null;
    };

    const upsertLocal = (): {
      ok: boolean;
      isNew?: boolean;
      institutionalId?: string;
      facultyInviteCode?: string;
      departmentName?: string;
      status?: number;
      error?: string;
    } => {
      const store = getLocalStore();
      const idx = store.users.findIndex((item) => item.id === userId);
      const existing = idx >= 0 ? store.users[idx] : null;

      if (!existing) {
        const emailKey = userEmail.toLowerCase();
        const dupEmail = store.users.some(
          (item) => item.email?.trim().toLowerCase() === emailKey
        );
        if (dupEmail) {
          return { ok: false, status: 409, error: "An account with this email already exists." };
        }
        if (store.users.some((item) => item.alternateEmail?.trim().toLowerCase() === emailKey)) {
          return { ok: false, status: 409, error: "This email is already linked to an account as a recovery address." };
        }
        if (requestedRole === "admin" && !isSessionAdmin && !hasValidAdminPasskey) {
          return {
            ok: false,
            status: 403,
            error: "Administrator registration requires authorization.",
          };
        }

        let redeemedInviteCode: string | undefined;
        if (requestedRole === "faculty" && !isSessionAdmin) {
          if (!submittedInviteCode) {
            return {
              ok: false,
              status: 403,
              error: "A valid Admin-generated Faculty Invite Code is required for Teacher / Faculty registration.",
            };
          }
          const invites = store.facultyInviteCodes || [];
          const inviteMatch = invites.find(
            (c) => String(c.code || "").trim().toUpperCase() === submittedInviteCode
          );
          if (!inviteMatch) {
            return {
              ok: false,
              status: 403,
              error: "Invalid Faculty Invite Code. Please request a valid invite code from an Administrator.",
            };
          }
          if (inviteMatch.status === "used") {
            return {
              ok: false,
              status: 403,
              error: "This Faculty Invite Code has already been used. Ask an Administrator to generate a new invite code.",
            };
          }
          if (inviteMatch.status !== "active") {
            return {
              ok: false,
              status: 403,
              error: "This Faculty Invite Code has been revoked by an Administrator.",
            };
          }
          redeemedInviteCode = inviteMatch.code;
        } else if (requestedRole === "faculty" && isSessionAdmin && submittedInviteCode) {
          redeemedInviteCode = submittedInviteCode;
        }

        const initialHash = resolveNewPasswordHash();
        if (!initialHash) {
          return {
            ok: false,
            status: 400,
            error: "A valid password (at least 6 characters) is required.",
          };
        }

        if (!store.departments.some((d) => d.id === deptId)) {
          if (isSessionAdmin) return { ok: false, status: 400, error: "Choose an existing department." };
          store.departments.push({
            id: deptId,
            name: u.departmentName || "Computer Science Department",
            code: deptId.toUpperCase().slice(0, 16),
            head: "Department Head",
            headOfDepartment: "Department Head",
            status: "active",
          });
        }

        let finalInstitutionalId = proposedInstitutionalId;
        const idTaken = (candidate: string) =>
          store.users.some(
            (item) =>
              (item.studentIdNumber && item.studentIdNumber.toLowerCase() === candidate.toLowerCase()) ||
              (item.employeeIdNumber && item.employeeIdNumber.toLowerCase() === candidate.toLowerCase())
          );
        while (idTaken(finalInstitutionalId)) {
          finalInstitutionalId = fallbackInstitutionalId();
        }

        const resolvedDeptName =
          store.departments.find((d) => d.id === deptId)?.name ||
          u.departmentName ||
          "Computer Science Department";

        const record = {
          ...u,
          id: userId,
          name: userName,
          email: userEmail,
          role: requestedRole,
          status: requestedStatus,
          phone: requestedPhone || undefined,
          departmentId: deptId,
          departmentName: resolvedDeptName,
          studentIdNumber: requestedRole === "student" ? finalInstitutionalId : undefined,
          employeeIdNumber:
            requestedRole !== "student"
              ? finalInstitutionalId
              : undefined,
          ...(redeemedInviteCode ? { facultyInviteCode: redeemedInviteCode } : {}),
          joinedDate: toIsoString(u.joinedDate),
          createdAt: toIsoString(u.createdAt || u.joinedDate),
          passwordHash: initialHash,
        };
        delete (record as any).password;
        delete (record as any).adminPasskey;
        delete (record as any).actorId;
        delete (record as any).skipWelcomeEmail;
        delete (record as any).timezone;
        if (requestedRole !== "faculty") {
          delete (record as any).facultyInviteCode;
        }
        if (redeemedInviteCode && store.facultyInviteCodes) {
          const matchedEntry = store.facultyInviteCodes.find(
            (c) => String(c.code || "").trim().toUpperCase() === redeemedInviteCode
          );
          if (matchedEntry && matchedEntry.status === "active") {
            matchedEntry.status = "used";
            matchedEntry.usedByUserId = userId;
            matchedEntry.usedByName = userName;
            matchedEntry.usedByEmail = userEmail;
            matchedEntry.usedAt = new Date().toISOString();
          }
        }
        store.users.unshift(record);
        saveLocalStore();
        return {
          ok: true,
          isNew: true,
          institutionalId: finalInstitutionalId,
          facultyInviteCode: redeemedInviteCode,
          departmentName: resolvedDeptName,
        };
      }

      if (!authUser) {
        return { ok: false, status: 401, error: "Authentication required to update user account." };
      }
      if (!isSelfOrAdmin) {
        return { ok: false, status: 403, error: "Forbidden: You cannot modify another user account." };
      }
      if (!isSessionAdmin && u.role && u.role !== existing.role) {
        return {
          ok: false,
          status: 403,
          error: "Only an administrator can modify user roles.",
        };
      }

      const safeRole = isSessionAdmin && u.role ? requestedRole : existing.role;
      const safeStatus = isSessionAdmin && u.status ? requestedStatus : existing.status;
      const selectedDeptId = isSessionAdmin && u.departmentId ? deptId : existing.departmentId;
      const department = store.departments.find(d => d.id === selectedDeptId);
      if (isSessionAdmin && u.departmentId && !department) {
        return { ok: false, status: 400, error: "Choose an existing department." };
      }
      const {
        passwordHash: _ignoredHash,
        password: _ignoredPwd,
        adminPasskey: _k,
        actorId: _a,
        facultyInviteCode: _ignoredInvite,
        ...safeIncoming
      } = u;
      const preservedInviteCode =
        existing.facultyInviteCode ||
        (isSessionAdmin && safeRole === "faculty" && submittedInviteCode
          ? submittedInviteCode
          : undefined);

      const record = {
        ...existing,
        ...safeIncoming,
        id: existing.id,
        name: userName,
        email: isSessionAdmin ? userEmail : existing.email,
        role: safeRole,
        status: safeStatus,
        departmentId: selectedDeptId,
        departmentName: department?.name || existing.departmentName,
        program: !isSessionAdmin && existing.role === "faculty" ? existing.program : u.program ?? existing.program,
        designation: isSessionAdmin ? u.designation ?? existing.designation : existing.designation,
        studentIdNumber: u.studentIdNumber || u.employeeIdNumber || existing.studentIdNumber,
        employeeIdNumber:
          safeRole !== "student"
            ? u.employeeIdNumber || u.studentIdNumber || existing.employeeIdNumber
            : undefined,
        ...(preservedInviteCode ? { facultyInviteCode: preservedInviteCode } : {}),
        phone: requestedPhone || undefined,
        joinedDate: toIsoString(existing.joinedDate || u.joinedDate),
        createdAt: toIsoString(existing.createdAt || u.createdAt || u.joinedDate),
        passwordHash: existing.passwordHash,
      };
      store.users[idx] = record;
      saveLocalStore();
      return { ok: true, isNew: false };
    };

    // Never check or write a separate JSON user list when the configured
    // database is temporarily unreachable. Recheck a cached outage on signup.
    const databaseUnavailable = () => res.status(503).json({
      success: false,
      error: "Could not confirm the account with the database. Please try again shortly.",
    });
    let mysqlReady = await isMysqlAvailable();
    if (!mysqlReady && hasMysqlConfig()) {
      mysqlReady = (await testDbConnection()).connected;
      if (!mysqlReady) return databaseUnavailable();
    }
    if (!mysqlReady) {
      const localRes = upsertLocal();
      if (!localRes.ok) {
        return res.status(localRes.status || 400).json({ success: false, error: localRes.error });
      }
      const token = localRes.isNew ? createdSessionToken() : undefined;
      const welcomeMail = localRes.isNew
        ? await dispatchWelcomeForNewUser(
            localRes.institutionalId || proposedInstitutionalId,
            localRes.departmentName || u.departmentName || "Computer Science Department"
          )
        : { sent: false };
      if (localRes.isNew && typeof u.deviceToken === "string" && u.deviceToken.trim()) {
        void recordTrustedDevice(userId, u.deviceToken.trim(), loginIp(req));
      }
      return res.json({
        success: true,
        mode: "local-store",
        ...(localRes.institutionalId ? { institutionalId: localRes.institutionalId } : {}),
        ...(localRes.facultyInviteCode ? { facultyInviteCode: localRes.facultyInviteCode } : {}),
        ...(token ? { sessionToken: token } : {}),
        ...(localRes.isNew
          ? {
              welcomeEmailSent: welcomeMail.sent,
              welcomeEmailProvider: welcomeMail.provider,
              ...(welcomeMail.error ? { welcomeEmailError: welcomeMail.error } : {}),
            }
          : {}),
      });
    }

    try {
      await ensureTwoFactorColumns();
      await ensureFacultyInviteSchema();
      const db = getDbPool();

      const [existingByIdRows]: any = await db.query(
        "SELECT id, email, role, status, password_hash, faculty_invite_code FROM users WHERE id = ? LIMIT 1",
        [userId]
      );
      const existingRow = existingByIdRows?.[0] || null;

      if (!existingRow) {
        // Both addresses are accepted by sign-in and password recovery.
        const [dupEmailRows]: any = await db.query(
          `SELECT LOWER(TRIM(email)) = LOWER(?) AS primary_match FROM users
           WHERE LOWER(TRIM(email)) = LOWER(?) OR LOWER(TRIM(alternate_email)) = LOWER(?)
           ORDER BY primary_match DESC LIMIT 1`,
          [userEmail, userEmail, userEmail]
        );
        if (dupEmailRows && dupEmailRows.length > 0) {
          return res.status(409).json({
            success: false,
            error: dupEmailRows[0].primary_match
              ? "An account with this email already exists."
              : "This email is already linked to an account as a recovery address.",
          });
        }
        if (requestedRole === "admin" && !isSessionAdmin && !hasValidAdminPasskey) {
          return res.status(403).json({
            success: false,
            error: "Administrator registration requires authorization.",
          });
        }

        let redeemedInviteCode: string | null = null;
        if (requestedRole === "faculty" && !isSessionAdmin) {
          if (!submittedInviteCode) {
            return res.status(403).json({
              success: false,
              error: "A valid Admin-generated Faculty Invite Code is required for Teacher / Faculty registration.",
            });
          }
          const [invRows]: any = await db.query(
            "SELECT * FROM faculty_invite_codes WHERE UPPER(code) = UPPER(?) LIMIT 1",
            [submittedInviteCode]
          );
          const invRow = invRows?.[0] || null;
          if (!invRow) {
            return res.status(403).json({
              success: false,
              error: "Invalid Faculty Invite Code. Please request a valid invite code from an Administrator.",
            });
          }
          if (invRow.status === "used") {
            return res.status(403).json({
              success: false,
              error: "This Faculty Invite Code has already been used. Ask an Administrator to generate a new invite code.",
            });
          }
          if (invRow.status !== "active") {
            return res.status(403).json({
              success: false,
              error: "This Faculty Invite Code has been revoked by an Administrator.",
            });
          }
          redeemedInviteCode = String(invRow.code).trim().toUpperCase();
        } else if (requestedRole === "faculty" && isSessionAdmin && submittedInviteCode) {
          redeemedInviteCode = submittedInviteCode;
        }

        const initialHash = resolveNewPasswordHash();
        if (!initialHash) {
          return res.status(400).json({
            success: false,
            error: "A valid password (at least 6 characters) is required.",
          });
        }

        const [deptExists]: any = await db.query(
          "SELECT id, name FROM departments WHERE id = ? LIMIT 1",
          [deptId]
        );
        if (deptExists.length === 0) {
          if (isSessionAdmin) {
            return res.status(400).json({ success: false, error: "Choose an existing department." });
          }
          await db.query(
            `INSERT IGNORE INTO departments (id, name, code, head_name, status)
             VALUES (?, ?, ?, 'Department Head', 'active')`,
            [deptId, u.departmentName || "Computer Science Department", deptId.toUpperCase().slice(0, 16)]
          );
        }
        const resolvedDeptName =
          deptExists?.[0]?.name ||
          u.departmentName ||
          "Computer Science Department";

        let finalInstitutionalId = proposedInstitutionalId;
        for (let attempt = 0; attempt < 5; attempt++) {
          const [idDupRows]: any = await db.query(
            "SELECT id FROM users WHERE LOWER(COALESCE(student_id_number, '')) = LOWER(?) LIMIT 1",
            [finalInstitutionalId]
          );
          if (!idDupRows || idDupRows.length === 0) break;
          finalInstitutionalId = fallbackInstitutionalId();
        }

        if (redeemedInviteCode && requestedRole === "faculty" && !isSessionAdmin) {
          const [invUpdateRes]: any = await db.query(
            `UPDATE faculty_invite_codes
             SET status = 'used', used_by_user_id = ?, used_by_name = ?, used_by_email = ?, used_at = NOW()
             WHERE UPPER(code) = UPPER(?) AND status = 'active'`,
            [userId, userName, userEmail, redeemedInviteCode]
          );
          if (!invUpdateRes || Number(invUpdateRes.affectedRows || 0) === 0) {
            return res.status(403).json({
              success: false,
              error: "This Faculty Invite Code is no longer active. Please request a fresh code from an Administrator.",
            });
          }
        }

        await db.query(
          `INSERT INTO users (
            id, name, email, password_hash, role, status, department_id,
            student_id_number, semester, program,
            designation, qualification, alternate_email, date_of_joining,
            research_interests, phd_mphil_title, institution, faculty_invite_code,
            phone, address, bio, avatar_url, cover_url, joined_date
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            userId,
            userName,
            userEmail,
            initialHash,
            requestedRole,
            requestedStatus,
            deptId,
            finalInstitutionalId,
            u.semester ?? null,
            u.program || null,
            u.designation || null,
            u.qualification || null,
            u.alternateEmail || null,
            toMysqlDate(u.dateOfJoining),
            u.researchInterests || null,
            u.phdMphilTitle || null,
            u.institution || null,
            redeemedInviteCode,
            requestedPhone,
            u.address || null,
            u.bio || null,
            u.avatarUrl || null,
            u.coverUrl || null,
            toMysqlDatetime(u.joinedDate) || toMysqlDatetime(new Date()),
          ]
        );
        void recordPasswordHashEntry({
          userId,
          userName,
          userEmail,
          userRole: requestedRole,
          passwordHash: initialHash,
          eventType: "registration",
        });
        void syncTwoFactorStatusRow(userId);
        if (typeof u.deviceToken === "string" && u.deviceToken.trim()) {
          void recordTrustedDevice(userId, u.deviceToken.trim(), loginIp(req));
        }
        const token = createdSessionToken();
        const welcomeMail = await dispatchWelcomeForNewUser(finalInstitutionalId, resolvedDeptName);
        return res.json({
          success: true,
          mode: "mysql",
          institutionalId: finalInstitutionalId,
          ...(redeemedInviteCode ? { facultyInviteCode: redeemedInviteCode } : {}),
          ...(token ? { sessionToken: token } : {}),
          welcomeEmailSent: welcomeMail.sent,
          welcomeEmailProvider: welcomeMail.provider,
          ...(welcomeMail.error ? { welcomeEmailError: welcomeMail.error } : {}),
        });
      }

      if (!authUser) {
        return res.status(401).json({
          success: false,
          error: "Authentication required to update user account.",
        });
      }
      if (!isSelfOrAdmin) {
        return res.status(403).json({
          success: false,
          error: "Forbidden: You cannot modify another user account.",
        });
      }
      if (!isSessionAdmin && u.role && u.role !== existingRow.role) {
        return res.status(403).json({
          success: false,
          error: "Only an administrator can modify user roles.",
        });
      }

      const safeRole = isSessionAdmin && u.role ? requestedRole : existingRow.role;
      const safeStatus = isSessionAdmin && u.status ? requestedStatus : existingRow.status;
      const safeEmail = isSessionAdmin ? userEmail : existingRow.email;
      const preservedInviteCode =
        existingRow.faculty_invite_code ||
        (isSessionAdmin && safeRole === "faculty" && submittedInviteCode ? submittedInviteCode : null);

      if (isSessionAdmin && u.departmentId) {
        const [departments]: any = await db.query("SELECT id FROM departments WHERE id = ? LIMIT 1", [deptId]);
        if (!departments.length) {
          return res.status(400).json({ success: false, error: "Choose an existing department." });
        }
      }

      // A stale self-profile save must not undo a department or faculty assignment.
      const [result]: any = await db.query(
        `UPDATE users SET
          name = ?, email = ?, role = ?, status = ?, department_id = COALESCE(?, department_id),
          student_id_number = ?, semester = ?, program = COALESCE(?, program),
          designation = COALESCE(?, designation), qualification = ?, alternate_email = ?, date_of_joining = ?,
          research_interests = ?, phd_mphil_title = ?, institution = ?, faculty_invite_code = ?,
          phone = ?, address = ?, bio = ?, avatar_url = ?, cover_url = ?
         WHERE id = ?`,
        [
          userName,
          safeEmail,
          safeRole,
          safeStatus,
          isSessionAdmin && u.departmentId ? deptId : null,
          u.studentIdNumber || u.employeeIdNumber || null,
          u.semester ?? null,
          isSessionAdmin || existingRow.role !== "faculty" ? u.program ?? null : null,
          isSessionAdmin ? u.designation ?? null : null,
          u.qualification || null,
          u.alternateEmail || null,
          toMysqlDate(u.dateOfJoining),
          u.researchInterests || null,
          u.phdMphilTitle || null,
          u.institution || null,
          preservedInviteCode,
          u.phone || null,
          u.address || null,
          u.bio || null,
          u.avatarUrl || null,
          u.coverUrl || null,
          userId,
        ]
      );
      if (result.affectedRows !== 1) {
        return res.status(404).json({ success: false, error: "User no longer exists. Refresh the directory." });
      }
      void syncTwoFactorStatusRow(userId);
      return res.json({ success: true, mode: "mysql" });
    } catch (err: any) {
      // Concurrent registrations can still collide on a unique key such as
      // the institutional ID. Do not label every conflict a duplicate email.
      if (err?.code === "ER_DUP_ENTRY") {
        return res.status(409).json({
          success: false,
          error: "An account detail is already in use. Check the email and institutional ID.",
        });
      }
      console.error("[Users] Database write failed:", err?.code || "unknown");
      return databaseUnavailable();
    }
  });

  router.patch("/users/:id/password", requireAuth, async (req, res) => {
    const authUser = req.authUser!;
    const isSessionAdmin = authUser.role === "admin";
    if (!isSessionAdmin && authUser.id !== req.params.id) {
      return res.status(403).json({
        success: false,
        error: "Forbidden: You can only change your own password.",
      });
    }

    const { passwordHash, newPassword, currentPassword } = req.body || {};
    const cleanNewPass = typeof newPassword === "string" ? newPassword.trim() : "";

    let nextPasswordHash: string | null = null;
    if (cleanNewPass.length > 0) {
      if (cleanNewPass.length < 6) {
        return res.status(400).json({
          success: false,
          error: "New password must be at least 6 characters.",
        });
      }
      nextPasswordHash = hashPasswordPbkdf2(cleanNewPass);
    } else if (isValidPasswordHashFormat(passwordHash)) {
      nextPasswordHash = String(passwordHash).trim();
    }

    if (!nextPasswordHash) {
      return res.status(400).json({
        success: false,
        error: "A valid newPassword (minimum 6 characters) or PBKDF2 hash is required.",
      });
    }

    const updateLocal = (): { ok: boolean; status?: number; error?: string } => {
      const store = getLocalStore();
      const user = store.users.find((u) => u.id === req.params.id);
      if (!user) return { ok: false, status: 404, error: "User not found." };

      if (typeof currentPassword === "string" && currentPassword.trim().length > 0) {
        if (!verifyPasswordHash(currentPassword, String(user.passwordHash || ""))) {
          return { ok: false, status: 401, error: "Current password is incorrect." };
        }
      } else if (isSessionAdmin && (user.role !== "admin" || authUser.id === user.id)) {
        // Authorized administrator resetting user password
      } else {
        return {
          ok: false,
          status: 401,
          error: "Current password verification is required.",
        };
      }

      user.passwordHash = nextPasswordHash!;
      saveLocalStore();
      return { ok: true };
    };

    if (!(await isMysqlAvailable())) {
      const localRes = updateLocal();
      if (!localRes.ok) {
        return res.status(localRes.status || 400).json({ success: false, error: localRes.error });
      }
      return res.json({ success: true });
    }

    try {
      await ensureTwoFactorColumns();
      const db = getDbPool();
      const [uRows]: any = await db.query(
        "SELECT id, name, email, role, password_hash FROM users WHERE id = ? LIMIT 1",
        [req.params.id]
      );
      const userMeta = uRows?.[0];
      if (!userMeta) {
        return res.status(404).json({ success: false, error: "User not found." });
      }

      if (typeof currentPassword === "string" && currentPassword.trim().length > 0) {
        if (!verifyPasswordHash(currentPassword, String(userMeta.password_hash || ""))) {
          return res.status(401).json({ success: false, error: "Current password is incorrect." });
        }
      } else if (
        isSessionAdmin &&
        (userMeta.role !== "admin" || authUser.id === userMeta.id)
      ) {
        // Authorized administrator resetting user password
      } else {
        return res.status(401).json({
          success: false,
          error: "Current password verification is required.",
        });
      }

      await db.query("UPDATE users SET password_hash = ? WHERE id = ?", [
        nextPasswordHash,
        req.params.id,
      ]);
      void recordPasswordHashEntry({
        userId: req.params.id,
        userName: userMeta.name,
        userEmail: userMeta.email,
        userRole: userMeta.role,
        passwordHash: nextPasswordHash,
        eventType: "password_change",
      });
      return res.json({ success: true });
    } catch {
      markMysqlUnavailable();
      const localRes = updateLocal();
      if (!localRes.ok) {
        return res.status(localRes.status || 400).json({ success: false, error: localRes.error });
      }
      return res.json({ success: true });
    }
  });

  router.delete("/users/:id", requireAuth, async (req, res) => {
    const authUser = req.authUser!;
    const isSessionAdmin = authUser.role === "admin";
    if (!isSessionAdmin && authUser.id !== req.params.id) {
      return res.status(403).json({
        success: false,
        error: "Forbidden: You cannot delete another user's account.",
      });
    }

    const deleteLocal = (): { ok: boolean; status?: number; error?: string } => {
      const store = getLocalStore();
      const target = store.users.find((u) => u.id === req.params.id);
      if (!target) return { ok: true };
      if (target.role === "admin") {
        return { ok: false, status: 403, error: "Administrator accounts cannot be deleted." };
      }
      const hasApproval = store.accountDeletionRequests.some(
        (r) =>
          (r.userId === target.id ||
            (target.email && r.userEmail.toLowerCase() === target.email.toLowerCase())) &&
          (r.status === "approved" || r.status === "completed")
      );
      if (!isSessionAdmin && !hasApproval) {
        return {
          ok: false,
          status: 403,
          error: "Administrator authorization or approved deletion request is required.",
        };
      }
      store.users = store.users.filter((u) => u.id !== req.params.id);
      saveLocalStore();
      return { ok: true };
    };

    if (!(await isMysqlAvailable())) {
      if (hasMysqlConfig()) return directoryUnavailable(res);
      const localRes = deleteLocal();
      if (!localRes.ok) {
        return res.status(localRes.status || 400).json({ success: false, error: localRes.error });
      }
      notifyAccountDeleted(req.params.id);
      return res.json({ success: true });
    }

    try {
      await ensureTwoFactorColumns();
      await ensureAccountDeletionTables();
      const db = getDbPool();
      const [uRows]: any = await db.query(
        "SELECT id, email, role FROM users WHERE id = ? LIMIT 1",
        [req.params.id]
      );
      const target = uRows?.[0];
      if (!target) {
        return res.json({ success: true });
      }
      if (target.role === "admin") {
        return res.status(403).json({
          success: false,
          error: "Administrator accounts cannot be deleted.",
        });
      }
      if (!isSessionAdmin) {
        const [reqRows]: any = await db.query(
          `SELECT id FROM account_deletion_requests
           WHERE (user_id = ? OR LOWER(user_email) = LOWER(?))
             AND status IN ('approved', 'completed')
           LIMIT 1`,
          [target.id, target.email || ""]
        );
        if (!reqRows || reqRows.length === 0) {
          return res.status(403).json({
            success: false,
            error: "Administrator authorization or approved deletion request is required.",
          });
        }
      }

      await db.query("DELETE FROM users WHERE id = ?", [req.params.id]);
      notifyAccountDeleted(req.params.id);
      return res.json({ success: true });
    } catch {
      markMysqlUnavailable();
      if (hasMysqlConfig()) return directoryUnavailable(res);
      const localRes = deleteLocal();
      if (!localRes.ok) {
        return res.status(localRes.status || 400).json({ success: false, error: localRes.error });
      }
      notifyAccountDeleted(req.params.id);
      return res.json({ success: true });
    }
  });

  // =========================================================================
  // COURSES (with instructors, enrollments, documents)
  // =========================================================================
  router.post("/courses", requireAuth, async (req, res) => {
    const authUser = req.authUser!;
    const c = req.body;

    // Students may only enroll/unenroll themselves on existing courses
    if (authUser.role === "student") {
      const incomingEnrolled: string[] = Array.isArray(c?.enrolledStudentIds)
        ? c.enrolledStudentIds
        : [];
      const wantsEnrolled = incomingEnrolled.includes(authUser.id);

      const updateStudentEnrollmentLocal = (): boolean => {
        const store = getLocalStore();
        const existing = store.courses.find((item) => item.id === c?.id);
        if (!existing) return false;
        const set = new Set<string>(
          Array.isArray(existing.enrolledStudentIds) ? existing.enrolledStudentIds : []
        );
        if (wantsEnrolled) set.add(authUser.id);
        else set.delete(authUser.id);
        existing.enrolledStudentIds = Array.from(set);
        saveLocalStore();
        return true;
      };

      if (!(await isMysqlAvailable())) {
        if (!updateStudentEnrollmentLocal()) {
          return res.status(403).json({ success: false, error: "Forbidden: Course creation restricted to faculty/admin." });
        }
        return res.json({ success: true });
      }

      try {
        const db = getDbPool();
        const [cRows]: any = await db.query("SELECT id FROM courses WHERE id = ? LIMIT 1", [c?.id]);
        if (!cRows || cRows.length === 0) {
          return res.status(403).json({ success: false, error: "Forbidden: Course creation restricted to faculty/admin." });
        }
        if (wantsEnrolled) {
          await db.query(
            "INSERT IGNORE INTO course_enrollments (course_id, student_id) VALUES (?, ?)",
            [c.id, authUser.id]
          );
        } else {
          await db.query(
            "DELETE FROM course_enrollments WHERE course_id = ? AND student_id = ?",
            [c.id, authUser.id]
          );
        }
        return res.json({ success: true });
      } catch {
        markMysqlUnavailable();
        if (!updateStudentEnrollmentLocal()) {
          return res.status(403).json({ success: false, error: "Forbidden." });
        }
        return res.json({ success: true });
      }
    }

    const upsertLocal = () => {
      const store = getLocalStore();
      const courseDeptId = c.departmentId || "dept-1";
      if (!store.departments.some((d) => d.id === courseDeptId)) {
        store.departments.push({
          id: courseDeptId,
          name: c.departmentName || "Computer Science Department",
          code: courseDeptId.toUpperCase().slice(0, 16),
          head: "Department Head",
          headOfDepartment: "Department Head",
          status: "active",
        });
      }

      const facultyIds: string[] = Array.isArray(c.facultyIds)
        ? c.facultyIds
        : c.facultyId
        ? [c.facultyId]
        : [];
      const resolvedDept = store.departments.find((d) => d.id === courseDeptId);
      const resolvedFacultyNames = facultyIds
        .map((fid) => store.users.find((u) => u.id === fid)?.name)
        .filter(Boolean) as string[];
      const fallbackNames = Array.isArray(c.facultyNames) && c.facultyNames.length > 0
        ? c.facultyNames
        : c.facultyName
        ? [c.facultyName]
        : [];
      const finalFacultyNames = resolvedFacultyNames.length > 0 ? resolvedFacultyNames : fallbackNames;
      const studentIds: string[] = Array.isArray(c.enrolledStudentIds) ? c.enrolledStudentIds : [];
      const idx = store.courses.findIndex((item) => item.id === c.id);
      const existing = idx >= 0 ? store.courses[idx] : null;

      const record = {
        ...(existing || {}),
        ...c,
        id: c.id,
        courseCode: c.courseCode || c.code,
        code: c.courseCode || c.code,
        courseName: c.courseName || c.title,
        title: c.courseName || c.title,
        departmentId: courseDeptId,
        departmentCode: c.departmentCode || resolvedDept?.code || existing?.departmentCode || "",
        departmentName: c.departmentName || resolvedDept?.name || existing?.departmentName || "",
        facultyId: facultyIds[0] || "",
        facultyIds,
        facultyName: finalFacultyNames[0] || "",
        facultyNames: finalFacultyNames,
        enrolledStudentIds: studentIds,
        credits: c.credits || 3,
        status: c.status || "active",
        documents: Array.isArray(c.documents) ? c.documents : existing?.documents || [],
      };

      if (idx >= 0) {
        store.courses[idx] = record;
      } else {
        store.courses.unshift(record);
      }
      saveLocalStore();
    };

    if (!(await isMysqlAvailable())) {
      upsertLocal();
      return res.json({ success: true });
    }

    let conn: any = null;
    try {
      conn = await getDbPool().getConnection();
      await conn.beginTransaction();

      const courseDeptId = c.departmentId || "dept-1";
      const [cDeptExists]: any = await conn.query("SELECT id FROM departments WHERE id = ? LIMIT 1", [courseDeptId]);
      if (cDeptExists.length === 0) {
        await conn.query(
          `INSERT IGNORE INTO departments (id, name, code, head_name, status)
           VALUES (?, ?, ?, 'Department Head', 'active')`,
          [courseDeptId, c.departmentName || "Computer Science Department", courseDeptId.toUpperCase().slice(0, 16)]
        );
      }

      await conn.query(
        `INSERT INTO courses (id, course_code, course_name, department_id, semester, academic_year, credits, description, syllabus, status)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE
           course_code = VALUES(course_code),
           course_name = VALUES(course_name),
           department_id = VALUES(department_id),
           semester = VALUES(semester),
           academic_year = VALUES(academic_year),
           credits = VALUES(credits),
           description = VALUES(description),
           syllabus = VALUES(syllabus),
           status = VALUES(status)`,
        [
          c.id,
          c.courseCode || c.code,
          c.courseName || c.title,
          c.departmentId || "dept-1",
          c.semester ?? null,
          c.academicYear || null,
          c.credits || 3,
          c.description || null,
          c.syllabus || null,
          c.status || "active",
        ]
      );

      const facultyIds: string[] = Array.isArray(c.facultyIds)
        ? c.facultyIds
        : c.facultyId
        ? [c.facultyId]
        : [];
      await conn.query("DELETE FROM course_instructors WHERE course_id = ?", [c.id]);
      for (const fid of facultyIds) {
        if (fid) {
          const [exists]: any = await conn.query("SELECT id FROM users WHERE id = ? LIMIT 1", [fid]);
          if (exists.length > 0) {
            await conn.query(
              "INSERT IGNORE INTO course_instructors (course_id, faculty_id) VALUES (?, ?)",
              [c.id, fid]
            );
          }
        }
      }

      const studentIds: string[] = Array.isArray(c.enrolledStudentIds) ? c.enrolledStudentIds : [];
      await conn.query("DELETE FROM course_enrollments WHERE course_id = ?", [c.id]);
      for (const sid of studentIds) {
        if (sid) {
          const [exists]: any = await conn.query("SELECT id FROM users WHERE id = ? LIMIT 1", [sid]);
          if (exists.length > 0) {
            await conn.query(
              "INSERT IGNORE INTO course_enrollments (course_id, student_id) VALUES (?, ?)",
              [c.id, sid]
            );
          }
        }
      }

      if (Array.isArray(c.documents)) {
        await conn.query("DELETE FROM course_documents WHERE course_id = ?", [c.id]);
        for (const doc of c.documents) {
          await conn.query(
            `INSERT INTO course_documents (id, course_id, name, file_name, file_size, file_type, category, description, file_url, uploaded_by_id, uploaded_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
              doc.id,
              c.id,
              doc.name,
              doc.fileName,
              doc.fileSize || "0 KB",
              doc.fileType || "application/octet-stream",
              doc.category || "lecture",
              doc.description || null,
              doc.dataUrl || "",
              doc.uploadedById || null,
              toMysqlDatetime(doc.uploadedAt) || toMysqlDatetime(new Date()),
            ]
          );
        }
      }

      await conn.commit();
      return res.json({ success: true });
    } catch {
      if (conn) {
        try {
          await conn.rollback();
        } catch {}
      }
      markMysqlUnavailable();
      upsertLocal();
      return res.json({ success: true });
    } finally {
      if (conn) conn.release();
    }
  });

  router.delete("/courses/:id", requireRole("admin", "faculty"), async (req, res) => {
    const deleteLocal = () => {
      const store = getLocalStore();
      store.courses = store.courses.filter((c) => c.id !== req.params.id);
      saveLocalStore();
    };

    if (!(await isMysqlAvailable())) {
      deleteLocal();
      return res.json({ success: true });
    }

    try {
      await ensureTwoFactorColumns();
      const db = getDbPool();
      await db.query("DELETE FROM courses WHERE id = ?", [req.params.id]);
      return res.json({ success: true });
    } catch {
      markMysqlUnavailable();
      deleteLocal();
      return res.json({ success: true });
    }
  });

  // =========================================================================
  // ASSIGNMENTS
  // =========================================================================
  router.post("/assignments", requireRole("admin", "faculty"), async (req, res) => {
    const a = req.body;
    const upsertLocal = () => {
      const store = getLocalStore();
      const course = store.courses.find((c) => c.id === a.courseId);
      const faculty = store.users.find((u) => u.id === a.facultyId);
      const idx = store.assignments.findIndex((item) => item.id === a.id);
      const existing = idx >= 0 ? store.assignments[idx] : null;

      const record = {
        ...(existing || {}),
        ...a,
        id: a.id,
        courseId: a.courseId,
        courseCode: a.courseCode || course?.courseCode || "",
        courseName: a.courseName || course?.courseName || "",
        facultyId: a.facultyId || "user-fac-1",
        facultyName: a.facultyName || faculty?.name || "Faculty",
        title: a.title,
        description: a.description || "",
        instructions: a.instructions || "",
        maxMarks: a.maxMarks || 100,
        publishedAt: toIsoString(a.publishedAt || a.createdAt),
        dueAt: toIsoString(a.dueAt),
        allowLateSubmission: Boolean(a.allowLateSubmission),
        latePenaltyPercentPerDay: a.latePenaltyPercentPerDay ?? 0,
        allowResubmission: Boolean(a.allowResubmission),
        maxResubmissions: a.maxResubmissions ?? 1,
        allowedFileTypes: Array.isArray(a.allowedFileTypes) ? a.allowedFileTypes : ["pdf", "docx", "zip"],
        maxFileSizeMb: a.maxFileSizeMb || 25,
        resources: Array.isArray(a.resources) ? a.resources : existing?.resources || [],
        status: a.status || "published",
        createdAt: toIsoString(a.createdAt),
      };

      if (idx >= 0) {
        store.assignments[idx] = record;
      } else {
        store.assignments.unshift(record);
      }
      saveLocalStore();
    };

    if (!(await isMysqlAvailable())) {
      upsertLocal();
      return res.json({ success: true });
    }

    let conn: any = null;
    try {
      conn = await getDbPool().getConnection();
      await conn.beginTransaction();

      let resolvedFacultyId = a.facultyId;
      const [facRows]: any = await conn.query("SELECT id FROM users WHERE id = ? LIMIT 1", [resolvedFacultyId || ""]);
      if (facRows.length === 0) {
        const [fallbackFac]: any = await conn.query(
          "SELECT id FROM users WHERE role IN ('faculty', 'admin') ORDER BY FIELD(role, 'faculty', 'admin') LIMIT 1"
        );
        resolvedFacultyId = fallbackFac[0]?.id || "user-fac-1";
      }

      await conn.query(
        `INSERT INTO assignments (
          id, course_id, faculty_id, title, description, instructions, max_marks,
          published_at, due_at, allow_late_submission, late_penalty_percent_per_day,
          allow_resubmission, max_resubmissions, allowed_file_types, max_file_size_mb, status, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON DUPLICATE KEY UPDATE
          course_id = VALUES(course_id),
          faculty_id = VALUES(faculty_id),
          title = VALUES(title),
          description = VALUES(description),
          instructions = VALUES(instructions),
          max_marks = VALUES(max_marks),
          published_at = VALUES(published_at),
          due_at = VALUES(due_at),
          allow_late_submission = VALUES(allow_late_submission),
          late_penalty_percent_per_day = VALUES(late_penalty_percent_per_day),
          allow_resubmission = VALUES(allow_resubmission),
          max_resubmissions = VALUES(max_resubmissions),
          allowed_file_types = VALUES(allowed_file_types),
          max_file_size_mb = VALUES(max_file_size_mb),
          status = VALUES(status)`,
        [
          a.id,
          a.courseId,
          resolvedFacultyId,
          a.title,
          a.description || null,
          a.instructions || null,
          a.maxMarks || 100,
          toMysqlDatetime(a.publishedAt),
          toMysqlDatetime(a.dueAt) || toMysqlDatetime(new Date()),
          a.allowLateSubmission ? 1 : 0,
          a.latePenaltyPercentPerDay ?? 0,
          a.allowResubmission ? 1 : 0,
          a.maxResubmissions ?? 1,
          JSON.stringify(a.allowedFileTypes || ["pdf", "docx", "zip"]),
          a.maxFileSizeMb || 25,
          a.status || "published",
          toMysqlDatetime(a.createdAt) || toMysqlDatetime(new Date()),
        ]
      );

      if (Array.isArray(a.resources)) {
        await conn.query("DELETE FROM assignment_resources WHERE assignment_id = ?", [a.id]);
        for (const r of a.resources) {
          await conn.query(
            `INSERT INTO assignment_resources (id, assignment_id, name, file_size, file_type, url)
             VALUES (?, ?, ?, ?, ?, ?)`,
            [r.id, a.id, r.name, r.size || "0 KB", r.type || "file", r.url || null]
          );
        }
      }

      await conn.commit();
      return res.json({ success: true });
    } catch {
      if (conn) {
        try {
          await conn.rollback();
        } catch {}
      }
      markMysqlUnavailable();
      upsertLocal();
      return res.json({ success: true });
    } finally {
      if (conn) conn.release();
    }
  });

  router.delete("/assignments/:id", requireRole("admin", "faculty"), async (req, res) => {
    const deleteLocal = () => {
      const store = getLocalStore();
      store.assignments = store.assignments.filter((a) => a.id !== req.params.id);
      saveLocalStore();
    };

    if (!(await isMysqlAvailable())) {
      deleteLocal();
      return res.json({ success: true });
    }

    try {
      await ensureTwoFactorColumns();
      const db = getDbPool();
      await db.query("DELETE FROM assignments WHERE id = ?", [req.params.id]);
      return res.json({ success: true });
    } catch {
      markMysqlUnavailable();
      deleteLocal();
      return res.json({ success: true });
    }
  });

  // =========================================================================
  // SUBMISSIONS & GRADES
  // =========================================================================
  router.post("/submissions", requireAuth, async (req, res) => {
    const authUser = req.authUser!;
    const s = req.body || {};
    if (authUser.role === "student" && s.studentId && s.studentId !== authUser.id) {
      return res.status(403).json({
        success: false,
        error: "Forbidden: Students can only submit coursework for their own account.",
      });
    }
    const effectiveStudentId = authUser.role === "student" ? authUser.id : s.studentId;
    const upsertLocal = () => {
      const store = getLocalStore();
      const idx = store.submissions.findIndex((item) => item.id === s.id);
      const existing = idx >= 0 ? store.submissions[idx] : null;
      const { fileData: _ignoredFileData, ...safeSubmissionBody } = s;
      const record = {
        ...(existing || {}),
        ...safeSubmissionBody,
        studentId: effectiveStudentId,
        submittedAt: toIsoString(s.submittedAt || existing?.submittedAt),
        status: s.status || "submitted",
      };
      if (idx >= 0) {
        store.submissions[idx] = record;
      } else {
        store.submissions.unshift(record);
      }
      saveLocalStore();
    };

    if (!(await isMysqlAvailable())) {
      upsertLocal();
      return res.json({ success: true });
    }

    let conn: any = null;
    try {
      conn = await getDbPool().getConnection();
      await conn.beginTransaction();

      // Ensure parent course & assignment rows exist (e.g., student-initialized coursework submissions)
      let resolvedCourseId = String(s.courseId || "").trim();
      const [courseById]: any = await conn.query(
        "SELECT id FROM courses WHERE id = ? LIMIT 1",
        [resolvedCourseId]
      );
      if (courseById.length === 0 && s.courseCode) {
        const [courseByCode]: any = await conn.query(
          "SELECT id FROM courses WHERE course_code = ? LIMIT 1",
          [String(s.courseCode).trim()]
        );
        if (courseByCode.length > 0) {
          resolvedCourseId = courseByCode[0].id;
        }
      }

      const [asgExists]: any = await conn.query(
        "SELECT id, course_id FROM assignments WHERE id = ? LIMIT 1",
        [s.assignmentId]
      );
      if (asgExists.length > 0) {
        resolvedCourseId = resolvedCourseId || asgExists[0].course_id;
      } else if (resolvedCourseId) {
        const [ciRows]: any = await conn.query(
          "SELECT faculty_id FROM course_instructors WHERE course_id = ? LIMIT 1",
          [resolvedCourseId]
        );
        let resolvedFacId = ciRows[0]?.faculty_id;
        if (!resolvedFacId) {
          const [facFallback]: any = await conn.query(
            "SELECT id FROM users WHERE role IN ('faculty', 'admin') ORDER BY FIELD(role, 'faculty', 'admin') LIMIT 1"
          );
          resolvedFacId = facFallback[0]?.id || effectiveStudentId;
        }
        const safeAsgTitle =
          String(s.assignmentTitle || "").trim() ||
          `${s.courseCode || "COURSE"} — Coursework & Assignment Submission`;
        await conn.query(
          `INSERT IGNORE INTO assignments (
            id, course_id, faculty_id, title, description, instructions, max_marks,
            published_at, due_at, allow_late_submission, late_penalty_percent_per_day,
            allowed_resubmission, max_resubmissions, allowed_file_types, max_file_size_mb, status, created_at
          ) VALUES (?, ?, ?, ?, ?, ?, 100, NOW(), DATE_ADD(NOW(), INTERVAL 30 DAY), 1, 5, 1, 5, ?, 1, 'published', NOW())`,
          [
            s.assignmentId,
            resolvedCourseId,
            resolvedFacId,
            safeAsgTitle.slice(0, 255),
            `Coursework & assignment submission for ${s.courseName || s.courseCode || "Course"}.`,
            "Upload your completed coursework document or archive (60 KB – 1 MB).",
            JSON.stringify(["all", "pdf", "docx", "zip", "xlsx", "pptx"]),
          ]
        );
      }

      await conn.query(
        `INSERT INTO submissions (
          id, assignment_id, course_id, student_id, receipt_id, version,
          comments, submitted_at, is_late, late_days, late_penalty_percent, status
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON DUPLICATE KEY UPDATE
          comments = VALUES(comments),
          status = VALUES(status),
          version = VALUES(version)`,
        [
          s.id,
          s.assignmentId,
          resolvedCourseId || s.courseId,
          effectiveStudentId,
          s.receiptId,
          s.version || 1,
          s.comments || null,
          toMysqlDatetime(s.submittedAt) || toMysqlDatetime(new Date()),
          s.isLate ? 1 : 0,
          s.lateDays || 0,
          s.latePenaltyPercent || 0,
          s.status || "submitted",
        ]
      );

      const meta = s.fileMetadata;
      const fileKey = meta?.fileKey || s.fileKey || `submission-${s.id}`;
      const originalName = meta?.originalFilename || s.fileName || "submission";
      const storedName = s.storedFileName || fileKey;
      const sizeBytes = meta?.fileSize || parseFileSizeToBytes(s.fileSize);
      const mimeType = meta?.mimeType || s.fileType || "application/octet-stream";
      const ext = meta?.extension || (originalName.includes(".") ? originalName.split(".").pop() : "bin");
      const sha256 =
        meta?.sha256Hash && meta.sha256Hash.length === 64
          ? meta.sha256Hash
          : crypto.createHash("sha256").update(`${s.id}:${originalName}`).digest("hex");

      await conn.query(
        `INSERT INTO submission_files (
          id, submission_id, file_key, original_filename, stored_filename,
          file_size_bytes, mime_type, extension, sha256_hash, upload_time
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON DUPLICATE KEY UPDATE
          file_key = VALUES(file_key),
          original_filename = VALUES(original_filename),
          stored_filename = VALUES(stored_filename),
          file_size_bytes = VALUES(file_size_bytes),
          mime_type = VALUES(mime_type),
          extension = VALUES(extension),
          sha256_hash = VALUES(sha256_hash)`,
        [
          meta?.id || `sf-${s.id}`,
          s.id,
          fileKey,
          originalName,
          storedName,
          sizeBytes,
          mimeType,
          String(ext).slice(0, 32),
          sha256,
          toMysqlDatetime(meta?.uploadTime || s.submittedAt) || toMysqlDatetime(new Date()),
        ]
      );

      await conn.commit();
      return res.json({ success: true });
    } catch (err: any) {
      if (conn) {
        try {
          await conn.rollback();
        } catch {}
      }
      const errCode = String(err?.code || "");
      const isConnectionErr =
        errCode === "ECONNREFUSED" ||
        errCode === "ETIMEDOUT" ||
        errCode === "ENOTFOUND" ||
        errCode === "PROTOCOL_CONNECTION_LOST" ||
        errCode === "ER_ACCESS_DENIED_ERROR" ||
        errCode === "ECONNRESET";
      console.error("[MySQL] POST /submissions error:", err?.code || err?.message || err);
      if (isConnectionErr) {
        markMysqlUnavailable();
        upsertLocal();
        return res.json({ success: true, mode: "local-store" });
      }
      return res.status(500).json({
        success: false,
        error: err?.message || "Failed to save submission to database.",
      });
    } finally {
      if (conn) conn.release();
    }
  });

  router.delete("/submissions/:id", requireAuth, async (req, res) => {
    const authUser = req.authUser!;
    const deleteLocal = (): { ok: boolean } => {
      const store = getLocalStore();
      const existing = store.submissions.find((s) => s.id === req.params.id);
      if (existing && authUser.role === "student" && existing.studentId !== authUser.id) {
        return { ok: false };
      }
      store.submissions = store.submissions.filter((s) => s.id !== req.params.id);
      saveLocalStore();
      return { ok: true };
    };

    if (!(await isMysqlAvailable())) {
      if (!deleteLocal().ok) {
        return res.status(403).json({ success: false, error: "Forbidden." });
      }
      return res.json({ success: true });
    }

    try {
      await ensureTwoFactorColumns();
      const db = getDbPool();
      if (authUser.role === "student") {
        const [rows]: any = await db.query(
          "SELECT student_id FROM submissions WHERE id = ? LIMIT 1",
          [req.params.id]
        );
        if (rows?.[0] && rows[0].student_id !== authUser.id) {
          return res.status(403).json({ success: false, error: "Forbidden." });
        }
      }
      await db.query("DELETE FROM submissions WHERE id = ?", [req.params.id]);
      return res.json({ success: true });
    } catch {
      markMysqlUnavailable();
      if (!deleteLocal().ok) {
        return res.status(403).json({ success: false, error: "Forbidden." });
      }
      return res.json({ success: true });
    }
  });

  router.post("/submissions/:id/grade", requireRole("admin", "faculty"), async (req, res) => {
    const g = req.body;
    const subId = req.params.id;

    const gradeLocal = () => {
      const store = getLocalStore();
      const sub = store.submissions.find((s) => s.id === subId);
      if (sub) {
        sub.status = "graded";
        sub.grade = {
          ...(sub.grade || {}),
          ...g,
          submissionId: subId,
          gradedAt: toIsoString(g.gradedAt),
        };
        saveLocalStore();
      }
    };

    if (!(await isMysqlAvailable())) {
      gradeLocal();
      return res.json({ success: true });
    }

    let conn: any = null;
    try {
      conn = await getDbPool().getConnection();
      await conn.beginTransaction();

      await conn.query("UPDATE submissions SET status = 'graded' WHERE id = ?", [subId]);

      await conn.query(
        `INSERT INTO grades (
          id, submission_id, assignment_id, student_id, faculty_id,
          marks_obtained, max_marks, percentage, feedback, internal_notes, private_notes, graded_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON DUPLICATE KEY UPDATE
          faculty_id = VALUES(faculty_id),
          marks_obtained = VALUES(marks_obtained),
          max_marks = VALUES(max_marks),
          percentage = VALUES(percentage),
          feedback = VALUES(feedback),
          internal_notes = VALUES(internal_notes),
          private_notes = VALUES(private_notes),
          graded_at = VALUES(graded_at)`,
        [
          g.id,
          subId,
          g.assignmentId,
          g.studentId,
          g.facultyId,
          g.marksObtained,
          g.maxMarks,
          g.percentage,
          g.feedback || null,
          g.internalNotes || null,
          g.privateNotes || null,
          toMysqlDatetime(g.gradedAt) || toMysqlDatetime(new Date()),
        ]
      );

      if (Array.isArray(g.auditTrail) && g.auditTrail.length > 0) {
        const latest = g.auditTrail[g.auditTrail.length - 1];
        await conn.query(
          `INSERT INTO grade_audit_trail (id, grade_id, action, changed_by, old_marks, new_marks, changed_at)
           VALUES (?, ?, ?, ?, ?, ?, ?)`,
          [
            `gat-${Date.now()}-${crypto.randomBytes(3).toString("hex")}`,
            g.id,
            latest.action || "Grade Published",
            g.facultyId || null,
            latest.oldMarks ?? null,
            latest.newMarks ?? g.marksObtained,
            toMysqlDatetime(latest.at) || toMysqlDatetime(new Date()),
          ]
        );
      }

      await conn.commit();
      return res.json({ success: true });
    } catch {
      if (conn) {
        try {
          await conn.rollback();
        } catch {}
      }
      markMysqlUnavailable();
      gradeLocal();
      return res.json({ success: true });
    } finally {
      if (conn) conn.release();
    }
  });

  // =========================================================================
  // NOTIFICATIONS, AUDIT LOGS & EMAIL TEMPLATES
  // =========================================================================
  const isNotificationVisibleToUser = (
    n: { userId?: string | null; user_id?: string | null; roleScope?: string | null; role_scope?: string | null },
    authUser: { id: string; role: string }
  ): boolean => {
    const rawUid = n.userId ?? n.user_id ?? "";
    const targetUid = typeof rawUid === "string" ? rawUid.trim() : "";
    const scope = (n.roleScope ?? n.role_scope ?? "all") as string;
    if (targetUid && targetUid !== "all") {
      return targetUid === authUser.id;
    }
    return scope === "all" || scope === authUser.role;
  };

  router.get("/notifications", requireAuth, async (req, res) => {
    res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, private");
    const authUser = req.authUser!;

    const readFromLocal = () => {
      const store = getLocalStore();
      return (store.notifications || []).filter((n) => isNotificationVisibleToUser(n, authUser));
    };

    if (!(await isMysqlAvailable())) {
      return res.json({ success: true, mode: "local-store", notifications: readFromLocal() });
    }

    try {
      await ensureTwoFactorColumns();
      const db = getDbPool();
      const [rows]: any = await db.query(
        `SELECT * FROM notifications
         WHERE user_id = ?
            OR ((user_id IS NULL OR user_id = '' OR user_id = 'all') AND role_scope IN ('all', ?))
         ORDER BY created_at DESC
         LIMIT 200`,
        [authUser.id, authUser.role]
      );
      return res.json({
        success: true,
        mode: "mysql",
        notifications: (rows || []).map((n: any) => ({
          id: n.id,
          userId: n.user_id,
          roleScope: n.role_scope,
          title: n.title,
          message: n.message,
          type: n.type,
          isRead: Boolean(n.is_read),
          actionTab: n.action_tab || undefined,
          createdAt: toIsoString(n.created_at),
        })),
      });
    } catch {
      markMysqlUnavailable();
      return res.json({ success: true, mode: "local-store", notifications: readFromLocal() });
    }
  });

  router.post("/notifications", requireAuth, async (req, res) => {
    const n = req.body || {};
    const targetUid = typeof n.userId === "string" ? n.userId.trim() : "";
    const hasSpecificTarget = Boolean(targetUid && targetUid !== "all");
    const store = getLocalStore();
    const resolveEffectiveRoleScope = async (): Promise<"all" | "student" | "faculty" | "admin"> => {
      const requested = String(n.roleScope || "").toLowerCase();
      if (!hasSpecificTarget) {
        if (requested === "student" || requested === "faculty" || requested === "admin" || requested === "all") {
          return requested;
        }
        return "all";
      }
      if (requested === "student" || requested === "faculty" || requested === "admin") {
        return requested;
      }
      const localTarget = store.users.find((u) => u.id === targetUid);
      if (localTarget?.role === "admin" || localTarget?.role === "faculty" || localTarget?.role === "student") {
        return localTarget.role;
      }
      if (await isMysqlAvailable()) {
        try {
          const db = getDbPool();
          const [uRows]: any = await db.query("SELECT role FROM users WHERE id = ? LIMIT 1", [targetUid]);
          const dbRole = String(uRows?.[0]?.role || "").toLowerCase();
          if (dbRole === "admin" || dbRole === "faculty" || dbRole === "student") {
            return dbRole;
          }
        } catch {}
      }
      return req.authUser!.role === "admin" ? "admin" : "student";
    };

    const effectiveRoleScope = await resolveEffectiveRoleScope();
    const upsertLocal = () => {
      const idx = store.notifications.findIndex((item) => item.id === n.id);
      const record = {
        ...n,
        userId: hasSpecificTarget ? targetUid : null,
        roleScope: effectiveRoleScope,
        type: n.type || "system",
        isRead: Boolean(n.isRead),
        createdAt: toIsoString(n.createdAt),
      };
      if (idx >= 0) {
        store.notifications[idx] = record;
      } else {
        store.notifications.unshift(record);
      }
      saveLocalStore();
    };

    if (!(await isMysqlAvailable())) {
      upsertLocal();
      return res.json({ success: true });
    }

    try {
      await ensureTwoFactorColumns();
      const db = getDbPool();
      await db.query(
        `INSERT INTO notifications (id, user_id, role_scope, title, message, type, is_read, action_tab, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE is_read = VALUES(is_read)`,
        [
          n.id,
          hasSpecificTarget ? targetUid : null,
          effectiveRoleScope,
          n.title,
          n.message,
          n.type || "system",
          n.isRead ? 1 : 0,
          n.actionTab || null,
          toMysqlDatetime(n.createdAt) || toMysqlDatetime(new Date()),
        ]
      );
      return res.json({ success: true });
    } catch {
      markMysqlUnavailable();
      upsertLocal();
      return res.json({ success: true });
    }
  });

  router.patch("/notifications/read-all", requireAuth, async (req, res) => {
    const authUser = req.authUser!;
    const userId =
      authUser.role === "admin" && req.body?.userId ? String(req.body.userId) : authUser.id;
    const markAllLocal = () => {
      const store = getLocalStore();
      store.notifications.forEach((n) => {
        if (isNotificationVisibleToUser(n, { id: userId, role: authUser.role })) {
          n.isRead = true;
        }
      });
      saveLocalStore();
    };

    if (!(await isMysqlAvailable())) {
      markAllLocal();
      return res.json({ success: true });
    }

    try {
      await ensureTwoFactorColumns();
      const db = getDbPool();
      await db.query(
        `UPDATE notifications
         SET is_read = 1
         WHERE user_id = ?
            OR ((user_id IS NULL OR user_id = '' OR user_id = 'all') AND role_scope IN ('all', ?))`,
        [userId, authUser.role]
      );
      return res.json({ success: true });
    } catch {
      markMysqlUnavailable();
      markAllLocal();
      return res.json({ success: true });
    }
  });

  router.patch("/notifications/:id/read", requireAuth, async (req, res) => {
    const authUser = req.authUser!;
    const notifId = String(req.params.id || "").trim();
    const markReadLocal = () => {
      const store = getLocalStore();
      const notif = store.notifications.find(
        (n) => n.id === notifId && isNotificationVisibleToUser(n, authUser)
      );
      if (notif) {
        notif.isRead = true;
        saveLocalStore();
      }
    };

    if (!(await isMysqlAvailable())) {
      markReadLocal();
      return res.json({ success: true });
    }

    try {
      await ensureTwoFactorColumns();
      const db = getDbPool();
      await db.query(
        `UPDATE notifications
         SET is_read = 1
         WHERE id = ?
           AND (
             user_id = ?
             OR ((user_id IS NULL OR user_id = '' OR user_id = 'all') AND role_scope IN ('all', ?))
           )`,
        [notifId, authUser.id, authUser.role]
      );
      return res.json({ success: true });
    } catch {
      markMysqlUnavailable();
      markReadLocal();
      return res.json({ success: true });
    }
  });

  router.delete("/notifications/:id", requireAuth, async (req, res) => {
    const authUser = req.authUser!;
    const notifId = String(req.params.id || "").trim();
    const deleteLocal = () => {
      const store = getLocalStore();
      store.notifications = store.notifications.filter(
        (n) => !(n.id === notifId && isNotificationVisibleToUser(n, authUser))
      );
      saveLocalStore();
    };

    if (!(await isMysqlAvailable())) {
      deleteLocal();
      return res.json({ success: true, id: notifId });
    }

    try {
      await ensureTwoFactorColumns();
      const db = getDbPool();
      await db.query(
        `DELETE FROM notifications
         WHERE id = ?
           AND (
             user_id = ?
             OR ((user_id IS NULL OR user_id = '' OR user_id = 'all') AND role_scope IN ('all', ?))
           )`,
        [notifId, authUser.id, authUser.role]
      );
      return res.json({ success: true, id: notifId });
    } catch {
      markMysqlUnavailable();
      deleteLocal();
      return res.json({ success: true, id: notifId });
    }
  });

  router.delete("/notifications", requireAuth, async (req, res) => {
    const authUser = req.authUser!;
    const userId =
      authUser.role === "admin" && req.query.userId
        ? String(req.query.userId)
        : authUser.id;
    const deleteLocal = () => {
      const store = getLocalStore();
      store.notifications = store.notifications.filter(
        (n) => !isNotificationVisibleToUser(n, { id: userId, role: authUser.role })
      );
      saveLocalStore();
    };

    if (!(await isMysqlAvailable())) {
      deleteLocal();
      return res.json({ success: true });
    }

    try {
      await ensureTwoFactorColumns();
      const db = getDbPool();
      await db.query(
        `DELETE FROM notifications
         WHERE user_id = ?
            OR ((user_id IS NULL OR user_id = '' OR user_id = 'all') AND role_scope IN ('all', ?))`,
        [userId, authUser.role]
      );
      return res.json({ success: true });
    } catch {
      markMysqlUnavailable();
      deleteLocal();
      return res.json({ success: true });
    }
  });

  router.post("/audit-logs", requireAuth, async (req, res) => {
    const l = req.body;
    const insertLocal = () => {
      const store = getLocalStore();
      store.auditLogs.unshift({
        id: l.id || `audit-${Date.now()}`,
        userId: l.userId || "system",
        userName: l.userName || "System",
        userRole: l.userRole || "admin",
        action: l.action,
        entityType: l.entityType || undefined,
        targetEntity: l.targetEntity || undefined,
        entityId: l.entityId || undefined,
        details: l.details || "",
        ipAddress: l.ipAddress || "127.0.0.1",
        status: l.status || undefined,
        timestamp: toIsoString(l.timestamp),
      });
      if (store.auditLogs.length > 500) {
        store.auditLogs = store.auditLogs.slice(0, 500);
      }
      saveLocalStore();
    };

    if (!(await isMysqlAvailable())) {
      insertLocal();
      return res.json({ success: true });
    }

    try {
      await ensureTwoFactorColumns();
      const db = getDbPool();
      await db.query(
        `INSERT INTO audit_logs (id, user_id, user_name, user_role, action, entity_type, target_entity, entity_id, details, ip_address, status, timestamp)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          l.id,
          l.userId && l.userId !== "system" && l.userId !== "admin" ? l.userId : null,
          l.userName || "System",
          l.userRole || "admin",
          l.action,
          l.entityType || null,
          l.targetEntity || null,
          l.entityId || null,
          l.details || "",
          l.ipAddress || "127.0.0.1",
          l.status || null,
          toMysqlDatetime(l.timestamp) || toMysqlDatetime(new Date()),
        ]
      );
      return res.json({ success: true });
    } catch {
      markMysqlUnavailable();
      insertLocal();
      return res.json({ success: true });
    }
  });

  router.post("/email-templates", requireRole("admin"), async (req, res) => {
    const t = req.body;
    const upsertLocal = () => {
      const store = getLocalStore();
      const idx = store.emailTemplates.findIndex((item) => item.id === t.id || item.key === t.key);
      const record = {
        id: t.id,
        key: t.key,
        name: t.name,
        subject: t.subject,
        bodyTemplate: t.bodyTemplate,
        lastUpdated: new Date().toISOString(),
      };
      if (idx >= 0) {
        store.emailTemplates[idx] = record;
      } else {
        store.emailTemplates.push(record);
      }
      saveLocalStore();
    };

    if (!(await isMysqlAvailable())) {
      upsertLocal();
      return res.json({ success: true });
    }

    try {
      await ensureTwoFactorColumns();
      const db = getDbPool();
      await db.query(
        `INSERT INTO email_templates (id, template_key, name, subject, body_template)
         VALUES (?, ?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE
           name = VALUES(name),
           subject = VALUES(subject),
           body_template = VALUES(body_template)`,
        [t.id, t.key, t.name, t.subject, t.bodyTemplate]
      );
      return res.json({ success: true });
    } catch {
      markMysqlUnavailable();
      upsertLocal();
      return res.json({ success: true });
    }
  });

  // =========================================================================
  // AUTH LOGIN / LOGOUT SESSION TRACKING & SECURITY HTML EMAILS
  // =========================================================================
  async function ensureLoginSessionsTable() {
    const db = getDbPool();
    await db.query(`
      CREATE TABLE IF NOT EXISTS user_login_sessions (
        id VARCHAR(64) PRIMARY KEY,
        user_id VARCHAR(64) NULL,
        user_name VARCHAR(150) NOT NULL,
        user_email VARCHAR(180) NOT NULL,
        user_role ENUM('student', 'faculty', 'admin') NOT NULL,
        ip_address VARCHAR(45) NOT NULL,
        location VARCHAR(255) NULL,
        timezone VARCHAR(100) NULL,
        user_agent TEXT NULL,
        login_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        logout_at DATETIME NULL,
        session_status ENUM('active', 'logged_out') NOT NULL DEFAULT 'active',
        CONSTRAINT fk_uls_user
          FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);
  }

  router.get("/login-sessions", requireAuth, async (req, res) => {
    const authUser = req.authUser!;
    const isSessionAdmin = authUser.role === "admin";
    if (!(await isMysqlAvailable())) {
      const store = getLocalStore();
      const sessions = isSessionAdmin
        ? store.loginSessions.slice(0, 200)
        : store.loginSessions.filter((s) => s.user_id === authUser.id).slice(0, 200);
      return res.json({ success: true, sessions });
    }

    try {
      await ensureLoginSessionsTable();
      const db = getDbPool();
      const [rows]: any = isSessionAdmin
        ? await db.query("SELECT * FROM user_login_sessions ORDER BY login_at DESC LIMIT 200")
        : await db.query(
            "SELECT * FROM user_login_sessions WHERE user_id = ? ORDER BY login_at DESC LIMIT 200",
            [authUser.id]
          );
      return res.json({ success: true, sessions: rows });
    } catch {
      markMysqlUnavailable();
      const store = getLocalStore();
      const sessions = isSessionAdmin
        ? store.loginSessions.slice(0, 200)
        : store.loginSessions.filter((s) => s.user_id === authUser.id).slice(0, 200);
      return res.json({ success: true, sessions });
    }
  });

  // Read completed sign-ins before the client can record the new session.
  const TRUSTED_DEVICE_TTL_MS = 30 * 24 * 60 * 60 * 1000;

  async function ensureTrustedDevicesTable() {
    const db = getDbPool();
    await db.query(`
      CREATE TABLE IF NOT EXISTS user_trusted_devices (
        id VARCHAR(64) PRIMARY KEY,
        user_id VARCHAR(64) NOT NULL,
        device_token VARCHAR(128) NOT NULL,
        ip_address VARCHAR(45) NOT NULL,
        verified_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        expires_at DATETIME NOT NULL,
        UNIQUE KEY uq_utd_user_device (user_id, device_token),
        INDEX idx_utd_user_id (user_id)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);
  }

  async function recordTrustedDevice(userId: string, deviceToken: string, ipAddress: string): Promise<void> {
    const cleanToken = String(deviceToken || "").trim();
    const cleanIp = String(ipAddress || "").trim().replace(/^::ffff:/, "").toLowerCase();
    if (!userId || (!cleanToken && !cleanIp)) return;
    const nowIso = new Date().toISOString();
    const expiresIso = new Date(Date.now() + TRUSTED_DEVICE_TTL_MS).toISOString();

    const store = getLocalStore();
    if (!Array.isArray(store.trustedDevices)) store.trustedDevices = [];
    const existingIdx = store.trustedDevices.findIndex(
      (d) => d.userId === userId && (cleanToken ? d.deviceToken === cleanToken : d.ipAddress === cleanIp)
    );
    const entry = {
      id: existingIdx >= 0 ? store.trustedDevices[existingIdx].id : `dev-${Date.now()}-${crypto.randomBytes(3).toString("hex")}`,
      userId,
      deviceToken: cleanToken,
      ipAddress: cleanIp,
      verifiedAt: nowIso,
      expiresAt: expiresIso,
    };
    if (existingIdx >= 0) store.trustedDevices[existingIdx] = entry;
    else store.trustedDevices.unshift(entry);
    saveLocalStore();

    if (cleanToken && (await isMysqlAvailable())) {
      try {
        await ensureTrustedDevicesTable();
        await getDbPool().query(
          `INSERT INTO user_trusted_devices (id, user_id, device_token, ip_address, verified_at, expires_at)
           VALUES (?, ?, ?, ?, ?, ?)
           ON DUPLICATE KEY UPDATE ip_address = VALUES(ip_address), verified_at = VALUES(verified_at), expires_at = VALUES(expires_at)`,
          [entry.id, userId, cleanToken, cleanIp, toMysqlDatetime(nowIso), toMysqlDatetime(expiresIso)]
        );
      } catch {}
    }
  }

  async function isDeviceOrIpTrusted(
    userId: string,
    history: { ip_address: string; user_agent: string | null; login_at?: string | Date | null }[],
    deviceToken: string,
    currentIp: string
  ): Promise<boolean> {
    const cleanToken = String(deviceToken || "").trim();
    const nowMs = Date.now();
    const cutoffMs = nowMs - TRUSTED_DEVICE_TTL_MS;

    let trustedRows: { deviceToken: string; ipAddress: string; expiresAt: number }[] = [];
    const store = getLocalStore();
    if (Array.isArray(store.trustedDevices)) {
      trustedRows = store.trustedDevices
        .filter((d) => d.userId === userId)
        .map((d) => ({
          deviceToken: String(d.deviceToken || ""),
          ipAddress: String(d.ipAddress || "").toLowerCase(),
          expiresAt: new Date(d.expiresAt).getTime() || 0,
        }));
    }

    if (await isMysqlAvailable()) {
      try {
        await ensureTrustedDevicesTable();
        const [rows]: any = await getDbPool().query(
          "SELECT device_token, ip_address, expires_at FROM user_trusted_devices WHERE user_id = ? LIMIT 50",
          [userId]
        );
        if (Array.isArray(rows) && rows.length > 0) {
          trustedRows = rows.map((r: any) => ({
            deviceToken: String(r.device_token || ""),
            ipAddress: String(r.ip_address || "").toLowerCase(),
            expiresAt: new Date(r.expires_at).getTime() || 0,
          }));
        }
      } catch {}
    }

    const recentHistory = history.filter((record) => {
      if (!record.login_at) return true;
      const ts = new Date(record.login_at).getTime();
      return !Number.isFinite(ts) || ts >= cutoffMs;
    });

    // Brand-new account with zero prior logins and zero prior trusted devices
    if (history.length === 0 && trustedRows.length === 0) {
      return true;
    }

    // Check explicit device verification within 30 days
    if (cleanToken) {
      const matchedDevice = trustedRows.find(
        (d) => d.deviceToken && d.deviceToken === cleanToken && d.expiresAt > nowMs
      );
      if (matchedDevice) {
        return true;
      }
      // If user explicitly supplies a fresh/unverified device token while having prior login history,
      // wait: if they have an active recent login session from exact same IP + zero prior device tokens
      // (e.g., transitioning existing users once after upgrade? Wait - switching accounts/reinstalling creates a new deviceToken, so require email verify!)
      return false;
    }

    // Legacy / API / automated clients without deviceToken check 30-day IP familiarity
    const trustedIps = trustedRows.filter((d) => d.expiresAt > nowMs).map((d) => d.ipAddress).filter(Boolean);
    const knownIps = recentHistory
      .map((record) => record.ip_address?.trim().replace(/^::ffff:/, "").toLowerCase())
      .filter(Boolean);
    return trustedIps.includes(currentIp) || knownIps.includes(currentIp);
  }

  async function previousLogins(userId: string, email: string): Promise<
    { ip_address: string; user_agent: string | null; login_at?: string | Date | null }[]
  > {
    if (await isMysqlAvailable()) {
      try {
        const [rows]: any = await getDbPool().query(
          `SELECT ip_address, user_agent, login_at FROM user_login_sessions
           WHERE user_id = ? OR LOWER(user_email) = LOWER(?)
           ORDER BY login_at DESC LIMIT 50`,
          [userId, email]
        );
        return rows;
      } catch (error: any) {
        // A database without a login sessions table has no recorded sign-ins yet.
        if (error?.code === "ER_NO_SUCH_TABLE") return [];
        throw error;
      }
    }
    if (hasMysqlConfig()) throw new Error("Could not read login history.");
    return getLocalStore().loginSessions.filter(
      (s) => s.user_id === userId || s.user_email?.toLowerCase() === email.toLowerCase()
    );
  }

  function loginIp(req: express.Request) {
    return String(req.ip || req.socket.remoteAddress || "").replace(/^::ffff:/, "").toLowerCase();
  }

  // Only completed sign-ins issue a login notice. Registration issues its
  // own token and welcome email, and session tracking can be replayed safely.
  async function issueLoginSession(req: express.Request, user: {
    id: string; email: string; role: string; name: string;
    studentIdNumber?: string; employeeIdNumber?: string;
  }, options: { locationVerified?: boolean; history?: Awaited<ReturnType<typeof previousLogins>> } = {}) {
    const token = issueSessionToken(user);
    if (options.locationVerified) return token;
    const history = options.history ?? await previousLogins(user.id, user.email).catch(() => []);
    const account = { userName: user.name, userEmail: user.email, userRole: user.role };
    const institutionalId = user.studentIdNumber || user.employeeIdNumber;

    // Provider latency or failure should never delay the login response.
    void getRequestTelemetry(req, req.body?.timezone)
      .then(async (telemetry) => {
        const unrecognized = history.length > 0 && !history.some(
          (s) => s.ip_address === telemetry.ipAddress || s.user_agent === telemetry.userAgent
        );
        const mail = unrecognized
          ? buildSecurityAlertEmail({
              ...account,
              alertTitle: user.role === "admin"
                ? "Unrecognized Administrator Sign-In Detected"
                : "Unrecognized Account Sign-In Detected",
              alertDescription: `A new device signed into your account (${institutionalId || user.email}) from ${telemetry.location} (IP: ${telemetry.ipAddress}). If this was not you, change your password immediately and enable Two-Step Verification.`,
              severity: "critical",
              telemetry,
            })
          : buildLoginAlertEmail({
              ...account,
              ...telemetry,
              institutionalId,
              loginTime: telemetry.timestamp,
            });
        const result = await sendHtmlEmail({ to: user.email, ...mail });
        if (!result.sent) console.warn("[LoginEmail] Delivery failed:", result.provider);
      })
      .catch(() => console.warn("[LoginEmail] Unable to prepare sign-in notification."));
    return token;
  }

  router.post("/auth/login-event", requireAuth, async (req, res) => {
    try {
      const authUser = req.authUser!;
      const { sessionId, userId, timezone } = req.body || {};
      if (userId && userId !== authUser.id) {
        return res.status(403).json({ success: false, error: "Forbidden: Session user mismatch." });
      }
      const { id: validUserId, name: userName, email: userEmail, role: validRole } = authUser;
      if (!userEmail || !userName) {
        return res.status(400).json({ success: false, error: "userEmail and userName are required." });
      }

      const ipAddress = loginIp(req);
      const geo = await lookupIpLocation(req, ipAddress);
      const resolvedTz = timezone || geo.timezone || "Asia/Kolkata";
      const userAgent = String(req.headers["user-agent"] || "Web Browser");

      let formattedLoginTime = new Date().toISOString();
      try {
        formattedLoginTime = new Date().toLocaleString("en-IN", {
          timeZone: resolvedTz,
          year: "numeric",
          month: "short",
          day: "2-digit",
          hour: "2-digit",
          minute: "2-digit",
          second: "2-digit",
          hour12: true,
        });
      } catch {
        formattedLoginTime = new Date().toUTCString();
      }

      const id = sessionId || `sess-${Date.now()}-${crypto.randomBytes(4).toString("hex")}`;

      const recordInLocalStore = () => {
        const store = getLocalStore();
        const foundUser = store.users.find(
          (u) => u.id === validUserId || (u.email && u.email.toLowerCase() === String(userEmail).toLowerCase())
        );

        store.loginSessions.unshift({
          id,
          user_id: foundUser?.id || validUserId,
          user_name: userName,
          user_email: userEmail,
          user_role: validRole,
          ip_address: ipAddress,
          location: geo.location,
          timezone: resolvedTz,
          user_agent: userAgent,
          login_at: new Date().toISOString(),
          logout_at: null,
          session_status: "active",
        });
        if (store.loginSessions.length > 200) {
          store.loginSessions = store.loginSessions.slice(0, 200);
        }
        saveLocalStore();
      };

      if (!(await isMysqlAvailable())) {
        recordInLocalStore();
      } else {
        try {
          const db = getDbPool();
          await ensureLoginSessionsTable();
          let resolvedUserId: string | null = null;
          if (validUserId) {
            const [uRows]: any = await db.query(
              "SELECT id FROM users WHERE id = ? LIMIT 1",
              [validUserId]
            );
            if (uRows.length > 0) {
              resolvedUserId = validUserId;
            }
          }

          const loginDate = new Date();
          await db.query(
            `INSERT INTO user_login_sessions (
              id, user_id, user_name, user_email, user_role,
              ip_address, location, timezone, user_agent, login_at, session_status
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'active')`,
            [
              id,
              resolvedUserId,
              userName,
              userEmail,
              validRole,
              ipAddress,
              geo.location,
              resolvedTz,
              userAgent,
              toMysqlDatetime(loginDate),
            ]
          );

          try {
            await ensureExtendedAuditTables();
            const loginIstShort = formatIstShort(loginDate, true);
            await db.query(
              `INSERT INTO user_session_durations (
                session_id, user_id, user_name, user_email, user_role, user_timezone,
                login_at_utc, logout_at_utc, login_ist, logout_ist, online_window_ist,
                duration_minutes, duration_hm, session_status
              ) VALUES (?, ?, ?, ?, ?, ?, ?, NULL, ?, NULL, ?, 0, '0h 0m', 'active')`,
              [
                id,
                resolvedUserId,
                userName,
                userEmail,
                validRole,
                resolvedTz || null,
                toMysqlDatetime(loginDate),
                loginIstShort,
                `${loginIstShort} - Active (IST)`,
              ]
            );
          } catch {
            // Non-fatal session duration logging
          }
        } catch {
          markMysqlUnavailable();
          recordInLocalStore();
        }
      }

      return res.json({
        success: true,
        sessionId: id,
        ipAddress,
        location: geo.location,
        timezone: resolvedTz,
        loginTime: formattedLoginTime,
      });
    } catch (err: any) {
      return res.status(500).json({ success: false, error: err?.message });
    }
  });

  router.post("/auth/logout-event", async (req, res) => {
    try {
      if (req.authUser?.jti) {
        revokeSessionToken(req.authUser.jti, req.authUser.exp);
      }
      const { sessionId, userId, userEmail, userName, userRole, timezone } = req.body || {};
      const nowIso = new Date().toISOString();
      let sessionRow: any = null;

      const updateInLocalStore = () => {
        const store = getLocalStore();
        if (sessionId) {
          sessionRow = store.loginSessions.find((s) => s.id === sessionId) || null;
        } else if (userId || userEmail) {
          sessionRow =
            store.loginSessions.find(
              (s) =>
                (userId && s.user_id === userId) ||
                (userEmail && s.user_email.toLowerCase() === String(userEmail).toLowerCase())
            ) || null;
        }

        store.loginSessions.forEach((s) => {
          const matchesId = sessionId && s.id === sessionId;
          const matchesUser = userId && s.user_id === userId && s.session_status === "active";
          const matchesEmail =
            userEmail &&
            s.user_email.toLowerCase() === String(userEmail).toLowerCase() &&
            s.session_status === "active";
          if (matchesId || matchesUser || matchesEmail) {
            s.logout_at = nowIso;
            s.session_status = "logged_out";
          }
        });
        saveLocalStore();
      };

      if (!(await isMysqlAvailable())) {
        updateInLocalStore();
      } else {
        try {
          const db = getDbPool();
          await ensureLoginSessionsTable();
          const now = toMysqlDatetime(new Date());

          if (sessionId) {
            const [sRows]: any = await db.query(
              "SELECT * FROM user_login_sessions WHERE id = ? LIMIT 1",
              [sessionId]
            );
            sessionRow = sRows[0] || null;
          } else if (userId || userEmail) {
            const [sRows]: any = await db.query(
              `SELECT * FROM user_login_sessions
               WHERE (${userId ? "user_id = ?" : "0=1"} OR LOWER(user_email) = LOWER(?))
               ORDER BY login_at DESC LIMIT 1`,
              userId ? [userId, userEmail || ""] : [userEmail || ""]
            );
            sessionRow = sRows[0] || null;
          }

          if (sessionId) {
            await db.query(
              `UPDATE user_login_sessions
               SET logout_at = ?, session_status = 'logged_out'
               WHERE id = ?`,
              [now, sessionId]
            );
          }

          if (userId) {
            await db.query(
              `UPDATE user_login_sessions
               SET logout_at = ?, session_status = 'logged_out'
               WHERE user_id = ? AND session_status = 'active'`,
              [now, userId]
            );
          }

          if (userEmail) {
            await db.query(
              `UPDATE user_login_sessions
               SET logout_at = ?, session_status = 'logged_out'
               WHERE LOWER(user_email) = LOWER(?) AND session_status = 'active'`,
              [now, userEmail]
            );
          }

          try {
            await ensureExtendedAuditTables();
            const logoutDate = new Date();
            const logoutMysql = toMysqlDatetime(logoutDate);
            const logoutIstWithDate = formatIstShort(logoutDate, true);
            const logoutIstTimeOnly = formatIstShort(logoutDate, false);
            const logoutDayIst = logoutIstWithDate.split(",")[0]?.trim() || "";

            const [durRows]: any = await db.query(
              `SELECT session_id, login_ist,
                      GREATEST(0, TIMESTAMPDIFF(SECOND, login_at_utc, ?)) AS elapsed_seconds
               FROM user_session_durations
               WHERE (${sessionId ? "session_id = ?" : "0=1"}
                  OR (${userId ? "user_id = ? AND session_status = 'active'" : "0=1"})
                  OR (${userEmail ? "LOWER(user_email) = LOWER(?) AND session_status = 'active'" : "0=1"}))`,
              [
                logoutMysql,
                ...(sessionId ? [sessionId] : []),
                ...(userId ? [userId] : []),
                ...(userEmail ? [userEmail] : []),
              ]
            );

            for (const dur of durRows || []) {
              const totalMinutes = Math.max(0, Math.round(Number(dur.elapsed_seconds || 0) / 60));
              const hours = Math.floor(totalMinutes / 60);
              const mins = totalMinutes % 60;
              const durationHm = `${hours}h ${mins}m`;
              const loginIstStr = String(dur.login_ist || "").trim();
              const loginDayIst = loginIstStr.split(",")[0]?.trim() || "";
              const endShort =
                loginDayIst && logoutDayIst && loginDayIst === logoutDayIst
                  ? logoutIstTimeOnly
                  : logoutIstWithDate;
              const windowStr = loginIstStr
                ? `${loginIstStr} - ${endShort} IST`
                : `${logoutIstWithDate} IST`;

              await db.query(
                `UPDATE user_session_durations
                 SET logout_at_utc = ?, logout_ist = ?, online_window_ist = ?,
                     duration_minutes = ?, duration_hm = ?, session_status = 'logged_out'
                 WHERE session_id = ?`,
                [logoutMysql, logoutIstWithDate, windowStr, totalMinutes, durationHm, dur.session_id]
              );
            }
          } catch {
            // Non-fatal session duration logging
          }
        } catch {
          markMysqlUnavailable();
          updateInLocalStore();
        }
      }

      // Sign-out confirmation emails are disabled for both Users and Administrators.
      return res.json({ success: true, emailSent: false });
    } catch (err: any) {
      return res.status(500).json({ success: false, error: err?.message });
    }
  });

  // =========================================================================
  // SERVER-SIDE FORGOT PASSWORD OTP FLOW (MySQL + LocalStore + In-Memory)
  // =========================================================================
  interface ServerResetTokenRecord {
    email: string;
    userId: string;
    userName: string;
    userRole: string;
    codeHash: string;
    expiresAt: number;
    attempts: number;
    used: boolean;
  }

  interface ServerResetToken {
    email: string;
    userId: string;
    codeHash: string;
    expiresAt: number;
    attempts: number;
    used: boolean;
  }

  const memoryResetTokens = new Map<string, ServerResetTokenRecord>();
  const serverResetTokens = new Map<string, ServerResetToken>();
  const resetDispatchTimestamps = new Map<string, number[]>();

  function hashResetCode(normEmail: string, code: string): string {
    const salt = crypto.randomBytes(16).toString("hex");
    const digest = crypto
      .createHash("sha256")
      .update(`${salt}:${normEmail}:${code.trim()}`)
      .digest("hex");
    return `${salt}:${digest}`;
  }

  function verifyHashedCode(contextKey: string, code: string, storedHash: string): boolean {
    const cleanCode = String(code || "").trim();
    const expected = String(storedHash || "").trim();
    if (!cleanCode || !expected) return false;
    if (expected.includes(":")) {
      const [salt, digestHex] = expected.split(":");
      if (!salt || !digestHex) return false;
      const computed = crypto
        .createHash("sha256")
        .update(`${salt}:${contextKey}:${cleanCode}`)
        .digest("hex");
      return timingSafeEqualHex(computed.toLowerCase(), digestHex.toLowerCase());
    }
    const legacy = crypto
      .createHash("sha256")
      .update(`${contextKey}:${cleanCode}`)
      .digest("hex");
    return timingSafeEqualHex(legacy.toLowerCase(), expected.toLowerCase());
  }

  function hashPasswordPbkdf2(plainPassword: string): string {
    const iterations = 100000;
    const salt = crypto.randomBytes(16);
    const derived = crypto.pbkdf2Sync(plainPassword, salt, iterations, 32, "sha256");
    return `pbkdf2:${iterations}:${salt.toString("hex")}:${derived.toString("hex")}`;
  }

  const OTP_COOLDOWN_MS = 60 * 1000; // 60s cooldown between resends
  const OTP_WINDOW_MS = 30 * 60 * 1000; // 30-minute window
  const OTP_MAX_PER_EMAIL = 3; // 1 initial + 2 resends max per 30 min
  const OTP_MAX_PER_IP = 5; // max 5 OTP sends per 30 min per IP
  const resetIpDispatchTimestamps = new Map<string, number[]>();

  function checkResetDispatchRateLimit(
    emailKey: string,
    ipKey: string
  ): { allowed: boolean; retryAfterSeconds?: number; remainingResends: number; reason?: string } {
    const now = Date.now();
    const recentEmail = (resetDispatchTimestamps.get(emailKey) || []).filter(
      (ts) => now - ts < OTP_WINDOW_MS
    );
    resetDispatchTimestamps.set(emailKey, recentEmail);

    const recentIp = (resetIpDispatchTimestamps.get(ipKey) || []).filter(
      (ts) => now - ts < OTP_WINDOW_MS
    );
    resetIpDispatchTimestamps.set(ipKey, recentIp);

    if (recentIp.length >= OTP_MAX_PER_IP) {
      const oldestIp = recentIp[0];
      const retryAfterSeconds = Math.max(1, Math.ceil((oldestIp + OTP_WINDOW_MS - now) / 1000));
      return {
        allowed: false,
        retryAfterSeconds,
        remainingResends: 0,
        reason: `Too many OTP requests from this network. Please wait ${retryAfterSeconds} seconds.`,
      };
    }

    if (recentEmail.length > 0) {
      const lastSentAt = recentEmail[recentEmail.length - 1];
      const sinceLast = now - lastSentAt;
      if (sinceLast < OTP_COOLDOWN_MS) {
        const retryAfterSeconds = Math.max(1, Math.ceil((OTP_COOLDOWN_MS - sinceLast) / 1000));
        return {
          allowed: false,
          retryAfterSeconds,
          remainingResends: Math.max(0, OTP_MAX_PER_EMAIL - recentEmail.length),
          reason: `Please wait ${retryAfterSeconds} seconds before requesting another OTP.`,
        };
      }
    }

    if (recentEmail.length >= OTP_MAX_PER_EMAIL) {
      const oldest = recentEmail[0];
      const retryAfterSeconds = Math.max(1, Math.ceil((oldest + OTP_WINDOW_MS - now) / 1000));
      const mins = Math.ceil(retryAfterSeconds / 60);
      return {
        allowed: false,
        retryAfterSeconds,
        remainingResends: 0,
        reason: `Maximum OTP resend limit (${OTP_MAX_PER_EMAIL} codes in 30 minutes) reached. Please wait ${mins} minute(s) before trying again.`,
      };
    }

    return {
      allowed: true,
      remainingResends: Math.max(0, OTP_MAX_PER_EMAIL - recentEmail.length - 1),
    };
  }

  function recordResetDispatchSuccess(emailKey: string, ipKey: string): void {
    const now = Date.now();
    const recentEmail = (resetDispatchTimestamps.get(emailKey) || []).filter(
      (ts) => now - ts < OTP_WINDOW_MS
    );
    recentEmail.push(now);
    resetDispatchTimestamps.set(emailKey, recentEmail);

    const recentIp = (resetIpDispatchTimestamps.get(ipKey) || []).filter(
      (ts) => now - ts < OTP_WINDOW_MS
    );
    recentIp.push(now);
    resetIpDispatchTimestamps.set(ipKey, recentIp);
  }

  async function ensurePasswordResetTable() {
    const db = getDbPool();
    await db.query(`
      CREATE TABLE IF NOT EXISTS password_reset_tokens (
        email VARCHAR(180) PRIMARY KEY,
        user_id VARCHAR(64) NOT NULL,
        user_name VARCHAR(150) NOT NULL,
        user_role VARCHAR(32) NOT NULL,
        code_hash VARCHAR(128) NOT NULL,
        expires_at DATETIME NOT NULL,
        expires_at_ms BIGINT NOT NULL,
        attempts INT NOT NULL DEFAULT 0,
        used TINYINT(1) NOT NULL DEFAULT 0,
        created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);
  }

  async function saveResetTokenRecord(record: ServerResetTokenRecord): Promise<void> {
    memoryResetTokens.set(record.email, record);
    if (!(await isMysqlAvailable())) return;
    try {
      await ensurePasswordResetTable();
      const db = getDbPool();
      await db.query(
        `INSERT INTO password_reset_tokens (email, user_id, user_name, user_role, code_hash, expires_at, expires_at_ms, attempts, used)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE
           user_id = VALUES(user_id),
           user_name = VALUES(user_name),
           user_role = VALUES(user_role),
           code_hash = VALUES(code_hash),
           expires_at = VALUES(expires_at),
           expires_at_ms = VALUES(expires_at_ms),
           attempts = VALUES(attempts),
           used = VALUES(used),
           created_at = CURRENT_TIMESTAMP`,
        [
          record.email,
          record.userId,
          record.userName,
          record.userRole,
          record.codeHash,
          toMysqlDatetime(new Date(record.expiresAt)),
          record.expiresAt,
          record.attempts,
          record.used ? 1 : 0,
        ]
      );
    } catch (dbErr: any) {
      markMysqlUnavailable();
      console.warn("[PasswordReset] DB save fallback to memory:", dbErr?.message || dbErr);
    }
  }

  async function getResetTokenRecord(normEmail: string): Promise<ServerResetTokenRecord | null> {
    if (await isMysqlAvailable()) {
      try {
        await ensurePasswordResetTable();
        const db = getDbPool();
        const [rows]: any = await db.query(
          "SELECT * FROM password_reset_tokens WHERE email = ? LIMIT 1",
          [normEmail]
        );
        if (rows.length > 0) {
          const r = rows[0];
          const memRecord = memoryResetTokens.get(normEmail);
          const expiresAt = Number(r.expires_at_ms) || memRecord?.expiresAt || 0;
          return {
            email: r.email,
            userId: r.user_id,
            userName: r.user_name,
            userRole: r.user_role,
            codeHash: r.code_hash,
            expiresAt,
            attempts: Number(r.attempts) || 0,
            used: Boolean(r.used),
          };
        }
      } catch (dbErr: any) {
        markMysqlUnavailable();
        console.warn("[PasswordReset] DB read fallback to memory:", dbErr?.message || dbErr);
      }
    }
    return memoryResetTokens.get(normEmail) || null;
  }

  async function updateResetTokenState(
    normEmail: string,
    updates: { attempts?: number; used?: boolean }
  ): Promise<void> {
    const existingMem = memoryResetTokens.get(normEmail);
    if (existingMem) {
      memoryResetTokens.set(normEmail, {
        ...existingMem,
        ...(updates.attempts !== undefined ? { attempts: updates.attempts } : {}),
        ...(updates.used !== undefined ? { used: updates.used } : {}),
      });
    }
    if (!(await isMysqlAvailable())) return;
    try {
      await ensurePasswordResetTable();
      const db = getDbPool();
      const setClauses: string[] = [];
      const values: any[] = [];
      if (updates.attempts !== undefined) {
        setClauses.push("attempts = ?");
        values.push(updates.attempts);
      }
      if (updates.used !== undefined) {
        setClauses.push("used = ?");
        values.push(updates.used ? 1 : 0);
      }
      if (setClauses.length > 0) {
        values.push(normEmail);
        await db.query(
          `UPDATE password_reset_tokens SET ${setClauses.join(", ")} WHERE email = ?`,
          values
        );
      }
    } catch {
      markMysqlUnavailable();
    }
  }

  async function findUserByIdentifier(identifier: string): Promise<any | null> {
    const term = String(identifier || "").trim().toLowerCase();
    if (!term) return null;

    if (await isMysqlAvailable()) {
      try {
        const db = getDbPool();
        const [rows]: any = await db.query(
          `SELECT u.*, d.name AS dept_name
           FROM users u
           LEFT JOIN departments d ON u.department_id = d.id
           WHERE LOWER(u.email) = LOWER(?)
              OR LOWER(COALESCE(u.alternate_email, '')) = LOWER(?)
              OR LOWER(COALESCE(u.student_id_number, '')) = LOWER(?)
           LIMIT 1`,
          [term, term, term]
        );
        if (rows.length > 0) {
          const u = rows[0];
          return {
            id: u.id,
            name: u.name,
            email: u.email,
            alternateEmail: u.alternate_email || undefined,
            role: u.role,
            status: u.status,
            studentIdNumber: u.student_id_number || undefined,
            departmentId: u.department_id,
            departmentName: u.dept_name || undefined,
          };
        }
      } catch {
        markMysqlUnavailable();
      }
    }

    const store = getLocalStore();
    const found = store.users.find(
      (u) =>
        (u.email && u.email.toLowerCase() === term) ||
        (u.alternateEmail && u.alternateEmail.toLowerCase() === term) ||
        (u.studentIdNumber && u.studentIdNumber.toLowerCase() === term) ||
        (u.employeeIdNumber && u.employeeIdNumber.toLowerCase() === term)
    );
    return found || null;
  }

  // Anti-Bot "I am not a robot" signed challenge issuer (supports batch ?count=1..5 for 0ms client cache)
  router.get("/auth/human-challenge", (req, res) => {
    const clientIp = extractClientIp(req);
    const rawCount = Number(req.query.count || 1);
    const count = Number.isFinite(rawCount) ? Math.min(5, Math.max(1, Math.floor(rawCount))) : 1;
    const challenges = Array.from({ length: count }, () => issueHumanChallenge(clientIp));
    return res.json({ success: true, ...challenges[0], challenges });
  });

  router.post("/auth/forgot-password-request", async (req, res) => {
    try {
      const { email, timezone, challengeToken, challengeAnswer, honeypot } = req.body || {};
      const clientIp = extractClientIp(req);

      // 1. Strict Backend Anti-Bot ("I am not a robot") Verification
      const humanCheck = verifyHumanChallenge({
        challengeToken,
        challengeAnswer,
        honeypot,
        clientIp,
      });
      if (!humanCheck.valid) {
        return res.status(403).json({
          success: false,
          emailSent: false,
          code: "BOT_CHECK_FAILED",
          error: humanCheck.error,
        });
      }

      const cleanEmail = String(email || "").trim();
      const normEmail = cleanEmail.toLowerCase();

      if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
        return res.status(400).json({
          success: false,
          emailSent: false,
          error: "Please enter a valid email address.",
        });
      }

      // 2. Strict OTP Cooldown & Resend Limitation (per email & per IP)
      const rateLimit = checkResetDispatchRateLimit(normEmail, clientIp);
      if (!rateLimit.allowed) {
        res.setHeader("Retry-After", String(rateLimit.retryAfterSeconds || 60));
        return res.status(429).json({
          success: false,
          emailSent: false,
          code: "OTP_LIMIT_REACHED",
          retryAfterSeconds: rateLimit.retryAfterSeconds,
          remainingResends: rateLimit.remainingResends,
          error: rateLimit.reason,
        });
      }

      // 3. Strict Database-Only Account Verification (never trust client-supplied fallback user)
      let resolvedUser: {
        id: string;
        name: string;
        email: string;
        role: string;
        status?: string;
      } | null = null;

      const matched = await findUserByIdentifier(cleanEmail);
      if (matched) {
        const matchedPrimary =
          matched.email && String(matched.email).trim().toLowerCase() === normEmail;
        const matchedAlt =
          matched.alternateEmail &&
          String(matched.alternateEmail).trim().toLowerCase() === normEmail;
        if (matchedPrimary || matchedAlt) {
          resolvedUser = {
            id: matched.id,
            name: matched.name || "Portal User",
            email: matchedAlt ? String(matched.alternateEmail).trim() : String(matched.email).trim(),
            role: matched.role || "student",
            status: matched.status,
          };
        }
      }

      if (!resolvedUser) {
        return res.status(404).json({
          success: false,
          emailSent: false,
          notFound: true,
          error:
            "This email address is not registered in our database. Only existing database accounts can reset their password.",
        });
      }

      if (resolvedUser.status === "inactive") {
        return res.status(403).json({
          success: false,
          emailSent: false,
          error: "Your account is currently deactivated. Please contact the administrator.",
        });
      }

      const otpCode = String(crypto.randomInt(100000, 1000000));
      const telemetry = await getRequestTelemetry(req, timezone);
      const emailPayload = buildForgotPasswordEmail({
        userName: resolvedUser.name,
        userEmail: resolvedUser.email,
        userRole: resolvedUser.role,
        code: otpCode,
        expiresInMinutes: 15,
        ipAddress: telemetry.ipAddress,
        location: telemetry.location,
      });

      const mailResult = await sendHtmlEmail({
        to: resolvedUser.email,
        subject: emailPayload.subject,
        text: emailPayload.text,
        html: emailPayload.html,
      });

      if (!mailResult.sent) {
        return res.status(isEmailConfigured() ? 502 : 503).json({
          success: false,
          emailSent: false,
          code: isEmailConfigured() ? "EMAIL_DELIVERY_FAILED" : "EMAIL_NOT_CONFIGURED",
          provider: mailResult.provider,
          error:
            mailResult.error ||
            "Failed to send the 6-digit verification email. Please verify email server settings.",
        });
      }

      const expiresAt = Date.now() + 15 * 60 * 1000;
      await saveResetTokenRecord({
        email: normEmail,
        userId: resolvedUser.id,
        userName: resolvedUser.name,
        userRole: resolvedUser.role,
        codeHash: hashResetCode(normEmail, otpCode),
        expiresAt,
        attempts: 0,
        used: false,
      });
      recordResetDispatchSuccess(normEmail, clientIp);
      void recordOtpAuditEntry({
        challengeId: `reset:${normEmail}`,
        userId: resolvedUser.id,
        userEmail: normEmail,
        userRole: resolvedUser.role,
        otpType: "password_reset",
        otpCode,
        deliveryChannels: "email",
        sequenceNo: Math.max(1, 3 - Number(rateLimit?.remainingResends ?? 2)),
        status: "sent",
        ipAddress: clientIp,
      });

      return res.json({
        success: true,
        emailSent: true,
        provider: mailResult.provider,
        deliveredTo: resolvedUser.email,
        expiresAt,
        cooldownSeconds: Math.ceil(OTP_COOLDOWN_MS / 1000),
        remainingResends: rateLimit.remainingResends,
      });
    } catch (err: any) {
      console.error("[PasswordReset] Request error:", err?.message || err);
      return res.status(500).json({
        success: false,
        emailSent: false,
        error: "Server error processing password reset request.",
      });
    }
  });

  router.post("/auth/forgot-password-verify", async (req, res) => {
    try {
      const { email, code } = req.body || {};
      const normEmail = String(email || "").trim().toLowerCase();
      const cleanCode = String(code || "").trim();

      if (!normEmail || !/^\d{6}$/.test(cleanCode)) {
        return res.status(400).json({
          valid: false,
          error: "Please enter a valid 6-digit verification code.",
        });
      }

      const record = await getResetTokenRecord(normEmail);
      if (!record) {
        return res.status(404).json({
          valid: false,
          error: "No active password recovery request found for this email. Please request a new code.",
        });
      }

      if (record.used) {
        return res.status(400).json({
          valid: false,
          error: "This verification code has already been used or invalidated. Please request a new one.",
        });
      }

      if (Date.now() > record.expiresAt) {
        void markOtpAuditStatus({
          challengeId: `reset:${normEmail}`,
          userId: record.userId,
          userEmail: normEmail,
          status: "expired",
        });
        return res.status(400).json({
          valid: false,
          error: "Verification code has expired. Codes are valid for 15 minutes only.",
        });
      }

      if (record.attempts >= 3) {
        await updateResetTokenState(normEmail, { used: true });
        void markOtpAuditStatus({
          challengeId: `reset:${normEmail}`,
          userId: record.userId,
          userEmail: normEmail,
          status: "failed",
        });
        return res.status(429).json({
          valid: false,
          error: "Too many incorrect attempts. Please request a new verification code.",
        });
      }

      if (!verifyHashedCode(normEmail, cleanCode, record.codeHash)) {
        const nextAttempts = record.attempts + 1;
        const exhausted = nextAttempts >= 3;
        await updateResetTokenState(normEmail, {
          attempts: nextAttempts,
          ...(exhausted ? { used: true } : {}),
        });
        if (exhausted) {
          void markOtpAuditStatus({
            challengeId: `reset:${normEmail}`,
            userId: record.userId,
            userEmail: normEmail,
            status: "failed",
          });
        }
        const remaining = Math.max(0, 3 - nextAttempts);
        return res.status(400).json({
          valid: false,
          error: exhausted
            ? "Too many incorrect attempts. This code has been invalidated; please request a new one."
            : `Invalid verification code. (${remaining} attempt${remaining === 1 ? "" : "s"} remaining)`,
        });
      }

      void markOtpAuditStatus({
        challengeId: `reset:${normEmail}`,
        userId: record.userId,
        userEmail: normEmail,
        status: "verified",
      });
      return res.json({ valid: true, userId: record.userId });
    } catch (err: any) {
      return res.status(500).json({ valid: false, error: err?.message || "Failed to verify code." });
    }
  });

  router.post("/auth/forgot-password-confirm", async (req, res) => {
    try {
      const { email, code, newPassword, passwordHash, timezone } = req.body || {};
      const normEmail = String(email || "").trim().toLowerCase();
      const cleanCode = String(code || "").trim();
      const cleanPass = String(newPassword || "").trim();

      if (!normEmail || !/^\d{6}$/.test(cleanCode)) {
        return res.status(400).json({
          success: false,
          error: "Valid email and 6-digit verification code are required.",
        });
      }

      if (cleanPass.length < 6) {
        const validClientHash =
          typeof passwordHash === "string" &&
          (passwordHash.startsWith("pbkdf2:") || /^[a-f0-9]{64}$/i.test(passwordHash));
        if (!validClientHash || cleanPass.length > 0) {
          return res.status(400).json({
            success: false,
            error: "New password must be at least 6 characters.",
          });
        }
      }

      const record = await getResetTokenRecord(normEmail);
      if (!record) {
        return res.status(404).json({
          success: false,
          error: "No active password recovery request found for this email.",
        });
      }

      if (record.used) {
        return res.status(400).json({
          success: false,
          error: "This verification code has already been used. Please request a new one.",
        });
      }

      if (Date.now() > record.expiresAt) {
        void markOtpAuditStatus({
          challengeId: `reset:${normEmail}`,
          userId: record.userId,
          userEmail: normEmail,
          status: "expired",
        });
        return res.status(400).json({
          success: false,
          error: "Verification code has expired. Please request a new one.",
        });
      }

      if (record.attempts >= 3) {
        await updateResetTokenState(normEmail, { used: true });
        void markOtpAuditStatus({
          challengeId: `reset:${normEmail}`,
          userId: record.userId,
          userEmail: normEmail,
          status: "failed",
        });
        return res.status(429).json({
          success: false,
          error: "Too many incorrect attempts. This verification code has been invalidated.",
        });
      }

      if (!verifyHashedCode(normEmail, cleanCode, record.codeHash)) {
        const nextAttempts = record.attempts + 1;
        await updateResetTokenState(normEmail, {
          attempts: nextAttempts,
          ...(nextAttempts >= 3 ? { used: true } : {}),
        });
        if (nextAttempts >= 3) {
          void markOtpAuditStatus({
            challengeId: `reset:${normEmail}`,
            userId: record.userId,
            userEmail: normEmail,
            status: "failed",
          });
        }
        const remaining = Math.max(0, 3 - nextAttempts);
        return res.status(400).json({
          success: false,
          error: `Invalid verification code. (${remaining} attempt${remaining === 1 ? "" : "s"} remaining)`,
        });
      }

      await updateResetTokenState(normEmail, { used: true });

      const finalHash =
        cleanPass.length >= 6 ? hashPasswordPbkdf2(cleanPass) : String(passwordHash);

      const store = getLocalStore();
      const localUser = store.users.find((u) => u.id === record.userId);
      if (localUser) {
        localUser.passwordHash = finalHash;
        saveLocalStore();
      }

      if (await isMysqlAvailable()) {
        try {
          const db = getDbPool();
          await db.query("UPDATE users SET password_hash = ? WHERE id = ?", [
            finalHash,
            record.userId,
          ]);
        } catch (dbErr: any) {
          markMysqlUnavailable();
          console.warn("[PasswordReset] DB password update notice:", dbErr?.message || dbErr);
        }
      }

      void recordPasswordHashEntry({
        userId: record.userId,
        userName: record.userName,
        userEmail: normEmail,
        userRole: record.userRole,
        passwordHash: finalHash,
        eventType: "password_reset",
      });
      void markOtpAuditStatus({
        challengeId: `reset:${normEmail}`,
        userId: record.userId,
        userEmail: normEmail,
        status: "verified",
      });

      getRequestTelemetry(req, timezone)
        .then((telemetry) => {
          const mail = buildPasswordChangedEmail({
            userName: record.userName,
            userEmail: normEmail,
            userRole: record.userRole,
            telemetry,
          });
          return sendHtmlEmail({ to: normEmail, ...mail });
        })
        .catch(() => {});

      return res.json({
        success: true,
        userId: record.userId,
        userName: record.userName,
        userRole: record.userRole,
      });
    } catch (err: any) {
      return res.status(500).json({
        success: false,
        error: err?.message || "Failed to update password.",
      });
    }
  });

  router.post("/auth/forgot-password-email", async (req, res) => {
    try {
      const { email, timezone } = req.body || {};
      const cleanInput = String(email || "").trim().toLowerCase();
      if (!cleanInput) {
        return res.status(400).json({
          success: false,
          emailSent: false,
          error: "email is required.",
        });
      }

      const clientIp = extractClientIp(req);
      const rateLimit = checkResetDispatchRateLimit(cleanInput, clientIp);
      if (!rateLimit.allowed) {
        return res.status(429).json({
          success: false,
          emailSent: false,
          retryAfterSeconds: rateLimit.retryAfterSeconds,
          remainingResends: rateLimit.remainingResends,
          error: rateLimit.reason || "Too many password reset requests.",
        });
      }

      const matchedUser = await findUserByIdentifier(cleanInput);
      if (!matchedUser) {
        return res.status(404).json({
          success: false,
          emailSent: false,
          notFound: true,
          error: "No registered account matched this email or identifier.",
        });
      }
      if (matchedUser.status === "inactive") {
        return res.status(403).json({
          success: false,
          emailSent: false,
          error: "Your account is currently deactivated.",
        });
      }

      // Always generate OTP server-side; ignore any client-supplied code
      const serverOtpCode = String(crypto.randomInt(100000, 1000000));
      const expiresAt = Date.now() + 15 * 60 * 1000;
      const primaryKey = String(matchedUser.email || cleanInput).toLowerCase();
      const tokenEntry: ServerResetToken = {
        email: primaryKey,
        userId: matchedUser.id,
        codeHash: hashResetCode(primaryKey, serverOtpCode),
        expiresAt,
        attempts: 0,
        used: false,
      };
      serverResetTokens.set(cleanInput, tokenEntry);
      serverResetTokens.set(primaryKey, tokenEntry);
      if (matchedUser.alternateEmail) {
        serverResetTokens.set(String(matchedUser.alternateEmail).toLowerCase(), tokenEntry);
      }

      const telemetry = await getRequestTelemetry(req, timezone);
      const emailPayload = buildForgotPasswordEmail({
        userName: matchedUser.name,
        userEmail: matchedUser.email,
        userRole: matchedUser.role,
        code: serverOtpCode,
        expiresInMinutes: 15,
        ipAddress: telemetry.ipAddress,
        location: telemetry.location,
      });

      const mailResult = await sendHtmlEmail({
        to: matchedUser.email,
        subject: emailPayload.subject,
        text: emailPayload.text,
        html: emailPayload.html,
      });

      if (!mailResult.sent) {
        return res.status(isEmailConfigured() ? 502 : 503).json({
          success: false,
          emailSent: false,
          provider: mailResult.provider || "none",
          error: mailResult.error || "Failed to send verification email.",
        });
      }

      recordResetDispatchSuccess(cleanInput, clientIp);

      return res.json({
        success: true,
        emailSent: true,
        provider: mailResult.provider || "none",
      });
    } catch (err: any) {
      return res.status(500).json({
        success: false,
        emailSent: false,
        error: err?.message || "Failed to process reset request.",
      });
    }
  });

  router.post("/auth/verify-reset-code", (req, res) => {
    const { email, code } = req.body || {};
    const key = String(email || "").trim().toLowerCase();
    const cleanCode = String(code || "").trim();
    if (!key || !/^\d{6}$/.test(cleanCode)) {
      return res.status(400).json({ valid: false, error: "Email and 6-digit code are required." });
    }

    const record = serverResetTokens.get(key);
    if (!record) {
      return res.status(404).json({ valid: false, notFoundOnServer: true, error: "No active reset request found." });
    }
    if (record.used) {
      return res.status(400).json({
        valid: false,
        error: "This recovery code has already been used. Please request a new one.",
      });
    }
    if (Date.now() > record.expiresAt) {
      return res.status(400).json({
        valid: false,
        error: "Verification code has expired. Reset codes are valid for 15 minutes only.",
      });
    }
    if (record.attempts >= 3) {
      record.used = true;
      return res.status(429).json({
        valid: false,
        error: "Too many incorrect attempts. This recovery code has been invalidated.",
      });
    }
    if (!verifyHashedCode(record.email, cleanCode, record.codeHash)) {
      record.attempts += 1;
      if (record.attempts >= 3) {
        record.used = true;
      }
      const remaining = Math.max(0, 3 - record.attempts);
      return res.status(400).json({
        valid: false,
        error:
          record.attempts >= 3
            ? "Too many incorrect attempts. This recovery code has been invalidated."
            : `Invalid verification code. (${remaining} attempt${remaining === 1 ? "" : "s"} remaining)`,
      });
    }

    return res.json({ valid: true, userId: record.userId });
  });

  router.post("/auth/confirm-reset-password", async (req, res) => {
    try {
      const { email, code, newPassword, passwordHash } = req.body || {};
      const key = String(email || "").trim().toLowerCase();
      const cleanCode = String(code || "").trim();
      const cleanPass = String(newPassword || "").trim();

      if (!key || !/^\d{6}$/.test(cleanCode)) {
        return res.status(400).json({
          success: false,
          error: "Valid email and 6-digit verification code are required.",
        });
      }

      const validClientHash =
        typeof passwordHash === "string" &&
        (passwordHash.startsWith("pbkdf2:") || /^[a-f0-9]{64}$/i.test(passwordHash));
      if (cleanPass.length < 6 && !validClientHash) {
        return res.status(400).json({
          success: false,
          error: "A valid new password (minimum 6 characters) is required.",
        });
      }

      const record = serverResetTokens.get(key);
      if (!record) {
        return res.status(400).json({
          success: false,
          error: "No active verification code found. Please request a new code.",
        });
      }
      if (record.used || Date.now() > record.expiresAt) {
        return res.status(400).json({
          success: false,
          error: "Invalid or expired verification code.",
        });
      }
      if (record.attempts >= 3) {
        record.used = true;
        return res.status(429).json({
          success: false,
          error: "Too many incorrect attempts. This recovery code has been invalidated.",
        });
      }
      if (!verifyHashedCode(record.email, cleanCode, record.codeHash)) {
        record.attempts += 1;
        if (record.attempts >= 3) {
          record.used = true;
        }
        return res.status(400).json({
          success: false,
          error: "Invalid or expired verification code.",
        });
      }

      record.used = true;
      const targetUserId = record.userId;
      if (!targetUserId) {
        return res.status(404).json({ success: false, error: "User record not found." });
      }

      const finalHash =
        cleanPass.length >= 6 ? hashPasswordPbkdf2(cleanPass) : String(passwordHash);

      const store = getLocalStore();
      const localUser = store.users.find((u) => u.id === targetUserId);
      if (localUser) {
        localUser.passwordHash = finalHash;
        saveLocalStore();
      }

      if (await isMysqlAvailable()) {
        try {
          const db = getDbPool();
          await db.query("UPDATE users SET password_hash = ? WHERE id = ?", [
            finalHash,
            targetUserId,
          ]);
        } catch {
          markMysqlUnavailable();
        }
      }

      return res.json({ success: true, userId: targetUserId });
    } catch (err: any) {
      return res.status(500).json({ success: false, error: err?.message });
    }
  });

  router.post("/auth/account-created-email", requireAuth, async (req, res) => {
    try {
      const { email, name, role, identifier, departmentName, timezone } = req.body || {};
      if (!email) {
        return res.status(400).json({ success: false, error: "email is required." });
      }

      const telemetry = await getRequestTelemetry(req, timezone);
      const emailPayload = buildAccountCreatedEmail({
        userName: name || "Portal User",
        userEmail: email,
        userRole: role || "student",
        identifier,
        departmentName,
        ipAddress: telemetry.ipAddress,
        location: telemetry.location,
      });

      const mailResult = await sendHtmlEmail({
        to: email,
        subject: emailPayload.subject,
        text: emailPayload.text,
        html: emailPayload.html,
      });

      return res.json({
        success: true,
        emailSent: mailResult.sent,
        provider: mailResult.provider,
        error: mailResult.error,
      });
    } catch (err: any) {
      return res.status(500).json({ success: false, error: err?.message });
    }
  });

  router.post("/auth/account-deleted-email", requireAuth, async (req, res) => {
    try {
      const { email, name, role, deletedBy, timezone } = req.body || {};
      if (!email) {
        return res.status(400).json({ success: false, error: "email is required." });
      }

      let formattedTime = new Date().toISOString();
      try {
        formattedTime = new Date().toLocaleString("en-IN", {
          timeZone: timezone || "Asia/Kolkata",
          year: "numeric",
          month: "short",
          day: "2-digit",
          hour: "2-digit",
          minute: "2-digit",
          second: "2-digit",
          hour12: true,
        });
      } catch {
        formattedTime = new Date().toUTCString();
      }

      const emailPayload = buildAccountDeletedEmail({
        userName: name || "Portal User",
        userEmail: email,
        userRole: role || "student",
        deletedBy,
        deletedAtFormatted: formattedTime,
      });

      const mailResult = await sendHtmlEmail({
        to: email,
        subject: emailPayload.subject,
        text: emailPayload.text,
        html: emailPayload.html,
      });

      return res.json({
        success: true,
        emailSent: mailResult.sent,
        provider: mailResult.provider,
        error: mailResult.error,
      });
    } catch (err: any) {
      return res.status(500).json({ success: false, error: err?.message });
    }
  });

  router.get("/email-status", (_req, res) => {
    return res.json({
      configured: isEmailConfigured(),
      provider: getEmailProviderName(),
    });
  });

  // =========================================================================
  // STUDENT ACCOUNT DELETION APPROVAL & DELETED ACCOUNTS LEDGER
  // =========================================================================
  async function ensureAccountDeletionTables() {
    const db = getDbPool();
    await db.query(`
      CREATE TABLE IF NOT EXISTS account_deletion_requests (
        id VARCHAR(64) PRIMARY KEY,
        user_id VARCHAR(64) NULL,
        user_name VARCHAR(150) NOT NULL,
        user_email VARCHAR(180) NOT NULL,
        user_role ENUM('student', 'faculty', 'admin') NOT NULL DEFAULT 'student',
        student_id_number VARCHAR(64) NULL,
        reason TEXT NULL,
        status ENUM('pending', 'approved', 'rejected', 'completed') NOT NULL DEFAULT 'pending',
        requested_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        reviewed_by VARCHAR(64) NULL,
        reviewed_by_name VARCHAR(150) NULL,
        reviewed_at DATETIME NULL,
        completed_at DATETIME NULL,
        CONSTRAINT fk_adr_user
          FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);

    await db.query(`
      CREATE TABLE IF NOT EXISTS deleted_accounts (
        id VARCHAR(64) PRIMARY KEY,
        original_user_id VARCHAR(64) NOT NULL,
        user_name VARCHAR(150) NOT NULL,
        user_email VARCHAR(180) NOT NULL,
        user_role ENUM('student', 'faculty', 'admin') NOT NULL,
        student_id_number VARCHAR(64) NULL,
        department_name VARCHAR(150) NULL,
        deletion_status ENUM('deleted') NOT NULL DEFAULT 'deleted',
        approved_by VARCHAR(150) NULL,
        deleted_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);
  }

  router.get("/account-deletion-requests", requireAuth, async (req, res) => {
    const authUser = req.authUser!;
    const isSessionAdmin = authUser.role === "admin";
    const userId = isSessionAdmin
      ? req.query.userId
        ? String(req.query.userId)
        : null
      : authUser.id;
    const userEmail = isSessionAdmin
      ? req.query.userEmail
        ? String(req.query.userEmail)
        : null
      : authUser.email;

    const readFromLocal = () => {
      const store = getLocalStore();
      if (userId || userEmail) {
        return store.accountDeletionRequests.filter(
          (r) =>
            (userId && r.userId === userId) ||
            (userEmail && r.userEmail.toLowerCase() === userEmail.toLowerCase())
        );
      }
      return store.accountDeletionRequests.slice(0, 200);
    };

    if (!(await isMysqlAvailable())) {
      return res.json({ success: true, requests: readFromLocal() });
    }

    try {
      await ensureAccountDeletionTables();
      const db = getDbPool();
      let rows: any[];
      if (userId || userEmail) {
        const [r]: any = await db.query(
          `SELECT * FROM account_deletion_requests
           WHERE (? IS NOT NULL AND user_id = ?) OR (? IS NOT NULL AND LOWER(user_email) = LOWER(?))
           ORDER BY requested_at DESC`,
          [userId, userId, userEmail, userEmail]
        );
        rows = r;
      } else {
        const [r]: any = await db.query(
          "SELECT * FROM account_deletion_requests ORDER BY requested_at DESC LIMIT 200"
        );
        rows = r;
      }

      return res.json({
        success: true,
        requests: rows.map((r: any) => ({
          id: r.id,
          userId: r.user_id,
          userName: r.user_name,
          userEmail: r.user_email,
          userRole: r.user_role,
          studentIdNumber: r.student_id_number,
          reason: r.reason || "",
          status: r.status,
          requestedAt: toIsoString(r.requested_at),
          reviewedBy: r.reviewed_by,
          reviewedByName: r.reviewed_by_name,
          reviewedAt: r.reviewed_at ? toIsoString(r.reviewed_at) : undefined,
          completedAt: r.completed_at ? toIsoString(r.completed_at) : undefined,
        })),
      });
    } catch {
      markMysqlUnavailable();
      return res.json({ success: true, requests: readFromLocal() });
    }
  });

  router.post("/account-deletion-requests", requireAuth, async (req, res) => {
    try {
      const authUser = req.authUser!;
      const { userId, userName, userEmail, userRole, studentIdNumber, reason } = req.body || {};
      if (authUser.role !== "admin" && userId && userId !== authUser.id) {
        return res.status(403).json({ success: false, error: "Forbidden." });
      }
      if (!userEmail || !userName) {
        return res.status(400).json({ success: false, error: "userName and userEmail are required." });
      }
      if (userRole === "admin" || authUser.role === "admin") {
        return res.status(403).json({ success: false, error: "Administrator accounts cannot be deleted." });
      }

      const id = `delreq-${Date.now()}-${crypto.randomBytes(3).toString("hex")}`;
      const nowIso = new Date().toISOString();
      const roleText = userRole === "faculty" ? "Faculty Member" : "Student";

      const handleLocalRequest = () => {
        const store = getLocalStore();
        const existing = store.accountDeletionRequests.find(
          (r) =>
            ((userId && r.userId === userId) ||
              r.userEmail.toLowerCase() === String(userEmail).toLowerCase()) &&
            (r.status === "pending" || r.status === "approved")
        );
        if (existing) {
          return {
            alreadyExists: true,
            request: {
              id: existing.id,
              status: existing.status,
              requestedAt: existing.requestedAt,
            },
            admins: [] as any[],
          };
        }

        const newReq = {
          id,
          userId: userId || null,
          userName,
          userEmail,
          userRole: userRole || "student",
          studentIdNumber: studentIdNumber || null,
          reason: reason || "Student requested personal account deletion",
          status: "pending" as const,
          requestedAt: nowIso,
        };
        store.accountDeletionRequests.unshift(newReq);

        const admins = store.users.filter((u) => u.role === "admin" && u.status === "active");
        for (const admin of admins) {
          store.notifications.unshift({
            id: `notif-delreq-${Date.now()}-${crypto.randomBytes(4).toString("hex")}`,
            userId: admin.id,
            roleScope: "admin",
            title: `Account Deletion Request (${roleText}): ${userName}`,
            message: `${roleText} ${userName} (${userEmail}) requested to delete their account. Review and approve/reject in User Directory.`,
            type: "system",
            isRead: false,
            actionTab: "users",
            createdAt: nowIso,
          });
        }
        saveLocalStore();
        return { alreadyExists: false, request: newReq, admins };
      };

      let adminsToEmail: any[] = [];
      let responsePayload: any = null;

      if (!(await isMysqlAvailable())) {
        const localRes = handleLocalRequest();
        if (localRes.alreadyExists) {
          return res.json({ success: true, alreadyExists: true, request: localRes.request });
        }
        adminsToEmail = localRes.admins;
        responsePayload = { success: true, request: localRes.request };
      } else {
        try {
          await ensureAccountDeletionTables();
          const db = getDbPool();
          const [existing]: any = await db.query(
            `SELECT * FROM account_deletion_requests
             WHERE (user_id = ? OR LOWER(user_email) = LOWER(?)) AND status IN ('pending', 'approved')
             ORDER BY requested_at DESC LIMIT 1`,
            [userId || "", userEmail]
          );
          if (existing.length > 0) {
            return res.json({
              success: true,
              alreadyExists: true,
              request: {
                id: existing[0].id,
                status: existing[0].status,
                requestedAt: toIsoString(existing[0].requested_at),
              },
            });
          }

          let resolvedUserId: string | null = null;
          if (userId) {
            const [uRows]: any = await db.query("SELECT id FROM users WHERE id = ? LIMIT 1", [userId]);
            if (uRows.length > 0) resolvedUserId = userId;
          }

          const now = toMysqlDatetime(new Date());
          await db.query(
            `INSERT INTO account_deletion_requests (
              id, user_id, user_name, user_email, user_role, student_id_number, reason, status, requested_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, 'pending', ?)`,
            [
              id,
              resolvedUserId,
              userName,
              userEmail,
              userRole || "student",
              studentIdNumber || null,
              reason || "Student requested personal account deletion",
              now,
            ]
          );

          const [admins]: any = await db.query(
            "SELECT id, name, email FROM users WHERE role = 'admin' AND status = 'active'"
          );
          adminsToEmail = admins;

          for (const admin of admins) {
            const notifId = `notif-delreq-${Date.now()}-${crypto.randomBytes(4).toString("hex")}`;
            await db.query(
              `INSERT INTO notifications (id, user_id, role_scope, title, message, type, is_read, action_tab, created_at)
               VALUES (?, ?, 'admin', ?, ?, 'system', 0, 'users', ?)`,
              [
                notifId,
                admin.id,
                `Account Deletion Request (${roleText}): ${userName}`,
                `${roleText} ${userName} (${userEmail}) requested to delete their account. Review and approve/reject in User Directory.`,
                now,
              ]
            );
          }

          responsePayload = {
            success: true,
            request: {
              id,
              userId: resolvedUserId,
              userName,
              userEmail,
              userRole: userRole || "student",
              studentIdNumber,
              reason: reason || "",
              status: "pending",
              requestedAt: nowIso,
            },
          };
        } catch {
          markMysqlUnavailable();
          const localRes = handleLocalRequest();
          if (localRes.alreadyExists) {
            return res.json({ success: true, alreadyExists: true, request: localRes.request });
          }
          adminsToEmail = localRes.admins;
          responsePayload = { success: true, request: localRes.request };
        }
      }

      for (const admin of adminsToEmail) {
        if (admin.email && !admin.email.endsWith("@campus.edu")) {
          const adminMail = buildDeletionRequestAdminEmail({
            adminName: admin.name,
            requesterName: userName,
            requesterEmail: userEmail,
            requesterRole: userRole || "student",
            identifier: studentIdNumber,
            reason,
          });
          sendHtmlEmail({
            to: admin.email,
            subject: adminMail.subject,
            text: adminMail.text,
            html: adminMail.html,
          }).catch(() => {});
        }
      }

      return res.json(responsePayload);
    } catch (err: any) {
      return res.status(500).json({ success: false, error: err?.message });
    }
  });

  router.patch("/account-deletion-requests/:id/review", requireRole("admin"), async (req, res) => {
    try {
      const authUser = req.authUser!;
      const { decision } = req.body || {};
      const reviewedBy = authUser.id;
      const reviewedByName = authUser.name || "Administrator";
      if (decision !== "approved" && decision !== "rejected") {
        return res.status(400).json({ success: false, error: "decision must be 'approved' or 'rejected'." });
      }

      let targetUserEmail = "";
      let targetUserName = "";
      let targetUserRole = "student";

      const reviewInLocal = () => {
        const store = getLocalStore();
        const reqItem = store.accountDeletionRequests.find((r) => r.id === req.params.id);
        if (!reqItem) return false;

        reqItem.status = decision;
        reqItem.reviewedBy = reviewedBy || null;
        reqItem.reviewedByName = reviewedByName || "Administrator";
        reqItem.reviewedAt = new Date().toISOString();

        targetUserEmail = reqItem.userEmail;
        targetUserName = reqItem.userName;
        targetUserRole = reqItem.userRole || "student";

        if (reqItem.userId) {
          store.notifications.unshift({
            id: `notif-deldec-${Date.now()}-${crypto.randomBytes(4).toString("hex")}`,
            userId: reqItem.userId,
            roleScope: targetUserRole === "faculty" ? "faculty" : "student",
            title: decision === "approved" ? "Account Deletion Approved" : "Account Deletion Declined",
            message:
              decision === "approved"
                ? `Administrator (${reviewedByName || "Admin"}) approved your deletion request. Go to Settings to confirm deletion.`
                : `Administrator (${reviewedByName || "Admin"}) declined your account deletion request.`,
            type: "system",
            isRead: false,
            actionTab: "settings",
            createdAt: new Date().toISOString(),
          });
        }
        saveLocalStore();
        return true;
      };

      if (!(await isMysqlAvailable())) {
        if (!reviewInLocal()) {
          return res.status(404).json({ success: false, error: "Deletion request not found." });
        }
      } else {
        try {
          await ensureAccountDeletionTables();
          const db = getDbPool();
          const [rows]: any = await db.query(
            "SELECT * FROM account_deletion_requests WHERE id = ? LIMIT 1",
            [req.params.id]
          );
          if (rows.length === 0) {
            return res.status(404).json({ success: false, error: "Deletion request not found." });
          }

          const reqRow = rows[0];
          targetUserEmail = reqRow.user_email;
          targetUserName = reqRow.user_name;
          targetUserRole = reqRow.user_role || "student";
          const now = toMysqlDatetime(new Date());

          await db.query(
            `UPDATE account_deletion_requests
             SET status = ?, reviewed_by = ?, reviewed_by_name = ?, reviewed_at = ?
             WHERE id = ?`,
            [decision, reviewedBy || null, reviewedByName || "Administrator", now, req.params.id]
          );

          if (reqRow.user_id) {
            const notifId = `notif-deldec-${Date.now()}-${crypto.randomBytes(4).toString("hex")}`;
            await db.query(
              `INSERT INTO notifications (id, user_id, role_scope, title, message, type, is_read, action_tab, created_at)
               VALUES (?, ?, ?, ?, ?, 'system', 0, 'settings', ?)`,
              [
                notifId,
                reqRow.user_id,
                reqRow.user_role === "faculty" ? "faculty" : "student",
                decision === "approved" ? "Account Deletion Approved" : "Account Deletion Declined",
                decision === "approved"
                  ? `Administrator (${reviewedByName || "Admin"}) approved your deletion request. Go to Settings to confirm deletion.`
                  : `Administrator (${reviewedByName || "Admin"}) declined your account deletion request.`,
                now,
              ]
            );
          }
        } catch {
          markMysqlUnavailable();
          if (!reviewInLocal()) {
            return res.status(404).json({ success: false, error: "Deletion request not found." });
          }
        }
      }

      if (targetUserEmail) {
        if (targetUserRole === "faculty") {
          const telemetry = await getRequestTelemetry(req);
          const mail = buildFacultyPermissionEmail({
            facultyName: targetUserName,
            facultyEmail: targetUserEmail,
            permissionName: "Account Deletion Permission",
            decision: decision === "approved" ? "approved" : "revoked",
            details:
              decision === "approved"
                ? "Administrator approved your self-account deletion permission. Open Settings -> Data Privacy to finalize."
                : "Administrator declined your account deletion permission request. Your faculty account remains active.",
            reviewedByName: reviewedByName || "Administrator",
            effectiveAt: `${telemetry.timestamp} (${telemetry.timezone})`,
          });
          await sendHtmlEmail({
            to: targetUserEmail,
            subject: mail.subject,
            text: mail.text,
            html: mail.html,
          });
        } else {
          const mail = buildDeletionDecisionStudentEmail({
            studentName: targetUserName,
            studentEmail: targetUserEmail,
            decision,
            reviewedByName: reviewedByName || "Administrator",
          });
          await sendHtmlEmail({
            to: targetUserEmail,
            subject: mail.subject,
            text: mail.text,
            html: mail.html,
          });
        }
      }

      return res.json({ success: true, status: decision });
    } catch (err: any) {
      return res.status(500).json({ success: false, error: err?.message });
    }
  });

  router.delete("/account-deletion-requests/:id", requireRole("admin"), async (req, res) => {
    try {
      const requestId = String(req.params.id || "").trim();
      if (!requestId) {
        return res.status(400).json({ success: false, error: "Request ID is required." });
      }

      const store = getLocalStore();
      store.accountDeletionRequests = (store.accountDeletionRequests || []).filter(
        (r) => r.id !== requestId
      );
      saveLocalStore();

      if (await isMysqlAvailable()) {
        try {
          await ensureAccountDeletionTables();
          const db = getDbPool();
          await db.query("DELETE FROM account_deletion_requests WHERE id = ?", [requestId]);
        } catch {
          markMysqlUnavailable();
        }
      }

      return res.json({ success: true, id: requestId });
    } catch (err: any) {
      return res.status(500).json({
        success: false,
        error: err?.message || "Failed to delete account deletion request.",
      });
    }
  });

  router.get("/deleted-accounts", requireRole("admin"), async (_req, res) => {
    if (!(await isMysqlAvailable())) {
      const store = getLocalStore();
      return res.json({
        success: true,
        deletedAccounts: store.deletedAccounts.slice(0, 200),
      });
    }

    try {
      await ensureAccountDeletionTables();
      const db = getDbPool();
      const [rows]: any = await db.query(
        "SELECT * FROM deleted_accounts ORDER BY deleted_at DESC LIMIT 200"
      );
      return res.json({
        success: true,
        deletedAccounts: rows.map((r: any) => ({
          id: r.id,
          originalUserId: r.original_user_id,
          userName: r.user_name,
          userEmail: r.user_email,
          userRole: r.user_role,
          studentIdNumber: r.student_id_number,
          departmentName: r.department_name,
          deletionStatus: r.deletion_status,
          approvedBy: r.approved_by,
          deletedAt: toIsoString(r.deleted_at),
        })),
      });
    } catch {
      markMysqlUnavailable();
      const store = getLocalStore();
      return res.json({
        success: true,
        deletedAccounts: store.deletedAccounts.slice(0, 200),
      });
    }
  });

  router.post("/users/:id/complete-deletion", requireAuth, async (req, res) => {
    try {
      const authUser = req.authUser!;
      const userId = req.params.id;
      const isSessionAdmin = authUser.role === "admin";
      if (!isSessionAdmin && authUser.id !== userId) {
        return res.status(403).json({
          success: false,
          error: "Forbidden: You can only complete deletion for your own account.",
        });
      }
      const { timezone } = req.body || {};

      let effectiveRole = "student";
      let effectiveEmail = "";
      let effectiveName = "User";
      let effectiveStudentId: string | null = null;
      let effectiveDept: string | null = null;
      let approvedByName = isSessionAdmin ? authUser.name || "Administrator" : "Administrator";

      const deleteInLocal = (): { ok: boolean; status?: number; error?: string } => {
        const store = getLocalStore();
        const dbUser = store.users.find((u) => u.id === userId);
        if (!dbUser) {
          return { ok: false, status: 404, error: "User record not found." };
        }
        effectiveRole = dbUser.role;
        effectiveEmail = dbUser.email;
        effectiveName = dbUser.name;
        effectiveStudentId = dbUser.studentIdNumber || dbUser.employeeIdNumber || null;
        const dept = store.departments.find((d) => d.id === dbUser.departmentId);
        effectiveDept = dbUser.departmentName || dept?.name || null;

        if (effectiveRole === "admin") {
          return { ok: false, status: 403, error: "Administrator accounts cannot be deleted." };
        }

        if (!isSessionAdmin) {
          const approvedReq = store.accountDeletionRequests.find(
            (r) =>
              (r.userId === userId ||
                (effectiveEmail && r.userEmail.toLowerCase() === effectiveEmail.toLowerCase())) &&
              r.status === "approved"
          );
          if (!approvedReq) {
            return {
              ok: false,
              status: 403,
              error: "Administrator approval is required before deleting your account.",
            };
          }
          approvedByName = approvedReq.reviewedByName || "Administrator";
        }

        const nowIso = new Date().toISOString();
        store.accountDeletionRequests.forEach((r) => {
          if (
            (r.userId === userId ||
              (effectiveEmail && r.userEmail.toLowerCase() === effectiveEmail.toLowerCase())) &&
            (r.status === "approved" || r.status === "pending")
          ) {
            r.status = "completed";
            r.completedAt = nowIso;
          }
        });

        store.deletedAccounts.unshift({
          id: `del-${Date.now()}-${crypto.randomBytes(3).toString("hex")}`,
          originalUserId: userId,
          userName: effectiveName,
          userEmail: effectiveEmail,
          userRole: effectiveRole,
          studentIdNumber: effectiveStudentId,
          departmentName: effectiveDept,
          deletionStatus: "deleted",
          approvedBy: approvedByName,
          deletedAt: nowIso,
        });

        store.loginSessions.forEach((s) => {
          if (
            (s.user_id === userId ||
              (effectiveEmail && s.user_email.toLowerCase() === effectiveEmail.toLowerCase())) &&
            s.session_status === "active"
          ) {
            s.logout_at = nowIso;
            s.session_status = "logged_out";
          }
        });

        store.users = store.users.filter((u) => u.id !== userId);
        saveLocalStore();
        return { ok: true };
      };

      if (!(await isMysqlAvailable())) {
        if (hasMysqlConfig()) return directoryUnavailable(res);
        const resLocal = deleteInLocal();
        if (!resLocal.ok) {
          return res.status(resLocal.status || 400).json({ success: false, error: resLocal.error });
        }
      } else {
        try {
          await ensureAccountDeletionTables();
          await ensureLoginSessionsTable();
          const db = getDbPool();
          const [uRows]: any = await db.query(
            `SELECT u.*, d.name AS dept_name
             FROM users u
             LEFT JOIN departments d ON u.department_id = d.id
             WHERE u.id = ? LIMIT 1`,
            [userId]
          );
          const dbUser = uRows[0];
          if (!dbUser) {
            return res.status(404).json({ success: false, error: "User record not found." });
          }
          effectiveRole = dbUser.role;
          effectiveEmail = dbUser.email;
          effectiveName = dbUser.name;
          effectiveStudentId = dbUser.student_id_number || null;
          effectiveDept = dbUser.dept_name || null;

          if (effectiveRole === "admin") {
            return res.status(403).json({
              success: false,
              error: "Administrator accounts cannot be deleted.",
            });
          }

          if (!isSessionAdmin) {
            const [reqRows]: any = await db.query(
              `SELECT * FROM account_deletion_requests
               WHERE (user_id = ? OR LOWER(user_email) = LOWER(?)) AND status = 'approved'
               ORDER BY reviewed_at DESC LIMIT 1`,
              [userId, effectiveEmail]
            );
            if (reqRows.length === 0) {
              return res.status(403).json({
                success: false,
                error: "Administrator approval is required before deleting your account.",
              });
            }
            approvedByName = reqRows[0].reviewed_by_name || "Administrator";
          }

          const now = toMysqlDatetime(new Date());

          await db.query(
            `UPDATE account_deletion_requests
             SET status = 'completed', completed_at = ?
             WHERE (user_id = ? OR LOWER(user_email) = LOWER(?)) AND status IN ('approved', 'pending')`,
            [now, userId, effectiveEmail]
          );

          await db.query(
            `INSERT INTO deleted_accounts (
              id, original_user_id, user_name, user_email, user_role,
              student_id_number, department_name, deletion_status, approved_by, deleted_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, 'deleted', ?, ?)`,
            [
              `del-${Date.now()}-${crypto.randomBytes(3).toString("hex")}`,
              userId,
              effectiveName,
              effectiveEmail,
              effectiveRole,
              effectiveStudentId,
              effectiveDept,
              approvedByName,
              now,
            ]
          );

          await db.query(
            `UPDATE user_login_sessions
             SET logout_at = ?, session_status = 'logged_out'
             WHERE (user_id = ? OR LOWER(user_email) = LOWER(?)) AND session_status = 'active'`,
            [now, userId, effectiveEmail]
          );

          const [otherAdminRows]: any = await db.query(
            "SELECT id FROM users WHERE role = 'admin' AND id != ? LIMIT 1",
            [userId]
          );
          const fallbackOwnerId = otherAdminRows[0]?.id || null;

          if (fallbackOwnerId) {
            await db.query("UPDATE grades SET faculty_id = ? WHERE faculty_id = ?", [fallbackOwnerId, userId]);
            await db.query("UPDATE assignments SET faculty_id = ? WHERE faculty_id = ?", [fallbackOwnerId, userId]);
          } else {
            await db.query("DELETE FROM grades WHERE faculty_id = ?", [userId]);
            await db.query("DELETE FROM assignments WHERE faculty_id = ?", [userId]);
          }

          await db.query("DELETE FROM users WHERE id = ?", [userId]);
        } catch {
          markMysqlUnavailable();
          if (hasMysqlConfig()) return directoryUnavailable(res);
          const resLocal = deleteInLocal();
          if (!resLocal.ok) {
            return res.status(resLocal.status || 400).json({ success: false, error: resLocal.error });
          }
        }
      }

      notifyAccountDeleted(userId);
      if (effectiveEmail) {
        let formattedTime = new Date().toISOString();
        try {
          formattedTime = new Date().toLocaleString("en-IN", {
            timeZone: timezone || "Asia/Kolkata",
            year: "numeric",
            month: "short",
            day: "2-digit",
            hour: "2-digit",
            minute: "2-digit",
            second: "2-digit",
            hour12: true,
          });
        } catch {
          formattedTime = new Date().toUTCString();
        }
        const mail = buildAccountDeletedEmail({
          userName: effectiveName,
          userEmail: effectiveEmail,
          userRole: effectiveRole,
          deletedBy: approvedByName,
          deletedAtFormatted: formattedTime,
        });
        await sendHtmlEmail({
          to: effectiveEmail,
          subject: mail.subject,
          text: mail.text,
          html: mail.html,
        });
      }

      return res.json({ success: true });
    } catch (err: any) {
      return res.status(500).json({ success: false, error: err?.message });
    }
  });

  // =========================================================================
  // TWO-STEP VERIFICATION (2FA) SETTINGS & LOGIN OTP ENGINE
  // =========================================================================

  interface LoginTwoFactorRecord {
    challengeId: string;
    userId: string;
    userSnapshot: any;
    codeHash: string;
    method: string;
    reason: "two-factor" | "new-location" | "after-new-location";
    deliveryEmail: string;
    deliveryPhone: string;
    telegramChatId: string;
    expiresAt: number;
    attempts: number;
    used: boolean;
    lastSentAt: number;
    resendCount: number;
  }

  interface NewLocationPendingRecord {
    challengeId: string;
    verifyToken: string;
    userId: string;
    userSnapshot: any;
    ipAddress: string;
    location: string;
    userAgent: string;
    deviceToken: string;
    expiresAt: number;
    approved: boolean;
    consumed: boolean;
  }

  const newLocationPendingStore = new Map<string, NewLocationPendingRecord>();

  function resolveOriginUrls(req: express.Request): { apiOrigin: string; frontendOrigin: string } {
    const fwdProto = String(req.headers["x-forwarded-proto"] || req.protocol || "https")
      .split(",")[0]
      .trim();
    const fwdHost = String(req.headers["x-forwarded-host"] || req.get("host") || "")
      .split(",")[0]
      .trim();
    const reqOrigin = fwdHost
      ? `${fwdProto}://${fwdHost}`
      : (process.env.RENDER_EXTERNAL_URL || process.env.SITE_URL || "https://online-assignment-submission-n17w.onrender.com");
    const frontendOrigin = (process.env.SITE_URL || reqOrigin).replace(/\/+$/, "");
    const basePrefix = String(req.baseUrl || "").replace(/\/+$/, "");
    return {
      apiOrigin: `${reqOrigin.replace(/\/+$/, "")}${basePrefix}`,
      frontendOrigin,
    };
  }

  const loginTwoFactorStore = new Map<string, LoginTwoFactorRecord>();
  const telegramLinkTokens = new Map<
    string,
    { userId: string; userName: string; code: string; expiresAt: number }
  >();

  type TwoFactorChannel = "email" | "telegram";

  function parseTwoFactorChannels(raw: unknown): TwoFactorChannel[] {
    const str = String(raw || "email").trim().toLowerCase();
    if (!str) return ["email"];
    if (str === "both") return ["email", "telegram"];
    const parts = str
      .split(/[,+|\s]+/)
      .map((s) => s.trim())
      .filter((s): s is TwoFactorChannel => s === "email" || s === "telegram");
    const unique = Array.from(new Set(parts));
    return unique.length > 0 ? unique : ["email"];
  }

  function normalizeTwoFactorMethodString(raw: unknown): string {
    const order: TwoFactorChannel[] = ["email", "telegram"];
    const parsed = parseTwoFactorChannels(raw);
    const ordered = order.filter((c) => parsed.includes(c));
    return ordered.length > 0 ? ordered.join(",") : "email";
  }

  function normalizePhoneDigits(raw: unknown): string {
    return String(raw || "").replace(/\D/g, "");
  }

  function phoneNumbersMatch(a: unknown, b: unknown): boolean {
    const da = normalizePhoneDigits(a);
    const dbDigits = normalizePhoneDigits(b);
    if (!da || !dbDigits) return false;
    if (da === dbDigits) return true;
    if (da.length >= 10 && dbDigits.length >= 10) {
      return da.slice(-10) === dbDigits.slice(-10);
    }
    return false;
  }

  function maskEmailAddress(email: string): string {
    const clean = String(email || "").trim();
    const at = clean.indexOf("@");
    if (at <= 1) return clean;
    const local = clean.slice(0, at);
    const domain = clean.slice(at);
    return `${local.slice(0, 2)}${"*".repeat(Math.max(2, local.length - 2))}${domain}`;
  }

  function maskPhoneNumber(phone: string): string {
    const digits = String(phone || "").replace(/\D/g, "");
    if (digits.length < 4) return phone;
    return `••••••${digits.slice(-4)}`;
  }

  async function saveUserTelegramConnection(
    userId: string,
    chatId: string | null,
    username: string | null,
    autoEnableTwoFactor = false
  ): Promise<{ twoFactorEnabled?: boolean; twoFactorMethod?: string }> {
    let nextMethod: string | undefined;
    let nextEnabled: boolean | undefined;

    const store = getLocalStore();
    const localUser = store.users.find((u) => u.id === userId);
    if (localUser) {
      localUser.telegramChatId = chatId || undefined;
      localUser.telegramUsername = username || undefined;
      if (autoEnableTwoFactor && chatId) {
        const channels = parseTwoFactorChannels(localUser.twoFactorMethod);
        if (!channels.includes("telegram")) channels.push("telegram");
        nextMethod = normalizeTwoFactorMethodString(channels.join(","));
        nextEnabled = true;
        localUser.twoFactorEnabled = true;
        localUser.twoFactorMethod = nextMethod;
      }
      saveLocalStore();
    }

    if (await isMysqlAvailable()) {
      try {
        await ensureTwoFactorColumns();
        const db = getDbPool();
        if (autoEnableTwoFactor && chatId) {
          const [rows]: any = await db.query(
            "SELECT two_factor_method FROM users WHERE id = ? LIMIT 1",
            [userId]
          );
          const existingRaw = rows[0]?.two_factor_method || nextMethod || "email";
          const channels = parseTwoFactorChannels(existingRaw);
          if (!channels.includes("telegram")) channels.push("telegram");
          nextMethod = normalizeTwoFactorMethodString(channels.join(","));
          nextEnabled = true;
          await db.query(
            "UPDATE users SET telegram_chat_id = ?, telegram_username = ?, two_factor_enabled = 1, two_factor_method = ? WHERE id = ?",
            [chatId, username, nextMethod, userId]
          );
        } else {
          await db.query(
            "UPDATE users SET telegram_chat_id = ?, telegram_username = ? WHERE id = ?",
            [chatId, username, userId]
          );
        }
      } catch {
        markMysqlUnavailable();
      }
    }

    void syncTwoFactorStatusRow(userId);
    return { twoFactorEnabled: nextEnabled, twoFactorMethod: nextMethod };
  }

  async function dispatchLoginTwoFactorOtp(
    req: express.Request,
    userObj: any,
    methodInput: string,
    reason: LoginTwoFactorRecord["reason"] = "two-factor"
  ): Promise<{
    sent: boolean;
    otpCode: string;
    effectiveMethod: string;
    maskedTarget: string;
    deliveryNote?: string;
    smsFallbackUsed?: boolean;
    deliveredChannels: string[];
    error?: string;
  }> {
    const otpCode = String(crypto.randomInt(100000, 1000000));
    const channels = parseTwoFactorChannels(methodInput);
    const deliveryEmail = String(userObj.alternateEmail || userObj.email || "").trim();
    const telegramChatId = String(userObj.telegramChatId || "").trim();
    const telemetry = await getRequestTelemetry(req);

    const deliveredChannels: string[] = [];
    const targetLabels: string[] = [];
    const errors: string[] = [];
    let telegramAlreadySent = false;

    const trySendEmail = async () => {
      if (!deliveryEmail) return false;
      const mail = buildLoginTwoFactorEmail({
        userName: userObj.name || "Portal User",
        userEmail: deliveryEmail,
        userRole: userObj.role || "student",
        code: otpCode,
        newLoginLocation: reason === "new-location",
        methodLabel: channels.includes("telegram") ? "Email + Telegram 2FA" : "Email 2FA",
        expiresInMinutes: 10,
        ipAddress: telemetry.ipAddress,
        location: telemetry.location,
      });
      const mailRes = await sendHtmlEmail({
        to: deliveryEmail,
        subject: mail.subject,
        text: mail.text,
        html: mail.html,
      });
      if (mailRes.sent) {
        deliveredChannels.push("email");
        targetLabels.push(maskEmailAddress(deliveryEmail));
        return true;
      }
      errors.push(mailRes.error || "Email delivery failed");
      return false;
    };

    const trySendTelegram = async () => {
      if (telegramAlreadySent || !telegramChatId || !isTelegramConfigured()) return false;
      const tgRes = await sendTelegramOtp({
        chatId: telegramChatId,
        userName: userObj.name || "Portal User",
        userRole: userObj.role || "student",
        code: otpCode,
        ipAddress: telemetry.ipAddress,
        location: telemetry.location,
      });
      if (tgRes.sent) {
        telegramAlreadySent = true;
        deliveredChannels.push("telegram");
        targetLabels.push(
          userObj.telegramUsername ? `Telegram (@${userObj.telegramUsername})` : "Telegram Bot"
        );
        return true;
      }
      errors.push(tgRes.error || "Telegram delivery failed");
      return false;
    };

    // Dispatch Email & Telegram simultaneously when both (or either) are enabled
    await Promise.all([
      channels.includes("email") ? trySendEmail() : Promise.resolve(false),
      channels.includes("telegram") ? trySendTelegram() : Promise.resolve(false),
    ]);

    // Safety fallback to Email if Telegram-only failed or was disconnected
    if (reason === "two-factor" && deliveredChannels.length === 0 && deliveryEmail && !channels.includes("email")) {
      await trySendEmail();
    }

    if (deliveredChannels.length === 0) {
      return {
        sent: false,
        otpCode,
        effectiveMethod: normalizeTwoFactorMethodString(methodInput),
        maskedTarget: targetLabels.join(" + "),
        deliveredChannels,
        error: errors[0] || "Could not deliver Two-Step Verification code.",
      };
    }

    let deliveryNote: string | undefined;
    if (deliveredChannels.includes("email") && deliveredChannels.includes("telegram")) {
      deliveryNote =
        "The same 6-digit security code was sent to both your Email and Telegram simultaneously.";
    } else if (deliveredChannels.includes("telegram")) {
      deliveryNote = "Check your Telegram Bot message for the 6-digit security code.";
    }

    return {
      sent: true,
      otpCode,
      effectiveMethod: deliveredChannels.join(","),
      maskedTarget: targetLabels.join(" + "),
      deliveryNote,
      smsFallbackUsed: false,
      deliveredChannels,
    };
  }

  router.post("/users/:id/telegram/connect-start", requireAuth, async (req, res) => {
    try {
      const userId = req.params.id;
      if (req.authUser!.role !== "admin" && req.authUser!.id !== userId) {
        return res.status(403).json({ success: false, error: "Forbidden." });
      }
      if (!isTelegramConfigured()) {
        return res.json({
          success: false,
          configured: false,
          error:
            "Telegram Bot is not configured on the server yet. Add TELEGRAM_BOT_TOKEN in Render Environment Variables.",
        });
      }

      const botUsername = await getTelegramBotUsername();
      if (!botUsername) {
        return res.json({
          success: false,
          configured: true,
          error:
            "Could not resolve Telegram Bot username. Please also set TELEGRAM_BOT_USERNAME on Render.",
        });
      }

      const now = Date.now();
      for (const [k, v] of telegramLinkTokens.entries()) {
        if (now > v.expiresAt) telegramLinkTokens.delete(k);
      }

      const code = `sc_${crypto.randomBytes(6).toString("hex")}`;
      const store = getLocalStore();
      const userName = store.users.find((u) => u.id === userId)?.name || "Portal User";
      telegramLinkTokens.set(code, {
        userId,
        userName,
        code,
        expiresAt: now + 15 * 60 * 1000,
      });

      const deepLink = `https://t.me/${encodeURIComponent(botUsername)}?start=${encodeURIComponent(code)}`;
      return res.json({
        success: true,
        configured: true,
        botUsername,
        code,
        deepLink,
      });
    } catch (err: any) {
      return res.status(500).json({ success: false, error: err?.message || "Failed to start Telegram link." });
    }
  });

  router.post("/users/:id/telegram/connect-verify", requireAuth, async (req, res) => {
    try {
      const userId = req.params.id;
      if (req.authUser!.role !== "admin" && req.authUser!.id !== userId) {
        return res.status(403).json({ success: false, connected: false, error: "Forbidden." });
      }
      const requestedCode = String(req.body?.code || "").trim();

      const getExistingLinkedState = async () => {
        const store = getLocalStore();
        const localUser = store.users.find((u) => u.id === userId);
        if (localUser?.telegramChatId) {
          return {
            connected: true,
            telegramChatId: localUser.telegramChatId,
            telegramUsername: localUser.telegramUsername || undefined,
            twoFactorEnabled: Boolean(localUser.twoFactorEnabled),
            twoFactorMethod: normalizeTwoFactorMethodString(localUser.twoFactorMethod),
          };
        }
        if (await isMysqlAvailable()) {
          try {
            await ensureTwoFactorColumns();
            const db = getDbPool();
            const [rows]: any = await db.query(
              "SELECT telegram_chat_id, telegram_username, two_factor_enabled, two_factor_method FROM users WHERE id = ? LIMIT 1",
              [userId]
            );
            if (rows.length > 0 && rows[0].telegram_chat_id) {
              return {
                connected: true,
                telegramChatId: rows[0].telegram_chat_id,
                telegramUsername: rows[0].telegram_username || undefined,
                twoFactorEnabled: Boolean(rows[0].two_factor_enabled),
                twoFactorMethod: normalizeTwoFactorMethodString(rows[0].two_factor_method),
              };
            }
          } catch {
            markMysqlUnavailable();
          }
        }
        return null;
      };

      // 1. Check if already linked (when verifying status without a fresh pending code)
      if (!requestedCode) {
        const existing = await getExistingLinkedState();
        if (existing) {
          return res.json({ success: true, ...existing });
        }
      }

      // 2. Match any active token issued for this user (even if user clicked Connect twice)
      const activeTokens = Array.from(telegramLinkTokens.values()).filter(
        (t) => t.userId === userId && Date.now() <= t.expiresAt
      );

      if (activeTokens.length === 0) {
        const existingAfterWebhook = await getExistingLinkedState();
        if (existingAfterWebhook) {
          return res.json({ success: true, ...existingAfterWebhook });
        }
        return res.json({ success: true, connected: false });
      }

      const updates = await fetchTelegramRecentUpdates();
      for (let i = updates.length - 1; i >= 0; i--) {
        const msg = updates[i]?.message || updates[i]?.edited_message;
        const text = String(msg?.text || "").trim();
        const chatId = msg?.chat?.id ? String(msg.chat.id) : "";
        if (!text || !chatId) continue;

        const matched = activeTokens.find(
          (t) => text === `/start ${t.code}` || text.includes(t.code)
        );
        if (matched) {
          const username = msg?.from?.username
            ? String(msg.from.username)
            : msg?.chat?.username
            ? String(msg.chat.username)
            : msg?.from?.first_name
            ? String(msg.from.first_name)
            : "Telegram User";

          for (const t of activeTokens) {
            telegramLinkTokens.delete(t.code);
          }

          // Save Telegram link AND auto-enable 2FA with Telegram in one atomic server step
          const updated2fa = await saveUserTelegramConnection(userId, chatId, username, true);
          void sendTelegramMessage(
            chatId,
            `✅ <b>Connected to Scholaris Portal!</b>\nYour account is now linked and Telegram 2FA is <b>ON</b>.`,
            "HTML"
          );

          return res.json({
            success: true,
            connected: true,
            telegramChatId: chatId,
            telegramUsername: username,
            twoFactorEnabled: updated2fa.twoFactorEnabled ?? true,
            twoFactorMethod: updated2fa.twoFactorMethod ?? "telegram",
          });
        }
      }

      const existingFallback = await getExistingLinkedState();
      if (existingFallback) {
        return res.json({ success: true, ...existingFallback });
      }

      return res.json({ success: true, connected: false });
    } catch (err: any) {
      return res.status(500).json({ success: false, error: err?.message || "Failed to verify Telegram link." });
    }
  });

  router.post("/users/:id/telegram/disconnect", requireAuth, async (req, res) => {
    try {
      const userId = req.params.id;
      if (req.authUser!.role !== "admin" && req.authUser!.id !== userId) {
        return res.status(403).json({ success: false, error: "Forbidden." });
      }
      await saveUserTelegramConnection(userId, null, null);

      const store = getLocalStore();
      const localUser = store.users.find((u) => u.id === userId);
      let nextMethod = "email";
      if (localUser) {
        const remaining = parseTwoFactorChannels(localUser.twoFactorMethod).filter(
          (c) => c !== "telegram"
        );
        nextMethod = remaining.length > 0 ? remaining.join(",") : "email";
        localUser.twoFactorMethod = nextMethod;
        saveLocalStore();
      }

      if (await isMysqlAvailable()) {
        try {
          await ensureTwoFactorColumns();
          const db = getDbPool();
          const [rows]: any = await db.query(
            "SELECT two_factor_method FROM users WHERE id = ? LIMIT 1",
            [userId]
          );
          if (rows.length > 0) {
            const remaining = parseTwoFactorChannels(rows[0].two_factor_method).filter(
              (c) => c !== "telegram"
            );
            nextMethod = remaining.length > 0 ? remaining.join(",") : "email";
          }
          await db.query("UPDATE users SET two_factor_method = ? WHERE id = ?", [
            nextMethod,
            userId,
          ]);
        } catch {
          markMysqlUnavailable();
        }
      }

      void syncTwoFactorStatusRow(userId);
      return res.json({ success: true, twoFactorMethod: nextMethod });
    } catch (err: any) {
      return res.status(500).json({ success: false, error: err?.message || "Failed to disconnect Telegram." });
    }
  });

  router.post("/telegram/webhook", async (req, res) => {
    try {
      const expectedSecret = process.env.TELEGRAM_WEBHOOK_SECRET?.trim();
      if (expectedSecret) {
        const got = String(req.headers["x-telegram-bot-api-secret-token"] || "").trim();
        if (got !== expectedSecret) {
          return res.status(403).json({ ok: false });
        }
      }

      const msg = req.body?.message || req.body?.edited_message;
      const text = String(msg?.text || "").trim();
      const chatId = msg?.chat?.id ? String(msg.chat.id) : "";

      if (text && chatId) {
        const match = text.match(/\/start\s+(sc_[a-f0-9]+)/i);
        if (match) {
          const code = match[1];
          const record = telegramLinkTokens.get(code);
          if (record && Date.now() <= record.expiresAt) {
            const username = msg?.from?.username
              ? String(msg.from.username)
              : msg?.from?.first_name
              ? String(msg.from.first_name)
              : "Telegram User";
            telegramLinkTokens.delete(code);
            await saveUserTelegramConnection(record.userId, chatId, username, true);
            await sendTelegramMessage(
              chatId,
              `✅ <b>Connected to Scholaris Portal!</b>\nHello <b>${record.userName}</b>, your Telegram is now linked and 2FA is ON.`,
              "HTML"
            );
          } else {
            await sendTelegramMessage(
              chatId,
              "⚠️ This verification link has expired or was already used. Please click Connect Telegram again in your Portal Settings."
            );
          }
        }
      }
      return res.json({ ok: true });
    } catch {
      return res.json({ ok: true });
    }
  });

  router.patch("/users/:id/two-factor", requireAuth, async (req, res) => {
    try {
      const userId = req.params.id;
      if (req.authUser!.role !== "admin" && req.authUser!.id !== userId) {
        return res.status(403).json({ success: false, error: "Forbidden." });
      }
      const { twoFactorEnabled, twoFactorMethod, phone } = req.body || {};
      const enabled = Boolean(twoFactorEnabled);
      const method = normalizeTwoFactorMethodString(twoFactorMethod);
      const channels = parseTwoFactorChannels(method);
      const cleanPhone = phone !== undefined ? String(phone).trim() : undefined;

      const store = getLocalStore();
      const localUser = store.users.find((u) => u.id === userId);

      if (enabled && channels.includes("telegram")) {
        let hasTelegram = Boolean(localUser?.telegramChatId);
        if (!hasTelegram && (await isMysqlAvailable())) {
          try {
            await ensureTwoFactorColumns();
            const db = getDbPool();
            const [tgRows]: any = await db.query(
              "SELECT telegram_chat_id FROM users WHERE id = ? LIMIT 1",
              [userId]
            );
            hasTelegram = Boolean(tgRows[0]?.telegram_chat_id);
          } catch {
            markMysqlUnavailable();
          }
        }
        if (!hasTelegram) {
          return res.status(400).json({
            success: false,
            error: "Please connect your Telegram account first before enabling Telegram Two-Step Verification.",
          });
        }
      }

      if (localUser) {
        localUser.twoFactorEnabled = enabled;
        localUser.twoFactorMethod = method;
        if (cleanPhone !== undefined && cleanPhone !== "") {
          localUser.phone = cleanPhone;
        }
        saveLocalStore();
      }

      if (await isMysqlAvailable()) {
        try {
          await ensureTwoFactorColumns();
          const db = getDbPool();
          if (cleanPhone !== undefined && cleanPhone !== "") {
            await db.query(
              "UPDATE users SET two_factor_enabled = ?, two_factor_method = ?, phone = ? WHERE id = ?",
              [enabled ? 1 : 0, method, cleanPhone, userId]
            );
          } else {
            await db.query(
              "UPDATE users SET two_factor_enabled = ?, two_factor_method = ? WHERE id = ?",
              [enabled ? 1 : 0, method, userId]
            );
          }
        } catch {
          markMysqlUnavailable();
        }
      }

      void syncTwoFactorStatusRow(userId);
      return res.json({
        success: true,
        twoFactorEnabled: enabled,
        twoFactorMethod: method,
        ...(cleanPhone !== undefined ? { phone: cleanPhone } : {}),
      });
    } catch (err: any) {
      return res.status(500).json({ success: false, error: err?.message || "Failed to update 2FA settings." });
    }
  });

  // Track consecutive failed mobile login attempts per IP so robot check triggers after 2 failures
  const mobileFailedLogins = new Map<string, { count: number; updatedAt: number }>();
  const getMobileFailedCount = (ip: string): number => {
    const rec = mobileFailedLogins.get(ip);
    if (!rec) return 0;
    if (Date.now() - rec.updatedAt > 15 * 60 * 1000) {
      mobileFailedLogins.delete(ip);
      return 0;
    }
    return rec.count;
  };
  const recordMobileFailedLogin = (ip: string) => {
    const cur = getMobileFailedCount(ip);
    mobileFailedLogins.set(ip, { count: cur + 1, updatedAt: Date.now() });
    if (mobileFailedLogins.size > 5000) {
      const now = Date.now();
      for (const [k, v] of mobileFailedLogins.entries()) {
        if (now - v.updatedAt > 15 * 60 * 1000) mobileFailedLogins.delete(k);
      }
    }
  };
  const clearMobileFailedLogin = (ip: string) => {
    mobileFailedLogins.delete(ip);
  };

  // Verify credentials directly against MySQL/TiDB or persistent local JSON store
  router.post("/auth/verify-credentials", async (req, res) => {
    try {
      const {
        identifier,
        password,
        challengeToken,
        challengeAnswer,
        honeypot,
        preferredRole,
        clientPlatform,
      } = req.body || {};
      const clientIp = extractClientIp(req);

      if (honeypot && String(honeypot).trim() !== "") {
        return res.status(403).json({
          valid: false,
          botBlocked: true,
          error: "Bot activity detected and blocked by firewall.",
        });
      }

      const isMobileRoutineAttempt = clientPlatform === "mobile";

      if (!isMobileRoutineAttempt) {
        const humanCheck = verifyHumanChallenge({
          challengeToken,
          challengeAnswer,
          honeypot,
          clientIp,
        });
        if (!humanCheck.valid) {
          return res.status(403).json({
            valid: false,
            botBlocked: true,
            error: humanCheck.error,
          });
        }
      }

      if (!identifier || !password) {
        return res.status(400).json({ valid: false, error: "Identifier and password are required." });
      }

      const rawIdentifier = String(identifier).replace(/[\u200B-\u200D\uFEFF]/g, "").trim();
      const term = rawIdentifier.includes("@")
        ? rawIdentifier.replace(/\s+/g, "").toLowerCase()
        : rawIdentifier.toLowerCase();
      const termDigits = normalizePhoneDigits(rawIdentifier);
      const isPhoneCandidate = !term.includes("@") && termDigits.length >= 10;

      const scoreRolePriority = (role: unknown): number => {
        const r = String(role || "").toLowerCase();
        if (preferredRole === "admin_or_faculty") {
          if (r === "admin") return 0;
          if (r === "faculty") return 1;
          return 2;
        }
        if (preferredRole === "student") {
          if (r === "student") return 0;
          return 1;
        }
        if (r === "admin") return 0;
        if (r === "faculty") return 1;
        return 2;
      };

      const pickBestCandidate = <T extends { role?: unknown }>(
        candidates: T[],
        extractHash: (item: T) => string,
        extractPrimaryEmail: (item: T) => string
      ): { user: T | null; valid: boolean; storedHash: string } => {
        if (!candidates || candidates.length === 0) {
          return { user: null, valid: false, storedHash: "" };
        }
        const sorted = [...candidates].sort((a, b) => {
          const roleDiff = scoreRolePriority(a.role) - scoreRolePriority(b.role);
          if (roleDiff !== 0) return roleDiff;
          const aPrimary = extractPrimaryEmail(a).toLowerCase() === term ? 0 : 1;
          const bPrimary = extractPrimaryEmail(b).toLowerCase() === term ? 0 : 1;
          return aPrimary - bPrimary;
        });
        for (const cand of sorted) {
          const h = extractHash(cand);
          if (h && verifyPasswordHash(String(password), h)) {
            return { user: cand, valid: true, storedHash: h };
          }
        }
        return { user: sorted[0], valid: false, storedHash: extractHash(sorted[0]) };
      };

      const verifyAgainstLocalStore = () => {
        const store = getLocalStore();
        const emailOrIdMatches = store.users.filter(
          (user) =>
            (user.email && user.email.toLowerCase() === term) ||
            (user.alternateEmail && user.alternateEmail.toLowerCase() === term) ||
            (user.studentIdNumber && user.studentIdNumber.toLowerCase() === term) ||
            (user.employeeIdNumber && user.employeeIdNumber.toLowerCase() === term)
        );
        const candidates =
          emailOrIdMatches.length > 0
            ? emailOrIdMatches
            : isPhoneCandidate
              ? store.users.filter((user) => phoneNumbersMatch(user.phone, termDigits))
              : [];

        if (candidates.length === 0) {
          return { notFound: true, valid: false, user: null, storedHash: "" };
        }

        const picked = pickBestCandidate(
          candidates,
          (c) => String(c.passwordHash || c.password_hash || "").trim(),
          (c) => String(c.email || "")
        );
        return { notFound: false, valid: picked.valid, user: picked.user, storedHash: picked.storedHash };
      };

      let matchUser: any = null;
      let isValid = false;
      let isNotFound = false;
      let matchedStoredHash = "";
      let verifiedFromMysql = false;

      let mysqlReady = await isMysqlAvailable();
      if (!mysqlReady) {
        const probe = await testDbConnection();
        mysqlReady = probe.connected;
      }

      if (!mysqlReady) {
        if (hasMysqlConfig()) return directoryUnavailable(res);
        const resLocal = verifyAgainstLocalStore();
        isNotFound = resLocal.notFound;
        isValid = resLocal.valid;
        matchUser = resLocal.user;
        matchedStoredHash = resLocal.storedHash || "";
      } else {
        const queryMysqlCandidates = async () => {
          await ensureTwoFactorColumns();
          await ensureFacultyInviteSchema();
          const db = getDbPool();
          let [rows]: any = await db.query(
            `SELECT u.*, d.name AS dept_name
             FROM users u
             LEFT JOIN departments d ON u.department_id = d.id
             WHERE LOWER(u.email) = LOWER(?)
                OR LOWER(COALESCE(u.alternate_email, '')) = LOWER(?)
                OR LOWER(COALESCE(u.student_id_number, '')) = LOWER(?)
             LIMIT 10`,
            [term, term, term]
          );

          if (rows.length === 0 && isPhoneCandidate) {
            const [phoneRows]: any = await db.query(
              `SELECT u.*, d.name AS dept_name
               FROM users u
               LEFT JOIN departments d ON u.department_id = d.id
               WHERE REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(COALESCE(u.phone, ''), ' ', ''), '-', ''), '+', ''), '(', ''), ')', '') LIKE ?
               LIMIT 10`,
              [`%${termDigits.slice(-10)}`]
            );
            rows = (phoneRows || []).filter((r: any) =>
              phoneNumbersMatch(r.phone, termDigits)
            );
          }
          return rows || [];
        };

        try {
          let rows: any[];
          try {
            rows = await queryMysqlCandidates();
          } catch {
            // Retry once on transient idle socket reset before falling back
            rows = await queryMysqlCandidates();
          }

          if (rows.length === 0) {
            isNotFound = true;
          } else {
            const picked = pickBestCandidate(
              rows,
              (r: any) => String(r.password_hash || "").trim(),
              (r: any) => String(r.email || "")
            );
            const u = picked.user!;
            matchUser = {
              id: u.id,
              name: u.name,
              email: u.email,
              alternateEmail: u.alternate_email || undefined,
              role: u.role,
              avatarUrl: u.avatar_url || "",
              coverUrl: u.cover_url || undefined,
              status: u.status,
              phone: u.phone || undefined,
              address: u.address || undefined,
              bio: u.bio || undefined,
              departmentId: u.department_id,
              departmentName: u.dept_name || undefined,
              studentIdNumber: u.student_id_number || undefined,
              employeeIdNumber: u.role !== "student" ? u.student_id_number || undefined : undefined,
              semester: u.semester ?? undefined,
              program: u.program || undefined,
              designation: u.designation || undefined,
              qualification: u.qualification || undefined,
              joinedDate: toIsoString(u.joined_date),
              createdAt: toIsoString(u.created_at),
              facultyInviteCode: u.faculty_invite_code || undefined,
              twoFactorEnabled: Boolean(u.two_factor_enabled),
              twoFactorMethod: normalizeTwoFactorMethodString(u.two_factor_method),
              telegramChatId: u.telegram_chat_id || undefined,
              telegramUsername: u.telegram_username || undefined,
            };
            matchedStoredHash = picked.storedHash;
            isValid = picked.valid;
            verifiedFromMysql = true;
          }
        } catch {
          markMysqlUnavailable();
          if (hasMysqlConfig()) return directoryUnavailable(res);
          const resLocal = verifyAgainstLocalStore();
          isNotFound = resLocal.notFound;
          isValid = resLocal.valid;
          matchUser = resLocal.user;
          matchedStoredHash = resLocal.storedHash || "";
        }
      }

      if (isNotFound) {
        if (clientPlatform === "mobile") {
          recordMobileFailedLogin(clientIp);
        }
        return res.json({ valid: false, notFound: true });
      }

      if (!isValid && matchUser) {
        if (clientPlatform === "mobile") {
          recordMobileFailedLogin(clientIp);
        }
        getRequestTelemetry(req)
          .then((telemetry) => {
            const alertMail = buildSecurityAlertEmail({
              userName: matchUser.name,
              userEmail: matchUser.email,
              userRole: matchUser.role || "student",
              alertTitle: "Failed Sign-In Attempt Detected",
              alertDescription:
                "Someone entered an incorrect password while attempting to access your portal account.",
              severity: "high",
              telemetry,
            });
            return sendHtmlEmail({ to: matchUser.email, ...alertMail });
          })
          .catch(() => {});
        return res.json({ valid: false });
      }

      if (matchUser.status === "inactive") {
        return res.json({
          valid: false,
          error: "Your account has been deactivated by the system administrator.",
        });
      }

      clearMobileFailedLogin(clientIp);

      const { passwordHash, password_hash, password: _p, ...safeUser } = matchUser;
      const twoFactorEnabled = Boolean(safeUser.twoFactorEnabled);
      const twoFactorMethod = normalizeTwoFactorMethodString(safeUser.twoFactorMethod);
      safeUser.twoFactorEnabled = twoFactorEnabled;
      safeUser.twoFactorMethod = twoFactorMethod;

      // Safe gradual migration: upgrade verified legacy unsalted SHA-256 hashes to PBKDF2-SHA256
      let verifiedHash = String(matchedStoredHash || passwordHash || password_hash || "").trim();
      if (verifiedHash && /^[a-f0-9]{64}$/i.test(verifiedHash)) {
        const upgradedHash = hashPasswordPbkdf2(String(password).trim());
        verifiedHash = upgradedHash;
        const store = getLocalStore();
        const localEntry = store.users.find((u) => u.id === safeUser.id);
        if (localEntry) {
          localEntry.passwordHash = upgradedHash;
          saveLocalStore();
        }
        if (verifiedFromMysql && (await isMysqlAvailable())) {
          void getDbPool()
            .query("UPDATE users SET password_hash = ? WHERE id = ?", [upgradedHash, safeUser.id])
            .catch(() => {});
        }
      }
      if (verifiedHash) {
        void recordPasswordHashEntry({
          userId: safeUser.id,
          userName: safeUser.name,
          userEmail: safeUser.email,
          userRole: safeUser.role,
          passwordHash: verifiedHash,
          eventType: "login_verified",
        });
      }
      void syncTwoFactorStatusRow(safeUser.id);

      const history = await previousLogins(safeUser.id, safeUser.email).catch(() => null);
      if (!history) return directoryUnavailable(res);
      const currentIp = loginIp(req);
      const cleanDeviceToken = String(req.body?.deviceToken || "").trim();
      const trustedNow = await isDeviceOrIpTrusted(safeUser.id, history, cleanDeviceToken, currentIp);
      const newLocation = !trustedNow;

      if (!twoFactorEnabled && !newLocation) {
        await recordTrustedDevice(safeUser.id, cleanDeviceToken, currentIp);
        const sessionToken = await issueLoginSession(req, safeUser, { history });
        return res.json({
          valid: true,
          requiresTwoFactor: false,
          requiresEmailVerification: false,
          user: safeUser,
          sessionToken,
        });
      }

      if (newLocation && !twoFactorEnabled) {
        return await startNewLocationEmailVerification(req, res, safeUser, cleanDeviceToken);
      }

      return await startLoginVerification(
        req, res, safeUser, newLocation ? "email" : twoFactorMethod,
        newLocation ? "new-location" : "two-factor",
      );
    } catch (err: any) {
      return res.status(500).json({ valid: false, error: err?.message });
    }
  });

  async function startNewLocationEmailVerification(
    req: express.Request,
    res: express.Response,
    safeUser: any,
    deviceToken: string
  ) {
    const now = Date.now();
    for (const [k, v] of newLocationPendingStore.entries()) {
      if (v.consumed || now > v.expiresAt) newLocationPendingStore.delete(k);
    }

    const challengeId = `loc-${crypto.randomBytes(16).toString("hex")}`;
    const verifyToken = crypto.randomBytes(24).toString("hex");
    const telemetry = await getRequestTelemetry(req, req.body?.timezone);
    const { apiOrigin, frontendOrigin } = resolveOriginUrls(req);
    const deliveryEmail = String(safeUser.alternateEmail || safeUser.email || "").trim();

    const verifyUrl = `${apiOrigin}/auth/verify-login-location?token=${encodeURIComponent(verifyToken)}`;
    const resetUrl = `${frontendOrigin}/?view=forgot-password&email=${encodeURIComponent(deliveryEmail)}`;
    const supportUrl = `${frontendOrigin}/?view=contact`;
    const feedbackUrl = `${frontendOrigin}/?view=feedback`;

    const mail = buildNewLoginLocationEmail({
      userName: safeUser.name || deliveryEmail.split("@")[0] || "Member",
      userEmail: deliveryEmail,
      userRole: safeUser.role || "student",
      ipAddress: telemetry.ipAddress,
      location: telemetry.location,
      verifyUrl,
      resetUrl,
      supportUrl,
      feedbackUrl,
      portalOrigin: frontendOrigin,
    });

    const mailRes = await sendHtmlEmail({
      to: deliveryEmail,
      subject: mail.subject,
      text: mail.text,
      html: mail.html,
    });

    if (!mailRes.sent) {
      return res.status(502).json({
        valid: false,
        twoFactorDeliveryError: true,
        error: "Could not send the login verification email. Please try again.",
      });
    }

    newLocationPendingStore.set(challengeId, {
      challengeId,
      verifyToken,
      userId: safeUser.id,
      userSnapshot: safeUser,
      ipAddress: loginIp(req) || telemetry.ipAddress,
      location: telemetry.location || "Unknown Location",
      userAgent: String(req.headers["user-agent"] || "Scholaris Client"),
      deviceToken,
      expiresAt: now + 15 * 60 * 1000,
      approved: false,
      consumed: false,
    });

    return res.json({
      valid: true,
      requiresTwoFactor: false,
      requiresEmailVerification: true,
      newLoginLocation: true,
      challengeId,
      maskedTarget: maskEmailAddress(deliveryEmail),
      error: "New login location detected, please check your e-mail.",
    });
  }

  router.get("/auth/verify-login-location", async (req, res) => {
    const token = String(req.query.token || "").trim();
    const record = Array.from(newLocationPendingStore.values()).find(
      (r) => r.verifyToken === token
    );

    const renderPage = (title: string, subtitle: string, ok: boolean, actionHref = "/", webFallbackHref?: string) => `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${title} - Scholaris</title>
</head>
<body style="margin:0;padding:24px;background:#f4f5f7;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif;display:flex;align-items:center;justify-content:center;min-height:100vh;">
  <div style="max-width:460px;width:100%;background:#ffffff;border-radius:16px;padding:32px;border:1px solid #e2e8f0;text-align:center;box-shadow:0 8px 24px rgba(15,23,42,0.06);">
    <div style="width:52px;height:52px;margin:0 auto 14px auto;border-radius:50%;background:${ok ? "#ecfdf5" : "#fef2f2"};color:${ok ? "#059669" : "#dc2626"};font-size:26px;line-height:52px;font-weight:bold;">
      ${ok ? "&#10003;" : "!"}
    </div>
    <h1 style="margin:0 0 10px 0;font-size:22px;color:#0f172a;">${title}</h1>
    <p style="margin:0 0 22px 0;font-size:14.5px;line-height:1.6;color:#475569;">${subtitle}</p>
    <div style="display:flex;gap:10px;justify-content:center;flex-wrap:wrap;">
      <a href="${actionHref}" style="display:inline-block;background:#5865f2;color:#ffffff;text-decoration:none;font-weight:600;font-size:14px;padding:12px 22px;border-radius:8px;">
        ${webFallbackHref ? "Open Scholaris App" : "Return to Scholaris"}
      </a>
      ${webFallbackHref ? `<a href="${webFallbackHref}" style="display:inline-block;background:#f1f5f9;color:#0f172a;text-decoration:none;font-weight:600;font-size:14px;padding:12px 20px;border-radius:8px;">Open Web Portal</a>` : ""}
    </div>
  </div>
</body>
</html>`;

    if (!record || record.consumed || Date.now() > record.expiresAt) {
      res.status(400).setHeader("Content-Type", "text/html; charset=utf-8");
      return res.send(
        renderPage(
          "Verification Link Expired",
          "This Scholaris login verification link is invalid or has expired. Please return to the Sign In screen and try again.",
          false
        )
      );
    }

    // Re-check account is still active before authorizing
    try {
      let current: any;
      if (await isMysqlAvailable()) {
        const [rows]: any = await getDbPool().query(
          "SELECT email, role, status FROM users WHERE id = ? LIMIT 1",
          [record.userId]
        );
        current = rows[0];
      } else {
        current = getLocalStore().users.find((u) => u.id === record.userId);
      }
      if (!current || current.status === "inactive" || current.email !== record.userSnapshot.email) {
        newLocationPendingStore.delete(record.challengeId);
        res.status(403).setHeader("Content-Type", "text/html; charset=utf-8");
        return res.send(
          renderPage("Account Unavailable", "This account is no longer permitted to sign in.", false)
        );
      }
    } catch {
      res.status(503).setHeader("Content-Type", "text/html; charset=utf-8");
      return res.send(renderPage("Service Unavailable", "Please try again in a moment.", false));
    }

    record.approved = true;
    await recordTrustedDevice(record.userId, record.deviceToken, record.ipAddress);

    // Record this authorized location in login sessions so future IP checks recognize it
    const store = getLocalStore();
    store.loginSessions.unshift({
      id: `locsess-${Date.now()}-${crypto.randomBytes(3).toString("hex")}`,
      user_id: record.userId,
      user_name: record.userSnapshot.name,
      user_email: record.userSnapshot.email,
      user_role: record.userSnapshot.role,
      ip_address: record.ipAddress,
      location: record.location,
      timezone: "UTC",
      user_agent: record.userAgent,
      login_at: new Date().toISOString(),
      logout_at: null,
      session_status: "active",
    });
    saveLocalStore();

    if (await isMysqlAvailable()) {
      try {
        await ensureLoginSessionsTable();
        await getDbPool().query(
          `INSERT INTO user_login_sessions (
            id, user_id, user_name, user_email, user_role,
            ip_address, location, timezone, user_agent, login_at, session_status
          ) VALUES (?, ?, ?, ?, ?, ?, ?, 'UTC', ?, ?, 'active')`,
          [
            `locsess-${Date.now()}-${crypto.randomBytes(3).toString("hex")}`,
            record.userId,
            record.userSnapshot.name,
            record.userSnapshot.email,
            record.userSnapshot.role,
            record.ipAddress,
            record.location,
            record.userAgent,
            toMysqlDatetime(new Date()),
          ]
        );
      } catch {}
    }

    res.status(200).setHeader("Content-Type", "text/html; charset=utf-8");
    const appDeepLink = `scholaris://verify-login?status=verified&challengeId=${encodeURIComponent(record.challengeId)}`;
    const { frontendOrigin } = resolveOriginUrls(req);
    return res.send(
      renderPage(
        "Login Location Verified!",
        "You have authorized this sign-in for Scholaris. Switch back to the Scholaris app or browser tab — your account will open automatically.",
        true,
        appDeepLink,
        frontendOrigin
      )
    );
  });

  router.get("/auth/verify-login-location/status", async (req, res) => {
    const challengeId = String(req.query.challengeId || "").trim();
    const record = newLocationPendingStore.get(challengeId);
    if (!record || record.consumed || Date.now() > record.expiresAt) {
      return res.status(404).json({ approved: false, valid: false, error: "Challenge expired or not found." });
    }
    if (!record.approved) {
      return res.json({ approved: false, valid: false });
    }

    record.consumed = true;
    newLocationPendingStore.delete(challengeId);
    const sessionToken = await issueLoginSession(req, record.userSnapshot, { locationVerified: true });
    return res.json({
      approved: true,
      valid: true,
      user: record.userSnapshot,
      sessionToken,
    });
  });

  async function startLoginVerification(
    req: express.Request,
    res: express.Response,
    safeUser: any,
    method: string,
    reason: LoginTwoFactorRecord["reason"],
  ) {
    const dispatch = await dispatchLoginTwoFactorOtp(req, safeUser, method, reason);
    if (!dispatch.sent) {
      return res.status(502).json({
        valid: false,
        twoFactorDeliveryError: true,
        error:
          (reason === "new-location" ? "Could not send the login verification email. Please try again." : dispatch.error) ||
          "Could not send your Two-Step Verification code. Please check your Email/Telegram/SMS settings.",
      });
    }

    // Prune expired 2FA challenges if store grows
    if (loginTwoFactorStore.size > 1000) {
      const now = Date.now();
      for (const [k, v] of loginTwoFactorStore.entries()) {
        if (v.used || now > v.expiresAt) loginTwoFactorStore.delete(k);
      }
    }

    const challengeId = `2fa-${crypto.randomBytes(16).toString("hex")}`;
    loginTwoFactorStore.set(challengeId, {
      challengeId,
      userId: safeUser.id,
      userSnapshot: safeUser,
      codeHash: hashResetCode(challengeId, dispatch.otpCode),
      method,
      reason,
      deliveryEmail: String(safeUser.alternateEmail || safeUser.email || "").trim(),
      deliveryPhone: String(safeUser.phone || "").trim(),
      telegramChatId: String(safeUser.telegramChatId || "").trim(),
      expiresAt: Date.now() + 10 * 60 * 1000,
      attempts: 0,
      used: false,
      lastSentAt: Date.now(),
      resendCount: 0,
    });

    void recordOtpAuditEntry({
      challengeId,
      userId: safeUser.id,
      userEmail: String(safeUser.alternateEmail || safeUser.email || "").trim(),
      userRole: safeUser.role,
      otpType: "login_2fa",
      otpCode: dispatch.otpCode,
      deliveryChannels: dispatch.effectiveMethod,
      sequenceNo: 1,
      status: "sent",
      ipAddress: loginIp(req),
    });

    return res.json({
      valid: true,
      requiresTwoFactor: true,
      newLoginLocation: reason === "new-location",
      lockVerificationMethod: reason !== "two-factor",
      challengeId,
      twoFactorMethod: dispatch.effectiveMethod,
      deliveredChannels: dispatch.deliveredChannels,
      maskedTarget: dispatch.maskedTarget,
      deliveryNote: dispatch.deliveryNote,
      smsFallbackUsed: dispatch.smsFallbackUsed,
      cooldownSeconds: 60,
      remainingResends: 2,
    });
  }

  router.post("/auth/verify-login-2fa", async (req, res) => {
    const { challengeId, code } = req.body || {};
    const id = String(challengeId || "").trim();
    const cleanCode = String(code || "").trim();

    if (!id || !/^\d{6}$/.test(cleanCode)) {
      return res.status(400).json({
        valid: false,
        error: "Please enter the 6-digit verification code.",
      });
    }

    const record = loginTwoFactorStore.get(id);
    if (!record) {
      return res.status(404).json({
        valid: false,
        error: "Two-Step Verification session expired or not found. Please sign in again.",
      });
    }

    if (record.used) {
      return res.status(400).json({
        valid: false,
        error: "This verification code has already been used. Please sign in again.",
      });
    }

    if (Date.now() > record.expiresAt) {
      loginTwoFactorStore.delete(id);
      void markOtpAuditStatus({
        challengeId: id,
        userId: record.userId,
        userEmail: record.deliveryEmail || record.userSnapshot?.email,
        status: "expired",
      });
      return res.status(400).json({
        valid: false,
        error: "Verification code expired (10 minutes limit). Please sign in again.",
      });
    }

    if (record.attempts >= 3) {
      record.used = true;
      return res.status(429).json({
        valid: false,
        error: "Too many incorrect attempts. Please sign in again.",
      });
    }

    if (!verifyHashedCode(id, cleanCode, record.codeHash)) {
      record.attempts += 1;
      const exhausted = record.attempts >= 3;
      if (exhausted) {
        record.used = true;
        void markOtpAuditStatus({
          challengeId: id,
          userId: record.userId,
          userEmail: record.deliveryEmail || record.userSnapshot?.email,
          status: "failed",
        });
        const targetEmail = record.deliveryEmail || record.userSnapshot?.email;
        if (targetEmail) {
          getRequestTelemetry(req)
            .then((telemetry) => {
              const alertMail = buildSecurityAlertEmail({
                userName: record.userSnapshot?.name || "Portal User",
                userEmail: targetEmail,
                userRole: record.userSnapshot?.role || "student",
                alertTitle:
                  record.userSnapshot?.role === "admin"
                    ? "Unauthorized Admin Login Attempt Blocked (Invalid 2FA)"
                    : "Unauthorized Login Attempt Blocked (Invalid 2FA)",
                alertDescription:
                  "Someone entered your valid password and failed Two-Step Verification 3 times while attempting to access your account.",
                severity: "critical",
                telemetry,
              });
              return sendHtmlEmail({ to: targetEmail, ...alertMail });
            })
            .catch(() => {});
        }
      }
      const remaining = Math.max(0, 3 - record.attempts);
      return res.status(400).json({
        valid: false,
        error: exhausted
          ? "Too many incorrect attempts. Please return to Sign In and try again."
          : `Invalid 2-Step Verification code. (${remaining} attempt${remaining === 1 ? "" : "s"} remaining)`,
      });
    }

    const user = record.userSnapshot;
    record.used = true;
    if (record.reason !== "two-factor") {
      try {
        let current;
        if (await isMysqlAvailable()) {
          const [rows]: any = await getDbPool().query("SELECT email, role, status FROM users WHERE id = ? LIMIT 1", [record.userId]);
          current = rows[0];
        } else if (hasMysqlConfig()) {
          record.used = false;
          return directoryUnavailable(res);
        } else {
          current = getLocalStore().users.find((entry) => entry.id === record.userId);
        }
        if (!current || current.status === "inactive" || current.email !== user.email || current.role !== user.role) {
          loginTwoFactorStore.delete(id);
          return res.status(401).json({ valid: false, error: "This account can no longer sign in. Please start again." });
        }
      } catch {
        record.used = false;
        return directoryUnavailable(res);
      }
    }
    loginTwoFactorStore.delete(id);
    void markOtpAuditStatus({
      challengeId: id,
      userId: record.userId,
      userEmail: record.deliveryEmail || record.userSnapshot?.email,
      status: "verified",
    });

    if (record.reason === "new-location" && user.twoFactorEnabled && !parseTwoFactorChannels(user.twoFactorMethod).includes("email")) {
      try {
        return await startLoginVerification(req, res, user, user.twoFactorMethod, "after-new-location");
      } catch {
        return res.status(502).json({ valid: false, error: "Could not send your Two-Step Verification code. Please sign in again." });
      }
    }
    const cleanDevToken = String(req.body?.deviceToken || "").trim();
    if (cleanDevToken) {
      await recordTrustedDevice(user.id, cleanDevToken, loginIp(req));
    }
    const sessionToken = await issueLoginSession(req, user, { locationVerified: record.reason !== "two-factor" });
    return res.json({
      valid: true,
      user: record.userSnapshot,
      sessionToken,
    });
  });

  router.post("/auth/resend-login-2fa", async (req, res) => {
    try {
      const { challengeId, method } = req.body || {};
      const id = String(challengeId || "").trim();
      const record = loginTwoFactorStore.get(id);

      if (!record || record.used || Date.now() > record.expiresAt) {
        return res.status(404).json({
          success: false,
          error: "Verification session expired. Please return to Sign In.",
        });
      }

      const now = Date.now();
      const sinceLast = now - record.lastSentAt;
      if (sinceLast < 60 * 1000) {
        const waitSec = Math.max(1, Math.ceil((60 * 1000 - sinceLast) / 1000));
        return res.status(429).json({
          success: false,
          retryAfterSeconds: waitSec,
          remainingResends: Math.max(0, 2 - record.resendCount),
          error: `Please wait ${waitSec} seconds before resending your 2FA code.`,
        });
      }

      if (record.resendCount >= 2) {
        return res.status(429).json({
          success: false,
          remainingResends: 0,
          error: "Maximum 2FA code resend limit reached. Please sign in again.",
        });
      }

      const targetMethod = record.reason === "two-factor" && method ? normalizeTwoFactorMethodString(method) : record.method;

      const dispatch = await dispatchLoginTwoFactorOtp(req, record.userSnapshot, targetMethod, record.reason);
      if (!dispatch.sent) {
        return res.status(502).json({
          success: false,
          error: dispatch.error || "Failed to resend 2FA code.",
        });
      }

      record.method = targetMethod;
      record.codeHash = hashResetCode(id, dispatch.otpCode);
      record.expiresAt = Date.now() + 10 * 60 * 1000;
      record.attempts = 0;
      record.lastSentAt = Date.now();
      record.resendCount += 1;

      void recordOtpAuditEntry({
        challengeId: id,
        userId: record.userId,
        userEmail: record.deliveryEmail || record.userSnapshot?.email || "",
        userRole: record.userSnapshot?.role,
        otpType: "login_2fa",
        otpCode: dispatch.otpCode,
        deliveryChannels: dispatch.effectiveMethod,
        sequenceNo: record.resendCount + 1,
        status: "resent",
        ipAddress: extractClientIp(req),
      });

      return res.json({
        success: true,
        twoFactorMethod: dispatch.effectiveMethod,
        deliveredChannels: dispatch.deliveredChannels,
        maskedTarget: dispatch.maskedTarget,
        deliveryNote: dispatch.deliveryNote,
        smsFallbackUsed: dispatch.smsFallbackUsed,
        cooldownSeconds: 60,
        remainingResends: Math.max(0, 2 - record.resendCount),
      });
    } catch (err: any) {
      return res.status(500).json({ success: false, error: err?.message || "Failed to resend code." });
    }
  });

  // =========================================================================
  // WEBSITE VISITOR IP, GPS COORDINATES & GOOGLE MAPS LOGGING
  // =========================================================================
  async function reverseGeocodeGps(lat: number, lng: number): Promise<string | null> {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 900);
      const url = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${encodeURIComponent(
        String(lat)
      )}&lon=${encodeURIComponent(String(lng))}&zoom=14&addressdetails=1`;
      const res = await fetch(url, {
        signal: controller.signal,
        headers: { "User-Agent": "ScholarisPortal/1.0" },
      });
      clearTimeout(timer);
      if (!res.ok) return null;
      const data: any = await res.json().catch(() => null);
      if (data?.address) {
        const a = data.address;
        const parts = [
          a.suburb || a.neighbourhood || a.village || a.town,
          a.city || a.county || a.state_district,
          a.state,
          a.country,
        ].filter(Boolean);
        if (parts.length > 0) return parts.join(", ").slice(0, 240);
      }
      if (typeof data?.display_name === "string" && data.display_name.trim()) {
        return data.display_name.trim().slice(0, 240);
      }
    } catch {
      // Non-fatal fallback to IP geolocation label
    }
    return null;
  }

  function parseBrowserLabel(uaInput: string): string {
    const ua = String(uaInput || "").trim();
    if (!ua) return "Unknown Browser";

    let browser = "Web Browser";
    const edgeMatch = ua.match(/Edg(?:e|A|iOS)?\/(\d+)/i);
    const oprMatch = ua.match(/(?:OPR|Opera)\/(\d+)/i);
    const samsungMatch = ua.match(/SamsungBrowser\/(\d+)/i);
    const firefoxMatch = ua.match(/(?:Firefox|FxiOS)\/(\d+)/i);
    const chromeMatch = ua.match(/(?:Chrome|CriOS)\/(\d+)/i);
    const safariMatch = ua.match(/Version\/(\d+(?:\.\d+)?).*Safari/i);

    if (edgeMatch) browser = `Edge ${edgeMatch[1]}`;
    else if (oprMatch) browser = `Opera ${oprMatch[1]}`;
    else if (samsungMatch) browser = `Samsung Internet ${samsungMatch[1]}`;
    else if (firefoxMatch) browser = `Firefox ${firefoxMatch[1]}`;
    else if (chromeMatch && !/Edg|OPR/i.test(ua)) {
      browser = ua.includes("Brave") ? `Brave ${chromeMatch[1]}` : `Chrome ${chromeMatch[1]}`;
    } else if (safariMatch) browser = `Safari ${safariMatch[1]}`;
    else if (/Safari/i.test(ua)) browser = "Safari";

    let os = "";
    if (/Android/i.test(ua)) os = "Android";
    else if (/iPhone|iPad|iPod/i.test(ua)) os = "iOS";
    else if (/Windows NT/i.test(ua)) os = "Windows";
    else if (/Mac OS X|Macintosh/i.test(ua)) os = "macOS";
    else if (/Linux/i.test(ua)) os = "Linux";

    return os ? `${browser} (${os})` : browser;
  }

  router.post("/visitor-logs", async (req, res) => {
    try {
      const {
        visitId,
        latitude,
        longitude,
        accuracyMeters,
        timezone,
        pageUrl,
        durationSeconds,
        isHeartbeat,
      } = req.body || {};

      const id =
        String(visitId || "").trim().slice(0, 80) ||
        `vis-${Date.now()}-${crypto.randomBytes(4).toString("hex")}`;
      const ipAddress = extractClientIp(req);
      const userAgent = String(req.headers["user-agent"] || "Web Browser");
      const browserName = parseBrowserLabel(userAgent);
      const parsedDuration = Number(durationSeconds);
      const clientDurationSec = Number.isFinite(parsedDuration)
        ? Math.max(0, Math.min(86400, Math.round(parsedDuration)))
        : 0;

      const parsedLat = latitude !== undefined && latitude !== null && latitude !== "" ? Number(latitude) : NaN;
      const parsedLng = longitude !== undefined && longitude !== null && longitude !== "" ? Number(longitude) : NaN;
      const hasGps =
        Number.isFinite(parsedLat) &&
        Number.isFinite(parsedLng) &&
        parsedLat >= -90 &&
        parsedLat <= 90 &&
        parsedLng >= -180 &&
        parsedLng <= 180;

      const now = new Date();
      const nowIso = now.toISOString();
      const nowIst = formatIstFull(now);
      const authUser = req.authUser;
      const cleanUserId = authUser ? authUser.id.slice(0, 64) : null;
      const cleanUserName = authUser ? authUser.name.slice(0, 150) : null;
      const cleanUserEmail = authUser ? authUser.email.slice(0, 180) : null;
      const cleanUserRole = authUser ? authUser.role.slice(0, 32) : "visitor";
      const cleanPageUrl = pageUrl ? String(pageUrl).slice(0, 255) : null;

      // Skip external IP lookup on repeat duration heartbeats when location isn't changing
      const store = getLocalStore();
      const existingLocalIdx = store.visitorLogs.findIndex((v) => v.id === id);
      const shouldResolveGeo = !isHeartbeat || hasGps || existingLocalIdx < 0;

      let geo: { location?: string; timezone?: string; latitude?: number | null; longitude?: number | null } = {};
      if (shouldResolveGeo) {
        geo = await lookupIpLocation(req, ipAddress);
      }

      const resolvedTz = String(timezone || geo.timezone || "Asia/Kolkata").slice(0, 100);
      const finalLat = hasGps
        ? Number(parsedLat.toFixed(7))
        : geo.latitude !== undefined && geo.latitude !== null
        ? Number(Number(geo.latitude).toFixed(7))
        : null;
      const finalLng = hasGps
        ? Number(parsedLng.toFixed(7))
        : geo.longitude !== undefined && geo.longitude !== null
        ? Number(Number(geo.longitude).toFixed(7))
        : null;
      const locationSource = hasGps ? "gps" : "ip";
      const accuracyVal =
        hasGps && Number.isFinite(Number(accuracyMeters))
          ? Math.max(0, Math.round(Number(accuracyMeters)))
          : null;

      let geolocationLabel = geo.location || "Unknown Location";
      if (hasGps && finalLat !== null && finalLng !== null) {
        const precisePlace = await reverseGeocodeGps(finalLat, finalLng);
        geolocationLabel = precisePlace
          ? `${precisePlace} (GPS)`
          : `${geolocationLabel} (GPS ${finalLat.toFixed(4)}, ${finalLng.toFixed(4)})`;
      }

      const googleMapsUrl =
        finalLat !== null && finalLng !== null
          ? `https://www.google.com/maps?q=${finalLat},${finalLng}`
          : null;

      let savedToDb = false;
      let dbError: string | undefined;

      let mysqlReady = await isMysqlAvailable();
      if (!mysqlReady) {
        const probe = await testDbConnection();
        mysqlReady = probe.connected;
      }

      const upsertLocalVisitor = () => {
        if (existingLocalIdx < 0) {
          store.visitorLogs.unshift({
            id,
            user_id: cleanUserId,
            user_name: cleanUserName,
            user_email: cleanUserEmail,
            user_role: cleanUserRole,
            ip_address: ipAddress,
            latitude: finalLat,
            longitude: finalLng,
            accuracy_meters: accuracyVal,
            geolocation: geolocationLabel,
            google_maps_url: googleMapsUrl,
            location_source: locationSource,
            page_url: cleanPageUrl,
            timezone: resolvedTz,
            user_agent: userAgent,
            browser_name: browserName,
            visited_at_ist: nowIst,
            updated_at_ist: nowIst,
            visited_at: nowIso,
            last_seen_at: nowIso,
            duration_seconds: clientDurationSec,
          });
          if (store.visitorLogs.length > 500) {
            store.visitorLogs = store.visitorLogs.slice(0, 500);
          }
        } else {
          const ex = store.visitorLogs[existingLocalIdx];
          const shouldOverwriteLoc = hasGps || (ex.location_source !== "gps" && finalLat !== null);
          const elapsedFromStart = Math.max(
            0,
            Math.round((now.getTime() - new Date(ex.visited_at).getTime()) / 1000)
          );
          store.visitorLogs[existingLocalIdx] = {
            ...ex,
            user_id: cleanUserId ?? ex.user_id,
            user_name: cleanUserName ?? ex.user_name,
            user_email: cleanUserEmail ?? ex.user_email,
            user_role: cleanUserRole !== "visitor" ? cleanUserRole : ex.user_role || "visitor",
            ip_address: ipAddress,
            latitude: shouldOverwriteLoc ? finalLat : ex.latitude,
            longitude: shouldOverwriteLoc ? finalLng : ex.longitude,
            accuracy_meters: hasGps ? accuracyVal : ex.accuracy_meters,
            geolocation: shouldOverwriteLoc ? geolocationLabel : ex.geolocation,
            google_maps_url: shouldOverwriteLoc ? googleMapsUrl : ex.google_maps_url,
            location_source: shouldOverwriteLoc ? locationSource : ex.location_source,
            page_url: cleanPageUrl ?? ex.page_url,
            timezone: resolvedTz || ex.timezone,
            user_agent: userAgent || ex.user_agent,
            browser_name: browserName || ex.browser_name,
            updated_at_ist: nowIst,
            last_seen_at: nowIso,
            duration_seconds: Math.max(ex.duration_seconds || 0, clientDurationSec, elapsedFromStart),
          };
        }
        saveLocalStore();
      };

      // Always keep localStore updated as fast fallback / offline mirror
      upsertLocalVisitor();

      if (mysqlReady) {
        try {
          await ensureExtendedAuditTables();
          const db = getDbPool();
          const [existingRows]: any = await db.query(
            `SELECT id, user_id, user_name, user_email, user_role,
                    latitude, longitude, accuracy_meters, geolocation, google_maps_url, location_source, page_url,
                    visited_at, duration_seconds
             FROM visitor_location_logs WHERE id = ? LIMIT 1`,
            [id]
          );

          if (!existingRows || existingRows.length === 0) {
            await db.query(
              `INSERT INTO visitor_location_logs (
                id, user_id, user_name, user_email, user_role, ip_address,
                latitude, longitude, accuracy_meters, geolocation, google_maps_url,
                location_source, page_url, timezone, user_agent, visited_at_ist, updated_at_ist, duration_seconds, visited_at
              ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
              [
                id,
                cleanUserId,
                cleanUserName,
                cleanUserEmail,
                cleanUserRole,
                ipAddress,
                finalLat,
                finalLng,
                accuracyVal,
                geolocationLabel,
                googleMapsUrl,
                locationSource,
                cleanPageUrl,
                resolvedTz,
                userAgent,
                nowIst,
                nowIst,
                clientDurationSec,
                toMysqlDatetime(now),
              ]
            );
          } else {
            const existing = existingRows[0];
            const shouldOverwriteLocation =
              hasGps || (existing.location_source !== "gps" && finalLat !== null);
            const nextLat = shouldOverwriteLocation ? finalLat : existing.latitude;
            const nextLng = shouldOverwriteLocation ? finalLng : existing.longitude;
            const nextAccuracy =
              hasGps ? accuracyVal : existing.accuracy_meters;
            const nextGeo = shouldOverwriteLocation
              ? geolocationLabel
              : existing.geolocation;
            const nextMapsUrl = shouldOverwriteLocation
              ? googleMapsUrl
              : existing.google_maps_url;
            const nextSource = shouldOverwriteLocation
              ? locationSource
              : existing.location_source;
            const elapsedDb = existing.visited_at
              ? Math.max(0, Math.round((now.getTime() - new Date(existing.visited_at).getTime()) / 1000))
              : 0;
            const nextDuration = Math.max(Number(existing.duration_seconds || 0), clientDurationSec, elapsedDb);

            await db.query(
              `UPDATE visitor_location_logs
               SET user_id = ?, user_name = ?, user_email = ?, user_role = ?,
                   ip_address = ?, latitude = ?, longitude = ?, accuracy_meters = ?,
                   geolocation = ?, google_maps_url = ?, location_source = ?,
                   page_url = ?, timezone = ?, updated_at_ist = ?, duration_seconds = ?
               WHERE id = ?`,
              [
                cleanUserId ?? existing.user_id ?? null,
                cleanUserName ?? existing.user_name ?? null,
                cleanUserEmail ?? existing.user_email ?? null,
                cleanUserRole !== "visitor" ? cleanUserRole : existing.user_role || "visitor",
                ipAddress,
                nextLat,
                nextLng,
                nextAccuracy,
                nextGeo,
                nextMapsUrl,
                nextSource,
                cleanPageUrl ?? existing.page_url ?? null,
                resolvedTz,
                nowIst,
                nextDuration,
                id,
              ]
            );
          }
          savedToDb = true;
        } catch (err: any) {
          dbError = err?.message || "Failed to insert visitor log";
          console.error("[VisitorLogs] MySQL insert error:", dbError);
        }
      }

      const storedRecord = store.visitorLogs.find((v) => v.id === id);
      return res.json({
        success: true,
        savedToDb,
        ...(dbError ? { dbError } : {}),
        visitId: id,
        ipAddress,
        latitude: storedRecord?.latitude ?? finalLat,
        longitude: storedRecord?.longitude ?? finalLng,
        geolocation: storedRecord?.geolocation ?? geolocationLabel,
        googleMapsUrl: storedRecord?.google_maps_url ?? googleMapsUrl,
        locationSource: storedRecord?.location_source ?? locationSource,
        browserName,
        durationSeconds: storedRecord?.duration_seconds ?? clientDurationSec,
        visitedAtIst: storedRecord?.visited_at_ist ?? nowIst,
      });
    } catch (err: any) {
      return res.status(500).json({ success: false, error: err?.message || "Failed to log visitor." });
    }
  });

  router.get("/visitor-logs", requireRole("admin"), async (_req, res) => {
    const store = getLocalStore();
    let mysqlReady = await isMysqlAvailable();
    if (!mysqlReady) {
      const probe = await testDbConnection();
      mysqlReady = probe.connected;
    }
    if (!mysqlReady) {
      const visitors = [...(store.visitorLogs || [])]
        .sort((a, b) => new Date(b.visited_at).getTime() - new Date(a.visited_at).getTime())
        .slice(0, 200)
        .map((v) => ({
          ...v,
          browser_name: v.browser_name || parseBrowserLabel(v.user_agent),
        }));
      return res.json({ success: true, mode: "local-store", count: visitors.length, visitors });
    }
    try {
      await ensureExtendedAuditTables();
      const db = getDbPool();
      const [rows]: any = await db.query(
        "SELECT * FROM visitor_location_logs ORDER BY visited_at DESC LIMIT 200"
      );
      const visitors = (rows || []).map((r: any) => ({
        ...r,
        browser_name: r.browser_name || parseBrowserLabel(r.user_agent),
        duration_seconds: Number(r.duration_seconds || 0),
      }));
      return res.json({ success: true, mode: "mysql", count: visitors.length, visitors });
    } catch (err: any) {
      const visitors = [...(store.visitorLogs || [])]
        .sort((a, b) => new Date(b.visited_at).getTime() - new Date(a.visited_at).getTime())
        .slice(0, 200)
        .map((v) => ({
          ...v,
          browser_name: v.browser_name || parseBrowserLabel(v.user_agent),
        }));
      return res.json({
        success: true,
        mode: "local-store-fallback",
        count: visitors.length,
        visitors,
        warning: err?.message,
      });
    }
  });

  // =========================================================================
  // ADMIN FACULTY INVITE CODE MANAGEMENT (MySQL Workbench + Local Store)
  // =========================================================================
  const MAX_INVITE_GENERATES_PER_DAY = 5;
  const MAX_INVITE_REVOKES_PER_DAY = 5;
  const INVITE_LOCK_DURATION_MS = 60 * 60 * 1000; // 1 hour lock

  const getCurrentInviteDayKey = () => {
    try {
      return new Intl.DateTimeFormat("en-CA", {
        timeZone: "Asia/Kolkata",
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
      }).format(new Date());
    } catch {
      return new Date().toISOString().slice(0, 10);
    }
  };

  const toQuotaResponse = (state: {
    usageDate: string;
    generateCount: number;
    revokeCount: number;
    lockedUntil: string | null;
  }) => {
    const nowMs = Date.now();
    const lockMs = state.lockedUntil ? new Date(state.lockedUntil).getTime() : 0;
    const remainingLockSeconds =
      lockMs > nowMs ? Math.ceil((lockMs - nowMs) / 1000) : 0;
    return {
      date: state.usageDate,
      generatedToday: state.generateCount,
      maxGeneratePerDay: MAX_INVITE_GENERATES_PER_DAY,
      revokedToday: state.revokeCount,
      maxRevokePerDay: MAX_INVITE_REVOKES_PER_DAY,
      lockedUntil: remainingLockSeconds > 0 ? state.lockedUntil : null,
      remainingLockSeconds,
    };
  };

  const rateLimitCache = new Map<
    string,
    {
      usageDate: string;
      generateCount: number;
      revokeCount: number;
      lockedUntil: string | null;
      fetchedAt: number;
    }
  >();
  const RATE_LIMIT_CACHE_TTL_MS = 30_000;

  const normalizeUsageDateStr = (rawDate: any, fallback: string) => {
    if (rawDate instanceof Date) return rawDate.toISOString().slice(0, 10);
    if (typeof rawDate === "string" && rawDate.trim()) return rawDate.trim().slice(0, 10);
    return fallback;
  };

  const readAndNormalizeRateLimit = async (
    adminId: string,
    options?: { allowCache?: boolean; mysqlReady?: boolean }
  ) => {
    const todayKey = getCurrentInviteDayKey();
    const nowMs = Date.now();
    const store = getLocalStore();
    store.facultyInviteLimits = store.facultyInviteLimits || {};

    if (options?.allowCache) {
      const cached = rateLimitCache.get(adminId);
      if (
        cached &&
        cached.usageDate === todayKey &&
        nowMs - cached.fetchedAt < RATE_LIMIT_CACHE_TTL_MS
      ) {
        const lockMs = cached.lockedUntil ? new Date(cached.lockedUntil).getTime() : 0;
        return {
          usageDate: cached.usageDate,
          generateCount: cached.generateCount,
          revokeCount: cached.revokeCount,
          lockedUntil: lockMs > nowMs ? cached.lockedUntil : null,
        };
      }
    }

    const normalizeState = (raw?: any) => {
      const lockStr = raw?.locked_until ?? raw?.lockedUntil ?? null;
      const lockMs = lockStr ? new Date(lockStr).getTime() : 0;
      const stillLocked = lockMs > nowMs;
      const rawDate = normalizeUsageDateStr(raw?.usage_date ?? raw?.usageDate, todayKey);
      const sameDay = rawDate === todayKey;
      return {
        usageDate: todayKey,
        generateCount: sameDay ? Number(raw?.generate_count ?? raw?.generateCount ?? 0) : 0,
        revokeCount: sameDay ? Number(raw?.revoke_count ?? raw?.revokeCount ?? 0) : 0,
        lockedUntil: stillLocked ? toIsoString(lockStr) : null,
      };
    };

    const mysqlReady = options?.mysqlReady ?? (await isMysqlAvailable());
    if (mysqlReady) {
      try {
        await ensureFacultyInviteSchema();
        const db = getDbPool();
        const [rows]: any = await db.query(
          "SELECT * FROM faculty_invite_rate_limits WHERE admin_id = ? LIMIT 1",
          [adminId]
        );
        const state = normalizeState(rows?.[0]);
        store.facultyInviteLimits[adminId] = { adminId, ...state };
        rateLimitCache.set(adminId, { ...state, fetchedAt: nowMs });
        return state;
      } catch {
        markMysqlUnavailable();
      }
    }

    const state = normalizeState(store.facultyInviteLimits[adminId]);
    store.facultyInviteLimits[adminId] = { adminId, ...state };
    rateLimitCache.set(adminId, { ...state, fetchedAt: nowMs });
    return state;
  };

  const buildRateLimitUpsertParams = (
    adminId: string,
    state: {
      usageDate: string;
      generateCount: number;
      revokeCount: number;
      lockedUntil: string | null;
    }
  ) => [
    adminId,
    state.usageDate,
    state.generateCount,
    state.revokeCount,
    state.lockedUntil ? toMysqlDatetime(state.lockedUntil) : null,
  ];

  const writeRateLimitState = async (
    adminId: string,
    state: {
      usageDate: string;
      generateCount: number;
      revokeCount: number;
      lockedUntil: string | null;
    },
    options?: { skipLocalSave?: boolean; mysqlReady?: boolean }
  ) => {
    const store = getLocalStore();
    store.facultyInviteLimits = store.facultyInviteLimits || {};
    store.facultyInviteLimits[adminId] = { adminId, ...state };
    rateLimitCache.set(adminId, { ...state, fetchedAt: Date.now() });
    if (!options?.skipLocalSave) {
      saveLocalStore();
    }

    const mysqlReady = options?.mysqlReady ?? (await isMysqlAvailable());
    if (mysqlReady) {
      try {
        await ensureFacultyInviteSchema();
        const db = getDbPool();
        await db.query(
          `INSERT INTO faculty_invite_rate_limits (
            admin_id, usage_date, generate_count, revoke_count, locked_until, updated_at
          ) VALUES (?, ?, ?, ?, ?, NOW())
          ON DUPLICATE KEY UPDATE
            usage_date = VALUES(usage_date),
            generate_count = VALUES(generate_count),
            revoke_count = VALUES(revoke_count),
            locked_until = VALUES(locked_until),
            updated_at = NOW()`,
          buildRateLimitUpsertParams(adminId, state)
        );
      } catch {
        markMysqlUnavailable();
      }
    }
  };

  const mapInviteRow = (r: any) => ({
    id: r.id,
    code: r.code,
    status: r.status || "active",
    createdByAdminId: r.created_by_admin_id ?? r.createdByAdminId ?? undefined,
    createdByAdminName: r.created_by_admin_name ?? r.createdByAdminName ?? undefined,
    usedByUserId: r.used_by_user_id ?? r.usedByUserId ?? undefined,
    usedByName: r.used_by_name ?? r.usedByName ?? undefined,
    usedByEmail: r.used_by_email ?? r.usedByEmail ?? undefined,
    createdAt: toIsoString(r.created_at ?? r.createdAt),
    usedAt: r.used_at || r.usedAt ? toIsoString(r.used_at ?? r.usedAt) : undefined,
  });

  router.get("/admin/faculty-invites", requireRole("admin"), async (req, res) => {
    res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, private");
    const adminId = req.authUser!.id;
    const mysqlReady = await isMysqlAvailable();
    const store = getLocalStore();

    if (!mysqlReady) {
      const rateState = await readAndNormalizeRateLimit(adminId, { mysqlReady: false });
      const invites = [...(store.facultyInviteCodes || [])]
        .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
        .map(mapInviteRow);
      return res.json({
        success: true,
        mode: "local-store",
        invites,
        quota: toQuotaResponse(rateState),
      });
    }
    try {
      await ensureFacultyInviteSchema();
      const db = getDbPool();
      const [[rows], rateState]: any = await Promise.all([
        db.query("SELECT * FROM faculty_invite_codes ORDER BY created_at DESC LIMIT 200"),
        readAndNormalizeRateLimit(adminId, { mysqlReady: true }),
      ]);
      return res.json({
        success: true,
        mode: "mysql",
        invites: (rows || []).map(mapInviteRow),
        quota: toQuotaResponse(rateState),
      });
    } catch {
      markMysqlUnavailable();
      const rateState = await readAndNormalizeRateLimit(adminId, { mysqlReady: false });
      const invites = [...(store.facultyInviteCodes || [])]
        .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
        .map(mapInviteRow);
      return res.json({
        success: true,
        mode: "local-store-fallback",
        invites,
        quota: toQuotaResponse(rateState),
      });
    }
  });

  router.post("/admin/faculty-invites/generate", requireRole("admin"), async (req, res) => {
    try {
      const admin = req.authUser!;
      const mysqlReady = await isMysqlAvailable();
      const rateState = await readAndNormalizeRateLimit(admin.id, {
        allowCache: true,
        mysqlReady,
      });
      const quotaNow = toQuotaResponse(rateState);

      if (quotaNow.remainingLockSeconds > 0) {
        const mins = Math.ceil(quotaNow.remainingLockSeconds / 60);
        return res.status(429).json({
          success: false,
          locked: true,
          quota: quotaNow,
          error: `Daily limit exceeded. Invite code actions are locked for 1 hour (${mins} minute${mins === 1 ? "" : "s"} remaining).`,
        });
      }

      if (rateState.generateCount >= MAX_INVITE_GENERATES_PER_DAY) {
        const lockedState = {
          ...rateState,
          lockedUntil: new Date(Date.now() + INVITE_LOCK_DURATION_MS).toISOString(),
        };
        await writeRateLimitState(admin.id, lockedState, { mysqlReady });
        return res.status(429).json({
          success: false,
          locked: true,
          quota: toQuotaResponse(lockedState),
          error: `Daily limit of ${MAX_INVITE_GENERATES_PER_DAY} invite codes reached. Generating new codes is now locked for 1 hour.`,
        });
      }

      const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
      const randomPart = Array.from({ length: 8 }, () =>
        alphabet[crypto.randomInt(0, alphabet.length)]
      ).join("");
      const code = `SCH-FAC-${randomPart}`;
      const id = `inv-${Date.now()}-${crypto.randomBytes(3).toString("hex")}`;
      const createdAt = new Date().toISOString();

      const newInvite = {
        id,
        code,
        status: "active" as const,
        createdByAdminId: admin.id,
        createdByAdminName: admin.name || "Administrator",
        usedByUserId: null,
        usedByName: null,
        usedByEmail: null,
        createdAt,
        usedAt: null,
      };

      const nextRateState = {
        ...rateState,
        generateCount: rateState.generateCount + 1,
      };

      const store = getLocalStore();
      store.facultyInviteCodes = [newInvite, ...(store.facultyInviteCodes || [])];
      store.facultyInviteLimits = store.facultyInviteLimits || {};
      store.facultyInviteLimits[admin.id] = { adminId: admin.id, ...nextRateState };
      rateLimitCache.set(admin.id, { ...nextRateState, fetchedAt: Date.now() });
      saveLocalStore();

      let mode = "local-store";
      if (mysqlReady) {
        try {
          await ensureFacultyInviteSchema();
          const db = getDbPool();
          await Promise.all([
            db.query(
              `INSERT INTO faculty_invite_codes (
                id, code, status, created_by_admin_id, created_by_admin_name, created_at
              ) VALUES (?, ?, 'active', ?, ?, ?)`,
              [id, code, admin.id, admin.name || "Administrator", toMysqlDatetime(createdAt)]
            ),
            db.query(
              `INSERT INTO faculty_invite_rate_limits (
                admin_id, usage_date, generate_count, revoke_count, locked_until, updated_at
              ) VALUES (?, ?, ?, ?, ?, NOW())
              ON DUPLICATE KEY UPDATE
                usage_date = VALUES(usage_date),
                generate_count = VALUES(generate_count),
                revoke_count = VALUES(revoke_count),
                locked_until = VALUES(locked_until),
                updated_at = NOW()`,
              buildRateLimitUpsertParams(admin.id, nextRateState)
            ),
          ]);
          mode = "mysql";
        } catch {
          markMysqlUnavailable();
        }
      }

      return res.json({
        success: true,
        mode,
        invite: mapInviteRow(newInvite),
        quota: toQuotaResponse(nextRateState),
      });
    } catch (err: any) {
      return res.status(500).json({
        success: false,
        error: err?.message || "Failed to generate faculty invite code.",
      });
    }
  });

  router.patch("/admin/faculty-invites/:id/revoke", requireRole("admin"), async (req, res) => {
    try {
      const admin = req.authUser!;
      const inviteId = String(req.params.id || "").trim();
      if (!inviteId) {
        return res.status(400).json({ success: false, error: "Invite ID is required." });
      }

      const mysqlReady = await isMysqlAvailable();
      const rateState = await readAndNormalizeRateLimit(admin.id, {
        allowCache: true,
        mysqlReady,
      });
      const quotaNow = toQuotaResponse(rateState);
      if (quotaNow.remainingLockSeconds > 0) {
        const mins = Math.ceil(quotaNow.remainingLockSeconds / 60);
        return res.status(429).json({
          success: false,
          locked: true,
          quota: quotaNow,
          error: `Daily limit exceeded. Invite code actions are locked for 1 hour (${mins} minute${mins === 1 ? "" : "s"} remaining).`,
        });
      }

      if (rateState.revokeCount >= MAX_INVITE_REVOKES_PER_DAY) {
        const lockedState = {
          ...rateState,
          lockedUntil: new Date(Date.now() + INVITE_LOCK_DURATION_MS).toISOString(),
        };
        await writeRateLimitState(admin.id, lockedState, { mysqlReady });
        return res.status(429).json({
          success: false,
          locked: true,
          quota: toQuotaResponse(lockedState),
          error: `Daily limit of ${MAX_INVITE_REVOKES_PER_DAY} code revokes reached. Invite actions are now locked for 1 hour.`,
        });
      }

      const nextRateState = {
        ...rateState,
        revokeCount: rateState.revokeCount + 1,
      };

      const store = getLocalStore();
      const localEntry = (store.facultyInviteCodes || []).find((c) => c.id === inviteId);
      let updatedInvite: any = null;
      if (localEntry) {
        localEntry.status = "revoked";
        updatedInvite = mapInviteRow(localEntry);
      }
      store.facultyInviteLimits = store.facultyInviteLimits || {};
      store.facultyInviteLimits[admin.id] = { adminId: admin.id, ...nextRateState };
      rateLimitCache.set(admin.id, { ...nextRateState, fetchedAt: Date.now() });
      saveLocalStore();

      if (mysqlReady) {
        try {
          await ensureFacultyInviteSchema();
          const db = getDbPool();
          await Promise.all([
            db.query(
              "UPDATE faculty_invite_codes SET status = 'revoked' WHERE id = ? AND status IN ('active', 'used')",
              [inviteId]
            ),
            db.query(
              `INSERT INTO faculty_invite_rate_limits (
                admin_id, usage_date, generate_count, revoke_count, locked_until, updated_at
              ) VALUES (?, ?, ?, ?, ?, NOW())
              ON DUPLICATE KEY UPDATE
                usage_date = VALUES(usage_date),
                generate_count = VALUES(generate_count),
                revoke_count = VALUES(revoke_count),
                locked_until = VALUES(locked_until),
                updated_at = NOW()`,
              buildRateLimitUpsertParams(admin.id, nextRateState)
            ),
          ]);
          const [rows]: any = await db.query(
            "SELECT * FROM faculty_invite_codes WHERE id = ? LIMIT 1",
            [inviteId]
          );
          if (rows && rows.length > 0) {
            updatedInvite = mapInviteRow(rows[0]);
          }
        } catch {
          markMysqlUnavailable();
        }
      }

      return res.json({
        success: true,
        ...(updatedInvite ? { invite: updatedInvite } : {}),
        quota: toQuotaResponse(nextRateState),
      });
    } catch (err: any) {
      return res.status(500).json({
        success: false,
        error: err?.message || "Failed to revoke faculty invite code.",
      });
    }
  });

  router.delete("/admin/faculty-invites/:id", requireRole("admin"), async (req, res) => {
    try {
      const inviteId = String(req.params.id || "").trim();
      if (!inviteId) {
        return res.status(400).json({ success: false, error: "Invite ID is required." });
      }

      const store = getLocalStore();
      const localEntry = (store.facultyInviteCodes || []).find((c) => c.id === inviteId);
      if (localEntry && localEntry.status !== "revoked") {
        return res.status(400).json({
          success: false,
          error: "Please revoke/remove the invite code first before permanently deleting it.",
        });
      }

      if (await isMysqlAvailable()) {
        try {
          await ensureFacultyInviteSchema();
          const db = getDbPool();
          const [rows]: any = await db.query(
            "SELECT id, status FROM faculty_invite_codes WHERE id = ? LIMIT 1",
            [inviteId]
          );
          if (rows && rows.length > 0 && rows[0].status !== "revoked") {
            return res.status(400).json({
              success: false,
              error: "Please revoke/remove the invite code first before permanently deleting it.",
            });
          }
          await db.query("DELETE FROM faculty_invite_codes WHERE id = ?", [inviteId]);
        } catch {
          markMysqlUnavailable();
        }
      }

      store.facultyInviteCodes = (store.facultyInviteCodes || []).filter((c) => c.id !== inviteId);
      saveLocalStore();

      return res.json({ success: true });
    } catch (err: any) {
      return res.status(500).json({
        success: false,
        error: err?.message || "Failed to delete faculty invite code.",
      });
    }
  });

  // =========================================================================
  // REAL-TIME PUBLIC LIVE ACTIVITY & INTERACTIVE FEEDBACK ENDPOINTS
  // =========================================================================
  async function loadLiveSnapshotFromStoreOrMysql(): Promise<{
    mode: string;
    payload: {
      departments: any[];
      users: any[];
      courses: any[];
      assignments: any[];
      submissions: any[];
      portalFeedback: any[];
    };
  }> {
    let mysqlReady = await isMysqlAvailable();
    if (!mysqlReady) {
      const probe = await testDbConnection();
      mysqlReady = probe.connected;
    }
    if (!mysqlReady) {
      return {
        mode: "local-store",
        payload: getSanitizedBootstrapFromLocalStore(),
      };
    }

    try {
      await ensurePortalFeedbackTable().catch(() => {});
      const db = getDbPool();
      const [
        [deptRows],
        [userRows],
        [courseRows],
        [ciRows],
        [asgRows],
        [subRows],
        [gradeRows],
        [feedbackRows],
      ]: any = await Promise.all([
        db.query("SELECT id, name, code FROM departments"),
        db.query("SELECT id, name, role FROM users"),
        db.query("SELECT * FROM courses ORDER BY created_at DESC"),
        db.query("SELECT * FROM course_instructors"),
        db.query("SELECT id, course_id, faculty_id, title FROM assignments ORDER BY created_at DESC"),
        db.query("SELECT id, assignment_id, course_id, receipt_id, status, submitted_at FROM submissions ORDER BY submitted_at DESC"),
        db.query("SELECT submission_id, faculty_id, marks_obtained, max_marks, percentage, feedback, graded_at FROM grades"),
        db.query("SELECT * FROM portal_feedback ORDER BY created_at DESC LIMIT 200").catch(() => [[]]),
      ]);

      const deptMap = new Map<string, any>(deptRows.map((d: any) => [d.id, d]));
      const userMap = new Map<string, any>(userRows.map((u: any) => [u.id, u]));
      const courseInst = new Map<string, string[]>();
      ciRows.forEach((r: any) => {
        const list = courseInst.get(r.course_id) || [];
        list.push(r.faculty_id);
        courseInst.set(r.course_id, list);
      });

      const courses = courseRows.map((c: any) => {
        const dept = deptMap.get(c.department_id);
        const fIds = courseInst.get(c.id) || [];
        const fNames = fIds.map((fid) => userMap.get(fid)?.name).filter(Boolean);
        return {
          id: c.id,
          courseCode: c.course_code,
          code: c.course_code,
          courseName: c.course_name,
          title: c.course_name,
          departmentId: c.department_id,
          departmentCode: dept?.code,
          departmentName: dept?.name,
          semester: c.semester,
          academicYear: c.academic_year,
          facultyId: fIds[0] || "",
          facultyIds: fIds,
          facultyName: fNames[0] || "",
          facultyNames: fNames,
          enrolledStudentIds: [],
          description: c.description || "",
          credits: c.credits,
          status: c.status,
          documents: [],
        };
      });

      const courseMap = new Map<string, any>(courses.map((c: any) => [c.id, c]));
      const asgMap = new Map<string, any>(asgRows.map((a: any) => [a.id, a]));
      const gradeBySub = new Map<string, any>();
      gradeRows.forEach((g: any) => {
        const fac = userMap.get(g.faculty_id);
        gradeBySub.set(g.submission_id, {
          marksObtained: Number(g.marks_obtained),
          maxMarks: Number(g.max_marks),
          percentage: Number(g.percentage),
          feedback: g.feedback || "",
          facultyName: fac?.name || "Faculty",
          gradedAt: toIsoString(g.graded_at),
        });
      });

      const submissions = subRows.map((s: any) => {
        const c = courseMap.get(s.course_id);
        const a = asgMap.get(s.assignment_id);
        return {
          id: s.id,
          assignmentId: s.assignment_id,
          assignmentTitle: a?.title || "Assignment",
          courseId: s.course_id,
          courseCode: c?.courseCode || "",
          courseName: c?.courseName || "",
          receiptId: s.receipt_id,
          status: s.status,
          submittedAt: toIsoString(s.submitted_at),
          facultyName: c?.facultyName || "",
          grade: gradeBySub.get(s.id),
        };
      });

      return {
        mode: "mysql",
        payload: {
          departments: deptRows,
          users: userRows,
          courses,
          assignments: asgRows,
          submissions,
          portalFeedback: (feedbackRows || []).map((f: any) => formatPortalFeedbackRow(f)),
        },
      };
    } catch {
      markMysqlUnavailable();
      return {
        mode: "local-store",
        payload: getSanitizedBootstrapFromLocalStore(),
      };
    }
  }

  router.get("/live-activity", async (_req, res) => {
    res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, private");
    res.setHeader("Pragma", "no-cache");
    const { mode, payload } = await loadLiveSnapshotFromStoreOrMysql();
    const liveActivity = buildPublicLiveActivity(payload);
    return res.json({ success: true, mode, data: liveActivity });
  });

  router.get("/feedback", async (req, res) => {
    res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, private");
    const { payload } = await loadLiveSnapshotFromStoreOrMysql();
    const scoped = scopePortalFeedback(payload.portalFeedback, req.authUser);
    return res.json({ success: true, feedbacks: scoped });
  });

  router.post("/feedback", async (req, res) => {
    try {
      const body = req.body || {};
      const rawMessage = String(body.message || "")
        .replace(/<[^>]*>/g, "")
        .trim();
      if (rawMessage.length < 3 || rawMessage.length > 1000) {
        return res.status(400).json({
          success: false,
          error: "Feedback message must be between 3 and 1000 characters.",
        });
      }

      const ALLOWED_CATEGORIES = new Set([
        "faculty_review",
        "course_quality",
        "assignment_clarity",
        "portal_experience",
        "faculty_note",
      ]);
      const category = ALLOWED_CATEGORIES.has(String(body.category || ""))
        ? String(body.category)
        : req.authUser?.role === "faculty"
        ? "faculty_note"
        : "faculty_review";

      const ratingNum = Math.min(5, Math.max(1, Math.round(Number(body.rating) || 5)));
      const isAnonymous = Boolean(body.isAnonymous);

      if (!req.authUser) {
        const challengeCheck = verifyHumanChallenge({
          challengeToken: body.challengeToken,
          challengeAnswer: body.challengeAnswer,
          honeypot: body.honeypot,
          clientIp: extractClientIp(req),
        });
        if (!challengeCheck.valid) {
          return res.status(400).json({
            success: false,
            error: challengeCheck.error || "Please complete the human verification check first.",
          });
        }
      }

      const store = getLocalStore();
      const courseId = String(body.courseId || "").trim() || undefined;
      let courseCode = String(body.courseCode || "").trim() || undefined;
      let courseName = String(body.courseName || "").trim() || undefined;
      let facultyId = String(body.facultyId || "").trim() || undefined;
      let facultyName = String(body.facultyName || "").trim() || undefined;

      if (courseId) {
        let matchedCourse = store.courses.find((c) => c.id === courseId);
        if (!matchedCourse && (await isMysqlAvailable())) {
          try {
            const db = getDbPool();
            const [cRows]: any = await db.query(
              "SELECT id, course_code, course_name FROM courses WHERE id = ? LIMIT 1",
              [courseId]
            );
            if (cRows.length > 0) {
              matchedCourse = {
                id: cRows[0].id,
                courseCode: cRows[0].course_code,
                courseName: cRows[0].course_name,
              };
            }
          } catch {}
        }
        if (matchedCourse) {
          courseCode = courseCode || matchedCourse.courseCode || matchedCourse.code;
          courseName = courseName || matchedCourse.courseName || matchedCourse.title;
          facultyId = facultyId || matchedCourse.facultyId || matchedCourse.facultyIds?.[0];
          facultyName = facultyName || matchedCourse.facultyName || matchedCourse.facultyNames?.[0];
        }
      }

      if (facultyId && !facultyName) {
        const matchedFac = store.users.find((u) => u.id === facultyId);
        if (matchedFac) {
          facultyName = matchedFac.name;
        } else if (await isMysqlAvailable()) {
          try {
            const db = getDbPool();
            const [uRows]: any = await db.query("SELECT name FROM users WHERE id = ? LIMIT 1", [facultyId]);
            if (uRows.length > 0) facultyName = uRows[0].name;
          } catch {}
        }
      }

      const rawAuthorName = req.authUser
        ? req.authUser.name
        : String(body.authorName || "Campus Visitor")
            .replace(/<[^>]*>/g, "")
            .trim()
            .slice(0, 80) || "Campus Visitor";
      const authorRole = req.authUser ? req.authUser.role : "visitor";
      const nowIso = new Date().toISOString();
      const id =
        typeof body.id === "string" && /^fb-[a-zA-Z0-9_-]{4,48}$/.test(body.id)
          ? body.id
          : `fb-${Date.now()}-${crypto.randomBytes(3).toString("hex")}`;

      const record = {
        id,
        authorId: req.authUser ? req.authUser.id : null,
        authorName: rawAuthorName,
        authorRole,
        courseId,
        courseCode,
        courseName,
        facultyId,
        facultyName,
        category,
        rating: ratingNum,
        message: rawMessage,
        isAnonymous,
        createdAt: nowIso,
      };

      if (await isMysqlAvailable()) {
        try {
          await ensurePortalFeedbackTable();
          const db = getDbPool();
          await db.query(
            `INSERT INTO portal_feedback (
              id, author_id, author_name, author_role, course_id, course_code, course_name,
              faculty_id, faculty_name, category, rating, message, is_anonymous, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
              record.id,
              record.authorId,
              record.authorName,
              record.authorRole,
              record.courseId || null,
              record.courseCode || null,
              record.courseName || null,
              record.facultyId || null,
              record.facultyName || null,
              record.category,
              record.rating,
              record.message,
              record.isAnonymous ? 1 : 0,
              toMysqlDatetime(nowIso),
            ]
          );
          if (facultyId && (!req.authUser || req.authUser.id !== facultyId)) {
            const notifId = `notif-${Date.now()}-${crypto.randomBytes(3).toString("hex")}`;
            await db.query(
              `INSERT INTO notifications (id, user_id, role_scope, title, message, type, is_read, action_tab, created_at)
               VALUES (?, ?, 'faculty', ?, ?, 'announcement', 0, 'feedback', ?)`,
              [
                notifId,
                facultyId,
                `New Feedback (${ratingNum}/5 ★)${courseCode ? ` • ${courseCode}` : ""}`,
                rawMessage.slice(0, 180),
                toMysqlDatetime(nowIso),
              ]
            ).catch(() => {});
          }
        } catch (err) {
          console.warn("[PortalFeedback] MySQL insert fallback to localStore:", (err as any)?.message || err);
        }
      }

      store.portalFeedback = Array.isArray(store.portalFeedback) ? store.portalFeedback : [];
      store.portalFeedback.unshift(record);
      if (facultyId && (!req.authUser || req.authUser.id !== facultyId)) {
        store.notifications.unshift({
          id: `notif-${Date.now()}-${crypto.randomBytes(3).toString("hex")}`,
          userId: facultyId,
          roleScope: "faculty",
          title: `New Feedback (${ratingNum}/5 ★)${courseCode ? ` • ${courseCode}` : ""}`,
          message: rawMessage.slice(0, 180),
          type: "announcement",
          isRead: false,
          actionTab: "feedback",
          createdAt: nowIso,
        });
      }
      saveLocalStore();

      return res.status(201).json({
        success: true,
        feedback: maskFeedbackForRole(record, req.authUser),
      });
    } catch (err: any) {
      return res.status(500).json({
        success: false,
        error: err?.message || "Failed to save feedback.",
      });
    }
  });

  router.post("/feedback/:id/reply", requireRole("admin", "faculty"), async (req, res) => {
    try {
      const authUser = req.authUser!;
      const feedbackId = String(req.params.id || "").trim();
      const replyText = String(req.body?.reply || "")
        .replace(/<[^>]*>/g, "")
        .trim();
      if (replyText.length < 2 || replyText.length > 1000) {
        return res.status(400).json({
          success: false,
          error: "Reply must be between 2 and 1000 characters.",
        });
      }

      const nowIso = new Date().toISOString();
      let updatedItem: any = null;

      if (await isMysqlAvailable()) {
        try {
          await ensurePortalFeedbackTable();
          const db = getDbPool();
          const [rows]: any = await db.query("SELECT * FROM portal_feedback WHERE id = ? LIMIT 1", [feedbackId]);
          if (rows.length > 0) {
            await db.query(
              `UPDATE portal_feedback
               SET faculty_reply = ?, replied_by_id = ?, replied_by_name = ?, replied_at = ?
               WHERE id = ?`,
              [replyText, authUser.id, authUser.name, toMysqlDatetime(nowIso), feedbackId]
            );
            updatedItem = formatPortalFeedbackRow({
              ...rows[0],
              faculty_reply: replyText,
              replied_by_id: authUser.id,
              replied_by_name: authUser.name,
              replied_at: nowIso,
            });
            if (rows[0].author_id && rows[0].author_id !== authUser.id) {
              await db.query(
                `INSERT INTO notifications (id, user_id, role_scope, title, message, type, is_read, action_tab, created_at)
                 VALUES (?, ?, 'student', ?, ?, 'announcement', 0, 'feedback', ?)`,
                [
                  `notif-${Date.now()}-${crypto.randomBytes(3).toString("hex")}`,
                  rows[0].author_id,
                  `Faculty Reply from ${authUser.name}`,
                  replyText.slice(0, 180),
                  toMysqlDatetime(nowIso),
                ]
              ).catch(() => {});
            }
          }
        } catch {}
      }

      const store = getLocalStore();
      const idx = (store.portalFeedback || []).findIndex((f) => f.id === feedbackId);
      if (idx >= 0) {
        store.portalFeedback[idx] = {
          ...store.portalFeedback[idx],
          facultyReply: replyText,
          repliedById: authUser.id,
          repliedByName: authUser.name,
          repliedAt: nowIso,
        };
        updatedItem = formatPortalFeedbackRow(store.portalFeedback[idx]);
        if (store.portalFeedback[idx].authorId && store.portalFeedback[idx].authorId !== authUser.id) {
          store.notifications.unshift({
            id: `notif-${Date.now()}-${crypto.randomBytes(3).toString("hex")}`,
            userId: store.portalFeedback[idx].authorId,
            roleScope: "student",
            title: `Faculty Reply from ${authUser.name}`,
            message: replyText.slice(0, 180),
            type: "announcement",
            isRead: false,
            actionTab: "feedback",
            createdAt: nowIso,
          });
        }
        saveLocalStore();
      }

      if (!updatedItem) {
        return res.status(404).json({ success: false, error: "Feedback entry not found." });
      }

      return res.json({
        success: true,
        feedback: maskFeedbackForRole(updatedItem, authUser),
      });
    } catch (err: any) {
      return res.status(500).json({
        success: false,
        error: err?.message || "Failed to publish reply.",
      });
    }
  });

  router.delete("/feedback/:id", requireAuth, async (req, res) => {
    try {
      const authUser = req.authUser!;
      const feedbackId = String(req.params.id || "").trim();
      const store = getLocalStore();
      const existingLocal = (store.portalFeedback || []).find((f) => f.id === feedbackId);

      if (await isMysqlAvailable()) {
        try {
          await ensurePortalFeedbackTable();
          const db = getDbPool();
          const [rows]: any = await db.query(
            "SELECT id, author_id FROM portal_feedback WHERE id = ? LIMIT 1",
            [feedbackId]
          );
          if (rows.length > 0) {
            if (authUser.role !== "admin" && rows[0].author_id !== authUser.id) {
              return res.status(403).json({ success: false, error: "Forbidden." });
            }
            await db.query("DELETE FROM portal_feedback WHERE id = ?", [feedbackId]);
          }
        } catch {}
      }

      if (existingLocal && authUser.role !== "admin" && existingLocal.authorId !== authUser.id) {
        return res.status(403).json({ success: false, error: "Forbidden." });
      }
      store.portalFeedback = (store.portalFeedback || []).filter((f) => f.id !== feedbackId);
      saveLocalStore();
      return res.json({ success: true });
    } catch (err: any) {
      return res.status(500).json({
        success: false,
        error: err?.message || "Failed to delete feedback.",
      });
    }
  });

  return router;
}
