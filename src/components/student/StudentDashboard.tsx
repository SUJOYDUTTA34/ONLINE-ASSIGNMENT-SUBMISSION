import React, { useState } from 'react';
import { motion } from 'motion/react';
import { useAuth } from '../../context/AuthContext';
import { useNotifications } from '../../context/NotificationContext';
import { storage } from '../../services/storage';
import { Assignment, Submission } from '../../types';
import { ProgressBar } from '@/components/ui/progress-bar';
import { ShinyButton } from '@/components/ui/shiny-button';
import { DuskScrollStage } from '../common/DuskScrollStage';
import { PullToRefresh } from '../common/PullToRefresh';
import {
  GraduationCap,
  FileText,
  Clock,
  CheckCircle2,
  Award,
  AlertCircle,
  ArrowRight,
  UploadCloud,
  Calendar,
  Eye,
  BellRing,
  BookOpen,
  Sparkles,
  Search,
  Receipt,
  X,
  FileCheck,
  MessageSquare,
} from 'lucide-react';
import { ReceiptModal } from '../common/ReceiptModal';

interface StudentDashboardProps {
  onSelectAssignment: (assignment: Assignment) => void;
  onOpenSubmitModal: (assignment: Assignment) => void;
  onOpenQuickSubmit: () => void;
  onViewSubmissionsTab: () => void;
  onViewGradesTab: () => void;
  onViewCoursesTab?: () => void;
  onViewFeedbackTab?: () => void;
}

export const StudentDashboard: React.FC<StudentDashboardProps> = ({
  onSelectAssignment,
  onOpenSubmitModal,
  onOpenQuickSubmit,
  onViewSubmissionsTab,
  onViewGradesTab,
  onViewCoursesTab,
  onViewFeedbackTab,
}) => {
  const { user } = useAuth();
  const { notifications, unreadCount } = useNotifications();
  const [submissionSearchQuery, setSubmissionSearchQuery] = useState('');
  const [selectedReceiptSubmission, setSelectedReceiptSubmission] = useState<Submission | null>(null);
  const [, setSyncTick] = useState(0);

  React.useEffect(() => {
    const onSynced = () => setSyncTick((t) => t + 1);
    window.addEventListener('oass:db-synced', onSynced);
    window.addEventListener('oass:submissions-updated', onSynced);
    return () => {
      window.removeEventListener('oass:db-synced', onSynced);
      window.removeEventListener('oass:submissions-updated', onSynced);
    };
  }, []);

  if (!user) return null;

  const enrolledCourses = storage.getCoursesForUser(user);

  const allAssignments = storage
    .getAssignments(user)
    .filter((a) => a.status === 'published');

  const studentSubmissions = storage.getSubmissions().filter((s) => s.studentId === user.id);

  // Filtered submissions based on search bar query (assignment title or receipt ID)
  const filteredSubmissions = studentSubmissions.filter((sub) => {
    const q = submissionSearchQuery.toLowerCase().trim();
    if (!q) return true;
    return (
      (sub.assignmentTitle || '').toLowerCase().includes(q) ||
      (sub.receiptId || '').toLowerCase().includes(q) ||
      (sub.courseCode || '').toLowerCase().includes(q) ||
      (sub.courseName || '').toLowerCase().includes(q) ||
      (sub.fileName || '').toLowerCase().includes(q)
    );
  });

  // Compute Stats
  const totalAssignments = allAssignments.length;
  const submittedCount = studentSubmissions.length;
  const gradedCount = studentSubmissions.filter((s) => s.status === 'graded').length;
  const submittedAssignmentIds = new Set(studentSubmissions.map(submission => submission.assignmentId));
  const unsubmittedAssignments = allAssignments.filter(assignment => !submittedAssignmentIds.has(assignment.id));
  const pendingAssignments = unsubmittedAssignments.length;

  // Upcoming deadlines sorted by unsubmitted first, then nearest due date
  const now = new Date();
  const sortedUpcomingAssignments = [...allAssignments].sort((a, b) => {
    const aSubmitted = submittedAssignmentIds.has(a.id);
    const bSubmitted = submittedAssignmentIds.has(b.id);
    if (aSubmitted !== bSubmitted) return aSubmitted ? 1 : -1;
    return new Date(a.dueAt).getTime() - new Date(b.dueAt).getTime();
  });

  const upcomingDeadlines = unsubmittedAssignments.filter((a) => new Date(a.dueAt) >= now).length;
  const overdueAssignments = unsubmittedAssignments.filter((a) => new Date(a.dueAt) < now).length;

  const unreadGradeAlerts = notifications.filter(
    (n) => !n.isRead && (n.actionTab === 'grades' || /grade|marked|evaluated/i.test(`${n.title} ${n.message}`))
  ).length;

  const recentNotifications = notifications.length > 0
    ? notifications.slice(0, 5)
    : storage.getNotifications(user.id).slice(0, 5);

  const handlePullRefresh = async () => {
    await storage.syncFromDatabaseDetailed();
    setSyncTick((t) => t + 1);
  };

  return (
    <PullToRefresh onRefresh={handlePullRefresh}>
    <DuskScrollStage
      id="student-dashboard"
      eyebrow="Academic Session 2026–2027 · Fall Term"
      headline={`Welcome, ${user.name.split(' ')[0]}`}
      subtitle={`${user.departmentName || 'Computer Science & Engineering'} · Semester ${user.semester || 5}`}
      meta={
        <>
          <span className="flex items-center gap-2">
            <GraduationCap className="w-4 h-4 text-[#FDBA74]" />
            ID: <span className="font-mono text-[#F8F5FF] font-bold">{user.studentIdNumber || 'CS-2024-001'}</span>
          </span>
          <span>·</span>
          <span>{enrolledCourses.length} Enrolled Courses</span>
        </>
      }
      horizonTitle="From Night Deadlines to Daytime Grades"
      horizonSubtitle="Interactive workspace synced live with your coursework and faculty reviews."
      hero3D={{
        title: 'Student Vault 3D',
        subtitle: 'Verified Submission Ledger',
        badgeLabel: pendingAssignments > 0 ? `${pendingAssignments} Due` : 'Up to Date',
        primaryMetricLabel: 'Submitted Work',
        primaryMetricValue: submittedCount,
        secondaryMetricLabel: 'Graded',
        secondaryMetricValue: gradedCount,
        footerLeft: `${totalAssignments} Published Tasks`,
        onCardAction: onOpenQuickSubmit,
      }}
      actions={
        <>
          <ShinyButton
            id="student-quick-submit-hero-cta"
            variant="cta"
            size="md"
            onClick={onOpenQuickSubmit}
            icon={<UploadCloud className="w-4 h-4" />}
          >
            Quick Submit
          </ShinyButton>
          {onViewCoursesTab && (
            <ShinyButton
              id="student-view-courses-cta"
              variant="primary"
              size="md"
              onClick={onViewCoursesTab}
              icon={<BookOpen className="w-4 h-4" />}
            >
              My Courses
            </ShinyButton>
          )}
          <ShinyButton
            id="student-view-submissions-cta"
            variant="outline"
            size="md"
            onClick={onViewSubmissionsTab}
            icon={<FileText className="w-4 h-4" />}
            className="bg-white/10 hover:bg-white/20 text-[#F8F5FF] border-[#874FFF]/50 hover:border-[#F8F5FF]/70"
          >
            Submissions
          </ShinyButton>
          <ShinyButton
            id="student-view-grades-cta"
            variant="outline"
            size="md"
            onClick={onViewGradesTab}
            icon={<Award className="w-4 h-4 text-[#FDBA74]" />}
            className="bg-white/10 hover:bg-white/20 text-[#F8F5FF] border-[#874FFF]/50 hover:border-[#F8F5FF]/70"
          >
            Gradebook
            {unreadGradeAlerts > 0 && (
              <span className="ms-1 px-2 py-0.5 rounded-full bg-[#D9480F] text-white text-[10px] font-extrabold leading-none">
                {unreadGradeAlerts}
              </span>
            )}
          </ShinyButton>
          {onViewFeedbackTab && (
            <ShinyButton
              id="student-view-feedback-cta"
              variant="outline"
              size="md"
              onClick={onViewFeedbackTab}
              icon={<MessageSquare className="w-4 h-4 text-[#C4B5FD]" />}
              className="bg-white/10 hover:bg-white/20 text-[#F8F5FF] border-[#874FFF]/50 hover:border-[#F8F5FF]/70"
            >
              Feedback
            </ShinyButton>
          )}
        </>
      }
    >
      {/* Flat Coursework Overview Strip (05: Avoid redundant nested cards) */}
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.25, delay: 0.08 }}
        className="py-4 border-b border-[#5427B4]/15 dark:border-[#874FFF]/20"
      >
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-2 max-w-xl">
            <h2 className="font-display text-lg font-bold text-[#1B133A] dark:text-[#F8F5FF]">
              Coursework Overview
            </h2>

            {/* Concise status badge row (status communicated via text + color) */}
            <div className="flex flex-wrap items-center gap-2 text-xs font-semibold">
              <span className="px-3 py-1 rounded-lg bg-white dark:bg-[#130E2E] text-[#1B133A] dark:text-[#F8F5FF] border border-[#5427B4]/15">
                Total: <strong className="text-[#5427B4] dark:text-[#C4B5FD]">{totalAssignments}</strong>
              </span>
              <span className="px-3 py-1 rounded-lg bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200/60 dark:border-emerald-800/60">
                Submitted: <strong>{submittedCount}</strong>
              </span>
              <span className="px-3 py-1 rounded-lg bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border border-amber-200/60 dark:border-amber-800/60">
                Pending: <strong>{pendingAssignments}</strong>
              </span>
              <span className="px-3 py-1 rounded-lg bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border border-rose-200/60 dark:border-rose-800/60">
                Overdue: <strong>{overdueAssignments}</strong>
              </span>
              <span className="px-3 py-1 rounded-lg bg-[#ECE6FF] dark:bg-[#241054]/80 text-[#5427B4] dark:text-[#C4B5FD] border border-[#5427B4]/20 dark:border-[#874FFF]/35">
                Notices: <strong>{unreadCount}</strong>
              </span>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-4 shrink-0">
            {onViewCoursesTab && (
              <ShinyButton
                id="student-view-courses-cta-card"
                variant="secondary"
                size="md"
                onClick={onViewCoursesTab}
                icon={<BookOpen className="w-4 h-4 text-[#5427B4] dark:text-[#C4B5FD]" />}
              >
                Courses & Materials
              </ShinyButton>
            )}
            <ShinyButton
              id="dashboard-card-view-assignments-btn"
              variant="cta"
              size="md"
              onClick={onOpenQuickSubmit}
              icon={<UploadCloud className="w-4 h-4" />}
            >
              Quick Submit
            </ShinyButton>
          </div>
        </div>
      </motion.div>

      {/* 5 Statistics Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
        {[
          {
            label: 'Total Coursework',
            icon: FileText,
            iconColor: 'text-[#5427B4] dark:text-[#C4B5FD]',
            value: totalAssignments,
            textColor: 'text-[#1B133A] dark:text-[#F8F5FF]',
            sub: 'Enrolled assignments',
          },
          {
            label: 'Pending',
            icon: Clock,
            iconColor: 'text-[#D9480F]',
            value: pendingAssignments,
            textColor: 'text-[#D9480F] dark:text-[#FDBA74]',
            sub: 'Awaiting your upload',
          },
          {
            label: 'Submitted',
            icon: CheckCircle2,
            iconColor: 'text-emerald-600',
            value: submittedCount,
            textColor: 'text-emerald-600 dark:text-emerald-400',
            sub: 'Delivered to professors',
          },
          {
            label: 'Graded',
            icon: Award,
            iconColor: 'text-[#874FFF]',
            value: gradedCount,
            textColor: 'text-[#5427B4] dark:text-[#C4B5FD]',
            sub: 'Evaluated with feedback',
          },
          {
            label: 'Upcoming Due',
            icon: AlertCircle,
            iconColor: 'text-rose-500',
            value: upcomingDeadlines,
            textColor: 'text-rose-600 dark:text-rose-400',
            sub: 'Action needed',
            className: 'col-span-2 sm:col-span-1',
          },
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

      {/* Coursework Completion Progress Section */}
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3, delay: 0.15 }}
        className="p-6 rounded-2xl bg-white dark:bg-[#130E2E] border border-[#5427B4]/20 dark:border-[#874FFF]/30 shadow-xs space-y-4"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-sm font-bold text-[#1B133A] dark:text-[#F8F5FF]">
              Coursework Progress
            </h2>
            <p className="text-xs text-[#4C3F78] dark:text-[#CFC3F7]">
              {submittedCount} of {totalAssignments} assignments submitted across all enrolled courses
            </p>
          </div>
          <span className="text-xs font-semibold px-4 py-1 rounded-full bg-[#ECE6FF] dark:bg-[#241054] text-[#5427B4] dark:text-[#C4B5FD] border border-[#5427B4]/20 dark:border-[#874FFF]/35 self-start sm:self-auto">
            {totalAssignments > 0 ? `${Math.round((submittedCount / totalAssignments) * 100)}% Completed` : 'No Assignments'}
          </span>
        </div>

        <ProgressBar
          value={totalAssignments > 0 ? Math.round((submittedCount / totalAssignments) * 100) : 0}
          variant="gradient"
          size="md"
          shimmer
        />
      </motion.div>

      {/* Grid: Upcoming Assignments & Recent Activity */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left 2 Cols: Upcoming Assignments Table */}
        <motion.div
          initial={{ opacity: 0, y: 15 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3, delay: 0.2 }}
          className="lg:col-span-2 rounded-2xl bg-white dark:bg-[#130E2E] border border-[#5427B4]/20 dark:border-[#874FFF]/30 shadow-xs overflow-hidden"
        >
          <div className="p-6 border-b border-[#5427B4]/15 dark:border-[#874FFF]/20 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-sm font-bold text-[#1B133A] dark:text-[#F8F5FF]">
                Active Assignments
              </h2>
              <p className="text-xs text-[#4C3F78] dark:text-[#B8A9E8]">
                Sorted by nearest deadline first
              </p>
            </div>
            <div className="flex items-center gap-2">
              <ShinyButton
                id="dashboard-table-submit-btn"
                variant="cta"
                size="sm"
                onClick={onOpenQuickSubmit}
                icon={<UploadCloud className="w-3.5 h-3.5" />}
              >
                Quick Submit
              </ShinyButton>
              <span className="text-xs font-semibold text-[#5427B4] dark:text-[#C4B5FD] bg-[#ECE6FF] dark:bg-[#241054] px-4 py-1.5 rounded-xl">
                {sortedUpcomingAssignments.length} Assignments
              </span>
            </div>
          </div>

          {/* Mobile Card List (360px - 639px) */}
          <div className="sm:hidden divide-y divide-[#5427B4]/10 dark:divide-[#874FFF]/15">
            {sortedUpcomingAssignments.length === 0 ? (
              <div className="py-8 px-4 text-center text-xs text-[#4C3F78] dark:text-[#B8A9E8]">
                {enrolledCourses.length === 0
                  ? 'No enrolled courses found. Tap "My Courses" to enroll.'
                  : 'No active assignments posted for your enrolled courses.'}
              </div>
            ) : (
              sortedUpcomingAssignments.map((asg) => {
                const submission = studentSubmissions.find((s) => s.assignmentId === asg.id);
                const isOverdue = now > new Date(asg.dueAt);

                return (
                  <div key={asg.id} className="p-4 space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <span className="text-[10px] font-bold text-[#5427B4] dark:text-[#C4B5FD] uppercase tracking-wide">
                          {asg.courseCode}
                        </span>
                        <p className="text-xs font-bold text-[#1B133A] dark:text-[#F8F5FF] truncate">
                          {asg.title}
                        </p>
                      </div>
                      <span
                        className={`shrink-0 px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          submission
                            ? submission.status === 'graded'
                              ? 'bg-[#ECE6FF] dark:bg-[#241054] text-[#5427B4] dark:text-[#C4B5FD]'
                              : 'bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300'
                            : isOverdue
                            ? 'bg-rose-100 dark:bg-rose-950 text-rose-700 dark:text-rose-300'
                            : 'bg-amber-100 dark:bg-amber-950 text-amber-700 dark:text-amber-300'
                        }`}
                      >
                        {submission
                          ? submission.status === 'graded'
                            ? `Graded ${submission.grade?.marksObtained}/${asg.maxMarks}`
                            : 'Submitted'
                          : isOverdue
                          ? 'Past Due'
                          : `Due ${new Date(asg.dueAt).toLocaleDateString([], { month: 'short', day: 'numeric' })}`}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] text-[#4C3F78] dark:text-[#B8A9E8]">
                        Max {asg.maxMarks} marks
                      </span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => onSelectAssignment(asg)}
                          className="px-4 py-2 rounded-xl border border-[#5427B4]/25 dark:border-[#874FFF]/35 text-[11px] font-semibold text-[#35177A] dark:text-[#E5DAFF] cursor-pointer"
                        >
                          View
                        </button>
                        {(!submission || asg.allowResubmission) && (
                          <button
                            type="button"
                            onClick={() => onOpenSubmitModal(asg)}
                            className="px-4 py-2 rounded-xl bg-[#D9480F] hover:bg-[#C2410C] text-white text-[11px] font-bold cursor-pointer"
                          >
                            {submission ? 'Resubmit' : 'Submit'}
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          <div className="hidden sm:block overflow-x-auto">
            <table className="w-full text-start text-xs">
              <thead className="bg-[#F8F5FF] dark:bg-[#1B123F] text-[#4C3F78] dark:text-[#C4B5FD] uppercase tracking-wider text-[10px] font-bold border-b border-[#5427B4]/15 dark:border-[#874FFF]/20">
                <tr>
                  <th className="py-3 px-4">Assignment</th>
                  <th className="py-3 px-4">Course</th>
                  <th className="py-3 px-4">Due Date</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-end">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#5427B4]/10 dark:divide-[#874FFF]/15">
                {sortedUpcomingAssignments.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-8 text-center text-[#4C3F78] dark:text-[#B8A9E8]">
                      {enrolledCourses.length === 0 ? (
                        <div className="space-y-2">
                          <p className="font-semibold text-[#1B133A] dark:text-[#F8F5FF]">No Enrolled Courses Found</p>
                          <p className="text-[11px] text-[#4C3F78] dark:text-[#B8A9E8] max-w-sm mx-auto">
                            You have not added any subjects yet. Click &quot;My Courses&quot; &rarr; &quot;Add New Course&quot; to begin.
                          </p>
                        </div>
                      ) : (
                        'No active assignments posted for your enrolled courses.'
                      )}
                    </td>
                  </tr>
                ) : (
                  sortedUpcomingAssignments.map((asg) => {
                    const submission = studentSubmissions.find((s) => s.assignmentId === asg.id);
                    const isOverdue = now > new Date(asg.dueAt);

                    let statusBadge = (
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#ECE6FF] dark:bg-[#241054] text-[#5427B4] dark:text-[#C4B5FD]">
                        Not Started
                      </span>
                    );

                    if (submission) {
                      if (submission.status === 'graded') {
                        statusBadge = (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#ECE6FF] dark:bg-[#241054] text-[#5427B4] dark:text-[#C4B5FD]">
                            Graded ({submission.grade?.marksObtained}/{asg.maxMarks})
                          </span>
                        );
                      } else if (submission.isLate) {
                        statusBadge = (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 dark:bg-amber-950 text-amber-700 dark:text-amber-300">
                            Submitted Late
                          </span>
                        );
                      } else {
                        statusBadge = (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300">
                            Submitted
                          </span>
                        );
                      }
                    } else if (isOverdue) {
                      statusBadge = (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-100 dark:bg-rose-950 text-rose-700 dark:text-rose-300">
                          Past Due
                        </span>
                      );
                    }

                    return (
                      <tr
                        key={asg.id}
                        className="hover:bg-[#F8F5FF]/70 dark:hover:bg-[#1B123F]/50 transition-colors"
                      >
                        <td className="py-4 px-4">
                          <p className="font-semibold text-[#1B133A] dark:text-[#F8F5FF] truncate max-w-[200px]">
                            {asg.title}
                          </p>
                          <p className="text-[10px] text-[#4C3F78] dark:text-[#B8A9E8]">Max: {asg.maxMarks} marks</p>
                        </td>

                        <td className="py-4 px-4 font-semibold text-[#5427B4] dark:text-[#C4B5FD]">
                          {asg.courseCode}
                        </td>

                        <td className="py-4 px-4 text-[#4C3F78] dark:text-[#CFC3F7]">
                          {new Date(asg.dueAt).toLocaleDateString([], { month: 'short', day: 'numeric' })}
                        </td>

                        <td className="py-4 px-4">{statusBadge}</td>

                        <td className="py-4 px-4 text-end">
                          <div className="flex items-center justify-end gap-2">
                            <motion.button
                              whileHover={{ scale: 1.05 }}
                              whileTap={{ scale: 0.95 }}
                              onClick={() => onSelectAssignment(asg)}
                              className="px-4 py-2 rounded-xl border border-[#5427B4]/25 dark:border-[#874FFF]/35 text-[#35177A] dark:text-[#E5DAFF] hover:bg-[#ECE6FF] dark:hover:bg-[#241054] font-semibold cursor-pointer"
                            >
                              View
                            </motion.button>

                            {(!submission || asg.allowResubmission) && (
                              <motion.button
                                whileHover={{ scale: 1.05 }}
                                whileTap={{ scale: 0.95 }}
                                onClick={() => {
                                  onOpenSubmitModal(asg);
                                }}
                                className="px-4 py-2 rounded-xl bg-[#D9480F] hover:bg-[#C2410C] text-white font-bold text-xs flex items-center gap-1 shadow-sm cursor-pointer min-h-[36px]"
                              >
                                <span>{submission ? 'Resubmit' : 'Submit'}</span>
                              </motion.button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </motion.div>

        {/* Right 1 Col: Recent Activity & Notifications */}
        <motion.div
          initial={{ opacity: 0, y: 15 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3, delay: 0.25 }}
          className="rounded-2xl bg-white dark:bg-[#130E2E] border border-[#5427B4]/20 dark:border-[#874FFF]/30 shadow-xs p-6 space-y-4"
        >
          <div className="flex items-center justify-between pb-4 border-b border-[#5427B4]/15 dark:border-[#874FFF]/20">
            <div className="flex items-center gap-2">
              <BellRing className="w-4 h-4 text-[#5427B4] dark:text-[#C4B5FD]" />
              <h2 className="font-display text-sm font-bold text-[#1B133A] dark:text-[#F8F5FF]">
                Recent Activity
              </h2>
            </div>
            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#ECE6FF] dark:bg-[#241054] text-[#5427B4] dark:text-[#C4B5FD]">
              {unreadCount} unread
            </span>
          </div>

          <div className="space-y-4">
            {recentNotifications.length === 0 ? (
              <p className="text-xs text-[#4C3F78] dark:text-[#B8A9E8] text-center py-6">No recent updates</p>
            ) : (
              recentNotifications.map((item, idx) => (
                <motion.div
                  key={item.id}
                  initial={{ opacity: 0, x: 10 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ duration: 0.2, delay: 0.1 + idx * 0.05 }}
                  className="p-4 rounded-xl bg-[#F8F5FF] dark:bg-[#1B123F] border border-[#5427B4]/15 dark:border-[#874FFF]/25 hover:border-[#5427B4]/40 transition-colors"
                >
                  <p className="text-xs font-bold text-[#1B133A] dark:text-[#F8F5FF]">{item.title}</p>
                  <p className="text-[11px] text-[#4C3F78] dark:text-[#CFC3F7] mt-1 leading-relaxed">
                    {item.message}
                  </p>
                  <p className="text-[10px] text-[#4C3F78]/80 dark:text-[#B8A9E8] mt-2 font-mono">
                    {new Date(item.createdAt).toLocaleDateString([], { month: 'short', day: 'numeric' })}
                  </p>
                </motion.div>
              ))
            )}
          </div>
        </motion.div>
      </div>

      {/* Dedicated Section: Recent Submissions & Digital Receipt Search */}
      <motion.div
        initial={{ opacity: 0, y: 15 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35, delay: 0.3 }}
        id="student-dashboard-submissions-search-section"
        className="rounded-2xl bg-white dark:bg-[#130E2E] border border-[#5427B4]/20 dark:border-[#874FFF]/30 shadow-xs overflow-hidden"
      >
        {/* Section Header & Search Input */}
        <div className="p-6 border-b border-[#5427B4]/15 dark:border-[#874FFF]/20 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <FileCheck className="w-4 h-4 text-emerald-500" />
              <h2 className="font-display text-sm font-bold text-[#1B133A] dark:text-[#F8F5FF]">
                Submissions & Receipts
              </h2>
            </div>
            <p className="text-xs text-[#4C3F78] dark:text-[#CFC3F7] mt-1">
              Instantly search coursework submissions by assignment title, receipt ID, or course code
            </p>
          </div>

          <div className="flex flex-wrap sm:flex-nowrap items-center gap-2 sm:gap-4 w-full md:w-auto">
            <div className="relative flex-1 min-w-0 sm:min-w-[280px]">
              <Search className="w-4 h-4 text-[#5427B4] dark:text-[#C4B5FD] absolute start-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="submission-search-input"
                type="text"
                value={submissionSearchQuery}
                onChange={(e) => setSubmissionSearchQuery(e.target.value)}
                placeholder="Filter by title or receipt ID (e.g. REC-)..."
                className="w-full ps-9 pe-8 py-2 rounded-xl text-xs bg-[#F8F5FF] dark:bg-[#1B123F] border border-[#5427B4]/20 dark:border-[#874FFF]/30 text-[#1B133A] dark:text-[#F8F5FF] placeholder-[#4C3F78]/70 focus:outline-hidden focus:ring-2 focus:ring-[#874FFF]/30 focus:border-[#5427B4] transition-all"
              />
              {submissionSearchQuery && (
                <button
                  type="button"
                  onClick={() => setSubmissionSearchQuery('')}
                  className="absolute end-2.5 top-1/2 -translate-y-1/2 text-[#4C3F78] hover:text-[#1B133A] dark:text-[#B8A9E8] dark:hover:text-white p-0.5 cursor-pointer"
                  title="Clear search"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <span className="text-[11px] font-semibold text-[#5427B4] dark:text-[#C4B5FD] bg-[#ECE6FF] dark:bg-[#241054] px-4 py-2 rounded-xl whitespace-nowrap font-mono tabular-nums">
              {filteredSubmissions.length} of {studentSubmissions.length}
            </span>
          </div>
        </div>

        {/* Results Empty State or Table */}
        {filteredSubmissions.length === 0 ? (
          <div className="py-8 px-4 text-center text-[#4C3F78] dark:text-[#B8A9E8]">
            {submissionSearchQuery ? (
              <div className="space-y-2">
                <p className="text-xs font-semibold text-[#1B133A] dark:text-[#F8F5FF]">
                  No submissions matching &ldquo;{submissionSearchQuery}&rdquo;
                </p>
                <p className="text-[11px] max-w-xs mx-auto">
                  Check for spelling errors or try searching with a receipt prefix (e.g. REC).
                </p>
                <button
                  type="button"
                  onClick={() => setSubmissionSearchQuery('')}
                  className="mt-2 px-4 py-2 text-xs font-semibold text-[#5427B4] dark:text-[#FDBA74] hover:underline cursor-pointer"
                >
                  Clear Search
                </button>
              </div>
            ) : (
              <div className="space-y-2">
                <p className="text-xs font-semibold text-[#1B133A] dark:text-[#F8F5FF]">
                  No Coursework Submissions Yet
                </p>
                <p className="text-[11px] max-w-xs mx-auto">
                  When you submit assignments, your verifiable digital receipts and file records will appear here.
                </p>
              </div>
            )}
          </div>
        ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-start text-xs">
            <thead className="bg-[#F8F5FF] dark:bg-[#1B123F] text-[#4C3F78] dark:text-[#C4B5FD] uppercase tracking-wider text-[10px] font-bold border-b border-[#5427B4]/15 dark:border-[#874FFF]/20">
              <tr>
                <th className="py-3 px-4">Assignment & Course</th>
                <th className="py-3 px-4">Receipt ID</th>
                <th className="py-3 px-4">File Name</th>
                <th className="py-3 px-4">Submitted Date</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-end">Receipt Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#5427B4]/10 dark:divide-[#874FFF]/15">
              {filteredSubmissions.map((sub) => {
                  const evaluator = storage.getAssignedFacultyForCourseOrAssignment(
                    sub.courseId,
                    sub.assignmentId,
                    sub.facultyNames
                  );
                  let statusBadge = (
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300">
                      On-Time
                    </span>
                  );

                  if (sub.status === 'graded') {
                    statusBadge = (
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#ECE6FF] dark:bg-[#241054] text-[#5427B4] dark:text-[#C4B5FD]">
                        Graded ({sub.grade?.marksObtained || 0} pts)
                      </span>
                    );
                  } else if (sub.isLate) {
                    statusBadge = (
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 dark:bg-amber-950 text-amber-700 dark:text-amber-300">
                        Late ({sub.lateDays || 1}d)
                      </span>
                    );
                  }

                  return (
                    <tr
                      key={sub.id}
                      className="hover:bg-[#F8F5FF]/70 dark:hover:bg-[#1B123F]/50 transition-colors"
                    >
                      <td className="py-4 px-4">
                        <p className="font-semibold text-[#1B133A] dark:text-[#F8F5FF] truncate max-w-[220px]">
                          {sub.assignmentTitle}
                        </p>
                        <p className="text-[11px] text-[#4C3F78] dark:text-[#CFC3F7] flex items-center gap-2 mt-0.5">
                          <span className="font-bold text-[#5427B4] dark:text-[#C4B5FD]">{sub.courseCode}</span>
                          <span>·</span>
                          <span className="truncate max-w-[140px]">{sub.courseName}</span>
                        </p>
                        <p className="text-[10px] text-[#874FFF] dark:text-[#FDBA74] font-medium mt-0.5 truncate max-w-[220px]">
                          Evaluator: {sub.grade?.gradedByName || evaluator.names.join(', ')}
                        </p>
                      </td>

                      <td className="py-4 px-4">
                        <span className="font-mono text-xs font-bold text-[#1B133A] dark:text-[#F8F5FF] bg-[#F8F5FF] dark:bg-[#1B123F] px-2 py-1 rounded-lg border border-[#5427B4]/20 dark:border-[#874FFF]/30">
                          {sub.receiptId}
                        </span>
                      </td>

                      <td className="py-4 px-4 font-mono text-[11px] text-[#4C3F78] dark:text-[#CFC3F7] truncate max-w-[150px]">
                        {sub.fileName}
                      </td>

                      <td className="py-4 px-4 text-[#4C3F78] dark:text-[#CFC3F7] tabular-nums">
                        {new Date(sub.submittedAt).toLocaleString([], {
                          month: 'short',
                          day: 'numeric',
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </td>

                      <td className="py-4 px-4">{statusBadge}</td>

                      <td className="py-4 px-4 text-end">
                        <motion.button
                          whileHover={{ scale: 1.05 }}
                          whileTap={{ scale: 0.95 }}
                          onClick={() => setSelectedReceiptSubmission(sub)}
                          className="px-4 py-2 rounded-xl border border-[#5427B4]/25 dark:border-[#874FFF]/35 bg-[#ECE6FF]/70 dark:bg-[#241054]/60 text-[#5427B4] dark:text-[#E5DAFF] hover:bg-[#ECE6FF] dark:hover:bg-[#241054] font-semibold text-xs flex items-center gap-2 ms-auto cursor-pointer"
                        >
                          <Receipt className="w-3.5 h-3.5" />
                          View Receipt
                        </motion.button>
                      </td>
                    </tr>
                  );
                })}
            </tbody>
          </table>
        </div>
        )}
      </motion.div>

      {/* Interactive Receipt Modal */}
      <ReceiptModal
        submission={selectedReceiptSubmission}
        isOpen={!!selectedReceiptSubmission}
        onClose={() => setSelectedReceiptSubmission(null)}
      />
    </DuskScrollStage>
    </PullToRefresh>
  );
};
