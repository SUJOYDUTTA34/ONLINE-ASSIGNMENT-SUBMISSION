import React, { useState, useEffect } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useNotifications } from '../../context/NotificationContext';
import { storage } from '../../services/storage';
import { playAudioEffect } from '../../lib/audio';
import { hashPassword, generateStrongPassword } from '../../lib/security';
import { isNativeMobileApp, openExternalUrl } from '../../lib/mobile';
import {
  fetchAccountDeletionRequests,
  createAccountDeletionRequest,
  sendPasswordChangedEmail,
  updateUserPasswordOnServer,
  AccountDeletionRequestRecord,
} from '../../services/dbSync';
import { ForgotPasswordModal } from '../public/ForgotPasswordModal';
import {
  Settings as SettingsIcon,
  Moon,
  Sun,
  Bell,
  Lock,
  Download,
  ShieldCheck,
  CheckCircle2,
  AlertCircle,
  Eye,
  EyeOff,
  Volume2,
  Mail,
  FileSpreadsheet,
  Trash2,
  Clock,
  Award,
  Loader2,
  Send,
  ExternalLink,
  Unlink,
  Sparkles,
} from 'lucide-react';

export const SettingsView: React.FC = () => {
  const {
    user,
    deleteAccount,
    updateTwoFactorPreferences,
    connectTelegramStart,
    verifyTelegramConnection,
    disconnectTelegramAccount,
  } = useAuth();
  const { showToast } = useNotifications();
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [deletionReason, setDeletionReason] = useState('');
  const [deletionRequest, setDeletionRequest] = useState<AccountDeletionRequestRecord | null>(null);
  const [isLoadingReq, setIsLoadingReq] = useState(false);
  const [forgotPasswordOpen, setForgotPasswordOpen] = useState(false);

  // Appearance State
  const [isDark, setIsDark] = useState<boolean>(() => {
    return document.documentElement.classList.contains('dark') || localStorage.getItem('theme') === 'dark';
  });

  useEffect(() => {
    document.body.removeAttribute('data-compact');
    try {
      localStorage.removeItem('setting_compact');
    } catch {}
  }, []);

  // Notification Preferences
  const [emailAlerts, setEmailAlerts] = useState<boolean>(() => {
    return localStorage.getItem('setting_email_alerts') !== 'false';
  });
  const [deadlineReminders, setDeadlineReminders] = useState<boolean>(() => {
    return localStorage.getItem('setting_deadline_reminders') !== 'false';
  });
  const [gradeAlerts, setGradeAlerts] = useState<boolean>(() => {
    return localStorage.getItem('setting_grade_alerts') !== 'false';
  });
  const [soundEffects, setSoundEffects] = useState<boolean>(() => {
    return localStorage.getItem('setting_sound_effects') !== 'false';
  });

  // Password Form State
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [passwordSuccess, setPasswordSuccess] = useState(false);
  const [passwordError, setPasswordError] = useState<string | null>(null);

  // Two-Step Verification (2FA) State (default OFF unless enabled by user/admin; Email & Telegram only)
  const [twoFactorEnabled, setTwoFactorEnabled] = useState<boolean>(() => user?.twoFactorEnabled === true);
  const [twoFactorMethod, setTwoFactorMethod] = useState<string>(() => user?.twoFactorMethod || 'email');
  const [isSavingTwoFactor, setIsSavingTwoFactor] = useState(false);
  const [twoFactorFeedback, setTwoFactorFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const [tgLinkState, setTgLinkState] = useState<{
    deepLink: string;
    code: string;
    botUsername?: string;
  } | null>(() => {
    if (!user?.id || user?.telegramChatId) return null;
    try {
      const saved = sessionStorage.getItem(`oass_tg_pending_${user.id}`);
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  });
  const [isCheckingTg, setIsCheckingTg] = useState(false);
  const twoFactorLatestRef = React.useRef({ method: twoFactorMethod });
  twoFactorLatestRef.current = { method: twoFactorMethod };

  const loadDeletionRequestStatus = async () => {
    if (!user || user.role === 'admin') return;
    setIsLoadingReq(true);
    const list = await fetchAccountDeletionRequests({
      userId: user.id,
      userEmail: user.email,
    });
    setDeletionRequest(list[0] || null);
    setIsLoadingReq(false);
  };

  useEffect(() => {
    loadDeletionRequestStatus();
  }, [user?.id]);

  useEffect(() => {
    if (!user) return;
    setTwoFactorEnabled(user.twoFactorEnabled === true);
    setTwoFactorMethod(user.twoFactorMethod || 'email');
  }, [user?.id, user?.twoFactorEnabled, user?.twoFactorMethod]);

  // Auto-poll Telegram verification while waiting for user to press Start in Telegram
  useEffect(() => {
    if (!tgLinkState || user?.telegramChatId) {
      if (user?.id && user?.telegramChatId) {
        try {
          sessionStorage.removeItem(`oass_tg_pending_${user.id}`);
        } catch {}
      }
      return;
    }
    let attempts = 0;
    const pollVerify = async () => {
      attempts += 1;
      if (attempts > 30) return false;
      const res = await verifyTelegramConnection(tgLinkState.code);
      if (res.success && res.connected) {
        setTgLinkState(null);
        try {
          if (user?.id) {
            sessionStorage.removeItem(`oass_tg_pending_${user.id}`);
          }
        } catch {}
        const nextMethod =
          res.twoFactorMethod ||
          serializeTwoFactorChannels(
            Array.from(new Set([...parseTwoFactorChannels(twoFactorLatestRef.current.method), 'telegram' as const]))
          );
        setTwoFactorEnabled(res.twoFactorEnabled ?? true);
        setTwoFactorMethod(nextMethod);
        playAudioEffect('chime');
        const msg = `Telegram (@${res.telegramUsername || 'Bot'}) connected and Two-Step Verification is ON!`;
        setTwoFactorFeedback({ type: 'success', message: msg });
        showToast({ type: 'success', title: 'Telegram 2FA Active', message: msg });
        return true;
      }
      return false;
    };

    const timer = setInterval(() => {
      void pollVerify().then((done) => {
        if (done || attempts > 30) clearInterval(timer);
      });
    }, 2000);

    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        void pollVerify();
      }
    };
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [tgLinkState?.code, user?.telegramChatId, user?.id]);

  if (!user) return null;

  function parseTwoFactorChannels(raw: string): Array<'email' | 'telegram'> {
    const str = String(raw || 'email').toLowerCase();
    if (str === 'both') return ['email', 'telegram'];
    const list = str
      .split(/[,+|\s]+/)
      .map((s) => s.trim())
      .filter((s): s is 'email' | 'telegram' => s === 'email' || s === 'telegram');
    const unique = Array.from(new Set(list));
    return unique.length > 0 ? unique : ['email'];
  }

  function serializeTwoFactorChannels(channels: Array<'email' | 'telegram'>): string {
    const order: Array<'email' | 'telegram'> = ['email', 'telegram'];
    const ordered = order.filter((c) => channels.includes(c));
    return ordered.length > 0 ? ordered.join(',') : 'email';
  }

  const activeTwoFactorChannels = parseTwoFactorChannels(twoFactorMethod);

  const formatMethodSummary = (rawMethod: string) => {
    const list = parseTwoFactorChannels(rawMethod);
    return list.map((c) => (c === 'email' ? 'Email' : 'Telegram')).join(' + ');
  };

  const saveTwoFactorSettings = async (nextEnabled: boolean, nextMethod: string) => {
    const channels = parseTwoFactorChannels(nextMethod);
    if (nextEnabled && channels.includes('telegram') && !user.telegramChatId) {
      setTwoFactorFeedback({
        type: 'error',
        message: 'Please connect your Telegram account first before enabling Telegram OTP.',
      });
      return;
    }

    setIsSavingTwoFactor(true);
    setTwoFactorFeedback(null);
    const res = await updateTwoFactorPreferences({
      enabled: nextEnabled,
      method: nextMethod,
    });
    setIsSavingTwoFactor(false);
    if (res.success) {
      playAudioEffect('chime');
      setTwoFactorEnabled(nextEnabled);
      setTwoFactorMethod(nextMethod);
      const successMsg =
        res.message ||
        (nextEnabled
          ? `Two-Step Verification ON (${formatMethodSummary(nextMethod)}).`
          : 'Two-Step Verification turned off.');
      setTwoFactorFeedback({ type: 'success', message: successMsg });
      showToast({
        type: 'success',
        title: 'Two-Step Verification Updated',
        message: successMsg,
      });
    } else {
      setTwoFactorFeedback({ type: 'error', message: res.message || 'Could not update Two-Step Verification settings.' });
    }
  };

  const handleToggleChannel = (channel: 'email' | 'telegram') => {
    const exists = activeTwoFactorChannels.includes(channel);
    if (channel === 'telegram' && !user.telegramChatId) {
      void handleStartTelegramConnect();
      return;
    }

    // One-click activation when 2FA is currently OFF
    if (!twoFactorEnabled) {
      const targetChannels: Array<'email' | 'telegram'> =
        channel === 'telegram' ? (exists ? activeTwoFactorChannels : ['telegram']) : ['email'];
      const nextMethod = serializeTwoFactorChannels(targetChannels);
      setTwoFactorEnabled(true);
      setTwoFactorMethod(nextMethod);
      void saveTwoFactorSettings(true, nextMethod);
      return;
    }

    let nextChannels: Array<'email' | 'telegram'>;
    if (exists) {
      nextChannels = activeTwoFactorChannels.filter((c) => c !== channel);
      if (nextChannels.length === 0) {
        setTwoFactorFeedback({
          type: 'error',
          message: 'Keep at least one OTP method active while Two-Step Verification is ON (or turn off the main switch).',
        });
        return;
      }
    } else {
      nextChannels = [...activeTwoFactorChannels, channel];
    }

    const nextMethod = serializeTwoFactorChannels(nextChannels);
    setTwoFactorMethod(nextMethod);
    void saveTwoFactorSettings(true, nextMethod);
  };

  const handleStartTelegramConnect = async () => {
    setIsCheckingTg(true);
    setTwoFactorFeedback(null);
    const res = await connectTelegramStart();
    setIsCheckingTg(false);
    if (!res.success || !res.deepLink || !res.code) {
      setTwoFactorFeedback({
        type: 'error',
        message:
          res.error ||
          'Telegram Bot is not configured on the server yet. Add TELEGRAM_BOT_TOKEN on Render.',
      });
      return;
    }
    const pendingInfo = {
      deepLink: res.deepLink,
      code: res.code,
      botUsername: res.botUsername,
    };
    setTgLinkState(pendingInfo);
    try {
      sessionStorage.setItem(`oass_tg_pending_${user.id}`, JSON.stringify(pendingInfo));
    } catch {}
    void openExternalUrl(res.deepLink);
  };

  const handleManualVerifyTelegram = async () => {
    setIsCheckingTg(true);
    setTwoFactorFeedback(null);
    const res = await verifyTelegramConnection(tgLinkState?.code);
    setIsCheckingTg(false);
    if (res.success && res.connected) {
      setTgLinkState(null);
      try {
        sessionStorage.removeItem(`oass_tg_pending_${user.id}`);
      } catch {}
      const nextMethod =
        res.twoFactorMethod ||
        serializeTwoFactorChannels(
          Array.from(new Set([...activeTwoFactorChannels, 'telegram' as const]))
        );
      setTwoFactorEnabled(res.twoFactorEnabled ?? true);
      setTwoFactorMethod(nextMethod);
      playAudioEffect('chime');
      const msg = `Telegram (@${res.telegramUsername || 'Bot'}) connected and Two-Step Verification is ON!`;
      setTwoFactorFeedback({ type: 'success', message: msg });
      showToast({ type: 'success', title: 'Telegram 2FA Active', message: msg });
    } else {
      setTwoFactorFeedback({
        type: 'error',
        message: 'Not detected yet. Open the Telegram bot link, tap Start, then tap Verify Connection.',
      });
    }
  };

  // Toggle Handlers with Instant Persistence and Audio Feedback
  const handleToggleDark = (nextDark: boolean) => {
    setIsDark(nextDark);
    if (nextDark) {
      document.documentElement.classList.add('dark');
      localStorage.setItem('theme', 'dark');
    } else {
      document.documentElement.classList.remove('dark');
      localStorage.setItem('theme', 'light');
    }
    playAudioEffect('chime');
    showToast({
      type: 'info',
      title: nextDark ? 'Dark Theme Activated' : 'Light Theme Activated',
      message: nextDark ? 'Dark mode enabled with high contrast palette.' : 'Light mode enabled with high readability palette.',
    });
  };

  const handleToggleEmail = (nextEmail: boolean) => {
    setEmailAlerts(nextEmail);
    localStorage.setItem('setting_email_alerts', String(nextEmail));
    playAudioEffect('chime');
    showToast({
      type: 'success',
      title: nextEmail ? 'Email Dispatch Active' : 'Email Alerts Paused',
      message: nextEmail ? `Assignment deadline reminders will be dispatched to ${user.email}.` : 'Email notifications paused for your profile.',
    });
  };

  const handleToggleDeadline = (nextDeadline: boolean) => {
    setDeadlineReminders(nextDeadline);
    localStorage.setItem('setting_deadline_reminders', String(nextDeadline));
    playAudioEffect('chime');
    showToast({
      type: 'success',
      title: nextDeadline ? '12-Hour Urgent Reminders Enabled' : 'Deadline Reminders Muted',
      message: nextDeadline ? 'You will receive priority warning notifications 12 hours before deadlines.' : 'Urgent deadline alerts turned off.',
    });
  };

  const handleToggleGrade = (nextGrade: boolean) => {
    setGradeAlerts(nextGrade);
    localStorage.setItem('setting_grade_alerts', String(nextGrade));
    playAudioEffect('chime');
    showToast({
      type: 'success',
      title: nextGrade ? 'Grade Evaluation Alerts Enabled' : 'Grade Alerts Muted',
      message: nextGrade ? 'Instant notification will be sent as soon as instructors evaluate your submissions.' : 'Grade notifications turned off.',
    });
  };

  const handleToggleAudio = (nextSound: boolean) => {
    setSoundEffects(nextSound);
    localStorage.setItem('setting_sound_effects', String(nextSound));
    if (nextSound) {
      playAudioEffect('success');
      showToast({
        type: 'success',
        title: 'Interactive Audio Signals Enabled',
        message: 'Auditory feedback and submission confirmation chimes are now active.',
      });
    } else {
      showToast({
        type: 'info',
        title: 'Audio Signals Muted',
        message: 'System auditory signals and chimes have been muted.',
      });
    }
  };

  const handlePasswordChange = async (e: React.FormEvent) => {
    e.preventDefault();
    setPasswordError(null);
    setPasswordSuccess(false);

    if (!currentPassword) {
      setPasswordError('Please enter your current password.');
      return;
    }
    if (newPassword.length < 6) {
      setPasswordError('New password must be at least 6 characters.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordError('New password and confirmation do not match.');
      return;
    }

    const serverRes = await updateUserPasswordOnServer(user.id, {
      currentPassword,
      newPassword,
    });

    if (!serverRes.success) {
      if (serverRes.networkError) {
        const offlineValid = await storage.verifyUserCredentials(user.id, currentPassword);
        if (!offlineValid) {
          setPasswordError('Current password is incorrect or cannot be verified offline.');
          return;
        }
      } else {
        setPasswordError(serverRes.error || 'Current password is incorrect.');
        return;
      }
    }

    const hashed = await hashPassword(newPassword);
    storage.updateUserPassword(user.id, hashed);
    sendPasswordChangedEmail({
      userEmail: user.email,
      userName: user.name,
      userRole: user.role,
    });

    // Log password change in audit logs
    storage.addAuditLog({
      userId: user.id,
      userName: user.name,
      userRole: user.role,
      action: 'PASSWORD_UPDATED',
      entityType: 'User',
      entityId: user.id,
      details: `User successfully changed account password.`,
      ipAddress: '127.0.0.1',
    });

    playAudioEffect('success');
    setPasswordSuccess(true);
    setCurrentPassword('');
    setNewPassword('');
    setConfirmPassword('');
    setTimeout(() => setPasswordSuccess(false), 4000);
  };

  const handleExportData = () => {
    let exportData: any = {};
    if (user.role === 'student') {
      const submissions = storage.getSubmissions().filter((s) => s.studentId === user.id);
      exportData = {
        student: user.name,
        email: user.email,
        studentId: user.studentIdNumber,
        department: user.departmentName,
        exportDate: new Date().toISOString(),
        submissions,
      };
    } else if (user.role === 'faculty') {
      const courses = storage.getCourses().filter((c) => c.facultyId === user.id);
      const assignments = storage.getAssignments().filter((a) => a.facultyId === user.id);
      exportData = {
        faculty: user.name,
        email: user.email,
        employeeId: user.employeeIdNumber,
        courses,
        assignments,
        exportDate: new Date().toISOString(),
      };
    } else {
      exportData = {
        admin: user.name,
        stats: storage.getSystemStats(),
        exportDate: new Date().toISOString(),
      };
    }

    const blob = new Blob([JSON.stringify(exportData, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Scholaris_${user.role}_export_${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    playAudioEffect('success');
  };

  return (
    <div id="settings-view" className="space-y-6 max-w-5xl mx-auto">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white flex items-center gap-2.5">
            <SettingsIcon className="w-6 h-6 text-blue-600 dark:text-blue-400" />
            System & Account Settings
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Manage your interface appearance, notification dispatching preferences, security credentials, and academic data.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left 2 Cols: Preferences & Security */}
        <div className="lg:col-span-2 space-y-6">
          {/* Appearance Settings */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 shadow-xs">
            <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2 mb-1">
              <Sun className="w-4 h-4 text-blue-600 dark:text-blue-400" />
              Appearance & Theme
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mb-4">
              Select visual presentation styles optimized for academic work.
            </p>

            <div className="space-y-3">
              {/* Dark Mode Switch */}
              <div className="flex items-center justify-between p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-800">
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-xl bg-blue-100 dark:bg-blue-950 text-blue-600 dark:text-blue-400 flex items-center justify-center shadow-xs">
                    {isDark ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
                  </div>
                  <div>
                    <p className="text-xs font-bold text-slate-900 dark:text-white">Dark Mode</p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Enable high-contrast dark theme for low-light study sessions
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  id="toggle-dark-mode-btn"
                  role="switch"
                  aria-checked={isDark}
                  onClick={() => handleToggleDark(!isDark)}
                  className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none focus:ring-2 focus:ring-blue-500 ${
                    isDark ? 'bg-blue-600' : 'bg-slate-300 dark:bg-slate-700'
                  }`}
                >
                  <span
                    className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out ${
                      isDark ? 'translate-x-5' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>
            </div>
          </div>

          {/* Notification Preferences */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 shadow-xs">
            <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2 mb-1">
              <Bell className="w-4 h-4 text-blue-600 dark:text-blue-400" />
              Notification Dispatch Preferences
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mb-4">
              Configure automated alerts, reminders, and audio feedback signals.
            </p>

            <div className="space-y-3">
              {/* Email Notifications */}
              <div className="flex items-center justify-between p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-800">
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-xl bg-emerald-100 dark:bg-emerald-950 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shadow-xs">
                    <Mail className="w-4 h-4" />
                  </div>
                  <div>
                    <p className="text-xs font-bold text-slate-900 dark:text-white">Email Notifications</p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Receive critical assignment alerts and receipts at <strong className="text-slate-700 dark:text-slate-300">{user.email}</strong>
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  id="toggle-email-alerts-btn"
                  role="switch"
                  aria-checked={emailAlerts}
                  onClick={() => handleToggleEmail(!emailAlerts)}
                  className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none focus:ring-2 focus:ring-emerald-500 ${
                    emailAlerts ? 'bg-emerald-600' : 'bg-slate-300 dark:bg-slate-700'
                  }`}
                >
                  <span
                    className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out ${
                      emailAlerts ? 'translate-x-5' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>

              {/* 12-Hour / 24-Hour Deadline Reminders */}
              <div className="flex items-center justify-between p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-800">
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-xl bg-amber-100 dark:bg-amber-950 text-amber-600 dark:text-amber-400 flex items-center justify-center shadow-xs">
                    <Clock className="w-4 h-4" />
                  </div>
                  <div>
                    <p className="text-xs font-bold text-slate-900 dark:text-white">12-Hour Urgent Deadline Reminders</p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      High-priority notifications and countdown warnings when assignment deadlines are approaching
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  id="toggle-deadline-reminders-btn"
                  role="switch"
                  aria-checked={deadlineReminders}
                  onClick={() => handleToggleDeadline(!deadlineReminders)}
                  className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none focus:ring-2 focus:ring-amber-500 ${
                    deadlineReminders ? 'bg-amber-600' : 'bg-slate-300 dark:bg-slate-700'
                  }`}
                >
                  <span
                    className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out ${
                      deadlineReminders ? 'translate-x-5' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>

              {/* Grade & Rubric Evaluation Alerts */}
              <div className="flex items-center justify-between p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-800">
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-xl bg-purple-100 dark:bg-purple-950 text-purple-600 dark:text-purple-400 flex items-center justify-center shadow-xs">
                    <Award className="w-4 h-4" />
                  </div>
                  <div>
                    <p className="text-xs font-bold text-slate-900 dark:text-white">Grade & Rubric Evaluation Alerts</p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Immediate notification when faculty publishes grades, marks breakdown, or feedback
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  id="toggle-grade-alerts-btn"
                  role="switch"
                  aria-checked={gradeAlerts}
                  onClick={() => handleToggleGrade(!gradeAlerts)}
                  className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none focus:ring-2 focus:ring-purple-500 ${
                    gradeAlerts ? 'bg-purple-600' : 'bg-slate-300 dark:bg-slate-700'
                  }`}
                >
                  <span
                    className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out ${
                      gradeAlerts ? 'translate-x-5' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>

              {/* Interactive Audio Signals */}
              <div className="flex items-center justify-between p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-800">
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-xl bg-blue-100 dark:bg-blue-950 text-blue-600 dark:text-blue-400 flex items-center justify-center shadow-xs">
                    <Volume2 className="w-4 h-4" />
                  </div>
                  <div>
                    <p className="text-xs font-bold text-slate-900 dark:text-white">Interactive Audio Signals</p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Play acoustic confirmation chimes on successful submission and critical events
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  id="toggle-sound-effects-btn"
                  role="switch"
                  aria-checked={soundEffects}
                  onClick={() => handleToggleAudio(!soundEffects)}
                  className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none focus:ring-2 focus:ring-blue-500 ${
                    soundEffects ? 'bg-blue-600' : 'bg-slate-300 dark:bg-slate-700'
                  }`}
                >
                  <span
                    className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out ${
                      soundEffects ? 'translate-x-5' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>
            </div>
          </div>

          {/* Unified Two-Step Verification (2FA) Card */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 shadow-xs">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2 mb-1">
                  <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                  Two-Step Verification (2FA)
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Require a 6-digit security code at sign-in to keep your {user.role === 'admin' ? 'Admin' : user.role === 'faculty' ? 'Faculty' : 'Student'} account safe.
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={twoFactorEnabled}
                disabled={isSavingTwoFactor}
                onClick={() => {
                  const next = !twoFactorEnabled;
                  let safeMethod = twoFactorMethod;
                  if (next && activeTwoFactorChannels.includes('telegram') && !user.telegramChatId) {
                    safeMethod = 'email';
                    setTwoFactorMethod('email');
                  }
                  setTwoFactorEnabled(next);
                  void saveTwoFactorSettings(next, safeMethod);
                }}
                className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 focus:outline-none disabled:opacity-60 ${
                  twoFactorEnabled ? 'bg-emerald-600' : 'bg-slate-300 dark:bg-slate-700'
                }`}
                title={twoFactorEnabled ? 'Turn OFF Two-Step Verification' : 'Turn ON Two-Step Verification'}
              >
                <span
                  className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-xs transition duration-200 ${
                    twoFactorEnabled ? 'translate-x-5' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>

            <div className="mt-4 pt-4 border-t border-slate-100 dark:border-slate-800/80 space-y-3">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-slate-700 dark:text-slate-300">
                  Status:{' '}
                  <span className={twoFactorEnabled ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-500 dark:text-slate-400'}>
                    {twoFactorEnabled ? 'ON (Protected)' : 'OFF (Direct Login)'}
                  </span>
                </span>
                {isSavingTwoFactor && (
                  <span className="inline-flex items-center gap-1 text-blue-600 dark:text-blue-400 font-medium">
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    Saving...
                  </span>
                )}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                  Verification Channels (1-Click Activate: Email, Telegram, or Both)
                </p>
                {twoFactorEnabled && (
                  <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-blue-100 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300">
                    Active: {formatMethodSummary(twoFactorMethod)}
                  </span>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {/* 1. Email OTP */}
                <button
                  type="button"
                  disabled={isSavingTwoFactor}
                  onClick={() => handleToggleChannel('email')}
                  className={`text-left p-3 rounded-xl border transition-all cursor-pointer ${
                    twoFactorEnabled && activeTwoFactorChannels.includes('email')
                      ? 'border-blue-500 bg-blue-50/70 dark:bg-blue-950/30 ring-1 ring-blue-500/30'
                      : 'border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/40 hover:border-slate-300 dark:hover:border-slate-700'
                  }`}
                >
                  <div className="flex items-center justify-between mb-1">
                    <span className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-900 dark:text-white">
                      <Mail className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                      Email OTP
                    </span>
                    {twoFactorEnabled && activeTwoFactorChannels.includes('email') && (
                      <CheckCircle2 className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
                    )}
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                    {user.email}
                  </p>
                  <p className="text-[10px] font-semibold mt-1 text-blue-600 dark:text-blue-400">
                    {twoFactorEnabled && activeTwoFactorChannels.includes('email')
                      ? 'Enabled (Click to turn off)'
                      : '1-Click to Enable Email 2FA'}
                  </p>
                </button>

                {/* 2. Telegram OTP */}
                <div
                  className={`p-3 rounded-xl border transition-all ${
                    twoFactorEnabled && activeTwoFactorChannels.includes('telegram') && user.telegramChatId
                      ? 'border-sky-500 bg-sky-50/70 dark:bg-sky-950/30 ring-1 ring-sky-500/30'
                      : 'border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/40'
                  }`}
                >
                  <button
                    type="button"
                    disabled={isSavingTwoFactor || isCheckingTg}
                    onClick={() => handleToggleChannel('telegram')}
                    className="w-full text-left cursor-pointer"
                  >
                    <div className="flex items-center justify-between mb-1">
                      <span className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-900 dark:text-white">
                        <Send className="w-3.5 h-3.5 text-sky-500" />
                        Telegram OTP
                      </span>
                      {twoFactorEnabled && activeTwoFactorChannels.includes('telegram') && user.telegramChatId && (
                        <CheckCircle2 className="w-4 h-4 text-sky-600 dark:text-sky-400 shrink-0" />
                      )}
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                      {user.telegramChatId
                        ? `Connected: @${user.telegramUsername || 'Telegram'}`
                        : 'Free unlimited Telegram Bot'}
                    </p>
                  </button>

                  <div className="mt-1.5 flex items-center justify-between gap-2">
                    {!user.telegramChatId ? (
                      <button
                        type="button"
                        disabled={isCheckingTg}
                        onClick={() => void handleStartTelegramConnect()}
                        className="inline-flex items-center gap-1 text-[11px] font-bold text-sky-600 dark:text-sky-400 hover:underline cursor-pointer"
                      >
                        <ExternalLink className="w-3 h-3" />
                        {isCheckingTg ? 'Opening Bot...' : 'Connect & Enable Telegram'}
                      </button>
                    ) : (
                      <>
                        <span className="text-[10px] font-semibold text-sky-600 dark:text-sky-400">
                          {twoFactorEnabled && activeTwoFactorChannels.includes('telegram')
                            ? 'Enabled'
                            : 'Connected (Click above to enable)'}
                        </span>
                        <button
                          type="button"
                          onClick={async () => {
                            const res = await disconnectTelegramAccount();
                            if (res.success) {
                              setTwoFactorMethod(res.twoFactorMethod || 'email');
                              setTwoFactorFeedback({
                                type: 'success',
                                message: 'Telegram disconnected from Two-Step Verification.',
                              });
                            }
                          }}
                          className="inline-flex items-center gap-1 text-[10px] font-semibold text-rose-600 dark:text-rose-400 hover:underline cursor-pointer"
                        >
                          <Unlink className="w-3 h-3" />
                          Disconnect
                        </button>
                      </>
                    )}
                  </div>
                </div>
              </div>

              {/* Telegram Pending Link Verification Banner */}
              {tgLinkState && !user.telegramChatId && (
                <div className="p-3 rounded-xl bg-sky-50 dark:bg-sky-950/40 border border-sky-200 dark:border-sky-800/70 space-y-2">
                  <p className="text-xs font-bold text-sky-900 dark:text-sky-200">
                    Tap &ldquo;Start&rdquo; in Telegram Bot (@{tgLinkState.botUsername || 'ScholarisBot'})
                  </p>
                  <p className="text-[11px] text-sky-800/90 dark:text-sky-300/90">
                    After pressing <strong>Start</strong> inside Telegram, it will automatically connect and turn ON Telegram 2FA in a moment—or tap Verify Now.
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <a
                      href={tgLinkState.deepLink}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={(e) => {
                        if (isNativeMobileApp()) {
                          e.preventDefault();
                          void openExternalUrl(tgLinkState.deepLink);
                        }
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-xs font-semibold"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      Open Telegram Bot
                    </a>
                    <button
                      type="button"
                      disabled={isCheckingTg}
                      onClick={() => void handleManualVerifyTelegram()}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-sky-300 dark:border-sky-700 bg-white dark:bg-slate-900 text-sky-700 dark:text-sky-300 text-xs font-semibold cursor-pointer"
                    >
                      {isCheckingTg ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <CheckCircle2 className="w-3.5 h-3.5" />}
                      Verify Now
                    </button>
                  </div>
                </div>
              )}

              {twoFactorFeedback && (
                <div
                  className={`p-2.5 rounded-xl text-xs flex items-center gap-2 ${
                    twoFactorFeedback.type === 'success'
                      ? 'bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/60 text-emerald-700 dark:text-emerald-300'
                      : 'bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800/60 text-rose-700 dark:text-rose-300'
                  }`}
                >
                  {twoFactorFeedback.type === 'success' ? (
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                  ) : (
                    <AlertCircle className="w-4 h-4 shrink-0" />
                  )}
                  <span>{twoFactorFeedback.message}</span>
                </div>
              )}
            </div>
          </div>

          {/* Password Change Form */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 shadow-xs">
            <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2 mb-1">
              <Lock className="w-4 h-4 text-blue-600 dark:text-blue-400" />
              Security & Password
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mb-4">
              Update institutional portal login password.
            </p>

            {passwordSuccess && (
              <div className="mb-4 p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/70 text-emerald-700 dark:text-emerald-300 text-xs flex items-center gap-2 border border-emerald-200 dark:border-emerald-800">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                Password has been updated successfully.
              </div>
            )}

            {passwordError && (
              <div className="mb-4 p-3 rounded-xl bg-rose-50 dark:bg-rose-950/70 text-rose-700 dark:text-rose-300 text-xs flex items-center gap-2 border border-rose-200 dark:border-rose-800">
                <AlertCircle className="w-4 h-4 shrink-0" />
                {passwordError}
              </div>
            )}

            <form onSubmit={handlePasswordChange} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Current Password
                </label>
                <div className="relative">
                  <input
                    id="settings-current-pwd"
                    name="currentPassword"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                    placeholder="Enter current password"
                    className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500 pr-10"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                  >
                    {showPassword ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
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
                        setConfirmPassword(generated);
                        setShowPassword(true);
                        try {
                          void navigator.clipboard?.writeText(generated);
                        } catch {}
                        showToast({
                          type: 'info',
                          title: 'Strong Password Generated',
                          message: 'Generated a 15-character strong password and copied it to clipboard.',
                        });
                      }}
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
                    >
                      <Sparkles className="w-3 h-3" />
                      Auto-Generate
                    </button>
                  </div>
                  <input
                    id="settings-new-pwd"
                    name="newPassword"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="new-password"
                    {...({
                      passwordrules: 'minlength: 12; required: lower; required: upper; required: digit; required: special;',
                    } as any)}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="At least 6 characters"
                    className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Confirm New Password
                  </label>
                  <input
                    id="settings-confirm-pwd"
                    name="confirmPassword"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="new-password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Re-type new password"
                    className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
                {user.role !== 'admin' ? (
                  <button
                    type="button"
                    id="settings-forgot-password-btn"
                    onClick={() => setForgotPasswordOpen(true)}
                    className="text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
                  >
                    Forgot Password? Reset via Email Code
                  </button>
                ) : (
                  <span />
                )}
                <button
                  id="update-password-submit-btn"
                  type="submit"
                  className="px-4 py-2 rounded-xl text-xs font-semibold bg-slate-900 dark:bg-white text-white dark:text-slate-900 hover:bg-slate-800 dark:hover:bg-slate-100 transition-colors shadow-xs cursor-pointer"
                >
                  Update Password
                </button>
              </div>
            </form>
          </div>
        </div>

        {/* Right 1 Col: Session & Data Export */}
        <div className="space-y-6">
          {/* Active Session Card */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 shadow-xs">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-3 flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 text-emerald-500" />
              Session Integrity
            </h3>

            <div className="space-y-3 text-xs">
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-800">
                <div className="flex items-center justify-between mb-1">
                  <span className="font-semibold text-slate-900 dark:text-white">Current Session</span>
                  <span className="px-2 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-400 font-bold text-[10px]">
                    Active
                  </span>
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Chrome on Linux (Local Container Sandbox)
                </p>
                <p className="text-[10px] text-slate-400 mt-1">IP: 127.0.0.1 • TLS 1.3 Verified</p>
              </div>

              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-800">
                <p className="font-semibold text-slate-900 dark:text-white mb-0.5">Role Privileges</p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 capitalize">
                  {user.role} ({user.departmentName || 'General Campus'})
                </p>
              </div>
            </div>
          </div>

          {/* Data Export Card */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 shadow-xs">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-2 flex items-center gap-1.5">
              <Download className="w-4 h-4 text-blue-500" />
              Academic Data Export
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mb-4 leading-relaxed">
              Export your submissions history, course registrations, and receipt ledger in structured JSON format.
            </p>

            <button
              id="export-data-json-btn"
              onClick={handleExportData}
              className="w-full py-2.5 px-3 rounded-xl text-xs font-semibold bg-blue-50 dark:bg-blue-950/80 text-blue-700 dark:text-blue-300 hover:bg-blue-100 dark:hover:bg-blue-900 border border-blue-200 dark:border-blue-900 transition-colors flex items-center justify-center gap-2 cursor-pointer"
            >
              <FileSpreadsheet className="w-4 h-4" />
              Download My Academic Ledger
            </button>
          </div>

          {/* Privacy & Account Deletion (Students & Faculty only — requires Admin approval; hidden for Admin) */}
          {user.role !== 'admin' && (
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-red-200 dark:border-red-900/50 p-5 shadow-xs space-y-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-red-600 dark:text-red-400 flex items-center gap-1.5">
              <Trash2 className="w-4 h-4 text-red-500" />
              Data Privacy & Account Erasure
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
              Account deletion requires Administrator approval. Submit a request first; once approved by the Admin, you can permanently erase your account.
            </p>

            {deleteError && (
              <div className="p-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800 text-[11px] text-rose-700 dark:text-rose-300 flex items-start gap-1.5">
                <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                <span>{deleteError}</span>
              </div>
            )}

            {deletionRequest?.status === 'pending' && (
              <div className="p-3.5 rounded-xl bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800 space-y-2">
                <p className="text-xs font-bold text-amber-800 dark:text-amber-300">
                  Pending Administrator Approval
                </p>
                <p className="text-[11px] text-amber-700 dark:text-amber-400 leading-relaxed">
                  Your deletion request has been sent to the Admin. You can delete your account once Admin accepts it.
                </p>
                <button
                  type="button"
                  onClick={loadDeletionRequestStatus}
                  disabled={isLoadingReq}
                  className="text-[11px] font-semibold text-amber-800 dark:text-amber-300 underline cursor-pointer"
                >
                  {isLoadingReq ? 'Checking...' : 'Refresh Approval Status'}
                </button>
              </div>
            )}

            {deletionRequest?.status === 'rejected' && (
              <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-[11px] text-rose-700 dark:text-rose-300">
                Your previous deletion request was declined by {deletionRequest.reviewedByName || 'Administrator'}. You may submit a new request below.
              </div>
            )}

            {deletionRequest?.status === 'approved' && (
              <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 text-[11px] text-emerald-700 dark:text-emerald-300 font-medium">
                Approved by {deletionRequest.reviewedByName || 'Administrator'}. You can now permanently delete your account.
              </div>
            )}

            {deletionRequest?.status !== 'pending' && deletionRequest?.status !== 'approved' ? (
              <div className="space-y-2.5">
                <input
                  type="text"
                  value={deletionReason}
                  onChange={(e) => setDeletionReason(e.target.value)}
                  placeholder="Optional reason for account deletion..."
                  className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
                />
                <button
                  id="request-delete-account-btn"
                  type="button"
                  disabled={isDeleting}
                  onClick={async () => {
                    setDeleteError(null);
                    setIsDeleting(true);
                    const res = await createAccountDeletionRequest({
                      userId: user.id,
                      userName: user.name,
                      userEmail: user.email,
                      userRole: user.role,
                      studentIdNumber: user.studentIdNumber || user.employeeIdNumber,
                      reason: deletionReason.trim(),
                    });
                    setIsDeleting(false);
                    if (res.success && res.request) {
                      setDeletionRequest(res.request);
                      storage
                        .getUsers(user)
                        .filter((u) => u.role === 'admin')
                        .forEach((adminUser) => {
                          storage.addNotification({
                            userId: adminUser.id,
                            title: `Account Deletion Request (${user.role === 'faculty' ? 'Faculty' : 'Student'})`,
                            message: `${user.name} (${user.email}) requested to delete their account.`,
                            type: 'system',
                            actionTab: 'users',
                          });
                        });
                      showToast({
                        type: 'info',
                        title: 'Deletion Request Sent',
                        message: 'Admin has been notified. You can delete your account once approved.',
                      });
                    } else {
                      setDeleteError(res.error || 'Unable to send deletion request.');
                    }
                  }}
                  className="w-full py-2.5 px-3 rounded-xl text-xs font-semibold bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 hover:bg-amber-100 dark:hover:bg-amber-900 border border-amber-200 dark:border-amber-800 transition-colors flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                  {isDeleting ? 'Sending Request...' : 'Request Admin Approval to Delete'}
                </button>
              </div>
            ) : deletionRequest?.status === 'approved' && !showDeleteConfirm ? (
              <button
                id="delete-account-trigger-btn"
                onClick={() => setShowDeleteConfirm(true)}
                className="w-full py-2.5 px-3 rounded-xl text-xs font-semibold bg-red-50 dark:bg-red-950/50 text-red-700 dark:text-red-300 hover:bg-red-100 dark:hover:bg-red-900 border border-red-200 dark:border-red-900 transition-colors flex items-center justify-center gap-2 cursor-pointer"
              >
                <Trash2 className="w-4 h-4" />
                Delete My Account & Personal Data
              </button>
            ) : deletionRequest?.status === 'approved' && showDeleteConfirm ? (
              <div className="p-3.5 rounded-xl bg-red-50 dark:bg-red-950/80 border border-red-200 dark:border-red-800 space-y-3">
                <p className="text-xs font-bold text-red-900 dark:text-red-200">
                  Are you absolutely certain?
                </p>
                <p className="text-[11px] text-red-700 dark:text-red-300 leading-relaxed">
                  This action is permanent. Your account will be deleted from the database, enrollments removed, and confirmation sent to your email.
                </p>
                <div className="flex gap-2">
                  <button
                    id="confirm-delete-account-btn"
                    disabled={isDeleting}
                    onClick={async () => {
                      setDeleteError(null);
                      setIsDeleting(true);
                      const res = await deleteAccount();
                      if (!res.success) {
                        setIsDeleting(false);
                        setDeleteError(res.message || 'Failed to delete account.');
                      }
                    }}
                    className="flex-1 py-2 px-3 rounded-lg text-xs font-bold bg-red-600 hover:bg-red-700 text-white transition-colors disabled:opacity-50 cursor-pointer"
                  >
                    {isDeleting ? 'Erasing Data...' : 'Yes, Permanently Delete'}
                  </button>
                  <button
                    id="cancel-delete-account-btn"
                    disabled={isDeleting}
                    onClick={() => setShowDeleteConfirm(false)}
                    className="py-2 px-3 rounded-lg text-xs font-semibold bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            ) : null}
          </div>
          )}
        </div>
      </div>

      {user.role !== 'admin' && (
        <ForgotPasswordModal
          isOpen={forgotPasswordOpen}
          onClose={() => setForgotPasswordOpen(false)}
        />
      )}
    </div>
  );
};
