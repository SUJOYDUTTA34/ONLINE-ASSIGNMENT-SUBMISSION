import React, { useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { PasswordStrength } from '@/components/ui/password-strength';
import { ShinyButton } from '@/components/ui/shiny-button';
import { useAuth } from '../../context/AuthContext';
import { fetchEmailStatus } from '../../services/dbSync';
import { ThemeToggle } from '../common/ThemeToggle';
import { HumanVerificationBox, HumanProofValue } from '../common/HumanVerificationBox';
import { generateStrongPassword } from '../../lib/security';
import {
  X,
  Mail,
  KeyRound,
  CheckCircle2,
  AlertCircle,
  ArrowRight,
  ArrowLeft,
  RefreshCw,
  Eye,
  EyeOff,
  Loader2,
  Sparkles,
} from 'lucide-react';

interface ForgotPasswordModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccessReturnLogin?: () => void;
  onBackToLogin?: () => void;
}

export const ForgotPasswordModal: React.FC<ForgotPasswordModalProps> = ({
  isOpen,
  onClose,
  onSuccessReturnLogin,
  onBackToLogin,
}) => {
  const returnToLogin = onBackToLogin || onSuccessReturnLogin || onClose;
  const { resetPasswordRequest, verifyResetCode, confirmResetPassword } = useAuth();

  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [email, setEmail] = useState('');
  const [deliveredTo, setDeliveredTo] = useState('');
  const [code, setCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPass, setConfirmPass] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPass, setShowConfirmPass] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [infoMessage, setInfoMessage] = useState<string | null>(null);
  const [emailConfigWarning, setEmailConfigWarning] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [resendCooldown, setResendCooldown] = useState(0);
  const [remainingResends, setRemainingResends] = useState<number | null>(null);
  const [otpStatus, setOtpStatus] = useState<'idle' | 'checking' | 'valid' | 'invalid'>('idle');
  const [humanProof, setHumanProof] = useState<HumanProofValue | null>(null);
  const [humanResetKey, setHumanResetKey] = useState(0);
  const [showResendHumanCheck, setShowResendHumanCheck] = useState(false);
  const [resendHumanKey, setResendHumanKey] = useState(0);

  const verifyingRef = useRef(false);
  const lastCheckedCodeRef = useRef('');
  const latestCodeRef = useRef('');
  const advanceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearAdvanceTimer = () => {
    if (advanceTimerRef.current) {
      clearTimeout(advanceTimerRef.current);
      advanceTimerRef.current = null;
    }
  };

  // Reset modal state cleanly whenever opened and check backend email status
  useEffect(() => {
    if (!isOpen) {
      clearAdvanceTimer();
      return;
    }
    clearAdvanceTimer();
    setStep(1);
    setEmail('');
    setDeliveredTo('');
    setCode('');
    setNewPassword('');
    setConfirmPass('');
    setShowNewPassword(false);
    setShowConfirmPass(false);
    setError(null);
    setInfoMessage(null);
    setEmailConfigWarning(null);
    setLoading(false);
    setResendCooldown(0);
    setRemainingResends(null);
    setOtpStatus('idle');
    setHumanProof(null);
    setHumanResetKey((k) => k + 1);
    setShowResendHumanCheck(false);
    verifyingRef.current = false;
    lastCheckedCodeRef.current = '';
    latestCodeRef.current = '';

    let active = true;
    fetchEmailStatus().then((status) => {
      if (!active) return;
      if (status && !status.configured && status.provider === 'none') {
        setEmailConfigWarning(
          'Email delivery is unavailable. Please contact your administrator to reset your password.'
        );
      }
    });

    return () => {
      active = false;
      clearAdvanceTimer();
    };
  }, [isOpen]);

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const timer = setTimeout(() => setResendCooldown((prev) => Math.max(0, prev - 1)), 1000);
    return () => clearTimeout(timer);
  }, [resendCooldown]);

  const handleStep1 = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfoMessage(null);

    const trimmedEmail = email.trim();
    if (!trimmedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setError('Please enter a valid registered email address.');
      return;
    }
    if (!humanProof) {
      setError('Please complete the "I\'m not a robot" verification check first.');
      return;
    }

    setLoading(true);
    const res = await resetPasswordRequest(trimmedEmail, humanProof);
    setLoading(false);

    if (res.success) {
      const targetAddress = res.recipientEmail || res.deliveredTo?.[0] || trimmedEmail;
      setDeliveredTo(targetAddress);
      setCode('');
      setOtpStatus('idle');
      lastCheckedCodeRef.current = '';
      latestCodeRef.current = '';
      setResendCooldown(res.cooldownSeconds || 60);
      setRemainingResends(res.remainingResends ?? 2);
      setShowResendHumanCheck(false);
      setHumanProof(null);
      setHumanResetKey((k) => k + 1);
      setStep(2);
    } else {
      if (res.retryAfterSeconds) {
        setResendCooldown(res.retryAfterSeconds);
      }
      if (res.remainingResends !== undefined) {
        setRemainingResends(res.remainingResends);
      }
      setHumanProof(null);
      setHumanResetKey((k) => k + 1);
      setError(res.message || 'Unable to send verification code. Please try again.');
    }
  };

  const executeResendWithProof = async (proof: HumanProofValue) => {
    if (resendCooldown > 0 || loading || remainingResends === 0) return;
    clearAdvanceTimer();
    setError(null);
    setInfoMessage(null);
    setOtpStatus('idle');
    lastCheckedCodeRef.current = '';
    latestCodeRef.current = '';
    setShowResendHumanCheck(false);
    setLoading(true);
    const res = await resetPasswordRequest(email.trim(), proof);
    setLoading(false);

    if (res.success) {
      const targetAddress = res.recipientEmail || res.deliveredTo?.[0] || email.trim();
      setDeliveredTo(targetAddress);
      setCode('');
      setResendCooldown(res.cooldownSeconds || 60);
      setRemainingResends(res.remainingResends ?? 0);
      setInfoMessage(`A fresh 6-digit code was sent to ${targetAddress}.`);
    } else {
      if (res.retryAfterSeconds) {
        setResendCooldown(res.retryAfterSeconds);
      }
      if (res.remainingResends !== undefined) {
        setRemainingResends(res.remainingResends);
      }
      setError(res.message || 'Failed to resend verification code.');
    }
  };

  const handleResendCodeClick = () => {
    if (resendCooldown > 0 || loading || remainingResends === 0) return;
    setError(null);
    setInfoMessage(null);
    setResendHumanKey((k) => k + 1);
    setShowResendHumanCheck(true);
  };

  const verifyOtpAutomatically = async (candidateCode: string, force = false) => {
    const cleanCode = candidateCode.trim();
    if (!/^\d{6}$/.test(cleanCode)) return;
    if (verifyingRef.current) return;
    if (!force && lastCheckedCodeRef.current === cleanCode) return;

    verifyingRef.current = true;
    lastCheckedCodeRef.current = cleanCode;
    setError(null);
    setInfoMessage(null);
    setOtpStatus('checking');
    setLoading(true);

    const res = await verifyResetCode(email.trim(), cleanCode);

    verifyingRef.current = false;
    setLoading(false);

    // Ignore stale response if user modified the input while checking
    if (latestCodeRef.current !== cleanCode) {
      // The user may have finished correcting a digit while verification was in flight.
      if (latestCodeRef.current.length === 6) void verifyOtpAutomatically(latestCodeRef.current);
      return;
    }

    if (res.valid) {
      setOtpStatus('valid');
      setError(null);
      clearAdvanceTimer();
      advanceTimerRef.current = setTimeout(() => {
        setStep(3);
      }, 450);
    } else {
      setOtpStatus('invalid');
      setError(res.message || 'Invalid or expired 6-digit verification code.');
    }
  };

  const handleOtpInputChange = (rawValue: string) => {
    const digits = rawValue.replace(/\D/g, '').slice(0, 6);
    clearAdvanceTimer();
    latestCodeRef.current = digits;
    setCode(digits);

    if (digits.length < 6) {
      lastCheckedCodeRef.current = '';
      setOtpStatus('idle');
      setError(null);
      return;
    }

    // Automatically detect and verify when all 6 digits are entered or pasted
    verifyOtpAutomatically(digits);
  };

  const handleStep2 = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanCode = code.trim();
    if (!/^\d{6}$/.test(cleanCode)) {
      setOtpStatus('invalid');
      setError('Please enter the 6-digit verification code.');
      return;
    }
    await verifyOtpAutomatically(cleanCode, true);
  };

  const handleStep3 = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfoMessage(null);
    if (!newPassword || newPassword.length < 6) {
      setError('New password must be at least 6 characters.');
      return;
    }
    if (newPassword !== confirmPass) {
      setError('Passwords do not match.');
      return;
    }

    setLoading(true);
    const res = await confirmResetPassword(email.trim(), code.trim(), newPassword);
    setLoading(false);
    if (res.success) {
      onClose();
      returnToLogin();
    } else {
      setError(res.message || 'Failed to update password.');
    }
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          className="fixed inset-0 z-50 flex items-start sm:items-center justify-center p-4 pt-safe pb-safe bg-[#0B091E]/75 backdrop-blur-xs overflow-y-auto"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.95, y: 16 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 16 }}
            transition={{ type: 'spring', damping: 25, stiffness: 350 }}
            className="relative w-full max-w-md max-h-[calc(100dvh-2rem)] overflow-y-auto rounded-2xl bg-white dark:bg-[#130E2E] border border-[#5427B4]/25 dark:border-[#874FFF]/35 shadow-2xl p-6 my-auto"
          >
            <div className="flex items-center justify-between pb-4 border-b border-[#5427B4]/15 dark:border-[#874FFF]/20 mb-4">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-lg bg-[#ECE6FF] dark:bg-[#241054] text-[#5427B4] dark:text-[#C4B5FD] flex items-center justify-center font-bold">
                  <KeyRound className="w-4 h-4" />
                </div>
                <h3 className="font-display text-sm font-bold text-[#1B133A] dark:text-[#F8F5FF]">
                  {step === 1 && 'Reset Password'}
                  {step === 2 && 'Verification Code'}
                  {step === 3 && 'New Password'}
                </h3>
              </div>
              <div className="flex items-center gap-1.5">
                <ThemeToggle id="forgot-password-theme-toggle" variant="button" className="h-7 w-7 !p-1 rounded-lg" />
                <button
                  type="button"
                  onClick={onClose}
                  className="text-slate-400 hover:text-slate-600 dark:hover:text-white cursor-pointer p-1"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {emailConfigWarning && (
              <motion.div
                initial={{ opacity: 0, y: -6 }}
                animate={{ opacity: 1, y: 0 }}
                className="mb-4 p-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900 text-xs text-amber-800 dark:text-amber-300 flex items-start gap-2"
              >
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{emailConfigWarning}</span>
              </motion.div>
            )}

            {error && (
              <motion.div
                initial={{ opacity: 0, y: -6 }}
                animate={{ opacity: 1, y: 0 }}
                className="mb-4 p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 text-xs text-rose-700 dark:text-rose-300 flex items-start gap-2"
              >
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span className="min-w-0 [overflow-wrap:anywhere]" role="alert">{error}</span>
              </motion.div>
            )}

            {infoMessage && !error && (
              <motion.div
                initial={{ opacity: 0, y: -6 }}
                animate={{ opacity: 1, y: 0 }}
                className="mb-4 p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900 text-xs text-emerald-700 dark:text-emerald-300 flex items-start gap-2"
              >
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{infoMessage}</span>
              </motion.div>
            )}

            <AnimatePresence mode="wait">
              {step === 1 && (
                <motion.form
                  key="step1"
                  initial={{ opacity: 0, x: -10 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: 10 }}
                  transition={{ duration: 0.18 }}
                  onSubmit={handleStep1}
                  className="space-y-4"
                >
                  <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                    Enter your registered student, faculty, or administrator email address. A 6-digit verification code will be sent directly to your inbox.
                  </p>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      Registered Email Address (Gmail or College Email)
                    </label>
                    <div className="relative">
                      <Mail className="w-4 h-4 text-slate-400 absolute start-3 top-2.5" />
                      <input
                        type="email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="e.g. name@gmail.com"
                        className="w-full ps-9 pe-3 py-2 text-xs rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                        required
                      />
                    </div>
                  </div>
                  <HumanVerificationBox
                    resetTrigger={humanResetKey}
                    onProofChange={setHumanProof}
                  />
                  <ShinyButton
                    type="submit"
                    variant="cta"
                    isLoading={loading}
                    disabled={loading || !humanProof}
                    icon={<ArrowRight className="w-4 h-4" />}
                    iconPosition="right"
                    className="w-full mt-2"
                  >
                    {loading ? 'Sending Code...' : 'Send Verification Code'}
                  </ShinyButton>
                </motion.form>
              )}

              {step === 2 && (
                <motion.form
                  key="step2"
                  initial={{ opacity: 0, x: -10 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: 10 }}
                  transition={{ duration: 0.18 }}
                  onSubmit={handleStep2}
                  className="space-y-4"
                >
                  <div className="p-4 rounded-xl bg-[#ECE6FF]/85 dark:bg-[#241054]/70 border border-[#5427B4]/25 dark:border-[#874FFF]/35 space-y-1">
                    <p className="text-xs text-[#1B133A] dark:text-[#F8F5FF]">
                      A 6-digit verification code was sent to <span className="font-semibold">{deliveredTo || email}</span>.
                    </p>
                    <p className="text-[11px] text-[#4C3F78] dark:text-[#CFC3F7]">
                      Valid for <span className="font-semibold">15 minutes</span> (up to 3 verification attempts). Please check your inbox and Spam/Junk folder.
                    </p>
                  </div>
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                        6-Digit Security Code
                      </label>
                      <span className="text-[11px] text-slate-400 dark:text-slate-500">
                        Auto-verifies at 6 digits
                      </span>
                    </div>
                    <input
                      type="text"
                      dir="ltr"
                      inputMode="numeric"
                      autoComplete="one-time-code"
                      autoFocus
                      value={code}
                      onChange={(e) => handleOtpInputChange(e.target.value)}
                      placeholder="000000"
                      maxLength={6}
                      disabled={otpStatus === 'valid'}
                      className={`w-full px-3 py-2.5 text-center tracking-widest text-base font-mono tabular-nums font-bold rounded-xl border bg-white dark:bg-slate-800 text-slate-900 dark:text-white outline-none transition-colors ${
                        otpStatus === 'valid'
                          ? 'border-emerald-500 ring-2 ring-emerald-500/20'
                          : otpStatus === 'invalid'
                          ? 'border-rose-500 ring-2 ring-rose-500/20'
                          : 'border-slate-300 dark:border-slate-700 focus:border-blue-500'
                      }`}
                      required
                    />
                    <div className="min-h-[20px] mt-1.5 flex items-center justify-center text-xs">
                      {otpStatus === 'checking' && (
                        <span className="inline-flex items-center gap-1.5 text-blue-600 dark:text-blue-400 font-medium">
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          Checking verification code...
                        </span>
                      )}
                      {otpStatus === 'valid' && (
                        <span className="inline-flex items-center gap-1.5 text-emerald-600 dark:text-emerald-400 font-semibold">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          OTP verified! Opening password reset...
                        </span>
                      )}
                      {otpStatus === 'invalid' && (
                        <span className="inline-flex items-center gap-1.5 text-rose-600 dark:text-rose-400 font-medium">
                          <AlertCircle className="w-3.5 h-3.5" />
                          Incorrect code — edit to re-check automatically
                        </span>
                      )}
                    </div>
                  </div>
                  {showResendHumanCheck && remainingResends !== 0 && resendCooldown === 0 && (
                    <div className="space-y-1.5">
                      <p className="text-[11px] font-medium text-slate-600 dark:text-slate-300">
                        Complete the robot check to resend a new OTP:
                      </p>
                      <HumanVerificationBox
                        compact
                        resetTrigger={resendHumanKey}
                        onProofChange={(proof) => {
                          if (proof) executeResendWithProof(proof);
                        }}
                      />
                    </div>
                  )}
                  <div className="flex items-center justify-between pt-1 text-xs gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        clearAdvanceTimer();
                        latestCodeRef.current = '';
                        setError(null);
                        setInfoMessage(null);
                        setOtpStatus('idle');
                        setShowResendHumanCheck(false);
                        setHumanProof(null);
                        setHumanResetKey((k) => k + 1);
                        setStep(1);
                      }}
                      className="inline-flex items-center gap-1 text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200 cursor-pointer whitespace-nowrap shrink-0"
                    >
                      <ArrowLeft className="w-3.5 h-3.5" />
                      <span>Change Email</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleResendCodeClick}
                      disabled={resendCooldown > 0 || loading || remainingResends === 0}
                      className="inline-flex items-center gap-1 font-semibold text-blue-600 dark:text-blue-400 hover:underline disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer whitespace-nowrap shrink-0"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      <span>
                        {remainingResends === 0
                          ? 'Resend limit reached'
                          : resendCooldown > 0
                          ? `Resend in ${resendCooldown}s`
                          : `Resend Code${remainingResends !== null ? ` (${remainingResends} left)` : ''}`}
                      </span>
                    </button>
                  </div>
                </motion.form>
              )}

              {step === 3 && (
                <motion.form
                  key="step3"
                  initial={{ opacity: 0, x: -10 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: 10 }}
                  transition={{ duration: 0.18 }}
                  onSubmit={handleStep3}
                  className="space-y-4"
                >
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                        New Password
                      </label>
                      <button
                        type="button"
                        onClick={() => {
                          const generated = generateStrongPassword(15);
                          setNewPassword(generated);
                          setConfirmPass(generated);
                          setShowNewPassword(true);
                          setShowConfirmPass(true);
                          setInfoMessage('Strong password generated & copied to clipboard.');
                          try {
                            void navigator.clipboard?.writeText(generated);
                          } catch {}
                        }}
                        className="inline-flex items-center gap-1 text-[11px] font-semibold text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
                      >
                        <Sparkles className="w-3 h-3" />
                        Auto-Generate Strong Password
                      </button>
                    </div>
                    <div className="relative">
                      <input
                        name="newPassword"
                        type={showNewPassword ? 'text' : 'password'}
                        autoComplete="new-password"
                        {...({
                          passwordrules: 'minlength: 12; required: lower; required: upper; required: digit; required: special;',
                        } as any)}
                        value={newPassword}
                        onChange={(e) => setNewPassword(e.target.value)}
                        placeholder="Min 6 characters"
                        className="w-full ps-3 pe-9 py-2 text-xs rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                        required
                      />
                      <button
                        type="button"
                        onClick={() => setShowNewPassword((v) => !v)}
                        className="absolute end-2.5 top-2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                      >
                        {showNewPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>

                  {newPassword.length > 0 && (
                    <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700/80">
                      <PasswordStrength value={newPassword} showRules={true} />
                    </div>
                  )}

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      Confirm New Password
                    </label>
                    <div className="relative">
                      <input
                        name="confirmPassword"
                        type={showConfirmPass ? 'text' : 'password'}
                        autoComplete="new-password"
                        value={confirmPass}
                        onChange={(e) => setConfirmPass(e.target.value)}
                        placeholder="Re-enter password"
                        className="w-full ps-3 pe-9 py-2 text-xs rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                        required
                      />
                      <button
                        type="button"
                        onClick={() => setShowConfirmPass((v) => !v)}
                        className="absolute end-2.5 top-2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                      >
                        {showConfirmPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>
                  <ShinyButton
                    type="submit"
                    variant="emerald"
                    disabled={loading}
                    icon={<CheckCircle2 className="w-4 h-4" />}
                    className="w-full mt-2"
                  >
                    {loading ? 'Updating...' : 'Update Password & Return to Login'}
                  </ShinyButton>
                </motion.form>
              )}
            </AnimatePresence>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
