import {
  User,
  Department,
  Course,
  Assignment,
  Submission,
  PortalFeedback,
  PublicLiveActivityPayload,
  AppNotification,
  AuditLog,
  EmailTemplate,
  FacultyInviteCodeRecord,
  FacultyInviteQuotaStatus,
  PortalStatistics,
} from '../types';
import { secureRandomHex } from '../lib/security';
import { isNativeMobileApp } from '../lib/mobile';

export interface BootstrapPayload {
  departments: Department[];
  users: User[];
  courses: Course[];
  assignments: Assignment[];
  submissions: Submission[];
  portalFeedback?: PortalFeedback[];
  liveActivity?: PublicLiveActivityPayload;
  notifications: AppNotification[];
  auditLogs: AuditLog[];
  emailTemplates: EmailTemplate[];
}

const ENV_API_BASE = ((import.meta as any).env?.VITE_API_BASE_URL || '').replace(/\/+$/, '');
const DEFAULT_RENDER_API = 'https://online-assignment-submission-n17w.onrender.com';

function resolveApiBase(): string {
  if (ENV_API_BASE) return ENV_API_BASE;
  if (isNativeMobileApp()) {
    return DEFAULT_RENDER_API;
  }
  if (typeof window !== 'undefined') {
    const host = (window.location.hostname || '').toLowerCase();
    if (
      host.endsWith('.workers.dev') ||
      host.endsWith('.netlify.app') ||
      host.endsWith('.pages.dev') ||
      host.endsWith('.vercel.app')
    ) {
      return DEFAULT_RENDER_API;
    }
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

const SERVER_AUTH_TOKEN_KEY = 'oass_server_auth_token_v1';
let inMemoryServerAuthToken: string | null = null;

export function setServerAuthToken(token: string | null | undefined, persist = true): void {
  try {
    if (typeof window === 'undefined') return;
    if (token && token.trim()) {
      const cleaned = token.trim();
      inMemoryServerAuthToken = cleaned;
      try {
        sessionStorage.setItem(SERVER_AUTH_TOKEN_KEY, cleaned);
      } catch {}
      try {
        if (persist) {
          localStorage.setItem(SERVER_AUTH_TOKEN_KEY, cleaned);
        } else {
          localStorage.removeItem(SERVER_AUTH_TOKEN_KEY);
        }
      } catch {}
    } else {
      inMemoryServerAuthToken = null;
      try {
        sessionStorage.removeItem(SERVER_AUTH_TOKEN_KEY);
      } catch {}
      try {
        localStorage.removeItem(SERVER_AUTH_TOKEN_KEY);
      } catch {}
    }
  } catch {
    inMemoryServerAuthToken = token && token.trim() ? token.trim() : null;
  }
}

export function getServerAuthToken(): string | null {
  try {
    if (typeof window === 'undefined') return null;
    const fromSession = sessionStorage.getItem(SERVER_AUTH_TOKEN_KEY);
    if (fromSession) return fromSession;
    const fromLocal = localStorage.getItem(SERVER_AUTH_TOKEN_KEY);
    if (fromLocal) {
      try {
        sessionStorage.setItem(SERVER_AUTH_TOKEN_KEY, fromLocal);
      } catch {}
      return fromLocal;
    }
    return inMemoryServerAuthToken || null;
  } catch {
    return inMemoryServerAuthToken;
  }
}

export function getAuthHeaders(extra?: Record<string, string>): Record<string, string> {
  const headers: Record<string, string> = { ...(extra || {}) };
  const token = getServerAuthToken();
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  return headers;
}

export function getAuthenticatedFileUrl(
  mode: 'download' | 'preview',
  fileKey: string
): string {
  const baseUrl = getApiUrl(`/api/files/${mode}/${encodeURIComponent(fileKey)}`);
  const token = getServerAuthToken();
  if (!token) return baseUrl;
  const sep = baseUrl.includes('?') ? '&' : '?';
  return `${baseUrl}${sep}token=${encodeURIComponent(token)}`;
}

export function getCourseDocumentUrl(doc: {
  fileKey?: string;
  dataUrl?: string;
  fileUrl?: string;
}): string {
  if (doc?.fileKey) {
    return getAuthenticatedFileUrl('download', doc.fileKey);
  }
  return doc?.dataUrl || doc?.fileUrl || '';
}

export function getOrCreateClientDeviceToken(): string {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const key = 'scholaris_device_token';
      let existing = window.localStorage.getItem(key);
      if (!existing || existing.length < 8) {
        existing = `web-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
        window.localStorage.setItem(key, existing);
      }
      return existing;
    }
  } catch {}
  return '';
}

export async function registerUserOnServer(
  payload: Record<string, unknown>
): Promise<{
  success: boolean;
  institutionalId?: string;
  facultyInviteCode?: string;
  sessionToken?: string;
  welcomeEmailSent?: boolean;
  welcomeEmailError?: string;
  networkError?: boolean;
  error?: string;
}> {
  const deviceToken = getOrCreateClientDeviceToken();
  try {
    const res = await fetchWithTimeout(
      getApiUrl('/api/db/users'),
      {
        method: 'POST',
        headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({
          ...payload,
          ...(deviceToken ? { deviceToken } : {}),
        }),
      },
      30000
    );
    const json = await safeJsonResponse(res);
    if (!json) {
      return { success: false, error: `Unexpected server response (HTTP ${res.status}).` };
    }
    if (!res.ok) {
      return { success: false, error: json.error || `Registration failed (HTTP ${res.status}).` };
    }
    if (json.sessionToken) {
      setServerAuthToken(json.sessionToken);
    }
    return json;
  } catch (err: any) {
    return {
      success: false,
      networkError: true,
      error: err?.message || 'Network error registering user.',
    };
  }
}

type ServerWakingListener = (waking: boolean) => void;
const serverWakingListeners = new Set<ServerWakingListener>();
let activeSlowRequests = 0;

function notifyServerWaking() {
  const isWaking = activeSlowRequests > 0;
  serverWakingListeners.forEach((cb) => {
    try {
      cb(isWaking);
    } catch {}
  });
}

export function subscribeServerWaking(listener: ServerWakingListener): () => void {
  serverWakingListeners.add(listener);
  listener(activeSlowRequests > 0);
  return () => {
    serverWakingListeners.delete(listener);
  };
}

async function fetchWithTimeout(
  input: string,
  init: RequestInit = {},
  timeoutMs = 12000,
  showSlowRequest = true
): Promise<Response> {
  let slowMarked = false;
  const slowTimer =
    showSlowRequest && typeof window !== 'undefined'
      ? window.setTimeout(() => {
          slowMarked = true;
          activeSlowRequests += 1;
          notifyServerWaking();
        }, 3000)
      : null;

  const clearSlow = () => {
    if (slowTimer !== null) clearTimeout(slowTimer);
    if (slowMarked) {
      activeSlowRequests = Math.max(0, activeSlowRequests - 1);
      notifyServerWaking();
    }
  };

  if (typeof AbortController === 'undefined') {
    try {
      return await fetch(input, init);
    } finally {
      clearSlow();
    }
  }
  const controller = new AbortController();
  const abort = () => controller.abort();
  if (init.signal?.aborted) abort();
  else init.signal?.addEventListener('abort', abort, { once: true });
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(input, { ...init, signal: controller.signal });
  } finally {
    init.signal?.removeEventListener('abort', abort);
    clearTimeout(timer);
    clearSlow();
  }
}

export interface BootstrapResponse {
  authenticated: boolean;
  mode?: string;
  data: BootstrapPayload;
}

export async function fetchPortalStatistics(signal?: AbortSignal): Promise<PortalStatistics | null> {
  try {
    const attempt = await fetchDbEndpointWithRenderFallback(
      `/api/db/portal-statistics?_t=${Date.now()}`,
      {
        method: 'GET',
        headers: { Accept: 'application/json' },
        signal,
        cache: 'no-store',
      },
      25000,
      false
    );
    if (!attempt.res || !attempt.res.ok) return null;
    const ct = (attempt.res.headers.get('content-type') || '').toLowerCase();
    if (!ct.includes('application/json')) return null;
    const result = await safeJsonResponse<{ success: boolean; stats?: PortalStatistics }>(attempt.res);
    if (!result?.success || !result.stats) return null;
    const { totalStudents, totalFaculty, totalAssignments, totalCourses, totalSubmissions } = result.stats;
    const counts = [totalStudents, totalFaculty, totalAssignments, totalCourses, totalSubmissions];
    if (!counts.every(count => Number.isSafeInteger(count) && count >= 0)) return null;
    return { totalStudents, totalFaculty, totalAssignments, totalCourses, totalSubmissions };
  } catch {
    return null;
  }
}

export interface BootstrapFetchDetailedResult {
  response: BootstrapResponse | null;
  error?: string;
}

/**
 * Fetches all database entities from the Express/MySQL backend along with auth status & detailed errors.
 * Avoids non-CORS-safelisted request headers (Cache-Control/Pragma) so cross-origin preflights always succeed.
 */
export async function fetchBootstrapResponseDetailedFromApi(): Promise<BootstrapFetchDetailedResult> {
  const tryFetch = async (url: string): Promise<{ res?: Response; error?: string }> => {
    try {
      const res = await fetchWithTimeout(
        url,
        {
          method: 'GET',
          cache: 'no-store',
          headers: getAuthHeaders({
            Accept: 'application/json',
          }),
        },
        30000
      );
      return { res };
    } catch (err: any) {
      const isAbort = err?.name === 'AbortError';
      return {
        error: isAbort
          ? 'Backend server took too long to respond (timeout after 30s).'
          : err?.message || 'Network/CORS error reaching backend server.',
      };
    }
  };

  const primaryUrl = getApiUrl(`/api/db/bootstrap?_t=${Date.now()}`);
  let attempt = await tryFetch(primaryUrl);

  // If a static SPA host returned HTML fallback instead of API JSON, retry against DEFAULT_RENDER_API
  if (
    attempt.res &&
    (attempt.res.headers.get('content-type') || '').toLowerCase().includes('text/html') &&
    !primaryUrl.startsWith(DEFAULT_RENDER_API)
  ) {
    attempt = await tryFetch(`${DEFAULT_RENDER_API}/api/db/bootstrap?_t=${Date.now()}`);
  }

  if (!attempt.res) {
    return { response: null, error: attempt.error || 'Could not reach backend server.' };
  }

  const res = attempt.res;
  const contentType = (res.headers.get('content-type') || '').toLowerCase();
  if (!res.ok) {
    const errJson = contentType.includes('application/json') ? await res.json().catch(() => null) : null;
    return {
      response: null,
      error: errJson?.error || `Backend server returned HTTP ${res.status}.`,
    };
  }

  if (!contentType.includes('application/json')) {
    return {
      response: null,
      error: 'Backend API endpoint is not running on this host (received non-JSON response).',
    };
  }

  try {
    const json = await res.json();
    if (!json?.success || !json?.data) {
      return {
        response: null,
        error: json?.error || 'Backend returned an invalid bootstrap payload.',
      };
    }
    return {
      response: {
        authenticated: Boolean(json.authenticated),
        mode: json.mode,
        data: json.data as BootstrapPayload,
      },
    };
  } catch {
    return { response: null, error: 'Failed to parse JSON from backend server.' };
  }
}

export async function fetchBootstrapResponseFromApi(): Promise<BootstrapResponse | null> {
  const { response } = await fetchBootstrapResponseDetailedFromApi();
  return response;
}

export async function fetchBootstrapFromApi(): Promise<BootstrapPayload | null> {
  const res = await fetchBootstrapResponseFromApi();
  return res ? res.data : null;
}

/**
 * Verifies the stored server Bearer token against GET /api/db/auth/session.
 */
export async function fetchServerSessionStatus(options: { watch?: boolean; signal?: AbortSignal } = {}): Promise<{
  authenticated: boolean;
  unauthorized?: boolean;
  missingToken?: boolean;
  user?: { id: string; role: string; email: string; name: string };
}> {
  const token = getServerAuthToken();
  if (!token) return { authenticated: false, missingToken: true };
  try {
    const res = await fetchWithTimeout(
      getApiUrl(options.watch ? '/api/db/auth/session?watch=1' : '/api/db/auth/session'),
      {
        method: 'GET',
        signal: options.signal,
        headers: getAuthHeaders({ Accept: 'application/json' }),
      },
      options.watch ? 15000 : 8000,
      !options.watch
    );
    if (res.status === 401 || res.status === 403) {
      return { authenticated: false, unauthorized: true };
    }
    if (!res.ok) return { authenticated: false };
    const json = await res.json();
    if (json?.success && json?.user) {
      return { authenticated: true, user: json.user };
    }
    return { authenticated: false };
  } catch {
    return { authenticated: false };
  }
}

interface WriteResult {
  success: boolean;
  error?: string;
  mode?: 'mysql' | 'local-store';
  institutionalId?: string;
  headName?: string;
  facultyId?: string;
}

async function writeJsonToApi(
  path: string,
  payload: unknown,
  fallbackError: string,
  method: 'POST' | 'PATCH' = 'POST'
): Promise<WriteResult> {
  try {
    const res = await fetchWithTimeout(
      getApiUrl(`/api/db${path}`),
      {
        method,
        headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify(payload),
      },
      15000
    );
    const json = await res.json().catch(() => null);
    if (!res.ok || !json?.success) {
      return {
        success: false,
        error: json?.error || `Server sync failed (HTTP ${res.status})`,
      };
    }
    return json;
  } catch (err: any) {
    return {
      success: false,
      error: err?.message || fallbackError,
    };
  }
}

export async function saveDirectoryRecord(
  path: '/users' | '/departments',
  payload: (Pick<User, 'id' | 'name' | 'email'> & Partial<User>) | Department
) {
  const token = getServerAuthToken();
  if (!token) throw new Error('Please sign in again to save changes.');
  const result = await writeJsonToApi(path, payload, 'Could not reach the server. Please retry.');
  if (!result.success) throw new Error(result.error || 'The server could not confirm the save.');
  if (token !== getServerAuthToken()) throw new Error('Session changed. Please refresh the directory.');
  if (result.mode !== 'mysql' && result.mode !== 'local-store') {
    throw new Error('The server did not confirm where the record was saved. Refresh the directory to verify.');
  }
  return result;
}

export async function resetDirectoryPassword(id: string, payload: { passwordHash: string } | { newPassword: string }) {
  const result = await writeJsonToApi(
    `/users/${encodeURIComponent(id)}/password`, payload, 'Could not reach the server.', 'PATCH'
  );
  if (!result.success) throw new Error(`Profile saved. Password reset failed. ${result.error || ''}`);
}

/**
 * Awaited submission sync to the backend database API.
 */
export async function syncSubmissionToApi(
  submission: unknown
): Promise<{ success: boolean; error?: string }> {
  return writeJsonToApi('/submissions', submission, 'Network error syncing submission.');
}

/**
 * Awaited course & faculty-allocation sync to the backend database API.
 */
export async function syncCourseToApi(
  course: unknown
): Promise<{ success: boolean; error?: string }> {
  return writeJsonToApi('/courses', course, 'Network error syncing course.');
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
    headers: getAuthHeaders(
      body !== undefined ? { 'Content-Type': 'application/json' } : undefined
    ),
    body: body !== undefined ? JSON.stringify(body) : undefined,
  })
    .then(async (res) => {
      if (!res.ok) {
        const text = await res.text().catch(() => '');
        console.error(`[MySQL Sync Error] ${method} ${path} (${res.status}):`, text);
        return;
      }
      const text = await res.text().catch(() => '');
      if (text) {
        try {
          const parsed = JSON.parse(text);
          if (parsed?.sessionToken && !getServerAuthToken()) {
            setServerAuthToken(parsed.sessionToken);
          }
        } catch {}
      }
    })
    .catch((err) => {
      console.warn(`[MySQL Sync] ${method} ${path} notice:`, err?.message || err);
    });
}

const DB_SESSION_KEY = 'oass_db_login_session_id_v1';

export async function recordLoginSession(user: Pick<User, 'id' | 'name' | 'email' | 'role'>): Promise<{
  ipAddress?: string;
  location?: string;
} | null> {
  try {
    const sessionId = `sess-${Date.now()}-${secureRandomHex(4)}`;
    sessionStorage.setItem(DB_SESSION_KEY, sessionId);
    const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Kolkata';

    const res = await fetch(getApiUrl('/api/db/auth/login-event'), {
      method: 'POST',
      headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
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

export function recordLogoutSession(
  userIdOrUser?: string | { id?: string; email?: string; name?: string; role?: string },
  userEmail?: string
): void {
  try {
    const sessionId = sessionStorage.getItem(DB_SESSION_KEY) || undefined;
    sessionStorage.removeItem(DB_SESSION_KEY);
    const info: { id?: string; email?: string; name?: string; role?: string } =
      typeof userIdOrUser === 'object' && userIdOrUser !== null
        ? userIdOrUser
        : {
            id: typeof userIdOrUser === 'string' ? userIdOrUser : undefined,
            email: userEmail,
          };
    if (!sessionId && !info.id && !info.email) return;

    const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Kolkata';
    fetch(getApiUrl('/api/db/auth/logout-event'), {
      method: 'POST',
      headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({
        sessionId,
        userId: info.id,
        userEmail: info.email,
        userName: info.name,
        userRole: info.role,
        timezone,
      }),
      keepalive: true,
    }).catch(() => { });
  } catch { }
}

async function safeJsonResponse<T = any>(res: Response): Promise<T | null> {
  try {
    const text = await res.text();
    if (!text) return null;
    return JSON.parse(text) as T;
  } catch {
    return null;
  }
}

export async function fetchEmailStatus(): Promise<{
  configured: boolean;
  provider: string;
} | null> {
  try {
    const res = await fetch(getApiUrl('/api/db/email-status'), {
      method: 'GET',
      headers: { Accept: 'application/json' },
    });
    if (!res.ok) return null;
    return await safeJsonResponse(res);
  } catch {
    return null;
  }
}

export interface HumanChallengePayload {
  success: boolean;
  challengeToken: string;
  prompt: string;
  expiresAt: number;
}

interface StoredHumanChallenge extends HumanChallengePayload {
  receivedAt: number;
}

const humanChallengePool: StoredHumanChallenge[] = [];
let inflightChallengePrefetch: Promise<boolean> | null = null;

function pruneExpiredHumanChallenges(): void {
  const minValidUntil = Date.now() + 25_000;
  for (let i = humanChallengePool.length - 1; i >= 0; i--) {
    if (humanChallengePool[i].expiresAt <= minValidUntil) {
      humanChallengePool.splice(i, 1);
    }
  }
}

export async function prefetchHumanChallenges(count = 3): Promise<boolean> {
  pruneExpiredHumanChallenges();
  if (humanChallengePool.length >= 2) return true;
  if (inflightChallengePrefetch) return inflightChallengePrefetch;

  inflightChallengePrefetch = (async () => {
    try {
      const res = await fetchWithTimeout(
        getApiUrl(`/api/db/auth/human-challenge?count=${Math.min(5, Math.max(1, count))}`),
        {
          method: 'GET',
          headers: { Accept: 'application/json' },
        },
        6000
      );
      if (!res.ok) return false;
      const json = await safeJsonResponse<any>(res);
      if (!json?.success) return false;

      const list: any[] = Array.isArray(json.challenges) && json.challenges.length > 0
        ? json.challenges
        : json.challengeToken
        ? [json]
        : [];

      const now = Date.now();
      for (const item of list) {
        if (item?.challengeToken && item?.prompt && item?.expiresAt) {
          humanChallengePool.push({
            success: true,
            challengeToken: item.challengeToken,
            prompt: item.prompt,
            expiresAt: item.expiresAt,
            receivedAt: now,
          });
        }
      }
      return humanChallengePool.length > 0;
    } catch {
      return false;
    } finally {
      inflightChallengePrefetch = null;
    }
  })();

  return inflightChallengePrefetch;
}

/**
 * Consumes a pre-fetched signed challenge immediately (0ms) so mobile UI never lags.
 */
export function consumePreloadedHumanChallenge(): HumanChallengePayload | null {
  pruneExpiredHumanChallenges();
  const next = humanChallengePool.shift() || null;
  if (humanChallengePool.length <= 1) {
    void prefetchHumanChallenges(3);
  }
  return next;
}

export function clearHumanChallengePool(): void {
  humanChallengePool.length = 0;
}

let warmupPingStarted = false;

export function warmupBackendConnection(): void {
  if (typeof fetch === 'undefined') return;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
  if (!warmupPingStarted) {
    warmupPingStarted = true;
    // Silent non-blocking wake-up ping for Render cold start
    void fetch(getApiUrl('/health'), {
      method: 'GET',
      headers: { Accept: 'application/json' },
    })
      .then((res) => {
        if (!res.ok) {
          return fetch(getApiUrl('/api/db/health'), {
            method: 'GET',
            headers: { Accept: 'application/json' },
          });
        }
        return res;
      })
      .catch(() => {
        void fetch(getApiUrl('/api/db/health'), {
          method: 'GET',
          headers: { Accept: 'application/json' },
        }).catch(() => {});
      });
  }
  void prefetchHumanChallenges(3);
}

export async function fetchHumanChallenge(forceFresh = false): Promise<HumanChallengePayload | null> {
  if (!forceFresh) {
    const cached = consumePreloadedHumanChallenge();
    if (cached) return cached;
  }

  try {
    const res = await fetchWithTimeout(
      getApiUrl('/api/db/auth/human-challenge?count=3'),
      {
        method: 'GET',
        headers: { Accept: 'application/json' },
      },
      6000
    );
    if (!res.ok) return null;
    const json = await safeJsonResponse<any>(res);
    if (!json?.success) return null;

    const list: any[] = Array.isArray(json.challenges) && json.challenges.length > 0
      ? json.challenges
      : json.challengeToken
      ? [json]
      : [];

    if (list.length === 0) return null;
    const now = Date.now();
    for (let i = 1; i < list.length; i++) {
      const item = list[i];
      if (item?.challengeToken && item?.prompt && item?.expiresAt) {
        humanChallengePool.push({
          success: true,
          challengeToken: item.challengeToken,
          prompt: item.prompt,
          expiresAt: item.expiresAt,
          receivedAt: now,
        });
      }
    }

    const first = list[0];
    return {
      success: true,
      challengeToken: first.challengeToken,
      prompt: first.prompt,
      expiresAt: first.expiresAt,
    };
  } catch {
    return null;
  }
}

export async function requestForgotPasswordCode(params: {
  email: string;
  challengeToken?: string;
  challengeAnswer?: string;
  honeypot?: string;
}): Promise<{
  success: boolean;
  emailSent?: boolean;
  deliveredTo?: string;
  expiresAt?: number;
  cooldownSeconds?: number;
  remainingResends?: number;
  retryAfterSeconds?: number;
  code?: string;
  notFound?: boolean;
  networkError?: boolean;
  error?: string;
}> {
  try {
    const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Kolkata';
    const res = await fetch(getApiUrl('/api/db/auth/forgot-password-request'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...params, timezone }),
    });
    const json = await safeJsonResponse(res);
    if (!json) {
      return {
        success: false,
        emailSent: false,
        error: `Email server returned an unexpected response (HTTP ${res.status}).`,
      };
    }
    if (!res.ok || !json.success || !json.emailSent) {
      return {
        success: false,
        emailSent: false,
        code: json.code,
        notFound: json.notFound,
        retryAfterSeconds: json.retryAfterSeconds,
        remainingResends: json.remainingResends,
        // Older API deployments can pass through a full Google authorization error.
        error: res.status >= 500 || ['EMAIL_DELIVERY_FAILED', 'EMAIL_NOT_CONFIGURED'].includes(json.code)
          ? 'We could not send a verification code. Try again later or contact your administrator.'
          : json.error || 'Unable to send a verification code.',
      };
    }
    return json;
  } catch (err: any) {
    return {
      success: false,
      emailSent: false,
      networkError: true,
      error: err?.message || 'Unable to reach the email server. Please check your connection.',
    };
  }
}

export async function verifyForgotPasswordCode(params: {
  email: string;
  code: string;
}): Promise<{ valid: boolean; userId?: string; networkError?: boolean; error?: string }> {
  try {
    const res = await fetch(getApiUrl('/api/db/auth/forgot-password-verify'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params),
    });
    const json = await safeJsonResponse(res);
    if (!json) {
      return {
        valid: false,
        error: `Server returned an unexpected response (HTTP ${res.status}).`,
      };
    }
    return json;
  } catch (err: any) {
    return {
      valid: false,
      networkError: true,
      error: err?.message || 'Network error verifying code.',
    };
  }
}

export async function confirmForgotPasswordReset(params: {
  email: string;
  code: string;
  newPassword: string;
  passwordHash?: string;
}): Promise<{
  success: boolean;
  userId?: string;
  userName?: string;
  userRole?: string;
  networkError?: boolean;
  error?: string;
}> {
  try {
    const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Kolkata';
    const res = await fetch(getApiUrl('/api/db/auth/forgot-password-confirm'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...params, timezone }),
    });
    const json = await safeJsonResponse(res);
    if (!json) {
      return {
        success: false,
        error: `Server returned an unexpected response (HTTP ${res.status}).`,
      };
    }
    return json;
  } catch (err: any) {
    return {
      success: false,
      networkError: true,
      error: err?.message || 'Network error updating password.',
    };
  }
}

export async function sendForgotPasswordEmail(params: {
  email: string;
  name: string;
  role: string;
  code: string;
  userId?: string;
}): Promise<{
  success: boolean;
  emailSent?: boolean;
  provider?: string;
  deliveredTo?: string[];
  recipientEmail?: string;
  user?: {
    id: string;
    name: string;
    email: string;
    alternateEmail?: string;
    role: string;
  };
  error?: string;
}> {
  try {
    const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Kolkata';
    const res = await fetch(getApiUrl('/api/db/auth/forgot-password-email'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...params, timezone }),
    });
    const json = await safeJsonResponse(res);
    if (!json) {
      return {
        success: false,
        emailSent: false,
        error: `Email server returned an unexpected response (HTTP ${res.status}).`,
      };
    }
    if (!res.ok || !json.success || json.emailSent === false) {
      return {
        success: false,
        emailSent: false,
        error: json.error || `Failed to send verification email (HTTP ${res.status}).`,
      };
    }
    return json;
  } catch (err: any) {
    return { success: false, emailSent: false, error: err?.message || 'Network error sending email' };
  }
}

export async function verifyResetCodeOnServer(
  email: string,
  code: string
): Promise<{ valid: boolean; userId?: string; notFoundOnServer?: boolean; error?: string } | null> {
  try {
    const res = await fetch(getApiUrl('/api/db/auth/verify-reset-code'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, code }),
    });
    if (!res.ok && res.status !== 400) return null;
    return await res.json();
  } catch {
    return null;
  }
}

export async function confirmResetPasswordOnServer(params: {
  email: string;
  code: string;
  passwordHash: string;
  userId?: string;
}): Promise<{ success: boolean; userId?: string; error?: string }> {
  try {
    const res = await fetch(getApiUrl('/api/db/auth/confirm-reset-password'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params),
    });
    return await res.json();
  } catch (err: any) {
    return { success: false, error: err?.message || 'Network error updating password on server' };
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
  const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Kolkata';
  fetch(getApiUrl('/api/db/auth/account-created-email'), {
    method: 'POST',
    headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({ ...params, timezone }),
    keepalive: true,
  })
    .then(async (res) => {
      const json = await safeJsonResponse<any>(res);
      if (!res.ok || json?.emailSent === false) {
        console.warn('[Email] Welcome email delivery notice:', json?.error || `HTTP ${res.status}`);
      }
    })
    .catch((err) => {
      console.warn('[Email] Welcome email network notice:', err?.message || err);
    });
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
    headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({ ...params, timezone }),
  }).catch(() => { });
}

export interface AccountDeletionRequestRecord {
  id: string;
  userId?: string;
  userName: string;
  userEmail: string;
  userRole: string;
  studentIdNumber?: string;
  reason?: string;
  status: 'pending' | 'approved' | 'rejected' | 'completed';
  requestedAt: string;
  reviewedBy?: string;
  reviewedByName?: string;
  reviewedAt?: string;
  completedAt?: string;
}

export interface DeletedAccountRecord {
  id: string;
  originalUserId: string;
  userName: string;
  userEmail: string;
  userRole: string;
  studentIdNumber?: string;
  departmentName?: string;
  deletionStatus: 'deleted';
  approvedBy?: string;
  deletedAt: string;
}

export async function fetchAccountDeletionRequests(params?: {
  userId?: string;
  userEmail?: string;
}): Promise<AccountDeletionRequestRecord[]> {
  try {
    const qs = new URLSearchParams();
    if (params?.userId) qs.set('userId', params.userId);
    if (params?.userEmail) qs.set('userEmail', params.userEmail);
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    const res = await fetch(getApiUrl(`/api/db/account-deletion-requests${suffix}`), {
      headers: getAuthHeaders(),
    });
    if (!res.ok) return [];
    const json = await res.json();
    return Array.isArray(json?.requests) ? json.requests : [];
  } catch {
    return [];
  }
}

export async function createAccountDeletionRequest(params: {
  userId: string;
  userName: string;
  userEmail: string;
  userRole: string;
  studentIdNumber?: string;
  reason?: string;
}): Promise<{ success: boolean; request?: AccountDeletionRequestRecord; error?: string }> {
  try {
    const res = await fetch(getApiUrl('/api/db/account-deletion-requests'), {
      method: 'POST',
      headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(params),
    });
    return await res.json();
  } catch (err: any) {
    return { success: false, error: err?.message || 'Failed to submit deletion request' };
  }
}

export async function reviewAccountDeletionRequest(
  requestId: string,
  decision: 'approved' | 'rejected',
  reviewer: { id?: string; name?: string }
): Promise<{ success: boolean; error?: string }> {
  try {
    const res = await fetch(getApiUrl(`/api/db/account-deletion-requests/${encodeURIComponent(requestId)}/review`), {
      method: 'PATCH',
      headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({
        decision,
        reviewedBy: reviewer.id,
        reviewedByName: reviewer.name || 'Administrator',
      }),
    });
    return await res.json();
  } catch (err: any) {
    return { success: false, error: err?.message || 'Failed to review request' };
  }
}

export async function deleteAccountDeletionRequest(
  requestId: string
): Promise<{ success: boolean; error?: string }> {
  try {
    const res = await fetch(getApiUrl(`/api/db/account-deletion-requests/${encodeURIComponent(requestId)}`), {
      method: 'DELETE',
      headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
    });
    return await res.json();
  } catch (err: any) {
    return { success: false, error: err?.message || 'Failed to delete deletion request' };
  }
}

export async function fetchNotificationsFromServer(): Promise<{
  success: boolean;
  notifications: AppNotification[];
}> {
  try {
    const token = getServerAuthToken();
    if (!token) return { success: false, notifications: [] };
    const res = await fetchWithTimeout(
      getApiUrl('/api/db/notifications'),
      {
        headers: getAuthHeaders({ Accept: 'application/json' }),
        cache: 'no-store',
      },
      10000
    );
    if (!res.ok) return { success: false, notifications: [] };
    const json = await safeJsonResponse<any>(res);
    return {
      success: Boolean(json?.success),
      notifications: Array.isArray(json?.notifications) ? json.notifications : [],
    };
  } catch {
    return { success: false, notifications: [] };
  }
}

export async function createNotificationOnServer(notification: AppNotification): Promise<boolean> {
  try {
    const res = await fetch(getApiUrl('/api/db/notifications'), {
      method: 'POST',
      headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(notification),
      keepalive: true,
    });
    return res.ok;
  } catch {
    return false;
  }
}

export async function markNotificationReadOnServer(id: string): Promise<boolean> {
  try {
    const res = await fetch(getApiUrl(`/api/db/notifications/${encodeURIComponent(id)}/read`), {
      method: 'PATCH',
      headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
      keepalive: true,
    });
    return res.ok;
  } catch {
    return false;
  }
}

export async function markAllNotificationsReadOnServer(userId: string): Promise<boolean> {
  try {
    const res = await fetch(getApiUrl('/api/db/notifications/read-all'), {
      method: 'PATCH',
      headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ userId }),
      keepalive: true,
    });
    return res.ok;
  } catch {
    return false;
  }
}

export async function deleteNotificationOnServer(id: string): Promise<boolean> {
  try {
    const res = await fetch(getApiUrl(`/api/db/notifications/${encodeURIComponent(id)}`), {
      method: 'DELETE',
      headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
      keepalive: true,
    });
    return res.ok;
  } catch {
    return false;
  }
}

export async function clearNotificationsOnServer(userId: string): Promise<boolean> {
  try {
    const res = await fetch(getApiUrl(`/api/db/notifications?userId=${encodeURIComponent(userId)}`), {
      method: 'DELETE',
      headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
      keepalive: true,
    });
    return res.ok;
  } catch {
    return false;
  }
}

export async function fetchDeletedAccounts(): Promise<DeletedAccountRecord[]> {
  try {
    const res = await fetch(getApiUrl('/api/db/deleted-accounts'), {
      headers: getAuthHeaders(),
    });
    if (!res.ok) return [];
    const json = await res.json();
    return Array.isArray(json?.deletedAccounts) ? json.deletedAccounts : [];
  } catch {
    return [];
  }
}

export async function updateUserPasswordOnServer(
  userId: string,
  payload: {
    currentPassword?: string;
    newPassword?: string;
    passwordHash?: string;
    actorId?: string;
  }
): Promise<{ success: boolean; networkError?: boolean; error?: string }> {
  try {
    const res = await fetch(getApiUrl(`/api/db/users/${encodeURIComponent(userId)}/password`), {
      method: 'PATCH',
      headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(payload),
    });
    const json = await safeJsonResponse(res);
    if (!json) {
      return { success: false, error: `Unexpected server response (HTTP ${res.status}).` };
    }
    if (!res.ok) {
      return { success: false, error: json.error || `Request failed (HTTP ${res.status}).` };
    }
    return json;
  } catch (err: any) {
    return {
      success: false,
      networkError: true,
      error: err?.message || 'Network error updating password.',
    };
  }
}

export async function completeAccountDeletionOnServer(
  userId: string,
  details: {
    userName: string;
    userEmail: string;
    userRole: string;
    studentIdNumber?: string;
    departmentName?: string;
    deletedBy?: string;
    actorId?: string;
  }
): Promise<{ success: boolean; error?: string }> {
  try {
    const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Kolkata';
    const res = await fetch(getApiUrl(`/api/db/users/${encodeURIComponent(userId)}/complete-deletion`), {
      method: 'POST',
      headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ ...details, timezone }),
    });
    return await res.json();
  } catch (err: any) {
    return { success: false, error: err?.message || 'Failed to delete account on server' };
  }
}

interface LoginVerificationChallenge {
  requiresTwoFactor?: boolean;
  requiresEmailVerification?: boolean;
  newLoginLocation?: boolean;
  lockVerificationMethod?: boolean;
  challengeId?: string;
  twoFactorMethod?: string;
  deliveredChannels?: string[];
  maskedTarget?: string;
  deliveryNote?: string;
  smsFallbackUsed?: boolean;
  cooldownSeconds?: number;
  remainingResends?: number;
}

export async function checkNewLocationStatus(challengeId: string): Promise<{
  approved: boolean;
  valid?: boolean;
  expired?: boolean;
  user?: any;
  sessionToken?: string;
}> {
  try {
    const res = await fetchWithTimeout(
      getApiUrl(`/api/db/auth/verify-login-location/status?challengeId=${encodeURIComponent(challengeId)}`),
      { method: 'GET', headers: { Accept: 'application/json' } },
      12000
    );
    if (res.status === 404) {
      return { approved: false, expired: true };
    }
    const json = await safeJsonResponse(res);
    return json || { approved: false };
  } catch {
    return { approved: false };
  }
}

export async function verifyCredentialsWithServer(
  identifier: string,
  password: string,
  humanProof?: { challengeToken?: string; challengeAnswer?: string; honeypot?: string },
  preferredRole?: 'student' | 'admin_or_faculty',
  isMobileClient = false
): Promise<{
  valid: boolean;
  notFound?: boolean;
  botBlocked?: boolean;
  twoFactorDeliveryError?: boolean;
  networkError?: boolean;
  error?: string;
  user?: any;
  sessionToken?: string;
} & LoginVerificationChallenge | null> {
  const deviceToken = getOrCreateClientDeviceToken();
  const attemptVerify = async (): Promise<Response> =>
    fetchWithTimeout(
      getApiUrl('/api/db/auth/verify-credentials'),
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          identifier,
          password,
          timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
          ...(deviceToken ? { deviceToken } : {}),
          ...(preferredRole ? { preferredRole } : {}),
          ...(isMobileClient ? { clientPlatform: 'mobile' } : {}),
          ...(humanProof || {}),
        }),
      },
      35000
    );

  try {
    let res: Response;
    try {
      res = await attemptVerify();
    } catch {
      // Retry once if Render backend was waking up from cold start
      res = await attemptVerify();
    }
    if (res.status === 503 || res.status === 504) {
      await new Promise((r) => setTimeout(r, 800));
      res = await attemptVerify();
    }

    const json = await safeJsonResponse(res);
    if (res.status === 403 || res.status === 429) {
      clearHumanChallengePool();
      void prefetchHumanChallenges(3);
      return {
        valid: false,
        botBlocked: true,
        error: json?.error || 'Request blocked by security firewall.',
      };
    }
    if (res.status === 502) {
      return {
        valid: false,
        twoFactorDeliveryError: true,
        error: json?.error || 'Failed to deliver Two-Step Verification code.',
      };
    }
    if (!res.ok) {
      return {
        valid: false,
        networkError: true,
        error: json?.error || 'Authentication server is temporarily busy. Please try again.',
      };
    }
    return json;
  } catch {
    return null;
  }
}

export async function verifyLoginTwoFactor(params: {
  challengeId: string;
  code: string;
}): Promise<{ valid: boolean; user?: any; sessionToken?: string; error?: string } & LoginVerificationChallenge> {
  try {
    const res = await fetch(getApiUrl('/api/db/auth/verify-login-2fa'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...params, timezone: Intl.DateTimeFormat().resolvedOptions().timeZone }),
    });
    const json = await safeJsonResponse(res);
    if (!json) {
      return { valid: false, error: `Unexpected server response (HTTP ${res.status}).` };
    }
    return json;
  } catch (err: any) {
    return { valid: false, error: err?.message || 'Network error verifying 2FA code.' };
  }
}

export async function resendLoginTwoFactor(params: {
  challengeId: string;
  method?: string;
}): Promise<{
  success: boolean;
  twoFactorMethod?: string;
  deliveredChannels?: string[];
  maskedTarget?: string;
  deliveryNote?: string;
  smsFallbackUsed?: boolean;
  cooldownSeconds?: number;
  remainingResends?: number;
  retryAfterSeconds?: number;
  error?: string;
}> {
  try {
    const res = await fetch(getApiUrl('/api/db/auth/resend-login-2fa'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params),
    });
    const json = await safeJsonResponse(res);
    if (!json) {
      return { success: false, error: `Unexpected server response (HTTP ${res.status}).` };
    }
    return json;
  } catch (err: any) {
    return { success: false, error: err?.message || 'Network error resending 2FA code.' };
  }
}

export async function updateUserTwoFactorSettings(
  userId: string,
  params: {
    twoFactorEnabled: boolean;
    twoFactorMethod: string;
    phone?: string;
  }
): Promise<{
  success: boolean;
  twoFactorEnabled?: boolean;
  twoFactorMethod?: string;
  phone?: string;
  error?: string;
}> {
  try {
    const res = await fetch(
      getApiUrl(`/api/db/users/${encodeURIComponent(userId)}/two-factor`),
      {
        method: 'PATCH',
        headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify(params),
      }
    );
    const json = await safeJsonResponse(res);
    if (!json) {
      return { success: false, error: `Unexpected server response (HTTP ${res.status}).` };
    }
    return json;
  } catch (err: any) {
    return { success: false, error: err?.message || 'Network error updating 2FA settings.' };
  }
}

export async function startTelegramConnect(userId: string): Promise<{
  success: boolean;
  configured?: boolean;
  botUsername?: string;
  code?: string;
  deepLink?: string;
  error?: string;
}> {
  try {
    const res = await fetchWithTimeout(
      getApiUrl(`/api/db/users/${encodeURIComponent(userId)}/telegram/connect-start`),
      { method: 'POST', headers: getAuthHeaders({ 'Content-Type': 'application/json' }) },
      8000
    );
    const json = await safeJsonResponse(res);
    return json || { success: false, error: `Unexpected server response (HTTP ${res.status}).` };
  } catch (err: any) {
    return { success: false, error: err?.message || 'Network error starting Telegram connection.' };
  }
}

export async function verifyTelegramConnect(
  userId: string,
  code?: string
): Promise<{
  success: boolean;
  connected?: boolean;
  telegramChatId?: string;
  telegramUsername?: string;
  twoFactorEnabled?: boolean;
  twoFactorMethod?: string;
  error?: string;
}> {
  try {
    const res = await fetchWithTimeout(
      getApiUrl(`/api/db/users/${encodeURIComponent(userId)}/telegram/connect-verify`),
      {
        method: 'POST',
        headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({ code }),
      },
      8000
    );
    const json = await safeJsonResponse(res);
    return json || { success: false, connected: false, error: `Unexpected response (HTTP ${res.status}).` };
  } catch (err: any) {
    return { success: false, connected: false, error: err?.message || 'Network error checking Telegram status.' };
  }
}

export async function disconnectTelegramOnServer(userId: string): Promise<{
  success: boolean;
  twoFactorMethod?: string;
  error?: string;
}> {
  try {
    const res = await fetchWithTimeout(
      getApiUrl(`/api/db/users/${encodeURIComponent(userId)}/telegram/disconnect`),
      { method: 'POST', headers: getAuthHeaders({ 'Content-Type': 'application/json' }) },
      8000
    );
    const json = await safeJsonResponse(res);
    return json || { success: false, error: `Unexpected response (HTTP ${res.status}).` };
  } catch (err: any) {
    return { success: false, error: err?.message || 'Network error disconnecting Telegram.' };
  }
}

export interface LoginSessionRecord {
  id: string;
  user_id: string | null;
  user_name: string;
  user_email: string;
  user_role: 'student' | 'faculty' | 'admin';
  ip_address: string;
  location: string | null;
  timezone: string | null;
  user_agent: string | null;
  login_at: string;
  logout_at: string | null;
  session_status: 'active' | 'logged_out';
}

export async function fetchLoginSessions(): Promise<LoginSessionRecord[]> {
  try {
    const res = await fetch(getApiUrl('/api/db/login-sessions'), {
      headers: getAuthHeaders(),
    });
    if (!res.ok) return [];
    const json = await res.json();
    return Array.isArray(json?.sessions) ? json.sessions : [];
  } catch {
    return [];
  }
}

function dispatchEmailRoute(path: string, payload: Record<string, unknown>): void {
  if (typeof fetch === 'undefined') return;
  const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Kolkata';
  fetch(getApiUrl(`/api/email${path}`), {
    method: 'POST',
    headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({ ...payload, timezone }),
    keepalive: true,
  })
    .then(async (res) => {
      const json = await safeJsonResponse<any>(res);
      if (!res.ok || json?.sent === false || json?.studentSent === false) {
        console.warn(`[Email] ${path} delivery notice:`, json?.error || `HTTP ${res.status}`);
      }
    })
    .catch((err) => {
      console.warn(`[Email] ${path} network notice:`, err?.message || err);
    });
}

export async function fetchFacultyInviteCodes(): Promise<{
  invites: FacultyInviteCodeRecord[];
  quota: FacultyInviteQuotaStatus | null;
}> {
  try {
    const res = await fetchWithTimeout(
      getApiUrl('/api/db/admin/faculty-invites'),
      { headers: getAuthHeaders({ Accept: 'application/json' }) },
      12000
    );
    if (!res.ok) return { invites: [], quota: null };
    const json = await safeJsonResponse<any>(res);
    return {
      invites: Array.isArray(json?.invites) ? json.invites : [],
      quota: json?.quota || null,
    };
  } catch {
    return { invites: [], quota: null };
  }
}

export async function generateFacultyInviteCode(): Promise<{
  success: boolean;
  invite?: FacultyInviteCodeRecord;
  quota?: FacultyInviteQuotaStatus;
  locked?: boolean;
  mode?: string;
  error?: string;
}> {
  try {
    const res = await fetchWithTimeout(
      getApiUrl('/api/db/admin/faculty-invites/generate'),
      {
        method: 'POST',
        headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
      },
      15000
    );
    const json = await safeJsonResponse<any>(res);
    if (!json) {
      return { success: false, error: `Unexpected server response (HTTP ${res.status}).` };
    }
    if (!res.ok || !json.success) {
      return {
        success: false,
        locked: Boolean(json.locked || res.status === 429),
        quota: json.quota,
        error: json.error || `Failed to generate code (HTTP ${res.status}).`,
      };
    }
    return json;
  } catch (err: any) {
    return { success: false, error: err?.message || 'Network error generating invite code.' };
  }
}

export async function revokeFacultyInviteCode(inviteId: string): Promise<{
  success: boolean;
  invite?: FacultyInviteCodeRecord;
  quota?: FacultyInviteQuotaStatus;
  locked?: boolean;
  error?: string;
}> {
  try {
    const res = await fetchWithTimeout(
      getApiUrl(`/api/db/admin/faculty-invites/${encodeURIComponent(inviteId)}/revoke`),
      {
        method: 'PATCH',
        headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
      },
      12000
    );
    const json = await safeJsonResponse<any>(res);
    if (!res.ok || !json?.success) {
      return {
        success: false,
        locked: Boolean(json?.locked || res.status === 429),
        quota: json?.quota,
        error: json?.error || `Failed to revoke code (HTTP ${res.status}).`,
      };
    }
    return { success: true, invite: json.invite, quota: json.quota };
  } catch (err: any) {
    return { success: false, error: err?.message || 'Network error revoking invite code.' };
  }
}

export async function deleteFacultyInviteCode(inviteId: string): Promise<{
  success: boolean;
  error?: string;
}> {
  try {
    const res = await fetchWithTimeout(
      getApiUrl(`/api/db/admin/faculty-invites/${encodeURIComponent(inviteId)}`),
      {
        method: 'DELETE',
        headers: getAuthHeaders({ Accept: 'application/json' }),
      },
      12000
    );
    const json = await safeJsonResponse<any>(res);
    if (!res.ok || !json?.success) {
      return { success: false, error: json?.error || `Failed to delete code (HTTP ${res.status}).` };
    }
    return { success: true };
  } catch (err: any) {
    return { success: false, error: err?.message || 'Network error deleting invite code.' };
  }
}

export function sendPasswordChangedEmail(params: {
  userEmail: string;
  userName: string;
  userRole: string;
}): void {
  if (!params.userEmail) return;
  dispatchEmailRoute('/password-changed', params);
}

export function sendMobileChangedEmail(params: {
  userEmail: string;
  userName: string;
  userRole: string;
  previousMobile?: string;
  newMobile: string;
}): void {
  if (!params.userEmail || !params.newMobile) return;
  dispatchEmailRoute('/mobile-changed', params);
}

export function sendSecurityAlertEmail(params: {
  userEmail: string;
  userName: string;
  userRole: string;
  alertTitle: string;
  alertDescription: string;
  severity?: 'high' | 'critical';
}): void {
  if (!params.userEmail) return;
  dispatchEmailRoute('/security-alert', params);
}

export function sendAssignmentSubmittedEmail(params: {
  studentEmail: string;
  studentName: string;
  studentIdNumber?: string;
  courseCode: string;
  courseName: string;
  assignmentTitle: string;
  submissionId: string;
  fileNames: string[];
  isLate?: boolean;
}): void {
  if (!params.studentEmail) return;
  dispatchEmailRoute('/assignment-submitted', params);
}

export function sendMarksPublishedEmail(params: {
  studentId?: string;
  studentEmail?: string;
  studentName: string;
  facultyEmail?: string;
  facultyName?: string;
  courseCode: string;
  courseName: string;
  assignmentTitle: string;
  marksObtained: number;
  maxMarks: number;
  letterGrade?: string;
  feedback?: string;
}): void {
  dispatchEmailRoute('/marks-published', params);
}

export function sendCourseAssignedEmail(params: {
  facultyId?: string;
  facultyEmail?: string;
  facultyName?: string;
  courseCode: string;
  courseName: string;
  departmentName?: string;
  semester?: number | string;
  credits?: number;
  assignedBy?: string;
}): void {
  dispatchEmailRoute('/course-assigned', params);
}

export function sendCourseOrAssignmentAnnouncementEmail(params: {
  announcementType: 'new_course' | 'new_assignment';
  courseId?: string;
  courseCode: string;
  courseName: string;
  departmentId?: string;
  title: string;
  description: string;
  deadlineOrSchedule?: string;
  semester?: number | string;
  announcedBy: string;
  extraRecipients?: Array<{ email: string; name: string; role: string }>;
}): void {
  dispatchEmailRoute('/announce', params);
}

export function sendFacultyPermissionEmail(params: {
  facultyEmail: string;
  facultyName: string;
  permissionName: string;
  decision: 'approved' | 'revoked' | 'updated';
  details: string;
  reviewedByName: string;
}): void {
  if (!params.facultyEmail) return;
  dispatchEmailRoute('/faculty-permission', params);
}

const VISITOR_LOG_ID_KEY = 'oass_visitor_log_id_v1';
const VISITOR_GPS_DENIED_KEY = 'oass_visitor_gps_denied_v1';
const VISITOR_STARTED_AT_KEY = 'oass_visitor_started_at_v1';

let visitorCleanupFn: (() => void) | null = null;

export function resetVisitorSession(): void {
  if (visitorCleanupFn) {
    visitorCleanupFn();
    visitorCleanupFn = null;
  }
  try {
    sessionStorage.removeItem(VISITOR_LOG_ID_KEY);
    sessionStorage.removeItem(VISITOR_STARTED_AT_KEY);
  } catch {}
}

function getOrCreateVisitId(): string {
  try {
    const existing = sessionStorage.getItem(VISITOR_LOG_ID_KEY);
    if (existing) return existing;
    const generated = `vis-${Date.now()}-${secureRandomHex(4)}`;
    sessionStorage.setItem(VISITOR_LOG_ID_KEY, generated);
    return generated;
  } catch {
    return `vis-${Date.now()}-${secureRandomHex(4)}`;
  }
}

function getOrCreateVisitStartMs(): number {
  try {
    const raw = sessionStorage.getItem(VISITOR_STARTED_AT_KEY);
    if (raw) {
      const parsed = Number(raw);
      if (Number.isFinite(parsed) && parsed > 0) return parsed;
    }
    const now = Date.now();
    sessionStorage.setItem(VISITOR_STARTED_AT_KEY, String(now));
    return now;
  } catch {
    return Date.now();
  }
}

function getElapsedVisitSeconds(): number {
  const start = getOrCreateVisitStartMs();
  return Math.max(0, Math.round((Date.now() - start) / 1000));
}

export interface VisitorLogRecord {
  id: string;
  user_id?: string | null;
  user_name?: string | null;
  user_email?: string | null;
  user_role?: string;
  ip_address: string;
  latitude?: number | null;
  longitude?: number | null;
  accuracy_meters?: number | null;
  geolocation?: string;
  google_maps_url?: string | null;
  location_source?: string;
  page_url?: string | null;
  timezone?: string | null;
  user_agent?: string | null;
  browser_name?: string;
  visited_at_ist?: string;
  updated_at_ist?: string;
  visited_at?: string;
  last_seen_at?: string;
  duration_seconds?: number;
}

export async function fetchVisitorLogsFromServer(): Promise<{
  success: boolean;
  visitors: VisitorLogRecord[];
  mode?: string;
  error?: string;
}> {
  try {
    const res = await fetchWithTimeout(
      getApiUrl('/api/db/visitor-logs'),
      { headers: getAuthHeaders() },
      12000
    );
    const json = await safeJsonResponse(res);
    if (!json || !res.ok) {
      return {
        success: false,
        visitors: [],
        error: json?.error || `Failed to load visitor logs (HTTP ${res.status}).`,
      };
    }
    return {
      success: true,
      visitors: Array.isArray(json.visitors) ? json.visitors : [],
      mode: json.mode,
    };
  } catch (err: any) {
    return {
      success: false,
      visitors: [],
      error: err?.message || 'Network error fetching visitor logs.',
    };
  }
}

export async function recordVisitorLocation(params?: {
  userId?: string;
  userName?: string;
  userEmail?: string;
  userRole?: string;
  latitude?: number;
  longitude?: number;
  accuracyMeters?: number;
  durationSeconds?: number;
  isHeartbeat?: boolean;
  keepalive?: boolean;
}): Promise<void> {
  if (typeof fetch === 'undefined' || typeof window === 'undefined') return;
  try {
    const visitId = getOrCreateVisitId();
    const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Kolkata';
    const durationSeconds =
      typeof params?.durationSeconds === 'number'
        ? params.durationSeconds
        : getElapsedVisitSeconds();

    await fetch(getApiUrl('/api/db/visitor-logs'), {
      method: 'POST',
      headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
      keepalive: Boolean(params?.keepalive),
      body: JSON.stringify({
        visitId,
        userId: params?.userId,
        userName: params?.userName,
        userEmail: params?.userEmail,
        userRole: params?.userRole,
        latitude: params?.latitude,
        longitude: params?.longitude,
        accuracyMeters: params?.accuracyMeters,
        durationSeconds,
        isHeartbeat: Boolean(params?.isHeartbeat),
        timezone,
        pageUrl: window.location.pathname || '/',
      }),
    });
  } catch {
    // Non-fatal visitor tracking
  }
}

export function initVisitorTracking(
  user?: { id?: string; name?: string; email?: string; role?: string } | null
): void {
  if (typeof window === 'undefined') return;

  if (visitorCleanupFn) {
    visitorCleanupFn();
    visitorCleanupFn = null;
  }

  const userPayload = user
    ? {
        userId: user.id,
        userName: user.name,
        userEmail: user.email,
        userRole: user.role,
      }
    : undefined;

  // 1. Immediately capture visitor IP, browser, IP geolocation, Google Maps URL & visit start time
  getOrCreateVisitStartMs();
  void recordVisitorLocation(userPayload);

  // 2. Periodic heartbeat & exit flush so visit duration stays accurate
  const sendHeartbeat = (keepalive = false) => {
    void recordVisitorLocation({
      ...userPayload,
      durationSeconds: getElapsedVisitSeconds(),
      isHeartbeat: true,
      keepalive,
    });
  };

  const intervalId = window.setInterval(() => {
    if (typeof document === 'undefined' || document.visibilityState === 'visible') {
      sendHeartbeat(false);
    }
  }, 15000);

  const handleVisibilityChange = () => {
    if (document.visibilityState === 'hidden') {
      sendHeartbeat(true);
    }
  };
  const handlePageHide = () => {
    sendHeartbeat(true);
  };

  document.addEventListener('visibilitychange', handleVisibilityChange);
  window.addEventListener('pagehide', handlePageHide);

  visitorCleanupFn = () => {
    window.clearInterval(intervalId);
    document.removeEventListener('visibilitychange', handleVisibilityChange);
    window.removeEventListener('pagehide', handlePageHide);
  };

  // 3. Request accurate GPS coordinates on web (skip auto-prompting inside native mobile app)
  if (isNativeMobileApp() || typeof navigator === 'undefined' || !('geolocation' in navigator)) return;

  const requestGps = () => {
    navigator.geolocation.getCurrentPosition(
      (position) => {
        try {
          sessionStorage.removeItem(VISITOR_GPS_DENIED_KEY);
        } catch {}
        void recordVisitorLocation({
          ...userPayload,
          latitude: position.coords.latitude,
          longitude: position.coords.longitude,
          accuracyMeters: position.coords.accuracy,
          durationSeconds: getElapsedVisitSeconds(),
        });
      },
      (err) => {
        // Only suppress re-prompting in this session if user explicitly denied permission
        if (err?.code === 1) {
          try {
            sessionStorage.setItem(VISITOR_GPS_DENIED_KEY, '1');
          } catch {}
        }
      },
      {
        enableHighAccuracy: true,
        timeout: 12000,
        maximumAge: 60000,
      }
    );
  };

  let wasDenied = false;
  try {
    wasDenied = sessionStorage.getItem(VISITOR_GPS_DENIED_KEY) === '1';
  } catch {}

  if (navigator.permissions?.query) {
    navigator.permissions
      .query({ name: 'geolocation' })
      .then((status) => {
        if (status.state === 'granted' || (status.state === 'prompt' && !wasDenied)) {
          requestGps();
        }
      })
      .catch(() => {
        if (!wasDenied) requestGps();
      });
  } else if (!wasDenied) {
    requestGps();
  }
}

async function fetchDbEndpointWithRenderFallback(
  path: string,
  init: RequestInit = {},
  timeoutMs = 15000,
  showSlowRequest = true
): Promise<{ res?: Response; error?: string }> {
  const primaryUrl = getApiUrl(path);
  const doFetch = async (url: string) => {
    try {
      const res = await fetchWithTimeout(url, init, timeoutMs, showSlowRequest);
      return { res };
    } catch (err: any) {
      return { error: err?.message || 'Network/CORS error reaching backend server.' };
    }
  };
  let attempt = await doFetch(primaryUrl);
  const contentType = (attempt.res?.headers.get('content-type') || '').toLowerCase();
  const needsRenderFallback =
    Boolean(attempt.res) &&
    !primaryUrl.startsWith(DEFAULT_RENDER_API) &&
    (contentType.includes('text/html') || attempt.res!.status === 404 || attempt.res!.status === 405);
  if (needsRenderFallback) {
    attempt = await doFetch(`${DEFAULT_RENDER_API}${path.startsWith('/') ? path : `/${path}`}`);
  }
  return attempt;
}

export async function fetchPublicLiveActivityFromApi(): Promise<PublicLiveActivityPayload | null> {
  const attempt = await fetchDbEndpointWithRenderFallback(
    `/api/db/live-activity?_t=${Date.now()}`,
    {
      method: 'GET',
      cache: 'no-store',
      headers: getAuthHeaders({ Accept: 'application/json' }),
    },
    15000
  );
  if (!attempt.res || !attempt.res.ok) return null;
  const ct = (attempt.res.headers.get('content-type') || '').toLowerCase();
  if (!ct.includes('application/json')) return null;
  const json = await attempt.res.json().catch(() => null);
  return json?.success && json?.data ? (json.data as PublicLiveActivityPayload) : null;
}

export async function fetchFeedbacksFromApi(): Promise<PortalFeedback[] | null> {
  const attempt = await fetchDbEndpointWithRenderFallback(
    `/api/db/feedback?_t=${Date.now()}`,
    {
      method: 'GET',
      cache: 'no-store',
      headers: getAuthHeaders({ Accept: 'application/json' }),
    },
    15000
  );
  if (!attempt.res || !attempt.res.ok) return null;
  const ct = (attempt.res.headers.get('content-type') || '').toLowerCase();
  if (!ct.includes('application/json')) return null;
  const json = await attempt.res.json().catch(() => null);
  return json?.success && Array.isArray(json.feedbacks)
    ? (json.feedbacks as PortalFeedback[])
    : null;
}

export async function submitFeedbackToApi(payload: {
  authorName?: string;
  courseId?: string;
  courseCode?: string;
  courseName?: string;
  facultyId?: string;
  facultyName?: string;
  category: PortalFeedback['category'];
  rating: number;
  message: string;
  isAnonymous?: boolean;
  challengeToken?: string;
  challengeAnswer?: string;
  honeypot?: string;
}): Promise<{ success: boolean; feedback?: PortalFeedback; error?: string }> {
  const attempt = await fetchDbEndpointWithRenderFallback(
    '/api/db/feedback',
    {
      method: 'POST',
      headers: getAuthHeaders({ 'Content-Type': 'application/json', Accept: 'application/json' }),
      body: JSON.stringify(payload),
    },
    15000
  );
  if (!attempt.res) {
    return { success: false, error: attempt.error || 'Could not reach server.' };
  }
  const ct = (attempt.res.headers.get('content-type') || '').toLowerCase();
  const json = ct.includes('application/json') ? await attempt.res.json().catch(() => null) : null;
  if (!attempt.res.ok || !json?.success) {
    return {
      success: false,
      error: json?.error || `Server rejected feedback (HTTP ${attempt.res.status}).`,
    };
  }
  return { success: true, feedback: json.feedback as PortalFeedback };
}

export async function replyFeedbackToApi(
  feedbackId: string,
  reply: string
): Promise<{ success: boolean; feedback?: PortalFeedback; error?: string }> {
  const attempt = await fetchDbEndpointWithRenderFallback(
    `/api/db/feedback/${encodeURIComponent(feedbackId)}/reply`,
    {
      method: 'POST',
      headers: getAuthHeaders({ 'Content-Type': 'application/json', Accept: 'application/json' }),
      body: JSON.stringify({ reply }),
    },
    15000
  );
  if (!attempt.res) {
    return { success: false, error: attempt.error || 'Could not reach server.' };
  }
  const ct = (attempt.res.headers.get('content-type') || '').toLowerCase();
  const json = ct.includes('application/json') ? await attempt.res.json().catch(() => null) : null;
  if (!attempt.res.ok || !json?.success) {
    return {
      success: false,
      error: json?.error || `Server failed to save reply (HTTP ${attempt.res.status}).`,
    };
  }
  return { success: true, feedback: json.feedback as PortalFeedback };
}

export async function deleteFeedbackFromApi(
  feedbackId: string
): Promise<{ success: boolean; error?: string }> {
  const attempt = await fetchDbEndpointWithRenderFallback(
    `/api/db/feedback/${encodeURIComponent(feedbackId)}`,
    {
      method: 'DELETE',
      headers: getAuthHeaders({ Accept: 'application/json' }),
    },
    15000
  );
  if (!attempt.res) {
    return { success: false, error: attempt.error || 'Could not reach server.' };
  }
  const ct = (attempt.res.headers.get('content-type') || '').toLowerCase();
  const json = ct.includes('application/json') ? await attempt.res.json().catch(() => null) : null;
  if (!attempt.res.ok || !json?.success) {
    return {
      success: false,
      error: json?.error || `Failed to delete feedback (HTTP ${attempt.res.status}).`,
    };
  }
  return { success: true };
}
