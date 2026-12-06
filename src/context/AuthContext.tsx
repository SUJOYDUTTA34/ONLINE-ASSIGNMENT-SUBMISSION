import React, { createContext, useContext, useState, useEffect } from 'react';
import { User, UserRole } from '../types';
import { storage } from '../services/storage';
import {
  recordLoginAndNotify,
  recordLogoutSession,
  sendForgotPasswordEmail,
  verifyResetCodeOnServer,
  confirmResetPasswordOnServer,
  sendAccountCreatedEmail,
  sendPasswordChangedEmail,
  completeAccountDeletionOnServer,
  verifyCredentialsWithServer,
} from '../services/dbSync';
import { verifyPassword, getStoredCredentialHash } from '../lib/security';
import {
  createSessionToken,
  verifySessionToken,
  revokeSessionToken,
  generatePasswordResetToken,
  verifyResetTokenOnly,
  verifyAndConsumeResetToken,
  hashPassword,
  storeSessionToken,
  retrieveSessionToken,
  removeSessionToken,
} from '../lib/security';

export interface ResetPasswordRequestResult {
  success: boolean;
  message?: string;
  emailSent?: boolean;
  provider?: string;
  deliveredTo?: string[];
  recipientEmail?: string;
  debugCode?: string;
  emailError?: string;
}

interface AuthContextType {
  user: User | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  login: (email: string, password?: string, rememberMe?: boolean) => Promise<{ success: boolean; message?: string }>;
  loginWithGoogle: () => Promise<{ success: boolean; message?: string }>;
  register: (data: Partial<User> & { password?: string }) => Promise<{ success: boolean; message?: string }>;
  logout: () => void;
  switchDemoUser: (role: UserRole) => void;
  updateProfile: (updatedData: Partial<User>) => Promise<boolean>;
  resetPasswordRequest: (email: string) => Promise<ResetPasswordRequestResult>;
  verifyResetCode: (email: string, code: string) => Promise<{ valid: boolean; message?: string }>;
  confirmResetPassword: (email: string, code: string, newPassword: string) => Promise<{ success: boolean; message?: string }>;
  deleteAccount: () => Promise<{ success: boolean; message?: string }>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  // Initialize and verify cryptographic JWT-like session token with sessionStorage isolation
  useEffect(() => {
    async function restoreSession() {
      storage.init();
      await storage.syncFromDatabase();
      const sessionToken = retrieveSessionToken();
      if (sessionToken) {
        const verifyResult = await verifySessionToken(sessionToken);
        if (verifyResult.valid && verifyResult.payload) {
          const existing = storage.getUserById(verifyResult.payload.userId);
          if (existing && existing.status === 'active') {
            setUser(existing);
            storage.setCurrentUserId(existing.id);
            setIsLoading(false);
            return;
          }
        }
        // Token invalid, expired, or revoked
        removeSessionToken();
        storage.setCurrentUserId('');
      } else {
        // Fallback check on existing session ID
        const storedUserId = storage.getCurrentUserId();
        if (storedUserId) {
          const existing = storage.getUserById(storedUserId);
          if (existing && existing.status === 'active') {
            setUser(existing);
            // Upgrade legacy session to signed token in secure session store
            const token = await createSessionToken(existing);
            storeSessionToken(token);
          } else {
            storage.setCurrentUserId('');
          }
        }
      }
      setIsLoading(false);
    }
    restoreSession();
  }, []);

  const login = async (email: string, password?: string, _rememberMe?: boolean) => {
    setIsLoading(true);
    const identifier = email.trim();
    const cleanPass = (password || '').trim();

    if (!identifier || !cleanPass) {
      setIsLoading(false);
      return { success: false, message: 'Please enter both your ID/Email and Password.' };
    }

    // 1. Verify against live MySQL/TiDB backend first
    let foundUser: User | undefined;
    const serverAuth = await verifyCredentialsWithServer(identifier, cleanPass);

    if (serverAuth) {
      if (!serverAuth.valid || !serverAuth.user) {
        setIsLoading(false);
        return {
          success: false,
          message: serverAuth.notFound
            ? 'Account not found. Please check your ID/Email or Sign Up first.'
            : 'Invalid password. Please try again or use Forgot DOB / Password.',
        };
      }
      foundUser = serverAuth.user as User;
      storage.saveUser(foundUser);
      await storage.syncFromDatabase();
    } else {
      // Offline / local fallback
      await storage.syncFromDatabase();
      const users = storage.getUsers();
      foundUser = users.find(
        (u) =>
          u.email.toLowerCase() === identifier.toLowerCase() ||
          (u.studentIdNumber && u.studentIdNumber.toLowerCase() === identifier.toLowerCase()) ||
          (u.employeeIdNumber && u.employeeIdNumber.toLowerCase() === identifier.toLowerCase())
      );

      if (!foundUser) {
        setIsLoading(false);
        return {
          success: false,
          message: 'Account not found. Please check your ID/Email or Sign Up first.',
        };
      }

      const localHash = getStoredCredentialHash(foundUser.id);
      if (localHash) {
        const ok = await verifyPassword(cleanPass, localHash);
        if (!ok) {
          setIsLoading(false);
          return { success: false, message: 'Invalid ID/Email or password.' };
        }
      }
    }

    if (foundUser.status === 'inactive') {
      setIsLoading(false);
      return { success: false, message: 'Your account has been deactivated by the system administrator.' };
    }

    // Generate signed HMAC session token with 2-hour expiration in secure storage
    const sessionToken = await createSessionToken(foundUser, 2);
    storeSessionToken(sessionToken);

    setUser(foundUser);
    storage.setCurrentUserId(foundUser.id);

    // Track IP, location & login time in DB and dispatch HTML security alert email
    recordLoginAndNotify(foundUser).then((meta) => {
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

  const loginWithGoogle = async () => {
    return { success: false, message: 'Google Sign-In is not configured.' };
  };

  const register = async (data: Partial<User> & { password?: string }) => {
    setIsLoading(true);
    await new Promise((r) => setTimeout(r, 400));

    if (!data.email || !data.name) {
      setIsLoading(false);
      return { success: false, message: 'Name and email are required.' };
    }

    const existing = storage.getUserByEmail(data.email);
    if (existing) {
      setIsLoading(false);
      return { success: false, message: 'An account with this email address already exists.' };
    }

    // Allow student, faculty, and administrator self-registration with dedicated role selection
    const role: UserRole = data.role === 'admin' ? 'admin' : data.role === 'faculty' ? 'faculty' : 'student';

    if (role === 'admin' && (data as any).adminPasskey !== 'ADMIN-2026') {
      setIsLoading(false);
      return { success: false, message: 'Administrator registration requires a valid Admin Security Passkey (ADMIN-2026).' };
    }

    const depts = storage.getDepartments();
    const dept = depts.find((d) => d.id === data.departmentId) || depts[0];

    const hashedPassword = data.password ? await hashPassword(data.password) : await hashPassword('password123');

    const newUser: User = {
      id: `user-${role.slice(0, 3)}-${Date.now()}`,
      name: data.name,
      email: data.email,
      role,
      avatarUrl:
        role === 'admin'
          ? 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150&auto=format&fit=crop&q=80'
          : role === 'faculty'
          ? 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=150&auto=format&fit=crop&q=80'
          : 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=150&auto=format&fit=crop&q=80',
      status: 'active',
      phone: data.phone || '+91 98765 43210',
      departmentId: dept.id,
      departmentName: dept.name,
      studentIdNumber: role === 'student' ? (data.studentIdNumber || `STU-${Date.now().toString().slice(-4)}`) : undefined,
      employeeIdNumber: role !== 'student' ? (data.employeeIdNumber || (role === 'admin' ? `ADM-${Date.now().toString().slice(-4)}` : `FAC-${Date.now().toString().slice(-4)}`)) : undefined,
      semester: role === 'student' ? (data.semester || 1) : undefined,
      program: data.program || (role === 'student' ? 'Undergraduate Degree' : role === 'admin' ? 'System Administration' : 'Department Faculty'),
      joinedDate: new Date().toISOString().split('T')[0],
      password: hashedPassword,
    };

    storage.saveUser(newUser);

    // Issue signed session token in secure storage
    const token = await createSessionToken(newUser, 2);
    storeSessionToken(token);

    setUser(newUser);
    storage.setCurrentUserId(newUser.id);
    sendAccountCreatedEmail({
      email: newUser.email,
      name: newUser.name,
      role: newUser.role,
      identifier: newUser.studentIdNumber || newUser.employeeIdNumber,
      departmentName: newUser.departmentName,
    });
    recordLoginAndNotify(newUser);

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
      details: `New ${newUser.role} self-registered with identifier ${newUser.studentIdNumber || newUser.employeeIdNumber}`,
      ipAddress: '127.0.0.1',
    });

    setIsLoading(false);
    return { success: true };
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
    setUser(null);
    storage.setCurrentUserId('');
  };

  const switchDemoUser = async (targetRole: UserRole) => {
    const users = storage.getUsers();
    let demoUser: User | undefined;

    if (targetRole === 'admin') {
      demoUser = users.find((u) => u.role === 'admin');
    } else if (targetRole === 'faculty') {
      demoUser = users.find((u) => u.role === 'faculty');
    } else {
      demoUser = users.find((u) => u.role === 'student');
    }

    if (demoUser) {
      const token = await createSessionToken(demoUser, 2);
      storeSessionToken(token);

      setUser(demoUser);
      storage.setCurrentUserId(demoUser.id);
      storage.addAuditLog({
        userId: demoUser.id,
        userName: demoUser.name,
        userRole: demoUser.role,
        action: 'DEMO_ROLE_SWITCH',
        entityType: 'Auth',
        entityId: demoUser.id,
        details: `Switched demo context to role: ${targetRole} (${demoUser.name})`,
        ipAddress: '127.0.0.1',
      });
    }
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
   * SECURITY FIX: Password reset flow
   * - Syncs with server database first so accounts on server are always found
   * - Dispatches 6-digit OTP to the exact email address entered by the user
   * - Random, single-use, 15-minute time-limited cryptographic token
   */
  const resetPasswordRequest = async (email: string): Promise<ResetPasswordRequestResult> => {
    const cleanEmail = email.trim();
    if (!cleanEmail) {
      return { success: false, message: 'Please enter your registered email address.' };
    }

    await storage.syncFromDatabase();
    let target = storage.getUserByEmail(cleanEmail);

    const tokenResult = generatePasswordResetToken(cleanEmail, target?.id || cleanEmail);
    if (!tokenResult.success || !tokenResult.code) {
      return {
        success: false,
        message: tokenResult.error || 'Unable to process password reset request right now.',
      };
    }

    // Dispatch sleek HTML verification email to the exact email entered by the user
    const mailRes = await sendForgotPasswordEmail({
      email: cleanEmail,
      name: target?.name || 'Portal User',
      role: target?.role || 'student',
      code: tokenResult.code,
      userId: target?.id,
    });

    if (!target && mailRes?.user) {
      target = {
        id: mailRes.user.id,
        name: mailRes.user.name,
        email: mailRes.user.email,
        alternateEmail: mailRes.user.alternateEmail,
        role: (mailRes.user.role as UserRole) || 'student',
        avatarUrl: '',
        status: 'active',
        departmentId: 'dept-1',
        joinedDate: new Date().toISOString(),
      };
      storage.saveUser(target);
    }

    if (!target) {
      return {
        success: false,
        message: 'No registered account found for this email address. Please check the email or Sign Up first.',
      };
    }

    storage.addAuditLog({
      userId: target.id,
      userName: target.name,
      userRole: target.role,
      action: 'PASSWORD_RESET_REQUESTED',
      entityType: 'Auth',
      entityId: target.id,
      details: `Single-use recovery token issued for ${cleanEmail} (Expires in 15 minutes at ${new Date(
        tokenResult.expiresAt || Date.now()
      ).toLocaleTimeString()})`,
      ipAddress: '127.0.0.1',
    });

    return {
      success: true,
      emailSent: Boolean(mailRes?.emailSent),
      provider: mailRes?.provider,
      deliveredTo: mailRes?.deliveredTo,
      recipientEmail: mailRes?.recipientEmail || cleanEmail,
      debugCode: tokenResult.code,
      emailError: mailRes?.error,
      message: mailRes?.emailSent
        ? `A 6-digit verification code has been dispatched to ${mailRes.recipientEmail || cleanEmail}.`
        : 'Verification code generated. Check your inbox or use the recovery token below.',
    };
  };

  const verifyResetCode = async (email: string, code: string) => {
    const cleanEmail = email.trim();
    const cleanCode = code.trim();
    if (!cleanCode || cleanCode.length !== 6) {
      return { valid: false, message: 'Please enter the 6-digit verification code.' };
    }

    const serverCheck = await verifyResetCodeOnServer(cleanEmail, cleanCode);
    if (serverCheck && !serverCheck.notFoundOnServer) {
      if (!serverCheck.valid) {
        verifyResetTokenOnly(cleanEmail, cleanCode);
        return { valid: false, message: serverCheck.error || 'Invalid verification code.' };
      }
      return { valid: true };
    }

    const localCheck = verifyResetTokenOnly(cleanEmail, cleanCode);
    return { valid: localCheck.valid, message: localCheck.error };
  };

  /**
   * SECURITY FIX: Password reset confirmation
   * - Validates token existence, expiration (<= 15 min), single-use flag, and max 3 attempts
   * - Salts and hashes new password with PBKDF2 (100,000 rounds)
   * - Synchronizes updated hash to both server database and client storage
   */
  const confirmResetPassword = async (email: string, code: string, newPassword: string) => {
    const cleanEmail = email.trim();
    const cleanCode = code.trim();

    await storage.syncFromDatabase();
    const localVerify = verifyAndConsumeResetToken(cleanEmail, cleanCode);
    const target =
      (localVerify.userId ? storage.getUserById(localVerify.userId) : undefined) ||
      storage.getUserByEmail(cleanEmail);

    const hashedPassword = await hashPassword(newPassword);
    const serverConfirm = await confirmResetPasswordOnServer({
      email: cleanEmail,
      code: cleanCode,
      passwordHash: hashedPassword,
      userId: target?.id,
    });

    if (!localVerify.valid && !serverConfirm.success) {
      return {
        success: false,
        message: localVerify.error || serverConfirm.error || 'Invalid or expired verification token.',
      };
    }

    const resolvedUserId = target?.id || serverConfirm.userId;
    if (!resolvedUserId) {
      return { success: false, message: 'User record not found.' };
    }

    storage.updateUserPassword(resolvedUserId, hashedPassword);

    if (target) {
      sendPasswordChangedEmail({
        userEmail: cleanEmail.includes('@') ? cleanEmail : target.email,
        userName: target.name,
        userRole: target.role,
      });

      storage.addAuditLog({
        userId: target.id,
        userName: target.name,
        userRole: target.role,
        action: 'PASSWORD_RESET',
        entityType: 'Auth',
        entityId: target.id,
        details: `Password successfully updated with PBKDF2 hash via verified recovery token`,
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
      setUser(null);
      storage.setCurrentUserId('');
    }
    return result;
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        isAuthenticated: !!user,
        isLoading,
        login,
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
