import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { PasswordStrength } from '@/components/ui/password-strength';
import { ShinyButton } from '@/components/ui/shiny-button';
import { useAuth } from '../../context/AuthContext';
import { ThemeToggle } from '../common/ThemeToggle';
import {
  X,
  Mail,
  KeyRound,
  CheckCircle2,
  AlertCircle,
  ArrowRight,
  RefreshCw,
  ArrowLeft,
  ShieldCheck,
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
  const [code, setCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPass, setConfirmPass] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [infoMessage, setInfoMessage] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [resending, setResending] = useState(false);

  const [emailSentStatus, setEmailSentStatus] = useState<boolean>(true);
  const [recipientAddress, setRecipientAddress] = useState<string>('');
  const [fallbackCode, setFallbackCode] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setStep(1);
      setCode('');
      setNewPassword('');
      setConfirmPass('');
      setError(null);
      setInfoMessage(null);
      setFallbackCode(null);
    }
  }, [isOpen]);

  const handleStep1 = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfoMessage(null);
    const trimmedEmail = email.trim();
    if (!trimmedEmail) {
      setError('Please enter your registered email address.');
      return;
    }
    setLoading(true);
    const res = await resetPasswordRequest(trimmedEmail);
    setLoading(false);
    if (res.success) {
      setEmailSentStatus(Boolean(res.emailSent));
      setRecipientAddress(res.recipientEmail || trimmedEmail);
      setFallbackCode(res.debugCode || null);
      setStep(2);
    } else {
      setError(res.message || 'Unable to process reset request.');
    }
  };

  const handleResendCode = async () => {
    setError(null);
    setInfoMessage(null);
    setResending(true);
    const res = await resetPasswordRequest(email.trim());
    setResending(false);
    if (res.success) {
      setCode('');
      setEmailSentStatus(Boolean(res.emailSent));
      setRecipientAddress(res.recipientEmail || email.trim());
      setFallbackCode(res.debugCode || null);
      setInfoMessage(
        res.emailSent
          ? `A new 6-digit verification code has been sent to ${res.recipientEmail || email.trim()}.`
          : 'A new 6-digit verification code has been generated.'
      );
    } else {
      setError(res.message || 'Could not resend verification code.');
    }
  };

  const handleStep2 = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfoMessage(null);
    const cleanCode = code.trim();
    if (!cleanCode || cleanCode.length !== 6) {
      setError('Please enter the 6-digit verification code.');
      return;
    }
    setLoading(true);
    const verifyRes = await verifyResetCode(email.trim(), cleanCode);
    setLoading(false);
    if (!verifyRes.valid) {
      setError(verifyRes.message || 'Invalid or expired verification code.');
      return;
    }
    setStep(3);
  };

  const handleStep3 = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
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
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-xs"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.95, y: 16 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 16 }}
            transition={{ type: 'spring', damping: 25, stiffness: 350 }}
            className="relative w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl p-6"
          >
            <div className="flex items-center justify-between pb-4 border-b border-slate-100 dark:border-slate-800 mb-4">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-blue-100 dark:bg-blue-950/60 text-blue-600 flex items-center justify-center font-bold">
                  <KeyRound className="w-4 h-4" />
                </div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  {step === 1 && 'Reset Institutional Password'}
                  {step === 2 && 'Enter Verification Code'}
                  {step === 3 && 'Choose New Password'}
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

            {error && (
              <motion.div
                initial={{ opacity: 0, y: -6 }}
                animate={{ opacity: 1, y: 0 }}
                className="mb-4 p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 text-xs text-rose-700 dark:text-rose-300 flex items-start gap-2"
              >
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{error}</span>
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
                      <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                      <input
                        type="email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="e.g. name@gmail.com"
                        className="w-full pl-9 pr-3 py-2 text-xs rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                        required
                      />
                    </div>
                  </div>
                  <ShinyButton
                    type="submit"
                    variant="primary"
                    disabled={loading}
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
                  <div className="p-3 rounded-xl bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-900/50 space-y-1">
                    <p className="text-xs text-blue-900 dark:text-blue-200">
                      {emailSentStatus ? (
                        <>
                          A 6-digit verification code was sent to{' '}
                          <span className="font-semibold">{recipientAddress || email}</span>.
                        </>
                      ) : (
                        <>
                          Verification code generated for{' '}
                          <span className="font-semibold">{recipientAddress || email}</span>.
                        </>
                      )}
                    </p>
                    <p className="text-[11px] text-blue-700 dark:text-blue-300">
                      Valid for <span className="font-semibold">15 minutes</span> (up to 3 verification attempts). Please check your inbox and spam folder.
                    </p>
                  </div>

                  {!emailSentStatus && fallbackCode && (
                    <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/60 space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 text-xs font-semibold text-amber-900 dark:text-amber-200">
                          <ShieldCheck className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                          <span>Direct Verification Token</span>
                        </div>
                        <button
                          type="button"
                          onClick={() => setCode(fallbackCode)}
                          className="text-[11px] font-semibold text-blue-600 dark:text-blue-400 hover:underline cursor-pointer whitespace-nowrap shrink-0"
                        >
                          Auto-Fill Code
                        </button>
                      </div>
                      <p className="text-[11px] text-amber-800 dark:text-amber-300 leading-relaxed">
                        Email delivery relay is offline in this environment. Use your verified recovery code:{' '}
                        <span className="font-mono tabular-nums font-bold text-slate-900 dark:text-white px-1.5 py-0.5 rounded bg-white/80 dark:bg-slate-800 border border-amber-300 dark:border-amber-700">
                          {fallbackCode}
                        </span>
                      </p>
                    </div>
                  )}

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      6-Digit Security Code
                    </label>
                    <input
                      type="text"
                      value={code}
                      onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
                      placeholder="000000"
                      maxLength={6}
                      className="w-full px-3 py-2 text-center tracking-widest text-base font-mono tabular-nums font-bold rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                      required
                    />
                  </div>

                  <div className="flex items-center justify-between text-xs pt-1">
                    <button
                      type="button"
                      onClick={() => {
                        setError(null);
                        setInfoMessage(null);
                        setStep(1);
                      }}
                      className="inline-flex items-center gap-1 text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200 font-medium cursor-pointer whitespace-nowrap shrink-0"
                    >
                      <ArrowLeft className="w-3.5 h-3.5" />
                      <span>Change Email</span>
                    </button>

                    <button
                      type="button"
                      disabled={resending}
                      onClick={handleResendCode}
                      className="inline-flex items-center gap-1 text-blue-600 hover:text-blue-700 dark:text-blue-400 dark:hover:text-blue-300 font-semibold cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${resending ? 'animate-spin' : ''}`} />
                      <span>{resending ? 'Resending...' : 'Resend Code'}</span>
                    </button>
                  </div>

                  <ShinyButton
                    type="submit"
                    variant="primary"
                    disabled={loading}
                    className="w-full mt-2"
                  >
                    {loading ? 'Verifying...' : 'Verify Code & Continue'}
                  </ShinyButton>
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
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      New Password
                    </label>
                    <input
                      type="password"
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      placeholder="Min 6 characters"
                      className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                      required
                    />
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
                    <input
                      type="password"
                      value={confirmPass}
                      onChange={(e) => setConfirmPass(e.target.value)}
                      placeholder="Re-enter password"
                      className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                      required
                    />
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
