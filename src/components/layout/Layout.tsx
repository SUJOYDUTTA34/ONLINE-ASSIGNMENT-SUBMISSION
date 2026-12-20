import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { useAuth } from '../../context/AuthContext';
import { storage } from '../../services/storage';
import { Header } from './Header';
import { Sidebar } from './Sidebar';
import { MobileBottomNav } from './MobileBottomNav';
import { isNativeMobileApp, registerAndroidBackHandler } from '../../lib/mobile';

// Student Views
import { StudentDashboard } from '../student/StudentDashboard';
import { StudentAssignments } from '../student/StudentAssignments';
import { StudentSubmissions } from '../student/StudentSubmissions';
import { StudentGrades } from '../student/StudentGrades';
import { StudentCourses } from '../student/StudentCourses';
import { SubmitAssignmentModal } from '../student/SubmitAssignmentModal';
import { AssignmentDetailsModal } from '../student/AssignmentDetailsModal';
import { SelectAssignmentModal } from '../student/SelectAssignmentModal';

// Faculty Views
import { FacultyDashboard } from '../faculty/FacultyDashboard';
import { FacultyAssignments } from '../faculty/FacultyAssignments';
import { FacultySubmissions } from '../faculty/FacultySubmissions';
import { FacultyCourses } from '../faculty/FacultyCourses';
import { FacultyAnalytics } from '../faculty/FacultyAnalytics';
import { CreateAssignmentModal } from '../faculty/CreateAssignmentModal';

// Admin Views
import { AdminDashboard } from '../admin/AdminDashboard';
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

import { Assignment, Submission } from '../../types';

interface LayoutProps {
  onLogoutToLanding: () => void;
  onGoHome?: () => void;
}

export const Layout: React.FC<LayoutProps> = ({ onLogoutToLanding, onGoHome }) => {
  const { user } = useAuth();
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
  const [, setSyncTick] = useState(0);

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
    window.addEventListener('focus', triggerSync);
    window.addEventListener('storage', onStorage);
    document.addEventListener('visibilitychange', triggerSync);

    // Real-time background polling every 10 seconds so separate browsers stay in sync automatically
    const intervalId = window.setInterval(triggerSync, 10000);

    return () => {
      window.removeEventListener('oass:db-synced', onSynced);
      window.removeEventListener('oass:submissions-updated', onSynced);
      window.removeEventListener('focus', triggerSync);
      window.removeEventListener('storage', onStorage);
      document.removeEventListener('visibilitychange', triggerSync);
      window.clearInterval(intervalId);
    };
  }, []);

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

    // STUDENT ROLE
    if (user.role === 'student') {
      switch (activeTab) {
        case 'dashboard':
          return (
            <StudentDashboard
              onSelectAssignment={(asg: Assignment) => setDetailsModalAssignment(asg)}
              onOpenSubmitModal={(asg: Assignment) => setSubmitModalAssignment(asg)}
              onOpenQuickSubmit={() => setSelectAssignmentModalOpen(true)}
              onViewSubmissionsTab={() => setActiveTab('submissions')}
              onViewGradesTab={() => setActiveTab('grades')}
              onViewCoursesTab={() => setActiveTab('my-courses')}
            />
          );
        case 'my-courses':
          return (
            <StudentCourses
              onNavigateToAssignments={(courseId) => {
                setAssignmentCourseFilter(courseId || 'ALL');
                setActiveTab('assignments');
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
          return <NotificationsView />;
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
              onViewSubmissionsTab={() => setActiveTab('submissions')}
              onViewGradesTab={() => setActiveTab('grades')}
              onViewCoursesTab={() => setActiveTab('my-courses')}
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
          return <NotificationsView />;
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
          return <NotificationsView />;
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
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col font-sans transition-colors">
      {/* Top Academic Header */}
      <Header
        activeTab={activeTab}
        setActiveTab={handleTabChange}
        onToggleMobileSidebar={() => setMobileOpen(!mobileOpen)}
        onGoHome={handleHomeAction}
      />

      <div className="flex-1 flex w-full max-w-[1600px] mx-auto px-2 sm:px-4 lg:px-6 py-4 gap-6">
        {/* Sidebar Navigation */}
        <Sidebar
          activeTab={activeTab}
          setActiveTab={handleTabChange}
          mobileOpen={mobileOpen}
          setMobileOpen={setMobileOpen}
          onGoHome={handleHomeAction}
        />

        {/* Main Content Area */}
        <main className="flex-1 min-w-0 flex flex-col min-h-[calc(100vh-6rem)] pb-mobile-nav">
          <div className="flex-1 pb-6">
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
          </div>

          {/* Portal Footer Bar (web only; native mobile app uses bottom tab bar) */}
          {!isNative && (
            <footer className="mt-auto pt-6 pb-6 border-t border-slate-200/80 dark:border-slate-800/80 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-500 dark:text-slate-400">
              <div className="flex items-center gap-2">
                <span className="font-semibold text-slate-700 dark:text-slate-300">Scholaris Portal</span>
                <span className="text-slate-300 dark:text-slate-700">·</span>
                <span>Online Assignment & Assessment System</span>
              </div>
              <div className="flex items-center gap-1.5 font-medium ml-auto">
                <span>made by <strong className="text-slate-800 dark:text-slate-200 font-semibold tracking-wide">⁓SD</strong></span>
                <span className="inline-block text-red-500 animate-pulse text-sm" role="img" aria-label="love">❤️</span>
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
    </div>
  );
};
