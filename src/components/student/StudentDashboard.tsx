import React, { useState } from 'react';
import { motion } from 'motion/react';
import { useAuth } from '../../context/AuthContext';
import { useNotifications } from '../../context/NotificationContext';
import { storage } from '../../services/storage';
import { Assignment, Submission } from '../../types';
import { ProgressBar } from '@/components/ui/progress-bar';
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
    <div id="student-dashboard" className="space-y-6">
      {/* Welcome Section */}
      <motion.div
        initial={{ opacity: 0, y: 15 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35, ease: 'easeOut' }}
        className="p-6 rounded-2xl bg-gradient-to-r from-blue-900 via-blue-800 to-indigo-900 text-white shadow-lg relative overflow-hidden"
      >
        <div className="absolute right-0 top-0 w-80 h-80 bg-white/5 rounded-full blur-2xl -translate-y-10 translate-x-10 pointer-events-none" />
        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-blue-500/20 text-blue-200 text-xs font-semibold mb-3 border border-blue-400/20">
              <Sparkles className="w-3.5 h-3.5 text-amber-300 animate-pulse" />
              Academic Session 2026–2027 • Fall Term
            </div>
            <h1 className="text-2xl sm:text-3xl font-black tracking-tight">
              Welcome back, {user.name}
            </h1>
            <div className="flex flex-wrap items-center gap-3 text-xs text-blue-200 mt-2 font-medium">
              <span className="flex items-center gap-1.5">
                <GraduationCap className="w-4 h-4 text-blue-300" />
                ID: <span className="font-mono text-white font-bold">{user.studentIdNumber || 'CS-2024-001'}</span>
              </span>
              <span>•</span>
              <span>{user.departmentName || 'Computer Science & Engineering'}</span>
              <span>•</span>
              <span>Semester {user.semester || 5}</span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <motion.button
              whileHover={{ scale: 1.03 }}
              whileTap={{ scale: 0.97 }}
              id="student-quick-submit-hero-cta"
              onClick={onOpenQuickSubmit}
              className="px-4 py-2.5 rounded-xl bg-white text-blue-900 hover:bg-blue-50 text-xs font-bold transition-all shadow-md flex items-center gap-2 cursor-pointer"
            >
              <UploadCloud className="w-4 h-4 text-blue-600" />
              Quick Submit
            </motion.button>
            {onViewCoursesTab && (
              <motion.button
                whileHover={{ scale: 1.03 }}
                whileTap={{ scale: 0.97 }}
                id="student-view-courses-cta"
                onClick={onViewCoursesTab}
                className="px-3.5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-xs font-semibold text-white transition-all shadow-md shadow-indigo-600/30 flex items-center gap-2 cursor-pointer"
              >
                <BookOpen className="w-4 h-4 text-indigo-200" />
                My Courses
              </motion.button>
            )}
            <motion.button
              whileHover={{ scale: 1.03 }}
              whileTap={{ scale: 0.97 }}
              id="student-view-submissions-cta"
              onClick={onViewSubmissionsTab}
              className="px-3.5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-xs font-semibold text-white transition-all shadow-md shadow-blue-600/30 flex items-center gap-2 cursor-pointer"
            >
              <FileText className="w-4 h-4" />
              Submissions
            </motion.button>
            <motion.button
              whileHover={{ scale: 1.03 }}
              whileTap={{ scale: 0.97 }}
              id="student-view-grades-cta"
              onClick={onViewGradesTab}
              className="px-3.5 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 border border-white/20 text-xs font-semibold text-white transition-all backdrop-blur-xs flex items-center gap-2 cursor-pointer"
            >
              <Award className="w-4 h-4 text-amber-300" />
              Gradebook
              {unreadGradeAlerts > 0 && (
                <span className="px-1.5 py-0.5 rounded-full bg-amber-400 text-slate-950 text-[10px] font-extrabold leading-none">
                  {unreadGradeAlerts}
                </span>
              )}
            </motion.button>
            {onViewFeedbackTab && (
              <motion.button
                whileHover={{ scale: 1.03 }}
                whileTap={{ scale: 0.97 }}
                id="student-view-feedback-cta"
                onClick={onViewFeedbackTab}
                className="px-3.5 py-2.5 rounded-xl bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-300/30 text-xs font-semibold text-white transition-all backdrop-blur-xs flex items-center gap-2 cursor-pointer"
              >
                <MessageSquare className="w-4 h-4 text-cyan-300" />
                Feedback
              </motion.button>
            )}
          </div>
        </div>
      </motion.div>

      {/* Featured Assignment Submission Card */}
      <motion.div
        initial={{ opacity: 0, y: 15 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3, delay: 0.1 }}
        className="p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-sm relative overflow-hidden"
      >
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="space-y-2 max-w-xl">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-blue-50 dark:bg-blue-950/80 text-blue-700 dark:text-blue-300 text-xs font-bold border border-blue-200/60 dark:border-blue-800/60">
              <BookOpen className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
              Online Portal
            </div>
            <h2 className="text-xl font-black text-slate-900 dark:text-white flex items-center gap-2">
              <span>📚 Assignment Submission</span>
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed font-medium">
              View your assignments and submit your work online.
            </p>

            {/* Small summary badge row */}
            <div className="pt-2 flex flex-wrap items-center gap-2 text-xs font-semibold">
              <span className="px-3 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                Total Assignments: <strong className="text-blue-600 dark:text-blue-400">{totalAssignments}</strong>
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
              <span className="px-3 py-1 rounded-lg bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border border-indigo-200/60 dark:border-indigo-800/60">
                Unread Notices: <strong>{unreadCount}</strong>
              </span>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 shrink-0">
            {onViewCoursesTab && (
              <motion.button
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.98 }}
                id="student-view-courses-cta"
                onClick={onViewCoursesTab}
                className="px-6 py-3.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 font-bold text-xs shadow-xs flex items-center justify-center gap-2 cursor-pointer transition-colors"
              >
                <BookOpen className="w-4 h-4 text-indigo-500" />
                Courses & Materials
              </motion.button>
            )}
            <motion.button
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.98 }}
              id="dashboard-card-view-assignments-btn"
              onClick={onOpenQuickSubmit}
              className="px-6 py-3.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs shadow-md shadow-blue-600/20 flex items-center justify-center gap-2 cursor-pointer transition-colors"
            >
              <UploadCloud className="w-4 h-4" />
              Quick Submit
            </motion.button>
          </div>
        </div>
      </motion.div>

      {/* 5 Statistics Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
        {[
          {
            label: 'Total Coursework',
            icon: FileText,
            iconColor: 'text-blue-500',
            value: totalAssignments,
            textColor: 'text-slate-900 dark:text-white',
            sub: 'Enrolled assignments',
          },
          {
            label: 'Pending',
            icon: Clock,
            iconColor: 'text-amber-500',
            value: pendingAssignments,
            textColor: 'text-amber-600 dark:text-amber-400',
            sub: 'Awaiting your upload',
          },
          {
            label: 'Submitted',
            icon: CheckCircle2,
            iconColor: 'text-emerald-500',
            value: submittedCount,
            textColor: 'text-emerald-600 dark:text-emerald-400',
            sub: 'Delivered to professors',
          },
          {
            label: 'Graded',
            icon: Award,
            iconColor: 'text-purple-500',
            value: gradedCount,
            textColor: 'text-purple-600 dark:text-purple-400',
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
              className={`p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-xs transition-shadow hover:shadow-md ${stat.className || ''}`}
            >
              <div className="flex items-center justify-between text-slate-400 mb-2">
                <span className="text-xs font-semibold">{stat.label}</span>
                <StatIcon className={`w-4 h-4 ${stat.iconColor}`} />
              </div>
              <p className={`text-2xl font-black ${stat.textColor}`}>{stat.value}</p>
              <p className="text-[11px] text-slate-400 mt-0.5">{stat.sub}</p>
            </motion.div>
          );
        })}
      </div>

      {/* Coursework Completion Progress Section */}
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3, delay: 0.15 }}
        className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-xs space-y-3"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">
              Term Coursework Completion Progress
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {submittedCount} of {totalAssignments} assignments submitted across all enrolled courses
            </p>
          </div>
          <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 border border-blue-200/60 dark:border-blue-800/60 self-start sm:self-auto">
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
          className="lg:col-span-2 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-xs overflow-hidden"
        >
          <div className="p-5 border-b border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                Upcoming & Active Assignments
              </h2>
              <p className="text-xs text-slate-400">
                Sorted by nearest deadline first
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                id="dashboard-table-submit-btn"
                onClick={onOpenQuickSubmit}
                className="px-3 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold flex items-center gap-1.5 shadow-xs transition-colors cursor-pointer"
              >
                <UploadCloud className="w-3.5 h-3.5" />
                Quick Submit
              </button>
              <span className="text-xs font-semibold text-slate-500 dark:text-slate-400 bg-slate-100 dark:bg-slate-800 px-2.5 py-1 rounded-lg">
                {sortedUpcomingAssignments.length} Assignments
              </span>
            </div>
          </div>

          {/* Mobile Card List (360px - 639px) */}
          <div className="sm:hidden divide-y divide-slate-100 dark:divide-slate-800/80">
            {sortedUpcomingAssignments.length === 0 ? (
              <div className="py-10 px-4 text-center text-xs text-slate-400">
                {enrolledCourses.length === 0
                  ? 'No enrolled courses found. Tap "My Courses" to enroll.'
                  : 'No active assignments posted for your enrolled courses.'}
              </div>
            ) : (
              sortedUpcomingAssignments.map((asg) => {
                const submission = studentSubmissions.find((s) => s.assignmentId === asg.id);
                const isOverdue = now > new Date(asg.dueAt);

                return (
                  <div key={asg.id} className="p-4 space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <span className="text-[10px] font-bold text-blue-600 dark:text-blue-400 uppercase tracking-wide">
                          {asg.courseCode}
                        </span>
                        <p className="text-xs font-bold text-slate-900 dark:text-white truncate">
                          {asg.title}
                        </p>
                      </div>
                      <span
                        className={`shrink-0 px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          submission
                            ? submission.status === 'graded'
                              ? 'bg-purple-100 dark:bg-purple-950 text-purple-700 dark:text-purple-300'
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
                      <span className="text-[11px] text-slate-500 dark:text-slate-400">
                        Max {asg.maxMarks} marks
                      </span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => onSelectAssignment(asg)}
                          className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-[11px] font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
                        >
                          View
                        </button>
                        {(!submission || asg.allowResubmission) && (
                          <button
                            type="button"
                            onClick={() => onOpenSubmitModal(asg)}
                            className="px-3 py-1.5 rounded-lg bg-blue-600 text-white text-[11px] font-bold cursor-pointer"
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
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 dark:bg-slate-800/50 text-slate-500 dark:text-slate-400 uppercase tracking-wider text-[10px] font-bold border-b border-slate-100 dark:border-slate-800">
                <tr>
                  <th className="py-3 px-4">Assignment</th>
                  <th className="py-3 px-4">Course</th>
                  <th className="py-3 px-4">Due Date</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                {sortedUpcomingAssignments.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-10 text-center text-slate-400">
                      {enrolledCourses.length === 0 ? (
                        <div className="space-y-2">
                          <p className="font-semibold text-slate-700 dark:text-slate-300">No Enrolled Courses Found</p>
                          <p className="text-[11px] text-slate-400 max-w-sm mx-auto">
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
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                        Not Started
                      </span>
                    );

                    if (submission) {
                      if (submission.status === 'graded') {
                        statusBadge = (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-purple-100 dark:bg-purple-950 text-purple-700 dark:text-purple-300">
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
                        className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors"
                      >
                        <td className="py-3.5 px-4">
                          <p className="font-semibold text-slate-900 dark:text-white truncate max-w-[200px]">
                            {asg.title}
                          </p>
                          <p className="text-[10px] text-slate-400">Max: {asg.maxMarks} marks</p>
                        </td>

                        <td className="py-3.5 px-4 font-medium text-slate-700 dark:text-slate-300">
                          {asg.courseCode}
                        </td>

                        <td className="py-3.5 px-4 text-slate-600 dark:text-slate-400">
                          {new Date(asg.dueAt).toLocaleDateString([], { month: 'short', day: 'numeric' })}
                        </td>

                        <td className="py-3.5 px-4">{statusBadge}</td>

                        <td className="py-3.5 px-4 text-right">
                          <div className="flex items-center justify-end gap-2">
                            <motion.button
                              whileHover={{ scale: 1.05 }}
                              whileTap={{ scale: 0.95 }}
                              onClick={() => onSelectAssignment(asg)}
                              className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 font-medium cursor-pointer"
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
                                className="px-2.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs flex items-center gap-1 shadow-sm cursor-pointer min-h-[36px]"
                              >
                                <span>📄 {submission ? 'Resubmit' : 'Submit'}</span>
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
          className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-xs p-5 space-y-4"
        >
          <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
            <div className="flex items-center gap-2">
              <BellRing className="w-4 h-4 text-blue-500" />
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                Recent Activity
              </h2>
            </div>
            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400">
              {unreadCount} unread
            </span>
          </div>

          <div className="space-y-3">
            {recentNotifications.length === 0 ? (
              <p className="text-xs text-slate-400 text-center py-6">No recent updates</p>
            ) : (
              recentNotifications.map((item, idx) => (
                <motion.div
                  key={item.id}
                  initial={{ opacity: 0, x: 10 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ duration: 0.2, delay: 0.1 + idx * 0.05 }}
                  className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-100 dark:border-slate-800/80 hover:border-slate-200 dark:hover:border-slate-700 transition-colors"
                >
                  <p className="text-xs font-bold text-slate-800 dark:text-slate-200">{item.title}</p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 leading-relaxed">
                    {item.message}
                  </p>
                  <p className="text-[10px] text-slate-400 mt-1 font-mono">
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
        className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-xs overflow-hidden"
      >
        {/* Section Header & Search Input */}
        <div className="p-5 border-b border-slate-100 dark:border-slate-800 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <FileCheck className="w-4 h-4 text-emerald-500" />
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                Recent Submissions & Digital Receipts
              </h2>
            </div>
            <p className="text-xs text-slate-400 mt-0.5">
              Instantly search coursework submissions by assignment title, receipt ID, or course code
            </p>
          </div>

          <div className="flex flex-wrap sm:flex-nowrap items-center gap-2 sm:gap-3 w-full md:w-auto">
            {/* Search Input Bar */}
            <div className="relative flex-1 min-w-0 sm:min-w-[280px]">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="submission-search-input"
                type="text"
                value={submissionSearchQuery}
                onChange={(e) => setSubmissionSearchQuery(e.target.value)}
                placeholder="Filter by title or receipt ID (e.g. REC-)..."
                className="w-full pl-9 pr-8 py-2 rounded-xl text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 placeholder-slate-400 focus:outline-hidden focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all"
              />
              {submissionSearchQuery && (
                <button
                  type="button"
                  onClick={() => setSubmissionSearchQuery('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-0.5 cursor-pointer"
                  title="Clear search"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 bg-slate-100 dark:bg-slate-800 px-2.5 py-1.5 rounded-lg whitespace-nowrap font-mono tabular-nums">
              {filteredSubmissions.length} of {studentSubmissions.length}
            </span>
          </div>
        </div>

        {/* Results Empty State or Table */}
        {filteredSubmissions.length === 0 ? (
          <div className="py-10 px-4 text-center text-slate-400">
            {submissionSearchQuery ? (
              <div className="space-y-2">
                <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  No submissions matching &ldquo;{submissionSearchQuery}&rdquo;
                </p>
                <p className="text-[11px] text-slate-400 max-w-xs mx-auto">
                  Check for spelling errors or try searching with a receipt prefix (e.g. REC).
                </p>
                <button
                  type="button"
                  onClick={() => setSubmissionSearchQuery('')}
                  className="mt-2 px-3 py-1 text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
                >
                  Clear Search
                </button>
              </div>
            ) : (
              <div className="space-y-2">
                <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  No Coursework Submissions Yet
                </p>
                <p className="text-[11px] text-slate-400 max-w-xs mx-auto">
                  When you submit assignments, your verifiable digital receipts and file records will appear here.
                </p>
              </div>
            )}
          </div>
        ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 dark:bg-slate-800/50 text-slate-500 dark:text-slate-400 uppercase tracking-wider text-[10px] font-bold border-b border-slate-100 dark:border-slate-800">
              <tr>
                <th className="py-3 px-4">Assignment & Course</th>
                <th className="py-3 px-4">Receipt ID</th>
                <th className="py-3 px-4">File Name</th>
                <th className="py-3 px-4">Submitted Date</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Receipt Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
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
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-purple-100 dark:bg-purple-950 text-purple-700 dark:text-purple-300">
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
                      className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors"
                    >
                      <td className="py-3.5 px-4">
                        <p className="font-semibold text-slate-900 dark:text-white truncate max-w-[220px]">
                          {sub.assignmentTitle}
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1.5 mt-0.5">
                          <span className="font-bold text-blue-600 dark:text-blue-400">{sub.courseCode}</span>
                          <span>·</span>
                          <span className="truncate max-w-[140px]">{sub.courseName}</span>
                        </p>
                        <p className="text-[10px] text-indigo-600 dark:text-indigo-400 font-medium mt-0.5 truncate max-w-[220px]">
                          Evaluator: {sub.grade?.gradedByName || evaluator.names.join(', ')}
                        </p>
                      </td>

                      <td className="py-3.5 px-4">
                        <span className="font-mono text-xs font-bold text-slate-800 dark:text-slate-200 bg-slate-100 dark:bg-slate-800/80 px-2 py-1 rounded-md border border-slate-200/60 dark:border-slate-700">
                          {sub.receiptId}
                        </span>
                      </td>

                      <td className="py-3.5 px-4 font-mono text-[11px] text-slate-600 dark:text-slate-400 truncate max-w-[150px]">
                        {sub.fileName}
                      </td>

                      <td className="py-3.5 px-4 text-slate-600 dark:text-slate-400 tabular-nums">
                        {new Date(sub.submittedAt).toLocaleString([], {
                          month: 'short',
                          day: 'numeric',
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </td>

                      <td className="py-3.5 px-4">{statusBadge}</td>

                      <td className="py-3.5 px-4 text-right">
                        <motion.button
                          whileHover={{ scale: 1.05 }}
                          whileTap={{ scale: 0.95 }}
                          onClick={() => setSelectedReceiptSubmission(sub)}
                          className="px-2.5 py-1.5 rounded-lg border border-blue-200 dark:border-blue-900/60 bg-blue-50/60 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 hover:bg-blue-100 dark:hover:bg-blue-900/60 font-semibold text-xs flex items-center gap-1.5 ml-auto cursor-pointer"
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
    </div>
    </PullToRefresh>
  );
};
