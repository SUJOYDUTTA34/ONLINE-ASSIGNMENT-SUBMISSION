import React, { useRef, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { useAuth } from '../../context/AuthContext';
import { useNotifications } from '../../context/NotificationContext';
import { storage } from '../../services/storage';
import { getApiUrl } from '../../services/dbSync';
import { isNativeMobileApp, openExternalUrl } from '../../lib/mobile';
import {
  formatInquiry,
  INQUIRY_CATEGORIES as CATEGORIES,
  INQUIRY_RECIPIENT as RECIPIENT,
  URGENCY_LEVELS,
} from '../../lib/inquiry';
import {
  Mail,
  Building2,
  Clock,
  Send,
  CheckCircle2,
  AlertCircle,
  ShieldAlert,
  Copy,
  ExternalLink,
  RotateCcw,
  Sparkles,
  MessageSquare,
} from 'lucide-react';

interface ContactAuthorityViewProps {
  isEmbeddedInLanding?: boolean;
}

const MAILTO_CC = 'sujoyjoy9@gmail.com';

export const ContactAuthorityView: React.FC<ContactAuthorityViewProps> = ({
  isEmbeddedInLanding = false,
}) => {
  const { user } = useAuth();
  const { showToast } = useNotifications();

  const [fullName, setFullName] = useState(user?.name || '');
  const [email, setEmail] = useState(user?.email || '');
  const [studentId, setStudentId] = useState(user?.studentIdNumber || '');
  const [category, setCategory] = useState(CATEGORIES[0]);
  const [urgency, setUrgency] = useState<typeof URGENCY_LEVELS[number]>('Standard');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const sending = useRef(false);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState('');
  const [copiedEmail, setCopiedEmail] = useState<string | null>(null);

  const handleCopyEmail = (address: string) => {
    navigator.clipboard.writeText(address);
    setCopiedEmail(address);
    showToast({ message: 'Email address copied to clipboard', type: 'info' });
    setTimeout(() => setCopiedEmail(null), 2500);
  };

  const inquiry = { fullName, email, studentId, category, urgency, subject, message };

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (sending.current || submitted) return;

    if (![fullName, email, category, subject, message].every(value => value.trim())) {
      setError('Please fill in all fields marked *.');
      return;
    }
    if (!e.currentTarget.reportValidity()) return;

    sending.current = true;
    setIsSubmitting(true);
    setError('');
    try {
      const response = await fetch(getApiUrl('/api/email/inquiry'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        signal: AbortSignal.timeout(30000),
        body: JSON.stringify({ ...inquiry, studentId: studentId.trim() }),
      });
      const result = await response.json();
      if (response.status === 503 && result?.code === 'EMAIL_NOT_CONFIGURED') {
        setError('Website sending is not configured yet. Use Direct Mailto to open an email draft.');
        return;
      }
      if (!response.ok || result?.success !== true || result?.sent !== true) {
        throw new Error('Unconfirmed submission');
      }
    } catch {
      setError('We could not confirm your submission. Your entries are still here. Try again or use Direct Mailto.');
      return;
    } finally {
      sending.current = false;
      setIsSubmitting(false);
    }

    setSubmitted(true);
    if (user) {
      storage.addNotification({
        userId: user.id,
        title: 'Inquiry submitted',
        message: 'The mail service accepted your message for ' + RECIPIENT + '.',
        type: 'system',
      });
    }
  };

  const handleResetForm = () => {
    setSubmitted(false);
    setError('');
    if (!user) {
      setFullName('');
      setEmail('');
      setStudentId('');
    }
    setSubject('');
    setMessage('');
    setCategory(CATEGORIES[0]);
    setUrgency('Standard');
  };

  const { subject: draftSubject, text: draftBody } = formatInquiry(inquiry);
  const mailtoLink = `mailto:${RECIPIENT}?cc=${encodeURIComponent(MAILTO_CC)}&subject=${encodeURIComponent(draftSubject)}&body=${encodeURIComponent(draftBody)}`;

  return (
    <div
      id="contact-authority-section"
      className={isEmbeddedInLanding ? 'w-full' : 'max-w-6xl mx-auto space-y-6 pb-8'}
    >
      {/* Title Header */}
      {!isEmbeddedInLanding && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-2 border-b border-slate-200/80 dark:border-slate-800">
          <div>
            <div className="flex items-center gap-2">
              <ShieldAlert className="w-5 h-5 text-blue-600 dark:text-blue-400" />
              <h1 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white tracking-tight">
                Direct Authority Communication Hub
              </h1>
            </div>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
              Official escalation channel to the Institutional Registrar & Academic Grievance Cell
            </p>
          </div>
          <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-blue-50 dark:bg-blue-950/50 border border-blue-200 dark:border-blue-800/80 text-xs font-semibold text-blue-700 dark:text-blue-300">
            <Mail className="w-3.5 h-3.5" />
            Contact Authority
          </div>
        </div>
      )}

      {/* Main Grid: Left Authority Credentials & Right Contact Form */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left Column: Official Administrative Info (5 cols) */}
        <div className="lg:col-span-5 space-y-5">
          {/* Authority Information Card */}
          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-6 shadow-xs space-y-5">
            <div className="flex items-start gap-3 pb-4 border-b border-slate-100 dark:border-slate-800">
              <div className="w-10 h-10 rounded-xl bg-blue-600 text-white flex items-center justify-center shrink-0 shadow-sm">
                <Building2 className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  Office of the Registrar
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Institutional Grievance Redressal & Academic Governance
                </p>
              </div>
            </div>

            {/* Direct Email Addresses */}
            <div className="space-y-3">
              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                Official Email Addresses
              </p>

              {/* Primary Registrar Email */}
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700/70 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <Mail className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-slate-800 dark:text-slate-200 truncate font-mono">
                      {RECIPIENT}
                    </p>
                    <p className="text-[10px] text-slate-400">Primary Office of Academic Records</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => handleCopyEmail(RECIPIENT)}
                  className="p-1.5 rounded-lg hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 transition-colors cursor-pointer"
                  title="Copy email"
                >
                  {copiedEmail === RECIPIENT ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                  ) : (
                    <Copy className="w-4 h-4" />
                  )}
                </button>
              </div>

              {/* Grievance Cell Email */}
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700/70 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <ShieldAlert className="w-4 h-4 text-purple-600 dark:text-purple-400 shrink-0" />
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-slate-800 dark:text-slate-200 truncate font-mono">
                      {MAILTO_CC}
                    </p>
                    <p className="text-[10px] text-slate-400">Confidential Redressal & Disputes</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => handleCopyEmail(MAILTO_CC)}
                  className="p-1.5 rounded-lg hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 transition-colors cursor-pointer"
                  title="Copy email"
                >
                  {copiedEmail === MAILTO_CC ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                  ) : (
                    <Copy className="w-4 h-4" />
                  )}
                </button>
              </div>
            </div>

            {/* Operating Hours & Physical Address */}
            <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-2.5 text-xs text-slate-600 dark:text-slate-300">
              <div className="flex items-center gap-2">
                <Clock className="w-4 h-4 text-slate-400 shrink-0" />
                <span>Monday to Friday, 9:00 AM to 5:00 PM EST</span>
              </div>
              <div className="flex items-start gap-2">
                <Building2 className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
                <span className="leading-snug">Raja Bazar Main Road, Midnapore, Paschim Medinipur, West Bengal 721101</span>
              </div>
              <div className="flex items-center justify-between gap-2 pt-1 border-t border-slate-100 dark:border-slate-800/60">
                <span className="text-slate-500 dark:text-slate-400 text-xs">Direct Support:</span>
                <a
                  href="https://wa.me/918348227487"
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={(e) => {
                    if (isNativeMobileApp()) {
                      e.preventDefault();
                      void openExternalUrl('https://wa.me/918348227487');
                    }
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-xs transition-colors shadow-xs cursor-pointer"
                >
                  <MessageSquare className="w-3.5 h-3.5" />
                  <span>Chat on WhatsApp</span>
                  <ExternalLink className="w-3 h-3 opacity-80" />
                </a>
              </div>
            </div>
          </div>

          {/* Guidelines Banner */}
          <div className="rounded-2xl bg-gradient-to-br from-blue-900 to-indigo-950 text-white p-5 space-y-2.5 shadow-sm">
            <div className="flex items-center gap-2 text-xs font-bold text-blue-200">
              <Sparkles className="w-4 h-4 text-amber-400" />
              Before you send
            </div>
            <p className="text-xs text-blue-100 leading-relaxed">
              Include the course code and any relevant assignment receipt identifiers. Direct Mailto opens a draft in your email app.
            </p>
          </div>
        </div>

        {/* Right Column: Interactive Form (7 cols) */}
        <div className="lg:col-span-7">
          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-6 shadow-xs">
            <AnimatePresence mode="wait">
              {submitted ? (
                /* Confirmed submission */
                <motion.div
                  key="success"
                  role="status"
                  initial={{ opacity: 0, scale: 0.96 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.96 }}
                  transition={{ duration: 0.3 }}
                  className="py-6 text-center space-y-5"
                >
                  <div className="w-14 h-14 rounded-full bg-emerald-100 dark:bg-emerald-950/70 border border-emerald-300 dark:border-emerald-800 text-emerald-600 dark:text-emerald-400 mx-auto flex items-center justify-center shadow-xs">
                    <CheckCircle2 className="w-7 h-7" />
                  </div>

                  <div>
                    <h3 className="text-lg font-bold text-slate-900 dark:text-white">
                      Inquiry submitted
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 max-w-md mx-auto">
                      The mail service accepted your message for {RECIPIENT}.
                    </p>
                  </div>

                  {/* Submission summary */}
                  <div className="max-w-sm mx-auto p-4 rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700">
                    <p className="text-[11px] uppercase tracking-wider text-slate-400 font-bold mb-1">
                      Subject / Course Code
                    </p>
                    <p className="text-sm font-bold text-blue-600 dark:text-blue-400 break-words">
                      {subject}
                    </p>
                    <p className="text-[10px] text-slate-500 dark:text-slate-400 mt-1">
                      {category} &middot; {urgency}
                    </p>
                  </div>

                  {/* Actions */}
                  <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
                    <a
                      href={mailtoLink}
                      className="px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold flex items-center gap-2 shadow-xs transition-colors cursor-pointer"
                    >
                      <ExternalLink className="w-4 h-4" />
                      Open in External Email Client
                    </a>
                    <button
                      type="button"
                      onClick={handleResetForm}
                      className="px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 text-xs font-semibold flex items-center gap-2 transition-colors cursor-pointer"
                    >
                      <RotateCcw className="w-4 h-4" />
                      Send Another Message
                    </button>
                  </div>
                </motion.div>
              ) : (
                /* Contact Form */
                <motion.form
                  key="form"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  onSubmit={handleSubmit}
                  className="space-y-4"
                >
                  <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                      Submit Direct Inquiry or Formal Grievance
                    </h3>
                    <span className="text-[11px] text-slate-400 font-medium">Fields marked * are required</span>
                  </div>

                  {/* Row 1: Name and Email */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label htmlFor="inquiry-fullName" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                        Full Name *
                      </label>
                      <input
                        type="text"
                        required
                        id="inquiry-fullName"
                        maxLength={200}
                        disabled={isSubmitting}
                        value={fullName}
                        onChange={(e) => setFullName(e.target.value)}
                        placeholder="e.g. Sujoy Dutta"
                        className="w-full px-3 py-2 rounded-xl text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-hidden focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all"
                      />
                    </div>

                    <div>
                      <label htmlFor="inquiry-email" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                        Email address *
                      </label>
                      <input
                        type="email"
                        pattern={String.raw`[^\s@]+@[^\s@]+\.[^\s@]+`}
                        title="Enter an email address such as name@example.com"
                        required
                        id="inquiry-email"
                        maxLength={254}
                        disabled={isSubmitting}
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="e.g. student@scholaris.edu"
                        className="w-full px-3 py-2 rounded-xl text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-hidden focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all"
                      />
                    </div>
                  </div>

                  {/* Row 2: Student ID and Category */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label htmlFor="inquiry-studentId" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                        Student ID / Affiliation Code
                      </label>
                      <input
                        type="text"
                        id="inquiry-studentId"
                        maxLength={200}
                        disabled={isSubmitting}
                        value={studentId}
                        onChange={(e) => setStudentId(e.target.value)}
                        placeholder="e.g. CS-2024-001"
                        className="w-full px-3 py-2 rounded-xl text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-hidden focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all font-mono"
                      />
                    </div>

                    <div>
                      <label htmlFor="inquiry-category" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                        Inquiry Category *
                      </label>
                      <select
                        required
                        id="inquiry-category"
                        disabled={isSubmitting}
                        value={category}
                        onChange={(e) => setCategory(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-hidden focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all cursor-pointer"
                      >
                        {CATEGORIES.map((cat) => (
                          <option key={cat} value={cat}>
                            {cat}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  {/* Urgency Selector */}
                  <div>
                    <span id="urgency-level-label" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      Urgency Level
                    </span>
                    <div
                      role="radiogroup"
                      aria-labelledby="urgency-level-label"
                      className="grid grid-cols-3 p-1 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 divide-x divide-slate-200 dark:divide-slate-700"
                    >
                      {URGENCY_LEVELS.map((level) => {
                        const isSelected = urgency === level;
                        const activeStyle =
                          level === 'Critical'
                            ? 'bg-white dark:bg-rose-950/80 text-rose-700 dark:text-rose-300 shadow-xs ring-1 ring-rose-500/70'
                            : level === 'Urgent'
                            ? 'bg-white dark:bg-amber-950/80 text-amber-700 dark:text-amber-300 shadow-xs ring-1 ring-amber-500/70'
                            : 'bg-white dark:bg-slate-900 text-blue-700 dark:text-blue-300 shadow-xs ring-1 ring-blue-500/70';

                        return (
                          <div key={level} className="px-1 first:pl-0 last:pr-0">
                            <label
                              className={`relative flex items-center justify-center py-2 px-3 rounded-lg text-xs font-semibold transition-all cursor-pointer select-none focus-within:ring-2 focus-within:ring-blue-500/40 ${
                                isSubmitting ? 'opacity-60 cursor-not-allowed' : ''
                              } ${
                                isSelected
                                  ? activeStyle
                                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-white/60 dark:hover:bg-slate-700/50'
                              }`}
                            >
                              <input
                                type="radio"
                                name="urgencyLevel"
                                value={level}
                                checked={isSelected}
                                disabled={isSubmitting}
                                onChange={() => setUrgency(level)}
                                className="sr-only"
                              />
                              {level}
                            </label>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* Subject */}
                  <div>
                    <label htmlFor="inquiry-subject" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      Subject / Course Code *
                    </label>
                    <input
                      type="text"
                      required
                      id="inquiry-subject"
                      maxLength={300}
                      disabled={isSubmitting}
                      value={subject}
                      onChange={(e) => setSubject(e.target.value)}
                      placeholder="e.g. Formal Grade Appeal for Database Systems Midterm (CS-301)"
                      className="w-full px-3 py-2 rounded-xl text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-hidden focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all"
                    />
                  </div>

                  {/* Detailed Message */}
                  <div>
                    <label htmlFor="inquiry-message" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      Detailed Message / Grievance Statement *
                    </label>
                    <textarea
                      required
                      rows={4}
                      id="inquiry-message"
                      maxLength={20000}
                      disabled={isSubmitting}
                      value={message}
                      onChange={(e) => setMessage(e.target.value)}
                      placeholder="Please describe the circumstance in detail. Include any assignment titles, receipt codes, or supporting evidence..."
                      className="w-full px-3 py-2 rounded-xl text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-hidden focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all resize-y"
                    />
                  </div>

                  {error && (
                    <p role="alert" className="flex items-start gap-2 text-xs font-medium text-rose-600 dark:text-rose-400">
                      <AlertCircle className="w-4 h-4 shrink-0" />
                      {error}
                    </p>
                  )}

                  {/* Form Submission Buttons */}
                  <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-2">
                    <p className="text-[11px] text-slate-400">
                      Send to <strong className="text-slate-600 dark:text-slate-300">{RECIPIENT}</strong>
                    </p>

                    <div className="flex items-center gap-2 w-full sm:w-auto">
                      <a
                        href={mailtoLink}
                        className="flex-1 sm:flex-none px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                        title="Use your default desktop or mobile mail app"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        Direct Mailto
                      </a>

                      <button
                        type="submit"
                        disabled={isSubmitting}
                        className="flex-1 sm:flex-none px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-xs font-semibold flex items-center justify-center gap-2 shadow-xs transition-colors cursor-pointer"
                      >
                        {isSubmitting ? (
                          <>
                            <div className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                            Sending...
                          </>
                        ) : (
                          <>
                            <Send className="w-3.5 h-3.5" />
                            Send to Authority
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                </motion.form>
              )}
            </AnimatePresence>
          </div>
        </div>
      </div>
    </div>
  );
};
