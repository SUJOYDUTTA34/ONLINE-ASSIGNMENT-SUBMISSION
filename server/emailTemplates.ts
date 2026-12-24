/**
 * Scholaris Academic Portal - Primary-Inbox Transactional Email Templates
 * Uses clean academic stationery HTML (no heavy dark gradients, shadows, all-caps spam pills,
 * or raw external CTA buttons linking to untrusted/third-party origins) paired with matching
 * plain-text content for reliable Gmail/Outlook/Apple Mail primary-inbox delivery.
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

const DEFAULT_SITE_NAME = (process.env.SITE_NAME || "Scholaris Academic Portal")
  .replace(/[\u2013\u2014]/g, "-")
  .trim();
const SUBJECT_BRAND = "Scholaris";

const TONE_PALETTE: Record<
  ThemeTone,
  {
    accentColor: string;
    calloutBg: string;
    calloutBorder: string;
    calloutText: string;
    highlightColor: string;
  }
> = {
  indigo: {
    accentColor: "#1d4ed8",
    calloutBg: "#eff6ff",
    calloutBorder: "#3b82f6",
    calloutText: "#1e3a8a",
    highlightColor: "#1d4ed8",
  },
  emerald: {
    accentColor: "#047857",
    calloutBg: "#ecfdf5",
    calloutBorder: "#10b981",
    calloutText: "#065f46",
    highlightColor: "#047857",
  },
  amber: {
    accentColor: "#b45309",
    calloutBg: "#fffbeb",
    calloutBorder: "#f59e0b",
    calloutText: "#92400e",
    highlightColor: "#b45309",
  },
  rose: {
    accentColor: "#be123c",
    calloutBg: "#fff1f2",
    calloutBorder: "#f43f5e",
    calloutText: "#9f1239",
    highlightColor: "#be123c",
  },
  cyan: {
    accentColor: "#0369a1",
    calloutBg: "#ecfeff",
    calloutBorder: "#06b6d4",
    calloutText: "#155e75",
    highlightColor: "#0369a1",
  },
  slate: {
    accentColor: "#334155",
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
  if (normalized === "faculty" || normalized === "teacher") return "Faculty Member";
  return "Student";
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
      const colorStyle = r.highlight
        ? `color:${palette.highlightColor};font-weight:700;`
        : "color:#0f172a;font-weight:600;";
      return `
        <tr>
          <td style="padding:10px 14px;${borderStyle}vertical-align:top;">
            <table role="presentation" width="100%" cellspacing="0" cellpadding="0">
              <tr>
                <td style="width:38%;font-size:12px;font-weight:600;color:#475569;padding-right:10px;">
                  ${escapeHtml(r.label)}
                </td>
                <td style="width:62%;font-size:13px;line-height:1.45;${fontStyle}${colorStyle}word-break:break-word;text-align:right;">
                  ${escapeHtml(r.value)}
                </td>
              </tr>
            </table>
          </td>
        </tr>`;
    })
    .join("");

  return `
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#f8fafc;border:1px solid #e2e8f0;border-radius:10px;overflow:hidden;margin:0 0 18px 0;">
      ${rowHtml}
    </table>`;
}

function renderTelemetryBlock(role: string, telemetry?: TelemetryContext, tone: ThemeTone = "indigo"): string {
  const rows: Array<{ label: string; value: string; mono?: boolean; highlight?: boolean }> = [
    { label: "Account Role", value: formatRoleLabel(role), highlight: true },
    { label: "IP Address", value: telemetry?.ipAddress || "Unavailable", mono: true, highlight: true },
    { label: "Location", value: telemetry?.location || "Unknown Location" },
    { label: "Device / Client", value: telemetry?.userAgent || "Scholaris App / Browser" },
    {
      label: "Date and Time",
      value: `${telemetry?.timestamp || new Date().toISOString()}${telemetry?.timezone ? ` (${telemetry.timezone})` : ""}`,
    },
  ];
  return renderKeyValueCard(rows, tone);
}

function renderCallout(text: string, tone: ThemeTone): string {
  const p = TONE_PALETTE[tone];
  return `
    <div style="background-color:${p.calloutBg};border-left:3px solid ${p.calloutBorder};padding:12px 14px;border-radius:6px;margin:0 0 18px 0;font-size:13px;line-height:1.55;color:${p.calloutText};">
      ${escapeHtml(text)}
    </div>`;
}

function renderPortalNote(actionLabel: string): string {
  return `
    <p style="margin:6px 0 0 0;font-size:13px;line-height:1.55;color:#475569;">
      Next step: Open your <strong>Scholaris Mobile app</strong> or Academic Portal web dashboard to ${escapeHtml(actionLabel)}.
    </p>`;
}

export function wrapModernEmailLayout(options: {
  title: string;
  subtitle: string;
  categoryLabel: string;
  role?: string;
  tone?: ThemeTone;
  preheader?: string;
  bodyHtml: string;
  siteName?: string;
}): string {
  const tone = options.tone || "indigo";
  const p = TONE_PALETTE[tone];
  const siteName = options.siteName || DEFAULT_SITE_NAME;

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <meta name="x-apple-disable-message-reformatting" />
  <title>${escapeHtml(options.title)}</title>
</head>
<body style="margin:0;padding:0;background-color:#f8fafc;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#0f172a;-webkit-font-smoothing:antialiased;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#f8fafc;padding:24px 12px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:600px;background-color:#ffffff;border-radius:12px;overflow:hidden;border:1px solid #e2e8f0;">
          <tr>
            <td style="border-top:4px solid ${p.accentColor};padding:22px 26px 16px 26px;border-bottom:1px solid #f1f5f9;">
              <div style="font-size:12px;font-weight:700;color:${p.accentColor};margin-bottom:4px;">
                ${escapeHtml(siteName)} - ${escapeHtml(options.categoryLabel)}
              </div>
              <h1 style="margin:0;font-size:20px;line-height:1.3;font-weight:700;color:#0f172a;">
                ${escapeHtml(options.title)}
              </h1>
              <p style="margin:4px 0 0 0;font-size:13px;line-height:1.45;color:#64748b;">
                ${escapeHtml(options.subtitle)}${options.role ? ` (${escapeHtml(formatRoleLabel(options.role))})` : ""}
              </p>
            </td>
          </tr>
          <tr>
            <td style="padding:22px 26px 24px 26px;background-color:#ffffff;color:#1e293b;">
              ${options.bodyHtml}
            </td>
          </tr>
          <tr>
            <td style="background-color:#f8fafc;padding:14px 26px;border-top:1px solid #e2e8f0;">
              <p style="margin:0;font-size:12px;line-height:1.5;color:#64748b;">
                This is an automated academic account message from ${escapeHtml(siteName)}. Replies to this notice reach your portal support team.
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
 * 1. LOGIN ALERT (Student / Teacher / Admin)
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
  const subject = `${SUBJECT_BRAND}: Account sign-in activity for ${params.userName} (${roleLabel})`;

  const bodyHtml = `
    <p style="margin:0 0 12px 0;font-size:14.5px;line-height:1.6;">
      Hello <strong>${escapeHtml(params.userName)}</strong>,
    </p>
    <p style="margin:0 0 16px 0;font-size:14px;line-height:1.6;color:#334155;">
      Your <strong>${escapeHtml(roleLabel)}</strong> account (${escapeHtml(params.userEmail)}${params.institutionalId ? `, ID: ${escapeHtml(params.institutionalId)}` : ""}) was signed into with the details below.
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
      "If this sign-in was yours, no action is needed. If you do not recognize this device or location, please change your password right away and contact your Administrator.",
      "indigo"
    )}
  `;

  const html = wrapModernEmailLayout({
    title: "Account Sign-In Notice",
    subtitle: `Recent sign-in activity for ${params.userName}`,
    categoryLabel: "Account Activity",
    role: params.userRole,
    tone: "indigo",
    preheader: `Sign-in recorded for your ${roleLabel} account from ${params.location}.`,
    bodyHtml,
  });

  const text =
    `Hello ${params.userName},\n\n` +
    `Your ${roleLabel} account on ${DEFAULT_SITE_NAME} (${params.userEmail}) had a sign-in.\n` +
    (params.institutionalId ? `ID: ${params.institutionalId}\n` : "") +
    `IP Address: ${params.ipAddress}\n` +
    `Location: ${params.location}\n` +
    `Device: ${params.userAgent}\n` +
    `Time: ${params.loginTime} (${params.timezone})\n\n` +
    `If this was not you, reset your password immediately in Scholaris.`;

  return { subject, html, text, category: "Login Security", tone: "indigo" };
}

/* ============================================================================
 * 2. LOGOUT NOTIFICATION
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
  const subject = `${SUBJECT_BRAND}: Signed out of your ${roleLabel} session`;

  const extraRows: Array<{ label: string; value: string; mono?: boolean; highlight?: boolean }> = [
    { label: "Account Role", value: roleLabel, highlight: true },
    ...(params.sessionDuration ? [{ label: "Session Duration", value: params.sessionDuration }] : []),
    { label: "IP Address", value: params.ipAddress || "Unavailable", mono: true, highlight: true },
    { label: "Location", value: params.location || "Unknown Location" },
    { label: "Device / Client", value: params.userAgent || "Scholaris App / Browser" },
    { label: "Sign-Out Time", value: `${params.logoutTime} (${params.timezone})` },
  ];

  const bodyHtml = `
    <p style="margin:0 0 12px 0;font-size:14.5px;line-height:1.6;">
      Hello <strong>${escapeHtml(params.userName)}</strong>,
    </p>
    <p style="margin:0 0 16px 0;font-size:14px;line-height:1.6;color:#334155;">
      You have signed out of your <strong>${escapeHtml(roleLabel)}</strong> session (${escapeHtml(params.userEmail)}).
    </p>
    ${renderKeyValueCard(extraRows, "slate")}
    ${renderCallout(
      "Your active session token has been closed. If you used a shared computer, remember to close the browser tab as well.",
      "slate"
    )}
  `;

  const html = wrapModernEmailLayout({
    title: "Session Signed Out",
    subtitle: "Your session has ended cleanly",
    categoryLabel: "Session Notice",
    role: params.userRole,
    tone: "slate",
    preheader: `You signed out of ${DEFAULT_SITE_NAME}.`,
    bodyHtml,
  });

  const text =
    `Hello ${params.userName},\n\n` +
    `You signed out of ${DEFAULT_SITE_NAME} (${roleLabel}).\n` +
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
  const subject = `Welcome to ${SUBJECT_BRAND}, ${params.userName} (${roleLabel})`;

  const rows: Array<{ label: string; value: string; mono?: boolean; highlight?: boolean }> = [
    { label: "Name", value: params.userName, highlight: true },
    { label: "Role", value: roleLabel, highlight: true },
    { label: "Email", value: params.userEmail },
    ...(params.identifier ? [{ label: "Portal ID", value: params.identifier, mono: true, highlight: true }] : []),
    { label: "Department", value: params.departmentName || "Computer Science Department" },
  ];

  const bodyHtml = `
    <p style="margin:0 0 12px 0;font-size:14.5px;line-height:1.6;">
      Hi <strong>${escapeHtml(params.userName)}</strong>,
    </p>
    <p style="margin:0 0 16px 0;font-size:14px;line-height:1.6;color:#334155;">
      Your ${escapeHtml(roleLabel)} profile on <strong>${escapeHtml(DEFAULT_SITE_NAME)}</strong> is ready. Here are your academic portal details for quick reference:
    </p>
    ${renderKeyValueCard(rows, "emerald")}
    ${renderCallout(
      params.userRole === "faculty"
        ? "You can now create assignments, review student submissions, publish grades, and manage your courses from the Faculty portal."
        : "You can now view your enrolled courses, submit assignments, download submission receipts, and check published marks.",
      "emerald"
    )}
    ${renderPortalNote("open your courses, assignments, and notifications")}
  `;

  const html = wrapModernEmailLayout({
    title: `Welcome to ${SUBJECT_BRAND}`,
    subtitle: `${roleLabel} Portal Profile`,
    categoryLabel: "Welcome Notice",
    role: params.userRole,
    tone: "emerald",
    bodyHtml,
  });

  const text =
    `Hi ${params.userName},\n\n` +
    `Your ${roleLabel} profile on ${DEFAULT_SITE_NAME} is ready.\n\n` +
    `Portal Details:\n` +
    `- Role: ${roleLabel}\n` +
    `- Email: ${params.userEmail}\n` +
    (params.identifier ? `- Portal ID: ${params.identifier}\n` : "") +
    `- Department: ${params.departmentName || "Computer Science Department"}\n\n` +
    `Open your Scholaris app or web portal anytime to view your courses and assignments.`;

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
  const subject = `${SUBJECT_BRAND}: Verification code ${params.code} for password reset`;

  const bodyHtml = `
    <p style="margin:0 0 12px 0;font-size:14.5px;line-height:1.6;">
      Hello <strong>${escapeHtml(params.userName)}</strong>,
    </p>
    <p style="margin:0 0 16px 0;font-size:14px;line-height:1.6;color:#334155;">
      Use this one-time verification code to complete your password reset for your <strong>${escapeHtml(roleLabel)}</strong> account (${escapeHtml(params.userEmail)}):
    </p>

    <div style="background-color:#f8fafc;border:1px solid #cbd5e1;border-radius:10px;padding:18px;text-align:center;margin:0 0 18px 0;">
      <div style="font-size:11px;font-weight:700;color:#475569;margin-bottom:6px;">
        One-Time Verification Code
      </div>
      <div style="font-size:30px;font-weight:800;letter-spacing:6px;font-family:'SFMono-Regular',Consolas,monospace;color:#1d4ed8;">
        ${escapeHtml(params.code)}
      </div>
      <div style="font-size:12px;color:#64748b;margin-top:6px;">
        Valid for ${mins} minutes (single use only)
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
      "Do not share this code with anyone, including staff or administrators. If you did not request a password reset, you can safely ignore this message.",
      "amber"
    )}
  `;

  const html = wrapModernEmailLayout({
    title: "Password Reset Verification Code",
    subtitle: "Account recovery verification",
    categoryLabel: "Verification Code",
    role: params.userRole,
    tone: "amber",
    preheader: `Your Scholaris verification code is ${params.code} (valid for ${mins} minutes).`,
    bodyHtml,
  });

  const text =
    `Hello ${params.userName},\n\n` +
    `Your verification code for ${DEFAULT_SITE_NAME} (${roleLabel}) password reset is: ${params.code}\n` +
    `Valid for ${mins} minutes (single-use only).\n` +
    (params.ipAddress ? `Request IP: ${params.ipAddress} (${params.location || "Unknown"})\n` : "") +
    `\nIf you did not request a password reset, you may safely ignore this email.`;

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
  const subject = `${SUBJECT_BRAND}: Password updated for ${params.userName}`;

  const bodyHtml = `
    <p style="margin:0 0 12px 0;font-size:14.5px;line-height:1.6;">
      Hello <strong>${escapeHtml(params.userName)}</strong>,
    </p>
    <p style="margin:0 0 16px 0;font-size:14px;line-height:1.6;color:#334155;">
      The password for your <strong>${escapeHtml(roleLabel)}</strong> account (${escapeHtml(params.userEmail)}) was updated.
    </p>
    ${renderTelemetryBlock(params.userRole, params.telemetry, "emerald")}
    ${renderCallout(
      "If you did not make this change, contact your institutional Administrator immediately and request a password reset.",
      "rose"
    )}
    ${renderPortalNote("review your account settings")}
  `;

  const html = wrapModernEmailLayout({
    title: "Password Change Confirmed",
    subtitle: "Account password updated",
    categoryLabel: "Account Update",
    role: params.userRole,
    tone: "emerald",
    preheader: `Your ${DEFAULT_SITE_NAME} password was updated.`,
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
  const subject = `${SUBJECT_BRAND}: Contact mobile number updated`;

  const rows: Array<{ label: string; value: string; mono?: boolean; highlight?: boolean }> = [
    { label: "Account Role", value: roleLabel },
    ...(params.previousMobile ? [{ label: "Previous Mobile", value: params.previousMobile, mono: true }] : []),
    { label: "Updated Mobile Number", value: params.newMobile, mono: true, highlight: true },
    { label: "IP Address", value: params.telemetry.ipAddress || "Unavailable", mono: true },
    { label: "Location", value: params.telemetry.location || "Unknown Location" },
    { label: "Device / Client", value: params.telemetry.userAgent || "Scholaris App / Browser" },
    { label: "Updated At", value: `${params.telemetry.timestamp || new Date().toISOString()} (${params.telemetry.timezone || "UTC"})` },
  ];

  const bodyHtml = `
    <p style="margin:0 0 12px 0;font-size:14.5px;line-height:1.6;">
      Hello <strong>${escapeHtml(params.userName)}</strong>,
    </p>
    <p style="margin:0 0 16px 0;font-size:14px;line-height:1.6;color:#334155;">
      The contact mobile number on your <strong>${escapeHtml(roleLabel)}</strong> profile has been updated.
    </p>
    ${renderKeyValueCard(rows, "cyan")}
    ${renderCallout(
      "If you did not authorize this contact update, revert it in Profile or Settings and inform your Administrator.",
      "amber"
    )}
  `;

  const html = wrapModernEmailLayout({
    title: "Mobile Number Updated",
    subtitle: "Profile contact verification",
    categoryLabel: "Profile Update",
    role: params.userRole,
    tone: "cyan",
    preheader: `Your contact mobile number on ${DEFAULT_SITE_NAME} was updated.`,
    bodyHtml,
  });

  const text =
    `Hello ${params.userName},\n\n` +
    `Your mobile number on ${DEFAULT_SITE_NAME} (${roleLabel}) was updated to ${params.newMobile}.\n` +
    `IP: ${params.telemetry.ipAddress || "Unavailable"}\n` +
    `If this was not you, contact your Administrator immediately.`;

  return { subject, html, text, category: "Profile Security", tone: "cyan" };
}

/* ============================================================================
 * 7. IMPORTANT SECURITY NOTICE — Unrecognized Sign-In / Failed Attempts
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
  const sevLabel = params.severity === "critical" ? "Important Account Notice" : "Security Notice";
  const subject = `${SUBJECT_BRAND}: ${params.alertTitle}`;

  const bodyHtml = `
    <div style="background-color:#fff1f2;border:1px solid #fecdd3;border-radius:8px;padding:12px 14px;margin:0 0 16px 0;">
      <div style="font-size:12px;font-weight:700;color:#be123c;margin-bottom:4px;">
        ${escapeHtml(sevLabel)}
      </div>
      <div style="font-size:14.5px;font-weight:700;color:#881337;">
        ${escapeHtml(params.alertTitle)}
      </div>
      <p style="margin:6px 0 0 0;font-size:13px;line-height:1.5;color:#9f1239;">
        ${escapeHtml(params.alertDescription)}
      </p>
    </div>

    <p style="margin:0 0 14px 0;font-size:14px;line-height:1.6;color:#334155;">
      Account: <strong>${escapeHtml(params.userName)}</strong> (${escapeHtml(params.userEmail)})
    </p>

    ${renderTelemetryBlock(params.userRole, params.telemetry, "rose")}
    ${renderCallout(
      "If you do not recognize this activity, please change your password inside Settings and contact your System Administrator.",
      "rose"
    )}
  `;

  const html = wrapModernEmailLayout({
    title: sevLabel,
    subtitle: "Account protection check",
    categoryLabel: sevLabel,
    role: params.userRole,
    tone: "rose",
    preheader: `${params.alertTitle} on your Scholaris account.`,
    bodyHtml,
  });

  const text =
    `${sevLabel}: ${params.alertTitle}\n\n` +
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
  const subject = `${SUBJECT_BRAND}: Submission receipt for ${params.assignmentTitle} (${params.courseCode})`;

  const fileListText = params.fileNames.length > 0 ? params.fileNames.join(", ") : "Digital Submission";
  const rows: Array<{ label: string; value: string; mono?: boolean; highlight?: boolean }> = [
    { label: "Submission Receipt ID", value: params.submissionId, mono: true, highlight: true },
    { label: "Course", value: `${params.courseCode} - ${params.courseName}` },
    { label: "Assignment", value: params.assignmentTitle, highlight: true },
    { label: "Submission Status", value: statusLabel },
    { label: "Files Attached", value: `${params.fileNames.length} file(s): ${fileListText}` },
    ...(params.studentId ? [{ label: "Student ID", value: params.studentId, mono: true }] : []),
    { label: "Submitted From IP", value: params.telemetry.ipAddress || "Unavailable", mono: true },
    { label: "Submitted At", value: `${params.telemetry.timestamp || new Date().toISOString()} (${params.telemetry.timezone || "UTC"})` },
  ];

  const bodyHtml = `
    <p style="margin:0 0 12px 0;font-size:14.5px;line-height:1.6;">
      Hello <strong>${escapeHtml(params.studentName)}</strong>,
    </p>
    <p style="margin:0 0 16px 0;font-size:14px;line-height:1.6;color:#334155;">
      Your assignment submission has been received, timestamped, and stored in the coursework repository. Keep this receipt ID for your academic records.
    </p>
    ${renderKeyValueCard(rows, params.isLate ? "amber" : "emerald")}
    ${renderCallout(
      "Your course instructor can now review and grade your work. You will receive another message once your evaluation marks are published.",
      params.isLate ? "amber" : "emerald"
    )}
    ${renderPortalNote("view your submission history and digital receipt")}
  `;

  const html = wrapModernEmailLayout({
    title: "Assignment Submission Receipt",
    subtitle: `${params.courseCode} - Upload Confirmation`,
    categoryLabel: "Submission Receipt",
    role: "student",
    tone: params.isLate ? "amber" : "emerald",
    preheader: `Receipt ${params.submissionId} for ${params.assignmentTitle} (${params.courseCode}).`,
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
 * 9. APPROVED MARKS PUBLISHED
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
  const subject = `${SUBJECT_BRAND}: Marks published for ${params.assignmentTitle} (${params.courseCode})`;

  const bodyHtml = `
    <p style="margin:0 0 12px 0;font-size:14.5px;line-height:1.6;">
      Hello <strong>${escapeHtml(params.recipientName)}</strong>,
    </p>
    <p style="margin:0 0 16px 0;font-size:14px;line-height:1.6;color:#334155;">
      Approved evaluation marks have been published on <strong>${escapeHtml(DEFAULT_SITE_NAME)}</strong> for <strong>${escapeHtml(params.courseCode)} - ${escapeHtml(params.courseName)}</strong>.
    </p>

    <div style="background-color:#eff6ff;border:1px solid #bfdbfe;border-radius:10px;padding:18px;text-align:center;margin:0 0 18px 0;">
      <div style="font-size:12px;font-weight:700;color:#1e3a8a;margin-bottom:4px;">
        Evaluation Score
      </div>
      <div style="font-size:30px;font-weight:800;color:#1d4ed8;">
        ${escapeHtml(params.marksObtained)} <span style="font-size:17px;font-weight:600;color:#475569;">/ ${escapeHtml(params.maxMarks)}</span>
      </div>
      <div style="margin-top:6px;font-size:13px;font-weight:700;color:#0f172a;">
        ${pct}%${params.letterGrade ? ` - Grade ${escapeHtml(params.letterGrade)}` : ""}
      </div>
    </div>

    ${renderKeyValueCard(
      [
        { label: "Recipient Role", value: roleLabel },
        { label: "Course", value: `${params.courseCode} - ${params.courseName}` },
        { label: "Assignment", value: params.assignmentTitle, highlight: true },
        { label: "Approved By", value: params.approvedByName },
        { label: "Published At", value: params.publishedAt },
      ],
      "indigo"
    )}

    ${
      params.feedback
        ? renderCallout(`Evaluator Remarks: "${params.feedback}"`, "indigo")
        : ""
    }

    ${renderPortalNote("view your detailed gradebook and feedback")}
  `;

  const html = wrapModernEmailLayout({
    title: "Approved Marks Published",
    subtitle: `${params.courseCode} - Evaluation Score`,
    categoryLabel: "Grade Report",
    role: params.recipientRole,
    tone: "indigo",
    preheader: `Score ${params.marksObtained}/${params.maxMarks} (${pct}%) published for ${params.assignmentTitle}.`,
    bodyHtml,
  });

  const text =
    `Hello ${params.recipientName},\n\n` +
    `Approved marks have been published for "${params.assignmentTitle}" (${params.courseCode} - ${params.courseName}).\n` +
    `Score: ${params.marksObtained}/${params.maxMarks} (${pct}%)${params.letterGrade ? ` - Grade ${params.letterGrade}` : ""}\n` +
    `Approved By: ${params.approvedByName}\n` +
    (params.feedback ? `Feedback: ${params.feedback}\n` : "");

  return { subject, html, text, category: "Grade Release", tone: "indigo" };
}

/* ============================================================================
 * 10. COURSE OR ASSIGNMENT ANNOUNCEMENT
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
  const categoryLabel = isAssignment ? "New Assignment" : "New Course";
  const subject = `${SUBJECT_BRAND}: ${categoryLabel} in ${params.courseCode} - ${params.title}`;

  const rows: Array<{ label: string; value: string; mono?: boolean; highlight?: boolean }> = [
    { label: "Audience", value: roleLabel, highlight: true },
    { label: "Course", value: `${params.courseCode} - ${params.courseName}`, highlight: true },
    ...(params.semester ? [{ label: "Semester / Term", value: `Semester ${params.semester}` }] : []),
    ...(params.deadlineOrSchedule
      ? [{ label: isAssignment ? "Submission Deadline" : "Course Schedule", value: params.deadlineOrSchedule, highlight: true }]
      : []),
    { label: "Published By", value: params.announcedBy },
  ];

  const bodyHtml = `
    <p style="margin:0 0 12px 0;font-size:14.5px;line-height:1.6;">
      Hello <strong>${escapeHtml(params.recipientName)}</strong>,
    </p>
    <p style="margin:0 0 16px 0;font-size:14px;line-height:1.6;color:#334155;">
      A new ${isAssignment ? "assignment" : "course"} notice has been posted for <strong>${escapeHtml(params.courseCode)}</strong>.
    </p>

    <div style="background-color:#fffbeb;border:1px solid #fde68a;border-radius:10px;padding:14px 16px;margin:0 0 18px 0;">
      <div style="font-size:15px;font-weight:700;color:#78350f;margin-bottom:6px;">
        ${escapeHtml(params.title)}
      </div>
      <div style="font-size:13.5px;line-height:1.55;color:#78350f;">
        ${escapeHtml(params.description)}
      </div>
    </div>

    ${renderKeyValueCard(rows, "amber")}
    ${renderPortalNote(isAssignment ? "review assignment instructions and due dates" : "open the course materials")}
  `;

  const html = wrapModernEmailLayout({
    title: `${categoryLabel} Notice`,
    subtitle: `${params.courseCode} - Academic Circular`,
    categoryLabel: categoryLabel,
    role: params.recipientRole,
    tone: "amber",
    preheader: `${categoryLabel} for ${params.courseCode}: ${params.title}`,
    bodyHtml,
  });

  const text =
    `Hello ${params.recipientName} (${roleLabel}),\n\n` +
    `${categoryLabel}: ${params.title}\n` +
    `Course: ${params.courseCode} - ${params.courseName}\n` +
    (params.deadlineOrSchedule ? `Deadline/Schedule: ${params.deadlineOrSchedule}\n` : "") +
    `Details: ${params.description}\n` +
    `Published By: ${params.announcedBy}\n\n` +
    `Open your Scholaris app or Academic Portal web dashboard to view complete details.`;

  return { subject, html, text, category: "Announcement", tone: "amber" };
}

/* ============================================================================
 * 11. TEACHER NEW COURSE ASSIGNED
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
  const subject = `${SUBJECT_BRAND}: Course assigned - ${params.courseCode} (${params.courseName})`;

  const rows: Array<{ label: string; value: string; mono?: boolean; highlight?: boolean }> = [
    { label: "Course Code", value: params.courseCode, mono: true, highlight: true },
    { label: "Course Title", value: params.courseName, highlight: true },
    { label: "Department", value: params.departmentName },
    { label: "Semester", value: `Semester ${params.semester}` },
    ...(params.credits ? [{ label: "Credit Hours", value: `${params.credits} Credits` }] : []),
    { label: "Assigned By", value: params.assignedBy },
  ];

  const bodyHtml = `
    <p style="margin:0 0 12px 0;font-size:14.5px;line-height:1.6;">
      Dear <strong>${escapeHtml(params.facultyName)}</strong>,
    </p>
    <p style="margin:0 0 16px 0;font-size:14px;line-height:1.6;color:#334155;">
      You have been assigned as the Course Faculty for <strong>${escapeHtml(params.courseCode)} - ${escapeHtml(params.courseName)}</strong>. You can now upload course materials, publish assignments, and evaluate submissions.
    </p>
    ${renderKeyValueCard(rows, "cyan")}
    ${renderPortalNote("manage your course workspace")}
  `;

  const html = wrapModernEmailLayout({
    title: "New Course Assigned",
    subtitle: "Faculty Course Allocation",
    categoryLabel: "Course Allocation",
    role: "faculty",
    tone: "cyan",
    preheader: `You have been assigned to ${params.courseCode} - ${params.courseName}.`,
    bodyHtml,
  });

  const text =
    `Dear ${params.facultyName},\n\n` +
    `You have been assigned as instructor for ${params.courseCode} - ${params.courseName} (${params.departmentName}, Semester ${params.semester}).\n` +
    `Assigned by: ${params.assignedBy}\n\nOpen Scholaris to manage your course workspace.`;

  return { subject, html, text, category: "Course Allocation", tone: "cyan" };
}

/* ============================================================================
 * 12. FACULTY PERMISSION UPDATE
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
  const subject = `${SUBJECT_BRAND}: Faculty permission ${params.decision} - ${params.permissionName}`;

  const bodyHtml = `
    <p style="margin:0 0 12px 0;font-size:14.5px;line-height:1.6;">
      Dear <strong>${escapeHtml(params.facultyName)}</strong>,
    </p>
    <p style="margin:0 0 16px 0;font-size:14px;line-height:1.6;color:#334155;">
      An Administrator has updated a permission setting on your Faculty account (${escapeHtml(params.facultyEmail)}).
    </p>
    ${renderKeyValueCard(
      [
        { label: "Permission Scope", value: params.permissionName, highlight: true },
        { label: "Status", value: statusUpper, highlight: true },
        { label: "Reviewed By", value: params.reviewedByName },
        { label: "Effective Time", value: params.effectiveAt },
      ],
      tone
    )}
    ${renderCallout(params.details, tone)}
    ${renderPortalNote("open your faculty portal")}
  `;

  const html = wrapModernEmailLayout({
    title: `Faculty Permission ${statusUpper}`,
    subtitle: "Account permission update",
    categoryLabel: "Faculty Account",
    role: "faculty",
    tone,
    preheader: `${params.permissionName} is now ${params.decision}.`,
    bodyHtml,
  });

  const text =
    `Dear ${params.facultyName},\n\n` +
    `Your permission "${params.permissionName}" is now ${statusUpper}.\n` +
    `Details: ${params.details}\nReviewed By: ${params.reviewedByName}\nEffective: ${params.effectiveAt}`;

  return { subject, html, text, category: "Faculty Permission", tone };
}

/* ============================================================================
 * 13. ACCOUNT DELETION LIFECYCLE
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
  const subject = `${SUBJECT_BRAND}: Account deletion request from ${params.requesterName}`;

  const bodyHtml = `
    <p style="margin:0 0 12px 0;font-size:14.5px;line-height:1.6;">
      Hello <strong>${escapeHtml(params.adminName)}</strong>,
    </p>
    <p style="margin:0 0 16px 0;font-size:14px;line-height:1.6;color:#334155;">
      A <strong>${escapeHtml(roleLabel)}</strong> has requested Administrator review to delete their portal account.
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
    ${renderPortalNote("review the request in User Management")}
  `;

  const html = wrapModernEmailLayout({
    title: "Account Deletion Request",
    subtitle: "Administrator review required",
    categoryLabel: "Admin Review",
    role: "admin",
    tone: "amber",
    preheader: `${params.requesterName} requested account deletion review.`,
    bodyHtml,
  });

  const text =
    `Hello ${params.adminName},\n\n${roleLabel} ${params.requesterName} (${params.requesterEmail}) requested account deletion.\n` +
    `Reason: ${params.reason || "No reason provided"}\nPlease review in the Admin Panel.`;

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
  const subject = `${SUBJECT_BRAND}: Account deletion confirmation`;

  const bodyHtml = `
    <p style="margin:0 0 12px 0;font-size:14.5px;line-height:1.6;">
      Hello <strong>${escapeHtml(params.userName)}</strong>,
    </p>
    <p style="margin:0 0 16px 0;font-size:14px;line-height:1.6;color:#334155;">
      This confirms that your <strong>${escapeHtml(roleLabel)}</strong> account (${escapeHtml(params.userEmail)}) has been permanently removed from <strong>${escapeHtml(DEFAULT_SITE_NAME)}</strong>.
    </p>
    ${renderKeyValueCard(
      [
        { label: "Account", value: `${params.userName} (${roleLabel})`, highlight: true },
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
    title: "Account Deleted",
    subtitle: "Account removal confirmation",
    categoryLabel: "Account Removal",
    role: params.userRole,
    tone: "rose",
    preheader: `Your ${DEFAULT_SITE_NAME} account has been removed.`,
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
  newLoginLocation?: boolean;
}): RenderedEmail {
  const roleLabel = formatRoleLabel(params.userRole);
  const mins = params.expiresInMinutes || 10;
  const title = params.newLoginLocation ? "New login location detected" : "Two-Step Verification Code";
  const subject = params.newLoginLocation
    ? `${SUBJECT_BRAND}: Verify your new login location`
    : `${SUBJECT_BRAND}: Login verification code ${params.code}`;

  const bodyHtml = `
    <p style="margin:0 0 12px 0;font-size:14.5px;line-height:1.6;">
      Hello <strong>${escapeHtml(params.userName)}</strong>,
    </p>
    <p style="margin:0 0 16px 0;font-size:14px;line-height:1.6;color:#334155;">
      ${params.newLoginLocation ? "A sign-in was attempted from a new location. " : ""}
      Enter the 6-digit verification code below to finish signing into your <strong>${escapeHtml(roleLabel)}</strong> account (${escapeHtml(params.userEmail)})${params.methodLabel ? ` via ${escapeHtml(params.methodLabel)}` : ""}:
    </p>

    <div style="background-color:#f8fafc;border:1px solid #cbd5e1;border-radius:10px;padding:18px;text-align:center;margin:0 0 18px 0;">
      <div style="font-size:11px;font-weight:700;color:#475569;margin-bottom:6px;">
        ${title}
      </div>
      <div style="font-size:30px;font-weight:800;letter-spacing:6px;font-family:'SFMono-Regular',Consolas,monospace;color:#1d4ed8;">
        ${escapeHtml(params.code)}
      </div>
      <div style="font-size:12px;color:#64748b;margin-top:6px;">
        Valid for ${mins} minutes (single use only)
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
      "If you did not try to sign in, someone may know your password. Do not share this code and change your password in Settings right away.",
      "rose"
    )}
  `;

  const html = wrapModernEmailLayout({
    title,
    subtitle: "Sign-in verification",
    categoryLabel: "Sign-In Code",
    role: params.userRole,
    tone: "indigo",
    preheader: `Your Scholaris sign-in code is ${params.code} (valid for ${mins} minutes).`,
    bodyHtml,
  });

  const text =
    `Hello ${params.userName},\n\n` +
    (params.newLoginLocation ? "A sign-in was attempted from a new location.\n" : "") +
    `Your Two-Step Verification login code for ${DEFAULT_SITE_NAME} (${roleLabel}) is: ${params.code}\n` +
    `Valid for ${mins} minutes.\n` +
    (params.ipAddress ? `IP: ${params.ipAddress} (${params.location || "Unknown"})\n` : "") +
    `If this was not you, change your password immediately.`;

  return { subject, html, text, category: "2FA Security", tone: "indigo" };
}

/* ============================================================================
 * 15. NEW LOGIN LOCATION VERIFICATION (One-Click Discord Style)
 * ============================================================================ */
export function buildNewLoginLocationEmail(params: {
  userName: string;
  userEmail: string;
  userRole: EmailRole | string;
  ipAddress: string;
  location?: string;
  verifyUrl: string;
  resetUrl: string;
  supportUrl: string;
  feedbackUrl: string;
  portalOrigin: string;
}): RenderedEmail {
  const subject = "Verify Scholaris Login from New Location";
  const safeName = escapeHtml(params.userName || params.userEmail.split("@")[0] || "Member");
  const safeIp = escapeHtml(params.ipAddress || "Unknown IP");
  const safeLocation = escapeHtml(params.location || "Unknown Location");
  const logoUrl = `${params.portalOrigin.replace(/\/+$/, "")}/favicon.png`;

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <meta name="x-apple-disable-message-reformatting" />
  <title>${subject}</title>
</head>
<body style="margin:0;padding:0;background-color:#f4f5f7;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#2e3338;-webkit-font-smoothing:antialiased;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#f4f5f7;padding:24px 12px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;">
          <tr>
            <td align="center" style="background-color:#f8f9fb;border-radius:10px 10px 0 0;padding:26px 24px 18px 24px;border:1px solid #eceef2;border-bottom:none;">
              <img src="${escapeHtml(logoUrl)}" alt="Scholaris" width="36" height="36" style="display:inline-block;vertical-align:middle;border-radius:8px;" />
              <span style="display:inline-block;vertical-align:middle;margin-left:10px;font-size:22px;font-weight:800;letter-spacing:-0.3px;color:#5427b4;">Scholaris</span>
            </td>
          </tr>
          <tr>
            <td style="background-color:#ffffff;padding:30px 32px 26px 32px;border:1px solid #eceef2;border-top:none;border-radius:0 0 10px 10px;">
              <h2 style="margin:0 0 18px 0;font-size:20px;line-height:1.3;font-weight:700;color:#2e3338;">
                Hey ${safeName},
              </h2>
              <p style="margin:0 0 18px 0;font-size:15px;line-height:1.6;color:#4f5660;">
                Someone tried to log into your Scholaris account from a new location. If this is you, click the link below to authorize the log in.
              </p>
              <p style="margin:0 0 18px 0;font-size:15px;line-height:1.65;color:#4f5660;">
                <strong style="color:#2e3338;">IP Address:</strong> ${safeIp}<br/>
                <strong style="color:#2e3338;">Location:</strong> ${safeLocation}
              </p>
              <p style="margin:0 0 26px 0;font-size:15px;line-height:1.6;color:#4f5660;">
                If this wasn't you, click here to <a href="${escapeHtml(params.resetUrl)}" style="color:#5865f2;text-decoration:none;font-weight:600;">reset your password and log out all devices</a>.
              </p>
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin:0 0 28px 0;">
                <tr>
                  <td align="center">
                    <a href="${escapeHtml(params.verifyUrl)}" target="_blank" rel="noopener noreferrer" style="display:inline-block;background-color:#5865f2;color:#ffffff;font-size:15px;font-weight:600;text-decoration:none;padding:13px 30px;border-radius:6px;">
                      Verify Login
                    </a>
                  </td>
                </tr>
              </table>
              <hr style="border:none;border-top:1px solid #e6e8ec;margin:0 0 18px 0;" />
              <p style="margin:0;font-size:13.5px;line-height:1.6;color:#747f8d;">
                Need help? <a href="${escapeHtml(params.supportUrl)}" style="color:#5865f2;text-decoration:none;font-weight:600;">Contact our support team</a> or open the Scholaris Academic Portal.<br/>
                Want to give us feedback? Let us know what you think on our <a href="${escapeHtml(params.feedbackUrl)}" style="color:#5865f2;text-decoration:none;font-weight:600;">feedback site</a>.
              </p>
            </td>
          </tr>
          <tr>
            <td align="center" style="padding:18px 16px 8px 16px;font-size:12px;line-height:1.6;color:#808690;">
              Sent by Scholaris &bull; <a href="${escapeHtml(params.portalOrigin)}" style="color:#5865f2;text-decoration:none;">Academic Portal</a><br/>
              Scholaris Coursework &amp; Assignment Submission System
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;

  const text =
    `Hey ${params.userName || params.userEmail},\n\n` +
    `Someone tried to log into your Scholaris account from a new location. If this is you, open the link below to authorize the log in:\n\n` +
    `IP Address: ${params.ipAddress}\n` +
    `Location: ${params.location || "Unknown Location"}\n\n` +
    `Verify Login: ${params.verifyUrl}\n\n` +
    `If this wasn't you, reset your password here: ${params.resetUrl}\n\n` +
    `Need help? Contact support: ${params.supportUrl}`;

  return { subject, html, text, category: "Security", tone: "indigo" };
}
