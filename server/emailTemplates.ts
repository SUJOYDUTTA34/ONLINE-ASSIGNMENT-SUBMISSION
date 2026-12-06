/**
 * Scholaris — Modern 2026 HTML Email Template System
 * Table-based, inline-CSS responsive templates compatible with Gmail, Outlook,
 * Apple Mail, and mobile email clients across Light & Dark reader modes.
 */

export type EmailRole = "student" | "faculty" | "admin";
export type ThemeTone = "indigo" | "emerald" | "amber" | "rose" | "cyan" | "slate";

export interface TelemetryContext {
  ipAddress?: string;
  location?: string;
  userAgent?: string;
  timestamp?: string;
  timezone?: string;
}

export interface RenderedEmail {
  subject: string;
  html: string;
  text: string;
  category: string;
  tone: ThemeTone;
}

const DEFAULT_SITE_NAME = process.env.SITE_NAME || "Scholaris — Online Assignment Portal";
const SUBJECT_BRAND = "Scholaris Portal";
const DEFAULT_SITE_URL =
  process.env.SITE_URL || "https://online-assignment-submission.sujoydutta830.workers.dev";

const TONE_PALETTE: Record<
  ThemeTone,
  {
    accentGradient: string;
    headerBg: string;
    badgeBg: string;
    badgeText: string;
    buttonBg: string;
    calloutBg: string;
    calloutBorder: string;
    calloutText: string;
    highlightColor: string;
  }
> = {
  indigo: {
    accentGradient: "linear-gradient(90deg,#4f46e5 0%,#2563eb 50%,#0ea5e9 100%)",
    headerBg: "linear-gradient(135deg,#0f172a 0%,#1e1b4b 55%,#1d4ed8 100%)",
    badgeBg: "rgba(129,140,248,0.22)",
    badgeText: "#c7d2fe",
    buttonBg: "#2563eb",
    calloutBg: "#eff6ff",
    calloutBorder: "#3b82f6",
    calloutText: "#1e3a8a",
    highlightColor: "#1d4ed8",
  },
  emerald: {
    accentGradient: "linear-gradient(90deg,#059669 0%,#10b981 55%,#14b8a6 100%)",
    headerBg: "linear-gradient(135deg,#064e3b 0%,#065f46 55%,#047857 100%)",
    badgeBg: "rgba(52,211,153,0.22)",
    badgeText: "#a7f3d0",
    buttonBg: "#059669",
    calloutBg: "#ecfdf5",
    calloutBorder: "#10b981",
    calloutText: "#065f46",
    highlightColor: "#047857",
  },
  amber: {
    accentGradient: "linear-gradient(90deg,#d97706 0%,#f59e0b 55%,#fb923c 100%)",
    headerBg: "linear-gradient(135deg,#1e293b 0%,#78350f 65%,#b45309 100%)",
    badgeBg: "rgba(251,191,36,0.22)",
    badgeText: "#fde68a",
    buttonBg: "#d97706",
    calloutBg: "#fffbeb",
    calloutBorder: "#f59e0b",
    calloutText: "#92400e",
    highlightColor: "#b45309",
  },
  rose: {
    accentGradient: "linear-gradient(90deg,#be123c 0%,#e11d48 55%,#f43f5e 100%)",
    headerBg: "linear-gradient(135deg,#1e1b2e 0%,#881337 60%,#be123c 100%)",
    badgeBg: "rgba(251,113,133,0.22)",
    badgeText: "#fecdd3",
    buttonBg: "#e11d48",
    calloutBg: "#fff1f2",
    calloutBorder: "#f43f5e",
    calloutText: "#9f1239",
    highlightColor: "#be123c",
  },
  cyan: {
    accentGradient: "linear-gradient(90deg,#0284c7 0%,#06b6d4 55%,#22d3ee 100%)",
    headerBg: "linear-gradient(135deg,#0f172a 0%,#164e63 60%,#0e7490 100%)",
    badgeBg: "rgba(34,211,238,0.20)",
    badgeText: "#a5f3fc",
    buttonBg: "#0284c7",
    calloutBg: "#ecfeff",
    calloutBorder: "#06b6d4",
    calloutText: "#155e75",
    highlightColor: "#0369a1",
  },
  slate: {
    accentGradient: "linear-gradient(90deg,#334155 0%,#475569 50%,#64748b 100%)",
    headerBg: "linear-gradient(135deg,#0f172a 0%,#1e293b 65%,#334155 100%)",
    badgeBg: "rgba(148,163,184,0.22)",
    badgeText: "#e2e8f0",
    buttonBg: "#0f172a",
    calloutBg: "#f8fafc",
    calloutBorder: "#64748b",
    calloutText: "#334155",
    highlightColor: "#0f172a",
  },
};

export function escapeHtml(str: string | number | undefined | null): string {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function formatRoleLabel(role: string): string {
  const normalized = String(role || "").toLowerCase();
  if (normalized === "admin") return "Administrator";
  if (normalized === "faculty" || normalized === "teacher") return "Faculty / Teacher";
  return "Student";
}

function getRolePillColors(role: string): { bg: string; border: string; color: string } {
  const normalized = String(role || "").toLowerCase();
  if (normalized === "admin") {
    return { bg: "rgba(244,63,94,0.18)", border: "rgba(253,164,175,0.45)", color: "#ffe4e6" };
  }
  if (normalized === "faculty" || normalized === "teacher") {
    return { bg: "rgba(56,189,248,0.18)", border: "rgba(125,211,252,0.45)", color: "#e0f2fe" };
  }
  return { bg: "rgba(52,211,153,0.18)", border: "rgba(110,231,183,0.45)", color: "#d1fae5" };
}

function renderKeyValueCard(
  rows: Array<{ label: string; value: string; mono?: boolean; highlight?: boolean }>,
  tone: ThemeTone
): string {
  const palette = TONE_PALETTE[tone];
  const rowHtml = rows
    .map((r, idx) => {
      const isLast = idx === rows.length - 1;
      const borderStyle = isLast ? "" : "border-bottom:1px solid #e2e8f0;";
      const fontStyle = r.mono ? "font-family:'SFMono-Regular',Consolas,Monaco,monospace;" : "";
      const colorStyle = r.highlight ? `color:${palette.highlightColor};font-weight:700;` : "color:#0f172a;font-weight:600;";
      return `
        <tr>
          <td style="padding:12px 18px;${borderStyle}vertical-align:top;">
            <table role="presentation" width="100%" cellspacing="0" cellpadding="0">
              <tr>
                <td style="width:38%;font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:0.7px;color:#64748b;padding-right:10px;">
                  ${escapeHtml(r.label)}
                </td>
                <td style="width:62%;font-size:13.5px;line-height:1.45;${fontStyle}${colorStyle}word-break:break-word;text-align:right;">
                  ${escapeHtml(r.value)}
                </td>
              </tr>
            </table>
          </td>
        </tr>`;
    })
    .join("");

  return `
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#f8fafc;border:1px solid #e2e8f0;border-radius:14px;overflow:hidden;margin:0 0 20px 0;">
      ${rowHtml}
    </table>`;
}

function renderTelemetryBlock(role: string, telemetry?: TelemetryContext, tone: ThemeTone = "indigo"): string {
  const rows: Array<{ label: string; value: string; mono?: boolean; highlight?: boolean }> = [
    { label: "Signed-In As (Role)", value: formatRoleLabel(role), highlight: true },
    { label: "IP Address", value: telemetry?.ipAddress || "Unavailable", mono: true, highlight: true },
    { label: "Approx. Location", value: telemetry?.location || "Unknown Location" },
    { label: "Device / Browser", value: telemetry?.userAgent || "Web Browser" },
    {
      label: "Date & Time",
      value: `${telemetry?.timestamp || new Date().toISOString()}${telemetry?.timezone ? ` (${telemetry.timezone})` : ""}`,
    },
  ];
  return renderKeyValueCard(rows, tone);
}

function renderCallout(text: string, tone: ThemeTone): string {
  const p = TONE_PALETTE[tone];
  return `
    <div style="background-color:${p.calloutBg};border-left:4px solid ${p.calloutBorder};padding:13px 16px;border-radius:10px;margin:0 0 22px 0;font-size:13px;line-height:1.55;color:${p.calloutText};">
      ${escapeHtml(text)}
    </div>`;
}

function renderPrimaryButton(label: string, href: string, tone: ThemeTone): string {
  const p = TONE_PALETTE[tone];
  return `
    <div style="text-align:center;margin:8px 0 4px 0;">
      <a href="${escapeHtml(href)}" style="display:inline-block;background-color:${p.buttonBg};color:#ffffff;font-size:13.5px;font-weight:700;letter-spacing:0.2px;text-decoration:none;padding:13px 28px;border-radius:12px;box-shadow:0 4px 14px rgba(15,23,42,0.14);">
        ${escapeHtml(label)} &rarr;
      </a>
    </div>`;
}

export function wrapModernEmailLayout(options: {
  title: string;
  subtitle: string;
  categoryLabel: string;
  role?: string;
  tone?: ThemeTone;
  bodyHtml: string;
  siteName?: string;
  siteUrl?: string;
}): string {
  const tone = options.tone || "indigo";
  const p = TONE_PALETTE[tone];
  const siteName = options.siteName || DEFAULT_SITE_NAME;
  const siteUrl = options.siteUrl || DEFAULT_SITE_URL;
  const roleColors = options.role ? getRolePillColors(options.role) : null;

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <meta name="x-apple-disable-message-reformatting" />
  <title>${escapeHtml(options.title)}</title>
</head>
<body style="margin:0;padding:0;background-color:#f1f5f9;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#0f172a;-webkit-font-smoothing:antialiased;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#f1f5f9;padding:28px 14px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:600px;background-color:#ffffff;border-radius:20px;overflow:hidden;border:1px solid #e2e8f0;box-shadow:0 14px 34px rgba(15,23,42,0.08);">
          <!-- Hero Header -->
          <tr>
            <td style="background:${p.headerBg};border-top:5px solid ${p.buttonBg};padding:26px 30px 24px 30px;">
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin-bottom:14px;">
                <tr>
                  <td style="vertical-align:middle;">
                    <span style="display:inline-block;background-color:rgba(255,255,255,0.14);border:1px solid rgba(255,255,255,0.22);color:#ffffff;font-size:11px;font-weight:800;letter-spacing:1.2px;text-transform:uppercase;padding:4px 10px;border-radius:999px;">
                      ${escapeHtml(options.categoryLabel)}
                    </span>
                  </td>
                  <td align="right" style="vertical-align:middle;">
                    ${
                      roleColors && options.role
                        ? `<span style="display:inline-block;background-color:${roleColors.bg};border:1px solid ${roleColors.border};color:${roleColors.color};font-size:11px;font-weight:700;letter-spacing:0.6px;text-transform:uppercase;padding:4px 10px;border-radius:999px;">
                            Role: ${escapeHtml(formatRoleLabel(options.role))}
                          </span>`
                        : ""
                    }
                  </td>
                </tr>
              </table>

              <div style="font-size:11px;font-weight:700;letter-spacing:1.3px;text-transform:uppercase;color:${p.badgeText};margin-bottom:5px;">
                ${escapeHtml(siteName)}
              </div>
              <h1 style="margin:0;font-size:22px;line-height:1.3;font-weight:800;color:#ffffff;letter-spacing:-0.2px;">
                ${escapeHtml(options.title)}
              </h1>
              <p style="margin:6px 0 0 0;font-size:13px;line-height:1.45;color:#cbd5e1;">
                ${escapeHtml(options.subtitle)}
              </p>
            </td>
          </tr>

          <!-- Main Body -->
          <tr>
            <td style="padding:28px 30px 26px 30px;background-color:#ffffff;">
              ${options.bodyHtml}
            </td>
          </tr>

          <!-- Footer -->
          <tr>
            <td style="background-color:#f8fafc;padding:18px 30px;border-top:1px solid #e2e8f0;text-align:center;">
              <p style="margin:0 0 5px 0;font-size:12px;font-weight:600;color:#475569;">
                ${escapeHtml(siteName)} &bull; Academic Portal Notification
              </p>
              <p style="margin:0;font-size:11px;color:#94a3b8;">
                <a href="${escapeHtml(siteUrl)}" style="color:#2563eb;text-decoration:none;font-weight:600;">Visit Scholaris Academic Portal</a>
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

/* ============================================================================
 * 1. LOGIN ALERT (Student / Teacher / Admin) — includes Role + IP + Device
 * ============================================================================ */
export function buildLoginAlertEmail(params: {
  userName: string;
  userEmail: string;
  userRole: EmailRole | string;
  institutionalId?: string;
  ipAddress: string;
  location: string;
  loginTime: string;
  timezone: string;
  userAgent: string;
}): RenderedEmail {
  const roleLabel = formatRoleLabel(params.userRole);
  const subject = `${SUBJECT_BRAND}: Sign-in activity (${roleLabel}) — ${params.loginTime}`;

  const bodyHtml = `
    <p style="margin:0 0 12px 0;font-size:15px;line-height:1.6;">
      Hello <strong>${escapeHtml(params.userName)}</strong>,
    </p>
    <p style="margin:0 0 18px 0;font-size:14px;line-height:1.6;color:#334155;">
      A successful sign-in was recorded for your <strong>${escapeHtml(roleLabel)}</strong> account
      (<strong>${escapeHtml(params.userEmail)}</strong>${params.institutionalId ? ` &bull; ID: <code>${escapeHtml(params.institutionalId)}</code>` : ""}).
    </p>
    ${renderTelemetryBlock(
      params.userRole,
      {
        ipAddress: params.ipAddress,
        location: params.location,
        userAgent: params.userAgent,
        timestamp: params.loginTime,
        timezone: params.timezone,
      },
      "indigo"
    )}
    ${renderCallout(
      "If this login was made by you, no further action is needed. If you do not recognize this IP address or device, please reset your password immediately and contact the Administrator.",
      "indigo"
    )}
    ${renderPrimaryButton("Open Portal Dashboard", DEFAULT_SITE_URL, "indigo")}
  `;

  const html = wrapModernEmailLayout({
    title: "New Account Sign-In Detected",
    subtitle: `Authenticated session started as ${roleLabel}`,
    categoryLabel: "Login Security",
    role: params.userRole,
    tone: "indigo",
    bodyHtml,
  });

  const text =
    `Hello ${params.userName},\n\n` +
    `New sign-in detected on ${DEFAULT_SITE_NAME}.\n` +
    `Signed-in Role: ${roleLabel}\n` +
    `Email: ${params.userEmail}\n` +
    (params.institutionalId ? `ID: ${params.institutionalId}\n` : "") +
    `IP Address: ${params.ipAddress}\n` +
    `Location: ${params.location}\n` +
    `Device: ${params.userAgent}\n` +
    `Time: ${params.loginTime} (${params.timezone})\n\n` +
    `If this was not you, please reset your password in the portal immediately.`;

  return { subject, html, text, category: "Login Security", tone: "indigo" };
}

/* ============================================================================
 * 2. LOGOUT NOTIFICATION (Student / Teacher / Admin) — Role + IP + Session
 * ============================================================================ */
export function buildLogoutAlertEmail(params: {
  userName: string;
  userEmail: string;
  userRole: EmailRole | string;
  institutionalId?: string;
  ipAddress: string;
  location: string;
  logoutTime: string;
  timezone: string;
  userAgent: string;
  sessionDuration?: string;
}): RenderedEmail {
  const roleLabel = formatRoleLabel(params.userRole);
  const subject = `${SUBJECT_BRAND}: Signed out confirmation (${roleLabel}) — ${params.logoutTime}`;

  const extraRows: Array<{ label: string; value: string; mono?: boolean; highlight?: boolean }> = [
    { label: "Signed-Out Role", value: roleLabel, highlight: true },
    ...(params.sessionDuration ? [{ label: "Session Duration", value: params.sessionDuration }] : []),
    { label: "IP Address", value: params.ipAddress || "Unavailable", mono: true, highlight: true },
    { label: "Location", value: params.location || "Unknown Location" },
    { label: "Device / Browser", value: params.userAgent || "Web Browser" },
    { label: "Logout Time", value: `${params.logoutTime} (${params.timezone})` },
  ];

  const bodyHtml = `
    <p style="margin:0 0 12px 0;font-size:15px;line-height:1.6;">
      Hello <strong>${escapeHtml(params.userName)}</strong>,
    </p>
    <p style="margin:0 0 18px 0;font-size:14px;line-height:1.6;color:#334155;">
      You have securely signed out from your <strong>${escapeHtml(roleLabel)}</strong> session
      (<strong>${escapeHtml(params.userEmail)}</strong>). Your active portal token has been closed.
    </p>
    ${renderKeyValueCard(extraRows, "slate")}
    ${renderCallout(
      "Your session status is now marked Logged Out in the security log. For shared computers, we also recommend closing your browser window.",
      "slate"
    )}
    ${renderPrimaryButton("Sign In Again", DEFAULT_SITE_URL, "slate")}
  `;

  const html = wrapModernEmailLayout({
    title: "Session Signed Out Securely",
    subtitle: `${roleLabel} session closed and logged`,
    categoryLabel: "Logout Notice",
    role: params.userRole,
    tone: "slate",
    bodyHtml,
  });

  const text =
    `Hello ${params.userName},\n\n` +
    `You signed out from ${DEFAULT_SITE_NAME} as ${roleLabel}.\n` +
    (params.sessionDuration ? `Session Duration: ${params.sessionDuration}\n` : "") +
    `IP Address: ${params.ipAddress}\nLocation: ${params.location}\nTime: ${params.logoutTime} (${params.timezone})`;

  return { subject, html, text, category: "Logout Notice", tone: "slate" };
}

/* ============================================================================
 * 3. NEW ACCOUNT / STUDENT / TEACHER WELCOME EMAIL
 * ============================================================================ */
export function buildAccountCreatedEmail(params: {
  userName: string;
  userEmail: string;
  userRole: EmailRole | string;
  identifier?: string;
  departmentName?: string;
  ipAddress?: string;
  location?: string;
}): RenderedEmail {
  const roleLabel = formatRoleLabel(params.userRole);
  const subject = `${SUBJECT_BRAND}: Welcome ${params.userName} (${roleLabel} Account)`;

  const rows: Array<{ label: string; value: string; mono?: boolean; highlight?: boolean }> = [
    { label: "Account Role", value: roleLabel, highlight: true },
    { label: "Registered Email", value: params.userEmail },
    ...(params.identifier ? [{ label: "Institutional / Student ID", value: params.identifier, mono: true, highlight: true }] : []),
    { label: "Department", value: params.departmentName || "Computer Science Department" },
    ...(params.ipAddress ? [{ label: "Registration IP", value: params.ipAddress, mono: true }] : []),
    ...(params.location ? [{ label: "Location", value: params.location }] : []),
  ];

  const bodyHtml = `
    <p style="margin:0 0 12px 0;font-size:15px;line-height:1.6;">
      Welcome, <strong>${escapeHtml(params.userName)}</strong>!
    </p>
    <p style="margin:0 0 18px 0;font-size:14px;line-height:1.6;color:#334155;">
      Your new <strong>${escapeHtml(roleLabel)}</strong> account on <strong>${escapeHtml(DEFAULT_SITE_NAME)}</strong> is now active and ready for academic use.
    </p>
    ${renderKeyValueCard(rows, "emerald")}
    ${renderPrimaryButton("Access Your Workspace", DEFAULT_SITE_URL, "emerald")}
  `;

  const html = wrapModernEmailLayout({
    title: "Welcome to Scholaris Portal",
    subtitle: `New ${roleLabel} account provisioned`,
    categoryLabel: "Onboarding",
    role: params.userRole,
    tone: "emerald",
    bodyHtml,
  });

  const text =
    `Welcome ${params.userName}!\n\nYour ${roleLabel} account on ${DEFAULT_SITE_NAME} is active.\n` +
    `Email: ${params.userEmail}\n` +
    (params.identifier ? `ID: ${params.identifier}\n` : "") +
    `Department: ${params.departmentName || "Computer Science Department"}\n` +
    (params.ipAddress ? `IP: ${params.ipAddress}\n` : "") +
    `Login: ${DEFAULT_SITE_URL}`;

  return { subject, html, text, category: "Onboarding", tone: "emerald" };
}

/* ============================================================================
 * 4. PASSWORD RESET (OTP) — Student / Faculty
 * ============================================================================ */
export function buildForgotPasswordEmail(params: {
  userName: string;
  userEmail: string;
  userRole: EmailRole | string;
  code: string;
  expiresInMinutes?: number;
  ipAddress?: string;
  location?: string;
}): RenderedEmail {
  const roleLabel = formatRoleLabel(params.userRole);
  const mins = params.expiresInMinutes || 15;
  const subject = `${SUBJECT_BRAND}: Password verification code — ${params.code}`;

  const bodyHtml = `
    <p style="margin:0 0 12px 0;font-size:15px;line-height:1.6;">
      Hello <strong>${escapeHtml(params.userName)}</strong>,
    </p>
    <p style="margin:0 0 18px 0;font-size:14px;line-height:1.6;color:#334155;">
      Use the one-time verification code below to reset the password for your <strong>${escapeHtml(roleLabel)}</strong> account (<strong>${escapeHtml(params.userEmail)}</strong>).
    </p>

    <div style="background:linear-gradient(180deg,#f8fafc 0%,#eff6ff 100%);border:2px dashed #60a5fa;border-radius:16px;padding:24px;text-align:center;margin:0 0 20px 0;">
      <div style="font-size:11px;font-weight:800;text-transform:uppercase;letter-spacing:1.3px;color:#475569;margin-bottom:8px;">
        6-Digit Verification Code
      </div>
      <div style="font-size:36px;font-weight:900;letter-spacing:9px;font-family:'SFMono-Regular',Consolas,monospace;color:#1d4ed8;">
        ${escapeHtml(params.code)}
      </div>
      <div style="font-size:12px;color:#64748b;margin-top:10px;">
        Expires in <strong>${mins} minutes</strong> &bull; Single-use only
      </div>
    </div>

    ${
      params.ipAddress
        ? renderKeyValueCard(
            [
              { label: "Request IP Address", value: params.ipAddress, mono: true, highlight: true },
              { label: "Location", value: params.location || "Unknown Location" },
            ],
            "amber"
          )
        : ""
    }

    ${renderCallout(
      "Never share this code with anyone, including staff or administrators. If you did not request a password reset, ignore this message or notify your admin.",
      "amber"
    )}
  `;

  const html = wrapModernEmailLayout({
    title: "Password Reset Verification",
    subtitle: `Account recovery code for ${roleLabel}`,
    categoryLabel: "Password Reset",
    role: params.userRole,
    tone: "amber",
    bodyHtml,
  });

  const text =
    `Hello ${params.userName},\n\n` +
    `Your password reset code for ${DEFAULT_SITE_NAME} (${roleLabel}) is: ${params.code}\n` +
    `Valid for ${mins} minutes.\n` +
    (params.ipAddress ? `Request IP: ${params.ipAddress} (${params.location || "Unknown"})\n` : "");

  return { subject, html, text, category: "Password Reset", tone: "amber" };
}

/* ============================================================================
 * 5. PASSWORD CHANGED CONFIRMATION — Teacher / Student / Admin
 * ============================================================================ */
export function buildPasswordChangedEmail(params: {
  userName: string;
  userEmail: string;
  userRole: EmailRole | string;
  telemetry: TelemetryContext;
}): RenderedEmail {
  const roleLabel = formatRoleLabel(params.userRole);
  const subject = `${SUBJECT_BRAND}: Password updated (${roleLabel})`;

  const bodyHtml = `
    <p style="margin:0 0 12px 0;font-size:15px;line-height:1.6;">
      Hello <strong>${escapeHtml(params.userName)}</strong>,
    </p>
    <p style="margin:0 0 18px 0;font-size:14px;line-height:1.6;color:#334155;">
      The password for your <strong>${escapeHtml(roleLabel)}</strong> account (<strong>${escapeHtml(params.userEmail)}</strong>) was recently changed.
    </p>
    ${renderTelemetryBlock(params.userRole, params.telemetry, "emerald")}
    ${renderCallout(
      "Didn't make this change? Contact your institutional Administrator immediately and initiate a password reset to lock unauthorized access.",
      "rose"
    )}
    ${renderPrimaryButton("Review Security Settings", DEFAULT_SITE_URL, "emerald")}
  `;

  const html = wrapModernEmailLayout({
    title: "Password Change Confirmed",
    subtitle: `Credentials updated for ${roleLabel} account`,
    categoryLabel: "Credential Update",
    role: params.userRole,
    tone: "emerald",
    bodyHtml,
  });

  const text =
    `Hello ${params.userName},\n\n` +
    `Your ${roleLabel} account password on ${DEFAULT_SITE_NAME} was changed.\n` +
    `IP Address: ${params.telemetry.ipAddress || "Unavailable"}\n` +
    `Location: ${params.telemetry.location || "Unknown"}\n` +
    `Time: ${params.telemetry.timestamp || new Date().toISOString()}`;

  return { subject, html, text, category: "Credential Update", tone: "emerald" };
}

/* ============================================================================
 * 6. MOBILE NUMBER CHANGED CONFIRMATION — Teacher / Student
 * ============================================================================ */
export function buildMobileChangedEmail(params: {
  userName: string;
  userEmail: string;
  userRole: EmailRole | string;
  previousMobile?: string;
  newMobile: string;
  telemetry: TelemetryContext;
}): RenderedEmail {
  const roleLabel = formatRoleLabel(params.userRole);
  const subject = `${SUBJECT_BRAND}: Mobile number updated (${roleLabel})`;

  const rows: Array<{ label: string; value: string; mono?: boolean; highlight?: boolean }> = [
    { label: "Account Role", value: roleLabel },
    ...(params.previousMobile ? [{ label: "Previous Mobile", value: params.previousMobile, mono: true }] : []),
    { label: "Updated Mobile Number", value: params.newMobile, mono: true, highlight: true },
    { label: "IP Address", value: params.telemetry.ipAddress || "Unavailable", mono: true, highlight: true },
    { label: "Location", value: params.telemetry.location || "Unknown Location" },
    { label: "Device / Browser", value: params.telemetry.userAgent || "Web Browser" },
    { label: "Updated At", value: `${params.telemetry.timestamp || new Date().toISOString()} (${params.telemetry.timezone || "UTC"})` },
  ];

  const bodyHtml = `
    <p style="margin:0 0 12px 0;font-size:15px;line-height:1.6;">
      Hello <strong>${escapeHtml(params.userName)}</strong>,
    </p>
    <p style="margin:0 0 18px 0;font-size:14px;line-height:1.6;color:#334155;">
      The contact mobile number registered on your <strong>${escapeHtml(roleLabel)}</strong> profile has been updated.
    </p>
    ${renderKeyValueCard(rows, "cyan")}
    ${renderCallout(
      "If you did not authorize this phone number update, revert it in Settings and alert the Administrator immediately.",
      "amber"
    )}
    ${renderPrimaryButton("Verify Profile Contact", DEFAULT_SITE_URL, "cyan")}
  `;

  const html = wrapModernEmailLayout({
    title: "Mobile Number Updated",
    subtitle: `Profile contact verification (${roleLabel})`,
    categoryLabel: "Profile Security",
    role: params.userRole,
    tone: "cyan",
    bodyHtml,
  });

  const text =
    `Hello ${params.userName},\n\n` +
    `Your mobile number on ${DEFAULT_SITE_NAME} (${roleLabel}) was updated to ${params.newMobile}.\n` +
    `IP: ${params.telemetry.ipAddress || "Unavailable"}\n` +
    `If this wasn't you, contact your Administrator immediately.`;

  return { subject, html, text, category: "Profile Security", tone: "cyan" };
}

/* ============================================================================
 * 7. CRITICAL SECURITY ALERT — Unrecognized Sign-In / Failed Attempts / Session
 * ============================================================================ */
export function buildSecurityAlertEmail(params: {
  userName: string;
  userEmail: string;
  userRole: EmailRole | string;
  alertTitle: string;
  alertDescription: string;
  severity?: "high" | "critical";
  telemetry: TelemetryContext;
}): RenderedEmail {
  const roleLabel = formatRoleLabel(params.userRole);
  const sevLabel = params.severity === "critical" ? "Important Security Notice" : "Security Notice";
  const subject = `${SUBJECT_BRAND}: ${sevLabel} — ${params.alertTitle}`;

  const bodyHtml = `
    <div style="background-color:#fff1f2;border:1px solid #fecdd3;border-radius:12px;padding:14px 16px;margin:0 0 18px 0;">
      <div style="font-size:11px;font-weight:800;letter-spacing:1px;text-transform:uppercase;color:#be123c;margin-bottom:4px;">
        ${escapeHtml(sevLabel)}
      </div>
      <div style="font-size:15px;font-weight:700;color:#881337;">
        ${escapeHtml(params.alertTitle)}
      </div>
      <p style="margin:6px 0 0 0;font-size:13.5px;line-height:1.5;color:#9f1239;">
        ${escapeHtml(params.alertDescription)}
      </p>
    </div>

    <p style="margin:0 0 14px 0;font-size:14px;line-height:1.6;color:#334155;">
      Affected Account: <strong>${escapeHtml(params.userName)}</strong> (${escapeHtml(params.userEmail)})
    </p>

    ${renderTelemetryBlock(params.userRole, params.telemetry, "rose")}
    ${renderCallout(
      "Recommended Action: Change your password immediately, sign out of unrecognized sessions, and report suspicious IP addresses to the System Administrator.",
      "rose"
    )}
    ${renderPrimaryButton("Secure My Account Now", DEFAULT_SITE_URL, "rose")}
  `;

  const html = wrapModernEmailLayout({
    title: "Account Security Alert",
    subtitle: `Unusual activity detected for ${roleLabel}`,
    categoryLabel: sevLabel,
    role: params.userRole,
    tone: "rose",
    bodyHtml,
  });

  const text =
    `[${sevLabel}] ${params.alertTitle}\n\n` +
    `${params.alertDescription}\n` +
    `Account: ${params.userName} (${roleLabel})\n` +
    `IP: ${params.telemetry.ipAddress || "Unavailable"}\n` +
    `Location: ${params.telemetry.location || "Unknown"}\n` +
    `Time: ${params.telemetry.timestamp || new Date().toISOString()}`;

  return { subject, html, text, category: "Security Alert", tone: "rose" };
}

/* ============================================================================
 * 8. STUDENT ASSIGNMENT SUBMITTED RECEIPT
 * ============================================================================ */
export function buildAssignmentSubmittedEmail(params: {
  studentName: string;
  studentEmail: string;
  studentId?: string;
  courseCode: string;
  courseName: string;
  assignmentTitle: string;
  submissionId: string;
  fileNames: string[];
  isLate?: boolean;
  telemetry: TelemetryContext;
}): RenderedEmail {
  const statusLabel = params.isLate ? "Submitted (Late)" : "Submitted On Time";
  const subject = `${SUBJECT_BRAND}: Assignment receipt — ${params.assignmentTitle} (${params.courseCode})`;

  const fileListText = params.fileNames.length > 0 ? params.fileNames.join(", ") : "Digital Submission";
  const rows: Array<{ label: string; value: string; mono?: boolean; highlight?: boolean }> = [
    { label: "Submission Receipt ID", value: params.submissionId, mono: true, highlight: true },
    { label: "Course", value: `${params.courseCode} — ${params.courseName}` },
    { label: "Assignment", value: params.assignmentTitle, highlight: true },
    { label: "Submission Status", value: statusLabel },
    { label: "Files Attached", value: `${params.fileNames.length} file(s): ${fileListText}` },
    ...(params.studentId ? [{ label: "Student ID", value: params.studentId, mono: true }] : []),
    { label: "Submitted From IP", value: params.telemetry.ipAddress || "Unavailable", mono: true },
    { label: "Submitted At", value: `${params.telemetry.timestamp || new Date().toISOString()} (${params.telemetry.timezone || "UTC"})` },
  ];

  const bodyHtml = `
    <p style="margin:0 0 12px 0;font-size:15px;line-height:1.6;">
      Hello <strong>${escapeHtml(params.studentName)}</strong>,
    </p>
    <p style="margin:0 0 18px 0;font-size:14px;line-height:1.6;color:#334155;">
      Your assignment submission has been securely encrypted, timestamped, and stored in the portal repository. Please keep this receipt ID for your academic records.
    </p>
    ${renderKeyValueCard(rows, params.isLate ? "amber" : "emerald")}
    ${renderCallout(
      "Your course faculty can now review and grade your uploaded submission. You will receive another notification as soon as approved marks are published.",
      params.isLate ? "amber" : "emerald"
    )}
    ${renderPrimaryButton("View My Submissions", DEFAULT_SITE_URL, params.isLate ? "amber" : "emerald")}
  `;

  const html = wrapModernEmailLayout({
    title: "Assignment Submission Receipt",
    subtitle: `${params.courseCode} • Digital Upload Verified`,
    categoryLabel: "Submission Verified",
    role: "student",
    tone: params.isLate ? "amber" : "emerald",
    bodyHtml,
  });

  const text =
    `Hello ${params.studentName},\n\n` +
    `Your assignment "${params.assignmentTitle}" (${params.courseCode} - ${params.courseName}) was received.\n` +
    `Receipt ID: ${params.submissionId}\nStatus: ${statusLabel}\nFiles: ${fileListText}\n` +
    `IP: ${params.telemetry.ipAddress || "Unavailable"}\nTime: ${params.telemetry.timestamp || ""}`;

  return {
    subject,
    html,
    text,
    category: "Assignment Receipt",
    tone: params.isLate ? "amber" : "emerald",
  };
}

/* ============================================================================
 * 9. APPROVED MARKS PUBLISHED (Student Notification + Faculty Confirmation)
 * ============================================================================ */
export function buildApprovedMarksPublishedEmail(params: {
  recipientName: string;
  recipientRole: EmailRole | string;
  courseCode: string;
  courseName: string;
  assignmentTitle: string;
  marksObtained: number;
  maxMarks: number;
  letterGrade?: string;
  feedback?: string;
  approvedByName: string;
  publishedAt: string;
}): RenderedEmail {
  const pct = params.maxMarks > 0 ? Math.round((params.marksObtained / params.maxMarks) * 100) : 0;
  const roleLabel = formatRoleLabel(params.recipientRole);
  const subject = `${SUBJECT_BRAND}: Approved marks published — ${params.assignmentTitle} (${params.courseCode})`;

  const bodyHtml = `
    <p style="margin:0 0 12px 0;font-size:15px;line-height:1.6;">
      Hello <strong>${escapeHtml(params.recipientName)}</strong>,
    </p>
    <p style="margin:0 0 18px 0;font-size:14px;line-height:1.6;color:#334155;">
      Official approved marks have been published on <strong>${escapeHtml(DEFAULT_SITE_NAME)}</strong> for <strong>${escapeHtml(params.courseCode)} — ${escapeHtml(params.courseName)}</strong>.
    </p>

    <!-- Scorecard Hero -->
    <div style="background:linear-gradient(135deg,#0f172a 0%,#1e3a8a 100%);border-radius:16px;padding:22px;text-align:center;color:#ffffff;margin:0 0 20px 0;">
      <div style="font-size:11px;font-weight:700;letter-spacing:1.2px;text-transform:uppercase;color:#93c5fd;margin-bottom:6px;">
        Official Evaluation Score
      </div>
      <div style="font-size:36px;font-weight:900;letter-spacing:-0.5px;color:#ffffff;">
        ${escapeHtml(params.marksObtained)} <span style="font-size:20px;font-weight:600;color:#93c5fd;">/ ${escapeHtml(params.maxMarks)}</span>
      </div>
      <div style="margin-top:8px;">
        <span style="display:inline-block;background-color:rgba(52,211,153,0.22);border:1px solid rgba(110,231,183,0.45);color:#a7f3d0;font-size:12px;font-weight:800;padding:4px 12px;border-radius:999px;">
          ${pct}%${params.letterGrade ? ` &bull; Grade ${escapeHtml(params.letterGrade)}` : ""}
        </span>
      </div>
    </div>

    ${renderKeyValueCard(
      [
        { label: "Recipient Role", value: roleLabel },
        { label: "Course", value: `${params.courseCode} — ${params.courseName}` },
        { label: "Assignment", value: params.assignmentTitle, highlight: true },
        { label: "Approved & Published By", value: params.approvedByName },
        { label: "Published At", value: params.publishedAt },
      ],
      "indigo"
    )}

    ${
      params.feedback
        ? renderCallout(`Evaluator Remarks: "${params.feedback}"`, "indigo")
        : ""
    }

    ${renderPrimaryButton("View Full Grade Report", DEFAULT_SITE_URL, "indigo")}
  `;

  const html = wrapModernEmailLayout({
    title: "Approved Marks Published",
    subtitle: `${params.courseCode} • Official Grade Release`,
    categoryLabel: "Grade Release",
    role: params.recipientRole,
    tone: "indigo",
    bodyHtml,
  });

  const text =
    `Hello ${params.recipientName},\n\n` +
    `Approved marks published for "${params.assignmentTitle}" (${params.courseCode} - ${params.courseName}).\n` +
    `Score: ${params.marksObtained}/${params.maxMarks} (${pct}%)${params.letterGrade ? ` Grade: ${params.letterGrade}` : ""}\n` +
    `Approved By: ${params.approvedByName}\n` +
    (params.feedback ? `Feedback: ${params.feedback}\n` : "");

  return { subject, html, text, category: "Grade Release", tone: "indigo" };
}

/* ============================================================================
 * 10. ADMIN NEW COURSE OR ASSIGNMENT ANNOUNCEMENT -> To All Course Faculty & Students
 * ============================================================================ */
export function buildCourseOrAssignmentAnnouncementEmail(params: {
  recipientName: string;
  recipientRole: EmailRole | string;
  announcementType: "new_course" | "new_assignment";
  courseCode: string;
  courseName: string;
  title: string;
  description: string;
  deadlineOrSchedule?: string;
  semester?: string | number;
  announcedBy: string;
}): RenderedEmail {
  const isAssignment = params.announcementType === "new_assignment";
  const roleLabel = formatRoleLabel(params.recipientRole);
  const categoryLabel = isAssignment ? "New Assignment Announced" : "New Course Announced";
  const subject = `${SUBJECT_BRAND}: ${categoryLabel} (${params.courseCode}) — ${params.title}`;

  const rows: Array<{ label: string; value: string; mono?: boolean; highlight?: boolean }> = [
    { label: "Notice Audience", value: `${roleLabel} (Course Circular)`, highlight: true },
    { label: "Course Code & Title", value: `${params.courseCode} — ${params.courseName}`, highlight: true },
    ...(params.semester ? [{ label: "Semester / Term", value: `Semester ${params.semester}` }] : []),
    ...(params.deadlineOrSchedule
      ? [{ label: isAssignment ? "Submission Deadline" : "Course Schedule", value: params.deadlineOrSchedule, highlight: true }]
      : []),
    { label: "Announced By", value: params.announcedBy },
  ];

  const bodyHtml = `
    <p style="margin:0 0 12px 0;font-size:15px;line-height:1.6;">
      Hello <strong>${escapeHtml(params.recipientName)}</strong>,
    </p>
    <p style="margin:0 0 18px 0;font-size:14px;line-height:1.6;color:#334155;">
      The Academic Administration has published a new ${isAssignment ? "assignment" : "course"} announcement for <strong>${escapeHtml(params.courseCode)}</strong>.
    </p>

    <div style="background-color:#fffbeb;border:1px solid #fde68a;border-radius:14px;padding:18px;margin:0 0 20px 0;">
      <div style="font-size:11px;font-weight:800;letter-spacing:0.9px;text-transform:uppercase;color:#b45309;margin-bottom:4px;">
        ${escapeHtml(categoryLabel)}
      </div>
      <div style="font-size:17px;font-weight:800;color:#78350f;margin-bottom:8px;">
        ${escapeHtml(params.title)}
      </div>
      <div style="font-size:13.5px;line-height:1.6;color:#78350f;">
        ${escapeHtml(params.description)}
      </div>
    </div>

    ${renderKeyValueCard(rows, "amber")}
    ${renderPrimaryButton(
      isAssignment ? "View Assignment Details" : "Open Course Portal",
      DEFAULT_SITE_URL,
      "amber"
    )}
  `;

  const html = wrapModernEmailLayout({
    title: categoryLabel,
    subtitle: `${params.courseCode} • Official Institutional Circular`,
    categoryLabel: "Announcement",
    role: params.recipientRole,
    tone: "amber",
    bodyHtml,
  });

  const text =
    `Hello ${params.recipientName} (${roleLabel}),\n\n` +
    `${categoryLabel}: ${params.title}\n` +
    `Course: ${params.courseCode} - ${params.courseName}\n` +
    (params.deadlineOrSchedule ? `Deadline/Schedule: ${params.deadlineOrSchedule}\n` : "") +
    `Details: ${params.description}\n` +
    `Announced By: ${params.announcedBy}\nOpen: ${DEFAULT_SITE_URL}`;

  return { subject, html, text, category: "Announcement", tone: "amber" };
}

/* ============================================================================
 * 11. TEACHER NEW COURSE ASSIGNED (Course Allocation)
 * ============================================================================ */
export function buildNewCourseAssignedFacultyEmail(params: {
  facultyName: string;
  facultyEmail: string;
  courseCode: string;
  courseName: string;
  departmentName: string;
  semester: string | number;
  credits?: number;
  assignedBy: string;
}): RenderedEmail {
  const subject = `${SUBJECT_BRAND}: New course assigned — ${params.courseCode} (${params.courseName})`;

  const rows: Array<{ label: string; value: string; mono?: boolean; highlight?: boolean }> = [
    { label: "Course Code", value: params.courseCode, mono: true, highlight: true },
    { label: "Course Title", value: params.courseName, highlight: true },
    { label: "Department", value: params.departmentName },
    { label: "Semester", value: `Semester ${params.semester}` },
    ...(params.credits ? [{ label: "Credit Hours", value: `${params.credits} Credits` }] : []),
    { label: "Assigned By", value: params.assignedBy },
  ];

  const bodyHtml = `
    <p style="margin:0 0 12px 0;font-size:15px;line-height:1.6;">
      Dear <strong>${escapeHtml(params.facultyName)}</strong>,
    </p>
    <p style="margin:0 0 18px 0;font-size:14px;line-height:1.6;color:#334155;">
      You have been assigned as the Course Faculty / Focal Instructor for <strong>${escapeHtml(params.courseCode)} — ${escapeHtml(params.courseName)}</strong>. You can now publish course materials, create assignments, and approve student grades.
    </p>
    ${renderKeyValueCard(rows, "cyan")}
    ${renderPrimaryButton("Manage Course Workspace", DEFAULT_SITE_URL, "cyan")}
  `;

  const html = wrapModernEmailLayout({
    title: "New Course Assigned to You",
    subtitle: "Faculty Course Allocation Notice",
    categoryLabel: "Course Allocation",
    role: "faculty",
    tone: "cyan",
    bodyHtml,
  });

  const text =
    `Dear ${params.facultyName},\n\n` +
    `You have been assigned as instructor for ${params.courseCode} - ${params.courseName} (${params.departmentName}, Semester ${params.semester}).\n` +
    `Assigned by: ${params.assignedBy}\nOpen: ${DEFAULT_SITE_URL}`;

  return { subject, html, text, category: "Course Allocation", tone: "cyan" };
}

/* ============================================================================
 * 12. FACULTY PERMISSION UPDATE (Account Deletion / Grading / Course Rights)
 * ============================================================================ */
export function buildFacultyPermissionEmail(params: {
  facultyName: string;
  facultyEmail: string;
  permissionName: string;
  decision: "approved" | "revoked" | "updated";
  details: string;
  reviewedByName: string;
  effectiveAt: string;
}): RenderedEmail {
  const isApproved = params.decision === "approved";
  const isRevoked = params.decision === "revoked";
  const tone: ThemeTone = isApproved ? "emerald" : isRevoked ? "rose" : "indigo";
  const statusUpper = params.decision.toUpperCase();
  const subject = `${SUBJECT_BRAND}: Faculty permission ${params.decision} — ${params.permissionName}`;

  const bodyHtml = `
    <p style="margin:0 0 12px 0;font-size:15px;line-height:1.6;">
      Dear <strong>${escapeHtml(params.facultyName)}</strong>,
    </p>
    <p style="margin:0 0 18px 0;font-size:14px;line-height:1.6;color:#334155;">
      The Administrator has updated a permission setting on your Faculty account (<strong>${escapeHtml(params.facultyEmail)}</strong>).
    </p>
    ${renderKeyValueCard(
      [
        { label: "Permission Scope", value: params.permissionName, highlight: true },
        { label: "Permission Status", value: statusUpper, highlight: true },
        { label: "Authorized By", value: params.reviewedByName },
        { label: "Effective Timestamp", value: params.effectiveAt },
      ],
      tone
    )}
    ${renderCallout(params.details, tone)}
    ${renderPrimaryButton("Open Faculty Portal", DEFAULT_SITE_URL, tone)}
  `;

  const html = wrapModernEmailLayout({
    title: `Faculty Permission ${statusUpper}`,
    subtitle: "Administrative Permission Dispatch",
    categoryLabel: "Faculty Permission",
    role: "faculty",
    tone,
    bodyHtml,
  });

  const text =
    `Dear ${params.facultyName},\n\n` +
    `Your permission "${params.permissionName}" is now ${statusUpper}.\n` +
    `Details: ${params.details}\nAuthorized By: ${params.reviewedByName}\nEffective: ${params.effectiveAt}`;

  return { subject, html, text, category: "Faculty Permission", tone };
}

/* ============================================================================
 * 13. ACCOUNT DELETION LIFECYCLE (Request -> Admin, Decision -> User, Completed)
 * ============================================================================ */
export function buildDeletionRequestAdminEmail(params: {
  adminName: string;
  requesterName: string;
  requesterEmail: string;
  requesterRole: EmailRole | string;
  identifier?: string;
  reason?: string;
}): RenderedEmail {
  const roleLabel = formatRoleLabel(params.requesterRole);
  const subject = `${SUBJECT_BRAND}: Account deletion approval needed — ${params.requesterName}`;

  const bodyHtml = `
    <p style="margin:0 0 12px 0;font-size:15px;line-height:1.6;">
      Hello <strong>${escapeHtml(params.adminName)}</strong>,
    </p>
    <p style="margin:0 0 18px 0;font-size:14px;line-height:1.6;color:#334155;">
      A <strong>${escapeHtml(roleLabel)}</strong> has requested Administrator approval to permanently delete their portal account.
    </p>
    ${renderKeyValueCard(
      [
        { label: "Requester Name", value: params.requesterName, highlight: true },
        { label: "Role", value: roleLabel },
        { label: "Email", value: params.requesterEmail },
        ...(params.identifier ? [{ label: "ID Number", value: params.identifier, mono: true }] : []),
        { label: "Reason", value: params.reason || "No reason provided" },
      ],
      "amber"
    )}
    ${renderPrimaryButton("Approve or Decline in Admin Panel", DEFAULT_SITE_URL, "amber")}
  `;

  const html = wrapModernEmailLayout({
    title: "Deletion Approval Requested",
    subtitle: `${roleLabel} account erasure review`,
    categoryLabel: "Admin Approval",
    role: "admin",
    tone: "amber",
    bodyHtml,
  });

  const text =
    `Hello ${params.adminName},\n\n${roleLabel} ${params.requesterName} (${params.requesterEmail}) requested account deletion.\n` +
    `Reason: ${params.reason || "No reason provided"}\nReview at ${DEFAULT_SITE_URL}`;

  return { subject, html, text, category: "Admin Approval", tone: "amber" };
}

export function buildAccountDeletedEmail(params: {
  userName: string;
  userEmail: string;
  userRole: EmailRole | string;
  deletedBy?: string;
  deletedAtFormatted: string;
}): RenderedEmail {
  const roleLabel = formatRoleLabel(params.userRole);
  const subject = `${SUBJECT_BRAND}: Account deletion confirmation — ${params.userEmail}`;

  const bodyHtml = `
    <p style="margin:0 0 12px 0;font-size:15px;line-height:1.6;">
      Hello <strong>${escapeHtml(params.userName)}</strong>,
    </p>
    <p style="margin:0 0 18px 0;font-size:14px;line-height:1.6;color:#334155;">
      This confirms that your <strong>${escapeHtml(roleLabel)}</strong> account (<strong>${escapeHtml(params.userEmail)}</strong>) has been permanently removed from <strong>${escapeHtml(DEFAULT_SITE_NAME)}</strong>.
    </p>
    ${renderKeyValueCard(
      [
        { label: "Deleted Account", value: `${params.userName} (${roleLabel})`, highlight: true },
        { label: "Processed By", value: params.deletedBy || "Administrator" },
        { label: "Deleted At", value: params.deletedAtFormatted },
      ],
      "rose"
    )}
    ${renderCallout(
      "If this removal was unexpected or performed in error, please contact your institutional Administrator.",
      "slate"
    )}
  `;

  const html = wrapModernEmailLayout({
    title: "Account Permanently Deleted",
    subtitle: `${roleLabel} de-provisioning notice`,
    categoryLabel: "Account Erasure",
    role: params.userRole,
    tone: "rose",
    bodyHtml,
  });

  const text =
    `Hello ${params.userName},\n\nYour ${roleLabel} account (${params.userEmail}) on ${DEFAULT_SITE_NAME} was deleted on ${params.deletedAtFormatted}.\nProcessed by: ${params.deletedBy || "Administrator"}.`;

  return { subject, html, text, category: "Account Erasure", tone: "rose" };
}

/* ============================================================================
 * 14. TWO-STEP LOGIN VERIFICATION (2FA OTP) — Student / Faculty / Admin
 * ============================================================================ */
export function buildLoginTwoFactorEmail(params: {
  userName: string;
  userEmail: string;
  userRole: EmailRole | string;
  code: string;
  methodLabel?: string;
  expiresInMinutes?: number;
  ipAddress?: string;
  location?: string;
}): RenderedEmail {
  const roleLabel = formatRoleLabel(params.userRole);
  const mins = params.expiresInMinutes || 10;
  const subject = `${SUBJECT_BRAND}: Login verification code — ${params.code}`;

  const bodyHtml = `
    <p style="margin:0 0 12px 0;font-size:15px;line-height:1.6;">
      Hello <strong>${escapeHtml(params.userName)}</strong>,
    </p>
    <p style="margin:0 0 18px 0;font-size:14px;line-height:1.6;color:#334155;">
      A sign-in attempt to your <strong>${escapeHtml(roleLabel)}</strong> account (<strong>${escapeHtml(params.userEmail)}</strong>) requires Two-Step Verification${params.methodLabel ? ` (${escapeHtml(params.methodLabel)})` : ""}. Enter the 6-digit code below to continue:
    </p>

    <div style="background:linear-gradient(180deg,#f8fafc 0%,#eef2ff 100%);border:2px dashed #6366f1;border-radius:16px;padding:24px;text-align:center;margin:0 0 20px 0;">
      <div style="font-size:11px;font-weight:800;text-transform:uppercase;letter-spacing:1.3px;color:#475569;margin-bottom:8px;">
        2-Step Login Verification Code
      </div>
      <div style="font-size:36px;font-weight:900;letter-spacing:9px;font-family:'SFMono-Regular',Consolas,monospace;color:#4338ca;">
        ${escapeHtml(params.code)}
      </div>
      <div style="font-size:12px;color:#64748b;margin-top:10px;">
        Valid for <strong>${mins} minutes</strong> &bull; Single-use only
      </div>
    </div>

    ${
      params.ipAddress
        ? renderKeyValueCard(
            [
              { label: "Sign-In IP", value: params.ipAddress, mono: true, highlight: true },
              { label: "Location", value: params.location || "Unknown Location" },
            ],
            "indigo"
          )
        : ""
    }

    ${renderCallout(
      "If you did not attempt to sign in, someone may know your password. Do not share this code and change your password immediately.",
      "rose"
    )}
  `;

  const html = wrapModernEmailLayout({
    title: "Two-Step Login Verification",
    subtitle: `Security check for ${roleLabel} sign-in`,
    categoryLabel: "2FA Security",
    role: params.userRole,
    tone: "indigo",
    bodyHtml,
  });

  const text =
    `Hello ${params.userName},\n\n` +
    `Your Two-Step Verification login code for ${DEFAULT_SITE_NAME} (${roleLabel}) is: ${params.code}\n` +
    `Valid for ${mins} minutes.\n` +
    (params.ipAddress ? `IP: ${params.ipAddress} (${params.location || "Unknown"})\n` : "") +
    `If this wasn't you, change your password immediately.`;

  return { subject, html, text, category: "2FA Security", tone: "indigo" };
}
