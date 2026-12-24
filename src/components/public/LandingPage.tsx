import React, { useState, useMemo, useLayoutEffect, useEffect, useCallback } from 'react';
import { findResource, resourceGroups, sections } from './navigation';
import { motion, AnimatePresence } from 'motion/react';
import { useAuth } from '../../context/AuthContext';
import { storage } from '../../services/storage';
import { TextBlockAnimation } from '@/components/ui/text-block-animation';
import { InteractiveHoverButton } from '@/components/ui/interactive-hover-button';
import { ShinyButton } from '@/components/ui/shiny-button';
import { SonarGrid } from '@/components/ui/sonar-grid';
import webpageLogo from '../../assets/images/scholaris-logo.jpg';
import { ThemeToggle } from '../common/ThemeToggle';
import { ContactAuthorityView } from '../common/ContactAuthorityView';
import { AndroidDownloadLink } from '../common/AndroidDownloadLink';
import { HumanVerificationBox, HumanProofValue } from '../common/HumanVerificationBox';
import { PortalStatistics } from './PortalStatistics';
import { registerAndroidBackHandler } from '../../lib/mobile';
import {
  Course,
  PortalFeedback,
  PublicLiveActivityPayload,
  PublicSubmissionActivity,
} from '../../types';
import {
  GraduationCap,
  UploadCloud,
  Clock,
  ShieldCheck,
  CheckCircle2,
  MessageSquare,
  History,
  Bell,
  TrendingUp,
  ArrowRight,
  Sparkles,
  BookOpen,
  Award,
  Users,
  ChevronRight,
  LogIn,
  UserPlus,
  Share2,
  EllipsisVertical,
  X,
  Star,
  Send,
  RefreshCw,
  UserCheck,
  Receipt,
  Plus,
} from 'lucide-react';

const ResourcePage = React.lazy(() => import('./ResourcePage'));

interface LandingPageProps {
  onOpenLogin: () => void;
  onOpenRegister: () => void;
  onReturnToPortal?: () => void;
}

export const LandingPage: React.FC<LandingPageProps> = ({
  onOpenLogin,
  onOpenRegister,
  onReturnToPortal,
}) => {
  const { user, isAuthenticated } = useAuth();
  const resource = findResource(window.location.pathname);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const portalLabel =
    user?.role === 'admin'
      ? 'Admin Portal'
      : user?.role === 'faculty'
      ? 'Teacher Portal'
      : 'Student Portal';

  useLayoutEffect(() => {
    if (!resource) return;
    const previousTitle = document.title;
    document.title = resource.title + ' | Scholaris Academic';
    return () => { document.title = previousTitle; };
  }, [resource]);

  useLayoutEffect(() => {
    if (!mobileMenuOpen) return;
    const unregisterBack = registerAndroidBackHandler(() => {
      setMobileMenuOpen(false);
      return true;
    });
    const root = document.documentElement;
    const previousOverflow = root.style.overflowY;
    root.style.overflowY = 'hidden';
    const closeMenu = () => setMobileMenuOpen(false);
    const desktop = window.matchMedia('(min-width: 64rem)');
    desktop.addEventListener('change', closeMenu);
    window.addEventListener('pagehide', closeMenu);
    window.addEventListener('popstate', closeMenu);
    return () => {
      unregisterBack();
      root.style.overflowY = previousOverflow;
      desktop.removeEventListener('change', closeMenu);
      window.removeEventListener('pagehide', closeMenu);
      window.removeEventListener('popstate', closeMenu);
    };
  }, [mobileMenuOpen]);

  return (
    <div className="min-h-dvh bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 selection:bg-blue-600 selection:text-white pb-safe safe-inline">
      {/* Main Navbar */}
      <nav className="sticky top-0 z-40 pt-safe bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-b border-slate-200 dark:border-slate-800">
        {/* Return to Dashboard Banner if user is logged in */}
        {isAuthenticated && user && (
          <div className="bg-blue-600 text-white text-xs font-semibold py-2 px-4 shadow-md flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-emerald-300 animate-pulse" />
              <GraduationCap className="w-4 h-4" />
              <span>
                Signed in as <strong>{user.name}</strong> ({user.role.toUpperCase()})
              </span>
            </div>
            <button
              id="return-to-portal-banner-btn"
              type="button"
              onClick={onReturnToPortal}
              className="px-3 py-1 rounded-lg bg-white/20 hover:bg-white/30 text-white flex items-center gap-1 transition-all cursor-pointer"
            >
              <span>Return to {portalLabel}</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
        <div className="max-w-7xl mx-auto px-3 sm:px-6 h-16 sm:h-18 flex items-center justify-between gap-2">
          {/* Logo & Brand Identity */}
          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
            <div className="relative w-8 h-8 sm:w-10 sm:h-10 rounded-lg sm:rounded-xl overflow-hidden shadow-xs border border-slate-200/80 dark:border-slate-700 bg-white flex items-center justify-center p-0.5 group shrink-0">
              <img
                src={webpageLogo}
                alt="Scholaris Academic Crest"
                className="w-full h-full object-cover rounded-[7px] sm:rounded-[9px] transition-transform duration-300 group-hover:scale-105"
                referrerPolicy="no-referrer"
              />
              <svg className="sr-only" aria-hidden="true" viewBox="0 0 24 24">
                <title>Scholaris Academic Crest</title>
              </svg>
            </div>
            <div className="min-w-0">
              <span className="text-base sm:text-xl font-black tracking-tight text-slate-900 dark:text-white flex items-center gap-1 sm:gap-1.5 leading-none">
                Scholaris
                <span className="hidden sm:inline-block text-[10px] font-semibold px-1.5 py-0.5 rounded-full bg-blue-100 dark:bg-blue-950/80 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800 tracking-normal font-sans">
                  Academic
                </span>
              </span>
              <p className="hidden sm:block text-[11px] font-semibold text-blue-600 dark:text-blue-400 uppercase tracking-wider mt-0.5 truncate">
                Online Assignment Submission System
              </p>
            </div>
          </div>

          {/* Desktop Navigation Links */}
          <div className="hidden lg:flex items-center gap-6 xl:gap-8 text-sm font-medium text-slate-600 dark:text-slate-300">
            {sections.map(({ id, title }) => (
              <a
                key={id}
                href={`/#${id}`}
                className={`hover:text-blue-600 dark:hover:text-blue-400 transition-colors whitespace-nowrap ${id === 'contact-authority' ? 'font-semibold text-blue-600 dark:text-blue-400' : ''}`}
              >
                {title}
              </a>
            ))}
          </div>

          {/* Action Buttons & Mobile Menu Toggle */}
          <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
            <ThemeToggle
              id="landing-navbar-theme-toggle"
              variant="button"
              className="h-8 w-8 sm:h-9 sm:w-9"
            />
            {isAuthenticated && user ? (
              <ShinyButton
                id="landing-return-portal-nav-btn"
                type="button"
                variant="primary"
                size="compact"
                onClick={onReturnToPortal}
                icon={<ArrowRight className="w-3.5 h-3.5" />}
                className="hidden sm:inline-flex px-2.5 sm:px-4 py-1.5 sm:py-2 text-xs whitespace-nowrap"
              >
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                  <span className="hidden sm:inline">{user.name.split(' ')[0]} ·</span>
                  <span>{portalLabel}</span>
                </span>
              </ShinyButton>
            ) : (
              <>
                <ShinyButton
                  id="landing-login-btn"
                  type="button"
                  variant="outline"
                  size="compact"
                  onClick={() => { setMobileMenuOpen(false); onOpenLogin(); }}
                  icon={<LogIn className="w-3.5 h-3.5" />}
                  className="inline-flex px-2.5 sm:px-4 py-1.5 sm:py-2 text-[11px] sm:text-xs whitespace-nowrap"
                >
                  Sign In
                </ShinyButton>
                <ShinyButton
                  id="landing-get-started-btn"
                  type="button"
                  variant="outline"
                  size="compact"
                  onClick={() => { setMobileMenuOpen(false); onOpenRegister(); }}
                  icon={<UserPlus className="w-3.5 h-3.5" />}
                  className="hidden sm:inline-flex px-2.5 sm:px-4 py-1.5 sm:py-2 text-xs whitespace-nowrap"
                >
                  Create Student Account
                </ShinyButton>
              </>
            )}

            {/* Mobile / Tablet Menu Toggle */}
            <button
              type="button"
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              className="lg:hidden p-2 rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
              aria-label="Toggle Navigation Menu"
              aria-controls="mobile-navigation"
              aria-expanded={mobileMenuOpen}
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <EllipsisVertical className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {/* Mobile / Tablet Dropdown Menu */}
        <AnimatePresence>
          {mobileMenuOpen && (
            <motion.div
              id="mobile-navigation"
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              className="absolute inset-x-0 top-full max-h-[calc(100dvh-100%)] overflow-y-auto overscroll-contain lg:hidden bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-4 py-4 space-y-3 shadow-xl"
            >
              {sections.map(({ id, title }) => (
                <a
                  key={id}
                  href={`/#${id}`}
                  onClick={() => setMobileMenuOpen(false)}
                  className={id === 'contact-authority'
                    ? 'block text-sm font-semibold text-blue-600 dark:text-blue-400 py-1.5'
                    : 'block text-sm font-medium text-slate-700 dark:text-slate-200 py-1.5 hover:text-blue-600'}
                >
                  {title}
                </a>
              ))}

              {/* Mobile Auth Action Buttons */}
              <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex flex-col gap-2 sm:hidden">
                {isAuthenticated && user ? (
                  <button
                    type="button"
                    onClick={() => {
                      setMobileMenuOpen(false);
                      if (onReturnToPortal) onReturnToPortal();
                    }}
                    className="w-full py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-xs font-semibold text-white flex items-center justify-center gap-2 shadow-sm"
                  >
                    <ArrowRight className="w-4 h-4" />
                    Open {portalLabel} ({user.name})
                  </button>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        setMobileMenuOpen(false);
                        onOpenLogin();
                      }}
                      className="w-full py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-200 flex items-center justify-center gap-2"
                    >
                      <LogIn className="w-4 h-4" />
                      Sign In
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setMobileMenuOpen(false);
                        onOpenRegister();
                      }}
                      className="w-full py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-xs font-semibold text-white flex items-center justify-center gap-2 shadow-sm"
                    >
                      <UserPlus className="w-4 h-4" />
                      Create Account
                    </button>
                  </>
                )}
              </div>
              <AndroidDownloadLink placement="menu" onDownload={() => setMobileMenuOpen(false)} />
            </motion.div>
          )}
        </AnimatePresence>
      </nav>

      {resource ? (
        <React.Suspense fallback={<div role="status" className="min-h-[65vh] py-16 text-center">Loading {resource.title}…</div>}>
          <ResourcePage resource={resource} />
        </React.Suspense>
      ) : (
        <HomeSections
          portalLabel={portalLabel}
          onOpenLogin={onOpenLogin}
          onOpenRegister={onOpenRegister}
          onReturnToPortal={onReturnToPortal}
        />
      )}

      {/* Footer */}
      <footer className="relative bg-slate-900 text-slate-400 text-xs py-12 border-t border-slate-800 overflow-hidden">
        <SonarGrid
          spacing={32}
          dotSize={1.1}
          dotColor="rgba(255, 255, 255, 0.07)"
          ringColor="rgba(96, 165, 250, "
          enableClick
          enableHover={false}
          ambientInterval={6000}
          className="absolute inset-0 z-0"
        />
        <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 grid grid-cols-1 md:grid-cols-4 gap-8 mb-8">
          <div>
            <div className="flex items-center gap-2 mb-3">
              <div className="w-7 h-7 rounded-lg overflow-hidden border border-slate-700 bg-white flex items-center justify-center">
                <img
                  src={webpageLogo}
                  alt="Scholaris Logo"
                  className="w-full h-full object-cover"
                  referrerPolicy="no-referrer"
                />
              </div>
              <span className="font-bold text-white text-sm tracking-tight">Scholaris Academic</span>
            </div>
            <p className="text-slate-400 leading-relaxed text-[11px]">
              Institutional Online Assignment Submission, Assessment & Archival Portal.
            </p>
          </div>

          {resourceGroups.map(group => (
            <div key={group.title}>
              <p className="font-bold text-white mb-2">{group.title}</p>
              <ul className="space-y-1.5 text-[11px]">
                {group.pages.map(page => (
                  <li key={page.path}>
                    <a href={page.path} className="hover:text-white transition-colors">{page.title}</a>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>

        <div className="max-w-7xl mx-auto px-4 sm:px-6 pt-6 border-t border-slate-800/80 flex flex-wrap items-center justify-between gap-4 text-[11px]">
          <p>© 2026 Online Assignment Submission System. All rights reserved.</p>
          <div className="flex items-center gap-1.5 font-medium text-slate-400">
            <span>made by <strong className="text-white font-semibold tracking-wide">⁓SD</strong></span>
            <span className="inline-block text-red-500 animate-pulse text-sm" role="img" aria-label="love">❤️</span>
          </div>
        </div>
      </footer>
    </div>
  );
};

const formatLiveTimestamp = (iso?: string): string => {
  if (!iso) return 'Just now';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return 'Recently';
  const diffSec = Math.max(0, Math.floor((Date.now() - d.getTime()) / 1000));
  const rel =
    diffSec < 60
      ? `${diffSec}s ago`
      : diffSec < 3600
      ? `${Math.floor(diffSec / 60)}m ago`
      : diffSec < 86400
      ? `${Math.floor(diffSec / 3600)}h ago`
      : `${Math.floor(diffSec / 86400)}d ago`;
  const exact = d.toLocaleString('en-IN', {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });
  return `${rel} • ${exact}`;
};

const HERO_HEADING_LINES = [
  'Smart & Simple Online',
  'Assignment Submission',
];

const HomeSections: React.FC<LandingPageProps & { portalLabel: string }> = ({
  onOpenLogin, onOpenRegister, onReturnToPortal, portalLabel,
}) => {
  const { user, isAuthenticated } = useAuth();
  const [howItWorksRole, setHowItWorksRole] = useState<'student' | 'faculty'>('student');
  const [liveTab, setLiveTab] = useState<'courses' | 'submissions' | 'feedback'>('courses');
  const [liveActivity, setLiveActivity] = useState<PublicLiveActivityPayload | null>(() =>
    storage.getCachedPublicLiveActivity()
  );
  const [liveSyncing, setLiveSyncing] = useState(false);
  const [localTick, setLocalTick] = useState(0);

  // Public / Quick Feedback Drawer inside Live Preview
  const [feedbackFormOpen, setFeedbackFormOpen] = useState(false);
  const [fbAuthorName, setFbAuthorName] = useState('');
  const [fbCourseId, setFbCourseId] = useState('GENERAL');
  const [fbCategory, setFbCategory] = useState<PortalFeedback['category']>('faculty_review');
  const [fbRating, setFbRating] = useState(5);
  const [fbMessage, setFbMessage] = useState('');
  const [fbAnonymous, setFbAnonymous] = useState(false);
  const [fbHumanProof, setFbHumanProof] = useState<HumanProofValue | null>(null);
  const [fbResetTrigger, setFbResetTrigger] = useState(0);
  const [fbSubmitting, setFbSubmitting] = useState(false);
  const [fbStatus, setFbStatus] = useState<{ type: 'error' | 'success'; text: string } | null>(null);

  const refreshLivePreview = useCallback(async () => {
    setLiveSyncing(true);
    try {
      const fresh = await storage.fetchPublicLiveActivity();
      if (fresh) {
        setLiveActivity(fresh);
      }
      setLocalTick((t) => t + 1);
    } finally {
      setLiveSyncing(false);
    }
  }, []);

  // Real-time fetch on mount, window events, and 5s visible polling
  useEffect(() => {
    void refreshLivePreview();
    const onLocalMutation = () => {
      setLocalTick((t) => t + 1);
      void refreshLivePreview();
    };
    const onLiveUpdated = (ev: Event) => {
      const detail = (ev as CustomEvent<PublicLiveActivityPayload>).detail;
      if (detail) setLiveActivity(detail);
      setLocalTick((t) => t + 1);
    };
    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        void refreshLivePreview();
      }
    };

    window.addEventListener('oass:live-activity-updated', onLiveUpdated);
    window.addEventListener('oass:db-synced', onLocalMutation);
    window.addEventListener('oass:submissions-updated', onLocalMutation);
    window.addEventListener('oass:feedback-updated', onLocalMutation);
    window.addEventListener('focus', onLocalMutation);
    document.addEventListener('visibilitychange', onVisibility);

    const pollTimer = window.setInterval(() => {
      if (
        (typeof document === 'undefined' || document.visibilityState === 'visible') &&
        (typeof navigator === 'undefined' || navigator.onLine)
      ) {
        void refreshLivePreview();
      }
    }, 5000);

    return () => {
      window.removeEventListener('oass:live-activity-updated', onLiveUpdated);
      window.removeEventListener('oass:db-synced', onLocalMutation);
      window.removeEventListener('oass:submissions-updated', onLocalMutation);
      window.removeEventListener('oass:feedback-updated', onLocalMutation);
      window.removeEventListener('focus', onLocalMutation);
      document.removeEventListener('visibilitychange', onVisibility);
      window.clearInterval(pollTimer);
    };
  }, [refreshLivePreview]);

  const handleSelectLiveTab = (tab: 'courses' | 'submissions' | 'feedback') => {
    setLiveTab(tab);
    void refreshLivePreview();
  };

  // Browser fragment navigation can run before React restores the session.
  useLayoutEffect(() => {
    const id = window.location.hash.slice(1);
    if (sections.some(section => section.id === id)) {
      document.getElementById(id)?.scrollIntoView();
    }
  }, []);

  const localStats = useMemo(() => storage.getSystemStats(), [localTick]);
  const coursesList: Course[] = useMemo(() => {
    if (liveActivity?.courses && liveActivity.courses.length > 0) {
      return liveActivity.courses;
    }
    return storage.getCourses();
  }, [liveActivity, localTick]);

  const submissionsList: PublicSubmissionActivity[] = useMemo(() => {
    if (liveActivity?.submissions) {
      return liveActivity.submissions;
    }
    return storage.getSubmissions().map((s) => ({
      id: s.id,
      courseId: s.courseId,
      courseCode: s.courseCode || 'SUBJ',
      courseName: s.courseName || 'Coursework',
      assignmentTitle: s.assignmentTitle,
      receiptId: s.receiptId,
      status: s.status,
      submittedAt: s.submittedAt,
      ...(s.grade
        ? {
            marksObtained: s.grade.marksObtained,
            maxMarks: s.grade.maxMarks,
            percentage: s.grade.percentage,
            hasFeedback: Boolean(s.grade.feedback),
            feedbackSummary: s.grade.feedback,
            facultyName: s.grade.facultyName,
            gradedAt: s.grade.gradedAt,
          }
        : {}),
    }));
  }, [liveActivity, localTick]);

  const feedbackList: PortalFeedback[] = useMemo(() => {
    if (liveActivity?.feedbacks) {
      return liveActivity.feedbacks;
    }
    return storage.getFeedbacks();
  }, [liveActivity, localTick]);

  const stats = useMemo(
    () => ({
      totalStudents: liveActivity?.stats?.totalStudents ?? localStats.totalStudents,
      totalFaculty: liveActivity?.stats?.totalFaculty ?? localStats.totalFaculty,
      totalAssignments: liveActivity?.stats?.totalAssignments ?? localStats.totalAssignments,
      totalCourses: liveActivity?.stats?.totalCourses ?? coursesList.length,
      totalSubmissions: liveActivity?.stats?.totalSubmissions ?? submissionsList.length,
      totalFeedback: liveActivity?.stats?.totalFeedback ?? feedbackList.length,
    }),
    [liveActivity, localStats, coursesList.length, submissionsList.length, feedbackList.length]
  );

  const handlePublicFeedbackSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFbStatus(null);
    const cleanMsg = fbMessage.trim();
    if (cleanMsg.length < 3) {
      setFbStatus({ type: 'error', text: 'Please enter at least 3 characters for your feedback.' });
      return;
    }
    if (!isAuthenticated && !fbHumanProof) {
      setFbStatus({ type: 'error', text: 'Please complete the quick human verification check first.' });
      return;
    }
    const targetCourse =
      fbCourseId !== 'GENERAL' ? coursesList.find((c) => c.id === fbCourseId) : undefined;

    setFbSubmitting(true);
    try {
      const res = await storage.submitFeedback({
        authorName: isAuthenticated && user ? user.name : fbAuthorName.trim() || 'Campus Visitor',
        courseId: targetCourse?.id,
        courseCode: targetCourse?.courseCode || targetCourse?.code,
        courseName: targetCourse?.courseName || targetCourse?.title,
        facultyId: targetCourse?.facultyId,
        facultyName: targetCourse?.facultyName,
        category: fbCategory,
        rating: fbRating,
        message: cleanMsg,
        isAnonymous: fbAnonymous,
        ...(fbHumanProof || {}),
      });

      if (!res.success) {
        setFbStatus({ type: 'error', text: res.error || 'Could not submit feedback right now.' });
        setFbResetTrigger((prev) => prev + 1);
        setFbHumanProof(null);
        return;
      }

      setFbMessage('');
      setFbRating(5);
      setFbAuthorName('');
      setFbHumanProof(null);
      setFbResetTrigger((prev) => prev + 1);
      setFeedbackFormOpen(false);
      setFbStatus({ type: 'success', text: 'Feedback published in real time!' });
      await refreshLivePreview();
    } finally {
      setFbSubmitting(false);
    }
  };

  const studentSteps = [
    { num: '01', title: 'Sign In to Portal', desc: 'Secure single-sign-on using institutional student ID and academic credentials.' },
    { num: '02', title: 'View Assignment Rubrics', desc: 'Review deadlines, instructions, allowed formats (PDF, DOCX, ZIP), and downloadable materials.' },
    { num: '03', title: 'Upload Your Work', desc: 'Drag and drop files with automatic client & server-side validation against file type and size limits.' },
    { num: '04', title: 'Submit with Confirmation', desc: 'Confirm your submission with instant server timestamping and verifiable receipt generation.' },
    { num: '05', title: 'Track Status in Real Time', desc: 'Monitor whether your work is on-time, late penalty deductions, or pending instructor review.' },
    { num: '06', title: 'Receive Grades & Feedback', desc: 'View your grades, detailed faculty comments, and overall academic performance.' },
  ];

  const facultySteps = [
    { num: '01', title: 'Access Faculty Dashboard', desc: 'Manage your active courses, syllabi, enrolled student cohorts, and pending submissions.' },
    { num: '02', title: 'Create Assignments', desc: 'Draft assignments with custom due dates, late submission penalty policies, and file format restrictions.' },
    { num: '03', title: 'Attach Course Resources', desc: 'Upload lab starter code, rubrics, and reference PDFs for enrolled students to download.' },
    { num: '04', title: 'Receive Student Submissions', desc: 'View live submission rosters with automatic on-time vs. late categorization and versioning.' },
    { num: '05', title: 'Grade with Rubrics', desc: 'Review submissions in a dedicated grading drawer, input marks, and record private notes.' },
    { num: '06', title: 'Provide Constructive Feedback', desc: 'Publish personalized student critiques with instant notification alerts and audit logging.' },
  ];

  const features = [
    {
      icon: UploadCloud,
      title: 'Easy Assignment Submission',
      desc: 'Seamless drag-and-drop file upload with format verification and progress monitoring.',
      color: 'text-blue-500 bg-blue-50 dark:bg-blue-950/40',
    },
    {
      icon: Clock,
      title: 'Deadline Tracking',
      desc: 'Real-time countdowns, automatic late submission penalties, and automated 24-hour alerts.',
      color: 'text-amber-500 bg-amber-50 dark:bg-amber-950/40',
    },
    {
      icon: ShieldCheck,
      title: 'Secure Cloud Storage',
      desc: 'Safe storage outside public directories, MIME-type sanitation, and authorized downloads only.',
      color: 'text-emerald-500 bg-emerald-50 dark:bg-emerald-950/40',
    },
    {
      icon: Award,
      title: 'Online Grading',
      desc: 'Standardized mark entry, audit-trailed grade revisions, and automatic percentage calculations.',
      color: 'text-purple-500 bg-purple-50 dark:bg-purple-950/40',
    },
    {
      icon: MessageSquare,
      title: 'Faculty Feedback',
      desc: 'Deliver rich inline commentary and actionable evaluation notes directly to students.',
      color: 'text-rose-500 bg-rose-50 dark:bg-rose-950/40',
    },
    {
      icon: History,
      title: 'Submission History',
      desc: 'Complete version history, archival records, and downloadable submission proof receipts.',
      color: 'text-indigo-500 bg-indigo-50 dark:bg-indigo-950/40',
    },
    {
      icon: Bell,
      title: 'Instant Notifications',
      desc: 'Automated in-app alerts and email dispatches for assignments, deadlines, and grade releases.',
      color: 'text-cyan-500 bg-cyan-50 dark:bg-cyan-950/40',
    },
    {
      icon: TrendingUp,
      title: 'Student Progress Tracking',
      desc: 'Comprehensive GPA monitoring, course-by-course analytics, and historical grade trends.',
      color: 'text-violet-500 bg-violet-50 dark:bg-violet-950/40',
    },
  ];

  return (
    <main className={isAuthenticated ? "[&>section[id]]:scroll-mt-36" : "[&>section[id]]:scroll-mt-20"}>
      {/* Hero Section with Interactive SonarGrid */}
      <section className="relative overflow-hidden pt-12 pb-20 lg:pt-20 lg:pb-28">
        <SonarGrid
          spacing={28}
          dotSize={1.2}
          enableClick
          enableHover={false}
          ambientInterval={4500}
          className="absolute inset-0 z-0"
        />
        <div className="absolute inset-0 -z-5 flex items-center justify-center pointer-events-none">
          <div className="w-[600px] h-[600px] bg-blue-500/10 dark:bg-blue-600/5 rounded-full blur-3xl" />
          <div className="w-[400px] h-[400px] bg-indigo-500/10 dark:bg-indigo-600/5 rounded-full blur-2xl -translate-y-24" />
        </div>

        <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6">
          <motion.div
            initial={{ opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, ease: 'easeOut' }}
            className="text-center max-w-3xl mx-auto"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ delay: 0.1, duration: 0.4 }}
              className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-blue-50 dark:bg-blue-950/60 border border-blue-200 dark:border-blue-800 text-blue-700 dark:text-blue-300 text-xs font-semibold mb-6"
            >
              <Sparkles className="w-3.5 h-3.5" />
              Next-Gen Academic Submission Architecture
            </motion.div>

            <div className="flex flex-col items-center justify-center">
              <TextBlockAnimation
                text={HERO_HEADING_LINES}
                blockColor="#2563eb"
                duration={0.42}
                stagger={0.1}
                triggerOnView={false}
                textClassName="text-4xl sm:text-5xl lg:text-6xl font-black text-slate-900 dark:text-white tracking-tight leading-[1.15]"
                className="items-center"
              />
            </div>

            <motion.p
              initial={{ opacity: 0, y: 15 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.25, duration: 0.5 }}
              className="mt-6 text-lg sm:text-xl text-slate-600 dark:text-slate-300 leading-relaxed max-w-2xl mx-auto"
            >
              Submit assignments, manage deadlines, track grades, and communicate with faculty — all from one secure platform.
            </motion.p>

            <motion.div
              initial={{ opacity: 0, y: 15 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.35, duration: 0.5 }}
              className="mt-8 flex flex-col sm:flex-row items-center justify-center gap-3 sm:gap-4 w-full max-w-sm sm:max-w-none mx-auto"
            >
              {isAuthenticated && user ? (
                <ShinyButton
                  id="hero-return-portal-btn"
                  variant="emerald"
                  size="responsive"
                  onClick={onReturnToPortal}
                  icon={<ArrowRight className="w-4 h-4" />}
                  className="w-full sm:w-auto"
                >
                  Go to My {portalLabel} ({user.name})
                </ShinyButton>
              ) : (
                <>
                  <ShinyButton
                    id="hero-student-portal-btn"
                    variant="emerald"
                    size="responsive"
                    onClick={onOpenRegister}
                    icon={<GraduationCap className="w-4 h-4" />}
                    className="w-full sm:w-auto"
                  >
                    Student Registration
                  </ShinyButton>

                  <ShinyButton
                    id="hero-faculty-portal-btn"
                    variant="primary"
                    size="responsive"
                    onClick={onOpenLogin}
                    icon={<BookOpen className="w-4 h-4" />}
                    className="w-full sm:w-auto"
                  >
                    Sign In
                  </ShinyButton>
                </>
              )}
            </motion.div>

            <AndroidDownloadLink placement="hero" />
          </motion.div>

          {/* Dynamic Live Activity & Submission Preview (Clean White Day Mode + High-Contrast Dark Mode) */}
          <motion.div
            initial={{ opacity: 0, y: 30 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.45, duration: 0.6 }}
            className="mt-14 max-w-5xl mx-auto"
          >
            <div className="relative rounded-3xl p-[1.5px] bg-gradient-to-br from-blue-200 via-indigo-200 to-emerald-200 dark:from-slate-700 dark:via-indigo-900/60 dark:to-slate-700 shadow-2xl shadow-slate-900/10 dark:shadow-slate-950/60">
              <div className="rounded-[22px] overflow-hidden bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 border border-slate-200/80 dark:border-slate-700">
                {/* Command Header with Real-Time Sync Indicator */}
                <div className="px-4 sm:px-5 py-3.5 bg-slate-50 dark:bg-slate-800/90 border-b border-slate-200 dark:border-slate-700 flex flex-col md:flex-row md:items-center justify-between gap-3">
                  <div className="flex items-center justify-between md:justify-start gap-2.5">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-950/70 border border-emerald-200 dark:border-emerald-700 text-emerald-700 dark:text-emerald-300 text-[10px] font-bold uppercase tracking-wider shrink-0">
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 dark:bg-emerald-400 animate-pulse" />
                        Live
                      </span>
                      <span className="text-[11px] sm:text-xs text-slate-600 dark:text-slate-300 font-mono truncate">
                        portal.campus.edu/live-activity-preview
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={() => void refreshLivePreview()}
                      disabled={liveSyncing}
                      title="Refresh live activity now"
                      className="p-1.5 rounded-lg bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-600 text-slate-700 dark:text-cyan-300 cursor-pointer disabled:opacity-50 shrink-0"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${liveSyncing ? 'animate-spin' : ''}`} />
                    </button>
                  </div>

                  {/* Pill Segmented Tab Switcher */}
                  <div className="grid grid-cols-3 sm:flex items-center gap-1.5 bg-slate-100 dark:bg-slate-900 p-1.5 rounded-2xl border border-slate-200 dark:border-slate-700">
                    <button
                      id="live-tab-courses"
                      type="button"
                      onClick={() => handleSelectLiveTab('courses')}
                      className={`px-2.5 sm:px-3.5 py-2 rounded-xl text-[11px] sm:text-xs font-semibold transition-all cursor-pointer flex items-center justify-center gap-1.5 whitespace-nowrap ${
                        liveTab === 'courses'
                          ? 'bg-blue-600 text-white shadow-sm'
                          : 'text-slate-700 dark:text-slate-200 hover:bg-white dark:hover:bg-slate-800'
                      }`}
                    >
                      <BookOpen className="w-3.5 h-3.5 shrink-0" />
                      <span>Courses</span>
                      <span
                        className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold ${
                          liveTab === 'courses'
                            ? 'bg-white/20 text-white'
                            : 'bg-slate-200/80 dark:bg-slate-800 text-slate-700 dark:text-slate-200'
                        }`}
                      >
                        {coursesList.length}
                      </span>
                    </button>
                    <button
                      id="live-tab-submissions"
                      type="button"
                      onClick={() => handleSelectLiveTab('submissions')}
                      className={`px-2.5 sm:px-3.5 py-2 rounded-xl text-[11px] sm:text-xs font-semibold transition-all cursor-pointer flex items-center justify-center gap-1.5 whitespace-nowrap ${
                        liveTab === 'submissions'
                          ? 'bg-emerald-600 text-white shadow-sm'
                          : 'text-slate-700 dark:text-slate-200 hover:bg-white dark:hover:bg-slate-800'
                      }`}
                    >
                      <Receipt className="w-3.5 h-3.5 shrink-0" />
                      <span>Submissions</span>
                      <span
                        className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold ${
                          liveTab === 'submissions'
                            ? 'bg-white/20 text-white'
                            : 'bg-slate-200/80 dark:bg-slate-800 text-slate-700 dark:text-slate-200'
                        }`}
                      >
                        {stats.totalSubmissions}
                      </span>
                    </button>
                    <button
                      id="live-tab-feedback"
                      type="button"
                      onClick={() => handleSelectLiveTab('feedback')}
                      className={`px-2.5 sm:px-3.5 py-2 rounded-xl text-[11px] sm:text-xs font-semibold transition-all cursor-pointer flex items-center justify-center gap-1.5 whitespace-nowrap ${
                        liveTab === 'feedback'
                          ? 'bg-indigo-600 text-white shadow-sm'
                          : 'text-slate-700 dark:text-slate-200 hover:bg-white dark:hover:bg-slate-800'
                      }`}
                    >
                      <MessageSquare className="w-3.5 h-3.5 shrink-0" />
                      <span>Feedback</span>
                      <span
                        className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold ${
                          liveTab === 'feedback'
                            ? 'bg-white/20 text-white'
                            : 'bg-slate-200/80 dark:bg-slate-800 text-slate-700 dark:text-slate-200'
                        }`}
                      >
                        {feedbackList.length}
                      </span>
                    </button>
                  </div>
                </div>

                {/* Tab Content Area */}
                <div className="p-4 sm:p-6 bg-slate-50/70 dark:bg-slate-950 min-h-[260px]">
                  {liveTab === 'courses' && (
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                      {coursesList.map((course) => (
                        <div
                          key={course.id}
                          className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:border-blue-400 dark:hover:border-cyan-400 shadow-xs flex flex-col justify-between transition-colors"
                        >
                          <div>
                            <div className="flex items-center justify-between gap-2 mb-2">
                              <span className="text-xs font-bold text-blue-700 dark:text-cyan-300 font-mono px-2 py-0.5 rounded-md bg-blue-50 dark:bg-cyan-950/60 border border-blue-200 dark:border-cyan-700/60">
                                {course.courseCode || course.code}
                              </span>
                              <span className="text-[10px] bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-200 px-2 py-0.5 rounded-full font-semibold border border-indigo-200 dark:border-indigo-700/60">
                                {course.credits} Credits
                              </span>
                            </div>
                            <h4 className="text-sm font-bold text-slate-900 dark:text-white line-clamp-1">
                              {course.courseName || course.title}
                            </h4>
                            <p className="text-[11px] text-slate-600 dark:text-slate-300 mt-0.5 font-medium">
                              {course.departmentName || 'Academic Department'}
                            </p>
                            <p className="text-xs text-slate-700 dark:text-slate-200 mt-2 line-clamp-2 leading-relaxed">
                              {course.description}
                            </p>
                          </div>
                          <div className="mt-4 pt-3 border-t border-slate-200/80 dark:border-slate-700 flex items-center justify-between text-xs">
                            <span className="text-slate-600 dark:text-slate-300 font-medium truncate">
                              Instructor: <strong className="text-slate-900 dark:text-white">{course.facultyName || 'TBA'}</strong>
                            </span>
                            <span className="font-bold text-blue-700 dark:text-cyan-300 shrink-0 ml-2">
                              Sem {course.semester || 1}
                            </span>
                          </div>
                        </div>
                      ))}
                      {coursesList.length === 0 && (
                        <div className="col-span-3 text-center py-10 text-slate-600 dark:text-slate-300 text-sm">
                          No courses added yet. Courses assigned by faculty appear here in real time!
                        </div>
                      )}
                    </div>
                  )}

                  {liveTab === 'submissions' && (
                    <div className="space-y-4">
                      <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 text-xs">
                        <span className="text-emerald-800 dark:text-emerald-200 font-semibold flex items-center gap-2">
                          <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                          Total Submissions Logged: <strong className="text-slate-900 dark:text-white font-mono">{stats.totalSubmissions}</strong>
                        </span>
                        <span className="text-[11px] text-emerald-700 dark:text-emerald-300 font-medium">
                          Privacy Mode: Subject ID &amp; Receipt ID only (Zero Student PII)
                        </span>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                        {submissionsList.slice(0, 6).map((sub) => (
                          <div
                            key={sub.id}
                            className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:border-emerald-400 dark:hover:border-emerald-500 shadow-xs flex flex-col justify-between gap-3 transition-colors"
                          >
                            <div>
                              <div className="flex items-center justify-between gap-2 mb-2.5">
                                <span className="text-xs font-bold font-mono text-emerald-700 dark:text-emerald-300 px-2 py-0.5 rounded-md bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-700/60">
                                  {sub.courseCode}
                                </span>
                                <span className="text-[11px] font-mono font-bold text-amber-800 dark:text-amber-200 px-2 py-0.5 rounded-md bg-amber-50 dark:bg-amber-950/60 border border-amber-200 dark:border-amber-700/60 truncate max-w-[140px]">
                                  #{sub.receiptId}
                                </span>
                              </div>
                              <p className="text-[11px] text-blue-700 dark:text-cyan-300 font-semibold truncate">
                                {sub.courseName}
                              </p>
                              <h4 className="text-sm font-bold text-slate-900 dark:text-white line-clamp-1 mt-0.5">
                                {sub.assignmentTitle}
                              </h4>
                            </div>

                            <div className="pt-2.5 border-t border-slate-200/80 dark:border-slate-700 flex items-center justify-between gap-2 text-[11px]">
                              <span className="text-slate-600 dark:text-slate-300 flex items-center gap-1 truncate">
                                <Clock className="w-3 h-3 text-slate-500 dark:text-slate-300 shrink-0" />
                                <span className="truncate">{formatLiveTimestamp(sub.submittedAt)}</span>
                              </span>
                              <span
                                className={`px-2 py-0.5 rounded-full font-bold uppercase text-[10px] shrink-0 ${
                                  sub.status === 'graded'
                                    ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300'
                                    : sub.status === 'late'
                                    ? 'bg-rose-100 text-rose-800 dark:bg-rose-950/70 dark:text-rose-300'
                                    : 'bg-blue-100 text-blue-800 dark:bg-blue-950/70 dark:text-blue-300'
                                }`}
                              >
                                {sub.status}
                              </span>
                            </div>
                          </div>
                        ))}
                        {submissionsList.length === 0 && (
                          <div className="col-span-3 text-center py-10 text-slate-600 dark:text-slate-300 text-sm">
                            No submissions recorded yet. As soon as a student submits coursework, its Subject ID, Receipt ID, and timestamp appear here live!
                          </div>
                        )}
                      </div>
                    </div>
                  )}

                  {liveTab === 'feedback' && (
                    <div className="space-y-4">
                      {/* Action Header + Quick Toggle to Give Feedback */}
                      <div className="flex flex-wrap items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl bg-indigo-50 dark:bg-indigo-950/50 border border-indigo-200 dark:border-indigo-800">
                        <div className="text-xs text-slate-900 dark:text-slate-100">
                          <span className="font-bold">Live Faculty &amp; Student Feedback</span>
                          <span className="text-slate-600 dark:text-slate-300 ml-2">({feedbackList.length} total entries)</span>
                        </div>
                        <button
                          id="landing-give-feedback-btn"
                          type="button"
                          onClick={() => {
                            setFeedbackFormOpen((prev) => !prev);
                            setFbStatus(null);
                          }}
                          className="px-3.5 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold shadow-sm flex items-center gap-1.5 cursor-pointer transition-colors"
                        >
                          {feedbackFormOpen ? <X className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
                          <span>{feedbackFormOpen ? 'Close Form' : 'Give Feedback'}</span>
                        </button>
                      </div>

                      {fbStatus && (
                        <div
                          className={`p-3 rounded-xl text-xs font-medium border ${
                            fbStatus.type === 'success'
                              ? 'bg-emerald-50 dark:bg-emerald-950/60 border-emerald-200 dark:border-emerald-700 text-emerald-800 dark:text-emerald-200'
                              : 'bg-rose-50 dark:bg-rose-950/60 border-rose-200 dark:border-rose-700 text-rose-800 dark:text-rose-200'
                          }`}
                        >
                          {fbStatus.text}
                        </div>
                      )}

                      {feedbackFormOpen && (
                        <form
                          id="landing-feedback-form"
                          onSubmit={handlePublicFeedbackSubmit}
                          className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 space-y-3 text-left shadow-xs"
                        >
                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                            {!isAuthenticated && (
                              <div>
                                <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-200 mb-1">
                                  Your Name (Optional)
                                </label>
                                <input
                                  type="text"
                                  value={fbAuthorName}
                                  onChange={(e) => setFbAuthorName(e.target.value)}
                                  placeholder="e.g. Campus Visitor"
                                  className="w-full px-3 py-2 text-xs rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-600 text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                                />
                              </div>
                            )}

                            <div>
                              <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-200 mb-1">
                                Subject / Course
                              </label>
                              <select
                                value={fbCourseId}
                                onChange={(e) => setFbCourseId(e.target.value)}
                                className="w-full px-3 py-2 text-xs rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-600 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                              >
                                <option value="GENERAL">General Portal / Faculty</option>
                                {coursesList.map((c) => (
                                  <option key={c.id} value={c.id}>
                                    {c.courseCode || c.code} — {c.courseName || c.title}
                                  </option>
                                ))}
                              </select>
                            </div>

                            <div>
                              <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-200 mb-1">
                                Rating ({fbRating}/5 ★)
                              </label>
                              <div className="flex items-center gap-1 py-1">
                                {[1, 2, 3, 4, 5].map((star) => (
                                  <button
                                    key={star}
                                    type="button"
                                    onClick={() => setFbRating(star)}
                                    className="p-1 rounded-lg hover:bg-amber-50 dark:hover:bg-slate-800 cursor-pointer"
                                    aria-label={`Rate ${star}`}
                                  >
                                    <Star
                                      className={`w-5 h-5 ${
                                        star <= fbRating
                                          ? 'fill-amber-400 text-amber-400'
                                          : 'text-slate-300 dark:text-slate-600'
                                      }`}
                                    />
                                  </button>
                                ))}
                              </div>
                            </div>
                          </div>

                          <div>
                            <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-200 mb-1">
                              Category
                            </label>
                            <div className="flex flex-wrap gap-1.5">
                              {(
                                [
                                  { id: 'faculty_review', label: 'Faculty Teaching' },
                                  { id: 'course_quality', label: 'Course Quality' },
                                  { id: 'assignment_clarity', label: 'Assignments' },
                                  { id: 'portal_experience', label: 'Website / App' },
                                ] as const
                              ).map((cat) => (
                                <button
                                  key={cat.id}
                                  type="button"
                                  onClick={() => setFbCategory(cat.id)}
                                  className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border cursor-pointer transition-colors ${
                                    fbCategory === cat.id
                                      ? 'bg-indigo-600 border-indigo-600 text-white'
                                      : 'bg-slate-50 dark:bg-slate-800 border-slate-300 dark:border-slate-600 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700'
                                  }`}
                                >
                                  {cat.label}
                                </button>
                              ))}
                            </div>
                          </div>

                          <div>
                            <textarea
                              rows={2}
                              maxLength={1000}
                              value={fbMessage}
                              onChange={(e) => setFbMessage(e.target.value)}
                              placeholder="Write your feedback for faculty or the portal..."
                              className="w-full p-2.5 text-xs rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-600 text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                              required
                            />
                          </div>

                          {!isAuthenticated && (
                            <div className="bg-slate-50 dark:bg-slate-800/80 rounded-xl p-2 border border-slate-200 dark:border-slate-700">
                              <HumanVerificationBox
                                compact
                                resetTrigger={fbResetTrigger}
                                onProofChange={setFbHumanProof}
                              />
                            </div>
                          )}

                          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                            <label className="flex items-center gap-2 text-[11px] text-slate-700 dark:text-slate-200 cursor-pointer">
                              <input
                                type="checkbox"
                                checked={fbAnonymous}
                                onChange={(e) => setFbAnonymous(e.target.checked)}
                                className="rounded text-indigo-600"
                              />
                              <span>Post anonymously</span>
                            </label>
                            <button
                              type="submit"
                              disabled={fbSubmitting}
                              className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                            >
                              <Send className="w-3.5 h-3.5" />
                              <span>{fbSubmitting ? 'Publishing...' : 'Submit Feedback Live'}</span>
                            </button>
                          </div>
                        </form>
                      )}

                      {/* Live Feedback Grid */}
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        {feedbackList.slice(0, 4).map((fb) => (
                          <div
                            key={fb.id}
                            className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:border-indigo-400 dark:hover:border-indigo-500 shadow-xs flex flex-col justify-between gap-2.5 transition-colors"
                          >
                            <div>
                              <div className="flex items-center justify-between gap-2 mb-2">
                                <div className="flex items-center gap-2 min-w-0">
                                  <span className="text-[11px] font-bold text-indigo-700 dark:text-indigo-200 px-2 py-0.5 rounded-md bg-indigo-50 dark:bg-indigo-950/60 border border-indigo-200 dark:border-indigo-700/60 truncate">
                                    {fb.courseCode || 'General'}
                                  </span>
                                  <span className="text-xs font-bold text-slate-900 dark:text-white truncate">
                                    {fb.authorName}
                                  </span>
                                </div>
                                <span className="text-xs font-bold text-amber-600 dark:text-amber-300 flex items-center gap-1 shrink-0">
                                  <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
                                  {fb.rating}/5
                                </span>
                              </div>
                              <p className="text-xs text-slate-800 dark:text-slate-100 italic bg-slate-50 dark:bg-slate-800/80 p-3 rounded-xl border border-slate-200/80 dark:border-slate-700 leading-relaxed">
                                &ldquo;{fb.message}&rdquo;
                              </p>
                              {fb.facultyReply && (
                                <div className="mt-2 p-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 text-[11px] text-emerald-900 dark:text-emerald-200">
                                  <strong className="text-emerald-800 dark:text-emerald-300">Reply ({fb.repliedByName || 'Faculty'}):</strong>{' '}
                                  {fb.facultyReply}
                                </div>
                              )}
                            </div>
                            <div className="pt-2 border-t border-slate-200/80 dark:border-slate-700 flex items-center justify-between text-[11px] text-slate-600 dark:text-slate-300">
                              <span className="flex items-center gap-1 truncate">
                                <UserCheck className="w-3 h-3 text-blue-600 dark:text-cyan-400 shrink-0" />
                                {fb.facultyName ? `For ${fb.facultyName}` : 'Campus Feedback'}
                              </span>
                              <span className="shrink-0">{formatLiveTimestamp(fb.createdAt)}</span>
                            </div>
                          </div>
                        ))}
                        {feedbackList.length === 0 && (
                          <div className="col-span-2 text-center py-8 text-slate-600 dark:text-slate-300 text-sm">
                            No faculty feedback published yet. Click <strong className="text-indigo-700 dark:text-indigo-300">Give Feedback</strong> above to post the first review!
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </motion.div>
        </div>
      </section>

      <PortalStatistics />

      {/* Features Cards Grid */}
      <section id="features" className="py-20 max-w-7xl mx-auto px-4 sm:px-6">
        <motion.div
          initial={{ opacity: 0, y: 15 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.5 }}
          className="text-center max-w-2xl mx-auto mb-16"
        >
          <h2 className="text-xs font-bold uppercase tracking-wider text-blue-600 dark:text-blue-400">
            Enterprise Academic Features
          </h2>
          <div className="flex justify-center mt-2">
            <TextBlockAnimation
              text="Engineered for Modern Universities"
              blockColor="#4f46e5"
              textClassName="text-3xl font-extrabold text-slate-900 dark:text-white"
              className="items-center"
            />
          </div>
          <p className="text-slate-600 dark:text-slate-400 text-sm mt-3">
            Designed to eliminate submission friction, prevent lost assignments, and ensure transparent grading.
          </p>
        </motion.div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
          {features.map((f, i) => {
            const Icon = f.icon;
            return (
              <motion.div
                key={i}
                initial={{ opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ duration: 0.4, delay: i * 0.08 }}
                className="p-6 rounded-2xl bg-slate-50/70 dark:bg-slate-900/60 border border-slate-200/60 dark:border-slate-800/80"
              >
                <div className={`w-11 h-11 rounded-xl flex items-center justify-center mb-4 ${f.color}`}>
                  <Icon className="w-5 h-5" />
                </div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white mb-2">
                  {f.title}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                  {f.desc}
                </p>
              </motion.div>
            );
          })}
        </div>
      </section>

      {/* How It Works Section */}
      <section id="how-it-works" className="py-20 bg-slate-100/70 dark:bg-slate-900/60 border-y border-slate-200 dark:border-slate-800">
        <div className="max-w-7xl mx-auto px-4 sm:px-6">
          <motion.div
            initial={{ opacity: 0, y: 15 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.5 }}
            className="text-center max-w-xl mx-auto mb-12"
          >
            <h2 className="text-xs font-bold uppercase tracking-wider text-blue-600 dark:text-blue-400">
              Streamlined Workflows
            </h2>
            <p className="text-3xl font-bold text-slate-900 dark:text-white mt-1">
              How It Works
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-2">
              Intuitive step-by-step guidance tailored for both students and instructional faculty.
            </p>

            {/* Role Switcher Pill */}
            <div
              role="tablist"
              aria-label="Workflow steps role"
              className="inline-flex p-1 rounded-full bg-slate-200/80 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 mt-6"
            >
              <button
                type="button"
                role="tab"
                aria-selected={howItWorksRole === 'student'}
                onClick={() => setHowItWorksRole('student')}
                className={`relative px-5 py-2 rounded-full text-xs font-semibold transition-colors cursor-pointer ${
                  howItWorksRole === 'student'
                    ? 'text-slate-900 dark:text-white'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {howItWorksRole === 'student' && (
                  <motion.span
                    layoutId="how-it-works-tab-chip"
                    transition={{ type: 'spring', stiffness: 400, damping: 32 }}
                    className="absolute inset-0 rounded-full bg-white dark:bg-slate-700 shadow-xs border border-slate-200/70 dark:border-slate-600"
                    aria-hidden="true"
                  />
                )}
                <span className="relative z-10">View Student Steps (6)</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={howItWorksRole === 'faculty'}
                onClick={() => setHowItWorksRole('faculty')}
                className={`relative px-5 py-2 rounded-full text-xs font-semibold transition-colors cursor-pointer ${
                  howItWorksRole === 'faculty'
                    ? 'text-slate-900 dark:text-white'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {howItWorksRole === 'faculty' && (
                  <motion.span
                    layoutId="how-it-works-tab-chip"
                    transition={{ type: 'spring', stiffness: 400, damping: 32 }}
                    className="absolute inset-0 rounded-full bg-white dark:bg-slate-700 shadow-xs border border-slate-200/70 dark:border-slate-600"
                    aria-hidden="true"
                  />
                )}
                <span className="relative z-10">For Faculty (6 Steps)</span>
              </button>
            </div>
          </motion.div>

          <AnimatePresence mode="wait">
            <motion.div
              key={howItWorksRole}
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -12 }}
              transition={{ duration: 0.3 }}
              className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6"
            >
              {(howItWorksRole === 'student' ? studentSteps : facultySteps).map((step, idx) => (
                <motion.div
                  key={idx}
                  initial={{ opacity: 0, y: 15 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.3, delay: idx * 0.05 }}
                  whileHover={{ y: -3 }}
                  className="p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 relative shadow-[0_4px_12px_rgba(0,0,0,0.05)] dark:shadow-[0_4px_12px_rgba(0,0,0,0.28)]"
                >
                  <span className="text-2xl font-black text-blue-600/30 dark:text-blue-400/20 mb-3 block">
                    {step.num}
                  </span>
                  <h3 className="text-base font-bold text-slate-900 dark:text-white mb-2">
                    {step.title}
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                    {step.desc}
                  </p>
                </motion.div>
              ))}
            </motion.div>
          </AnimatePresence>
        </div>
      </section>

      {/* About & Trust Section */}
      <section id="about" className="py-20 max-w-7xl mx-auto px-4 sm:px-6">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-12 items-center">
          <motion.div
            initial={{ opacity: 0, x: -20 }}
            whileInView={{ opacity: 1, x: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.5 }}
          >
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 text-xs font-semibold mb-4 border border-emerald-200 dark:border-emerald-800">
              <ShieldCheck className="w-3.5 h-3.5" />
              About Scholaris
            </div>
            <h2 className="text-3xl font-extrabold text-slate-900 dark:text-white tracking-tight">
              Built Specifically for Academic Integrity and Rigor
            </h2>
            <p className="mt-4 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              Scholaris brings coursework, submissions, and feedback together. Students can track deadlines and review grades, while faculty can manage assignments and assess submitted work.
            </p>

            <ul className="mt-6 space-y-3">
              {[
                'Submission timestamps for deadline tracking',
                'Downloadable submission receipts',
                'Role-Based Access Control (RBAC) separating Students, Faculty, and Admins',
                'Grade history and administrative audit logs',
              ].map((item, i) => (
                <li key={i} className="flex items-start gap-3 text-xs text-slate-700 dark:text-slate-300 font-medium">
                  <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>

            <div className="mt-8 flex flex-col sm:flex-row items-stretch sm:items-center gap-3 sm:gap-4 w-full sm:w-auto">
              <ShinyButton
                id="about-join-portal-btn"
                variant="primary"
                size="responsive"
                onClick={onOpenRegister}
                icon={<UserPlus className="w-4 h-4" />}
                className="w-full sm:w-auto"
              >
                Join University Portal
              </ShinyButton>
              <ShinyButton
                id="about-institutional-login-btn"
                variant="outline"
                size="responsive"
                onClick={onOpenLogin}
                icon={<LogIn className="w-4 h-4" />}
                className="w-full sm:w-auto"
              >
                Institutional Login
              </ShinyButton>
            </div>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, x: 20 }}
            whileInView={{ opacity: 1, x: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.5 }}
            className="p-8 rounded-2xl bg-white dark:bg-slate-900 text-slate-900 dark:text-white border border-slate-200/80 dark:border-slate-800 shadow-sm"
          >
            <h3 className="text-xl font-bold mb-4 text-slate-900 dark:text-white">Secure Authentication Guidelines</h3>
            <p className="text-xs text-slate-600 dark:text-slate-300 mb-6 leading-relaxed">
              All portal access requires valid institutional credentials.
            </p>

            <div className="space-y-3">
              <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200/80 dark:border-slate-700 flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-lg bg-emerald-50 dark:bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 flex items-center justify-center font-bold">
                    <GraduationCap className="w-5 h-5" />
                  </div>
                  <div>
                    <p className="text-xs font-bold text-slate-900 dark:text-white">Student Portal Access</p>
                    <p className="text-[11px] text-slate-600 dark:text-slate-300">Requires Student ID & Email (e.g. name@gmail.com or student ID)</p>
                  </div>
                </div>
              </div>

              <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200/80 dark:border-slate-700 flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-lg bg-blue-50 dark:bg-blue-500/20 text-blue-600 dark:text-blue-400 flex items-center justify-center font-bold">
                    <BookOpen className="w-5 h-5" />
                  </div>
                  <div>
                    <p className="text-xs font-bold text-slate-900 dark:text-white">Faculty Portal Access</p>
                    <p className="text-[11px] text-slate-600 dark:text-slate-300">Requires Faculty ID & Secure Password Authentication</p>
                  </div>
                </div>
              </div>

              <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200/80 dark:border-slate-700 flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-lg bg-purple-50 dark:bg-purple-500/20 text-purple-600 dark:text-purple-400 flex items-center justify-center font-bold">
                    <ShieldCheck className="w-5 h-5" />
                  </div>
                  <div>
                    <p className="text-xs font-bold text-slate-900 dark:text-white">Administrator Portal Access</p>
                    <p className="text-[11px] text-slate-600 dark:text-slate-300">Restricted to IT staff and department heads via encrypted gateway.</p>
                  </div>
                </div>
              </div>
            </div>
          </motion.div>
        </div>
      </section>

      {/* Contact Authority Section */}
      <section id="contact-authority" className="py-20 bg-slate-50 dark:bg-slate-900/60 border-t border-slate-200/80 dark:border-slate-800">
        <div className="max-w-7xl mx-auto px-4 sm:px-6">
          <motion.div
            initial={{ opacity: 0, y: 15 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.5 }}
            className="text-center max-w-2xl mx-auto mb-12"
          >
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-blue-100 dark:bg-blue-950 text-blue-700 dark:text-blue-300 text-xs font-bold mb-3 border border-blue-200 dark:border-blue-800/80">
              Institutional Grievance & Administrative Redressal
            </div>
            <h2 className="text-3xl font-extrabold text-slate-900 dark:text-white tracking-tight">
              Contact Authority Directly
            </h2>
            <p className="text-sm text-slate-500 dark:text-slate-400 mt-2">
              Have academic disputes, late submission waiver petitions, or technical inquiries? Communicate directly with the Office of the Registrar and Grievance Cell.
            </p>
          </motion.div>

          <ContactAuthorityView isEmbeddedInLanding={true} />
        </div>
      </section>
    </main>
  );
};
