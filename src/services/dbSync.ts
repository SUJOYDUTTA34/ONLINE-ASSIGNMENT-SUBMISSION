import {
  User,
  Department,
  Course,
  Assignment,
  Submission,
  AppNotification,
  AuditLog,
  EmailTemplate,
} from '../types';

export interface BootstrapPayload {
  departments: Department[];
  users: User[];
  courses: Course[];
  assignments: Assignment[];
  submissions: Submission[];
  notifications: AppNotification[];
  auditLogs: AuditLog[];
  emailTemplates: EmailTemplate[];
}

const ENV_API_BASE = ((import.meta as any).env?.VITE_API_BASE_URL || '').replace(/\/+$/, '');
const DEFAULT_RENDER_API = 'https://online-assignment-submission-n17w.onrender.com';

function resolveApiBase(): string {
  if (ENV_API_BASE) return ENV_API_BASE;
  if (typeof window !== 'undefined' && window.location.hostname.endsWith('.workers.dev')) {
    return DEFAULT_RENDER_API;
  }
  return '';
}

/**
 * Resolves a backend API path against VITE_API_BASE_URL when configured,
 * or automatically routes *.workers.dev traffic to the Render backend.
 */
export function getApiUrl(path: string): string {
  const normalized = path.startsWith('/') ? path : `/${path}`;
  return `${resolveApiBase()}${normalized}`;
}

/**
 * Fetches all database entities from the Express/MySQL backend.
 * Returns null if the backend or MySQL is unavailable so localStorage fallback continues smoothly.
 */
export async function fetchBootstrapFromApi(): Promise<BootstrapPayload | null> {
  try {
    const res = await fetch(getApiUrl('/api/db/bootstrap'), {
      method: 'GET',
      headers: { Accept: 'application/json' },
    });
    if (!res.ok) return null;
    const json = await res.json();
    if (!json?.success || !json?.data) return null;
    return json.data as BootstrapPayload;
  } catch {
    return null;
  }
}

/**
 * Fire-and-forget background sync to the MySQL REST API.
 */
export function syncToApi(
  path: string,
  method: 'POST' | 'PATCH' | 'DELETE',
  body?: unknown
): void {
  if (typeof fetch === 'undefined') return;
  fetch(getApiUrl(`/api/db${path}`), {
    method,
    headers: body !== undefined ? { 'Content-Type': 'application/json' } : undefined,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  })
    .then(async (res) => {
      if (!res.ok) {
        const text = await res.text().catch(() => '');
        console.error(`[MySQL Sync Error] ${method} ${path} (${res.status}):`, text);
      }
    })
    .catch((err) => {
      console.warn(`[MySQL Sync] ${method} ${path} notice:`, err?.message || err);
    });
}

const DB_SESSION_KEY = 'oass_db_login_session_id_v1';

export async function recordLoginAndNotify(user: {
  id: string;
  name: string;
  email: string;
  role: string;
}): Promise<{ ipAddress?: string; location?: string } | null> {
  try {
    const sessionId = `sess-${Date.now()}-${Math.floor(Math.random() * 10000)}`;
    sessionStorage.setItem(DB_SESSION_KEY, sessionId);
    const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Kolkata';

    const res = await fetch(getApiUrl('/api/db/auth/login-event'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        sessionId,
        userId: user.id,
        userName: user.name,
        userEmail: user.email,
        userRole: user.role,
        timezone,
      }),
    });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  }
}

export function recordLogoutSession(userId?: string): void {
  try {
    const sessionId = sessionStorage.getItem(DB_SESSION_KEY) || undefined;
    sessionStorage.removeItem(DB_SESSION_KEY);
    if (!sessionId && !userId) return;

    fetch(getApiUrl('/api/db/auth/logout-event'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sessionId, userId }),
      keepalive: true,
    }).catch(() => {});
  } catch {}
}

export async function sendForgotPasswordEmail(params: {
  email: string;
  name: string;
  role: string;
  code: string;
}): Promise<{ success: boolean; emailSent?: boolean; error?: string }> {
  try {
    const res = await fetch(getApiUrl('/api/db/auth/forgot-password-email'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params),
    });
    return await res.json();
  } catch (err: any) {
    return { success: false, error: err?.message || 'Network error sending email' };
  }
}

export function sendAccountCreatedEmail(params: {
  email: string;
  name: string;
  role: string;
  identifier?: string;
  departmentName?: string;
}): void {
  if (typeof fetch === 'undefined' || !params.email) return;
  fetch(getApiUrl('/api/db/auth/account-created-email'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  }).catch(() => {});
}

export function sendAccountDeletedEmail(params: {
  email: string;
  name: string;
  role: string;
  deletedBy?: string;
}): void {
  if (typeof fetch === 'undefined' || !params.email) return;
  const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Kolkata';
  fetch(getApiUrl('/api/db/auth/account-deleted-email'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ...params, timezone }),
  }).catch(() => {});
}
