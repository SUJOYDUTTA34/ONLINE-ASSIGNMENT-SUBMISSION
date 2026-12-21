import express from "express";
import crypto from "crypto";
import nodemailer from "nodemailer";
import net from "net";

const SITE_NAME = (process.env.SITE_NAME || "Scholaris Academic Portal")
  .replace(/[\u2013\u2014]/g, "-")
  .trim();
const SITE_URL =
  process.env.SITE_URL || "https://online-assignment-submission.sujoydutta830.workers.dev";
const CLOUD_RENDER_API_BASE = (
  process.env.CLOUD_EMAIL_RELAY_URL ||
  process.env.VITE_API_BASE_URL ||
  "https://online-assignment-submission-n17w.onrender.com"
).replace(/\/+$/, "");

const EMAIL_REGEX = /^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/;

// Do not log raw webhook responses. They can include the original message.
function webhookFailureHint(error: unknown, status: number): string {
  const reason = typeof error === "string" ? error : "";
  if (/MAIL_AUTHORIZATION_REQUIRED|script\.send_mail|auth\/gmail\.|script does not have permission/i.test(reason)) {
    return "Run authorizeEmail as the Apps Script deployer, grant MailApp permission and redeploy.";
  }
  if (reason === "WEBHOOK_UNAUTHORIZED") {
    return "Check EMAIL_WEBHOOK_SECRET on the server and in Apps Script properties.";
  }
  if (reason === "MAIL_QUOTA_EXCEEDED") return "Apps Script daily email quota exhausted.";
  if (reason === "INVALID_MESSAGE" || reason === "INVALID_REQUEST") return "Invalid email payload.";
  return `No delivery confirmation (HTTP ${status}).`;
}

function resolveSmtpHost(): string {
  if (process.env.SMTP_HOST?.trim()) return process.env.SMTP_HOST.trim();
  const user = (process.env.SMTP_USER || process.env.GMAIL_USER || "").trim().toLowerCase();
  if (process.env.GMAIL_USER?.trim() || user.endsWith("@gmail.com") || user.endsWith("@googlemail.com")) {
    return "smtp.gmail.com";
  }
  return "";
}

function hasSmtpConfig(): boolean {
  const host = resolveSmtpHost();
  const user = (process.env.SMTP_USER || process.env.GMAIL_USER || "").trim();
  const pass = (process.env.SMTP_PASS || process.env.GMAIL_APP_PASSWORD || "").replace(/\s+/g, "");
  return Boolean(host && user && pass);
}

export function isEmailConfigured(): boolean {
  return Boolean(
    process.env.BREVO_API_KEY?.trim() ||
    process.env.EMAIL_WEBHOOK_URL?.trim() ||
    hasSmtpConfig()
  );
}

export function getEmailProviderName(): string {
  if (process.env.BREVO_API_KEY?.trim()) return "brevo_http";
  if (process.env.EMAIL_WEBHOOK_URL?.trim()) return "webhook_http";
  if (hasSmtpConfig()) return "smtp";
  return "none";
}

function getSenderEmail(): string {
  return (
    process.env.EMAIL_FROM ||
    process.env.SMTP_FROM ||
    process.env.SMTP_USER ||
    process.env.GMAIL_USER ||
    process.env.EMAIL_REPLY_TO ||
    "noreply@online-assignment-portal.local"
  ).trim();
}

function getReplyToEmail(): string {
  return (
    process.env.EMAIL_REPLY_TO ||
    process.env.EMAIL_FROM ||
    process.env.SMTP_USER ||
    process.env.GMAIL_USER ||
    ""
  ).trim();
}

function createTransporter() {
  const host = resolveSmtpHost();
  const user = (process.env.SMTP_USER || process.env.GMAIL_USER || "").trim();
  const pass = (process.env.SMTP_PASS || process.env.GMAIL_APP_PASSWORD || "").replace(/\s+/g, "");
  const port = Number(process.env.SMTP_PORT) || 587;
  return nodemailer.createTransport({
    host,
    port,
    secure: port === 465,
    connectionTimeout: 8000,
    greetingTimeout: 8000,
    socketTimeout: 10000,
    auth: {
      user,
      pass,
    },
  });
}

async function fetchWithTimeout(
  url: string,
  init: RequestInit,
  timeoutMs = 12000
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

export async function sendHtmlEmail(options: {
  to: string;
  subject: string;
  text: string;
  html: string;
  skipCloudRelay?: boolean;
}): Promise<{ sent: boolean; provider?: string; error?: string }> {
  const recipient = (options.to || "").trim();
  if (!recipient || !EMAIL_REGEX.test(recipient)) {
    return {
      sent: false,
      provider: "none",
      error: "Invalid or missing recipient email address.",
    };
  }

  const entityRefId = `scholaris-${Date.now()}-${crypto.randomBytes(4).toString("hex")}`;
  const transactionalHeaders = {
    "X-Auto-Response-Suppress": "OOF, AutoReply",
    "X-Entity-Ref-ID": entityRefId,
    "X-Mailer": "Scholaris Academic Portal",
  };

  // 1. Brevo HTTP API (Port 443 — works on Render Free Tier & Cloud Run)
  if (process.env.BREVO_API_KEY?.trim()) {
    try {
      const senderEmail = getSenderEmail();
      if (senderEmail.endsWith(".local")) {
        const msg =
          "Brevo requires a valid sender email in EMAIL_FROM (cannot use .local fallback).";
        console.error("[EmailService:Brevo] Config error:", msg);
      } else {
        const res = await fetchWithTimeout("https://api.brevo.com/v3/smtp/email", {
          method: "POST",
          headers: {
            accept: "application/json",
            "api-key": process.env.BREVO_API_KEY.trim(),
            "content-type": "application/json",
          },
          body: JSON.stringify({
            sender: { name: SITE_NAME, email: senderEmail },
            ...(getReplyToEmail() ? { replyTo: { email: getReplyToEmail(), name: SITE_NAME } } : {}),
            to: [{ email: recipient }],
            subject: options.subject,
            htmlContent: options.html,
            textContent: options.text,
            headers: transactionalHeaders,
          }),
        });
        if (res.ok) {
          return { sent: true, provider: "brevo_http" };
        }
        console.error("[EmailService:Brevo] Request rejected, HTTP", res.status);
      }
    } catch (err: any) {
      const msg =
        err?.name === "AbortError"
          ? "Brevo request timed out."
          : "Brevo request failed.";
      console.error("[EmailService:Brevo] Network error:", msg);
    }
  }

  // 2. Google Apps Script / Generic HTTP Email Webhook (Port 443 — works on Render Free Tier)
  if (process.env.EMAIL_WEBHOOK_URL?.trim()) {
    const webhookUrl = process.env.EMAIL_WEBHOOK_URL.trim();
    const webhookReplyTo = getReplyToEmail();
    for (let attempt = 1; attempt <= 2; attempt++) {
      try {
        const res = await fetchWithTimeout(
          webhookUrl,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              to: recipient,
              subject: options.subject,
              text: options.text,
              html: options.html,
              fromName: SITE_NAME,
              ...(webhookReplyTo ? { replyTo: webhookReplyTo } : {}),
              secret: process.env.EMAIL_WEBHOOK_SECRET || "",
            }),
          },
          18000
        );
        const contentType = (res.headers.get("content-type") || "").toLowerCase();
        const rawText = await res.text().catch(() => "");
        const trimmedBody = rawText.trim();

        if (contentType.includes("text/html") || trimmedBody.startsWith("<")) {
          const msg =
            "Email webhook returned an HTML page instead of JSON (in Google Apps Script, deploy Web App with 'Execute as: Me' and 'Who has access: Anyone').";
          console.error("[EmailService:Webhook]", msg);
          break;
        }

        let json: any = null;
        if (trimmedBody) {
          try {
            json = JSON.parse(trimmedBody);
          } catch {
            json = null;
          }
        }
        const explicitSuccess =
          json !== null
            ? json.success !== false && json.sent !== false && json.ok !== false &&
              (json.success === true || json.sent === true || json.ok === true)
            : /^(?:ok|sent|success)$/i.test(trimmedBody);

        if (res.ok && explicitSuccess) {
          return { sent: true, provider: "webhook_http" };
        }
        const msg = webhookFailureHint(json?.error ?? trimmedBody, res.status);
        console.error(`[EmailService:Webhook] Attempt ${attempt} error:`, msg);
        if (attempt === 1 && res.status >= 500) {
          await new Promise((r) => setTimeout(r, 800));
          continue;
        }
        break;
      } catch (err: any) {
        const msg =
          err?.name === "AbortError"
            ? "Email webhook request timed out."
            : "Webhook request failed.";
        console.error(`[EmailService:Webhook] Attempt ${attempt} network error:`, msg);
        if (attempt === 1) {
          await new Promise((r) => setTimeout(r, 800));
          continue;
        }
      }
    }
  }

  // 3. Standard SMTP / Gmail App Password fallback (skipped on Render Free Tier when HTTPS provider already attempted, to avoid 8-10s port-587 timeout)
  const hasHttpsProvider = Boolean(
    process.env.BREVO_API_KEY?.trim() || process.env.EMAIL_WEBHOOK_URL?.trim()
  );
  if (hasSmtpConfig() && !(process.env.RENDER && hasHttpsProvider)) {
    try {
      const transporter = createTransporter();
      const smtpUser = (process.env.SMTP_USER || process.env.GMAIL_USER || "").trim();
      await transporter.sendMail({
        from: process.env.SMTP_FROM || `"${SITE_NAME}" <${smtpUser}>`,
        ...(getReplyToEmail() ? { replyTo: getReplyToEmail() } : {}),
        to: recipient,
        subject: options.subject,
        text: options.text,
        html: options.html,
        headers: transactionalHeaders,
      });
      return { sent: true, provider: "smtp" };
    } catch {
      console.error("[EmailService:SMTP] Send failed. Check SMTP connection and credentials.");
    }
  }

  // 4. Automatic Cloud Relay Fallback (when local env has no email provider configured and not running on Render itself)
  if (
    !options.skipCloudRelay &&
    !isEmailConfigured() &&
    !process.env.RENDER &&
    CLOUD_RENDER_API_BASE &&
    !CLOUD_RENDER_API_BASE.includes("localhost")
  ) {
    try {
      const res = await fetchWithTimeout(
        `${CLOUD_RENDER_API_BASE}/api/send-email`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            to: recipient,
            subject: options.subject,
            text: options.text,
            html: options.html,
          }),
        },
        7000
      );

      const relayJson = await res.json().catch(() => null);
      if (res.ok && (relayJson?.sent === true || relayJson?.message === "Email sent successfully")) {
        return {
          sent: true,
          provider: relayJson?.provider ? `cloud_relay:${relayJson.provider}` : "cloud_relay",
        };
      }
    } catch {
      // Cloud relay unreachable or timed out
    }
  }

  return {
    sent: false,
    provider: getEmailProviderName(),
    error: "Email delivery is unavailable. Please try again later or contact your administrator.",
  };
}

function normalizeValidatedIp(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const cleaned = raw.trim().replace(/^::ffff:/, "");
  return net.isIP(cleaned) > 0 ? cleaned : null;
}

/**
 * Extracts the real client IP without trusting spoofable headers from untrusted peers.
 * Only honors Cloudflare / proxy headers when reverse-proxy trust is enabled AND the direct socket is private/loopback.
 */
export function extractClientIp(req: express.Request): string {
  const socketIp = normalizeValidatedIp(req.socket?.remoteAddress) || "127.0.0.1";
  const isBehindTrustedProxy = Boolean(
    process.env.RENDER || process.env.TRUST_PROXY === "true" || process.env.TRUST_PROXY_HOPS
  );

  if (isBehindTrustedProxy && isPrivateIp(socketIp)) {
    const cfIp = normalizeValidatedIp(req.headers["cf-connecting-ip"]);
    if (cfIp) return cfIp;

    const reqIp = normalizeValidatedIp(req.ip);
    if (reqIp) return reqIp;
  }

  return normalizeValidatedIp(req.ip) || socketIp;
}

function isPrivateIp(ip: string): boolean {
  const clean = ip.replace(/^::ffff:/, "").toLowerCase();
  return (
    clean === "127.0.0.1" ||
    clean === "::1" ||
    clean === "localhost" ||
    clean.startsWith("10.") ||
    clean.startsWith("192.168.") ||
    /^172\.(1[6-9]|2\d|3[0-1])\./.test(clean) ||
    /^100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\./.test(clean) ||
    clean.startsWith("fc") ||
    clean.startsWith("fd") ||
    clean.startsWith("fe80:")
  );
}

const ipGeoCache = new Map<
  string,
  {
    location: string;
    timezone?: string;
    latitude?: number | null;
    longitude?: number | null;
    expiresAt: number;
  }
>();

function parseCoord(val: unknown): number | null {
  if (val === undefined || val === null || val === "") return null;
  const num = Number(val);
  return Number.isFinite(num) ? num : null;
}

/**
 * Looks up approximate geographic location & coordinates for a public IP address with caching and a 500ms timeout.
 */
export async function lookupIpLocation(
  req: express.Request,
  ip: string
): Promise<{
  location: string;
  timezone?: string;
  latitude?: number | null;
  longitude?: number | null;
}> {
  const cfCity = typeof req.headers["cf-ipcity"] === "string" ? req.headers["cf-ipcity"] : "";
  const cfRegion = typeof req.headers["cf-region"] === "string" ? req.headers["cf-region"] : "";
  const cfCountry = typeof req.headers["cf-ipcountry"] === "string" ? req.headers["cf-ipcountry"] : "";
  const cfLat = parseCoord(req.headers["cf-iplatitude"]);
  const cfLng = parseCoord(req.headers["cf-iplongitude"]);

  if ((cfCity || cfCountry) && cfLat !== null && cfLng !== null) {
    const parts = [cfCity, cfRegion, cfCountry].filter(Boolean);
    return {
      location: parts.join(", "),
      latitude: cfLat,
      longitude: cfLng,
    };
  }

  if (isPrivateIp(ip)) {
    return { location: "Local Network / Development", latitude: null, longitude: null };
  }

  const cached = ipGeoCache.get(ip);
  if (cached && cached.expiresAt > Date.now() && cached.latitude !== null && cached.longitude !== null) {
    return {
      location: cached.location,
      timezone: cached.timezone,
      latitude: cached.latitude ?? null,
      longitude: cached.longitude ?? null,
    };
  }

  const providers: Array<() => Promise<{
    location: string;
    timezone?: string;
    latitude: number | null;
    longitude: number | null;
  } | null>> = [
    async () => {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 2000);
      try {
        const res = await fetch(`https://get.geojs.io/v1/ip/geo/${encodeURIComponent(ip)}.json`, {
          signal: controller.signal,
          headers: { "User-Agent": "ScholarisPortal/1.0" },
        });
        if (!res.ok) return null;
        const data: any = await res.json();
        const lat = parseCoord(data?.latitude);
        const lng = parseCoord(data?.longitude);
        if (lat === null && lng === null && !data?.city && !data?.country) return null;
        const parts = [data?.city, data?.region, data?.country].filter(Boolean);
        return {
          location: parts.length > 0 ? parts.join(", ") : "Unknown Location",
          timezone: data?.timezone || undefined,
          latitude: lat,
          longitude: lng,
        };
      } finally {
        clearTimeout(timer);
      }
    },
    async () => {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 2000);
      try {
        const res = await fetch(
          `http://ip-api.com/json/${encodeURIComponent(ip)}?fields=status,country,regionName,city,lat,lon,timezone`,
          { signal: controller.signal }
        );
        if (!res.ok) return null;
        const data: any = await res.json();
        if (data?.status !== "success") return null;
        const parts = [data?.city, data?.regionName, data?.country].filter(Boolean);
        return {
          location: parts.length > 0 ? parts.join(", ") : "Unknown Location",
          timezone: data?.timezone || undefined,
          latitude: parseCoord(data?.lat),
          longitude: parseCoord(data?.lon),
        };
      } finally {
        clearTimeout(timer);
      }
    },
    async () => {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 2000);
      try {
        const res = await fetch(`https://ipwho.is/${encodeURIComponent(ip)}`, {
          signal: controller.signal,
        });
        if (!res.ok) return null;
        const data: any = await res.json();
        if (data?.success === false) return null;
        const lat = parseCoord(data?.latitude);
        const lng = parseCoord(data?.longitude);
        if (lat === null && lng === null && !data?.city && !data?.country) return null;
        const parts = [data?.city, data?.region, data?.country].filter(Boolean);
        return {
          location: parts.length > 0 ? parts.join(", ") : "Unknown Location",
          timezone: data?.timezone?.id || undefined,
          latitude: lat,
          longitude: lng,
        };
      } finally {
        clearTimeout(timer);
      }
    },
    async () => {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 2000);
      try {
        const res = await fetch(`https://freeipapi.com/api/json/${encodeURIComponent(ip)}`, {
          signal: controller.signal,
        });
        if (!res.ok) return null;
        const data: any = await res.json();
        const lat = parseCoord(data?.latitude);
        const lng = parseCoord(data?.longitude);
        if (lat === null && lng === null && !data?.cityName && !data?.countryName) return null;
        const parts = [data?.cityName, data?.regionName, data?.countryName].filter(Boolean);
        return {
          location: parts.length > 0 ? parts.join(", ") : "Unknown Location",
          timezone: Array.isArray(data?.timeZones) ? data.timeZones[0] : undefined,
          latitude: lat,
          longitude: lng,
        };
      } finally {
        clearTimeout(timer);
      }
    },
  ];

  for (const lookup of providers) {
    try {
      const result = await lookup();
      if (result && (result.latitude !== null || result.longitude !== null)) {
        if (ipGeoCache.size > 500) ipGeoCache.clear();
        ipGeoCache.set(ip, { ...result, expiresAt: Date.now() + 60 * 60 * 1000 });
        return result;
      }
    } catch {
      // Try next provider
    }
  }

  if (cfCity || cfCountry) {
    const parts = [cfCity, cfRegion, cfCountry].filter(Boolean);
    return {
      location: parts.join(", "),
      latitude: cfLat,
      longitude: cfLng,
    };
  }

  return { location: "Unknown Location", latitude: null, longitude: null };
}

export function isSmsConfigured(): boolean {
  return Boolean(
    process.env.SMS_WEBHOOK_URL?.trim() ||
    (process.env.TWILIO_ACCOUNT_SID?.trim() &&
      process.env.TWILIO_AUTH_TOKEN?.trim() &&
      process.env.TWILIO_FROM?.trim())
  );
}

export async function sendSmsOtp(
  phone: string,
  message: string
): Promise<{ sent: boolean; provider?: string; error?: string }> {
  const cleanPhone = String(phone || "").trim();
  if (!cleanPhone) {
    return { sent: false, provider: "none", error: "Phone number is empty." };
  }

  // 1. Generic HTTP SMS Webhook
  if (process.env.SMS_WEBHOOK_URL?.trim()) {
    try {
      const res = await fetchWithTimeout(process.env.SMS_WEBHOOK_URL.trim(), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          to: cleanPhone,
          message,
          secret: process.env.SMS_WEBHOOK_SECRET || "",
        }),
      });
      if (res.ok) {
        return { sent: true, provider: "sms_webhook" };
      }
      return { sent: false, provider: "sms_webhook", error: `SMS webhook HTTP ${res.status}` };
    } catch (err: any) {
      return { sent: false, provider: "sms_webhook", error: err?.message || "SMS webhook failed." };
    }
  }

  // 2. Twilio REST API
  if (
    process.env.TWILIO_ACCOUNT_SID?.trim() &&
    process.env.TWILIO_AUTH_TOKEN?.trim() &&
    process.env.TWILIO_FROM?.trim()
  ) {
    try {
      const sid = process.env.TWILIO_ACCOUNT_SID.trim();
      const token = process.env.TWILIO_AUTH_TOKEN.trim();
      const from = process.env.TWILIO_FROM.trim();
      const params = new URLSearchParams({ To: cleanPhone, From: from, Body: message });
      const res = await fetchWithTimeout(
        `https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(sid)}/Messages.json`,
        {
          method: "POST",
          headers: {
            Authorization: `Basic ${Buffer.from(`${sid}:${token}`).toString("base64")}`,
            "Content-Type": "application/x-www-form-urlencoded",
          },
          body: params.toString(),
        }
      );
      if (res.ok) {
        return { sent: true, provider: "twilio" };
      }
      const errText = await res.text().catch(() => "");
      return { sent: false, provider: "twilio", error: `Twilio HTTP ${res.status}: ${errText}` };
    } catch (err: any) {
      return { sent: false, provider: "twilio", error: err?.message || "Twilio SMS failed." };
    }
  }

  return { sent: false, provider: "none", error: "SMS gateway is not configured." };
}

let cachedTelegramBotUsername: string | null = null;

export function isTelegramConfigured(): boolean {
  return Boolean(process.env.TELEGRAM_BOT_TOKEN?.trim());
}

export async function getTelegramBotUsername(): Promise<string | null> {
  const envName = process.env.TELEGRAM_BOT_USERNAME?.trim().replace(/^@/, "");
  if (envName) {
    cachedTelegramBotUsername = envName;
    return envName;
  }
  if (cachedTelegramBotUsername) return cachedTelegramBotUsername;

  const token = process.env.TELEGRAM_BOT_TOKEN?.trim();
  if (!token) return null;

  try {
    const res = await fetchWithTimeout(
      `https://api.telegram.org/bot${encodeURIComponent(token)}/getMe`,
      { method: "GET" },
      5000
    );
    if (!res.ok) return null;
    const json: any = await res.json();
    const uname = json?.result?.username ? String(json.result.username).trim() : "";
    if (uname) {
      cachedTelegramBotUsername = uname;
      return uname;
    }
    return null;
  } catch {
    return null;
  }
}

export async function sendTelegramMessage(
  chatId: string,
  text: string,
  parseMode?: "HTML"
): Promise<{ sent: boolean; error?: string }> {
  const token = process.env.TELEGRAM_BOT_TOKEN?.trim();
  const cleanChatId = String(chatId || "").trim();
  if (!token) {
    return { sent: false, error: "TELEGRAM_BOT_TOKEN is not configured on the server." };
  }
  if (!cleanChatId) {
    return { sent: false, error: "Telegram chat ID is missing." };
  }

  try {
    const res = await fetchWithTimeout(
      `https://api.telegram.org/bot${encodeURIComponent(token)}/sendMessage`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          chat_id: cleanChatId,
          text,
          ...(parseMode ? { parse_mode: parseMode } : {}),
          disable_web_page_preview: true,
        }),
      },
      7000
    );
    const json: any = await res.json().catch(() => null);
    if (res.ok && json?.ok) {
      return { sent: true };
    }
    return {
      sent: false,
      error: json?.description || `Telegram API HTTP ${res.status}`,
    };
  } catch (err: any) {
    return { sent: false, error: err?.message || "Telegram API request failed." };
  }
}

export async function sendTelegramOtp(params: {
  chatId: string;
  userName: string;
  userRole: string;
  code: string;
  ipAddress?: string;
  location?: string;
}): Promise<{ sent: boolean; error?: string }> {
  const safeName = params.userName.replace(/[<>&]/g, "");
  const safeCode = params.code.replace(/[<>&]/g, "");
  const safeRole = params.userRole.replace(/[<>&]/g, "").toUpperCase();
  const safeLoc = (params.location || "Web Portal").replace(/[<>&]/g, "");
  const safeIp = (params.ipAddress || "Unknown IP").replace(/[<>&]/g, "");

  const msg = [
    `🔐 <b>Scholaris Two-Step Login Code</b>`,
    ``,
    `Hello <b>${safeName}</b> (${safeRole}),`,
    `Your 6-digit verification code is:`,
    ``,
    `<code>${safeCode}</code>`,
    ``,
    `⏳ Valid for <b>10 minutes</b> (tap code to copy)`,
    `📍 Request: ${safeLoc} (${safeIp})`,
    ``,
    `If you did not try to sign in, ignore this message and change your password.`,
  ].join("\n");

  return sendTelegramMessage(params.chatId, msg, "HTML");
}

export async function fetchTelegramRecentUpdates(): Promise<any[]> {
  const token = process.env.TELEGRAM_BOT_TOKEN?.trim();
  if (!token) return [];
  try {
    const url = `https://api.telegram.org/bot${encodeURIComponent(token)}/getUpdates?limit=50&timeout=0`;
    let res = await fetchWithTimeout(url, { method: "GET" }, 6000);

    // If a webhook was previously configured on the bot, Telegram returns 409 Conflict for getUpdates.
    // Remove the stale webhook (preserving pending updates) and retry getUpdates immediately.
    if (res.status === 409) {
      await fetchWithTimeout(
        `https://api.telegram.org/bot${encodeURIComponent(token)}/deleteWebhook?drop_pending_updates=false`,
        { method: "POST" },
        5000
      ).catch(() => {});
      res = await fetchWithTimeout(url, { method: "GET" }, 6000);
    }

    if (!res.ok) return [];
    const json: any = await res.json().catch(() => null);
    return Array.isArray(json?.result) ? json.result : [];
  } catch {
    return [];
  }
}

export {
  buildLoginAlertEmail,
  buildLogoutAlertEmail,
  buildForgotPasswordEmail,
  buildLoginTwoFactorEmail,
  buildAccountCreatedEmail,
  buildAccountDeletedEmail,
  buildDeletionRequestAdminEmail,
  buildPasswordChangedEmail,
  buildMobileChangedEmail,
  buildSecurityAlertEmail,
  buildAssignmentSubmittedEmail,
  buildApprovedMarksPublishedEmail,
  buildCourseOrAssignmentAnnouncementEmail,
  buildNewCourseAssignedFacultyEmail,
  buildFacultyPermissionEmail,
  wrapModernEmailLayout,
  escapeHtml,
  formatRoleLabel,
} from "./emailTemplates";
import { wrapModernEmailLayout, escapeHtml } from "./emailTemplates";

export function formatPortalTimestamp(timezone = "Asia/Kolkata", date = new Date()): string {
  try {
    return date.toLocaleString("en-IN", {
      timeZone: timezone,
      year: "numeric",
      month: "short",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hour12: true,
    });
  } catch {
    return date.toUTCString();
  }
}

export async function getRequestTelemetry(req: express.Request, requestedTimezone?: string) {
  const ipAddress = extractClientIp(req);
  const geo = await lookupIpLocation(req, ipAddress);
  const timezone = requestedTimezone || geo.timezone || "Asia/Kolkata";
  const userAgent = String(req.headers["user-agent"] || "Web Browser");
  const timestamp = formatPortalTimestamp(timezone);
  return {
    ipAddress,
    location: geo.location,
    timezone,
    userAgent,
    timestamp,
  };
}

export function buildDeletionDecisionStudentEmail(params: {
  studentName: string;
  studentEmail: string;
  decision: "approved" | "rejected";
  reviewedByName: string;
}) {
  const isApproved = params.decision === "approved";
  const tone = isApproved ? "emerald" : "rose";
  const subject = isApproved
    ? "Scholaris: Account deletion request approved"
    : "Scholaris: Account deletion request declined";

  const bodyHtml = `
    <p style="margin:0 0 12px 0;font-size:14.5px;line-height:1.6;">
      Hello <strong>${escapeHtml(params.studentName)}</strong>,
    </p>
    <p style="margin:0 0 16px 0;font-size:14px;line-height:1.6;color:#334155;">
      Your account deletion request on <strong>${escapeHtml(SITE_NAME)}</strong> has been
      <strong style="color:${isApproved ? "#047857" : "#be123c"};">${isApproved ? "APPROVED" : "DECLINED"}</strong>
      by <strong>${escapeHtml(params.reviewedByName)}</strong>.
    </p>
    <div style="background-color:${isApproved ? "#ecfdf5" : "#fff1f2"};border-left:3px solid ${isApproved ? "#10b981" : "#f43f5e"};padding:12px 14px;border-radius:6px;margin-bottom:18px;font-size:13px;color:${isApproved ? "#065f46" : "#9f1239"};line-height:1.55;">
      ${isApproved
      ? "You can now open Settings -> Data Privacy & Account Erasure in Scholaris to confirm and finalize your account deletion."
      : "Your account remains active. Please contact your institutional administrator if you have questions."
    }
    </div>
  `;

  const html = wrapModernEmailLayout({
    title: isApproved ? "Deletion Request Approved" : "Deletion Request Declined",
    subtitle: "Administrator decision notice",
    categoryLabel: "Account Review",
    role: "student",
    tone,
    preheader: `Your Scholaris deletion request was ${isApproved ? "approved" : "declined"}.`,
    bodyHtml,
  });

  const text =
    `Hello ${params.studentName},\n\n` +
    `Your account deletion request on ${SITE_NAME} was ${isApproved ? "APPROVED" : "DECLINED"} by ${params.reviewedByName}.\n` +
    (isApproved
      ? "You may now finalize account deletion in Settings inside Scholaris."
      : "Your account remains active.");

  return { subject, html, text };
}
