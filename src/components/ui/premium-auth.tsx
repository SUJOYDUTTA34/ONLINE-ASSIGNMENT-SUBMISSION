import React, { useState, useEffect, useRef } from 'react';
import { motion } from 'motion/react';
import { useAuth } from '../../context/AuthContext';
import { storage } from '../../services/storage';
import { PasswordStrength } from '@/components/ui/password-strength';
import { ShinyButton } from '@/components/ui/shiny-button';
import { ThemeToggle } from '../common/ThemeToggle';
import { HumanVerificationBox, HumanProofValue } from '../common/HumanVerificationBox';
import { generateStrongPassword, generateInstitutionalId } from '../../lib/security';
import webpageLogo from '../../assets/images/webpage_logo_1791176307030.jpg';
import {
  Mail,
  Lock,
  Eye,
  EyeOff,
  User,
  GraduationCap,
  ArrowRight,
  CheckCircle2,
  AlertCircle,
  Loader2,
  X,
  Shield,
  Calendar,
  ArrowLeft,
  RotateCcw,
  Send,
  Sparkles,
} from 'lucide-react';

export interface AuthFormProps {
  defaultMode?: 'login' | 'register';
  onSuccess?: () => void;
  onOpenForgotPassword?: () => void;
  onClose?: () => void;
  showCloseButton?: boolean;
}

function calculateAge(dobString: string): number | null {
  if (!dobString || !/^\d{4}-\d{2}-\d{2}$/.test(dobString.trim())) return null;
  const birthDate = new Date(dobString.trim());
  if (isNaN(birthDate.getTime())) return null;
  const today = new Date();
  let age = today.getFullYear() - birthDate.getFullYear();
  const m = today.getMonth() - birthDate.getMonth();
  if (m < 0 || (m === 0 && today.getDate() < birthDate.getDate())) {
    age--;
  }
  return age >= 0 && age < 130 ? age : null;
}

export const AuthForm: React.FC<AuthFormProps> = ({
  defaultMode = 'login',
  onSuccess,
  onOpenForgotPassword,
  onClose,
  showCloseButton = false,
}) => {
  const { login, register, completeTwoFactorLogin, resendTwoFactorCode } = useAuth();
  const [mode, setMode] = useState<'login' | 'register'>(defaultMode);

  // Login state
  const [loginRoleTab, setLoginRoleTab] = useState<'student' | 'faculty_admin'>('student');
  const [loginIdentifier, setLoginIdentifier] = useState('');
  const [loginDob, setLoginDob] = useState('');
  const [showLoginDob, setShowLoginDob] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [loginHumanProof, setLoginHumanProof] = useState<HumanProofValue | null>(null);
  const [loginHumanResetKey, setLoginHumanResetKey] = useState(0);

  // Two-Step Verification (2FA) challenge state
  const [twoFactorState, setTwoFactorState] = useState<{
    challengeId: string;
    method: string;
    maskedTarget: string;
    deliveryNote?: string;
    smsFallbackUsed?: boolean;
    remainingResends: number;
  } | null>(null);
  const [twoFactorCode, setTwoFactorCode] = useState('');
  const [twoFactorStatus, setTwoFactorStatus] = useState<'idle' | 'checking' | 'valid' | 'invalid'>('idle');
  const [twoFactorCooldown, setTwoFactorCooldown] = useState(0);
  const lastCheckedTwoFactorRef = useRef('');

  // Register state
  const [registerRoleTab, setRegisterRoleTab] = useState<'student' | 'faculty_admin'>('student');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [identifier, setIdentifier] = useState('');
  const [dob, setDob] = useState('');
  const [phone, setPhone] = useState('');
  const [departmentId, setDepartmentId] = useState('dept-1');
  const [semester, setSemester] = useState(1);
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [passwordGeneratedNotice, setPasswordGeneratedNotice] = useState(false);

  const [registeredInfo, setRegisteredInfo] = useState<{
    name: string;
    email: string;
    role: string;
    idNumber: string;
    department: string;
  } | null>(null);

  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const departments = storage.getDepartments();

  const createUniqueRoleId = (targetRole: 'student' | 'faculty') => {
    const taken = storage
      .getUsers()
      .flatMap((u) => [u.studentIdNumber || '', u.employeeIdNumber || ''])
      .filter(Boolean);
    return generateInstitutionalId(targetRole, taken);
  };

  useEffect(() => {
    if (mode === 'register' && !identifier.trim()) {
      setIdentifier(createUniqueRoleId(registerRoleTab === 'student' ? 'student' : 'faculty'));
    }
  }, [mode, registerRoleTab]);

  useEffect(() => {
    if (twoFactorCooldown <= 0) return;
    const timer = setInterval(() => {
      setTwoFactorCooldown((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [twoFactorCooldown]);

  const verifyTwoFactorCode = async (rawCode: string) => {
    if (!twoFactorState || loading) return;
    const clean = rawCode.replace(/\D/g, '').slice(0, 6);
    if (clean.length !== 6) {
      setError('Please enter the 6-digit verification code.');
      return;
    }

    setTwoFactorStatus('checking');
    setLoading(true);
    setError(null);
    const res = await completeTwoFactorLogin(twoFactorState.challengeId, clean);
    setLoading(false);

    if (res.success) {
      setTwoFactorStatus('valid');
      setTwoFactorState(null);
      setTwoFactorCode('');
      lastCheckedTwoFactorRef.current = '';
      if (onSuccess) onSuccess();
      if (onClose) onClose();
    } else {
      setTwoFactorStatus('invalid');
      setError(res.message || 'Invalid verification code. Please check and try again.');
    }
  };

  const handleTwoFactorCodeChange = (rawVal: string) => {
    const digits = rawVal.replace(/\D/g, '').slice(0, 6);
    setTwoFactorCode(digits);
    setError(null);
    if (digits.length < 6) {
      setTwoFactorStatus('idle');
      lastCheckedTwoFactorRef.current = '';
      return;
    }
    if (digits.length === 6 && lastCheckedTwoFactorRef.current !== digits) {
      lastCheckedTwoFactorRef.current = digits;
      void verifyTwoFactorCode(digits);
    }
  };

  const handleResendTwoFactor = async (overrideMethod?: string) => {
    if (!twoFactorState || twoFactorCooldown > 0 || loading) return;
    setLoading(true);
    setError(null);
    const res = await resendTwoFactorCode(twoFactorState.challengeId, overrideMethod);
    setLoading(false);

    if (res.success) {
      setTwoFactorState((prev) =>
        prev
          ? {
              ...prev,
              method: res.twoFactorMethod || prev.method,
              maskedTarget: res.maskedTarget ?? prev.maskedTarget,
              deliveryNote: res.deliveryNote,
              remainingResends: typeof res.remainingResends === 'number' ? res.remainingResends : prev.remainingResends,
            }
          : null
      );
      setTwoFactorCode('');
      setTwoFactorStatus('idle');
      lastCheckedTwoFactorRef.current = '';
      setTwoFactorCooldown(typeof res.cooldownSeconds === 'number' ? res.cooldownSeconds : 60);
    } else {
      if (typeof res.retryAfterSeconds === 'number' && res.retryAfterSeconds > 0) {
        setTwoFactorCooldown(res.retryAfterSeconds);
      }
      setError(res.message || 'Could not resend verification code.');
    }
  };

  const submitLogin = async () => {
    if (loading) return;
    setError(null);
    if (!loginIdentifier.trim()) {
      setError(
        loginRoleTab === 'student'
          ? 'Please enter your Student ID, Email, or Phone Number.'
          : 'Please enter your Teacher/Admin ID, Email, or Phone Number.'
      );
      return;
    }
    if (!loginDob.trim()) {
      setError('Please enter your Password or Birth Date (YYYY-MM-DD).');
      return;
    }
    if (!loginHumanProof) {
      setError('Please complete the "I\'m not a robot" verification check first.');
      return;
    }

    setLoading(true);
    const preferredRole = loginRoleTab === 'student' ? 'student' : 'admin_or_faculty';
    const res = await login(loginIdentifier.trim(), loginDob.trim(), rememberMe, loginHumanProof, preferredRole);
    setLoading(false);

    if (res.requiresTwoFactor && res.challengeId) {
      setLoginHumanProof(null);
      setLoginHumanResetKey((k) => k + 1);
      setTwoFactorState({
        challengeId: res.challengeId,
        method: res.twoFactorMethod || 'email',
        maskedTarget: res.maskedTarget || '',
        deliveryNote: res.deliveryNote,
        smsFallbackUsed: res.smsFallbackUsed,
        remainingResends: typeof res.remainingResends === 'number' ? res.remainingResends : 2,
      });
      setTwoFactorCode('');
      setTwoFactorStatus('idle');
      lastCheckedTwoFactorRef.current = '';
      setTwoFactorCooldown(typeof res.cooldownSeconds === 'number' ? res.cooldownSeconds : 60);
    } else if (res.success) {
      setLoginHumanProof(null);
      setLoginHumanResetKey((k) => k + 1);
      if (onSuccess) onSuccess();
      if (onClose) onClose();
    } else {
      setLoginHumanProof(null);
      setLoginHumanResetKey((k) => k + 1);
      setError(res.message || 'Login failed. Please check your ID and Date of Birth.');
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    await submitLogin();
  };

  const submitRegister = async () => {
    if (loading) return;
    setError(null);

    if (!name.trim() || !email.trim()) {
      setError('Full name and email address are required.');
      return;
    }
    if (!dob.trim() || !/^\d{4}-\d{2}-\d{2}$/.test(dob.trim())) {
      setError('Please enter a valid Date of Birth in YYYY-MM-DD format.');
      return;
    }
    if (!password || password.length < 6) {
      setError('Password must be at least 6 characters long.');
      return;
    }
    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    const effectiveRole = registerRoleTab === 'student' ? 'student' : 'faculty';
    const effectiveId = identifier.trim() || createUniqueRoleId(effectiveRole);
    if (!identifier.trim()) {
      setIdentifier(effectiveId);
    }

    setLoading(true);
    const res = await register({
      name: name.trim(),
      email: email.trim(),
      phone: phone.trim() || '+91 98765 43210',
      role: effectiveRole,
      departmentId,
      studentIdNumber: effectiveRole === 'student' ? effectiveId : undefined,
      employeeIdNumber: effectiveRole !== 'student' ? effectiveId : undefined,
      semester: effectiveRole === 'student' ? semester : undefined,
      program: effectiveRole === 'student' ? 'Undergraduate Degree' : 'Department Faculty',
      password: password,
    } as any);
    setLoading(false);

    if (res.success) {
      const deptObj = departments.find((d) => d.id === departmentId);
      setRegisteredInfo({
        name: name.trim(),
        email: email.trim(),
        role: effectiveRole === 'student' ? 'Student' : 'Faculty Member',
        idNumber: effectiveId,
        department: deptObj ? deptObj.name : 'Computer Science',
      });
    } else {
      setError(res.message || 'Registration failed.');
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    await submitRegister();
  };

  const handleFormEnterKey = (e: React.KeyboardEvent<HTMLFormElement>, action: () => void) => {
    if (e.key === 'Enter' || e.keyCode === 13) {
      if (e.shiftKey) return;
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName;
      if (tag === 'INPUT' || tag === 'SELECT') {
        e.preventDefault();
        action();
      }
    }
  };

  const loginAge = calculateAge(loginDob);
  const registerAge = calculateAge(dob);

  return (
    <div className="w-full max-w-lg mx-auto p-4 sm:p-5 rounded-[24px] bg-white dark:bg-neutral-900 border border-neutral-200/90 dark:border-neutral-800 shadow-xl transition-all">
      {/* Top Header */}
      <div className="relative mb-4 text-center">
        <div className="absolute -top-1 -left-1">
          <ThemeToggle
            id="auth-modal-theme-toggle"
            variant="button"
            className="h-7 w-7 !p-1 rounded-full border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-800 text-neutral-600 dark:text-neutral-300"
          />
        </div>

        {showCloseButton && onClose && (
          <button
            type="button"
            onClick={onClose}
            className="absolute -top-1 -right-1 p-1 rounded-full text-neutral-400 hover:text-neutral-700 dark:hover:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-800 transition-colors cursor-pointer"
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>
        )}

        <div className="w-11 h-11 rounded-xl overflow-hidden shadow-xs border border-neutral-200 dark:border-neutral-700 bg-white flex items-center justify-center p-0.5 mx-auto mb-2">
          <img
            src={webpageLogo}
            alt="Scholaris Logo"
            className="w-full h-full object-cover rounded-lg"
            referrerPolicy="no-referrer"
          />
        </div>

        <h2 className="text-xl sm:text-2xl font-extrabold text-neutral-900 dark:text-white tracking-tight">
          {registeredInfo
            ? 'Welcome to Scholaris'
            : twoFactorState
            ? 'Two-Step Verification'
            : mode === 'login'
            ? 'Institutional Login'
            : 'Account Registration'}
        </h2>
        <p className="text-[11px] sm:text-xs text-neutral-500 dark:text-neutral-400 mt-1">
          {registeredInfo
            ? 'Your credentials are successfully registered'
            : twoFactorState
            ? twoFactorState.method.includes('telegram') && twoFactorState.method.includes('email')
              ? 'Enter the 6-digit security code sent to your Email & Telegram'
              : twoFactorState.method.includes('telegram')
              ? 'Enter the 6-digit security code sent to your Telegram Bot'
              : 'Enter the 6-digit security code sent to your email'
            : mode === 'login'
            ? 'Sign in using your ID, Email, or Phone Number'
            : 'Fill in your details in the compact form below'}
        </p>
      </div>

      {/* Mode Switcher */}
      {!registeredInfo && !twoFactorState && (
        <div className="p-1 rounded-xl bg-neutral-100 dark:bg-neutral-800/90 flex items-center mb-3">
          <button
            type="button"
            onClick={() => {
              setError(null);
              setMode('login');
            }}
            className={`flex-1 py-1.5 text-xs font-semibold rounded-lg transition-all cursor-pointer ${
              mode === 'login'
                ? 'bg-white dark:bg-neutral-900 text-neutral-900 dark:text-white shadow-xs'
                : 'text-neutral-500 dark:text-neutral-400 hover:text-neutral-800 dark:hover:text-neutral-200'
            }`}
          >
            Login
          </button>
          <button
            type="button"
            onClick={() => {
              setError(null);
              setMode('register');
            }}
            className={`flex-1 py-1.5 text-xs font-semibold rounded-lg transition-all cursor-pointer ${
              mode === 'register'
                ? 'bg-white dark:bg-neutral-900 text-neutral-900 dark:text-white shadow-xs'
                : 'text-neutral-500 dark:text-neutral-400 hover:text-neutral-800 dark:hover:text-neutral-200'
            }`}
          >
            Sign Up
          </button>
        </div>
      )}

      {/* Error Alert */}
      {error && (
        <motion.div
          initial={{ opacity: 0, y: -4 }}
          animate={{ opacity: 1, y: 0 }}
          className="mb-3 p-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/60 text-xs text-rose-700 dark:text-rose-300 flex items-center gap-2"
        >
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span className="leading-snug">{error}</span>
        </motion.div>
      )}

      {/* Confirmation View */}
      {registeredInfo ? (
        <motion.div initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} className="text-center py-2 space-y-3">
          <div className="w-12 h-12 rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20 flex items-center justify-center mx-auto">
            <CheckCircle2 className="w-6 h-6" />
          </div>
          <div>
            <span className="inline-block text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-950/70 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 mb-1">
              Registration Successful
            </span>
            <h3 className="text-base font-bold text-neutral-900 dark:text-white">Welcome, {registeredInfo.name}</h3>
            <p className="text-xs text-neutral-500 dark:text-neutral-400">Your profile is verified and active.</p>
          </div>
          <div className="bg-neutral-50 dark:bg-neutral-800/60 rounded-xl p-3 border border-neutral-200/80 dark:border-neutral-700/80 text-left text-xs space-y-2">
            <div className="flex items-center justify-between pb-1.5 border-b border-neutral-200/60 dark:border-neutral-700/60">
              <span className="text-neutral-500">Assigned Role:</span>
              <span className="font-semibold text-neutral-900 dark:text-white">{registeredInfo.role}</span>
            </div>
            <div className="flex items-center justify-between pb-1.5 border-b border-neutral-200/60 dark:border-neutral-700/60">
              <span className="text-neutral-500">Institutional ID:</span>
              <span className="font-mono font-bold text-neutral-900 dark:text-white">{registeredInfo.idNumber}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-neutral-500">Department:</span>
              <span className="text-neutral-900 dark:text-white font-medium">{registeredInfo.department}</span>
            </div>
          </div>
          <ShinyButton
            id="premium-proceed-btn"
            type="button"
            variant="dark"
            onClick={() => {
              if (onSuccess) onSuccess();
              if (onClose) onClose();
            }}
            icon={<ArrowRight className="w-4 h-4" />}
            iconPosition="right"
            className="w-full"
          >
            Proceed to Workspace
          </ShinyButton>
        </motion.div>
      ) : twoFactorState ? (
        /* Two-Step Verification Form */
        <motion.form
          key="two-factor-form"
          initial={{ opacity: 0, x: 8 }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0, x: -8 }}
          transition={{ duration: 0.15 }}
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            void verifyTwoFactorCode(twoFactorCode);
          }}
          onKeyDown={(e) => handleFormEnterKey(e, () => void verifyTwoFactorCode(twoFactorCode))}
          className="space-y-3"
        >
          <div className="p-3 rounded-xl bg-blue-50/80 dark:bg-blue-950/40 border border-blue-200/80 dark:border-blue-800/60 space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-blue-700 dark:text-blue-300 uppercase tracking-wider">
                {twoFactorState.method.includes('telegram') && twoFactorState.method.includes('email') ? (
                  <>
                    <Send className="w-3.5 h-3.5" />
                    Email + Telegram 2FA
                  </>
                ) : twoFactorState.method.includes('telegram') ? (
                  <>
                    <Send className="w-3.5 h-3.5" />
                    Telegram 2FA
                  </>
                ) : (
                  <>
                    <Mail className="w-3.5 h-3.5" />
                    Email 2FA
                  </>
                )}
              </span>
              {twoFactorState.maskedTarget && (
                <span className="text-[11px] font-mono font-semibold text-neutral-700 dark:text-neutral-200 text-right truncate max-w-[60%]">
                  {twoFactorState.maskedTarget}
                </span>
              )}
            </div>
            {twoFactorState.deliveryNote && (
              <p className="text-[11px] text-blue-700/90 dark:text-blue-300/90 leading-snug">
                {twoFactorState.deliveryNote}
              </p>
            )}
          </div>

          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="text-[10px] font-bold uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
                6-Digit Security Code *
              </label>
              {twoFactorStatus === 'checking' && (
                <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-blue-600 dark:text-blue-400">
                  <Loader2 className="w-3 h-3 animate-spin" />
                  Verifying...
                </span>
              )}
              {twoFactorStatus === 'valid' && (
                <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-600 dark:text-emerald-400">
                  <CheckCircle2 className="w-3 h-3" />
                  Verified
                </span>
              )}
              {twoFactorStatus === 'invalid' && (
                <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-rose-600 dark:text-rose-400">
                  <AlertCircle className="w-3 h-3" />
                  Invalid Code
                </span>
              )}
            </div>
            <div
              className={`relative flex items-center rounded-xl border px-3 py-2.5 transition-colors ${
                twoFactorStatus === 'invalid'
                  ? 'bg-rose-50/70 dark:bg-rose-950/30 border-rose-400 dark:border-rose-700'
                  : twoFactorStatus === 'valid'
                  ? 'bg-emerald-50/70 dark:bg-emerald-950/30 border-emerald-400 dark:border-emerald-700'
                  : 'bg-neutral-50/70 dark:bg-neutral-800/60 border-neutral-200 dark:border-neutral-700/80'
              }`}
            >
              <Lock className="w-4 h-4 text-neutral-400 mr-2 shrink-0" />
              <input
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={6}
                value={twoFactorCode}
                onChange={(e) => handleTwoFactorCodeChange(e.target.value)}
                placeholder="000000"
                className="bg-transparent text-base tracking-[0.4em] text-center font-mono font-bold text-neutral-900 dark:text-white w-full outline-none"
                autoFocus
                required
              />
            </div>
            <p className="text-[10px] text-neutral-400 dark:text-neutral-500 mt-1 text-center">
              Code auto-verifies as soon as you enter all 6 digits.
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 text-xs pt-0.5">
            <button
              type="button"
              disabled={twoFactorCooldown > 0 || twoFactorState.remainingResends <= 0 || loading}
              onClick={() => void handleResendTwoFactor()}
              className="inline-flex items-center gap-1.5 font-semibold text-blue-600 dark:text-blue-400 hover:underline disabled:opacity-50 disabled:no-underline cursor-pointer disabled:cursor-not-allowed"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              {twoFactorState.remainingResends <= 0
                ? 'Max resends reached'
                : twoFactorCooldown > 0
                ? `Resend in ${twoFactorCooldown}s (${twoFactorState.remainingResends} left)`
                : `Resend Code (${twoFactorState.remainingResends} left)`}
            </button>

            {!twoFactorState.method.includes('email') && twoFactorState.remainingResends > 0 && (
              <button
                type="button"
                disabled={twoFactorCooldown > 0 || loading}
                onClick={() => void handleResendTwoFactor('email')}
                className="text-xs font-semibold text-neutral-700 dark:text-neutral-300 hover:underline disabled:opacity-50 cursor-pointer disabled:cursor-not-allowed"
              >
                Send to Email instead
              </button>
            )}
          </div>

          <ShinyButton
            id="premium-2fa-submit-btn"
            type="submit"
            variant="dark"
            disabled={loading || twoFactorCode.replace(/\D/g, '').length !== 6}
            className="w-full"
            icon={loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Shield className="w-4 h-4" />}
          >
            {loading ? 'Verifying Code...' : 'Verify & Sign In'}
          </ShinyButton>

          <button
            type="button"
            onClick={() => {
              setTwoFactorState(null);
              setTwoFactorCode('');
              setTwoFactorStatus('idle');
              lastCheckedTwoFactorRef.current = '';
              setError(null);
            }}
            className="w-full py-1.5 text-xs font-semibold text-neutral-500 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-white inline-flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Back to Sign In
          </button>
        </motion.form>
      ) : mode === 'login' ? (
        /* Login Form */
        <motion.form
          key="login-form"
          id="institutional-login-form"
          name="loginForm"
          autoComplete="on"
          initial={{ opacity: 0, x: -8 }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0, x: 8 }}
          transition={{ duration: 0.15 }}
          noValidate
          onSubmit={handleLogin}
          onKeyDown={(e) => handleFormEnterKey(e, () => void submitLogin())}
          className="space-y-3"
        >
          {/* Role Tab */}
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => {
                setLoginRoleTab('student');
                setLoginIdentifier('');
                setLoginDob('');
              }}
              className={`py-1.5 px-2 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                loginRoleTab === 'student'
                  ? 'border-neutral-900 dark:border-white bg-neutral-900 dark:bg-white text-white dark:text-neutral-900 shadow-xs'
                  : 'border-neutral-200 dark:border-neutral-700 text-neutral-600 dark:text-neutral-400 bg-neutral-50/50 dark:bg-neutral-800/40'
              }`}
            >
              <GraduationCap className="w-3.5 h-3.5" />
              Student Login
            </button>
            <button
              type="button"
              onClick={() => {
                setLoginRoleTab('faculty_admin');
                setLoginIdentifier('');
                setLoginDob('');
              }}
              className={`py-1.5 px-2 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                loginRoleTab === 'faculty_admin'
                  ? 'border-neutral-900 dark:border-white bg-neutral-900 dark:bg-white text-white dark:text-neutral-900 shadow-xs'
                  : 'border-neutral-200 dark:border-neutral-700 text-neutral-600 dark:text-neutral-400 bg-neutral-50/50 dark:bg-neutral-800/40'
              }`}
            >
              <Shield className="w-3.5 h-3.5" />
              Teacher / Admin
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {/* Identifier */}
            <div>
              <label className="block text-[10px] font-bold uppercase tracking-wider text-neutral-500 dark:text-neutral-400 mb-1">
                {loginRoleTab === 'student' ? 'Student ID / Email / Phone *' : 'Teacher ID / Email / Phone *'}
              </label>
              <div className="relative flex items-center bg-neutral-50/70 dark:bg-neutral-800/60 border border-neutral-200 dark:border-neutral-700/80 rounded-xl px-3 py-2">
                <User className="w-4 h-4 text-neutral-400 mr-2 shrink-0" />
                <input
                  id="login-identifier"
                  name="username"
                  type="text"
                  autoComplete="username"
                  enterKeyHint="next"
                  value={loginIdentifier}
                  onChange={(e) => setLoginIdentifier(e.target.value)}
                  placeholder={loginRoleTab === 'student' ? 'ID, Email, or Phone' : 'FAC-101, Email, or Phone'}
                  className="bg-transparent text-xs text-neutral-900 dark:text-white w-full outline-none font-mono"
                  required
                />
              </div>
            </div>

            {/* Date of Birth with live Age */}
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-[10px] font-bold uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
                  Password / Birth Date *
                </label>
                {loginAge !== null && (
                  <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-md bg-blue-100 dark:bg-blue-950 text-blue-700 dark:text-blue-300">
                    Age: {loginAge} yrs
                  </span>
                )}
              </div>
              <div className="relative flex items-center bg-neutral-50/70 dark:bg-neutral-800/60 border border-neutral-200 dark:border-neutral-700/80 rounded-xl px-3 py-2">
                <Calendar className="w-4 h-4 text-neutral-400 mr-2 shrink-0" />
                <input
                  id="login-password"
                  name="password"
                  type={showLoginDob ? 'text' : 'password'}
                  autoComplete="current-password"
                  enterKeyHint="go"
                  value={loginDob}
                  onChange={(e) => setLoginDob(e.target.value)}
                  placeholder="Password or YYYY-MM-DD"
                  className="bg-transparent text-xs text-neutral-900 dark:text-white w-full outline-none font-mono pr-7"
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowLoginDob(!showLoginDob)}
                  className="absolute right-2 text-neutral-400 hover:text-neutral-600 dark:hover:text-neutral-300 p-1 cursor-pointer"
                >
                  {showLoginDob ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                </button>
              </div>
            </div>
          </div>

          <div className="flex items-center justify-between text-xs pt-1">
            <label className="flex items-center gap-1.5 text-neutral-600 dark:text-neutral-400 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={rememberMe}
                onChange={(e) => setRememberMe(e.target.checked)}
                className="w-3.5 h-3.5 rounded border-neutral-300 text-neutral-900 cursor-pointer"
              />
              <span>Remember me</span>
            </label>
            {onOpenForgotPassword && (
              <button
                type="button"
                onClick={onOpenForgotPassword}
                className="font-medium text-neutral-900 dark:text-neutral-200 hover:underline cursor-pointer"
              >
                Forgot Password / DOB?
              </button>
            )}
          </div>

          <HumanVerificationBox
            compact
            resetTrigger={loginHumanResetKey}
            onProofChange={setLoginHumanProof}
            onVerifiedEnter={() => void submitLogin()}
          />

          <ShinyButton
            id="premium-login-submit-btn"
            type="submit"
            variant="dark"
            disabled={loading}
            className="w-full mt-2"
            icon={loading ? <Loader2 className="w-4 h-4 animate-spin" /> : undefined}
          >
            {loading ? 'Signing in...' : 'Sign In'}
          </ShinyButton>

          <div className="pt-2 text-center">
            <p className="text-xs text-neutral-500 dark:text-neutral-400">
              Don't have an account?{' '}
              <button
                type="button"
                tabIndex={-1}
                onClick={() => {
                  setError(null);
                  setMode('register');
                }}
                className="font-bold text-neutral-900 dark:text-white hover:underline cursor-pointer"
              >
                Sign up
              </button>
            </p>
          </div>
        </motion.form>
      ) : (
        /* Sign Up Form - Compact 2-Column Grid (Zero Scroll) */
        <motion.form
          key="register-form"
          id="institutional-register-form"
          name="registerForm"
          autoComplete="on"
          initial={{ opacity: 0, x: 8 }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0, x: -8 }}
          transition={{ duration: 0.15 }}
          noValidate
          onSubmit={handleRegister}
          onKeyDown={(e) => handleFormEnterKey(e, () => void submitRegister())}
          className="space-y-2.5"
        >
          {/* Sign Up Role Tab */}
          <div className="grid grid-cols-2 gap-2 mb-1">
            <button
              type="button"
              onClick={() => {
                setRegisterRoleTab('student');
                setIdentifier(createUniqueRoleId('student'));
              }}
              className={`py-1.5 px-2 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                registerRoleTab === 'student'
                  ? 'border-neutral-900 dark:border-white bg-neutral-900 dark:bg-white text-white dark:text-neutral-900 shadow-xs'
                  : 'border-neutral-200 dark:border-neutral-700 text-neutral-600 dark:text-neutral-400 bg-neutral-50/50 dark:bg-neutral-800/40'
              }`}
            >
              <GraduationCap className="w-3.5 h-3.5" />
              Student Sign Up
            </button>
            <button
              type="button"
              onClick={() => {
                setRegisterRoleTab('faculty_admin');
                setIdentifier(createUniqueRoleId('faculty'));
              }}
              className={`py-1.5 px-2 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                registerRoleTab === 'faculty_admin'
                  ? 'border-neutral-900 dark:border-white bg-neutral-900 dark:bg-white text-white dark:text-neutral-900 shadow-xs'
                  : 'border-neutral-200 dark:border-neutral-700 text-neutral-600 dark:text-neutral-400 bg-neutral-50/50 dark:bg-neutral-800/40'
              }`}
            >
              <Shield className="w-3.5 h-3.5" />
              Teacher / Admin
            </button>
          </div>

          {/* 2-Column Grid for Zero-Scroll */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {/* Full Name */}
            <div>
              <label className="block text-[9px] font-bold uppercase tracking-wider text-neutral-500 mb-0.5">Full Name *</label>
              <div className="flex items-center bg-neutral-50/70 dark:bg-neutral-800/60 border border-neutral-200 dark:border-neutral-700 rounded-xl px-2.5 py-1.5">
                <User className="w-3.5 h-3.5 text-neutral-400 mr-1.5 shrink-0" />
                <input
                  id="register-full-name"
                  name="fullName"
                  type="text"
                  autoComplete="name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Sujoy Dutta"
                  className="bg-transparent text-xs text-neutral-900 dark:text-white w-full outline-none"
                  required
                />
              </div>
            </div>

            {/* Email Address */}
            <div>
              <label className="block text-[9px] font-bold uppercase tracking-wider text-neutral-500 mb-0.5">Email Address *</label>
              <div className="flex items-center bg-neutral-50/70 dark:bg-neutral-800/60 border border-neutral-200 dark:border-neutral-700 rounded-xl px-2.5 py-1.5">
                <Mail className="w-3.5 h-3.5 text-neutral-400 mr-1.5 shrink-0" />
                <input
                  id="register-email"
                  name="email"
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="student@scholaris.edu"
                  className="bg-transparent text-xs text-neutral-900 dark:text-white w-full outline-none"
                  required
                />
              </div>
            </div>

            {/* Student ID / Teacher ID (Auto-Generated) */}
            <div>
              <div className="flex items-center justify-between mb-0.5">
                <label className="block text-[9px] font-bold uppercase tracking-wider text-neutral-500">
                  {registerRoleTab === 'student' ? 'Student ID' : 'Teacher ID'}
                </label>
                <span className="text-[9px] font-semibold px-1.5 py-0.2 rounded bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300">
                  Auto-Generated
                </span>
              </div>
              <div className="flex items-center bg-neutral-50/70 dark:bg-neutral-800/60 border border-neutral-200 dark:border-neutral-700 rounded-xl px-2.5 py-1.5">
                <GraduationCap className="w-3.5 h-3.5 text-neutral-400 mr-1.5 shrink-0" />
                <input
                  id="register-institutional-id"
                  name="institutionalId"
                  type="text"
                  autoComplete="off"
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  placeholder={registerRoleTab === 'student' ? 'STU-2026-0001' : 'FAC-2026-0001'}
                  className="bg-transparent text-xs text-neutral-900 dark:text-white w-full outline-none font-mono"
                />
                <button
                  type="button"
                  onClick={() =>
                    setIdentifier(createUniqueRoleId(registerRoleTab === 'student' ? 'student' : 'faculty'))
                  }
                  title="Generate new ID"
                  className="text-neutral-400 hover:text-blue-600 dark:hover:text-blue-400 ml-1 shrink-0 cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" />
                </button>
              </div>
            </div>

            {/* Date of Birth with Live Age */}
            <div>
              <div className="flex items-center justify-between mb-0.5">
                <label className="text-[9px] font-bold uppercase tracking-wider text-neutral-500">Birth Date *</label>
                {registerAge !== null && (
                  <span className="text-[9px] font-bold px-1 py-0.2 rounded bg-blue-100 dark:bg-blue-950 text-blue-700 dark:text-blue-300">
                    Age: {registerAge} yrs
                  </span>
                )}
              </div>
              <div className="flex items-center bg-neutral-50/70 dark:bg-neutral-800/60 border border-neutral-200 dark:border-neutral-700 rounded-xl px-2.5 py-1.5">
                <Calendar className="w-3.5 h-3.5 text-neutral-400 mr-1.5 shrink-0" />
                <input
                  id="register-dob"
                  name="birthDate"
                  type="text"
                  autoComplete="bday"
                  value={dob}
                  onChange={(e) => setDob(e.target.value)}
                  placeholder="2005-08-15"
                  className="bg-transparent text-xs text-neutral-900 dark:text-white w-full outline-none font-mono"
                  required
                />
              </div>
            </div>

            {/* Mobile Number */}
            <div>
              <label className="block text-[9px] font-bold uppercase tracking-wider text-neutral-500 mb-0.5">Mobile Number</label>
              <div className="flex items-center bg-neutral-50/70 dark:bg-neutral-800/60 border border-neutral-200 dark:border-neutral-700 rounded-xl px-2.5 py-1.5">
                <span className="text-[10px] font-bold text-neutral-600 dark:text-neutral-300 mr-1.5">+91</span>
                <input
                  id="register-mobile"
                  name="mobileNumber"
                  type="tel"
                  inputMode="numeric"
                  autoComplete="tel-national"
                  value={phone.replace(/^\+91\s*/, '')}
                  onChange={(e) => {
                    const digits = e.target.value.replace(/\D/g, '').slice(0, 10);
                    setPhone(digits ? `+91 ${digits}` : '');
                  }}
                  placeholder="9876543210"
                  className="bg-transparent text-xs text-neutral-900 dark:text-white w-full outline-none font-mono"
                />
              </div>
            </div>

            {/* Course / Department Selection */}
            <div>
              <label className="block text-[9px] font-bold uppercase tracking-wider text-neutral-500 mb-0.5">Course / Dept</label>
              <select
                value={departmentId}
                onChange={(e) => setDepartmentId(e.target.value)}
                className="w-full px-2.5 py-1.5 text-xs rounded-xl border border-neutral-200 dark:border-neutral-700 bg-neutral-50/70 dark:bg-neutral-800/60 text-neutral-900 dark:text-white outline-none cursor-pointer"
              >
                {departments.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </select>
            </div>

            {/* Semester Selection (for student) or Specialization */}
            {registerRoleTab === 'student' ? (
              <div>
                <label className="block text-[9px] font-bold uppercase tracking-wider text-neutral-500 mb-0.5">Semester</label>
                <select
                  value={semester}
                  onChange={(e) => setSemester(Number(e.target.value))}
                  className="w-full px-2.5 py-1.5 text-xs rounded-xl border border-neutral-200 dark:border-neutral-700 bg-neutral-50/70 dark:bg-neutral-800/60 text-neutral-900 dark:text-white outline-none cursor-pointer"
                >
                  {[1, 2, 3, 4, 5, 6, 7, 8].map((s) => (
                    <option key={s} value={s}>
                      Semester {s}
                    </option>
                  ))}
                </select>
              </div>
            ) : (
              <div>
                <label className="block text-[9px] font-bold uppercase tracking-wider text-neutral-500 mb-0.5">Designation</label>
                <input
                  type="text"
                  value="Faculty Member"
                  disabled
                  className="w-full px-2.5 py-1.5 text-xs rounded-xl border border-neutral-200 dark:border-neutral-700 bg-neutral-100 dark:bg-neutral-800 text-neutral-500 outline-none"
                />
              </div>
            )}

            {/* Create Password */}
            <div>
              <div className="flex items-center justify-between mb-0.5">
                <label className="text-[9px] font-bold uppercase tracking-wider text-neutral-500">Create Password *</label>
                <button
                  type="button"
                  tabIndex={-1}
                  onClick={() => {
                    const generated = generateStrongPassword(15);
                    setPassword(generated);
                    setConfirmPassword(generated);
                    setShowPassword(true);
                    setShowConfirmPassword(true);
                    setPasswordGeneratedNotice(true);
                    try {
                      void navigator.clipboard?.writeText(generated);
                    } catch {}
                    setTimeout(() => setPasswordGeneratedNotice(false), 3000);
                  }}
                  className="inline-flex items-center gap-1 text-[9px] font-bold text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
                  title="Automatically generate a strong password"
                >
                  <Sparkles className="w-2.5 h-2.5" />
                  {passwordGeneratedNotice ? 'Generated & Copied!' : 'Auto-Generate'}
                </button>
              </div>
              <div className="flex items-center bg-neutral-50/70 dark:bg-neutral-800/60 border border-neutral-200 dark:border-neutral-700 rounded-xl px-2.5 py-1.5">
                <Lock className="w-3.5 h-3.5 text-neutral-400 mr-1.5 shrink-0" />
                <input
                  id="register-password"
                  name="newPassword"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  {...({
                    passwordrules: 'minlength: 12; required: lower; required: upper; required: digit; required: special;',
                  } as any)}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Min 6 chars"
                  className="bg-transparent text-xs text-neutral-900 dark:text-white w-full outline-none"
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="text-neutral-400 p-0.5 cursor-pointer"
                >
                  {showPassword ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                </button>
              </div>
            </div>

            {/* Confirm Password */}
            <div>
              <label className="block text-[9px] font-bold uppercase tracking-wider text-neutral-500 mb-0.5">Confirm Password *</label>
              <div className="flex items-center bg-neutral-50/70 dark:bg-neutral-800/60 border border-neutral-200 dark:border-neutral-700 rounded-xl px-2.5 py-1.5">
                <Lock className="w-3.5 h-3.5 text-neutral-400 mr-1.5 shrink-0" />
                <input
                  id="register-confirm-password"
                  name="confirmPassword"
                  type={showConfirmPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  enterKeyHint="done"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Re-enter password"
                  className="bg-transparent text-xs text-neutral-900 dark:text-white w-full outline-none"
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                  className="text-neutral-400 p-0.5 cursor-pointer"
                >
                  {showConfirmPassword ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                </button>
              </div>
            </div>
          </div>

          {password.length > 0 && (
            <div className="pt-0.5">
              <PasswordStrength value={password} showRules={false} />
            </div>
          )}

          {/* Submit */}
          <ShinyButton
            id="premium-register-submit-btn"
            type="submit"
            variant="dark"
            disabled={loading}
            className="w-full mt-2"
            icon={loading ? <Loader2 className="w-4 h-4 animate-spin" /> : undefined}
          >
            {loading ? 'Creating Account...' : 'Create Account'}
          </ShinyButton>

          <div className="pt-1 text-center">
            <p className="text-xs text-neutral-500 dark:text-neutral-400">
              Already have an account?{' '}
              <button
                type="button"
                tabIndex={-1}
                onClick={() => {
                  setError(null);
                  setMode('login');
                }}
                className="font-bold text-neutral-900 dark:text-white hover:underline cursor-pointer"
              >
                Sign in
              </button>
            </p>
          </div>
        </motion.form>
      )}
    </div>
  );
};

export default AuthForm;
