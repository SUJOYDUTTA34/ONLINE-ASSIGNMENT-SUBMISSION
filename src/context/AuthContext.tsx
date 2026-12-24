import React, { createContext, useContext, useState, useEffect } from 'react';
import { User, UserRole } from '../types';
import { storage } from '../services/storage';
import {
  recordLoginSession,
  recordLogoutSession,
  requestForgotPasswordCode,
  verifyForgotPasswordCode,
  confirmForgotPasswordReset,
  sendAccountCreatedEmail,
  completeAccountDeletionOnServer,
  verifyCredentialsWithServer,
  verifyLoginTwoFactor,
  resendLoginTwoFactor,
  checkNewLocationStatus,
  updateUserTwoFactorSettings,
  startTelegramConnect,
  verifyTelegramConnect,
  disconnectTelegramOnServer,
  warmupBackendConnection,
  registerUserOnServer,
  setServerAuthToken,
  getServerAuthToken,
  fetchServerSessionStatus,
  resetVisitorSession,
} from '../services/dbSync';
import {
  verifyPassword,
  getStoredCredentialHash,
  setStoredCredentialHash,
  generateInstitutionalId,
} from '../lib/security';
import { isNativeMobileApp } from '../lib/mobile';
import {
  createSessionToken,
  verifySessionToken,
  revokeSessionToken,
  hashPassword,
  storeSessionToken,
  retrieveSessionToken,
  removeSessionToken,
} from '../lib/security';

export interface HumanProofPayload {
  challengeToken?: string;
  challengeAnswer?: string;
  honeypot?: string;
}

export interface ResetPasswordRequestResult {
  success: boolean;
  message?: string;
  emailSent?: boolean;
  provider?: string;
  deliveredTo?: string[];
  recipientEmail?: string;
  cooldownSeconds?: number;
  remainingResends?: number;
  retryAfterSeconds?: number;
  code?: string;
  emailError?: string;
}

export interface LoginResult {
  success: boolean;
  botBlocked?: boolean;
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
  message?: string;
}

interface AuthContextType {
  user: User | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  isRestoring: boolean;
  login: (
    email: string,
    password?: string,
    rememberMe?: boolean,
    humanProof?: HumanProofPayload,
    preferredRole?: 'student' | 'admin_or_faculty'
  ) => Promise<LoginResult>;
  completeTwoFactorLogin: (challengeId: string, code: string, rememberMe?: boolean) => Promise<LoginResult>;
  completeNewLocationLogin: (challengeId: string, rememberMe?: boolean) => Promise<{ approved: boolean; expired?: boolean; result?: LoginResult }>;
  resendTwoFactorCode: (
    challengeId: string,
    method?: string
  ) => Promise<{
    success: boolean;
    twoFactorMethod?: string;
    deliveredChannels?: string[];
    maskedTarget?: string;
    deliveryNote?: string;
    cooldownSeconds?: number;
    remainingResends?: number;
    retryAfterSeconds?: number;
    message?: string;
  }>;
  updateTwoFactorPreferences: (params: {
    enabled: boolean;
    method: string;
    phone?: string;
  }) => Promise<{ success: boolean; message?: string }>;
  connectTelegramStart: () => Promise<{
    success: boolean;
    configured?: boolean;
    botUsername?: string;
    code?: string;
    deepLink?: string;
    error?: string;
  }>;
  verifyTelegramConnection: (code?: string) => Promise<{
    success: boolean;
    connected?: boolean;
    telegramChatId?: string;
    telegramUsername?: string;
    twoFactorEnabled?: boolean;
    twoFactorMethod?: string;
    error?: string;
  }>;
  disconnectTelegramAccount: () => Promise<{ success: boolean; twoFactorMethod?: string; message?: string }>;
  loginWithGoogle: () => Promise<{ success: boolean; message?: string }>;
  register: (
    data: Partial<User> & { password?: string; facultyInviteCode?: string }
  ) => Promise<{
    success: boolean;
    message?: string;
    institutionalId?: string;
    approvalNotice?: string;
    welcomeEmailSent?: boolean;
  }>;
  logout: () => void;
  switchDemoUser: (role: UserRole) => void;
  updateProfile: (updatedData: Partial<User>) => Promise<boolean>;
  resetPasswordRequest: (
    email: string,
    humanProof?: HumanProofPayload
  ) => Promise<ResetPasswordRequestResult>;
  verifyResetCode: (email: string, code: string) => Promise<{ valid: boolean; message?: string }>;
  confirmResetPassword: (email: string, code: string, newPassword: string) => Promise<{ success: boolean; message?: string }>;
  deleteAccount: () => Promise<{ success: boolean; message?: string }>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [isRestoring, setIsRestoring] = useState<boolean>(() =>
    Boolean(retrieveSessionToken() || getServerAuthToken())
  );

  // Restore session immediately from local cache for instant page reload across PC/mobile/tablet,
  // then pre-warm anti-bot challenges and sync database silently in the background.
  useEffect(() => {
    let cancelled = false;
    // Wake Render backend immediately on app launch while session restores
    warmupBackendConnection();

    async function restoreSessionFast() {
      // 1. Instant local initialization & cryptographic session restore (no network wait)
      let activeUser: User | null = null;
      try {
        storage.init();
        const sessionToken = retrieveSessionToken();
        if (sessionToken) {
          try {
            const verifyResult = await verifySessionToken(sessionToken);
            if (verifyResult.valid && verifyResult.payload) {
              const fromDir = storage.getUserById(verifyResult.payload.userId);
              const fromSnap = storage.getCurrentUserSnapshot();
              const existing =
                fromDir ||
                (fromSnap && fromSnap.id === verifyResult.payload.userId ? fromSnap : undefined);
              if (existing && String(existing.status || 'active').toLowerCase() !== 'inactive') {
                activeUser = existing;
                storage.setCurrentUserId(existing.id);
                storage.setCurrentUserSnapshot(existing);
              }
            }
          } catch {
            // Invalid or unreadable token; will check server session fallback below
          }
        }

        // Fast UI unblock when local session is already restored; verify server fallback only if needed
        if (activeUser && !cancelled) {
          setUser(activeUser);
          setIsRestoring(false);
        }

        // Fallback: if local token was missing/expired but server Bearer token is still valid, restore from server session
        if (!activeUser && getServerAuthToken()) {
          try {
            const serverSession = await fetchServerSessionStatus();
            if (serverSession.authenticated && serverSession.user?.id) {
              const fromDir = storage.getUserById(serverSession.user.id);
              const fromSnap = storage.getCurrentUserSnapshot();
              const candidate =
                fromDir ||
                (fromSnap && fromSnap.id === serverSession.user.id ? fromSnap : undefined);
              if (candidate && String(candidate.status || 'active').toLowerCase() !== 'inactive') {
                activeUser = candidate;
                const freshToken = await createSessionToken(candidate, 24 * 30);
                storeSessionToken(freshToken, true);
                storage.setCurrentUserId(candidate.id, true);
                storage.setCurrentUserSnapshot(candidate, true);
              }
            }
          } catch {
            // Server unreachable
          }
        }

        if (!activeUser) {
          removeSessionToken();
          setServerAuthToken(null);
          storage.setCurrentUserId('');
          storage.setCurrentUserSnapshot(null);
        }
      } catch (err) {
        console.warn('[AuthContext] Session restore notice:', err);
      } finally {
        if (!cancelled) {
          if (activeUser) setUser(activeUser);
          setIsRestoring(false);
          setIsLoading(false);
        }
      }

      // 2. Sync DB silently in the background (never blocks initial paint)
      setTimeout(() => {
        if (cancelled) return;
        if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
        storage
          .syncFromDatabaseDetailed()
          .then(async (syncRes) => {
            if (cancelled) return;
            if (syncRes.ok && !syncRes.authenticated && activeUser?.id) {
              const sessionStatus = await fetchServerSessionStatus();
              if (!cancelled && (sessionStatus.unauthorized || sessionStatus.missingToken)) {
                removeSessionToken();
                setServerAuthToken(null);
                storage.setCurrentUserId('');
                storage.setCurrentUserSnapshot(null);
                setUser(null);
                return;
              }
            }
            if (!syncRes.ok || !syncRes.authenticated) return;
            if (activeUser?.id) {
              const refreshed = storage.getUserById(activeUser.id);
              if (refreshed) {
                if (String(refreshed.status || 'active').toLowerCase() !== 'inactive') {
                  storage.setCurrentUserSnapshot(refreshed);
                  setUser({ ...refreshed });
                } else {
                  removeSessionToken();
                  setServerAuthToken(null);
                  storage.setCurrentUserId('');
                  storage.setCurrentUserSnapshot(null);
                  setUser(null);
                }
              }
            }
          })
          .catch(() => { });
      }, 150);
    }

    void restoreSessionFast();

    let authInvalidCheckInFlight = false;
    const handleServerAuthInvalid = () => {
      if (cancelled || authInvalidCheckInFlight) return;
      if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
      authInvalidCheckInFlight = true;
      void fetchServerSessionStatus()
        .then((status) => {
          if (cancelled) return;
          if (status.unauthorized || status.missingToken) {
            removeSessionToken();
            setServerAuthToken(null);
            storage.setCurrentUserId('');
            storage.setCurrentUserSnapshot(null);
            setUser(null);
          }
        })
        .finally(() => {
          authInvalidCheckInFlight = false;
        });
    };
    window.addEventListener('oass:server-auth-invalid', handleServerAuthInvalid);

    return () => {
      cancelled = true;
      window.removeEventListener('oass:server-auth-invalid', handleServerAuthInvalid);
    };
  }, []);

  const signedInUserId = user?.id;
  useEffect(() => {
    if (!signedInUserId || !isNativeMobileApp()) return;

    let request: AbortController | undefined;
    let nextCheck: ReturnType<typeof setTimeout> | undefined;

    const stop = () => {
      request?.abort();
      request = undefined;
      clearTimeout(nextCheck);
      nextCheck = undefined;
    };

    const check = async (watch: boolean) => {
      const token = getServerAuthToken();
      if (request || !token || document.hidden || !navigator.onLine) return;
      const controller = new AbortController();
      request = controller;
      const status = await fetchServerSessionStatus({ watch, signal: controller.signal });
      if (controller.signal.aborted) return;
      request = undefined;
      if (getServerAuthToken() !== token) return;

      if (status.unauthorized) {
        removeSessionToken();
        setServerAuthToken(null);
        storage.setCurrentUserId('');
        storage.setCurrentUserSnapshot(null);
        setUser(null);
        return;
      }

      nextCheck = setTimeout(() => {
        nextCheck = undefined;
        void check(status.authenticated);
      }, watch ? 1000 : status.authenticated ? 0 : 4000);
    };

    const restart = () => {
      stop();
      void check(false);
    };
    document.addEventListener('visibilitychange', restart);
    window.addEventListener('online', restart);
    window.addEventListener('offline', stop);
    restart();
    return () => {
      stop();
      document.removeEventListener('visibilitychange', restart);
      window.removeEventListener('online', restart);
      window.removeEventListener('offline', stop);
    };
  }, [signedInUserId]);

  const finalizeAuthenticatedSession = async (
    foundUser: User,
    rememberMe = true
  ): Promise<LoginResult> => {
    if (foundUser.status === 'inactive') {
      setIsLoading(false);
      return { success: false, message: 'Your account has been deactivated by the system administrator.' };
    }

    const sessionHours = rememberMe ? 24 * 30 : 24;
    const sessionToken = await createSessionToken(foundUser, sessionHours);
    storeSessionToken(sessionToken, rememberMe);

    storage.setCurrentUserId(foundUser.id, rememberMe);
    storage.setCurrentUserSnapshot(foundUser, rememberMe);

    // Wait for DB sync so users/submissions/assignments are immediately populated after login
    await Promise.race([
      storage.syncFromDatabase().catch(() => false),
      new Promise((resolve) => setTimeout(resolve, 3500)),
    ]);

    setUser(foundUser);

    recordLoginSession(foundUser).then((meta) => {
      storage.addAuditLog({
        userId: foundUser.id,
        userName: foundUser.name,
        userRole: foundUser.role,
        action: 'USER_LOGIN',
        entityType: 'Auth',
        entityId: foundUser.id,
        details: meta?.location
          ? `Successful authentication via web portal from ${meta.location}`
          : `Successful authentication via web portal (Cryptographic session issued)`,
        ipAddress: meta?.ipAddress || '127.0.0.1',
      });
    });

    setIsLoading(false);
    return { success: true };
  };

  const login = async (
    email: string,
    password?: string,
    rememberMe = true,
    humanProof?: HumanProofPayload,
    preferredRole?: 'student' | 'admin_or_faculty'
  ): Promise<LoginResult> => {
    setIsLoading(true);
    const identifier = email.trim();
    const cleanPass = (password || '').trim();

    if (!identifier || !cleanPass) {
      setIsLoading(false);
      return { success: false, message: 'Please enter both your ID/Email and Password.' };
    }

    // 1. Verify against live MySQL/TiDB / server store with anti-bot proof
    let foundUser: User | undefined;
    const serverAuth = await verifyCredentialsWithServer(
      identifier,
      cleanPass,
      humanProof,
      preferredRole,
      isNativeMobileApp()
    );

    if (serverAuth) {
      if (serverAuth.botBlocked) {
        setIsLoading(false);
        return {
          success: false,
          botBlocked: true,
          message: serverAuth.error || 'Please complete the "I\'m not a robot" check first.',
        };
      }
      if (serverAuth.networkError) {
        setIsLoading(false);
        return {
          success: false,
          message: serverAuth.error || 'Authentication server is temporarily busy. Please try again.',
        };
      }
      if (serverAuth.twoFactorDeliveryError) {
        setIsLoading(false);
        return {
          success: false,
          message: serverAuth.error || 'Could not send Two-Step Verification code.',
        };
      }
      if (!serverAuth.valid) {
        setIsLoading(false);
        return {
          success: false,
          message: serverAuth.notFound
            ? 'Account not found. Please check your ID/Email or Sign Up first.'
            : serverAuth.error || 'Invalid password. Please try again or use Forgot DOB / Password.',
        };
      }

      // New login location without 2FA: stay on Sign In form with inline email check alert
      if (serverAuth.requiresEmailVerification && !serverAuth.requiresTwoFactor && serverAuth.challengeId) {
        setIsLoading(false);
        return {
          success: true,
          requiresTwoFactor: false,
          requiresEmailVerification: true,
          newLoginLocation: true,
          challengeId: serverAuth.challengeId,
          maskedTarget: serverAuth.maskedTarget,
          message: serverAuth.error || 'New login location detected, please check your e-mail.',
        };
      }

      // Two-Step Verification required: pause login and present Step 2 OTP screen
      if (serverAuth.requiresTwoFactor && serverAuth.challengeId) {
        setIsLoading(false);
        return {
          success: true,
          requiresTwoFactor: true,
          newLoginLocation: serverAuth.newLoginLocation,
          lockVerificationMethod: serverAuth.lockVerificationMethod,
          challengeId: serverAuth.challengeId,
          twoFactorMethod: serverAuth.twoFactorMethod || 'email',
          deliveredChannels: serverAuth.deliveredChannels,
          maskedTarget: serverAuth.maskedTarget,
          deliveryNote: serverAuth.deliveryNote,
          smsFallbackUsed: serverAuth.smsFallbackUsed,
          cooldownSeconds: serverAuth.cooldownSeconds || 60,
          remainingResends: serverAuth.remainingResends ?? 2,
        };
      }

      if (!serverAuth.user) {
        setIsLoading(false);
        return { success: false, message: 'Unable to load user profile.' };
      }

      foundUser = serverAuth.user as User;
      if (serverAuth.sessionToken) {
        setServerAuthToken(serverAuth.sessionToken, rememberMe);
      }
      storage.saveUser(foundUser, foundUser, true);
      storage.setCurrentUserSnapshot(foundUser, rememberMe);
    } else {
      // Offline / local fallback
      await storage.syncFromDatabase();
      const users = storage.getUsers();
      const idDigits = identifier.replace(/\D/g, '');
      const isPhoneInput = !identifier.includes('@') && idDigits.length >= 10;
      foundUser = users.find(
        (u) =>
          u.email.toLowerCase() === identifier.toLowerCase() ||
          (u.studentIdNumber && u.studentIdNumber.toLowerCase() === identifier.toLowerCase()) ||
          (u.employeeIdNumber && u.employeeIdNumber.toLowerCase() === identifier.toLowerCase()) ||
          (isPhoneInput &&
            u.phone &&
            (u.phone.replace(/\D/g, '') === idDigits ||
              u.phone.replace(/\D/g, '').slice(-10) === idDigits.slice(-10)))
      );

      if (!foundUser) {
        setIsLoading(false);
        return {
          success: false,
          message: 'Account not found. Please check your ID, Email, Phone or Sign Up first.',
        };
      }

      const localHash = getStoredCredentialHash(foundUser.id);
      if (!localHash) {
        setIsLoading(false);
        return {
          success: false,
          message: 'Unable to verify password offline. Please connect to the server to sign in.',
        };
      }
      const ok = await verifyPassword(cleanPass, localHash);
      if (!ok) {
        setIsLoading(false);
        return { success: false, message: 'Invalid ID/Email or password.' };
      }
    }

    return finalizeAuthenticatedSession(foundUser, rememberMe);
  };

  const completeNewLocationLogin = async (
    challengeId: string,
    rememberMe = true
  ): Promise<{ approved: boolean; expired?: boolean; result?: LoginResult }> => {
    const status = await checkNewLocationStatus(challengeId);
    if (status.expired) {
      return { approved: false, expired: true };
    }
    if (!status.approved || !status.user || !status.sessionToken) {
      return { approved: false };
    }
    const foundUser = status.user as User;
    setServerAuthToken(status.sessionToken, rememberMe);
    storage.saveUser(foundUser, foundUser, true);
    storage.setCurrentUserSnapshot(foundUser, rememberMe);
    const finalized = await finalizeAuthenticatedSession(foundUser, rememberMe);
    return { approved: true, result: finalized };
  };

  const completeTwoFactorLogin = async (challengeId: string, code: string, rememberMe = true): Promise<LoginResult> => {
    setIsLoading(true);
    const res = await verifyLoginTwoFactor({ challengeId, code: code.trim() });
    if (res.valid && res.requiresTwoFactor && res.challengeId) {
      setIsLoading(false);
      return { ...res, success: true };
    }
    if (!res.valid || !res.user || !res.sessionToken) {
      setIsLoading(false);
      return {
        success: false,
        message: res.error || 'Invalid or expired 2-Step Verification code.',
      };
    }

    const foundUser = res.user as User;
    setServerAuthToken(res.sessionToken, rememberMe);
    storage.saveUser(foundUser, foundUser, true);
    storage.setCurrentUserSnapshot(foundUser, rememberMe);
    return finalizeAuthenticatedSession(foundUser, rememberMe);
  };

  const resendTwoFactorCode = async (challengeId: string, method?: string) => {
    const res = await resendLoginTwoFactor({ challengeId, method });
    if (!res.success) {
      return {
        success: false,
        retryAfterSeconds: res.retryAfterSeconds,
        remainingResends: res.remainingResends,
        message: res.error || 'Could not resend 2-Step Verification code.',
      };
    }
    return {
      success: true,
      twoFactorMethod: res.twoFactorMethod,
      deliveredChannels: res.deliveredChannels,
      maskedTarget: res.maskedTarget,
      deliveryNote: res.deliveryNote,
      cooldownSeconds: res.cooldownSeconds || 60,
      remainingResends: res.remainingResends ?? 0,
    };
  };

  const updateTwoFactorPreferences = async (params: {
    enabled: boolean;
    method: string;
    phone?: string;
  }) => {
    if (!user) return { success: false, message: 'No active session.' };
    const res = await updateUserTwoFactorSettings(user.id, {
      twoFactorEnabled: params.enabled,
      twoFactorMethod: params.method,
      phone: params.phone,
    });
    if (!res.success) {
      return { success: false, message: res.error || 'Failed to update Two-Step Verification settings.' };
    }

    const updatedUser: User = {
      ...user,
      twoFactorEnabled: params.enabled,
      twoFactorMethod: res.twoFactorMethod || params.method,
      ...(params.phone ? { phone: params.phone } : {}),
    };
    storage.saveUser(updatedUser);
    setUser(updatedUser);

    storage.addAuditLog({
      userId: user.id,
      userName: user.name,
      userRole: user.role,
      action: 'TWO_FACTOR_UPDATED',
      entityType: 'Auth',
      entityId: user.id,
      details: `Two-Step Verification ${params.enabled ? `enabled (${res.twoFactorMethod || params.method})` : 'disabled'} by user`,
      ipAddress: '127.0.0.1',
    });

    return { success: true };
  };

  const connectTelegramStart = async () => {
    if (!user) return { success: false, error: 'No active session.' };
    return startTelegramConnect(user.id);
  };

  const verifyTelegramConnection = async (code?: string) => {
    if (!user) return { success: false, connected: false, error: 'No active session.' };
    const res = await verifyTelegramConnect(user.id, code);
    if (res.success && res.connected && res.telegramChatId) {
      const existingChannels = String(user.twoFactorMethod || 'email')
        .toLowerCase()
        .split(/[,+|\s]+/)
        .filter((s) => s === 'email' || s === 'telegram');
      if (!existingChannels.includes('telegram')) existingChannels.push('telegram');
      const fallbackMethod = (['email', 'telegram'] as const).filter((c) => existingChannels.includes(c)).join(',') || 'telegram';

      const updatedUser: User = {
        ...user,
        telegramChatId: res.telegramChatId,
        telegramUsername: res.telegramUsername,
        twoFactorEnabled: res.twoFactorEnabled ?? true,
        twoFactorMethod: res.twoFactorMethod || fallbackMethod,
      };
      storage.saveUser(updatedUser);
      setUser(updatedUser);
    }
    return res;
  };

  const disconnectTelegramAccount = async () => {
    if (!user) return { success: false, message: 'No active session.' };
    const res = await disconnectTelegramOnServer(user.id);
    if (!res.success) {
      return { success: false, message: res.error || 'Could not disconnect Telegram.' };
    }
    const updatedUser: User = {
      ...user,
      telegramChatId: undefined,
      telegramUsername: undefined,
      twoFactorMethod: res.twoFactorMethod || 'email',
    };
    storage.saveUser(updatedUser);
    setUser(updatedUser);
    return { success: true, twoFactorMethod: updatedUser.twoFactorMethod };
  };

  const loginWithGoogle = async () => {
    return { success: false, message: 'Google Sign-In is not configured.' };
  };

  const register = async (
    data: Partial<User> & { password?: string; facultyInviteCode?: string }
  ) => {
    setIsLoading(true);

    const email = data.email?.trim();
    if (!email || !data.name) {
      setIsLoading(false);
      return { success: false, message: 'Name and email are required.' };
    }

    // Allow student and faculty self-registration; administrator creation requires server authorization
    const role: UserRole = data.role === 'admin' ? 'admin' : data.role === 'faculty' ? 'faculty' : 'student';

    if (role === 'admin' && user?.role !== 'admin' && !(data as any).adminPasskey) {
      setIsLoading(false);
      return { success: false, message: 'Administrator registration requires server authorization.' };
    }

    const cleanInviteCode = (data.facultyInviteCode || '').trim().toUpperCase();
    if (role === 'faculty' && user?.role !== 'admin' && !cleanInviteCode) {
      setIsLoading(false);
      return {
        success: false,
        message: 'A valid Admin-generated Faculty Invite Code is required for Teacher / Faculty registration.',
      };
    }

    const depts = storage.getDepartments();
    const dept = depts.find((d) => d.id === data.departmentId) || depts[0];

    const cleanPassword = (data.password || '').trim();
    if (cleanPassword.length < 8 || !/[A-Za-z]/.test(cleanPassword) || !/\d/.test(cleanPassword)) {
      setIsLoading(false);
      return {
        success: false,
        message: 'Password must be at least 8 characters and include at least 1 letter and 1 number.',
      };
    }

    const cleanPhone = typeof data.phone === 'string' && data.phone.trim() ? data.phone.trim() : undefined;
    const hashedPassword = await hashPassword(cleanPassword);

    const takenIds = storage
      .getUsers()
      .flatMap((u) => [u.studentIdNumber || '', u.employeeIdNumber || ''])
      .filter(Boolean);
    const autoGeneratedId = generateInstitutionalId(role, takenIds);

    const newUser: User = {
      id: `user-${role.slice(0, 3)}-${Date.now()}`,
      name: data.name,
      email,
      role,
      avatarUrl:
        role === 'admin'
          ? 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150&auto=format&fit=crop&q=80'
          : role === 'faculty'
            ? 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=150&auto=format&fit=crop&q=80'
            : 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=150&auto=format&fit=crop&q=80',
      status: 'active',
      ...(cleanPhone ? { phone: cleanPhone } : {}),
      departmentId: dept.id,
      departmentName: dept.name,
      studentIdNumber: role === 'student' ? (data.studentIdNumber || autoGeneratedId) : undefined,
      employeeIdNumber: role !== 'student' ? (data.employeeIdNumber || autoGeneratedId) : undefined,
      semester: role === 'student' ? (data.semester || 1) : undefined,
      program: data.program || (role === 'student' ? 'Undergraduate Degree' : role === 'admin' ? 'System Administration' : 'Department Faculty'),
      joinedDate: new Date().toISOString().split('T')[0],
      ...(cleanInviteCode ? { facultyInviteCode: cleanInviteCode } : {}),
      twoFactorEnabled: false,
      twoFactorMethod: 'email',
    };

    const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Kolkata';
    // The device cache can contain deleted or offline profiles. Only the
    // registration endpoint can confirm an email conflict or create an account.
    const serverReg = await registerUserOnServer({
      ...newUser,
      passwordHash: hashedPassword,
      timezone,
      ...(cleanInviteCode ? { facultyInviteCode: cleanInviteCode } : {}),
      ...((data as any).adminPasskey ? { adminPasskey: (data as any).adminPasskey } : {}),
    });
    if (!serverReg.success) {
      setIsLoading(false);
      return {
        success: false,
        message: serverReg.networkError
          ? 'Could not confirm registration. Check your connection and try signing in or registering again.'
          : serverReg.error || 'Registration failed.',
      };
    }

    if (serverReg.facultyInviteCode) {
      newUser.facultyInviteCode = serverReg.facultyInviteCode;
    }

    if (serverReg.institutionalId) {
      if (role === 'student') {
        newUser.studentIdNumber = serverReg.institutionalId;
      } else {
        newUser.employeeIdNumber = serverReg.institutionalId;
      }
    }
    const finalId = newUser.studentIdNumber || newUser.employeeIdNumber || autoGeneratedId;

    storage.saveUser({ ...newUser, password: hashedPassword }, undefined, true);
    if (serverReg.sessionToken) {
      setServerAuthToken(serverReg.sessionToken, true);
    }

    // Issue signed session token in persistent storage
    const token = await createSessionToken(newUser, 24 * 30);
    storeSessionToken(token, true);

    setUser(newUser);
    storage.setCurrentUserId(newUser.id, true);
    storage.setCurrentUserSnapshot(newUser, true);
    void storage.syncFromDatabase();
    if (serverReg.welcomeEmailSent === undefined) {
      sendAccountCreatedEmail({
        email: newUser.email,
        name: newUser.name,
        role: newUser.role,
        identifier: finalId,
        departmentName: newUser.departmentName,
      });
    }
    recordLoginSession(newUser);

    if (role === 'student') {
      const courses = storage.getCourses();
      courses.slice(0, 3).forEach((c) => {
        if (!c.enrolledStudentIds.includes(newUser.id)) {
          c.enrolledStudentIds.push(newUser.id);
          storage.saveCourse(c, undefined, true);
        }
      });
    }

    storage.addAuditLog({
      userId: newUser.id,
      userName: newUser.name,
      userRole: newUser.role,
      action: 'USER_REGISTERED',
      entityType: 'Auth',
      entityId: newUser.id,
      details: `New ${newUser.role} self-registered with identifier ${finalId}`,
      ipAddress: '127.0.0.1',
    });

    setIsLoading(false);
    return {
      success: true,
      institutionalId: finalId,
      welcomeEmailSent: serverReg.welcomeEmailSent,
    };
  };

  const logout = () => {
    const currentToken = retrieveSessionToken();
    if (currentToken) {
      // SECURITY FIX: Invalidate and blacklist token on logout
      revokeSessionToken(currentToken);
    }
    removeSessionToken();
    if (user) {
      recordLogoutSession({
        id: user.id,
        email: user.email,
        name: user.name,
        role: user.role,
      });
      storage.addAuditLog({
        userId: user.id,
        userName: user.name,
        userRole: user.role,
        action: 'USER_LOGOUT',
        entityType: 'Auth',
        entityId: user.id,
        details: `User session terminated and token revoked`,
        ipAddress: '127.0.0.1',
      });
    }
    setServerAuthToken(null);
    setUser(null);
    storage.setCurrentUserId('');
    storage.setCurrentUserSnapshot(null);
    storage.clearSensitiveCaches();
    resetVisitorSession();
  };

  const switchDemoUser = async (_targetRole: UserRole) => {
    // Client-side unauthenticated role impersonation is disabled for security.
    console.warn('[Security] Demo role switching is disabled.');
  };

  const updateProfile = async (updatedData: Partial<User>) => {
    if (!user) return false;

    try {
      if (updatedData.avatarUrl !== undefined) {
        if (updatedData.avatarUrl && updatedData.avatarUrl.trim() !== '') {
          localStorage.setItem(`oass_custom_avatar_${user.id}`, updatedData.avatarUrl);
        } else {
          localStorage.removeItem(`oass_custom_avatar_${user.id}`);
        }
      }

      if (updatedData.coverUrl !== undefined) {
        if (updatedData.coverUrl && updatedData.coverUrl.trim() !== '') {
          localStorage.setItem(`oass_custom_cover_${user.id}`, updatedData.coverUrl);
        } else {
          localStorage.removeItem(`oass_custom_cover_${user.id}`);
        }
      }
    } catch (e) {
      console.warn('Could not write custom photo key to localStorage:', e);
    }

    const updated: User = {
      ...user,
      ...updatedData,
    };
    storage.saveUser(updated);
    storage.setCurrentUserSnapshot(updated);
    setUser(updated);

    storage.addAuditLog({
      userId: user.id,
      userName: user.name,
      userRole: user.role,
      action: 'PROFILE_UPDATED',
      entityType: 'User',
      entityId: user.id,
      details: `Updated personal account profile information`,
      ipAddress: '127.0.0.1',
    });

    return true;
  };

  /**
   * Server-verified Password Reset Request:
   * - Enforces anti-bot ("I'm not a robot") challenge & strict database-only membership
   * - Enforces 60s cooldown & max 3 dispatches per 30 minutes
   */
  const resetPasswordRequest = async (
    email: string,
    humanProof?: HumanProofPayload
  ): Promise<ResetPasswordRequestResult> => {
    const cleanEmail = email.trim();
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      return {
        success: false,
        emailSent: false,
        message: 'Please enter a valid registered email address.',
      };
    }

    const serverRes = await requestForgotPasswordCode({
      email: cleanEmail,
      ...(humanProof || {}),
    });

    if (!serverRes.success || !serverRes.emailSent) {
      return {
        success: false,
        emailSent: false,
        code: serverRes.code,
        retryAfterSeconds: serverRes.retryAfterSeconds,
        remainingResends: serverRes.remainingResends,
        emailError: serverRes.error,
        message:
          serverRes.error ||
          'Unable to send the 6-digit verification code to your email right now.',
      };
    }

    const deliveredAddress = serverRes.deliveredTo || cleanEmail;
    const target = storage.getUserByEmail(cleanEmail);
    if (target) {
      storage.addAuditLog({
        userId: target.id,
        userName: target.name,
        userRole: target.role,
        action: 'PASSWORD_RESET_REQUESTED',
        entityType: 'Auth',
        entityId: target.id,
        details: `6-digit recovery OTP dispatched to ${deliveredAddress} (Expires in 15 minutes)`,
        ipAddress: '127.0.0.1',
      });
    }

    return {
      success: true,
      emailSent: true,
      deliveredTo: [deliveredAddress],
      recipientEmail: deliveredAddress,
      cooldownSeconds: serverRes.cooldownSeconds,
      remainingResends: serverRes.remainingResends,
      message: `A 6-digit verification code has been sent to ${deliveredAddress}. Please check your inbox and spam folder.`,
    };
  };

  /**
   * Verifies the 6-digit recovery code against the server before allowing password entry.
   */
  const verifyResetCode = async (email: string, code: string) => {
    const cleanEmail = email.trim();
    const cleanCode = code.trim();
    if (!/^\d{6}$/.test(cleanCode)) {
      return { valid: false, message: 'Please enter the 6-digit verification code.' };
    }

    const res = await verifyForgotPasswordCode({
      email: cleanEmail,
      code: cleanCode,
    });
    if (!res.valid) {
      return {
        valid: false,
        message: res.error || 'Invalid or expired 6-digit verification code.',
      };
    }
    return { valid: true };
  };

  /**
   * Confirms password reset on server & updates local credential store + MySQL.
   */
  const confirmResetPassword = async (email: string, code: string, newPassword: string) => {
    const hashedPassword = await hashPassword(newPassword);
    const serverRes = await confirmForgotPasswordReset({
      email: email.trim(),
      code: code.trim(),
      newPassword,
      passwordHash: hashedPassword,
    });

    if (!serverRes.success || !serverRes.userId) {
      return {
        success: false,
        message: serverRes.error || 'Invalid or expired verification code.',
      };
    }

    setStoredCredentialHash(serverRes.userId, hashedPassword);

    const target = storage.getUserById(serverRes.userId);
    if (target) {
      storage.addAuditLog({
        userId: target.id,
        userName: target.name,
        userRole: target.role,
        action: 'PASSWORD_RESET',
        entityType: 'Auth',
        entityId: target.id,
        details: `Password successfully updated with PBKDF2 hash via verified 6-digit recovery code`,
        ipAddress: '127.0.0.1',
      });
    }

    return { success: true, message: 'Password updated successfully! You can now log in.' };
  };

  const deleteAccount = async (): Promise<{ success: boolean; message?: string }> => {
    if (!user) return { success: false, message: 'No active session.' };
    if (user.role === 'admin') {
      return { success: false, message: 'Administrator accounts cannot be deleted.' };
    }
    const userId = user.id;

    // Enforce Admin approval for students on the backend & record in deleted_accounts
    const serverRes = await completeAccountDeletionOnServer(userId, {
      userName: user.name,
      userEmail: user.email,
      userRole: user.role,
      studentIdNumber: user.studentIdNumber,
      departmentName: user.departmentName,
      deletedBy: user.name,
    });

    if (!serverRes.success) {
      return {
        success: false,
        message: serverRes.error || 'Account deletion could not be completed on server.',
      };
    }

    const result = storage.purgeUserPersonalData(userId);
    if (result.success) {
      const currentToken = retrieveSessionToken();
      if (currentToken) {
        revokeSessionToken(currentToken);
      }
      removeSessionToken();
      setServerAuthToken(null);
      setUser(null);
      storage.setCurrentUserId('');
      storage.setCurrentUserSnapshot(null);
      storage.clearSensitiveCaches();
    }
    return result;
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        isAuthenticated: !!user,
        isLoading,
        isRestoring,
        login,
        completeTwoFactorLogin,
        completeNewLocationLogin,
        resendTwoFactorCode,
        updateTwoFactorPreferences,
        connectTelegramStart,
        verifyTelegramConnection,
        disconnectTelegramAccount,
        loginWithGoogle,
        register,
        logout,
        switchDemoUser,
        updateProfile,
        resetPasswordRequest,
        verifyResetCode,
        confirmResetPassword,
        deleteAccount,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
