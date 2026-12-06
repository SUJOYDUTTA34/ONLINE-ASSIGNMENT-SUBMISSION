import express from "express";
import nodemailer from "nodemailer";

const SITE_NAME = process.env.SITE_NAME || "Scholaris — Online Assignment Portal";
const SITE_URL =
  process.env.SITE_URL || "https://online-assignment-submission.sujoydutta830.workers.dev";

export function isSmtpConfigured(): boolean {
  return Boolean(process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS);
}

function createTransporter() {
  const port = Number(process.env.SMTP_PORT) || 587;
  return nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port,
    secure: port === 465,
    auth: {
      user: process.env.SMTP_USER,
      pass: process.env.SMTP_PASS,
    },
  });
}

export async function sendHtmlEmail(options: {
  to: string;
  subject: string;
  text: string;
  html: string;
}): Promise<{ sent: boolean; error?: string }> {
  if (!isSmtpConfigured()) {
    return { sent: false, error: "SMTP credentials not configured in environment." };
  }

  try {
    const transporter = createTransporter();
    await transporter.sendMail({
      from: process.env.SMTP_FROM || `"${SITE_NAME}" <${process.env.SMTP_USER}>`,
      to: options.to,
      subject: options.subject,
      text: options.text,
      html: options.html,
    });
    return { sent: true };
  } catch (err: any) {
    console.error("[EmailService] Send error:", err?.message || err);
    return { sent: false, error: err?.message || "Failed to send email." };
  }
}

/**
 * Extracts the real client IP behind Render / Cloudflare reverse proxies.
 */
export function extractClientIp(req: express.Request): string {
  const cfIp = req.headers["cf-connecting-ip"];
  if (typeof cfIp === "string" && cfIp.trim()) return cfIp.trim();

  const forwarded = req.headers["x-forwarded-for"];
  if (typeof forwarded === "string" && forwarded.trim()) {
    return forwarded.split(",")[0].trim();
  }
  if (Array.isArray(forwarded) && forwarded.length > 0) {
    return forwarded[0].split(",")[0].trim();
  }

  return (req.ip || req.socket?.remoteAddress || "127.0.0.1").replace(/^::ffff:/, "");
}

function isPrivateIp(ip: string): boolean {
  return (
    ip === "127.0.0.1" ||
    ip === "::1" ||
    ip === "localhost" ||
    ip.startsWith("10.") ||
    ip.startsWith("192.168.") ||
    /^172\.(1[6-9]|2\d|3[0-1])\./.test(ip)
  );
}

/**
 * Looks up approximate geographic location for a public IP address with a short timeout.
 */
export async function lookupIpLocation(
  req: express.Request,
  ip: string
): Promise<{ location: string; timezone?: string }> {
  const cfCity = typeof req.headers["cf-ipcity"] === "string" ? req.headers["cf-ipcity"] : "";
  const cfRegion = typeof req.headers["cf-region"] === "string" ? req.headers["cf-region"] : "";
  const cfCountry = typeof req.headers["cf-ipcountry"] === "string" ? req.headers["cf-ipcountry"] : "";

  if (cfCity || cfCountry) {
    const parts = [cfCity, cfRegion, cfCountry].filter(Boolean);
    return { location: parts.join(", ") };
  }

  if (isPrivateIp(ip)) {
    return { location: "Local Network / Development" };
  }

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 2000);
    const res = await fetch(`https://ipwho.is/${encodeURIComponent(ip)}`, {
      signal: controller.signal,
    });
    clearTimeout(timer);

    if (res.ok) {
      const data: any = await res.json();
      if (data?.success !== false) {
        const parts = [data.city, data.region, data.country].filter(Boolean);
        return {
          location: parts.length > 0 ? parts.join(", ") : "Unknown Location",
          timezone: data.timezone?.id || undefined,
        };
      }
    }
  } catch {
    // Non-fatal: fall back gracefully
  }

  return { location: "Unknown Location" };
}

function escapeHtml(str: string): string {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function formatRoleLabel(role: string): string {
  if (role === "admin") return "Administrator";
  if (role === "faculty") return "Faculty / Teacher";
  return "Student";
}

function wrapEmailLayout(title: string, subtitle: string, bodyHtml: string): string {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(title)}</title>
</head>
<body style="margin:0;padding:0;background-color:#f1f5f9;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#0f172a;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#f1f5f9;padding:32px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:580px;background-color:#ffffff;border-radius:18px;overflow:hidden;border:1px solid #e2e8f0;box-shadow:0 10px 25px rgba(15,23,42,0.06);">
          <tr>
            <td style="background:linear-gradient(135deg,#0f172a 0%,#1e3a8a 100%);padding:28px 32px;text-align:left;">
              <div style="font-size:12px;font-weight:700;letter-spacing:1.4px;text-transform:uppercase;color:#93c5fd;margin-bottom:6px;">
                ${escapeHtml(SITE_NAME)}
              </div>
              <h1 style="margin:0;font-size:22px;line-height:1.3;font-weight:700;color:#ffffff;">
                ${escapeHtml(title)}
              </h1>
              <p style="margin:6px 0 0 0;font-size:13px;color:#cbd5e1;">
                ${escapeHtml(subtitle)}
              </p>
            </td>
          </tr>
          <tr>
            <td style="padding:28px 32px;">
              ${bodyHtml}
            </td>
          </tr>
          <tr>
            <td style="background-color:#f8fafc;padding:20px 32px;border-top:1px solid #e2e8f0;text-align:center;">
              <p style="margin:0 0 6px 0;font-size:12px;color:#64748b;">
                Sent automatically by <strong>${escapeHtml(SITE_NAME)}</strong>
              </p>
              <p style="margin:0;font-size:11px;color:#94a3b8;">
                <a href="${escapeHtml(SITE_URL)}" style="color:#2563eb;text-decoration:none;">${escapeHtml(SITE_URL)}</a>
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

export function buildLoginAlertEmail(params: {
  userName: string;
  userEmail: string;
  userRole: string;
  ipAddress: string;
  location: string;
  loginTime: string;
  timezone: string;
  userAgent: string;
}) {
  const roleLabel = formatRoleLabel(params.userRole);
  const subject = `[${SITE_NAME}] New Login Alert — ${params.loginTime}`;

  const bodyHtml = `
    <p style="margin:0 0 14px 0;font-size:15px;line-height:1.6;">
      Hello <strong>${escapeHtml(params.userName)}</strong>,
    </p>
    <p style="margin:0 0 20px 0;font-size:14px;line-height:1.6;color:#334155;">
      A new sign-in was just detected on your <strong>${escapeHtml(roleLabel)}</strong> account
      (<strong>${escapeHtml(params.userEmail)}</strong>) at <strong>${escapeHtml(SITE_NAME)}</strong>.
    </p>

    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#f8fafc;border:1px solid #e2e8f0;border-radius:12px;margin-bottom:22px;">
      <tr>
        <td style="padding:14px 18px;border-bottom:1px solid #e2e8f0;">
          <div style="font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:0.8px;color:#64748b;">Login Time</div>
          <div style="font-size:14px;font-weight:600;color:#0f172a;margin-top:3px;">${escapeHtml(params.loginTime)} (${escapeHtml(params.timezone)})</div>
        </td>
      </tr>
      <tr>
        <td style="padding:14px 18px;border-bottom:1px solid #e2e8f0;">
          <div style="font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:0.8px;color:#64748b;">Location</div>
          <div style="font-size:14px;font-weight:600;color:#0f172a;margin-top:3px;">${escapeHtml(params.location)}</div>
        </td>
      </tr>
      <tr>
        <td style="padding:14px 18px;border-bottom:1px solid #e2e8f0;">
          <div style="font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:0.8px;color:#64748b;">IP Address</div>
          <div style="font-size:14px;font-family:monospace;font-weight:600;color:#1d4ed8;margin-top:3px;">${escapeHtml(params.ipAddress)}</div>
        </td>
      </tr>
      <tr>
        <td style="padding:14px 18px;">
          <div style="font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:0.8px;color:#64748b;">Device / Browser</div>
          <div style="font-size:12px;color:#475569;margin-top:3px;word-break:break-word;">${escapeHtml(params.userAgent || "Web Browser")}</div>
        </td>
      </tr>
    </table>

    <div style="background-color:#eff6ff;border-left:4px solid #2563eb;padding:12px 16px;border-radius:8px;margin-bottom:22px;font-size:13px;color:#1e40af;line-height:1.5;">
      If this was you, no action is needed. If you do not recognize this sign-in, please reset your password immediately.
    </div>

    <div style="text-align:center;">
      <a href="${escapeHtml(SITE_URL)}" style="display:inline-block;background-color:#1d4ed8;color:#ffffff;font-size:13px;font-weight:700;text-decoration:none;padding:12px 26px;border-radius:10px;">
        Open ${escapeHtml(SITE_NAME)}
      </a>
    </div>
  `;

  const html = wrapEmailLayout(
    "Security Login Notification",
    `Account Activity Notice (${roleLabel})`,
    bodyHtml
  );

  const text =
    `Hello ${params.userName},\n\n` +
    `New login detected on ${SITE_NAME} (${roleLabel}).\n` +
    `Time: ${params.loginTime} (${params.timezone})\n` +
    `Location: ${params.location}\n` +
    `IP Address: ${params.ipAddress}\n` +
    `Device: ${params.userAgent}\n\n` +
    `If this wasn't you, reset your password immediately at ${SITE_URL}.`;

  return { subject, html, text };
}

export function buildForgotPasswordEmail(params: {
  userName: string;
  userEmail: string;
  userRole: string;
  code: string;
  expiresInMinutes?: number;
}) {
  const roleLabel = formatRoleLabel(params.userRole);
  const mins = params.expiresInMinutes || 15;
  const subject = `[${SITE_NAME}] Password Reset Verification Code: ${params.code}`;

  const bodyHtml = `
    <p style="margin:0 0 14px 0;font-size:15px;line-height:1.6;">
      Hello <strong>${escapeHtml(params.userName)}</strong>,
    </p>
    <p style="margin:0 0 20px 0;font-size:14px;line-height:1.6;color:#334155;">
      We received a password reset request for your <strong>${escapeHtml(roleLabel)}</strong> account
      (<strong>${escapeHtml(params.userEmail)}</strong>) on <strong>${escapeHtml(SITE_NAME)}</strong>.
    </p>

    <div style="background-color:#f8fafc;border:2px dashed #93c5fd;border-radius:14px;padding:24px;text-align:center;margin-bottom:22px;">
      <div style="font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:1.2px;color:#64748b;margin-bottom:8px;">
        Your 6-Digit Verification Code
      </div>
      <div style="font-size:34px;font-weight:800;letter-spacing:8px;font-family:monospace;color:#1d4ed8;">
        ${escapeHtml(params.code)}
      </div>
      <div style="font-size:12px;color:#64748b;margin-top:10px;">
        Valid for <strong>${mins} minutes</strong> &bull; Single-use only
      </div>
    </div>

    <div style="background-color:#fffbeb;border-left:4px solid #f59e0b;padding:12px 16px;border-radius:8px;margin-bottom:22px;font-size:13px;color:#92400e;line-height:1.5;">
      Never share this verification code with anyone. If you did not request a password reset, you can safely ignore this email.
    </div>

    <div style="text-align:center;">
      <a href="${escapeHtml(SITE_URL)}" style="display:inline-block;background-color:#0f172a;color:#ffffff;font-size:13px;font-weight:700;text-decoration:none;padding:12px 26px;border-radius:10px;">
        Return to ${escapeHtml(SITE_NAME)}
      </a>
    </div>
  `;

  const html = wrapEmailLayout(
    "Password Reset Verification",
    `Account Recovery Request (${roleLabel})`,
    bodyHtml
  );

  const text =
    `Hello ${params.userName},\n\n` +
    `Your password reset verification code for ${SITE_NAME} (${roleLabel}) is: ${params.code}\n` +
    `This code is valid for ${mins} minutes and can only be used once.\n\n` +
    `If you did not request this, please ignore this email.`;

  return { subject, html, text };
}
