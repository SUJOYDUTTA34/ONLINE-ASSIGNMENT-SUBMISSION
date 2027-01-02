import React, { useState, useMemo, useLayoutEffect, useEffect, useCallback, useRef } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { findResource, resourceGroups, sections, shouldResetHomeScroll } from './navigation';
import { motion, AnimatePresence } from 'motion/react';
import { useAuth } from '../../context/AuthContext';
import { storage } from '../../services/storage';
import { TextBlockAnimation } from '@/components/ui/text-block-animation';
import { ShinyButton } from '@/components/ui/shiny-button';
import { SonarGrid } from '@/components/ui/sonar-grid';
import { ThreeGlassHero } from './ThreeGlassHero';
import webpageLogo from '../../assets/images/scholaris-logo.jpg';
import { ThemeToggle } from '../common/ThemeToggle';
import { ContactAuthorityView } from '../common/ContactAuthorityView';
import { AndroidDownloadLink } from '../common/AndroidDownloadLink';
import { HumanVerificationBox, HumanProofValue } from '../common/HumanVerificationBox';
import { PortalStatistics } from './PortalStatistics';
import { registerAndroidBackHandler } from '../../lib/mobile';

if (typeof window !== 'undefined') {
  gsap.registerPlugin(ScrollTrigger);
}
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
    if ('scrollRestoration' in window.history) {
      window.history.scrollRestoration = 'manual';
    }
    if (shouldResetHomeScroll(window.location.pathname, window.location.hash)) {
      window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
    }
  }, [resource]);

  const handleBrandClick = (e: React.MouseEvent<HTMLAnchorElement>) => {
    setMobileMenuOpen(false);
    if (resource) return;
    e.preventDefault();
    if (window.location.hash) {
      window.history.replaceState(null, '', '/');
    }
    window.scrollTo({ top: 0, left: 0, behavior: 'smooth' });
  };

  const handleSectionLinkClick = (e: React.MouseEvent<HTMLAnchorElement>, id: string) => {
    setMobileMenuOpen(false);
    if (resource) return;
    e.preventDefault();
    if (window.location.hash) {
      window.history.replaceState(null, '', '/');
    }
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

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
    <div className="min-h-dvh bg-[#F8F5FF] dark:bg-[#0B091E] text-[#1B133A] dark:text-[#F8F5FF] selection:bg-[#C93B04] selection:text-white pb-safe safe-inline font-body">
      {/* Main Navbar (8px grid + 60-30-10 dusk-violet-orange) */}
      <nav className="sticky top-0 z-40 pt-safe bg-[#F8F5FF]/95 dark:bg-[#0B091E]/95 backdrop-blur-md border-b border-[#5427B4]/15 dark:border-[#874FFF]/20">
        {/* Return to Dashboard Banner if user is logged in */}
        {isAuthenticated && user && (
          <div className="bg-[#5427B4] text-white text-xs font-semibold py-2 px-4 shadow-md flex items-center justify-between">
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
              className="px-4 py-1.5 rounded-lg bg-[#C93B04] hover:bg-[#A83002] text-white flex items-center gap-1.5 transition-all duration-200 hover:-translate-y-0.5 active:scale-[0.97] cursor-pointer"
            >
              <span>Return to {portalLabel}</span>
              <ArrowRight className="w-3.5 h-3.5 rtl:rotate-180" />
            </button>
          </div>
        )}
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          {/* Logo & Brand Identity */}
          <a
            href="/"
            onClick={handleBrandClick}
            className="flex items-center gap-2 sm:gap-4 min-w-0 rounded-xl focus-visible:outline-2 focus-visible:outline-[#874FFF]"
            aria-label="Scholaris Academic Home"
          >
            <div className="relative w-8 h-8 sm:w-10 sm:h-10 rounded-xl overflow-hidden shadow-xs border border-[#5427B4]/25 dark:border-[#874FFF]/40 bg-white flex items-center justify-center p-0.5 group shrink-0">
              <img
                src={webpageLogo}
                alt="Scholaris Academic Crest"
                className="w-full h-full object-cover rounded-[9px] transition-transform duration-300 group-hover:scale-105"
                referrerPolicy="no-referrer"
              />
              <svg className="sr-only" aria-hidden="true" viewBox="0 0 24 24">
                <title>Scholaris Academic Crest</title>
              </svg>
            </div>
            <div className="min-w-0">
              <span className="font-display text-base sm:text-xl font-bold tracking-tight text-[#1B133A] dark:text-[#F8F5FF] flex items-center gap-2 leading-none">
                Scholaris
                <span className="hidden sm:inline-block text-[10px] font-semibold px-2 py-0.5 rounded-full bg-[#ECE6FF] dark:bg-[#241054] text-[#5427B4] dark:text-[#C4B5FD] border border-[#5427B4]/20 dark:border-[#874FFF]/40 tracking-normal font-body">
                  Academic
                </span>
              </span>
              <p className="hidden sm:block text-[11px] font-semibold text-[#5427B4] dark:text-[#C4B5FD] uppercase tracking-wider mt-0.5 truncate">
                Online Assignment Submission System
              </p>
            </div>
          </a>

          {/* Desktop Navigation Links */}
          <div className="hidden lg:flex items-center gap-6 xl:gap-8 text-sm font-medium text-[#4C3F78] dark:text-[#D8CCFF]">
            {sections.map(({ id, title }) => (
              <a
                key={id}
                href={`/#${id}`}
                onClick={(e) => handleSectionLinkClick(e, id)}
                className="hover:text-[#5427B4] dark:hover:text-[#FDBA74] transition-colors whitespace-nowrap"
              >
                {title}
              </a>
            ))}
          </div>

          {/* Action Buttons & Mobile Menu Toggle */}
          <div className="flex items-center gap-2 sm:gap-4 shrink-0">
            <ThemeToggle
              id="landing-navbar-theme-toggle"
              variant="button"
              className="h-8 w-8 sm:h-10 sm:w-10"
            />
            {isAuthenticated && user ? (
              <ShinyButton
                id="landing-return-portal-nav-btn"
                type="button"
                variant="cta"
                size="compact"
                onClick={onReturnToPortal}
                icon={<ArrowRight className="w-3.5 h-3.5 rtl:rotate-180" />}
                className="hidden sm:inline-flex px-4 py-2 text-xs whitespace-nowrap"
              >
                <span className="inline-flex items-center gap-2">
                  <span className="w-2 h-2 rounded-full bg-emerald-300 animate-pulse" />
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
                  className="inline-flex px-4 py-2 text-xs whitespace-nowrap"
                >
                  Sign In
                </ShinyButton>
                <ShinyButton
                  id="landing-get-started-btn"
                  type="button"
                  variant="cta"
                  size="compact"
                  onClick={() => { setMobileMenuOpen(false); onOpenRegister(); }}
                  icon={<UserPlus className="w-3.5 h-3.5" />}
                  className="hidden sm:inline-flex px-4 py-2 text-xs whitespace-nowrap"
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
                  onClick={(e) => handleSectionLinkClick(e, id)}
                  className="block text-sm font-medium text-slate-700 dark:text-slate-200 py-1.5 hover:text-blue-600"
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
                      className="w-full py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-200 flex items-center justify-center gap-2"
                    >
                      <UserPlus className="w-4 h-4" />
                      Create Student Account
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
                    <a href={page.path} className="inline-flex min-h-6 items-center py-1 hover:text-white transition-colors">{page.title}</a>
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
  'Smart & Simple',
  'Submissions.',
];

const LiveActivityPreviewCard: React.FC = React.memo(() => {
  const { user, isAuthenticated } = useAuth();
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
  const [fbSuccessPulse, setFbSuccessPulse] = useState(false);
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

  // Real-time fetch on mount, window events, and 5s visible polling (scoped strictly to Live Preview)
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
      setFbSuccessPulse(true);
      window.setTimeout(() => {
        setFbSuccessPulse(false);
        setFeedbackFormOpen(false);
      }, 1100);
      setFbStatus({ type: 'success', text: 'Feedback published in real time!' });
      await refreshLivePreview();
    } finally {
      setFbSubmitting(false);
    }
  };

  return (
    <div className="mt-12 max-w-5xl mx-auto">
      <p className="mb-4 text-start text-[15px] font-medium text-[#D8CCFF]">
        Preview the student portal. Switch tabs to explore courses, submissions, and feedback.
      </p>
      <div className="relative rounded-3xl p-[1.5px] bg-gradient-to-br from-[#874FFF]/60 via-[#5427B4]/50 to-[#D9480F]/60 shadow-2xl shadow-[#0B091E]/60">
        <div className="rounded-[22px] overflow-hidden bg-white dark:bg-[#140E2E] text-[#1B133A] dark:text-[#F8F5FF] border border-[#5427B4]/20 dark:border-[#874FFF]/30">
          {/* Command Header with Real-Time Sync Indicator */}
          <div className="px-4 sm:px-6 py-4 bg-[#F8F5FF] dark:bg-[#1B123F] border-b border-[#5427B4]/15 dark:border-[#874FFF]/25 flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="flex items-center justify-between md:justify-start gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-950/70 border border-emerald-200 dark:border-emerald-700 text-emerald-700 dark:text-emerald-300 text-[10px] font-bold uppercase tracking-wider shrink-0">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 dark:bg-emerald-400 animate-pulse" />
                  Live
                </span>
                <span className="text-[11px] sm:text-xs text-[#4C3F78] dark:text-[#D8CCFF] font-mono truncate">
                  portal.campus.edu/live-activity-preview
                </span>
              </div>

              <button
                type="button"
                onClick={() => void refreshLivePreview()}
                disabled={liveSyncing}
                title="Refresh live activity now"
                className="p-2 rounded-lg bg-white dark:bg-[#140E2E] hover:bg-[#ECE6FF] dark:hover:bg-[#241054] border border-[#5427B4]/25 dark:border-[#874FFF]/35 text-[#5427B4] dark:text-[#C4B5FD] cursor-pointer disabled:opacity-50 shrink-0 transition-all duration-200 active:scale-[0.95]"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${liveSyncing ? 'animate-spin' : ''}`} />
              </button>
            </div>

            {/* Pill Segmented Tab Switcher */}
            <div className="grid grid-cols-3 sm:flex items-center gap-2 bg-[#ECE6FF]/80 dark:bg-[#0B091E] p-1.5 rounded-2xl border border-[#5427B4]/20 dark:border-[#874FFF]/25">
              <button
                id="live-tab-courses"
                type="button"
                onClick={() => handleSelectLiveTab('courses')}
                className={`px-3 sm:px-4 py-2 rounded-xl text-[11px] sm:text-xs font-semibold transition-all duration-200 active:scale-[0.97] cursor-pointer flex items-center justify-center gap-1.5 whitespace-nowrap ${
                  liveTab === 'courses'
                    ? 'bg-[#5427B4] text-white shadow-sm'
                    : 'text-[#35177A] dark:text-[#E5DAFF] hover:bg-white dark:hover:bg-[#1B123F]'
                }`}
              >
                <BookOpen className="w-3.5 h-3.5 shrink-0" />
                <span>Courses</span>
                <span
                  className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold ${
                    liveTab === 'courses'
                      ? 'bg-white/20 text-white'
                      : 'bg-[#5427B4]/10 dark:bg-[#241054] text-[#5427B4] dark:text-[#C4B5FD]'
                  }`}
                >
                  {coursesList.length}
                </span>
              </button>
              <button
                id="live-tab-submissions"
                type="button"
                onClick={() => handleSelectLiveTab('submissions')}
                className={`px-3 sm:px-4 py-2 rounded-xl text-[11px] sm:text-xs font-semibold transition-all duration-200 active:scale-[0.97] cursor-pointer flex items-center justify-center gap-1.5 whitespace-nowrap ${
                  liveTab === 'submissions'
                    ? 'bg-[#5427B4] text-white shadow-sm'
                    : 'text-[#35177A] dark:text-[#E5DAFF] hover:bg-white dark:hover:bg-[#1B123F]'
                }`}
              >
                <Receipt className="w-3.5 h-3.5 shrink-0" />
                <span>Submissions</span>
                <span
                  className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold ${
                    liveTab === 'submissions'
                      ? 'bg-white/20 text-white'
                      : 'bg-[#5427B4]/10 dark:bg-[#241054] text-[#5427B4] dark:text-[#C4B5FD]'
                  }`}
                >
                  {stats.totalSubmissions}
                </span>
              </button>
              <button
                id="live-tab-feedback"
                type="button"
                onClick={() => handleSelectLiveTab('feedback')}
                className={`px-3 sm:px-4 py-2 rounded-xl text-[11px] sm:text-xs font-semibold transition-all duration-200 active:scale-[0.97] cursor-pointer flex items-center justify-center gap-1.5 whitespace-nowrap ${
                  liveTab === 'feedback'
                    ? 'bg-[#5427B4] text-white shadow-sm'
                    : 'text-[#35177A] dark:text-[#E5DAFF] hover:bg-white dark:hover:bg-[#1B123F]'
                }`}
              >
                <MessageSquare className="w-3.5 h-3.5 shrink-0" />
                <span>Feedback</span>
                <span
                  className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold ${
                    liveTab === 'feedback'
                      ? 'bg-white/20 text-white'
                      : 'bg-[#5427B4]/10 dark:bg-[#241054] text-[#5427B4] dark:text-[#C4B5FD]'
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
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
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
                      <h4 className="text-sm font-bold text-slate-900 dark:text-white line-clamp-2">
                        {(course.courseName || course.title)
                          ?.replace(/^DBMS$/, 'Database Management Systems')
                          .replace(/^Microprocessor Microcontroller$/, 'Microprocessors & Microcontrollers')}
                      </h4>
                      <p className="text-[11px] text-slate-600 dark:text-slate-300 mt-0.5 font-medium">
                        {course.departmentName || 'Academic Department'}
                      </p>
                      <p className="text-xs text-slate-700 dark:text-slate-200 mt-2 line-clamp-2 leading-relaxed">
                        {course.description?.replace('Matrix Inversion, Root finding, and Numerical Integration.', 'Matrix Inversion, Root Finding, and Numerical Integration.')}
                      </p>
                    </div>
                    <div className="mt-4 pt-3 border-t border-slate-200/80 dark:border-slate-700 flex items-center justify-between text-xs">
                      <span className="text-slate-600 dark:text-slate-300 font-medium truncate">
                        Instructor: <strong className="text-slate-900 dark:text-white">{course.facultyName || 'TBA'}</strong>
                      </span>
                      <span className="font-bold text-blue-700 dark:text-cyan-300 shrink-0 ms-2">
                        Sem {course.semester || 1}
                      </span>
                    </div>
                  </div>
                ))}
                {coursesList.length === 0 && (
                  <div className="col-span-full text-center py-10 text-slate-600 dark:text-slate-300 text-sm">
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
                <div className="flex flex-wrap items-center justify-between gap-4 px-4 py-3 rounded-xl bg-[#ECE6FF] dark:bg-[#241054]/70 border border-[#5427B4]/20 dark:border-[#874FFF]/35">
                  <div className="text-xs text-[#1B133A] dark:text-[#F8F5FF]">
                    <span className="font-bold">Live Faculty &amp; Student Feedback</span>
                    <span className="text-[#4C3F78] dark:text-[#CFC3F7] ms-2">({feedbackList.length} total entries)</span>
                  </div>
                  <button
                    id="landing-give-feedback-btn"
                    type="button"
                    onClick={() => {
                      setFeedbackFormOpen((prev) => !prev);
                      setFbStatus(null);
                    }}
                    className="px-4 py-2 rounded-xl bg-[#C93B04] hover:bg-[#A83002] text-white text-xs font-bold shadow-sm flex items-center gap-1.5 cursor-pointer transition-all duration-200 hover:-translate-y-0.5 active:scale-[0.97]"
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
                    className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 space-y-3 text-start shadow-xs"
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
                        disabled={fbSubmitting || fbSuccessPulse}
                        className={`px-4 py-2 rounded-xl text-white text-xs font-bold flex items-center gap-2 transition-all duration-200 hover:-translate-y-0.5 active:scale-[0.97] cursor-pointer disabled:opacity-70 ${
                          fbSuccessPulse
                            ? 'bg-emerald-600 shadow-md shadow-emerald-600/25'
                            : 'bg-[#C93B04] hover:bg-[#A83002] shadow-md shadow-orange-700/20'
                        }`}
                      >
                        {fbSuccessPulse ? (
                          <>
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>Published!</span>
                          </>
                        ) : (
                          <>
                            <Send className="w-3.5 h-3.5" />
                            <span>{fbSubmitting ? 'Publishing...' : 'Submit Feedback Live'}</span>
                          </>
                        )}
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
    </div>
  );
});

const HomeSections: React.FC<LandingPageProps & { portalLabel: string }> = ({
  onOpenLogin, onOpenRegister, onReturnToPortal, portalLabel,
}) => {
  const { user, isAuthenticated } = useAuth();
  const [howItWorksRole, setHowItWorksRole] = useState<'student' | 'faculty'>('student');
  const [dayProgress, setDayProgress] = useState(0);
  const [heroTotals, setHeroTotals] = useState(() => {
    const cached = storage.getCachedPublicLiveActivity();
    const local = storage.getSystemStats();
    return {
      submissions: cached?.stats?.totalSubmissions ?? local.totalSubmissions,
      courses: cached?.stats?.totalCourses ?? local.totalCourses,
    };
  });

  const scrollStageRef = useRef<HTMLElement>(null);
  const nightSkyRef = useRef<HTMLDivElement>(null);
  const dawnGlowRef = useRef<HTMLDivElement>(null);
  const moonOrbRef = useRef<HTMLDivElement>(null);
  const sunOrbRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const syncHeroStats = (ev?: Event) => {
      const detail = (ev as CustomEvent<PublicLiveActivityPayload> | undefined)?.detail;
      const local = storage.getSystemStats();
      setHeroTotals({
        submissions: detail?.stats?.totalSubmissions ?? local.totalSubmissions,
        courses: detail?.stats?.totalCourses ?? local.totalCourses,
      });
    };
    window.addEventListener('oass:live-activity-updated', syncHeroStats);
    window.addEventListener('oass:db-synced', syncHeroStats);
    return () => {
      window.removeEventListener('oass:live-activity-updated', syncHeroStats);
      window.removeEventListener('oass:db-synced', syncHeroStats);
    };
  }, []);

  // Browser fragment navigation can run before React restores the session.
  useLayoutEffect(() => {
    const id = window.location.hash.slice(1);
    if (sections.some(section => section.id === id)) {
      document.getElementById(id)?.scrollIntoView();
    }
  }, []);

  // GSAP ScrollTrigger Night-to-Day cinematic sky transition
  useLayoutEffect(() => {
    const root = scrollStageRef.current;
    if (!root || typeof window === 'undefined') return;

    const prefersReducedMotion = window.matchMedia?.(
      '(prefers-reduced-motion: reduce)'
    ).matches;

    if (prefersReducedMotion) {
      setDayProgress(0.65);
      return;
    }

    const ctx = gsap.context(() => {
      const transitionTrigger = '#night-to-day-horizon';
      if (nightSkyRef.current) {
        gsap.to(nightSkyRef.current, {
          opacity: 0,
          ease: 'none',
          scrollTrigger: {
            trigger: transitionTrigger,
            start: 'top 90%',
            end: 'bottom 15%',
            scrub: 0.7,
            onUpdate: (self) => {
              const quantized = Math.round(self.progress * 20) / 20;
              setDayProgress((prev) => (prev === quantized ? prev : quantized));
            },
          },
        });
      }

      if (dawnGlowRef.current) {
        gsap.fromTo(
          dawnGlowRef.current,
          { opacity: 0.15, scale: 0.92 },
          {
            opacity: 1,
            scale: 1.08,
            ease: 'none',
            scrollTrigger: {
              trigger: transitionTrigger,
              start: 'top 92%',
              end: 'bottom 15%',
              scrub: 0.7,
            },
          }
        );
      }

      if (moonOrbRef.current) {
        gsap.to(moonOrbRef.current, {
          y: 72,
          opacity: 0,
          scale: 0.75,
          ease: 'none',
          scrollTrigger: {
            trigger: transitionTrigger,
            start: 'top 95%',
            end: 'bottom 35%',
            scrub: 0.7,
          },
        });
      }

      if (sunOrbRef.current) {
        gsap.fromTo(
          sunOrbRef.current,
          { y: 64, opacity: 0.1, scale: 0.8 },
          {
            y: -12,
            opacity: 1,
            scale: 1.05,
            ease: 'none',
            scrollTrigger: {
              trigger: transitionTrigger,
              start: 'top 95%',
              end: 'bottom 20%',
              scrub: 0.7,
            },
          }
        );
      }

      gsap.from('.scholaris-feature-card', {
        y: 24,
        opacity: 0,
        duration: 0.45,
        stagger: 0.06,
        ease: 'power2.out',
        clearProps: 'transform,opacity',
        scrollTrigger: {
          trigger: '#features',
          start: 'top 80%',
          once: true,
        },
      });
    }, scrollStageRef);

    return () => ctx.revert();
  }, []);

  const studentSteps = [
    { num: '01', title: 'Sign In to Portal', desc: 'Secure single-sign-on using institutional student ID and academic credentials.' },
    { num: '02', title: 'View Assignment Rubrics', desc: 'Review deadlines, instructions, allowed formats (PDF, DOCX, ZIP), and downloadable materials.' },
    { num: '03', title: 'Upload Your Work', desc: 'Drag and drop your files with instant checks for supported file types and size limits.' },
    { num: '04', title: 'Submit with Confirmation', desc: 'Confirm your submission to get an immediate timestamp and downloadable receipt.' },
    { num: '05', title: 'Track Status in Real Time', desc: 'Track whether your work is on time, subject to late penalties, or pending instructor review.' },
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
      color: 'text-[#5427B4] dark:text-[#C4B5FD] bg-[#ECE6FF] dark:bg-[#241054]/80',
    },
    {
      icon: Clock,
      title: 'Deadline Tracking',
      desc: 'Real-time countdowns, automatic late submission penalties, and 12-hour reminder settings.',
      color: 'text-[#D9480F] dark:text-[#FDBA74] bg-orange-50 dark:bg-orange-950/50',
    },
    {
      icon: ShieldCheck,
      title: 'Secure Cloud Storage',
      desc: 'Private file storage, upload verification checks, and permission-based access.',
      color: 'text-[#5427B4] dark:text-[#C4B5FD] bg-[#ECE6FF] dark:bg-[#241054]/80',
    },
    {
      icon: Award,
      title: 'Online Grading',
      desc: 'Standardized mark entry, audit-trailed grade revisions, and automatic percentage calculations.',
      color: 'text-[#D9480F] dark:text-[#FDBA74] bg-orange-50 dark:bg-orange-950/50',
    },
    {
      icon: MessageSquare,
      title: 'Faculty Feedback',
      desc: 'Rich inline commentary, rubric scoring, and actionable evaluation notes directly for students.',
      color: 'text-[#5427B4] dark:text-[#C4B5FD] bg-[#ECE6FF] dark:bg-[#241054]/80',
    },
    {
      icon: History,
      title: 'Submission History',
      desc: 'Complete version history, archival records, and downloadable submission receipts.',
      color: 'text-[#D9480F] dark:text-[#FDBA74] bg-orange-50 dark:bg-orange-950/50',
    },
    {
      icon: Bell,
      title: 'Instant Notifications',
      desc: 'Automated in-app alerts and email notifications for assignments, deadlines, and grade releases.',
      color: 'text-[#5427B4] dark:text-[#C4B5FD] bg-[#ECE6FF] dark:bg-[#241054]/80',
    },
    {
      icon: TrendingUp,
      title: 'Student Progress Tracking',
      desc: 'Comprehensive GPA monitoring, course-by-course analytics, and historical grade trends.',
      color: 'text-[#D9480F] dark:text-[#FDBA74] bg-orange-50 dark:bg-orange-950/50',
    },
  ];

  return (
    <main
      ref={scrollStageRef}
      className={`relative overflow-x-clip bg-[#F8F5FF] dark:bg-[#120D29] ${
        isAuthenticated ? '[&>section[id]]:scroll-mt-36' : '[&>section[id]]:scroll-mt-20'
      }`}
    >
      {/* Hero Stage: Night Dusk Sky + Three.js 3D Glass Card + 124px / 30px / 26px Scale */}
      <section
        id="hero-stage"
        className="relative overflow-hidden bg-[#0B091E] text-[#F8F5FF] pt-12 pb-12 lg:pt-12 lg:pb-16"
      >
        {/* Night Sky Ambient Layer scrubbed by GSAP ScrollTrigger */}
        <div
          ref={nightSkyRef}
          className="absolute inset-0 pointer-events-none bg-[radial-gradient(ellipse_at_top_left,rgba(84,39,180,0.48),transparent_58%),radial-gradient(ellipse_at_bottom_right,rgba(217,72,15,0.22),transparent_55%)]"
          aria-hidden="true"
        />
        <SonarGrid
          spacing={32}
          dotSize={1.25}
          dotColor="rgba(236, 230, 255, 0.14)"
          ringColor="rgba(135, 79, 255, "
          enableClick
          enableHover={false}
          ambientInterval={4500}
          className="absolute inset-0 z-0"
        />

        <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 space-y-8">
          {/* Eyebrow + 124px Fluid Headline */}
          <div className="space-y-4">
            <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-[#241054]/80 border border-[#874FFF]/40 text-[#E5DAFF] font-display text-[length:var(--type-display-label)] font-semibold leading-none">
              <Sparkles className="w-5 h-5 text-[#F97316]" aria-hidden="true" />
              <span>Modern Assignment Platform</span>
            </div>

            <TextBlockAnimation
              text={HERO_HEADING_LINES}
              blockColor="#874FFF"
              duration={0.42}
              stagger={0.1}
              triggerOnView={false}
              textClassName="font-display text-[length:var(--type-display-headline)] font-bold text-[#F8F5FF] tracking-tight leading-[0.94]"
            />
          </div>

          {/* 2-Column Hero Split: Left 30px Body + 10% Orange CTAs, Right Three.js 3D Glass Card */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
            <div className="lg:col-span-6 space-y-6 text-start">
              <p className="font-body text-[length:var(--type-display-body)] text-[#DDD2FF] leading-snug max-w-2xl">
                Submit assignments, manage deadlines, track grades, and communicate with faculty — all from one secure platform.
              </p>

              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-4">
                {isAuthenticated && user ? (
                  <ShinyButton
                    id="hero-return-portal-btn"
                    variant="cta"
                    size="lg"
                    onClick={onReturnToPortal}
                    icon={<ArrowRight className="w-5 h-5 rtl:rotate-180" />}
                    className="w-full sm:w-auto"
                  >
                    Go to My {portalLabel} ({user.name})
                  </ShinyButton>
                ) : (
                  <>
                    <ShinyButton
                      id="hero-student-portal-btn"
                      variant="cta"
                      size="lg"
                      onClick={onOpenRegister}
                      icon={<GraduationCap className="w-5 h-5" />}
                      disableShimmer={false}
                      className="w-full sm:w-auto"
                    >
                      Create Student Account
                    </ShinyButton>

                    <ShinyButton
                      id="hero-faculty-portal-btn"
                      variant="outline"
                      size="lg"
                      onClick={onOpenLogin}
                      icon={<BookOpen className="w-5 h-5" />}
                      className="w-full sm:w-auto bg-white/10 hover:bg-white/20 text-[#F8F5FF] border-[#874FFF]/50 hover:border-[#F8F5FF]/70"
                    >
                      Sign In
                    </ShinyButton>
                  </>
                )}
              </div>

              <div className="pt-2">
                <AndroidDownloadLink placement="hero" />
              </div>
            </div>

            <div className="lg:col-span-6">
              <ThreeGlassHero
                totalSubmissions={heroTotals.submissions}
                totalCourses={heroTotals.courses}
                dayProgress={dayProgress}
              />
            </div>
          </div>

          <LiveActivityPreviewCard />
        </div>
      </section>

      {/* GSAP ScrollTrigger Night-to-Day Celestial Horizon Bridge */}
      <div
        id="night-to-day-horizon"
        className="relative overflow-hidden py-12 px-4 sm:px-6 bg-gradient-to-b from-[#0B091E] via-[#5427B4]/45 to-[#F8F5FF] dark:from-[#0B091E] dark:via-[#2D1466] dark:to-[#120D29]"
      >
        <div
          ref={dawnGlowRef}
          className="pointer-events-none absolute inset-x-0 bottom-0 h-48 bg-[radial-gradient(ellipse_at_bottom,rgba(249,115,22,0.34),transparent_70%)]"
          aria-hidden="true"
        />
        <div className="relative z-10 max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-6">
          <div className="flex items-center gap-4">
            <div
              ref={moonOrbRef}
              className="w-12 h-12 rounded-full bg-gradient-to-br from-[#C4B5FD] to-[#5427B4] shadow-lg shadow-[#874FFF]/40 border border-white/30"
              aria-hidden="true"
            />
            <div
              ref={sunOrbRef}
              className="w-12 h-12 rounded-full bg-gradient-to-br from-[#FDBA74] via-[#F97316] to-[#D9480F] shadow-lg shadow-orange-500/45 border border-amber-200/60"
              aria-hidden="true"
            />
            <div className="text-start">
              <p className="font-display text-[length:var(--type-display-label)] font-semibold text-white drop-shadow-xs">
                From Dusk Submission to Dawn Evaluation
              </p>
              <p className="text-sm text-[#ECE6FF]/90">
                Seamless academic workflows across midnight deadlines and daytime grading.
              </p>
            </div>
          </div>

          <div
            className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-white/15 backdrop-blur-md border border-white/25 text-xs font-semibold text-white tabular-nums"
            aria-hidden="true"
          >
            <span>Submission window</span>
            <span className="font-mono">{Math.round(dayProgress * 100)}%</span>
          </div>
        </div>
      </div>

      <PortalStatistics />

      {/* Features Cards Grid (8px Grid + 60-30-10 Dusk Day) */}
      <section id="features" className="py-12 lg:py-16 max-w-7xl mx-auto px-4 sm:px-6">
        <div className="text-start max-w-3xl mb-12 space-y-4">
          <h2 className="font-display text-[length:var(--type-display-label)] font-semibold uppercase tracking-wide text-[#5427B4] dark:text-[#C4B5FD]">
            Enterprise Academic Features
          </h2>
          <div>
            <TextBlockAnimation
              text="Engineered for Modern Universities"
              blockColor="#5427B4"
              textClassName="font-display text-3xl sm:text-4xl font-bold text-[#1B133A] dark:text-[#F8F5FF]"
            />
          </div>
          <p className="font-body text-[length:var(--type-display-body)] text-[#4C3F78] dark:text-[#D8CCFF] leading-snug">
            Designed to eliminate submission friction, prevent lost assignments, and ensure transparent grading.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
          {features.map((f, i) => {
            const Icon = f.icon;
            return (
              <div
                key={i}
                className="scholaris-feature-card p-6 rounded-2xl bg-white dark:bg-[#1B123F]/80 border border-[#5427B4]/15 dark:border-[#874FFF]/25 shadow-xs transition-all duration-200 hover:-translate-y-1 hover:border-[#5427B4]/45 hover:shadow-md"
              >
                <div className={`w-12 h-12 rounded-xl flex items-center justify-center mb-4 ${f.color}`}>
                  <Icon className="w-6 h-6" />
                </div>
                <h3 className="font-display text-lg font-bold text-[#1B133A] dark:text-[#F8F5FF] mb-2">
                  {f.title}
                </h3>
                <p className="text-sm text-[#4C3F78] dark:text-[#CFC3F7] leading-relaxed">
                  {f.desc}
                </p>
              </div>
            );
          })}
        </div>
      </section>

      {/* How It Works Section */}
      <section id="how-it-works" className="py-12 lg:py-16 bg-[#ECE6FF]/70 dark:bg-[#181038]/80 border-y border-[#5427B4]/15 dark:border-[#874FFF]/20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6">
          <div className="text-start max-w-2xl mb-12 space-y-4">
            <h2 className="font-display text-[length:var(--type-display-label)] font-semibold uppercase tracking-wide text-[#5427B4] dark:text-[#C4B5FD]">
              Streamlined Workflows
            </h2>
            <p className="font-display text-3xl sm:text-4xl font-bold text-[#1B133A] dark:text-[#F8F5FF]">
              How It Works
            </p>
            <p className="font-body text-[length:var(--type-display-body)] text-[#4C3F78] dark:text-[#D8CCFF] leading-snug">
              Step-by-step walkthroughs for both students and faculty.
            </p>

            {/* Role Switcher Pill */}
            <div role="group" aria-label="Workflow view" className="mt-4 inline-grid grid-cols-2 rounded-full bg-white/80 dark:bg-[#0B091E] p-2 border border-[#5427B4]/20">
              {(['student', 'faculty'] as const).map(role => (
                <button
                  key={role}
                  type="button"
                  aria-pressed={howItWorksRole === role}
                  onClick={() => setHowItWorksRole(role)}
                  className="relative rounded-full px-4 sm:px-6 py-2 text-xs font-semibold text-[#4C3F78] dark:text-[#D8CCFF] aria-pressed:text-white cursor-pointer focus-visible:outline-2 focus-visible:outline-[#874FFF] transition-transform active:scale-[0.97]"
                >
                  {howItWorksRole === role && (
                    <motion.span
                      layoutId="workflow-selection"
                      aria-hidden="true"
                      transition={{ duration: 0.2 }}
                      className="absolute inset-0 rounded-full bg-[#5427B4] shadow-sm"
                    />
                  )}
                  <span className="relative">
                    {role === 'student' ? `View Student Steps (${studentSteps.length})` : `View Faculty Steps (${facultySteps.length})`}
                  </span>
                </button>
              ))}
            </div>
          </div>

          <div
            key={howItWorksRole}
            className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6"
          >
            {(howItWorksRole === 'student' ? studentSteps : facultySteps).map((step, idx) => (
              <div
                key={idx}
                className="p-6 rounded-2xl bg-white dark:bg-[#1B123F]/85 border border-[#5427B4]/15 dark:border-[#874FFF]/25 relative shadow-xs transition-all duration-200 hover:-translate-y-0.5 hover:border-[#5427B4]/40"
              >
                <span className="font-display text-2xl font-bold text-[#D9480F] dark:text-[#F97316] mb-4 block">
                  {step.num}
                </span>
                <h3 className="font-display text-lg font-bold text-[#1B133A] dark:text-[#F8F5FF] mb-2">
                  {step.title}
                </h3>
                <p className="text-sm text-[#4C3F78] dark:text-[#CFC3F7] leading-relaxed">
                  {step.desc}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* About & Trust Section */}
      <section id="about" className="py-12 lg:py-16 max-w-7xl mx-auto px-4 sm:px-6">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-12 items-center">
          <div className="space-y-6">
            <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-[#ECE6FF] dark:bg-[#241054] text-[#5427B4] dark:text-[#C4B5FD] font-display text-[length:var(--type-display-label)] font-semibold border border-[#5427B4]/20 dark:border-[#874FFF]/35">
              <ShieldCheck className="w-5 h-5 text-[#D9480F]" />
              About Scholaris
            </div>
            <h2 className="font-display text-3xl sm:text-4xl font-bold text-[#1B133A] dark:text-[#F8F5FF] tracking-tight">
              Built Specifically for Academic Integrity and Rigor
            </h2>
            <p className="font-body text-[length:var(--type-display-body)] text-[#4C3F78] dark:text-[#D8CCFF] leading-snug">
              Scholaris brings coursework, submissions, and feedback together. Students can track deadlines and review grades, while faculty can manage assignments and assess submitted work.
            </p>

            <ul className="space-y-4">
              {[
                'Submission timestamps for deadline tracking',
                'Downloadable submission receipts',
                'Dedicated, role-based access for students, faculty, and administrators',
                'Grade history and administrative audit logs',
              ].map((item, i) => (
                <li key={i} className="flex items-start gap-4 text-sm text-[#2E2356] dark:text-[#E5DAFF] font-medium">
                  <CheckCircle2 className="w-5 h-5 text-[#5427B4] dark:text-[#874FFF] shrink-0 mt-0.5" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-4 w-full sm:w-auto">
              <ShinyButton
                id="about-institutional-login-btn"
                variant="cta"
                size="lg"
                onClick={onOpenLogin}
                icon={<LogIn className="w-4 h-4" />}
                className="w-full sm:w-auto"
              >
                Sign in with institution
              </ShinyButton>
              <ShinyButton
                id="about-join-portal-btn"
                variant="outline"
                size="lg"
                onClick={onOpenRegister}
                icon={<UserPlus className="w-4 h-4" />}
                className="w-full sm:w-auto"
              >
                Register institution
              </ShinyButton>
            </div>
          </div>

          <div
            className="p-8 rounded-2xl bg-white dark:bg-[#1B123F]/85 text-[#1B133A] dark:text-[#F8F5FF] border border-[#5427B4]/20 dark:border-[#874FFF]/30 shadow-xs space-y-6"
          >
            <div>
              <h3 className="font-display text-xl font-bold mb-2">Secure Authentication Guidelines</h3>
              <p className="text-sm text-[#4C3F78] dark:text-[#CFC3F7] leading-relaxed">
                All portal access requires valid institutional credentials.
              </p>
            </div>

            <ul className="space-y-4">
              <li className="flex items-start gap-4">
                <GraduationCap aria-hidden="true" className="w-5 h-5 shrink-0 text-[#5427B4] dark:text-[#874FFF]" />
                <div>
                  <p className="text-sm font-bold">Student Portal Access</p>
                  <p className="text-xs text-[#4C3F78] dark:text-[#CFC3F7]">Sign in with your student ID, registered email (e.g., student@scholaris.edu), or phone number.</p>
                </div>
              </li>

              <li className="flex items-start gap-4">
                <BookOpen aria-hidden="true" className="w-5 h-5 shrink-0 text-[#D9480F] dark:text-[#F97316]" />
                <div>
                  <p className="text-sm font-bold">Faculty Portal Access</p>
                  <p className="text-xs text-[#4C3F78] dark:text-[#CFC3F7]">Sign in with your faculty ID and institutional password.</p>
                </div>
              </li>

              <li className="flex items-start gap-4">
                <ShieldCheck aria-hidden="true" className="w-5 h-5 shrink-0 text-[#5427B4] dark:text-[#874FFF]" />
                <div>
                  <p className="text-sm font-bold">Administrator Portal Access</p>
                  <p className="text-xs text-[#4C3F78] dark:text-[#CFC3F7]">Restricted to IT staff and department heads via encrypted gateway.</p>
                </div>
              </li>
            </ul>
          </div>
        </div>
      </section>

      {/* Contact Authority Section */}
      <section id="contact-authority" className="py-12 lg:py-16 bg-[#ECE6FF]/50 dark:bg-[#161036]/80 border-t border-[#5427B4]/15 dark:border-[#874FFF]/20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6">
          <div className="text-start max-w-2xl mb-12 space-y-4">
            <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-[#ECE6FF] dark:bg-[#241054] text-[#5427B4] dark:text-[#C4B5FD] font-display text-[length:var(--type-display-label)] font-semibold border border-[#5427B4]/20 dark:border-[#874FFF]/35">
              Academic Disputes & Inquiries
            </div>
            <h2 className="font-display text-3xl sm:text-4xl font-bold text-[#1B133A] dark:text-[#F8F5FF] tracking-tight">
              Contact the Office of the Registrar
            </h2>
            <p className="font-body text-[length:var(--type-display-body)] text-[#4C3F78] dark:text-[#D8CCFF] leading-snug">
              Have an academic dispute, late submission waiver, or technical issue? Contact the Registrar and Grievance team directly.
            </p>
          </div>

          <ContactAuthorityView isEmbeddedInLanding={true} />
        </div>
      </section>
    </main>
  );
};
