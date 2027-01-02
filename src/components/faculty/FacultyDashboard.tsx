import React, { useState, useEffect, useCallback } from 'react';
import { motion } from 'motion/react';
import { useAuth } from '../../context/AuthContext';
import { useNotifications } from '../../context/NotificationContext';
import { storage } from '../../services/storage';
import { Submission } from '../../types';
import { PullToRefresh } from '../common/PullToRefresh';
import { DuskScrollStage } from '../common/DuskScrollStage';
import { ShinyButton } from '@/components/ui/shiny-button';
import {
  BookOpen,
  FileText,
  UploadCloud,
  CheckSquare,
  Clock,
  PlusCircle,
  BarChart3,
  Award,
  Users,
  ChevronRight,
  Sparkles,
  RefreshCw,
  MessageSquare,
} from 'lucide-react';

interface FacultyDashboardProps {
  onOpenCreateAssignment: () => void;
  onSelectSubmissionToGrade: (submission: Submission) => void;
  onNavigateTab: (tab: string) => void;
}

export const FacultyDashboard: React.FC<FacultyDashboardProps> = ({
  onOpenCreateAssignment,
  onSelectSubmissionToGrade,
  onNavigateTab,
}) => {
  const { user } = useAuth();
  const { showToast } = useNotifications();
  const [syncing, setSyncing] = useState(false);
  const [syncSuccess, setSyncSuccess] = useState(false);
  const [, setSyncTick] = useState(0);

  const handleSyncDashboard = useCallback(
    async (isManual = false) => {
      setSyncing(true);
      try {
        const res = await storage.syncFromDatabaseDetailed();
        setSyncTick((t) => t + 1);
        if (isManual) {
          if (!res.ok) {
            showToast({
              type: 'error',
              title: 'Sync Failed',
              message: res.error || 'Could not reach the backend server to refresh live submissions.',
            });
          } else if (!res.authenticated) {
            showToast({
              type: 'warning',
              title: 'Session Expired',
              message: 'Please Sign Out and Sign In again to refresh live records.',
            });
          } else {
            const subCount = user ? storage.getSubmissions(user).length : res.submissionsCount;
            setSyncSuccess(true);
            window.setTimeout(() => setSyncSuccess(false), 1800);
            showToast({
              type: 'success',
              title: 'Portal Synced',
              message: `Loaded ${subCount} submission(s) for your assigned subjects.`,
            });
          }
        }
      } finally {
        setSyncing(false);
      }
    },
    [showToast, user]
  );

  useEffect(() => {
    if (!user) return;
    void handleSyncDashboard(false);
    const onSynced = () => setSyncTick((t) => t + 1);
    window.addEventListener('oass:db-synced', onSynced);
    window.addEventListener('oass:submissions-updated', onSynced);
    return () => {
      window.removeEventListener('oass:db-synced', onSynced);
      window.removeEventListener('oass:submissions-updated', onSynced);
    };
  }, [user, handleSyncDashboard]);

  if (!user) return null;

  const courses = storage.getCoursesForUser(user);
  const assignments = storage.getAssignments(user);
  const submissions = storage.getSubmissions(user);

  const totalCourses = courses.length;
  const activePublishedAssignments = assignments
    .filter((a) => a.status === 'published')
    .sort((a, b) => new Date(a.dueAt).getTime() - new Date(b.dueAt).getTime());
  const activeAssignments = activePublishedAssignments.length;
  const totalSubmissions = submissions.length;
  const gradedSubmissions = submissions.filter((s) => s.status === 'graded').length;
  const pendingSubmissionsList = [...submissions]
    .filter((s) => s.status !== 'graded')
    .sort((a, b) => new Date(b.submittedAt).getTime() - new Date(a.submittedAt).getTime());
  const pendingGrading = pendingSubmissionsList.length;
  const firstPendingSubmission = pendingSubmissionsList[0];

  // Recent 5 submissions
  const recentSubmissions = [...submissions].sort(
    (a, b) => new Date(b.submittedAt).getTime() - new Date(a.submittedAt).getTime()
  ).slice(0, 5);

  return (
    <PullToRefresh onRefresh={() => handleSyncDashboard(true)}>
    <DuskScrollStage
      id="faculty-dashboard"
      eyebrow="Faculty Portal · Academic Year 2026–2027"
      headline={`Prof. ${user.name.split(' ')[0]}`}
      subtitle={`${user.departmentName || 'Computer Science Department'} · ${courses.length} Active Courses Assigned`}
      meta={
        <>
          <span>Employee ID: <strong className="font-mono text-[#F8F5FF]">{user.employeeIdNumber || 'FAC-402'}</strong></span>
          <span>·</span>
          <span>{pendingGrading} awaiting grading</span>
        </>
      }
      horizonTitle="Coursework Delivery to Grading Review"
      horizonSubtitle="Live grading roster and submission telemetry across your courses."
      hero3D={{
        title: 'Faculty Studio 3D',
        subtitle: 'Live Grading Queue',
        badgeLabel: pendingGrading > 0 ? `${pendingGrading} Queue` : 'All Graded',
        primaryMetricLabel: 'Submissions',
        primaryMetricValue: totalSubmissions,
        secondaryMetricLabel: 'To Grade',
        secondaryMetricValue: pendingGrading,
        footerLeft: `${activeAssignments} Active Assignments`,
        onCardAction: () => firstPendingSubmission ? onSelectSubmissionToGrade(firstPendingSubmission) : onNavigateTab('grading'),
      }}
      actions={
        <>
          <ShinyButton
            id="faculty-create-assignment-cta"
            variant="cta"
            size="md"
            onClick={onOpenCreateAssignment}
            icon={<PlusCircle className="w-4 h-4" />}
          >
            + Create Assignment
          </ShinyButton>
          <ShinyButton
            variant="primary"
            size="md"
            onClick={() => onNavigateTab('submissions')}
            icon={<UploadCloud className="w-4 h-4" />}
          >
            View Submissions
          </ShinyButton>
          <ShinyButton
            id="faculty-dashboard-refresh-btn"
            type="button"
            variant="outline"
            size="md"
            isLoading={syncing}
            isSuccess={syncSuccess}
            successText="Synced"
            onClick={() => void handleSyncDashboard(true)}
            icon={<RefreshCw className={`w-4 h-4 ${syncing ? 'animate-spin' : ''}`} />}
            className="bg-white/10 hover:bg-white/20 text-[#F8F5FF] border-[#874FFF]/50 hover:border-[#F8F5FF]/70"
          >
            {syncing ? 'Syncing...' : 'Sync DB'}
          </ShinyButton>
          <ShinyButton
            variant="outline"
            size="md"
            onClick={() => onNavigateTab('analytics')}
            icon={<BarChart3 className="w-4 h-4" />}
            className="bg-white/10 hover:bg-white/20 text-[#F8F5FF] border-[#874FFF]/50 hover:border-[#F8F5FF]/70"
          >
            Course Analytics
          </ShinyButton>
          <ShinyButton
            id="faculty-view-feedback-cta"
            variant="outline"
            size="md"
            onClick={() => onNavigateTab('feedback')}
            icon={<MessageSquare className="w-4 h-4 text-[#FDBA74]" />}
            className="bg-white/10 hover:bg-white/20 text-[#F8F5FF] border-[#874FFF]/50 hover:border-[#F8F5FF]/70"
          >
            Feedback Hub
          </ShinyButton>
        </>
      }
    >
      {/* 5 Statistics KPI Cards (8px Grid + 60-30-10) */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
        {[
          { label: 'Total Courses', icon: BookOpen, iconColor: 'text-[#5427B4] dark:text-[#C4B5FD]', value: totalCourses, sub: 'Assigned sections', textColor: 'text-[#1B133A] dark:text-[#F8F5FF]' },
          { label: 'Active Assignments', icon: FileText, iconColor: 'text-[#874FFF]', value: activeAssignments, sub: 'Published to students', textColor: 'text-[#5427B4] dark:text-[#C4B5FD]' },
          { label: 'Submissions', icon: UploadCloud, iconColor: 'text-[#5427B4] dark:text-[#C4B5FD]', value: totalSubmissions, sub: 'Total uploads received', textColor: 'text-[#1B133A] dark:text-[#F8F5FF]' },
          { label: 'Pending Grading', icon: Clock, iconColor: 'text-[#D9480F]', value: pendingGrading, sub: 'Awaiting evaluation', textColor: 'text-[#D9480F] dark:text-[#FDBA74]' },
          { label: 'Graded', icon: CheckSquare, iconColor: 'text-emerald-500', value: gradedSubmissions, sub: 'Feedback delivered', textColor: 'text-emerald-600 dark:text-emerald-400', className: 'col-span-2 sm:col-span-1' },
        ].map((stat, i) => {
          const StatIcon = stat.icon;
          return (
            <motion.div
              key={stat.label}
              initial={{ opacity: 0, y: 15, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              transition={{ duration: 0.25, delay: 0.05 * i }}
              whileHover={{ y: -3, transition: { duration: 0.15 } }}
              className={`p-4 rounded-2xl bg-white dark:bg-[#130E2E] border border-[#5427B4]/20 dark:border-[#874FFF]/30 shadow-xs transition-shadow hover:shadow-md ${stat.className || ''}`}
            >
              <div className="flex items-center justify-between text-[#4C3F78] dark:text-[#B8A9E8] mb-2">
                <span className="text-xs font-semibold">{stat.label}</span>
                <StatIcon className={`w-4 h-4 ${stat.iconColor}`} />
              </div>
              <p className={`font-display text-2xl font-bold tabular-nums ${stat.textColor}`}>{stat.value}</p>
              <p className="text-[11px] text-[#4C3F78]/80 dark:text-[#B8A9E8] mt-1">{stat.sub}</p>
            </motion.div>
          );
        })}
      </div>

      {/* Pending Submissions to Grade & Active Assignments */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="p-6 rounded-2xl bg-[#ECE6FF]/85 dark:bg-[#241054]/70 border border-[#5427B4]/25 dark:border-[#874FFF]/35 shadow-xs flex flex-col justify-between gap-4">
          <div className="flex items-start justify-between gap-4">
            <div>
              <span className="inline-flex items-center gap-2 text-[10px] font-bold uppercase tracking-wider px-4 py-1 rounded-full bg-[#D9480F] text-white mb-2">
                <Clock className="w-3 h-3" />
                Grading Queue
              </span>
              <h2 className="font-display text-base font-bold text-[#1B133A] dark:text-[#F8F5FF]">
                Pending Submissions to Grade
              </h2>
              <p className="text-xs text-[#4C3F78] dark:text-[#CFC3F7] mt-1">
                {pendingGrading > 0
                  ? `${pendingGrading} submission${pendingGrading > 1 ? 's are' : ' is'} ready for evaluation and feedback.`
                  : 'All received student submissions have been graded.'}
              </p>
            </div>
            <span className="font-display text-3xl font-bold text-[#D9480F] dark:text-[#FDBA74] tabular-nums">
              {pendingGrading}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {firstPendingSubmission ? (
              <ShinyButton
                type="button"
                id="faculty-quick-grade-btn"
                variant="cta"
                size="sm"
                onClick={() => onSelectSubmissionToGrade(firstPendingSubmission)}
                icon={<CheckSquare className="w-3.5 h-3.5" />}
              >
                Grade Next ({firstPendingSubmission.studentName})
              </ShinyButton>
            ) : (
              <ShinyButton
                type="button"
                variant="cta"
                size="sm"
                onClick={() => onNavigateTab('grading')}
              >
                Open Grading Hub
              </ShinyButton>
            )}
            <ShinyButton
              type="button"
              variant="outline"
              size="sm"
              onClick={() => onNavigateTab('submissions')}
            >
              All Submissions ({totalSubmissions})
            </ShinyButton>
          </div>
        </div>

        <div className="p-6 rounded-2xl bg-white dark:bg-[#130E2E] border border-[#5427B4]/20 dark:border-[#874FFF]/30 shadow-xs flex flex-col justify-between gap-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-sm font-bold text-[#1B133A] dark:text-[#F8F5FF]">
                Active Assignments ({activeAssignments})
              </h2>
              <p className="text-xs text-[#4C3F78] dark:text-[#B8A9E8]">
                Currently published coursework
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigateTab('assignments')}
              className="text-xs font-semibold text-[#5427B4] dark:text-[#FDBA74] hover:underline flex items-center gap-1 cursor-pointer"
            >
              View All <ChevronRight className="w-3.5 h-3.5 rtl:rotate-180" />
            </button>
          </div>

          {activePublishedAssignments.length === 0 ? (
            <p className="text-xs text-[#4C3F78] dark:text-[#B8A9E8] py-2">
              No active assignments published yet.
            </p>
          ) : (
            <div className="divide-y divide-[#5427B4]/10 dark:divide-[#874FFF]/15">
              {activePublishedAssignments.slice(0, 3).map((asg) => (
                <div key={asg.id} className="py-2 flex items-center justify-between gap-2 text-xs">
                  <div className="min-w-0">
                    <span className="text-[10px] font-bold text-[#5427B4] dark:text-[#C4B5FD] me-2">
                      {asg.courseCode}
                    </span>
                    <span className="font-semibold text-[#1B133A] dark:text-[#F8F5FF] truncate">
                      {asg.title}
                    </span>
                  </div>
                  <span className="text-[11px] text-[#4C3F78] dark:text-[#B8A9E8] shrink-0">
                    Due {new Date(asg.dueAt).toLocaleDateString([], { month: 'short', day: 'numeric' })}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Courses Cards Grid */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-base font-bold text-[#1B133A] dark:text-[#F8F5FF]">
            Your Active Courses
          </h2>
          <button
            onClick={() => onNavigateTab('my-courses')}
            className="text-xs font-semibold text-[#5427B4] dark:text-[#FDBA74] hover:underline flex items-center gap-1 cursor-pointer"
          >
            Manage Courses <ChevronRight className="w-3.5 h-3.5 rtl:rotate-180" />
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {courses.map((course) => {
            const courseAssignments = assignments.filter((a) => a.courseId === course.id);
            const courseSubmissions = submissions.filter((s) => s.courseId === course.id);
            const coursePendingGrading = courseSubmissions.filter((s) => s.status !== 'graded').length;

            return (
              <div
                key={course.id}
                className="p-6 rounded-2xl bg-white dark:bg-[#130E2E] border border-[#5427B4]/20 dark:border-[#874FFF]/30 shadow-xs hover:border-[#874FFF] transition-all flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <span className="text-xs font-bold px-2 py-0.5 rounded-lg bg-[#ECE6FF] dark:bg-[#241054] text-[#5427B4] dark:text-[#C4B5FD] border border-[#5427B4]/20 dark:border-[#874FFF]/35">
                      {course.code || course.courseCode}
                    </span>
                    <span className="text-xs text-[#4C3F78] dark:text-[#B8A9E8] font-medium">
                      {course.credits} Credits
                    </span>
                  </div>

                  <h3 className="font-display text-sm font-bold text-[#1B133A] dark:text-[#F8F5FF]">
                    {course.title || course.courseName}
                  </h3>
                  <p className="text-xs text-[#4C3F78] dark:text-[#CFC3F7] mt-1 line-clamp-2">
                    {course.description}
                  </p>

                  <div className="mt-4 pt-4 border-t border-[#5427B4]/15 dark:border-[#874FFF]/20 grid grid-cols-3 gap-2 text-center">
                    <div className="p-2 rounded-xl bg-[#F8F5FF] dark:bg-[#1B123F]">
                      <p className="text-xs font-bold text-[#1B133A] dark:text-[#F8F5FF]">
                        {course.enrolledStudentIds.length}
                      </p>
                      <p className="text-[10px] text-[#4C3F78] dark:text-[#B8A9E8]">Students</p>
                    </div>

                    <div className="p-2 rounded-xl bg-[#F8F5FF] dark:bg-[#1B123F]">
                      <p className="text-xs font-bold text-[#1B133A] dark:text-[#F8F5FF]">
                        {courseAssignments.length}
                      </p>
                      <p className="text-[10px] text-[#4C3F78] dark:text-[#B8A9E8]">Assignments</p>
                    </div>

                    <div className="p-2 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200/60 dark:border-amber-900/40">
                      <p className="text-xs font-bold text-[#D9480F] dark:text-[#FDBA74]">
                        {coursePendingGrading}
                      </p>
                      <p className="text-[10px] text-amber-700 dark:text-amber-300">To Grade</p>
                    </div>
                  </div>
                </div>

                <div className="mt-4 pt-4 border-t border-[#5427B4]/15 dark:border-[#874FFF]/20 flex items-center justify-between">
                  <button
                    onClick={() => onNavigateTab('assignments')}
                    className="text-xs text-[#5427B4] dark:text-[#FDBA74] font-semibold hover:underline cursor-pointer"
                  >
                    View Assignments
                  </button>
                  <button
                    onClick={() => onNavigateTab('submissions')}
                    className="px-4 py-2 rounded-xl bg-[#ECE6FF] dark:bg-[#241054] text-[#5427B4] dark:text-[#E5DAFF] text-xs font-semibold hover:bg-[#DDD2FF] dark:hover:bg-[#311773] transition-colors cursor-pointer"
                  >
                    Submissions ({courseSubmissions.length})
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Recent Submissions to Grade */}
      <div className="rounded-2xl bg-white dark:bg-[#130E2E] border border-[#5427B4]/20 dark:border-[#874FFF]/30 shadow-xs overflow-hidden">
        <div className="p-6 border-b border-[#5427B4]/15 dark:border-[#874FFF]/20 flex items-center justify-between">
          <div>
            <h2 className="font-display text-sm font-bold text-[#1B133A] dark:text-[#F8F5FF]">
              Recent Submissions Roster
            </h2>
            <p className="text-xs text-[#4C3F78] dark:text-[#B8A9E8]">
              Latest coursework submitted across your classes
            </p>
          </div>
          <ShinyButton
            variant="cta"
            size="sm"
            onClick={() => onNavigateTab('grading')}
          >
            Open Grading Hub
          </ShinyButton>
        </div>

        {/* Mobile Submissions Cards */}
        <div className="sm:hidden divide-y divide-[#5427B4]/10 dark:divide-[#874FFF]/15">
          {recentSubmissions.length === 0 ? (
            <div className="py-8 px-4 text-center text-xs text-[#4C3F78] dark:text-[#B8A9E8]">
              No submissions recorded yet for your active courses.
            </div>
          ) : (
            recentSubmissions.map((sub) => (
              <div key={sub.id} className="p-4 space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-[#1B133A] dark:text-[#F8F5FF] truncate">
                      {sub.studentName}
                    </p>
                    <p className="text-[11px] text-[#4C3F78] dark:text-[#CFC3F7] truncate">
                      {sub.courseCode} · {sub.assignmentTitle}
                    </p>
                  </div>
                  <span
                    className={`shrink-0 px-2 py-0.5 rounded-full text-[10px] font-bold ${
                      sub.status === 'graded'
                        ? 'bg-[#ECE6FF] dark:bg-[#241054] text-[#5427B4] dark:text-[#C4B5FD]'
                        : 'bg-amber-100 dark:bg-amber-950 text-amber-800 dark:text-amber-200'
                    }`}
                  >
                    {sub.status === 'graded'
                      ? `Graded ${sub.grade?.marksObtained}/${sub.grade?.maxMarks}`
                      : 'Needs Grading'}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10px] text-[#4C3F78] dark:text-[#B8A9E8]">
                    {new Date(sub.submittedAt).toLocaleDateString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}
                  </span>
                  <button
                    type="button"
                    onClick={() => onSelectSubmissionToGrade(sub)}
                    className="px-4 py-2 rounded-xl bg-[#D9480F] hover:bg-[#C2410C] text-white font-semibold text-[11px] cursor-pointer"
                  >
                    {sub.status === 'graded' ? 'Edit Grade' : 'Grade'}
                  </button>
                </div>
              </div>
            ))
          )}
        </div>

        <div className="hidden sm:block overflow-x-auto">
          <table className="w-full text-start text-xs">
            <thead className="bg-[#F8F5FF] dark:bg-[#1B123F] text-[#4C3F78] dark:text-[#C4B5FD] uppercase tracking-wider text-[10px] font-bold border-b border-[#5427B4]/15 dark:border-[#874FFF]/20">
              <tr>
                <th className="py-3 px-4">Student</th>
                <th className="py-3 px-4">Assignment & Course</th>
                <th className="py-3 px-4">Submitted At</th>
                <th className="py-3 px-4">Timeliness</th>
                <th className="py-3 px-4">Grading Status</th>
                <th className="py-3 px-4 text-end">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#5427B4]/10 dark:divide-[#874FFF]/15">
              {recentSubmissions.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-[#4C3F78] dark:text-[#B8A9E8]">
                    No submissions recorded yet for your active courses.
                  </td>
                </tr>
              ) : (
                recentSubmissions.map((sub) => (
                  <tr
                    key={sub.id}
                    className="hover:bg-[#F8F5FF]/70 dark:hover:bg-[#1B123F]/50 transition-colors"
                  >
                    <td className="py-4 px-4 font-semibold text-[#1B133A] dark:text-[#F8F5FF]">
                      {sub.studentName}
                      <p className="text-[10px] text-[#4C3F78] dark:text-[#B8A9E8] font-mono font-normal">
                        {sub.studentIdNumber}
                      </p>
                    </td>

                    <td className="py-4 px-4">
                      <p className="font-semibold text-[#1B133A] dark:text-[#F8F5FF]">
                        {sub.assignmentTitle}
                      </p>
                      <p className="text-[10px] text-[#5427B4] dark:text-[#C4B5FD] font-semibold">
                        {sub.courseCode}
                      </p>
                    </td>

                    <td className="py-4 px-4 text-[#4C3F78] dark:text-[#CFC3F7]">
                      {new Date(sub.submittedAt).toLocaleDateString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}
                    </td>

                    <td className="py-4 px-4">
                      {sub.isLate ? (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 dark:bg-amber-950 text-amber-800 dark:text-amber-300">
                          Late ({sub.lateDays}d, -{sub.latePenaltyPercent}%)
                        </span>
                      ) : (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300">
                          On Time
                        </span>
                      )}
                    </td>

                    <td className="py-4 px-4">
                      {sub.status === 'graded' ? (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#ECE6FF] dark:bg-[#241054] text-[#5427B4] dark:text-[#C4B5FD]">
                          Graded ({sub.grade?.marksObtained}/{sub.grade?.maxMarks})
                        </span>
                      ) : (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#F8F5FF] dark:bg-[#1B123F] text-[#4C3F78] dark:text-[#CFC3F7]">
                          Needs Grading
                        </span>
                      )}
                    </td>

                    <td className="py-4 px-4 text-end">
                      <button
                        onClick={() => onSelectSubmissionToGrade(sub)}
                        className="px-4 py-2 rounded-xl bg-[#D9480F] hover:bg-[#C2410C] text-white font-semibold text-xs shadow-xs cursor-pointer"
                      >
                        {sub.status === 'graded' ? 'Edit Grade' : 'Grade Submission'}
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </DuskScrollStage>
    </PullToRefresh>
  );
};
