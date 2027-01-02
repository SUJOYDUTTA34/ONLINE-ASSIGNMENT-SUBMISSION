import React, { useState, useEffect, Suspense, lazy } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { WifiOff, Loader2 } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useNotifications } from '../../context/NotificationContext';
import { storage } from '../../services/storage';
import { subscribeServerWaking } from '../../services/dbSync';
import { Header } from './Header';
import { Sidebar } from './Sidebar';
import { MobileBottomNav } from './MobileBottomNav';
import { DocumentScanner } from '../mobile/DocumentScanner';
import {
  isNativeMobileApp,
  MobileDeepLinkTarget,
  registerAndroidBackHandler,
  registerExitPromptHandler,
  useNetworkStatus,
} from '../../lib/mobile';

// Code-split Role Dashboards so each role only loads code it needs
const StudentDashboard = lazy(() =>
  import('../student/StudentDashboard').then((m) => ({ default: m.StudentDashboard }))
);
const FacultyDashboard = lazy(() =>
  import('../faculty/FacultyDashboard').then((m) => ({ default: m.FacultyDashboard }))
);
const AdminDashboard = lazy(() =>
  import('../admin/AdminDashboard').then((m) => ({ default: m.AdminDashboard }))
);

// Student Views
import { StudentAssignments } from '../student/StudentAssignments';
import { StudentSubmissions } from '../student/StudentSubmissions';
import { StudentGrades } from '../student/StudentGrades';
import { StudentCourses } from '../student/StudentCourses';
import { SubmitAssignmentModal } from '../student/SubmitAssignmentModal';
import { AssignmentDetailsModal } from '../student/AssignmentDetailsModal';
import { SelectAssignmentModal } from '../student/SelectAssignmentModal';

// Faculty Views
import { FacultyAssignments } from '../faculty/FacultyAssignments';
import { FacultySubmissions } from '../faculty/FacultySubmissions';
import { FacultyCourses } from '../faculty/FacultyCourses';
import { FacultyAnalytics } from '../faculty/FacultyAnalytics';
import { CreateAssignmentModal } from '../faculty/CreateAssignmentModal';

// Admin Views
import { UserManagement } from '../admin/UserManagement';
import { CourseManagement } from '../admin/CourseManagement';
import { DepartmentManagement } from '../admin/DepartmentManagement';
import { AuditLogsView } from '../admin/AuditLogsView';
import { VisitorLogsView } from '../admin/VisitorLogsView';
import { SystemReportsView } from '../admin/SystemReportsView';

// Common Views
import { UserProfileView } from '../common/UserProfileView';
import { SettingsView } from '../common/SettingsView';
import { NotificationsView } from '../common/NotificationsView';
import { ContactAuthorityView } from '../common/ContactAuthorityView';
import { FeedbackHubView } from '../common/FeedbackHubView';

import { Assignment, Submission } from '../../types';

interface LayoutProps {
  onLogoutToLanding: () => void;
  onGoHome?: () => void;
  deepLinkTarget?: MobileDeepLinkTarget | null;
  onConsumeDeepLink?: () => void;
}

export const Layout: React.FC<LayoutProps> = ({
  onLogoutToLanding,
  onGoHome,
  deepLinkTarget,
  onConsumeDeepLink,
}) => {
  const { user } = useAuth();
  const { showToast } = useNotifications();
  const { isOnline } = useNetworkStatus();
  const [isServerWaking, setIsServerWaking] = useState(false);
  const tabStorageKey = user ? `oass_active_tab_${user.id}` : '';
  const [activeTab, setActiveTab] = useState<string>(() => {
    if (!tabStorageKey) return 'dashboard';
    try {
      return sessionStorage.getItem(tabStorageKey) || 'dashboard';
    } catch {
      return 'dashboard';
    }
  });
  const [mobileOpen, setMobileOpen] = useState(false);
  const [scannerOpen, setScannerOpen] = useState(false);
  const [, setSyncTick] = useState(0);

  useEffect(() => {
    return subscribeServerWaking(setIsServerWaking);
  }, []);

  useEffect(() => {
    if (!tabStorageKey) return;
    try {
      const saved = sessionStorage.getItem(tabStorageKey);
      if (saved) setActiveTab(saved);
    } catch {}
  }, [tabStorageKey]);

  useEffect(() => {
    const onSynced = () => setSyncTick((t) => t + 1);
    const triggerSync = () => {
      if (!isOnline) return;
      if (typeof document === 'undefined' || document.visibilityState === 'visible') {
        void storage.syncFromDatabase();
      }
    };
    const onStorage = (ev: StorageEvent) => {
      if (
        !ev.key ||
        ev.key === 'oass_submissions_v1' ||
        ev.key === 'oass_assignments_v1' ||
        ev.key === 'oass_users_v1'
      ) {
        setSyncTick((t) => t + 1);
      }
    };

    window.addEventListener('oass:db-synced', onSynced);
    window.addEventListener('oass:submissions-updated', onSynced);
    window.addEventListener('oass:feedback-updated', onSynced);
    window.addEventListener('focus', triggerSync);
    window.addEventListener('storage', onStorage);
    document.addEventListener('visibilitychange', triggerSync);

    // Background polling every 12 seconds while visible, paused automatically while offline
    triggerSync();
    const intervalId = window.setInterval(triggerSync, 12000);

    return () => {
      window.removeEventListener('oass:db-synced', onSynced);
      window.removeEventListener('oass:submissions-updated', onSynced);
      window.removeEventListener('oass:feedback-updated', onSynced);
      window.removeEventListener('focus', triggerSync);
      window.removeEventListener('storage', onStorage);
      document.removeEventListener('visibilitychange', triggerSync);
      window.clearInterval(intervalId);
    };
  }, [isOnline]);

  // Student Modals
  const [submitModalAssignment, setSubmitModalAssignment] = useState<Assignment | null>(null);
  const [detailsModalAssignment, setDetailsModalAssignment] = useState<Assignment | null>(null);
  const [selectAssignmentModalOpen, setSelectAssignmentModalOpen] = useState(false);
  const [assignmentCourseFilter, setAssignmentCourseFilter] = useState<string>('ALL');

  // Faculty Modals & State
  const [createAssignmentOpen, setCreateAssignmentOpen] = useState(false);
  const [selectedSubmissionToGrade, setSelectedSubmissionToGrade] = useState<Submission | null>(null);

  // Admin Modals
  const [adminAddUserOpen, setAdminAddUserOpen] = useState(false);
  const [adminAddCourseOpen, setAdminAddCourseOpen] = useState(false);

  // Route notification / app deep links directly to Assignment, Submission, or Grades
  useEffect(() => {
    if (!deepLinkTarget || !user) return;

    let resolvedTab = deepLinkTarget.tab;
    if (user.role === 'admin') {
      if (resolvedTab === 'assignments') resolvedTab = 'assignments-admin';
      if (resolvedTab === 'submissions' || resolvedTab === 'my-submissions' || resolvedTab === 'grading' || resolvedTab === 'grades') {
        resolvedTab = 'submissions-admin';
      }
    } else if (user.role === 'faculty') {
      if (resolvedTab === 'grades' || resolvedTab === 'my-submissions') {
        resolvedTab = 'submissions';
      }
    } else if (user.role === 'student') {
      if (resolvedTab === 'my-submissions') resolvedTab = 'submissions';
      if (resolvedTab === 'grading') resolvedTab = 'grades';
    }

    if (deepLinkTarget.assignmentId && user.role === 'student') {
      const targetAsg = storage
        .getAssignments(user)
        .find((a) => a.id === deepLinkTarget.assignmentId);
      if (targetAsg) {
        setDetailsModalAssignment(targetAsg);
        resolvedTab = 'assignments';
      }
    }

    if (deepLinkTarget.submissionId && user.role === 'faculty') {
      const targetSub = storage
        .getSubmissions(user)
        .find((s) => s.id === deepLinkTarget.submissionId);
      if (targetSub) {
        setSelectedSubmissionToGrade(targetSub);
        resolvedTab = 'submissions';
      }
    }

    setActiveTab(resolvedTab);
    if (tabStorageKey) {
      try {
        sessionStorage.setItem(tabStorageKey, resolvedTab);
      } catch {}
    }
    onConsumeDeepLink?.();
  }, [deepLinkTarget, user, tabStorageKey, onConsumeDeepLink]);

  useEffect(() => {
    registerExitPromptHandler(() => {
      showToast({
        type: 'info',
        message: 'Press back again to exit',
      });
    });
    return () => registerExitPromptHandler(null);
  }, [showToast]);

  useEffect(() => {
    return registerAndroidBackHandler(() => {
      if (submitModalAssignment) {
        setSubmitModalAssignment(null);
        return true;
      }
      if (detailsModalAssignment) {
        setDetailsModalAssignment(null);
        return true;
      }
      if (selectAssignmentModalOpen) {
        setSelectAssignmentModalOpen(false);
        return true;
      }
      if (createAssignmentOpen) {
        setCreateAssignmentOpen(false);
        return true;
      }
      if (mobileOpen) {
        setMobileOpen(false);
        return true;
      }
      if (activeTab !== 'dashboard') {
        setActiveTab('dashboard');
        if (tabStorageKey) {
          try {
            sessionStorage.setItem(tabStorageKey, 'dashboard');
          } catch {}
        }
        return true;
      }
      return false;
    });
  }, [
    submitModalAssignment,
    detailsModalAssignment,
    selectAssignmentModalOpen,
    createAssignmentOpen,
    mobileOpen,
    activeTab,
    tabStorageKey,
  ]);

  if (!user) return null;

  // Find user submission for details modal if viewing assignment
  const userSubmissionForDetails = detailsModalAssignment
    ? storage
        .getSubmissions()
        .find(
          (s) =>
            s.assignmentId === detailsModalAssignment.id && s.studentId === user.id
        )
    : undefined;

  // Handle Tab Switch
  const handleTabChange = (tab: string) => {
    if (tab === 'create-assignment') {
      setMobileOpen(false);
      setCreateAssignmentOpen(true);
      return;
    }
    setActiveTab(tab);
    if (tabStorageKey) {
      try {
        sessionStorage.setItem(tabStorageKey, tab);
      } catch {}
    }
    setMobileOpen(false);
  };

  const renderContent = () => {
    if (activeTab === 'contact-authority') {
      return <ContactAuthorityView />;
    }
    if (activeTab === 'feedback') {
      return <FeedbackHubView />;
    }

    // STUDENT ROLE
    if (user.role === 'student') {
      switch (activeTab) {
        case 'dashboard':
          return (
            <StudentDashboard
              onSelectAssignment={(asg: Assignment) => setDetailsModalAssignment(asg)}
              onOpenSubmitModal={(asg: Assignment) => setSubmitModalAssignment(asg)}
              onOpenQuickSubmit={() => setSelectAssignmentModalOpen(true)}
              onViewSubmissionsTab={() => handleTabChange('submissions')}
              onViewGradesTab={() => handleTabChange('grades')}
              onViewCoursesTab={() => handleTabChange('my-courses')}
              onViewFeedbackTab={() => handleTabChange('feedback')}
            />
          );
        case 'my-courses':
          return (
            <StudentCourses
              onNavigateToAssignments={(courseId) => {
                setAssignmentCourseFilter(courseId || 'ALL');
                handleTabChange('assignments');
              }}
              onOpenSubmitModal={(asg: Assignment) => setSubmitModalAssignment(asg)}
            />
          );
        case 'assignments':
          return (
            <StudentAssignments
              onSelectAssignment={(asg: Assignment) => setDetailsModalAssignment(asg)}
              onOpenSubmitModal={(asg: Assignment) => setSubmitModalAssignment(asg)}
              onOpenQuickSubmit={() => setSelectAssignmentModalOpen(true)}
              initialCourseId={assignmentCourseFilter}
            />
          );
        case 'my-submissions':
        case 'submissions':
          return (
            <StudentSubmissions
              onOpenSubmitModal={(asg: Assignment) => setSubmitModalAssignment(asg)}
              onOpenQuickSubmit={() => setSelectAssignmentModalOpen(true)}
            />
          );
        case 'grades':
          return <StudentGrades />;
        case 'notifications':
          return <NotificationsView onSelectNotificationTarget={handleTabChange} />;
        case 'contact-authority':
          return <ContactAuthorityView />;
        case 'profile':
          return <UserProfileView onNavigateToSettings={() => setActiveTab('settings')} />;
        case 'settings':
          return <SettingsView />;
        default:
          return (
            <StudentDashboard
              onSelectAssignment={(asg: Assignment) => setDetailsModalAssignment(asg)}
              onOpenSubmitModal={(asg: Assignment) => setSubmitModalAssignment(asg)}
              onOpenQuickSubmit={() => setSelectAssignmentModalOpen(true)}
              onViewSubmissionsTab={() => handleTabChange('submissions')}
              onViewGradesTab={() => handleTabChange('grades')}
              onViewCoursesTab={() => handleTabChange('my-courses')}
              onViewFeedbackTab={() => handleTabChange('feedback')}
            />
          );
      }
    }

    // FACULTY ROLE
    if (user.role === 'faculty') {
      switch (activeTab) {
        case 'dashboard':
          return (
            <FacultyDashboard
              onOpenCreateAssignment={() => setCreateAssignmentOpen(true)}
              onSelectSubmissionToGrade={(sub: Submission) => {
                setSelectedSubmissionToGrade(sub);
                setActiveTab('submissions');
              }}
              onNavigateTab={handleTabChange}
            />
          );
        case 'assignments':
          return (
            <FacultyAssignments
              onOpenCreateModal={() => setCreateAssignmentOpen(true)}
              onSelectAssignmentSubmissions={() => handleTabChange('submissions')}
            />
          );
        case 'submissions':
        case 'grading':
          return (
            <FacultySubmissions
              initialSubmissionToGrade={selectedSubmissionToGrade}
              onClearInitialSubmission={() => setSelectedSubmissionToGrade(null)}
            />
          );
        case 'my-courses':
          return <FacultyCourses />;
        case 'analytics':
          return <FacultyAnalytics />;
        case 'notifications':
          return <NotificationsView onSelectNotificationTarget={handleTabChange} />;
        case 'contact-authority':
          return <ContactAuthorityView />;
        case 'profile':
          return <UserProfileView onNavigateToSettings={() => setActiveTab('settings')} />;
        case 'settings':
          return <SettingsView />;
        default:
          return (
            <FacultyDashboard
              onOpenCreateAssignment={() => setCreateAssignmentOpen(true)}
              onSelectSubmissionToGrade={(sub: Submission) => {
                setSelectedSubmissionToGrade(sub);
                setActiveTab('submissions');
              }}
              onNavigateTab={handleTabChange}
            />
          );
      }
    }

    // ADMIN ROLE
    if (user.role === 'admin') {
      switch (activeTab) {
        case 'dashboard':
          return (
            <AdminDashboard
              onNavigateTab={handleTabChange}
              onOpenAddUser={() => {
                setAdminAddUserOpen(true);
                setActiveTab('users');
              }}
              onOpenAddCourse={() => {
                setAdminAddCourseOpen(true);
                setActiveTab('courses');
              }}
            />
          );
        case 'users':
          return (
            <UserManagement
              isAddModalOpen={adminAddUserOpen}
              onCloseAddModal={() => setAdminAddUserOpen(false)}
            />
          );
        case 'courses':
          return (
            <CourseManagement
              isAddModalOpen={adminAddCourseOpen}
              onCloseAddModal={() => setAdminAddCourseOpen(false)}
            />
          );
        case 'departments':
          return <DepartmentManagement />;
        case 'assignments-admin':
        case 'assignments':
          return (
            <FacultyAssignments
              onOpenCreateModal={() => setCreateAssignmentOpen(true)}
              onSelectAssignmentSubmissions={() => handleTabChange('submissions-admin')}
            />
          );
        case 'submissions-admin':
        case 'submissions':
          return <FacultySubmissions />;
        case 'reports':
          return <SystemReportsView />;
        case 'audit-logs':
          return <AuditLogsView />;
        case 'visitor-logs':
          return <VisitorLogsView />;
        case 'analytics':
          return <FacultyAnalytics />;
        case 'notifications':
          return <NotificationsView onSelectNotificationTarget={handleTabChange} />;
        case 'contact-authority':
          return <ContactAuthorityView />;
        case 'profile':
          return <UserProfileView onNavigateToSettings={() => setActiveTab('settings')} />;
        case 'settings':
          return <SettingsView />;
        default:
          return (
            <AdminDashboard
              onNavigateTab={handleTabChange}
              onOpenAddUser={() => {
                setAdminAddUserOpen(true);
                setActiveTab('users');
              }}
              onOpenAddCourse={() => {
                setAdminAddCourseOpen(true);
                setActiveTab('courses');
              }}
            />
          );
      }
    }

    return null;
  };

  const handleHomeAction = onGoHome || (() => handleTabChange('dashboard'));
  const isNative = isNativeMobileApp();

  return (
    <div className="min-h-dvh bg-[#F8F5FF] dark:bg-[#0B091E] text-[#1B133A] dark:text-[#F8F5FF] flex flex-col font-body transition-colors safe-inline">
      {/* Top Academic Header */}
      <Header
        activeTab={activeTab}
        setActiveTab={handleTabChange}
        onToggleMobileSidebar={() => setMobileOpen(!mobileOpen)}
        onGoHome={handleHomeAction}
        onScanDocument={isNative ? () => setScannerOpen(true) : undefined}
      />

      <div className="flex-1 flex w-full max-w-[1600px] mx-auto px-4 sm:px-6 py-4 gap-6">
        {/* Sidebar Navigation */}
        <Sidebar
          activeTab={activeTab}
          setActiveTab={handleTabChange}
          mobileOpen={mobileOpen}
          setMobileOpen={setMobileOpen}
          onGoHome={handleHomeAction}
        />

        {/* Main Content Area */}
        <main className="flex-1 min-w-0 flex flex-col min-h-[calc(100dvh-6rem)] pb-mobile-nav">
          {!isOnline && (
            <div
              role="status"
              className="mb-4 px-4 py-2 rounded-xl bg-amber-50 dark:bg-amber-950/60 border border-amber-200 dark:border-amber-800/60 text-amber-800 dark:text-amber-200 text-xs font-semibold flex items-center gap-2 shadow-xs"
            >
              <WifiOff className="w-4 h-4 shrink-0 text-amber-600 dark:text-amber-400" />
              <span>Offline mode — showing saved data</span>
            </div>
          )}

          {isOnline && isServerWaking && (
            <div
              role="status"
              className="mb-4 px-4 py-2 rounded-xl bg-[#ECE6FF] dark:bg-[#241054]/70 border border-[#5427B4]/25 dark:border-[#874FFF]/35 text-[#35177A] dark:text-[#E5DAFF] text-xs font-medium flex items-center gap-2"
            >
              <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0 text-[#5427B4] dark:text-[#FDBA74]" />
              <span>Waking up portal server...</span>
            </div>
          )}

          <div className="flex-1 pb-6">
            <Suspense
              fallback={
                <div className="p-12 flex items-center justify-center">
                  <div className="w-8 h-8 rounded-full border-3 border-[#5427B4] border-t-transparent animate-spin" />
                </div>
              }
            >
              <AnimatePresence mode="wait">
                <motion.div
                  key={activeTab}
                  initial={{ opacity: 0, y: 12, scale: 0.995 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: -10, scale: 0.995 }}
                  transition={{ duration: 0.22, ease: 'easeOut' }}
                >
                  {renderContent()}
                </motion.div>
              </AnimatePresence>
            </Suspense>
          </div>

          {/* Portal Footer Bar (web only; native mobile app uses bottom tab bar) */}
          {!isNative && (
            <footer className="mt-auto pt-6 pb-6 border-t border-[#5427B4]/15 dark:border-[#874FFF]/20 flex flex-wrap items-center justify-between gap-4 text-xs text-[#4C3F78] dark:text-[#B8A9E8]">
              <div className="flex items-center gap-2">
                <span className="font-display font-bold text-[#1B133A] dark:text-[#F8F5FF]">Scholaris Portal</span>
                <span className="text-[#874FFF]/50">·</span>
                <span>Online Assignment & Assessment System</span>
              </div>
              <div className="flex items-center gap-2 font-medium ms-auto">
                <span>made by <strong className="text-[#1B133A] dark:text-[#F8F5FF] font-semibold tracking-wide">~SD</strong></span>
                <span className="inline-block text-[#D9480F] animate-pulse text-sm" role="img" aria-label="love">♥</span>
              </div>
            </footer>
          )}
        </main>
      </div>

      {/* Mobile Bottom Navigation */}
      <MobileBottomNav
        role={user.role}
        activeTab={activeTab}
        onSelectTab={handleTabChange}
        onOpenMenu={() => setMobileOpen(true)}
      />

      {/* Student Modals */}
      <SubmitAssignmentModal
        assignment={submitModalAssignment}
        isOpen={!!submitModalAssignment}
        onClose={() => setSubmitModalAssignment(null)}
        onSubmitted={() => {
          setSyncTick((t) => t + 1);
        }}
        onViewSubmissionsTab={() => handleTabChange('submissions')}
      />

      <AssignmentDetailsModal
        assignment={detailsModalAssignment}
        userSubmission={userSubmissionForDetails}
        isOpen={!!detailsModalAssignment}
        onClose={() => setDetailsModalAssignment(null)}
        onOpenSubmit={(asg: Assignment) => {
          setDetailsModalAssignment(null);
          setSubmitModalAssignment(asg);
        }}
      />

      <SelectAssignmentModal
        isOpen={selectAssignmentModalOpen}
        onClose={() => setSelectAssignmentModalOpen(false)}
        onSelectAssignmentForSubmission={(asg: Assignment) => {
          setSubmitModalAssignment(asg);
        }}
      />

      {/* Faculty Create Assignment Modal */}
      <CreateAssignmentModal
        isOpen={createAssignmentOpen}
        onClose={() => setCreateAssignmentOpen(false)}
        onCreated={() => {
          setCreateAssignmentOpen(false);
          setActiveTab('assignments');
        }}
      />
      {isNative && scannerOpen && <DocumentScanner onClose={() => setScannerOpen(false)} />}
    </div>
  );
};
