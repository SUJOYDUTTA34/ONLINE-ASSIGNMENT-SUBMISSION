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

const API_BASE = ((import.meta as any).env?.VITE_API_BASE_URL || '').replace(/\/+$/, '');

/**
 * Resolves a backend API path against VITE_API_BASE_URL when configured
 * (e.g., Cloudflare Workers frontend calling a Render/Railway backend).
 */
export function getApiUrl(path: string): string {
  const normalized = path.startsWith('/') ? path : `/${path}`;
  return `${API_BASE}${normalized}`;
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
  }).catch((err) => {
    console.warn(`[MySQL Sync] ${method} ${path} notice:`, err?.message || err);
  });
}
