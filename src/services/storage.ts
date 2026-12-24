import {
  User,
  Department,
  Course,
  Assignment,
  Submission,
  Grade,
  PortalFeedback,
  PublicLiveActivityPayload,
  AppNotification,
  AuditLog,
  EmailTemplate,
  UserRole,
  SystemStats,
} from '../types';
import {
  INITIAL_USERS,
  INITIAL_DEPARTMENTS,
  INITIAL_COURSES,
  INITIAL_ASSIGNMENTS,
  INITIAL_SUBMISSIONS,
  INITIAL_NOTIFICATIONS,
  INITIAL_AUDIT_LOGS,
  INITIAL_EMAIL_TEMPLATES,
} from '../data/seedData';
import {
  hashPassword,
  verifyPassword,
  getStoredCredentialHash,
  setStoredCredentialHash,
  removeStoredCredential,
  filterUserDataForClient,
  redactSensitive,
  removeSessionToken,
  sanitizeTextInput,
  sanitizeFileName,
  secureRandomHex,
  secureRandomInt,
} from '../lib/security';
import {
  fetchBootstrapResponseDetailedFromApi,
  fetchPublicLiveActivityFromApi,
  fetchFeedbacksFromApi,
  submitFeedbackToApi,
  replyFeedbackToApi,
  deleteFeedbackFromApi,
  fetchNotificationsFromServer,
  createNotificationOnServer,
  markNotificationReadOnServer,
  markAllNotificationsReadOnServer,
  deleteNotificationOnServer,
  clearNotificationsOnServer,
  getApiUrl,
  getAuthHeaders,
  getServerAuthToken,
  saveDirectoryRecord,
  resetDirectoryPassword,
  syncCourseToApi,
  syncSubmissionToApi,
  syncToApi,
  sendAccountCreatedEmail,
  completeAccountDeletionOnServer,
} from './dbSync';

const KEYS = {
  USERS: 'oass_users_v1',
  DEPARTMENTS: 'oass_departments_v1',
  COURSES: 'oass_courses_v1',
  ASSIGNMENTS: 'oass_assignments_v1',
  SUBMISSIONS: 'oass_submissions_v1',
  NOTIFICATIONS: 'oass_notifications_v1',
  NOTIF_SYNC_GUARDS: 'oass_notif_sync_guards_v1',
  AUDIT_LOGS: 'oass_audit_logs_v1',
  EMAIL_TEMPLATES: 'oass_email_templates_v1',
  FEEDBACK: 'oass_feedback_v1',
  LIVE_ACTIVITY: 'oass_public_live_activity_v1',
  CURRENT_USER_ID: 'oass_current_user_id_v1',
  CURRENT_USER_SNAPSHOT: 'oass_current_user_snapshot_v1',
  PENDING_SUBMISSIONS: 'oass_pending_sync_submissions_v1',
};

interface NotifSyncGuard {
  readIds: string[];
  deletedIds: string[];
  readAllBeforeMs?: number;
  clearedBeforeMs?: number;
}

let inFlightNotifMutations = 0;
let lastNotifMutationAt = 0;

function emitNotificationsUpdated(): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('oass:notifications-updated'));
  }
}

function isNotificationForUser(
  n: AppNotification,
  userId: string,
  userRole?: string
): boolean {
  const targetUid = typeof n.userId === 'string' ? n.userId.trim() : '';
  if (targetUid && targetUid !== 'all') {
    return targetUid === userId;
  }
  return n.roleScope === 'all' || (Boolean(userRole) && n.roleScope === userRole);
}

function getAllNotifGuards(): Record<string, NotifSyncGuard> {
  return getItem<Record<string, NotifSyncGuard>>(KEYS.NOTIF_SYNC_GUARDS, {});
}

function getUserNotifGuard(userId: string): NotifSyncGuard {
  if (!userId) return { readIds: [], deletedIds: [] };
  const all = getAllNotifGuards();
  const entry = all[userId];
  return {
    readIds: Array.isArray(entry?.readIds) ? entry.readIds : [],
    deletedIds: Array.isArray(entry?.deletedIds) ? entry.deletedIds : [],
    readAllBeforeMs: typeof entry?.readAllBeforeMs === 'number' ? entry.readAllBeforeMs : 0,
    clearedBeforeMs: typeof entry?.clearedBeforeMs === 'number' ? entry.clearedBeforeMs : 0,
  };
}

function updateUserNotifGuard(
  userId: string,
  updater: (prev: NotifSyncGuard) => NotifSyncGuard
): void {
  if (!userId) return;
  const all = getAllNotifGuards();
  const prev = getUserNotifGuard(userId);
  const next = updater(prev);
  all[userId] = {
    readIds: Array.from(new Set(next.readIds || [])).slice(-300),
    deletedIds: Array.from(new Set(next.deletedIds || [])).slice(-300),
    readAllBeforeMs: next.readAllBeforeMs || 0,
    clearedBeforeMs: next.clearedBeforeMs || 0,
  };
  setItem(KEYS.NOTIF_SYNC_GUARDS, all);
}

function applyGuardAndSortNotifications(
  list: AppNotification[],
  userId: string,
  userRole?: string
): AppNotification[] {
  const guard = getUserNotifGuard(userId);
  const readSet = new Set(guard.readIds);
  const deletedSet = new Set(guard.deletedIds);
  const readAllBefore = guard.readAllBeforeMs || 0;
  const clearedBefore = guard.clearedBeforeMs || 0;

  const deduped = new Map<string, AppNotification>();
  for (const item of list) {
    if (!item || !item.id) continue;
    if (!isNotificationForUser(item, userId, userRole)) continue;
    const createdMs = new Date(item.createdAt).getTime() || 0;
    if (deletedSet.has(item.id) || (clearedBefore > 0 && createdMs <= clearedBefore)) {
      continue;
    }
    const isRead =
      Boolean(item.isRead) ||
      readSet.has(item.id) ||
      (readAllBefore > 0 && createdMs <= readAllBefore);
    deduped.set(item.id, { ...item, isRead });
  }

  return Array.from(deduped.values()).sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
  );
}

function mergeServerNotificationsIntoLocal(
  serverNotifications: AppNotification[],
  userId: string,
  userRole: string | undefined,
  fetchStartedAtMs: number
): void {
  if (!userId) return;
  if (inFlightNotifMutations > 0 || fetchStartedAtMs < lastNotifMutationAt) {
    return;
  }

  const currentLocal = getItem<AppNotification[]>(KEYS.NOTIFICATIONS, INITIAL_NOTIFICATIONS);
  const serverIds = new Set((serverNotifications || []).map((n) => n.id));
  const recentLocalAdditions = currentLocal.filter((n) => {
    if (serverIds.has(n.id)) return false;
    if (!isNotificationForUser(n, userId, userRole)) return false;
    const createdMs = new Date(n.createdAt).getTime() || 0;
    return createdMs >= fetchStartedAtMs - 15000;
  });

  const mergedForUser = applyGuardAndSortNotifications(
    [...recentLocalAdditions, ...(serverNotifications || [])],
    userId,
    userRole
  );

  // Prune guard IDs once server state reflects them cleanly
  if (Date.now() - lastNotifMutationAt > 15000) {
    const serverById = new Map((serverNotifications || []).map((n) => [n.id, n]));
    updateUserNotifGuard(userId, (prev) => ({
      ...prev,
      readIds: prev.readIds.filter((id) => {
        const srv = serverById.get(id);
        return Boolean(srv && !srv.isRead);
      }),
      deletedIds: prev.deletedIds.filter((id) => serverById.has(id)),
    }));
  }

  setItem(KEYS.NOTIFICATIONS, mergedForUser);
  emitNotificationsUpdated();
}

function getItem<T>(key: string, fallback: T): T {
  try {
    const val = localStorage.getItem(key);
    if (!val) {
      localStorage.setItem(key, JSON.stringify(fallback));
      return fallback;
    }
    const parsed = JSON.parse(val);
    if (parsed === null || parsed === undefined) {
      localStorage.setItem(key, JSON.stringify(fallback));
      return fallback;
    }
    if (Array.isArray(fallback) && !Array.isArray(parsed)) {
      localStorage.setItem(key, JSON.stringify(fallback));
      return fallback;
    }
    return parsed;
  } catch {
    // Sanitized: No user payload or context leaked to logs
    console.error('Storage read notice for key:', key);
    return fallback;
  }
}

function setItem<T>(key: string, val: T): void {
  try {
    localStorage.setItem(key, JSON.stringify(val));
  } catch {
    // Sanitized: No user payload or context leaked to logs
    console.error('Storage write notice for key:', key);
  }
}

function hydrateUserCustomPhotos(user: User): User {
  if (!user) return user;
  try {
    const customAvatar = localStorage.getItem(`oass_custom_avatar_${user.id}`);
    const customCover = localStorage.getItem(`oass_custom_cover_${user.id}`);
    let updated = { ...user };
    if (customAvatar !== null && customAvatar !== undefined) {
      updated.avatarUrl = customAvatar;
    }
    if (customCover !== null && customCover !== undefined) {
      updated.coverUrl = customCover;
    }
    return updated;
  } catch {
    return user;
  }
}

interface DatabaseSyncResult {
  ok: boolean;
  authenticated: boolean;
  mode?: string;
  assignmentsCount: number;
  submissionsCount: number;
  error?: string;
}

// A refresh started before an admin save can return the old directory afterwards.
let directoryRevision = 0;
let inFlightDbSync: {
  token: string | null;
  userId: string;
  promise: Promise<DatabaseSyncResult>;
} | null = null;

// Storage API
export const storage = {
  init() {
    getItem(KEYS.USERS, INITIAL_USERS);
    getItem(KEYS.DEPARTMENTS, INITIAL_DEPARTMENTS);
    getItem(KEYS.COURSES, INITIAL_COURSES);
    getItem(KEYS.ASSIGNMENTS, INITIAL_ASSIGNMENTS);
    getItem(KEYS.SUBMISSIONS, []);
    getItem(KEYS.NOTIFICATIONS, INITIAL_NOTIFICATIONS);
    getItem(KEYS.AUDIT_LOGS, INITIAL_AUDIT_LOGS);
    getItem(KEYS.EMAIL_TEMPLATES, INITIAL_EMAIL_TEMPLATES);

    // Filter out any courses marked as deleted by the user
    const deletedCourseIds = getItem<string[]>('oass_deleted_course_ids', []);
    if (deletedCourseIds.length > 0) {
      const currentCourses = getItem<Course[]>(KEYS.COURSES, INITIAL_COURSES);
      const filtered = currentCourses.filter((c) => !deletedCourseIds.includes(c.id));
      setItem(KEYS.COURSES, filtered);
    }

    // Clean up old mock demo submissions so student starts with clean real-time history
    const storedSubs = getItem<Submission[]>(KEYS.SUBMISSIONS, []);
    const cleanSubs = storedSubs.filter(
      (s) =>
        !['sub-1', 'sub-2', 'sub-901', 'sub-902'].includes(s.id) &&
        s.fileName !== 'SujoyDutta_DBMS_BCNF.sql' &&
        s.fileName !== 'SujoyDutta_Python_Data_Pipeline.pdf'
    );
    if (cleanSubs.length !== storedSubs.length) {
      setItem(KEYS.SUBMISSIONS, cleanSubs);
    }

    // Clean up only obsolete dummy profiles (never strip active DB admin/student accounts)
    const removedLegacyIds = new Set([
      'user-stu-2',
      'user-stu-3',
      'user-stu-4',
    ]);
    const removedLegacyEmails = new Set([
      'sarah.jenkins@campus.edu',
      'marcus.brody@campus.edu',
    ]);

    let cleanUsers = getItem<User[]>(KEYS.USERS, INITIAL_USERS).filter(
      (u) => !removedLegacyIds.has(u.id) && !removedLegacyEmails.has((u.email || '').toLowerCase())
    );

    // Retain custom photos or fallback only if user has nothing
    cleanUsers = cleanUsers.map((u) => {
      const customAvatar = localStorage.getItem(`oass_custom_avatar_${u.id}`);
      if (customAvatar !== null) {
        return { ...u, avatarUrl: customAvatar };
      }
      return u;
    });

    // Ensure faculty members from INITIAL_USERS are present
    INITIAL_USERS.forEach((initU) => {
      if (initU.role === 'faculty') {
        const idx = cleanUsers.findIndex((u) => u.email === initU.email || u.id === initU.id);
        if (idx >= 0) {
          cleanUsers[idx] = { ...initU, ...cleanUsers[idx] };
        } else {
          cleanUsers.push(initU);
        }
      }
    });

    setItem(KEYS.USERS, cleanUsers);

    // Clean up any legacy dummy demo courses and auto-created assignments if present
    const legacyCourseIds = ['course-1', 'course-2', 'course-3', 'course-4', 'course-5'];
    const storedCourses = getItem<Course[]>(KEYS.COURSES, INITIAL_COURSES);
    let coursesUpdated = false;
    const cleanedCourses = storedCourses
      .filter((c) => !legacyCourseIds.includes(c.id))
      .map((c) => {
        let next = c;
        if (next.id === 'course-dbms' && (next.courseName === 'DBMS' || next.title === 'DBMS')) {
          coursesUpdated = true;
          next = {
            ...next,
            courseName: 'Database Management Systems',
            title: 'Database Management Systems',
          };
        }
        if (
          next.id === 'course-numerical' &&
          typeof next.description === 'string' &&
          next.description.includes('Root finding, and Numerical Integration.')
        ) {
          coursesUpdated = true;
          next = {
            ...next,
            description: next.description.replace(
              'Root finding, and Numerical Integration.',
              'Root Finding, and Numerical Integration.'
            ),
          };
        }
        return next;
      });
    if (cleanedCourses.length !== storedCourses.length || coursesUpdated) {
      setItem(KEYS.COURSES, cleanedCourses);
    }

    const legacyAsgIds = ['asg-1', 'asg-2', 'asg-3', 'asg-4', 'asg-5', 'asg-6'];
    const storedAsgs = getItem<Assignment[]>(KEYS.ASSIGNMENTS, INITIAL_ASSIGNMENTS);
    const cleanedAsgs = storedAsgs.filter(
      (a) =>
        !legacyAsgIds.includes(a.id) &&
        !legacyCourseIds.includes(a.courseId) &&
        !a.id.startsWith('asg-auto-')
    );
    if (cleanedAsgs.length !== storedAsgs.length) {
      setItem(KEYS.ASSIGNMENTS, cleanedAsgs);
    }

    // Strip any legacy plaintext passwords from storage only when present
    const strippedUsers = cleanUsers.map((u) => {
      if (u.password === undefined) return u;
      const { password, ...rest } = u;
      return rest as User;
    });
    if (cleanUsers.some((u) => u.password !== undefined)) {
      setItem(KEYS.USERS, strippedUsers);
    }
  },

  /**
   * Hydrates the client cache from the Express/MySQL backend with detailed auth/network status.
   * Deduplicates concurrent in-flight syncs to avoid flooding the API server.
   */
  async syncFromDatabaseDetailed(): Promise<DatabaseSyncResult> {
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      return {
        ok: false,
        authenticated: Boolean(getServerAuthToken()),
        assignmentsCount: this.getAssignments().length,
        submissionsCount: this.getSubmissions().length,
        error: 'Offline mode — showing saved data.',
      };
    }
    const token = getServerAuthToken();
    const activeUid = this.getCurrentUserId();
    if (inFlightDbSync && inFlightDbSync.token === token && inFlightDbSync.userId === activeUid) {
      return inFlightDbSync.promise;
    }

    const sessionChanged = () => token !== getServerAuthToken() || activeUid !== this.getCurrentUserId();
    const superseded: DatabaseSyncResult = {
      ok: false, authenticated: false, assignmentsCount: 0, submissionsCount: 0,
      error: 'The sign-in session changed during refresh. Refresh again to load the current account.',
    };
    const fetchStartedAtMs = Date.now();
    const revisionAtStart = directoryRevision;
    const promise = (async () => {
      const { response, error } = await fetchBootstrapResponseDetailedFromApi();
      if (sessionChanged()) return superseded;
      if (!response) {
        return {
          ok: false,
          authenticated: false,
          assignmentsCount: 0,
          submissionsCount: 0,
          error: error || 'Could not reach backend server.',
        };
      }

      const { authenticated, mode, data } = response;
      if (!authenticated) {
        // A public catalog has no enrollment data. Preserve the signed-in user's cache.
        if (!activeUid && !token) {
          if (data.departments.length > 0) setItem(KEYS.DEPARTMENTS, data.departments);
          if (data.courses.length > 0) setItem(KEYS.COURSES, data.courses);
          if (Array.isArray(data.portalFeedback)) {
            setItem(KEYS.FEEDBACK, data.portalFeedback);
          }
          if (data.liveActivity) {
            setItem(KEYS.LIVE_ACTIVITY, data.liveActivity);
          }
        } else if (activeUid && typeof window !== 'undefined') {
          window.dispatchEvent(new CustomEvent('oass:server-auth-invalid'));
        }
        if (typeof window !== 'undefined') {
          window.dispatchEvent(new CustomEvent('oass:db-synced'));
        }
        return {
          ok: true,
          authenticated: false,
          mode,
          assignmentsCount: 0,
          submissionsCount: 0,
        };
      }

      // Retry any locally queued submissions belonging to the active user
      const pendingSubs = getItem<Submission[]>(KEYS.PENDING_SUBMISSIONS, []);
      const remainingPending: Submission[] = [];
      const serverSubIds = new Set((data.submissions || []).map((s) => s.id));
      for (const pending of pendingSubs) {
        if (serverSubIds.has(pending.id)) {
          continue;
        }
        if (!activeUid || pending.studentId !== activeUid) {
          remainingPending.push(pending);
          continue;
        }
        const res = await syncSubmissionToApi(pending);
        if (sessionChanged()) return superseded;
        if (res.success) {
          serverSubIds.add(pending.id);
          data.submissions = [pending, ...(data.submissions || [])];
        } else {
          remainingPending.push(pending);
        }
      }
      setItem(KEYS.PENDING_SUBMISSIONS, remainingPending);

      // Merge only the active user's still-pending local submissions (never leak across users)
      const mergedSubmissions = [...(data.submissions || [])];
      for (const pending of remainingPending) {
        if (
          pending.studentId === activeUid &&
          !mergedSubmissions.some((s) => s.id === pending.id)
        ) {
          mergedSubmissions.unshift(pending);
        }
      }

      // Preserve active user record if missing from server user list
      const snapshot = this.getCurrentUserSnapshot();
      const mergedUsers = data.users.length > 0 ? [...data.users] : [...INITIAL_USERS];
      if (snapshot && !mergedUsers.some((u) => u.id === snapshot.id)) {
        mergedUsers.unshift(snapshot);
      }

      const activeRole =
        snapshot?.role || mergedUsers.find((u) => u.id === activeUid)?.role;

      if (revisionAtStart === directoryRevision) {
        setItem(KEYS.DEPARTMENTS, data.departments);
        setItem(KEYS.USERS, mergedUsers);
      }
      setItem(KEYS.COURSES, data.courses);
      setItem(KEYS.ASSIGNMENTS, data.assignments);
      setItem(KEYS.SUBMISSIONS, mergedSubmissions);
      mergeServerNotificationsIntoLocal(
        data.notifications || [],
        activeUid,
        activeRole,
        fetchStartedAtMs
      );
      setItem(KEYS.AUDIT_LOGS, data.auditLogs);
      if (data.emailTemplates.length > 0) setItem(KEYS.EMAIL_TEMPLATES, data.emailTemplates);
      if (Array.isArray(data.portalFeedback)) {
        setItem(KEYS.FEEDBACK, data.portalFeedback);
      }
      if (data.liveActivity) {
        setItem(KEYS.LIVE_ACTIVITY, data.liveActivity);
      }

      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('oass:db-synced'));
        window.dispatchEvent(new CustomEvent('oass:feedback-updated'));
      }
      return {
        ok: true,
        authenticated: true,
        mode,
        assignmentsCount: data.assignments.length,
        submissionsCount: mergedSubmissions.length,
      };
    })();
    inFlightDbSync = { token, userId: activeUid, promise };

    try {
      return await promise;
    } finally {
      if (inFlightDbSync?.promise === promise) inFlightDbSync = null;
    }
  },

  /**
   * Hydrates the client cache from the Express/MySQL backend when available.
   */
  async syncFromDatabase(): Promise<boolean> {
    const res = await this.syncFromDatabaseDetailed();
    return res.ok;
  },

  resetAll() {
    localStorage.setItem(KEYS.USERS, JSON.stringify(INITIAL_USERS));
    localStorage.setItem(KEYS.DEPARTMENTS, JSON.stringify(INITIAL_DEPARTMENTS));
    localStorage.setItem(KEYS.COURSES, JSON.stringify(INITIAL_COURSES));
    localStorage.setItem(KEYS.ASSIGNMENTS, JSON.stringify(INITIAL_ASSIGNMENTS));
    localStorage.setItem(KEYS.SUBMISSIONS, JSON.stringify(INITIAL_SUBMISSIONS));
    localStorage.setItem(KEYS.NOTIFICATIONS, JSON.stringify(INITIAL_NOTIFICATIONS));
    localStorage.setItem(KEYS.AUDIT_LOGS, JSON.stringify(INITIAL_AUDIT_LOGS));
    localStorage.setItem(KEYS.EMAIL_TEMPLATES, JSON.stringify(INITIAL_EMAIL_TEMPLATES));
  },

  resetToDefaults() {
    this.resetAll();
  },

  // Current session user lookup
  getCurrentUser(): User | undefined {
    const uid = this.getCurrentUserId();
    if (!uid) return undefined;
    const users = getItem<User[]>(KEYS.USERS, INITIAL_USERS);
    const found = users.find((u) => u.id === uid);
    if (found) return hydrateUserCustomPhotos(found);
    const snapshot = this.getCurrentUserSnapshot();
    if (snapshot && snapshot.id === uid) return hydrateUserCustomPhotos(snapshot);
    return undefined;
  },

  // Users (Role-aware Least Privilege Field-Level Filtering)
  getUsers(requester?: User | { id?: string; role?: string } | null): User[] {
    const activeRequester = requester || this.getCurrentUser();
    const list = getItem<User[]>(KEYS.USERS, INITIAL_USERS);
    return list.map((u) => {
      const hydrated = hydrateUserCustomPhotos(u);
      const sanitized = filterUserDataForClient(hydrated, activeRequester);
      return {
        ...sanitized,
        createdAt: sanitized.createdAt || sanitized.joinedDate,
      } as User;
    });
  },

  getUserById(id: string, requester?: User | { id?: string; role?: string } | null): User | undefined {
    const activeRequester = requester || this.getCurrentUser();
    const users = getItem<User[]>(KEYS.USERS, INITIAL_USERS);
    const found = users.find((u) => u.id === id);
    if (!found) return undefined;
    const hydrated = hydrateUserCustomPhotos(found);
    return filterUserDataForClient(hydrated, activeRequester) as User;
  },

  getUserByEmail(email: string): User | undefined {
    if (!email) return undefined;
    const term = email.trim().toLowerCase();
    const rawUsers = getItem<User[]>(KEYS.USERS, INITIAL_USERS);

    // Exact match only: primary email, alternate email, student ID number, or employee ID number
    const directMatch = rawUsers.find(
      (u) =>
        (u.email || '').toLowerCase() === term ||
        (u.alternateEmail && u.alternateEmail.toLowerCase() === term) ||
        (u.studentIdNumber && u.studentIdNumber.toLowerCase() === term) ||
        (u.employeeIdNumber && u.employeeIdNumber.toLowerCase() === term)
    );
    if (directMatch) {
      const hydrated = hydrateUserCustomPhotos(directMatch);
      return filterUserDataForClient(hydrated, { id: hydrated.id, role: hydrated.role }) as User;
    }

    return undefined;
  },

  /**
   * Secure Credential Verification (Zero Password Exposure)
   */
  async verifyUserCredentials(userIdOrEmail: string, plainPassword: string): Promise<boolean> {
    if (!userIdOrEmail || !plainPassword) return false;
    const user = this.getUserById(userIdOrEmail) || this.getUserByEmail(userIdOrEmail);
    if (!user) return false;

    const cleanPass = plainPassword.trim();
    if (!cleanPass) return false;

    const storedHash = getStoredCredentialHash(user.id);
    if (!storedHash) return false;

    return verifyPassword(cleanPass, storedHash);
  },

  async createUser(userData: Partial<User>, creator?: User) {
    const id = userData.id || `user-${userData.role}-${secureRandomHex(8)}`;

    const rawPassword = typeof userData.password === 'string' ? userData.password.trim() : '';
    const isAlreadyHashed =
      rawPassword.startsWith('pbkdf2:') || /^[a-f0-9]{64}$/i.test(rawPassword);

    const newUser: User = {
      id,
      name: userData.name || '',
      email: userData.email || '',
      role: userData.role || 'student',
      avatarUrl:
        userData.avatarUrl ||
        'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=120&auto=format&fit=crop&q=80',
      status: userData.status || 'active',
      phone: userData.phone,
      departmentId: userData.departmentId || '',
      departmentName: userData.departmentName,
      studentIdNumber: userData.studentIdNumber,
      employeeIdNumber: userData.employeeIdNumber,
      semester: userData.semester,
      program: userData.program,
      designation: userData.designation,
      joinedDate: new Date().toISOString(),
      createdAt: new Date().toISOString(),
    };

    const result = await saveDirectoryRecord('/users', {
      ...newUser,
      ...(isAlreadyHashed ? { passwordHash: rawPassword } : { password: rawPassword }),
    });
    if (result.institutionalId) {
      if (newUser.role === 'student') newUser.studentIdNumber = result.institutionalId;
      else newUser.employeeIdNumber = result.institutionalId;
    }
    directoryRevision++;
    this.saveUser(newUser, creator, true);
    if (rawPassword) setStoredCredentialHash(id, isAlreadyHashed ? rawPassword : await hashPassword(rawPassword));

    if (creator) {
      this.addAuditLog({
        userId: creator.id,
        userName: creator.name,
        userRole: creator.role,
        action: 'USER_CREATED',
        entityType: 'User',
        entityId: id,
        details: `Provisioned user account for ${newUser.name} ([REDACTED]) as ${newUser.role}`,
        ipAddress: '127.0.0.1',
      });
    }

    return { user: newUser, mode: result.mode };
  },

  async updateUser(id: string, updates: Partial<User>, updater?: User) {
    const users = getItem<User[]>(KEYS.USERS, INITIAL_USERS);
    const index = users.findIndex((u) => u.id === id);
    if (index < 0) throw new Error('User not found');

    const resolvedUpdater = updater || this.getCurrentUser();
    if (!resolvedUpdater) {
      throw new Error('Unauthorized: Authentication required to update user accounts.');
    }

    // Privilege Escalation Guard
    if (resolvedUpdater.role !== 'admin') {
      if (resolvedUpdater.id !== id) {
        throw new Error('Unauthorized: You cannot modify other user accounts.');
      }
      // Non-administrators cannot modify security-critical attributes
      const forbiddenFields: (keyof User)[] = [
        'role',
        'status',
        'departmentId',
        'departmentName',
        'program',
        'designation',
        'studentIdNumber',
        'employeeIdNumber',
        'facultyInviteCode',
        'id',
      ];
      for (const field of forbiddenFields) {
        if (field in updates && (updates as any)[field] !== users[index][field]) {
          throw new Error(`Unauthorized: Modifying administrative attribute "${field}" is strictly forbidden.`);
        }
      }
    }

    const { password, ...safeUpdates } = updates;
    const cleanPass = typeof password === 'string' ? password.trim() : '';
    const isHashed = cleanPass.startsWith('pbkdf2:') || /^[a-f0-9]{64}$/i.test(cleanPass);
    if (cleanPass && !isHashed && cleanPass.length < 6) {
      throw new Error('Password must be at least 6 characters long.');
    }

    // Sanitize user inputs
    if (safeUpdates.name) safeUpdates.name = sanitizeTextInput(safeUpdates.name);
    if (safeUpdates.phone) safeUpdates.phone = sanitizeTextInput(safeUpdates.phone);
    if (safeUpdates.program) safeUpdates.program = sanitizeTextInput(safeUpdates.program);

    const updated = { ...users[index], ...safeUpdates, id };
    // A status-only update may be based on an older directory snapshot.
    const result = await saveDirectoryRecord('/users', {
      ...updated,
      departmentId: safeUpdates.departmentId,
      program: safeUpdates.program,
      designation: safeUpdates.designation,
    });
    directoryRevision++;
    this.saveUser(updated, resolvedUpdater, true);

    this.addAuditLog({
      userId: resolvedUpdater.id,
      userName: resolvedUpdater.name,
      userRole: resolvedUpdater.role,
      action: 'USER_UPDATED',
      entityType: 'User',
      entityId: id,
      details: `Updated user profile/status for ${updated.name}`,
      ipAddress: '127.0.0.1',
    });

    if (cleanPass) {
      await resetDirectoryPassword(id, isHashed ? { passwordHash: cleanPass } : { newPassword: cleanPass });
      setStoredCredentialHash(id, isHashed ? cleanPass : await hashPassword(cleanPass));
    }
    return { user: updated, mode: result.mode };
  },

  updateUserPassword(
    userId: string,
    newPasswordHash: string,
    authContext?: { currentPassword?: string; newPassword?: string; actorId?: string }
  ): boolean {
    const users = getItem<User[]>(KEYS.USERS, INITIAL_USERS);
    const index = users.findIndex((u) => u.id === userId);

    // Secure: Store hash in isolated credentials store, remove from user record
    setStoredCredentialHash(userId, newPasswordHash);
    if (authContext?.currentPassword || authContext?.actorId) {
      syncToApi(`/users/${userId}/password`, 'PATCH', {
        ...(authContext.currentPassword ? { currentPassword: authContext.currentPassword } : {}),
        ...(authContext.newPassword ? { newPassword: authContext.newPassword } : { passwordHash: newPasswordHash }),
        ...(authContext.actorId ? { actorId: authContext.actorId } : {}),
      });
    }
    if (index >= 0 && users[index].password) {
      delete users[index].password;
      setItem(KEYS.USERS, users);
    }
    return index >= 0;
  },

  saveUser(user: User, caller?: User, skipApiSync = false): User {
    const users = getItem<User[]>(KEYS.USERS, INITIAL_USERS);
    const { password, passwordHash: _ph, adminPasskey, ...safeUser } = user as User & {
      adminPasskey?: string;
      passwordHash?: string;
    };
    if (password) {
      setStoredCredentialHash(user.id, password);
    }

    const resolvedCaller = caller || this.getCurrentUser();
    const index = users.findIndex((u) => u.id === safeUser.id);

    // Prevent privilege escalation if existing user role is being modified by non-admin
    if (index >= 0 && resolvedCaller && resolvedCaller.role !== 'admin') {
      if (users[index].role !== safeUser.role) {
        throw new Error('Unauthorized: Role alteration is restricted to system administrators.');
      }
      if (users[index].status !== safeUser.status) {
        throw new Error('Unauthorized: Status alteration is restricted to system administrators.');
      }
    }

    if (index >= 0) {
      users[index] = safeUser as User;
    } else {
      users.unshift(safeUser as User);
    }
    setItem(KEYS.USERS, users);

    if (!skipApiSync) {
      syncToApi('/users', 'POST', {
        ...safeUser,
        passwordHash: password,
        ...(adminPasskey ? { adminPasskey } : {}),
        ...(resolvedCaller?.id ? { actorId: resolvedCaller.id } : {}),
      });
    }
    return safeUser as User;
  },

  deleteUser(id: string, deleter?: User, skipRemote = false): boolean {
    const resolvedDeleter = deleter || this.getCurrentUser();
    if (resolvedDeleter && resolvedDeleter.role !== 'admin') {
      throw new Error('Unauthorized: Only system administrators can delete user accounts.');
    }
    if (resolvedDeleter && id === resolvedDeleter.id) {
      throw new Error('Action Denied: Administrator self-deletion is forbidden.');
    }

    const targetUser = this.getUserById(id);
    if (targetUser?.role === 'admin') {
      throw new Error('Action Denied: Administrator accounts cannot be deleted.');
    }

    const users = this.getUsers().filter((u) => u.id !== id);
    setItem(KEYS.USERS, users);
    removeStoredCredential(id);

    if (targetUser) {
      if (!skipRemote) {
        void completeAccountDeletionOnServer(id, {
          userName: targetUser.name,
          userEmail: targetUser.email,
          userRole: targetUser.role,
          studentIdNumber: targetUser.studentIdNumber,
          departmentName: targetUser.departmentName,
          deletedBy: resolvedDeleter?.name || 'Administrator',
          actorId: resolvedDeleter?.id,
        });
      }
      try {
        if (typeof localStorage !== 'undefined') localStorage.removeItem('oass_deleted_users_v1');
      } catch {}
      const minimalDeletedUser = {
        id: targetUser.id,
        name: targetUser.name,
        email: targetUser.email,
        role: targetUser.role,
        departmentId: targetUser.departmentId,
        departmentName: targetUser.departmentName,
        status: targetUser.status,
      };
      let deletedArchive: any[] = [];
      try {
        const raw = sessionStorage.getItem('oass_deleted_users_v1');
        deletedArchive = raw ? JSON.parse(raw) : [];
      } catch {
        deletedArchive = [];
      }
      deletedArchive.unshift({
        user: minimalDeletedUser,
        deletedAt: new Date().toISOString(),
        deletedBy: resolvedDeleter?.name || 'Administrator',
      });
      try {
        sessionStorage.setItem('oass_deleted_users_v1', JSON.stringify(deletedArchive.slice(0, 50)));
      } catch {}

      this.addAuditLog({
        userId: resolvedDeleter?.id || 'admin',
        userName: resolvedDeleter?.name || 'Administrator',
        userRole: resolvedDeleter?.role || 'admin',
        action: 'USER_DELETED',
        entityType: 'User',
        entityId: id,
        details: `De-provisioned user account ID ${id} (${targetUser.name}) [Undo Available]`,
        ipAddress: '127.0.0.1',
      });
    }
    return true;
  },

  async deleteUserAsync(id: string, deleter?: User): Promise<{ success: boolean; error?: string }> {
    const resolvedDeleter = deleter || this.getCurrentUser();
    const targetUser = this.getUserById(id);
    this.deleteUser(id, resolvedDeleter || undefined, true);
    if (!targetUser) {
      return { success: true };
    }
    const serverRes = await completeAccountDeletionOnServer(id, {
      userName: targetUser.name,
      userEmail: targetUser.email,
      userRole: targetUser.role,
      studentIdNumber: targetUser.studentIdNumber || targetUser.employeeIdNumber,
      departmentName: targetUser.departmentName,
      deletedBy: resolvedDeleter?.name || 'Administrator',
      actorId: resolvedDeleter?.id,
    });
    return serverRes;
  },

  /**
   * GDPR / FERPA Compliant Account Deletion & Right to be Forgotten.
   * Permanently erases or anonymizes all personal identifiers, submissions, and credentials.
   */
  purgeUserPersonalData(userId: string): { success: boolean; message: string } {
    const user = this.getUserById(userId);
    if (!user) return { success: false, message: 'User record not found.' };

    // 1. Remove credentials from isolated credential vault
    removeStoredCredential(userId);

    // 2. Anonymize user submissions
    const submissions = this.getSubmissions();
    const updatedSubmissions = submissions.map((sub) => {
      if (sub.studentId === userId) {
        return {
          ...sub,
          studentName: '[Deactivated Student Record]',
          comments: '',
          grade: sub.grade
            ? {
              ...sub.grade,
              feedback: '[Archived Evaluation]',
              internalNotes: '',
              privateNotes: '',
            }
            : undefined,
        };
      }
      return sub;
    });
    setItem(KEYS.SUBMISSIONS, updatedSubmissions);

    // 3. Un-enroll user from all active courses
    const courses = this.getCourses();
    const updatedCourses = courses.map((course) => ({
      ...course,
      enrolledStudentIds: (course.enrolledStudentIds || []).filter((id) => id !== userId),
    }));
    setItem(KEYS.COURSES, updatedCourses);

    // 4. Remove user notifications
    const allNotifications = getItem<AppNotification[]>(KEYS.NOTIFICATIONS, INITIAL_NOTIFICATIONS);
    setItem(
      KEYS.NOTIFICATIONS,
      allNotifications.filter((n) => n.userId !== userId)
    );

    // 5. Remove user record from user directory
    const users = getItem<User[]>(KEYS.USERS, INITIAL_USERS).filter((u) => u.id !== userId);
    setItem(KEYS.USERS, users);
    const activeActorId = this.getCurrentUser()?.id;
    syncToApi(`/users/${userId}`, 'DELETE', activeActorId ? { actorId: activeActorId } : undefined);

    // 6. Log compliance audit event with zero PII
    this.addAuditLog({
      userId: 'system',
      userName: 'Privacy Officer / System',
      userRole: 'admin',
      action: 'USER_DATA_PURGED',
      entityType: 'User',
      entityId: userId,
      details: `Permanent GDPR/FERPA Right-to-be-Forgotten data erasure fulfilled for Account ID: ${userId}`,
      ipAddress: '127.0.0.1',
    });

    // 7. Clear session if deleted user was active
    if (this.getCurrentUserId() === userId) {
      this.setCurrentUserId('');
      removeSessionToken();
    }

    return { success: true, message: 'Personal data and account successfully purged.' };
  },

  // Current session user (persists across page refreshes & tabs until explicit logout)
  getCurrentUserId(): string {
    try {
      if (typeof sessionStorage !== 'undefined') {
        const fromSession = sessionStorage.getItem(KEYS.CURRENT_USER_ID);
        if (fromSession) return fromSession;
      }
      if (typeof localStorage !== 'undefined') {
        const fromLocal = localStorage.getItem(KEYS.CURRENT_USER_ID);
        if (fromLocal) {
          if (typeof sessionStorage !== 'undefined') {
            sessionStorage.setItem(KEYS.CURRENT_USER_ID, fromLocal);
          }
          return fromLocal;
        }
      }
    } catch {}
    return '';
  },

  setCurrentUserId(id: string, persist = true): void {
    try {
      if (typeof sessionStorage !== 'undefined') {
        if (id) {
          sessionStorage.setItem(KEYS.CURRENT_USER_ID, id);
        } else {
          sessionStorage.removeItem(KEYS.CURRENT_USER_ID);
        }
      }
      if (typeof localStorage !== 'undefined') {
        if (id && persist) {
          localStorage.setItem(KEYS.CURRENT_USER_ID, id);
        } else {
          localStorage.removeItem(KEYS.CURRENT_USER_ID);
        }
      }
    } catch {}
  },

  getCurrentUserSnapshot(): User | undefined {
    try {
      const raw =
        (typeof sessionStorage !== 'undefined' && sessionStorage.getItem(KEYS.CURRENT_USER_SNAPSHOT)) ||
        (typeof localStorage !== 'undefined' && localStorage.getItem(KEYS.CURRENT_USER_SNAPSHOT)) ||
        '';
      if (!raw) return undefined;
      const parsed = JSON.parse(raw) as User;
      return parsed?.id ? hydrateUserCustomPhotos(parsed) : undefined;
    } catch {
      return undefined;
    }
  },

  setCurrentUserSnapshot(user: User | null, persist = true): void {
    try {
      if (!user) {
        if (typeof sessionStorage !== 'undefined') sessionStorage.removeItem(KEYS.CURRENT_USER_SNAPSHOT);
        if (typeof localStorage !== 'undefined') localStorage.removeItem(KEYS.CURRENT_USER_SNAPSHOT);
        return;
      }
      const { password: _p, ...safeSnapshot } = user as User & { password?: string };
      const serialized = JSON.stringify(safeSnapshot);
      if (typeof sessionStorage !== 'undefined') {
        sessionStorage.setItem(KEYS.CURRENT_USER_SNAPSHOT, serialized);
      }
      if (typeof localStorage !== 'undefined') {
        if (persist) {
          localStorage.setItem(KEYS.CURRENT_USER_SNAPSHOT, serialized);
        } else {
          localStorage.removeItem(KEYS.CURRENT_USER_SNAPSHOT);
        }
      }
    } catch {}
  },

  clearSensitiveCaches(): void {
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.removeItem(KEYS.SUBMISSIONS);
        localStorage.removeItem(KEYS.AUDIT_LOGS);
        localStorage.removeItem(KEYS.NOTIFICATIONS);
        localStorage.removeItem(KEYS.CURRENT_USER_SNAPSHOT);
        localStorage.removeItem('oass_deleted_users_v1');
      }
      if (typeof sessionStorage !== 'undefined') {
        sessionStorage.removeItem(KEYS.CURRENT_USER_SNAPSHOT);
        sessionStorage.removeItem('oass_deleted_users_v1');
      }
    } catch {}
  },

  // Departments
  getDepartments(): Department[] {
    const list = getItem<Department[]>(KEYS.DEPARTMENTS, INITIAL_DEPARTMENTS);
    return list.map((d) => ({
      ...d,
      headOfDepartment: d.headOfDepartment || d.head,
    }));
  },

  async createDepartment(deptData: Partial<Department>, creator?: User) {
    const resolvedCreator = creator || this.getCurrentUser();
    if (!resolvedCreator || resolvedCreator.role !== 'admin') {
      throw new Error('Unauthorized: Only system administrators can create academic departments.');
    }

    const id = deptData.id || `dept-${Date.now()}`;
    const newDept: Department = {
      id,
      name: sanitizeTextInput(deptData.name || ''),
      code: sanitizeTextInput(deptData.code || '').toUpperCase(),
      head: sanitizeTextInput(deptData.head || deptData.headOfDepartment || ''),
      headOfDepartment: sanitizeTextInput(deptData.headOfDepartment || deptData.head || ''),
      building: deptData.building ? sanitizeTextInput(deptData.building) : undefined,
      contactEmail: deptData.contactEmail?.trim().toLowerCase(),
      description: deptData.description ? sanitizeTextInput(deptData.description) : undefined,
      status: 'active',
      coursesCount: 0,
    };
    const saved = await this.saveDepartment(newDept, resolvedCreator);

    this.addAuditLog({
      userId: resolvedCreator.id,
      userName: resolvedCreator.name,
      userRole: resolvedCreator.role,
      action: 'DEPARTMENT_CREATED',
      entityType: 'Department',
      entityId: id,
      details: `Created department ${newDept.name} (${newDept.code})`,
      ipAddress: '127.0.0.1',
    });

    return saved;
  },

  async updateDepartment(id: string, updates: Partial<Department>, updater?: User) {
    const resolvedUpdater = updater || this.getCurrentUser();
    if (!resolvedUpdater || resolvedUpdater.role !== 'admin') {
      throw new Error('Unauthorized: Only system administrators can update academic departments.');
    }

    const depts = this.getDepartments();
    const index = depts.findIndex((d) => d.id === id);
    if (index < 0) throw new Error('Department not found');

    const updated = {
      ...depts[index],
      ...updates,
      head: updates.headOfDepartment ?? updates.head ?? depts[index].head,
      headOfDepartment: updates.headOfDepartment ?? updates.head ?? depts[index].headOfDepartment,
    };
    const saved = await this.saveDepartment(updated, resolvedUpdater);

    this.addAuditLog({
      userId: resolvedUpdater.id,
      userName: resolvedUpdater.name,
      userRole: resolvedUpdater.role,
      action: 'DEPARTMENT_UPDATED',
      entityType: 'Department',
      entityId: id,
      details: `Updated department info for ${updated.name}`,
      ipAddress: '127.0.0.1',
    });

    return saved;
  },

  async saveDepartment(dept: Department, caller?: User) {
    const resolved = caller || this.getCurrentUser();
    if (!resolved || resolved.role !== 'admin') {
      throw new Error('Unauthorized: Administrator privilege required.');
    }
    const result = await saveDirectoryRecord('/departments', dept);
    directoryRevision++;
    const head = result.headName || dept.head;
    const department = { ...dept, head, headOfDepartment: head };
    const depts = this.getDepartments();
    const index = depts.findIndex(d => d.id === dept.id);
    if (index >= 0) depts[index] = department;
    else depts.push(department);
    setItem(KEYS.DEPARTMENTS, depts);

    const users = getItem<User[]>(KEYS.USERS, INITIAL_USERS);
    setItem(KEYS.USERS, users.map(user => {
      if (user.id === result.facultyId && user.role === 'faculty') {
        return { ...user, departmentId: dept.id, departmentName: dept.name, program: dept.name,
          designation: 'Department Chair / Focal Member' };
      }
      return user.departmentId === dept.id ? { ...user, departmentName: dept.name } : user;
    }));
    return { department, facultyId: result.facultyId, mode: result.mode };
  },

  deleteDepartment(id: string, deleter?: User): boolean {
    const resolvedDeleter = deleter || this.getCurrentUser();
    if (resolvedDeleter && resolvedDeleter.role !== 'admin') {
      throw new Error('Unauthorized: Only system administrators can delete academic departments.');
    }

    // Reassign active courses to default dept-1
    const courses = this.getCourses();
    const updatedCourses = courses.map((c) => (c.departmentId === id ? { ...c, departmentId: 'dept-1' } : c));
    setItem(KEYS.COURSES, updatedCourses);

    const depts = this.getDepartments().filter((d) => d.id !== id);
    setItem(KEYS.DEPARTMENTS, depts);
    syncToApi(`/departments/${id}`, 'DELETE');
    this.addAuditLog({
      userId: resolvedDeleter?.id || 'admin',
      userName: resolvedDeleter?.name || 'Administrator',
      userRole: resolvedDeleter?.role || 'admin',
      action: 'DEPARTMENT_DELETED',
      entityType: 'Department',
      entityId: id,
      details: `Deleted department ${id} and reassigned active courses`,
      ipAddress: '127.0.0.1',
    });
    return true;
  },

  getDeletedUsers(): any[] {
    const current = this.getCurrentUser();
    if (!current || current.role !== 'admin') return [];
    try {
      if (typeof localStorage !== 'undefined') localStorage.removeItem('oass_deleted_users_v1');
      const raw = sessionStorage.getItem('oass_deleted_users_v1');
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  },

  restoreDeletedUser(id: string, restorer?: User): { success: boolean; message: string; restoredUser?: User } {
    const resolvedRestorer = restorer || this.getCurrentUser();
    if (resolvedRestorer && resolvedRestorer.role !== 'admin') {
      throw new Error('Unauthorized: Only system administrators can restore deleted users.');
    }

    let deletedArchive: any[] = [];
    try {
      const raw = sessionStorage.getItem('oass_deleted_users_v1');
      deletedArchive = raw ? JSON.parse(raw) : [];
    } catch {
      deletedArchive = [];
    }
    const entryIndex = deletedArchive.findIndex((item) => item.user.id === id);
    if (entryIndex < 0) {
      return { success: false, message: 'Archived user record not found for restoration.' };
    }

    const archivedItem = deletedArchive[entryIndex];
    const restoredUser: User = archivedItem.user;

    // Remove from archive
    deletedArchive.splice(entryIndex, 1);
    try {
      sessionStorage.setItem('oass_deleted_users_v1', JSON.stringify(deletedArchive));
    } catch {}

    // Add back to active users
    const users = getItem<User[]>(KEYS.USERS, INITIAL_USERS);
    if (!users.some((u) => u.id === restoredUser.id)) {
      users.unshift(restoredUser);
      setItem(KEYS.USERS, users);
    }

    this.addAuditLog({
      userId: resolvedRestorer?.id || 'admin',
      userName: resolvedRestorer?.name || 'Administrator',
      userRole: resolvedRestorer?.role || 'admin',
      action: 'USER_RESTORED',
      entityType: 'User',
      entityId: id,
      details: `Restored de-provisioned user account ID ${id} (${restoredUser.name}) via Undo action`,
      ipAddress: '127.0.0.1',
    });

    return { success: true, message: `User ${restoredUser.name} successfully restored.`, restoredUser };
  },

  // Courses
  getCourses(): Course[] {
    const list = getItem<Course[]>(KEYS.COURSES, INITIAL_COURSES);
    const deletedIds = getItem<string[]>('oass_deleted_course_ids', []);
    return list
      .filter((c) => !deletedIds.includes(c.id))
      .map((c) => {
        const facultyIds =
          Array.isArray(c.facultyIds) && c.facultyIds.length > 0
            ? c.facultyIds
            : c.facultyId
            ? [c.facultyId]
            : [];
        return {
          ...c,
          code: c.code || c.courseCode,
          title: c.title || c.courseName,
          facultyId: c.facultyId || facultyIds[0] || '',
          facultyIds,
          facultyName: c.facultyName || (c.facultyNames && c.facultyNames[0]) || '',
        };
      });
  },

  isCourseAssignedToFaculty(course: Course, facultyId: string): boolean {
    if (!course || !facultyId) return false;
    return (
      course.facultyId === facultyId ||
      (Array.isArray(course.facultyIds) && course.facultyIds.includes(facultyId))
    );
  },

  isCourseVisibleToStudent(course: Course, student: User): boolean {
    if (!course || !student) return false;
    const isEnrolled =
      (Array.isArray(course.enrolledStudentIds) && course.enrolledStudentIds.includes(student.id)) ||
      (Array.isArray(student.enrolledCourseIds) && student.enrolledCourseIds.includes(course.id));
    if (!student.departmentId || !course.departmentId) return true;
    return course.departmentId === student.departmentId || isEnrolled;
  },

  getCoursesForUser(requester?: User): Course[] {
    const active = requester || this.getCurrentUser();
    const all = this.getCourses();
    if (!active) return [];
    if (active.role === 'admin') return all;
    if (active.role === 'faculty') {
      return all.filter((c) => this.isCourseAssignedToFaculty(c, active.id));
    }
    return all.filter((c) => this.isCourseVisibleToStudent(c, active));
  },

  getAssignedFacultyForCourseOrAssignment(
    courseId?: string,
    assignmentId?: string,
    fallbackNames?: string[]
  ): {
    names: string[];
    primaryName: string;
    facultyIds: string[];
    departmentId?: string;
    departmentName?: string;
  } {
    const courses = this.getCourses();
    const users = getItem<User[]>(KEYS.USERS, INITIAL_USERS);
    const assignments = getItem<Assignment[]>(KEYS.ASSIGNMENTS, INITIAL_ASSIGNMENTS);
    const course = courseId ? courses.find((c) => c.id === courseId) : undefined;
    const assignment = assignmentId ? assignments.find((a) => a.id === assignmentId) : undefined;

    const rawIds =
      course?.facultyIds && course.facultyIds.length > 0
        ? course.facultyIds
        : course?.facultyId
        ? [course.facultyId]
        : assignment?.facultyId
        ? [assignment.facultyId]
        : [];
    const facultyIds = Array.from(new Set(rawIds.filter(Boolean)));

    const userNames = facultyIds
      .map((fid) => users.find((u) => u.id === fid)?.name)
      .filter((n): n is string => Boolean(n && n.trim()));

    const courseNames =
      Array.isArray(course?.facultyNames) && course.facultyNames.length > 0
        ? course.facultyNames.filter((n) => n && n.trim())
        : course?.facultyName
        ? [course.facultyName]
        : [];

    const names = Array.from(
      new Set(
        userNames.length > 0
          ? userNames
          : courseNames.length > 0
          ? courseNames
          : assignment?.facultyName
          ? [assignment.facultyName]
          : (fallbackNames || []).filter((n) => n && n.trim())
      )
    );

    const departments = this.getDepartments();
    const deptObj = course?.departmentId
      ? departments.find((d) => d.id === course.departmentId)
      : undefined;

    return {
      names,
      primaryName: names[0] || 'Assigned Department Faculty',
      facultyIds,
      departmentId: course?.departmentId,
      departmentName: course?.departmentName || deptObj?.name,
    };
  },

  getCourseById(id: string): Course | undefined {
    return this.getCourses().find((c) => c.id === id);
  },

  async syncCourseToServer(course: Course): Promise<{ success: boolean; error?: string }> {
    return syncCourseToApi(course);
  },

  createCourse(courseData: Partial<Course>, creator?: User): Course {
    const resolvedCreator = creator || this.getCurrentUser();
    if (!resolvedCreator) {
      throw new Error('Unauthorized: Authentication required to create a course.');
    }

    const courses = this.getCourses();
    const allUsers = getItem<User[]>(KEYS.USERS, INITIAL_USERS);
    const departments = this.getDepartments();
    const id = courseData.id || `course-${Date.now()}`;
    const code = sanitizeTextInput(courseData.code || courseData.courseCode || '').toUpperCase();
    const title = sanitizeTextInput(courseData.title || courseData.courseName || '');

    const rawFacultyIds =
      resolvedCreator.role === 'faculty'
        ? [resolvedCreator.id]
        : Array.isArray(courseData.facultyIds) && courseData.facultyIds.length > 0
        ? courseData.facultyIds
        : courseData.facultyId
        ? [courseData.facultyId]
        : resolvedCreator.role === 'admin'
        ? []
        : [resolvedCreator.id];
    const facultyIds = Array.from(new Set(rawFacultyIds.filter(Boolean)));
    const facultyId = facultyIds[0] || '';
    const resolvedFacultyNames = facultyIds
      .map((fid) => allUsers.find((u) => u.id === fid)?.name)
      .filter((n): n is string => Boolean(n));
    const facultyNames =
      resolvedFacultyNames.length > 0
        ? resolvedFacultyNames
        : Array.isArray(courseData.facultyNames) && courseData.facultyNames.length > 0
        ? courseData.facultyNames
        : courseData.facultyName
        ? [courseData.facultyName]
        : resolvedCreator.role === 'faculty'
        ? [resolvedCreator.name]
        : [];
    const facultyName = facultyNames[0] || (resolvedCreator.role === 'admin' ? 'Unassigned' : resolvedCreator.name);

    const resolvedDept = departments.find((d) => d.id === courseData.departmentId);

    const initialEnrolled =
      resolvedCreator.role === 'student'
        ? Array.from(new Set([resolvedCreator.id, ...(courseData.enrolledStudentIds || [])]))
        : courseData.enrolledStudentIds || [];

    const newCourse: Course = {
      id,
      courseCode: code,
      code,
      courseName: title,
      title,
      departmentId: courseData.departmentId || '',
      departmentCode: courseData.departmentCode || resolvedDept?.code || '',
      departmentName: courseData.departmentName || resolvedDept?.name || '',
      semester: courseData.semester || 1,
      academicYear: courseData.academicYear || '2026-2027',
      facultyId,
      facultyIds,
      facultyName,
      facultyNames,
      enrolledStudentIds: initialEnrolled,
      description: courseData.description ? sanitizeTextInput(courseData.description) : '',
      syllabus: courseData.syllabus ? sanitizeTextInput(courseData.syllabus) : undefined,
      credits: courseData.credits || 3,
      status: 'active',
      documents: courseData.documents || [],
    };

    courses.push(newCourse);
    setItem(KEYS.COURSES, courses);
    syncToApi('/courses', 'POST', newCourse);

    // If student created the course, also update student's enrolledCourseIds in user record
    if (resolvedCreator.role === 'student') {
      const users = this.getUsers();
      const uIdx = users.findIndex((u) => u.id === resolvedCreator.id);
      if (uIdx >= 0) {
        const enrolled = users[uIdx].enrolledCourseIds || [];
        if (!enrolled.includes(id)) {
          users[uIdx] = { ...users[uIdx], enrolledCourseIds: [...enrolled, id] };
          setItem(KEYS.USERS, users);
        }
      }
    }

    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('oass:db-synced'));
    }

    this.addAuditLog({
      userId: resolvedCreator.id,
      userName: resolvedCreator.name,
      userRole: resolvedCreator.role,
      action: 'COURSE_CREATED',
      entityType: 'Course',
      entityId: id,
      details: `Created course catalog entry ${newCourse.code} (${newCourse.title})`,
      ipAddress: '127.0.0.1',
    });

    return newCourse;
  },

  updateCourse(id: string, updates: Partial<Course>, updater?: User): Course {
    const resolvedUpdater = updater || this.getCurrentUser();
    if (!resolvedUpdater) {
      throw new Error('Unauthorized: Authentication required.');
    }

    const courses = this.getCourses();
    const index = courses.findIndex((c) => c.id === id);
    if (index < 0) throw new Error('Course not found');

    const allUsers = getItem<User[]>(KEYS.USERS, INITIAL_USERS);
    const departments = this.getDepartments();
    const prev = courses[index];

    const code = updates.code || updates.courseCode || prev.code || prev.courseCode;
    const title = updates.title || updates.courseName || prev.title || prev.courseName;
    const rawFacultyIds =
      updates.facultyIds !== undefined
        ? updates.facultyIds
        : updates.facultyId !== undefined
        ? (updates.facultyId ? [updates.facultyId] : [])
        : prev.facultyIds && prev.facultyIds.length > 0
        ? prev.facultyIds
        : prev.facultyId
        ? [prev.facultyId]
        : [];
    const facultyIds = Array.from(new Set(rawFacultyIds.filter(Boolean)));
    const facultyId = facultyIds[0] || '';
    const resolvedNames = facultyIds
      .map((fid) => allUsers.find((u) => u.id === fid)?.name)
      .filter((n): n is string => Boolean(n));
    const facultyNames =
      resolvedNames.length > 0
        ? resolvedNames
        : updates.facultyNames !== undefined
        ? updates.facultyNames
        : updates.facultyName
        ? [updates.facultyName]
        : facultyIds.length === 0
        ? []
        : prev.facultyNames || (prev.facultyName ? [prev.facultyName] : []);
    const facultyName = facultyNames[0] || '';

    const departmentId = updates.departmentId !== undefined ? updates.departmentId : prev.departmentId;
    const deptObj = departments.find((d) => d.id === departmentId);

    const updated: Course = {
      ...prev,
      ...updates,
      code,
      courseCode: code,
      title,
      courseName: title,
      departmentId,
      departmentCode: updates.departmentCode || deptObj?.code || prev.departmentCode || '',
      departmentName: updates.departmentName || deptObj?.name || prev.departmentName || '',
      facultyId,
      facultyIds,
      facultyName,
      facultyNames,
    };

    courses[index] = updated;
    setItem(KEYS.COURSES, courses);
    syncToApi('/courses', 'POST', updated);
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('oass:db-synced'));
    }

    this.addAuditLog({
      userId: resolvedUpdater.id,
      userName: resolvedUpdater.name,
      userRole: resolvedUpdater.role,
      action: 'COURSE_UPDATED',
      entityType: 'Course',
      entityId: id,
      details: `Updated course ${updated.code} - ${updated.title}`,
      ipAddress: '127.0.0.1',
    });

    return updated;
  },

  saveCourse(course: Course, caller?: User, isSystemAction: boolean = false): Course {
    const courses = this.getCourses();
    const index = courses.findIndex((c) => c.id === course.id);
    if (index >= 0) {
      courses[index] = course;
    } else {
      courses.unshift(course);
    }
    setItem(KEYS.COURSES, courses);

    if (!isSystemAction) {
      syncToApi('/courses', 'POST', course);
    }
    return course;
  },

  deleteCourse(id: string, deleter?: User): boolean {
    const resolvedDeleter = deleter || this.getCurrentUser();
    if (!resolvedDeleter) {
      throw new Error('Unauthorized: Authentication required.');
    }
    if (resolvedDeleter.role !== 'admin' && resolvedDeleter.role !== 'faculty') {
      throw new Error('Forbidden: Only faculty or administrators can delete institutional courses.');
    }

    const course = this.getCourseById(id);
    const courses = this.getCourses().filter((c) => c.id !== id);
    setItem(KEYS.COURSES, courses);
    syncToApi(`/courses/${id}`, 'DELETE');

    // Persist to deletedCourseIds so background sync does not resurrect it
    const deletedIds = getItem<string[]>('oass_deleted_course_ids', []);
    if (!deletedIds.includes(id)) {
      deletedIds.push(id);
      setItem('oass_deleted_course_ids', deletedIds);
    }

    // Cascade delete assignments for this course
    const assignments = getItem<Assignment[]>(KEYS.ASSIGNMENTS, INITIAL_ASSIGNMENTS).filter((a) => a.courseId !== id);
    setItem(KEYS.ASSIGNMENTS, assignments);

    // Cascade delete submissions for this course
    const submissions = getItem<Submission[]>(KEYS.SUBMISSIONS, INITIAL_SUBMISSIONS).filter((s) => s.courseId !== id);
    setItem(KEYS.SUBMISSIONS, submissions);

    // Also clean up from enrolledCourseIds in users
    const users = this.getUsers();
    let usersModified = false;
    const updatedUsers = users.map((u) => {
      if (u.enrolledCourseIds && u.enrolledCourseIds.includes(id)) {
        usersModified = true;
        return {
          ...u,
          enrolledCourseIds: u.enrolledCourseIds.filter((cId) => cId !== id),
        };
      }
      return u;
    });
    if (usersModified) {
      setItem(KEYS.USERS, updatedUsers);
    }

    if (course) {
      this.addAuditLog({
        userId: resolvedDeleter.id,
        userName: resolvedDeleter.name,
        userRole: resolvedDeleter.role,
        action: 'COURSE_DELETED',
        entityType: 'Course',
        entityId: id,
        details: `Removed course ${course.code || course.courseCode} from catalog by ${resolvedDeleter.name} (${resolvedDeleter.role})`,
        ipAddress: '127.0.0.1',
      });
    }
    return true;
  },

  getDeletedCourseIds(): string[] {
    return getItem<string[]>('oass_deleted_course_ids', []);
  },

  addCourseDocument(courseId: string, document: any, user?: User): Course {
    const activeUser = user || this.getCurrentUser();
    const course = this.getCourseById(courseId);
    if (!course) throw new Error('Course not found');

    const currentDocs = course.documents || [];
    const updatedDocs = [document, ...currentDocs];
    return this.updateCourse(courseId, { documents: updatedDocs }, activeUser);
  },

  deleteCourseDocument(courseId: string, documentId: string, user?: User): Course {
    const activeUser = user || this.getCurrentUser();
    const course = this.getCourseById(courseId);
    if (!course) throw new Error('Course not found');

    const currentDocs = course.documents || [];
    const updatedDocs = currentDocs.filter((d) => d.id !== documentId);
    return this.updateCourse(courseId, { documents: updatedDocs }, activeUser);
  },

  // Assignments (Role-based Filtering & Publication Guard)
  getAssignments(requester?: User): Assignment[] {
    const active = requester || this.getCurrentUser();
    const deletedAsgIds = new Set(this.getDeletedAssignmentIds());
    const all = getItem<Assignment[]>(KEYS.ASSIGNMENTS, INITIAL_ASSIGNMENTS).filter(
      (a) => !deletedAsgIds.has(a.id) && !a.id.startsWith('asg-auto-')
    );
    if (!active) return [];

    const courses = this.getCourses();
    const courseMap = new Map(courses.map((c) => [c.id, c]));

    // System administrators see all assignments
    if (active.role === 'admin') return all;

    // Faculty strictly see ONLY assignments for courses currently assigned to them
    if (active.role === 'faculty') {
      return all.filter((a) => {
        const course = courseMap.get(a.courseId);
        if (course) return this.isCourseAssignedToFaculty(course, active.id);
        return a.facultyId === active.id;
      });
    }

    // Students: View published coursework for courses in their department or enrolled courses
    return all.filter((a) => {
      if (a.status !== 'published') return false;
      const course = courseMap.get(a.courseId);
      if (!course) return true;
      return this.isCourseVisibleToStudent(course, active);
    });
  },

  getAssignmentById(id: string, requester?: User): Assignment | undefined {
    const active = requester || this.getCurrentUser();
    const assignment = this.getAssignments(active).find((a) => a.id === id);
    if (!assignment) return undefined;
    if (!active) return undefined;

    if (active.role === 'admin' || active.role === 'faculty') return assignment;

    // Student access guard: Must be published
    if (active.role === 'student') {
      if (assignment.status !== 'published') return undefined;
    }

    return assignment;
  },

  updateAssignment(id: string, updates: Partial<Assignment>, user?: User): Assignment {
    const resolvedUser = user || this.getCurrentUser();
    if (!resolvedUser) {
      throw new Error('Unauthorized: Authentication required.');
    }

    const assignments = getItem<Assignment[]>(KEYS.ASSIGNMENTS, INITIAL_ASSIGNMENTS);
    const index = assignments.findIndex((a) => a.id === id);
    if (index < 0) throw new Error('Assignment not found');

    const safeUpdates = { ...updates };
    if (safeUpdates.title) safeUpdates.title = sanitizeTextInput(safeUpdates.title);
    if (safeUpdates.description) safeUpdates.description = sanitizeTextInput(safeUpdates.description);
    if (safeUpdates.instructions) safeUpdates.instructions = sanitizeTextInput(safeUpdates.instructions);

    const updated = { ...assignments[index], ...safeUpdates };
    assignments[index] = updated;
    setItem(KEYS.ASSIGNMENTS, assignments);
    syncToApi('/assignments', 'POST', updated);

    this.addAuditLog({
      userId: resolvedUser.id,
      userName: resolvedUser.name,
      userRole: resolvedUser.role,
      action: 'ASSIGNMENT_UPDATED',
      entityType: 'Assignment',
      entityId: id,
      details: `Updated assignment "${updated.title}" for ${updated.courseCode}`,
      ipAddress: '127.0.0.1',
    });

    return updated;
  },

  saveAssignment(assignment: Assignment, creator?: User): Assignment {
    const resolvedCreator = creator || this.getCurrentUser();
    if (!resolvedCreator) {
      throw new Error('Unauthorized: Authentication required.');
    }

    // Only auto-associate if course currently has no assigned faculty
    if (resolvedCreator.role === 'faculty') {
      const course = this.getCourseById(assignment.courseId);
      if (course && !course.facultyId && (!course.facultyIds || course.facultyIds.length === 0)) {
        this.updateCourse(
          course.id,
          {
            facultyId: resolvedCreator.id,
            facultyIds: [resolvedCreator.id],
            facultyName: resolvedCreator.name,
            facultyNames: [resolvedCreator.name],
          },
          resolvedCreator
        );
      }
    }

    const assignments = getItem<Assignment[]>(KEYS.ASSIGNMENTS, INITIAL_ASSIGNMENTS);
    const index = assignments.findIndex((a) => a.id === assignment.id);
    const isNew = index < 0;

    const sanitizedAssignment: Assignment = {
      ...assignment,
      title: sanitizeTextInput(assignment.title),
      description: sanitizeTextInput(assignment.description),
      instructions: sanitizeTextInput(assignment.instructions || ''),
    };

    if (index >= 0) {
      assignments[index] = sanitizedAssignment;
    } else {
      assignments.unshift(sanitizedAssignment);
    }
    setItem(KEYS.ASSIGNMENTS, assignments);
    if (resolvedCreator.role === 'admin' || resolvedCreator.role === 'faculty') {
      syncToApi('/assignments', 'POST', sanitizedAssignment);
    }

    this.addAuditLog({
      userId: resolvedCreator.id,
      userName: resolvedCreator.name,
      userRole: resolvedCreator.role,
      action: isNew ? 'ASSIGNMENT_CREATED' : 'ASSIGNMENT_UPDATED',
      entityType: 'Assignment',
      entityId: sanitizedAssignment.id,
      details: `${isNew ? 'Created' : 'Updated'} assignment "${sanitizedAssignment.title}" for ${sanitizedAssignment.courseCode}`,
      ipAddress: '127.0.0.1',
    });

    // If published, notify enrolled students
    if (isNew && sanitizedAssignment.status === 'published') {
      const course = this.getCourseById(sanitizedAssignment.courseId);
      if (course && course.enrolledStudentIds && course.enrolledStudentIds.length > 0) {
        course.enrolledStudentIds.forEach((stuId) => {
          this.addNotification({
            userId: stuId,
            title: `New Assignment: ${sanitizedAssignment.title}`,
            message: `${sanitizedAssignment.facultyName} posted a new assignment for ${sanitizedAssignment.courseCode}. Due on ${new Date(sanitizedAssignment.dueAt).toLocaleDateString()}.`,
            type: 'assignment',
            actionTab: 'assignments',
          });
        });
      }
    }

    return sanitizedAssignment;
  },

  deleteAssignment(id: string, user?: User): boolean {
    const resolvedUser = user || this.getCurrentUser();
    if (!resolvedUser) {
      throw new Error('Unauthorized: Authentication required.');
    }
    if (resolvedUser.role !== 'admin' && resolvedUser.role !== 'faculty') {
      throw new Error('Forbidden: Only faculty or administrators can delete assignments.');
    }

    const assignment = this.getAssignments(resolvedUser).find((a) => a.id === id);

    const assignments = getItem<Assignment[]>(KEYS.ASSIGNMENTS, INITIAL_ASSIGNMENTS).filter((a) => a.id !== id);
    setItem(KEYS.ASSIGNMENTS, assignments);
    syncToApi(`/assignments/${id}`, 'DELETE');
    const deletedIds = getItem<string[]>('oass_deleted_assignment_ids', []);
    if (!deletedIds.includes(id)) {
      deletedIds.push(id);
      setItem('oass_deleted_assignment_ids', deletedIds);
    }

    // Cascade delete submissions for this assignment
    const submissions = getItem<Submission[]>(KEYS.SUBMISSIONS, INITIAL_SUBMISSIONS).filter((s) => s.assignmentId !== id);
    setItem(KEYS.SUBMISSIONS, submissions);

    if (assignment) {
      this.addAuditLog({
        userId: resolvedUser.id,
        userName: resolvedUser.name,
        userRole: resolvedUser.role,
        action: 'ASSIGNMENT_DELETED',
        entityType: 'Assignment',
        entityId: id,
        details: `Deleted assignment "${assignment.title}"`,
        ipAddress: '127.0.0.1',
      });
    }


    return true;
  },

  getDeletedAssignmentIds(): string[] {
    return getItem<string[]>('oass_deleted_assignment_ids', []);
  },

  // Submissions (Authorized & Ownership Enforcement + Strict Subject/Department Scoping)
  getSubmissions(requester?: User): Submission[] {
    const active = requester || this.getCurrentUser();
    if (!active) return []; // Defense in Depth: Never leak submissions to unauthenticated callers

    const list = getItem<Submission[]>(KEYS.SUBMISSIONS, INITIAL_SUBMISSIONS);
    if (active.role === 'admin') return list;

    if (active.role === 'faculty') {
      const courseMap = new Map(this.getCourses().map((c) => [c.id, c]));
      const userMap = new Map(getItem<User[]>(KEYS.USERS, INITIAL_USERS).map((u) => [u.id, u]));
      const assignmentMap = new Map(
        getItem<Assignment[]>(KEYS.ASSIGNMENTS, INITIAL_ASSIGNMENTS).map((a) => [a.id, a])
      );

      return list.filter((s) => {
        const course = courseMap.get(s.courseId);
        if (course) {
          if (!this.isCourseAssignedToFaculty(course, active.id)) return false;
          const stu = userMap.get(s.studentId);
          const stuDept = stu?.departmentId || s.departmentId;
          const enrolled = Array.isArray(course.enrolledStudentIds) ? course.enrolledStudentIds : [];
          if (course.departmentId && stuDept && course.departmentId !== stuDept && !enrolled.includes(s.studentId)) {
            return false;
          }
          return true;
        }
        const asg = assignmentMap.get(s.assignmentId);
        return asg?.facultyId === active.id;
      });
    }

    // Students: Strictly access ONLY their own submissions with private faculty notes stripped
    return list
      .filter((s) => s.studentId === active.id)
      .map((s) => {
        if (s.grade) {
          const { internalNotes, privateNotes, ...safeGrade } = s.grade;
          return { ...s, grade: safeGrade as Grade };
        }
        return s;
      });
  },

  getSubmissionById(id: string, requester?: User): Submission | undefined {
    const active = requester || this.getCurrentUser();
    if (!active) return undefined; // Defense in Depth: Never return submission to unauthenticated caller

    const sub = getItem<Submission[]>(KEYS.SUBMISSIONS, INITIAL_SUBMISSIONS).find((s) => s.id === id);
    if (!sub) return undefined;

    if (active.role === 'admin') return sub;

    if (active.role === 'faculty') {
      const course = this.getCourseById(sub.courseId);
      if (course) {
        if (!this.isCourseAssignedToFaculty(course, active.id)) return undefined;
        const users = getItem<User[]>(KEYS.USERS, INITIAL_USERS);
        const stuDept = users.find((u) => u.id === sub.studentId)?.departmentId || sub.departmentId;
        const enrolled = Array.isArray(course.enrolledStudentIds) ? course.enrolledStudentIds : [];
        if (course.departmentId && stuDept && course.departmentId !== stuDept && !enrolled.includes(sub.studentId)) {
          return undefined;
        }
        return sub;
      }
      const asg = getItem<Assignment[]>(KEYS.ASSIGNMENTS, INITIAL_ASSIGNMENTS).find((a) => a.id === sub.assignmentId);
      return asg?.facultyId === active.id ? sub : undefined;
    }

    if (active.role === 'student') {
      // IDOR Guard: A student cannot view another student's submission
      if (sub.studentId !== active.id) return undefined;
      // Field-level filtering: Strip internal faculty grading notes
      if (sub.grade) {
        const { internalNotes, privateNotes, ...safeGrade } = sub.grade;
        return { ...sub, grade: safeGrade as Grade };
      }
    }
    return sub;
  },

  saveSubmission(
    submissionData: Omit<Submission, 'id' | 'receiptId' | 'submittedAt' | 'isLate' | 'lateDays' | 'latePenaltyPercent' | 'status' | 'version'>,
    student?: User
  ): Submission {
    const activeStudent = student || this.getCurrentUser();
    if (!activeStudent || activeStudent.role !== 'student') {
      throw new Error('Unauthorized: Only enrolled students can submit assignments.');
    }

    const assignment = this.getAssignmentById(submissionData.assignmentId, activeStudent);
    if (!assignment) {
      throw new Error('Assignment not found or inaccessible.');
    }

    // Ensure student is enrolled in this course for seamless submission
    const course = this.getCourseById(assignment.courseId);
    if (course) {
      if (!course.enrolledStudentIds) course.enrolledStudentIds = [];
      if (!course.enrolledStudentIds.includes(activeStudent.id)) {
        course.enrolledStudentIds.push(activeStudent.id);
        this.saveCourse(course, undefined, true);
      }
    }

    const now = new Date();
    const dueDate = new Date(assignment.dueAt);
    const isLate = now > dueDate;
    let lateDays = 0;
    let latePenaltyPercent = 0;

    if (isLate) {
      if (!assignment.allowLateSubmission) {
        throw new Error('Late submissions are strictly not permitted for this assignment.');
      }
      const diffTime = Math.abs(now.getTime() - dueDate.getTime());
      lateDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
      latePenaltyPercent = Math.min(100, lateDays * (assignment.latePenaltyPercentPerDay || 0));
    }

    const allSubmissions = getItem<Submission[]>(KEYS.SUBMISSIONS, INITIAL_SUBMISSIONS);
    const existing = allSubmissions.filter(
      (s) => s.assignmentId === assignment.id && s.studentId === activeStudent.id
    );

    if (existing.length > 0 && !assignment.allowResubmission) {
      throw new Error('Resubmissions are disabled for this assignment.');
    }

    if (existing.length >= (assignment.maxResubmissions || 1)) {
      throw new Error(`Maximum resubmission limit (${assignment.maxResubmissions}) reached.`);
    }

    const newVersion = existing.length + 1;
    const submissionId = (submissionData as any).id || (submissionData as any).submissionId || `sub-${Date.now()}-${secureRandomHex(3)}`;
    const receiptId = (submissionData as any).receiptId || `REC-${new Date().getFullYear()}-${secureRandomInt(10000, 100000)}`;

    // Never store large base64 fileData in localStorage (files live in private_storage vault)
    const { fileData: rawFileData, ...restSubmissionData } = submissionData as any;
    const compactFileData =
      typeof rawFileData === 'string' && rawFileData.length <= 150_000 ? rawFileData : undefined;

    const assignedEvaluator = this.getAssignedFacultyForCourseOrAssignment(assignment.courseId, assignment.id);
    const newSubmission: Submission = {
      ...restSubmissionData,
      ...(compactFileData ? { fileData: compactFileData } : {}),
      fileName: sanitizeFileName(submissionData.fileName),
      comments: submissionData.comments ? sanitizeTextInput(submissionData.comments) : undefined,
      departmentId: activeStudent.departmentId || assignedEvaluator.departmentId,
      departmentName: activeStudent.departmentName || assignedEvaluator.departmentName,
      facultyId: assignedEvaluator.facultyIds[0] || assignment.facultyId,
      facultyIds: assignedEvaluator.facultyIds,
      facultyName: assignedEvaluator.primaryName,
      facultyNames: assignedEvaluator.names,
      studentId: activeStudent.id, // Strictly bind to authenticated student ID
      studentName: activeStudent.name,
      studentIdNumber: activeStudent.studentIdNumber || 'STU-001',
      id: submissionId,
      receiptId,
      submittedAt: now.toISOString(),
      isLate,
      lateDays,
      latePenaltyPercent,
      version: newVersion,
      status: isLate ? 'late' : 'submitted',
    };

    allSubmissions.unshift(newSubmission);
    // Strip fileData from older cached entries if needed so localStorage never overflows quota
    const trimmedSubmissions = allSubmissions.map((item, idx) => {
      if (idx > 0 && (item as any).fileData) {
        const { fileData: _fd, ...withoutData } = item as any;
        return withoutData as Submission;
      }
      return item;
    });
    setItem(KEYS.SUBMISSIONS, trimmedSubmissions);

    // Queue lightweight copy (without fileData) until confirmed synced to backend
    const { fileData: _pendingFd, ...pendingCompact } = newSubmission as any;
    const pendingSubs = getItem<Submission[]>(KEYS.PENDING_SUBMISSIONS, []);
    setItem(KEYS.PENDING_SUBMISSIONS, [
      pendingCompact as Submission,
      ...pendingSubs.filter((p) => p.id !== newSubmission.id),
    ]);

    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('oass:submissions-updated'));
    }

    this.addAuditLog({
      userId: activeStudent.id,
      userName: activeStudent.name,
      userRole: activeStudent.role,
      action: isLate ? 'SUBMISSION_LATE' : 'SUBMISSION_ON_TIME',
      entityType: 'Submission',
      entityId: submissionId,
      details: `Submitted "${newSubmission.fileName}" for "${assignment.title}" (${isLate ? `${lateDays} day(s) late` : 'on time'}). Receipt #${receiptId}`,
      ipAddress: '127.0.0.1',
    });

    // Notify assignment faculty
    this.addNotification({
      userId: assignment.facultyId,
      title: isLate ? `Late Submission: ${assignment.title}` : `New Submission: ${assignment.title}`,
      message: `${activeStudent.name} submitted ${newSubmission.fileName} for ${assignment.courseCode}. Status: ${isLate ? 'Late' : 'On Time'}.`,
      type: 'submission',
      actionTab: 'submissions',
    });

    // Notify student of receipt
    this.addNotification({
      userId: activeStudent.id,
      title: `Submission Confirmed #${receiptId}`,
      message: `Your file "${newSubmission.fileName}" was received successfully for "${assignment.title}".`,
      type: 'submission',
      actionTab: 'my-submissions',
    });

    return newSubmission;
  },

  async syncSubmissionToServer(submission: Submission): Promise<{ success: boolean; error?: string }> {
    const { fileData: _fd, ...payloadWithoutBlob } = submission as any;
    const res = await syncSubmissionToApi(payloadWithoutBlob);
    if (res.success) {
      const pendingSubs = getItem<Submission[]>(KEYS.PENDING_SUBMISSIONS, []);
      setItem(
        KEYS.PENDING_SUBMISSIONS,
        pendingSubs.filter((p) => p.id !== submission.id)
      );
    }
    return res;
  },

  saveSubmissionDirect(submission: Submission): Submission {
    const allSubmissions = getItem<Submission[]>(KEYS.SUBMISSIONS, INITIAL_SUBMISSIONS);
    const index = allSubmissions.findIndex((s) => s.id === submission.id);
    if (index >= 0) {
      allSubmissions[index] = submission;
    } else {
      allSubmissions.unshift(submission);
    }
    setItem(KEYS.SUBMISSIONS, allSubmissions);
    syncToApi('/submissions', 'POST', submission);
    return submission;
  },

  deleteSubmission(submissionId: string, requester?: User): boolean {
    const active = requester || this.getCurrentUser();
    if (!active) {
      throw new Error('Unauthorized: Authentication required to delete submission.');
    }

    const allSubmissions = getItem<Submission[]>(KEYS.SUBMISSIONS, INITIAL_SUBMISSIONS);
    const sub = allSubmissions.find((s) => s.id === submissionId);
    if (!sub) return false;

    if (active.role === 'student' && sub.studentId !== active.id) {
      throw new Error('Unauthorized: You can only delete your own submissions.');
    }

    const updated = allSubmissions.filter((s) => s.id !== submissionId);
    setItem(KEYS.SUBMISSIONS, updated);
    syncToApi(`/submissions/${submissionId}`, 'DELETE');

    if (sub.fileKey) {
      fetch(getApiUrl(`/api/files/${encodeURIComponent(sub.fileKey)}`), {
        method: 'DELETE',
        headers: getAuthHeaders(),
      }).catch((e) => {
        console.warn('Backend file deletion sync error:', e);
      });
    }


    this.addAuditLog({
      userId: active.id,
      userName: active.name,
      userRole: active.role,
      action: 'SUBMISSION_DELETED',
      entityType: 'Submission',
      entityId: submissionId,
      details: `Deleted submission "${sub.fileName}" for "${sub.assignmentTitle}"`,
      ipAddress: '127.0.0.1',
    });

    return true;
  },

  // Grading (Strict Authorization & Input Validation)
  gradeSubmission(
    submissionId: string,
    marksOrData: number | { marksObtained: number; feedback?: string; privateNotes?: string; internalNotes?: string; maxMarks?: number },
    feedbackOrFaculty?: string | User,
    facultyOrNotes?: User | string,
    notesOptional?: string
  ): Submission {
    const submissions = getItem<Submission[]>(KEYS.SUBMISSIONS, INITIAL_SUBMISSIONS);
    const index = submissions.findIndex((s) => s.id === submissionId);
    if (index < 0) throw new Error('Submission not found');

    const sub = submissions[index];
    const assignment = this.getAssignmentById(sub.assignmentId);
    if (!assignment) throw new Error('Assignment not found');

    let marksObtained = 0;
    let feedback = '';
    let faculty: User | undefined;
    let internalNotes: string | undefined;

    if (typeof marksOrData === 'object') {
      marksObtained = marksOrData.marksObtained;
      feedback = marksOrData.feedback || '';
      internalNotes = marksOrData.privateNotes || marksOrData.internalNotes;
      faculty = feedbackOrFaculty as User;
    } else {
      marksObtained = marksOrData;
      feedback = (feedbackOrFaculty as string) || '';
      faculty = facultyOrNotes as User;
      internalNotes = notesOptional;
    }

    const activeGrader = faculty || this.getCurrentUser();
    if (!activeGrader || (activeGrader.role !== 'faculty' && activeGrader.role !== 'admin')) {
      throw new Error('Unauthorized: Only certified faculty instructors and administrators can grade student submissions.');
    }

    if (activeGrader.role === 'faculty') {
      const course = this.getCourseById(assignment.courseId);
      const isAssigned = course && (course.facultyId === activeGrader.id || course.facultyIds?.includes(activeGrader.id));
      if (!isAssigned) {
        throw new Error('Unauthorized: You can only grade submissions for courses assigned to you.');
      }
    }

    const maxMarks = assignment.maxMarks;
    if (typeof marksObtained !== 'number' || isNaN(marksObtained) || marksObtained < 0 || marksObtained > maxMarks) {
      throw new Error(`Validation Error: Marks obtained must be a valid number between 0 and ${maxMarks}`);
    }

    const sanitizedFeedback = sanitizeTextInput(feedback);
    const sanitizedInternalNotes = internalNotes ? sanitizeTextInput(internalNotes) : undefined;
    const percentage = Number(((marksObtained / maxMarks) * 100).toFixed(1));
    const now = new Date().toISOString();

    const oldGrade = sub.grade;
    const grade: Grade = {
      id: oldGrade?.id || `grade-${Date.now()}`,
      submissionId: sub.id,
      assignmentId: sub.assignmentId,
      studentId: sub.studentId,
      facultyId: activeGrader.id,
      facultyName: activeGrader.name,
      gradedByName: activeGrader.name,
      marksObtained,
      maxMarks,
      percentage,
      feedback: sanitizedFeedback,
      internalNotes: sanitizedInternalNotes,
      privateNotes: sanitizedInternalNotes,
      gradedAt: now,
      auditTrail: [
        ...(oldGrade?.auditTrail || []),
        {
          action: oldGrade ? 'Grade Modified' : 'Grade Published',
          by: activeGrader.name,
          at: now,
          oldMarks: oldGrade?.marksObtained,
          newMarks: marksObtained,
        },
      ],
    };

    sub.grade = grade;
    sub.status = 'graded';
    submissions[index] = sub;
    setItem(KEYS.SUBMISSIONS, submissions);
    syncToApi(`/submissions/${submissionId}/grade`, 'POST', grade);
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('oass:submissions-updated'));
      window.dispatchEvent(new CustomEvent('oass:feedback-updated'));
    }

    this.addAuditLog({
      userId: activeGrader.id,
      userName: activeGrader.name,
      userRole: activeGrader.role,
      action: oldGrade ? 'GRADE_MODIFIED' : 'GRADE_RECORDED',
      entityType: 'Grade',
      entityId: grade.id,
      details: `${oldGrade ? 'Updated' : 'Recorded'} grade for ${sub.studentName} on "${assignment.title}": ${marksObtained}/${maxMarks} (${percentage}%)`,
      ipAddress: '127.0.0.1',
    });

    this.addNotification({
      userId: sub.studentId,
      title: `Grade Published: ${assignment.title}`,
      message: `${activeGrader.name} posted your grade: ${marksObtained}/${maxMarks} (${percentage}%). Feedback: "${sanitizedFeedback.slice(0, 80)}..."`,
      type: 'grade',
      actionTab: 'grades',
    });

    return sub;
  },

  // Notifications
  getNotifications(userId: string, userRole?: string): AppNotification[] {
    if (!userId) return [];
    const resolvedRole =
      userRole ||
      this.getCurrentUserSnapshot()?.role ||
      this.getUserById(userId)?.role;
    const all = getItem<AppNotification[]>(KEYS.NOTIFICATIONS, INITIAL_NOTIFICATIONS);
    return applyGuardAndSortNotifications(all, userId, resolvedRole);
  },

  async refreshNotificationsFromServer(userId: string, userRole?: string): Promise<AppNotification[]> {
    if (!userId) return [];
    if (
      inFlightNotifMutations > 0 ||
      (typeof navigator !== 'undefined' && navigator.onLine === false)
    ) {
      return this.getNotifications(userId, userRole);
    }
    const resolvedRole =
      userRole ||
      this.getCurrentUserSnapshot()?.role ||
      this.getUserById(userId)?.role;
    const startMs = Date.now();
    const res = await fetchNotificationsFromServer();
    if (res.success) {
      mergeServerNotificationsIntoLocal(res.notifications, userId, resolvedRole, startMs);
    }
    return this.getNotifications(userId, resolvedRole);
  },

  addNotification(notifData: Omit<AppNotification, 'id' | 'createdAt' | 'isRead'>): AppNotification {
    const all = getItem<AppNotification[]>(KEYS.NOTIFICATIONS, INITIAL_NOTIFICATIONS);
    const targetUid = typeof notifData.userId === 'string' ? notifData.userId.trim() : '';
    const hasSpecificTarget = Boolean(targetUid && targetUid !== 'all');
    const inferredRole =
      notifData.roleScope && notifData.roleScope !== 'all'
        ? notifData.roleScope
        : hasSpecificTarget
        ? this.getUserById(targetUid)?.role || 'student'
        : 'all';
    const newNotif: AppNotification = {
      ...notifData,
      roleScope: inferredRole,
      title: sanitizeTextInput(notifData.title),
      message: sanitizeTextInput(notifData.message),
      id: `notif-${Date.now()}-${secureRandomHex(3)}`,
      isRead: false,
      createdAt: new Date().toISOString(),
    };
    all.unshift(newNotif);
    setItem(KEYS.NOTIFICATIONS, all);
    emitNotificationsUpdated();

    lastNotifMutationAt = Date.now();
    inFlightNotifMutations += 1;
    void createNotificationOnServer(newNotif).finally(() => {
      inFlightNotifMutations = Math.max(0, inFlightNotifMutations - 1);
    });

    return newNotif;
  },

  markNotificationAsRead(id: string, userId?: string): void {
    const activeUid = userId || this.getCurrentUserId() || this.getCurrentUserSnapshot()?.id || '';
    const all = getItem<AppNotification[]>(KEYS.NOTIFICATIONS, INITIAL_NOTIFICATIONS);
    const target = all.find((n) => n.id === id);
    if (target) {
      target.isRead = true;
      setItem(KEYS.NOTIFICATIONS, all);
    }
    if (activeUid) {
      updateUserNotifGuard(activeUid, (prev) => ({
        ...prev,
        readIds: [...prev.readIds, id],
      }));
    }
    lastNotifMutationAt = Date.now();
    emitNotificationsUpdated();
    inFlightNotifMutations += 1;
    void markNotificationReadOnServer(id).finally(() => {
      inFlightNotifMutations = Math.max(0, inFlightNotifMutations - 1);
    });
  },

  markAllNotificationsAsRead(userId: string, userRole?: string): void {
    if (!userId) return;
    const resolvedRole =
      userRole ||
      this.getCurrentUserSnapshot()?.role ||
      this.getUserById(userId)?.role;
    const all = getItem<AppNotification[]>(KEYS.NOTIFICATIONS, INITIAL_NOTIFICATIONS);
    let maxVisibleCreatedMs = Date.now();
    const visibleIds: string[] = [];
    all.forEach((n) => {
      if (isNotificationForUser(n, userId, resolvedRole)) {
        n.isRead = true;
        visibleIds.push(n.id);
        const ts = new Date(n.createdAt).getTime();
        if (Number.isFinite(ts) && ts > maxVisibleCreatedMs) {
          maxVisibleCreatedMs = ts;
        }
      }
    });
    setItem(KEYS.NOTIFICATIONS, all);
    updateUserNotifGuard(userId, (prev) => ({
      ...prev,
      readIds: [...prev.readIds, ...visibleIds],
      readAllBeforeMs: Math.max(prev.readAllBeforeMs || 0, maxVisibleCreatedMs),
    }));
    lastNotifMutationAt = Date.now();
    emitNotificationsUpdated();
    inFlightNotifMutations += 1;
    void markAllNotificationsReadOnServer(userId).finally(() => {
      inFlightNotifMutations = Math.max(0, inFlightNotifMutations - 1);
    });
  },

  deleteNotification(id: string, userId?: string): void {
    const activeUid = userId || this.getCurrentUserId() || this.getCurrentUserSnapshot()?.id || '';
    const all = getItem<AppNotification[]>(KEYS.NOTIFICATIONS, INITIAL_NOTIFICATIONS);
    const filtered = all.filter((n) => n.id !== id);
    setItem(KEYS.NOTIFICATIONS, filtered);
    if (activeUid) {
      updateUserNotifGuard(activeUid, (prev) => ({
        ...prev,
        deletedIds: [...prev.deletedIds, id],
      }));
    }
    lastNotifMutationAt = Date.now();
    emitNotificationsUpdated();
    inFlightNotifMutations += 1;
    void deleteNotificationOnServer(id).finally(() => {
      inFlightNotifMutations = Math.max(0, inFlightNotifMutations - 1);
    });
  },

  clearNotifications(userId: string, userRole?: string): void {
    if (!userId) return;
    const resolvedRole =
      userRole ||
      this.getCurrentUserSnapshot()?.role ||
      this.getUserById(userId)?.role;
    const all = getItem<AppNotification[]>(KEYS.NOTIFICATIONS, INITIAL_NOTIFICATIONS);
    let maxVisibleCreatedMs = Date.now();
    const removedIds: string[] = [];
    const filtered = all.filter((n) => {
      if (isNotificationForUser(n, userId, resolvedRole)) {
        removedIds.push(n.id);
        const ts = new Date(n.createdAt).getTime();
        if (Number.isFinite(ts) && ts > maxVisibleCreatedMs) {
          maxVisibleCreatedMs = ts;
        }
        return false;
      }
      return true;
    });
    setItem(KEYS.NOTIFICATIONS, filtered);
    updateUserNotifGuard(userId, (prev) => ({
      ...prev,
      deletedIds: [...prev.deletedIds, ...removedIds],
      clearedBeforeMs: Math.max(prev.clearedBeforeMs || 0, maxVisibleCreatedMs),
    }));
    lastNotifMutationAt = Date.now();
    emitNotificationsUpdated();
    inFlightNotifMutations += 1;
    void clearNotificationsOnServer(userId).finally(() => {
      inFlightNotifMutations = Math.max(0, inFlightNotifMutations - 1);
    });
  },

  // Audit Logs (Strict Admin-Only Access Guard to Prevent Internal Exposure)
  getAuditLogs(requester?: User): AuditLog[] {
    const active = requester || this.getCurrentUser();
    if (!active || active.role !== 'admin') {
      return []; // Defense against internal exposure: Non-admins cannot inspect system audit logs
    }
    return getItem(KEYS.AUDIT_LOGS, INITIAL_AUDIT_LOGS);
  },

  addAuditLog(logData: Omit<AuditLog, 'id' | 'timestamp'>): AuditLog {
    const logs = getItem<AuditLog[]>(KEYS.AUDIT_LOGS, INITIAL_AUDIT_LOGS);
    const newLog: AuditLog = {
      ...logData,
      details: redactSensitive(logData.details || ''),
      id: `log-${Date.now()}-${secureRandomHex(3)}`,
      timestamp: new Date().toISOString(),
    };
    logs.unshift(newLog);
    // Keep max 500 logs
    setItem(KEYS.AUDIT_LOGS, logs.slice(0, 500));
    syncToApi('/audit-logs', 'POST', newLog);

    return newLog;
  },

  // Email Templates
  getEmailTemplates(): EmailTemplate[] {
    return getItem(KEYS.EMAIL_TEMPLATES, INITIAL_EMAIL_TEMPLATES);
  },

  saveEmailTemplate(template: EmailTemplate): EmailTemplate {
    const list = this.getEmailTemplates();
    const idx = list.findIndex((t) => t.id === template.id);
    const savedTemplate: EmailTemplate = { ...template, lastUpdated: new Date().toISOString() };
    if (idx >= 0) {
      list[idx] = savedTemplate;
    } else {
      list.push(savedTemplate);
    }
    setItem(KEYS.EMAIL_TEMPLATES, list);
    syncToApi('/email-templates', 'POST', savedTemplate);
    return savedTemplate;
  },

  // Real-time Public Live Activity & Interactive Feedback
  getCachedPublicLiveActivity(): PublicLiveActivityPayload | null {
    return getItem<PublicLiveActivityPayload | null>(KEYS.LIVE_ACTIVITY, null);
  },

  async fetchPublicLiveActivity(): Promise<PublicLiveActivityPayload | null> {
    const live = await fetchPublicLiveActivityFromApi();
    if (!live) return null;
    setItem(KEYS.LIVE_ACTIVITY, live);
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('oass:live-activity-updated', { detail: live }));
    }
    return live;
  },

  getFeedbacks(): PortalFeedback[] {
    return getItem<PortalFeedback[]>(KEYS.FEEDBACK, []);
  },

  setFeedbacks(list: PortalFeedback[]): void {
    setItem(KEYS.FEEDBACK, list);
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('oass:feedback-updated'));
    }
  },

  async refreshFeedbacksFromServer(): Promise<PortalFeedback[]> {
    const fresh = await fetchFeedbacksFromApi();
    if (fresh) {
      this.setFeedbacks(fresh);
      return fresh;
    }
    return this.getFeedbacks();
  },

  async submitFeedback(payload: {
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
    const res = await submitFeedbackToApi(payload);
    if (res.success && res.feedback) {
      const current = this.getFeedbacks().filter((f) => f.id !== res.feedback!.id);
      this.setFeedbacks([res.feedback, ...current]);
      void this.fetchPublicLiveActivity();
      return res;
    }
    // If unauthenticated and server failed validation/human check, do NOT fake local save
    if (!getServerAuthToken()) {
      return res;
    }
    // For authenticated network outage fallback only
    if (res.error && /Server rejected feedback/i.test(res.error)) {
      return res;
    }
    const active = this.getCurrentUser();
    if (!active) return res;
    const localFb: PortalFeedback = {
      id: `fb-${Date.now()}-${secureRandomHex(3)}`,
      authorId: active.id,
      authorName: active.name,
      authorRole: active.role,
      courseId: payload.courseId,
      courseCode: payload.courseCode,
      courseName: payload.courseName,
      facultyId: payload.facultyId,
      facultyName: payload.facultyName,
      category: payload.category,
      rating: Math.min(5, Math.max(1, Math.round(payload.rating || 5))),
      message: sanitizeTextInput(payload.message),
      isAnonymous: Boolean(payload.isAnonymous),
      source: 'portal_feedback',
      createdAt: new Date().toISOString(),
    };
    this.setFeedbacks([localFb, ...this.getFeedbacks()]);
    return { success: true, feedback: localFb };
  },

  async replyToFeedback(
    feedbackId: string,
    reply: string
  ): Promise<{ success: boolean; feedback?: PortalFeedback; error?: string }> {
    const res = await replyFeedbackToApi(feedbackId, reply);
    if (res.success && res.feedback) {
      const list = this.getFeedbacks().map((f) => (f.id === feedbackId ? res.feedback! : f));
      this.setFeedbacks(list);
      void this.fetchPublicLiveActivity();
      return res;
    }
    return res;
  },

  async deleteFeedback(feedbackId: string): Promise<{ success: boolean; error?: string }> {
    const res = await deleteFeedbackFromApi(feedbackId);
    if (res.success) {
      this.setFeedbacks(this.getFeedbacks().filter((f) => f.id !== feedbackId));
      void this.fetchPublicLiveActivity();
    }
    return res;
  },

  // System Stats
  getSystemStats(): SystemStats {
    const users = this.getUsers();
    const courses = this.getCourses();
    const departments = this.getDepartments();
    const assignments = this.getAssignments();
    const submissions = this.getSubmissions();

    const students = users.filter((u) => u.role === 'student');
    const faculty = users.filter((u) => u.role === 'faculty');
    const pendingReviews = submissions.filter((s) => s.status === 'submitted' || s.status === 'late').length;
    const gradedSubmissions = submissions.filter((s) => s.status === 'graded').length;

    return {
      totalUsers: users.length,
      totalStudents: students.length,
      totalFaculty: faculty.length,
      totalCourses: courses.length,
      totalDepartments: departments.length,
      totalAssignments: assignments.length,
      totalSubmissions: submissions.length,
      pendingReviews,
      gradedSubmissions,
      storageUsed: '42.8 MB',
    };
  },
};
