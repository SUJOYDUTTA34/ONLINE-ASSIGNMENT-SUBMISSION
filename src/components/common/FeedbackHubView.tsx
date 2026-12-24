import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { motion } from 'motion/react';
import { useAuth } from '../../context/AuthContext';
import { useNotifications } from '../../context/NotificationContext';
import { storage } from '../../services/storage';
import { PortalFeedback } from '../../types';
import {
  MessageSquare,
  Star,
  Send,
  RefreshCw,
  CheckCircle2,
  Clock,
  Reply,
  Trash2,
  Sparkles,
  BookOpen,
  UserCheck,
  Award,
  Shield,
  Filter,
} from 'lucide-react';

const CATEGORY_OPTIONS: {
  id: PortalFeedback['category'];
  label: string;
  studentOnly?: boolean;
}[] = [
  { id: 'faculty_review', label: 'Faculty Teaching' },
  { id: 'course_quality', label: 'Course Content' },
  { id: 'assignment_clarity', label: 'Assignment Clarity' },
  { id: 'portal_experience', label: 'Portal Experience' },
  { id: 'faculty_note', label: 'Faculty Guidance / Note' },
];

const CATEGORY_LABELS: Record<string, string> = {
  faculty_review: 'Faculty Teaching',
  course_quality: 'Course Content',
  assignment_clarity: 'Assignment Clarity',
  portal_experience: 'Portal Experience',
  faculty_note: 'Faculty Guidance',
};

function formatTimeAgo(isoDate?: string): string {
  if (!isoDate) return 'Just now';
  const diffSec = Math.max(0, Math.floor((Date.now() - new Date(isoDate).getTime()) / 1000));
  if (diffSec < 60) return `${diffSec}s ago`;
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
  return new Date(isoDate).toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export const FeedbackHubView: React.FC = () => {
  const { user } = useAuth();
  const { showToast } = useNotifications();

  const [feedbacks, setFeedbacks] = useState<PortalFeedback[]>(() => storage.getFeedbacks());
  const [refreshing, setRefreshing] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [lastSyncedAt, setLastSyncedAt] = useState<string>(() => new Date().toISOString());

  // Composer State
  const courses = useMemo(
    () => (user ? storage.getCoursesForUser(user) : storage.getCourses()),
    [user]
  );
  const facultyMembers = useMemo(
    () =>
      (user ? storage.getUsers(user) : []).filter(
        (u) => u.role === 'faculty' && u.status !== 'inactive'
      ),
    [user]
  );

  const [selectedCourseId, setSelectedCourseId] = useState<string>(courses[0]?.id || 'GENERAL');
  const [selectedFacultyId, setSelectedFacultyId] = useState<string>(
    courses[0]?.facultyId || facultyMembers[0]?.id || ''
  );
  const [category, setCategory] = useState<PortalFeedback['category']>(
    user?.role === 'faculty' || user?.role === 'admin' ? 'faculty_note' : 'faculty_review'
  );
  const [rating, setRating] = useState<number>(5);
  const [message, setMessage] = useState('');
  const [isAnonymous, setIsAnonymous] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  // Reply state (Faculty/Admin)
  const [replyTargetId, setReplyTargetId] = useState<string | null>(null);
  const [replyDraft, setReplyDraft] = useState('');
  const [replying, setReplying] = useState(false);

  // Filter tabs
  const [viewMode, setViewMode] = useState<'interactive' | 'graded'>('interactive');
  const [filterCourse, setFilterCourse] = useState<string>('ALL');
  const [filterStatus, setFilterStatus] = useState<'ALL' | 'NEEDS_REPLY' | 'REPLIED'>('ALL');

  // Auto-sync instructor when course changes
  useEffect(() => {
    if (selectedCourseId === 'GENERAL') return;
    const course = courses.find((c) => c.id === selectedCourseId);
    if (course?.facultyId) {
      setSelectedFacultyId(course.facultyId);
    } else if (course?.facultyIds?.[0]) {
      setSelectedFacultyId(course.facultyIds[0]);
    }
  }, [selectedCourseId, courses]);

  const syncLiveFeedback = useCallback(
    async (showManualToast = false) => {
      setRefreshing(true);
      try {
        const list = await storage.refreshFeedbacksFromServer();
        setFeedbacks(list);
        setLastSyncedAt(new Date().toISOString());
        if (showManualToast) {
          showToast({
            type: 'success',
            title: 'Feedback Synced',
            message: `Loaded ${list.length} real-time feedback item(s).`,
          });
        }
      } finally {
        setRefreshing(false);
      }
    },
    [showToast]
  );

  useEffect(() => {
    void syncLiveFeedback(false);
    const onUpdated = () => {
      setFeedbacks(storage.getFeedbacks());
      setLastSyncedAt(new Date().toISOString());
    };
    window.addEventListener('oass:feedback-updated', onUpdated);
    window.addEventListener('oass:db-synced', onUpdated);

    const timer = window.setInterval(() => {
      if (typeof document === 'undefined' || document.visibilityState === 'visible') {
        void syncLiveFeedback(false);
      }
    }, 8000);

    return () => {
      window.removeEventListener('oass:feedback-updated', onUpdated);
      window.removeEventListener('oass:db-synced', onUpdated);
      window.clearInterval(timer);
    };
  }, [syncLiveFeedback]);

  const isPrivileged = user?.role === 'faculty' || user?.role === 'admin';

  const gradedAssignmentFeedback = useMemo(() => {
    if (!user || user.role !== 'student') return [];
    return storage
      .getSubmissions(user)
      .filter((s) => s.studentId === user.id && s.status === 'graded' && s.grade)
      .sort(
        (a, b) =>
          new Date(b.grade?.gradedAt || b.submittedAt).getTime() -
          new Date(a.grade?.gradedAt || a.submittedAt).getTime()
      );
  }, [user, feedbacks]);

  const filteredFeedbacks = useMemo(() => {
    return feedbacks.filter((fb) => {
      if (filterCourse !== 'ALL' && fb.courseId !== filterCourse) return false;
      if (filterStatus === 'NEEDS_REPLY' && fb.facultyReply) return false;
      if (filterStatus === 'REPLIED' && !fb.facultyReply) return false;
      return true;
    });
  }, [feedbacks, filterCourse, filterStatus]);

  const avgRating = useMemo(() => {
    if (feedbacks.length === 0) return '5.0';
    const sum = feedbacks.reduce((acc, f) => acc + (Number(f.rating) || 5), 0);
    return (sum / feedbacks.length).toFixed(1);
  }, [feedbacks]);

  if (!user) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    const trimmed = message.trim();
    if (trimmed.length < 3) {
      setFormError('Please enter at least 3 characters of feedback.');
      return;
    }
    const targetCourse =
      selectedCourseId !== 'GENERAL'
        ? courses.find((c) => c.id === selectedCourseId)
        : undefined;
    const targetFaculty = facultyMembers.find((f) => f.id === selectedFacultyId);

    setSubmitting(true);
    try {
      const res = await storage.submitFeedback({
        courseId: targetCourse?.id,
        courseCode: targetCourse?.code || targetCourse?.courseCode,
        courseName: targetCourse?.title || targetCourse?.courseName,
        facultyId: targetFaculty?.id || targetCourse?.facultyId,
        facultyName: targetFaculty?.name || targetCourse?.facultyName,
        category,
        rating,
        message: trimmed,
        isAnonymous: user.role === 'student' ? isAnonymous : false,
      });

      if (!res.success) {
        setFormError(res.error || 'Could not publish feedback right now.');
        return;
      }

      setMessage('');
      setRating(5);
      setIsAnonymous(false);
      setFeedbacks(storage.getFeedbacks());
      showToast({
        type: 'success',
        title: 'Feedback Published',
        message: 'Your feedback is now live across Student, Faculty, and Public activity feeds.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleSendReply = async (feedbackId: string) => {
    const clean = replyDraft.trim();
    if (clean.length < 2) {
      showToast({ type: 'warning', message: 'Please write a short reply before sending.' });
      return;
    }
    setReplying(true);
    try {
      const res = await storage.replyToFeedback(feedbackId, clean);
      if (!res.success) {
        showToast({ type: 'error', title: 'Reply Failed', message: res.error || 'Try again.' });
        return;
      }
      setReplyTargetId(null);
      setReplyDraft('');
      setFeedbacks(storage.getFeedbacks());
      showToast({
        type: 'success',
        title: 'Reply Sent',
        message: 'Faculty response published in real time.',
      });
    } finally {
      setReplying(false);
    }
  };

  const handleDelete = async (fb: PortalFeedback) => {
    if (!window.confirm('Remove this feedback item?')) return;
    const res = await storage.deleteFeedback(fb.id);
    if (!res.success) {
      showToast({ type: 'error', title: 'Delete Failed', message: res.error || 'Forbidden.' });
      return;
    }
    setFeedbacks(storage.getFeedbacks());
    showToast({ type: 'info', message: 'Feedback entry removed.' });
  };

  return (
    <div id="feedback-hub-view" className="space-y-6">
      {/* Clean White Header (Day) / High-Contrast Dark Header (Night) */}
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        className="rounded-2xl p-6 bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs border border-slate-200 dark:border-slate-800 relative overflow-hidden"
      >
        <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-50 dark:bg-emerald-950/70 border border-emerald-200 dark:border-emerald-700 text-emerald-700 dark:text-emerald-300 text-[11px] font-bold mb-2.5">
              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
              Real-Time Academic Feedback Stream
            </div>
            <h1 className="text-2xl sm:text-3xl font-black tracking-tight flex items-center gap-2.5 text-slate-900 dark:text-white">
              <MessageSquare className="w-7 h-7 text-blue-600 dark:text-cyan-400" />
              <span>Faculty &amp; Course Feedback Hub</span>
            </h1>
            <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 mt-1 max-w-2xl">
              {isPrivileged
                ? 'Review live student course feedback, reply directly in real time, and publish guidance notes.'
                : 'Share live ratings and feedback for your faculty & courses, and track instructor responses and graded remarks in real time.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <div className="px-3.5 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs">
              <span className="text-slate-500 dark:text-slate-300 block text-[10px]">Last Synced</span>
              <span className="font-mono font-semibold text-slate-900 dark:text-white">
                {formatTimeAgo(lastSyncedAt)}
              </span>
            </div>
            <button
              id="feedback-refresh-btn"
              type="button"
              disabled={refreshing}
              onClick={() => void syncLiveFeedback(true)}
              className="px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 dark:bg-cyan-500 dark:hover:bg-cyan-400 text-white dark:text-slate-950 font-bold text-xs flex items-center gap-2 shadow-sm cursor-pointer disabled:opacity-60 transition-colors"
            >
              <RefreshCw className={`w-4 h-4 ${refreshing ? 'animate-spin' : ''}`} />
              <span>{refreshing ? 'Syncing...' : 'Refresh Live'}</span>
            </button>
          </div>
        </div>
      </motion.div>

      {/* Metrics Bar */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3.5">
        <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-xs">
          <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
            Live Feedbacks
          </p>
          <p className="text-2xl font-black text-slate-900 dark:text-white mt-1">
            {feedbacks.length}
          </p>
        </div>
        <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-xs">
          <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
            Average Rating
          </p>
          <p className="text-2xl font-black text-amber-500 mt-1 flex items-center gap-1.5">
            {avgRating} <Star className="w-5 h-5 fill-amber-400 text-amber-400" />
          </p>
        </div>
        <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-xs">
          <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
            Faculty Replied
          </p>
          <p className="text-2xl font-black text-emerald-600 dark:text-emerald-400 mt-1">
            {feedbacks.filter((f) => Boolean(f.facultyReply)).length}
          </p>
        </div>
        <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-xs">
          <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
            {user.role === 'student' ? 'Graded Remarks' : 'Pending Replies'}
          </p>
          <p className="text-2xl font-black text-indigo-600 dark:text-indigo-400 mt-1">
            {user.role === 'student'
              ? gradedAssignmentFeedback.length
              : feedbacks.filter((f) => !f.facultyReply && f.authorRole !== 'faculty').length}
          </p>
        </div>
      </div>

      {/* Main Grid: Composer + Live Feed */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Composer */}
        <form
          id="portal-feedback-form"
          onSubmit={handleSubmit}
          className="lg:col-span-5 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 p-5 shadow-xs space-y-4"
        >
          <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
            <div>
              <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-cyan-500" />
                {isPrivileged ? 'Publish Faculty Feedback / Note' : 'Submit Faculty Feedback'}
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                Syncs instantaneously to portal & landing showcase
              </p>
            </div>
          </div>

          {formError && (
            <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 text-xs text-rose-700 dark:text-rose-300">
              {formError}
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Course / Subject
            </label>
            <select
              id="feedback-course-select"
              value={selectedCourseId}
              onChange={(e) => setSelectedCourseId(e.target.value)}
              className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-cyan-500"
            >
              {courses.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.code || c.courseCode} — {c.title || c.courseName}
                </option>
              ))}
              <option value="GENERAL">General Campus / Portal Feedback</option>
            </select>
          </div>

          {!isPrivileged && facultyMembers.length > 0 && (
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Faculty / Instructor
              </label>
              <select
                id="feedback-faculty-select"
                value={selectedFacultyId}
                onChange={(e) => setSelectedFacultyId(e.target.value)}
                className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-cyan-500"
              >
                <option value="">General / All Faculty</option>
                {facultyMembers.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.name} ({f.departmentName || 'Faculty'})
                  </option>
                ))}
              </select>
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Category
            </label>
            <div className="flex flex-wrap gap-1.5">
              {CATEGORY_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setCategory(opt.id)}
                  className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold border transition-colors cursor-pointer ${
                    category === opt.id
                      ? 'bg-cyan-600 border-cyan-600 text-white'
                      : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Rating ({rating}/5)
            </label>
            <div className="flex items-center gap-1.5">
              {[1, 2, 3, 4, 5].map((star) => (
                <button
                  key={star}
                  type="button"
                  onClick={() => setRating(star)}
                  className="p-1.5 rounded-lg hover:bg-amber-50 dark:hover:bg-amber-950/30 transition-transform hover:scale-110 cursor-pointer"
                  aria-label={`Rate ${star} out of 5`}
                >
                  <Star
                    className={`w-6 h-6 ${
                      star <= rating
                        ? 'fill-amber-400 text-amber-400'
                        : 'text-slate-300 dark:text-slate-600'
                    }`}
                  />
                </button>
              ))}
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                Feedback Message *
              </label>
              <span className="text-[10px] text-slate-400">{message.length}/1000</span>
            </div>
            <textarea
              id="feedback-message-input"
              rows={4}
              maxLength={1000}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder={
                isPrivileged
                  ? 'Write feedback, evaluation summary, or general guidance for students...'
                  : 'Share your experience about lectures, clarity, assignments, or faculty support...'
              }
              className="w-full p-3 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-cyan-500"
              required
            />
          </div>

          {user.role === 'student' && (
            <label className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={isAnonymous}
                onChange={(e) => setIsAnonymous(e.target.checked)}
                className="rounded text-cyan-600 focus:ring-cyan-500"
              />
              <Shield className="w-3.5 h-3.5 text-slate-400" />
              <span>Keep my name anonymous in portal feed</span>
            </label>
          )}

          <button
            id="feedback-submit-btn"
            type="submit"
            disabled={submitting}
            className="w-full py-2.5 px-4 rounded-xl bg-gradient-to-r from-cyan-600 to-blue-600 hover:from-cyan-500 hover:to-blue-500 text-white text-xs font-bold shadow-md shadow-cyan-600/20 flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60 transition-all"
          >
            <Send className="w-4 h-4" />
            <span>{submitting ? 'Publishing...' : 'Publish Feedback Live'}</span>
          </button>
        </form>

        {/* Right: Real-Time Feedback Feed */}
        <div className="lg:col-span-7 space-y-4">
          {/* Controls */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setViewMode('interactive')}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
                  viewMode === 'interactive'
                    ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                Live Feedback ({feedbacks.length})
              </button>
              {user.role === 'student' && (
                <button
                  type="button"
                  onClick={() => setViewMode('graded')}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
                    viewMode === 'graded'
                      ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900'
                      : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  Graded Remarks ({gradedAssignmentFeedback.length})
                </button>
              )}
            </div>

            {viewMode === 'interactive' && (
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <Filter className="w-3.5 h-3.5 text-slate-400" />
                <select
                  value={filterCourse}
                  onChange={(e) => setFilterCourse(e.target.value)}
                  className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs"
                >
                  <option value="ALL">All Courses</option>
                  {courses.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.code || c.courseCode}
                    </option>
                  ))}
                </select>
                <select
                  value={filterStatus}
                  onChange={(e) => setFilterStatus(e.target.value as any)}
                  className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs"
                >
                  <option value="ALL">All Status</option>
                  <option value="NEEDS_REPLY">Needs Reply</option>
                  <option value="REPLIED">Replied</option>
                </select>
              </div>
            )}
          </div>

          {viewMode === 'graded' && user.role === 'student' ? (
            <div className="space-y-3">
              {gradedAssignmentFeedback.length === 0 ? (
                <div className="p-10 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-center text-xs text-slate-500">
                  No graded assignments with evaluator remarks yet.
                </div>
              ) : (
                gradedAssignmentFeedback.map((sub) => (
                  <div
                    key={sub.id}
                    className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-xs space-y-2.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="px-2 py-0.5 rounded-md bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 font-mono text-[11px] font-bold">
                          {sub.courseCode}
                        </span>
                        <span className="text-xs font-bold text-slate-900 dark:text-white">
                          {sub.assignmentTitle}
                        </span>
                      </div>
                      <span className="px-2.5 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 text-xs font-bold">
                        {sub.grade?.marksObtained}/{sub.grade?.maxMarks} ({sub.grade?.percentage}%)
                      </span>
                    </div>
                    <p className="text-xs text-slate-700 dark:text-slate-300 bg-slate-50 dark:bg-slate-800/60 p-3 rounded-xl border border-slate-100 dark:border-slate-800 italic">
                      &ldquo;{sub.grade?.feedback || 'Reviewed.'}&rdquo;
                    </p>
                    <div className="flex items-center justify-between text-[11px] text-slate-600 dark:text-slate-300">
                      <span className="flex items-center gap-1">
                        <Award className="w-3.5 h-3.5 text-amber-500" />
                        Evaluated by {sub.grade?.facultyName || 'Faculty'}
                      </span>
                      <span>Receipt #{sub.receiptId}</span>
                    </div>
                  </div>
                ))
              )}
            </div>
          ) : (
            <div className="space-y-3">
              {filteredFeedbacks.length === 0 ? (
                <div className="p-10 rounded-2xl bg-white dark:bg-slate-900 border border-dashed border-slate-300 dark:border-slate-800 text-center space-y-2">
                  <MessageSquare className="w-8 h-8 text-slate-400 mx-auto" />
                  <p className="text-sm font-bold text-slate-800 dark:text-slate-200">
                    No feedback posted yet
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Be the first to share course or faculty feedback — updates appear live!
                  </p>
                </div>
              ) : (
                filteredFeedbacks.map((fb) => {
                  const canDelete = user.role === 'admin' || fb.authorId === user.id;
                  const isReplyingHere = replyTargetId === fb.id;
                  return (
                    <div
                      key={fb.id}
                      className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-xs space-y-3"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="space-y-1 min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                                fb.authorRole === 'faculty' || fb.authorRole === 'admin'
                                  ? 'bg-indigo-100 dark:bg-indigo-950/80 text-indigo-700 dark:text-indigo-300'
                                  : fb.authorRole === 'student'
                                  ? 'bg-cyan-100 dark:bg-cyan-950/80 text-cyan-700 dark:text-cyan-300'
                                  : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                              }`}
                            >
                              {fb.authorRole === 'faculty'
                                ? 'Faculty'
                                : fb.authorRole === 'admin'
                                ? 'Admin'
                                : fb.authorRole === 'student'
                                ? 'Student'
                                : 'Visitor'}
                            </span>
                            <span className="text-xs font-bold text-slate-900 dark:text-white truncate">
                              {fb.authorName}
                            </span>
                            {fb.courseCode && (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 font-mono text-[10px] font-bold">
                                <BookOpen className="w-3 h-3" />
                                {fb.courseCode}
                              </span>
                            )}
                            <span className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-[10px] font-medium">
                              {CATEGORY_LABELS[fb.category] || 'Feedback'}
                            </span>
                          </div>
                          {fb.facultyName && (
                            <p className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1">
                              <UserCheck className="w-3 h-3 text-indigo-500" />
                              For: <strong className="text-slate-700 dark:text-slate-200">{fb.facultyName}</strong>
                              {fb.courseName ? ` • ${fb.courseName}` : ''}
                            </p>
                          )}
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <div className="flex items-center gap-0.5 bg-amber-50 dark:bg-amber-950/40 px-2 py-1 rounded-lg border border-amber-200/60 dark:border-amber-800/40">
                            <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
                            <span className="text-xs font-bold text-amber-700 dark:text-amber-300">
                              {fb.rating}
                            </span>
                          </div>
                          {canDelete && (
                            <button
                              type="button"
                              onClick={() => void handleDelete(fb)}
                              className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors cursor-pointer"
                              title="Delete feedback"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>

                      <p className="text-xs text-slate-700 dark:text-slate-200 leading-relaxed whitespace-pre-line">
                        {fb.message}
                      </p>

                      {fb.facultyReply && (
                        <div className="p-3 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200/80 dark:border-emerald-900/50 space-y-1">
                          <div className="flex items-center justify-between text-[11px]">
                            <span className="font-bold text-emerald-700 dark:text-emerald-300 flex items-center gap-1.5">
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              Response from {fb.repliedByName || 'Faculty'}
                            </span>
                            {fb.repliedAt && (
                              <span className="text-emerald-600/70 dark:text-emerald-400/70">
                                {formatTimeAgo(fb.repliedAt)}
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-slate-700 dark:text-slate-200">
                            {fb.facultyReply}
                          </p>
                        </div>
                      )}

                      <div className="flex items-center justify-between pt-2 border-t border-slate-100 dark:border-slate-800 text-[11px] text-slate-600 dark:text-slate-300">
                        <span className="flex items-center gap-1">
                          <Clock className="w-3 h-3" />
                          {formatTimeAgo(fb.createdAt)}
                        </span>

                        {isPrivileged && !isReplyingHere && (
                          <button
                            type="button"
                            onClick={() => {
                              setReplyTargetId(fb.id);
                              setReplyDraft(fb.facultyReply || '');
                            }}
                            className="px-2.5 py-1 rounded-lg bg-indigo-50 dark:bg-indigo-950/60 hover:bg-indigo-100 dark:hover:bg-indigo-900/60 text-indigo-700 dark:text-indigo-300 font-semibold flex items-center gap-1 cursor-pointer transition-colors"
                          >
                            <Reply className="w-3 h-3" />
                            <span>{fb.facultyReply ? 'Edit Reply' : 'Reply'}</span>
                          </button>
                        )}
                      </div>

                      {isPrivileged && isReplyingHere && (
                        <div className="pt-2 space-y-2">
                          <textarea
                            rows={2}
                            value={replyDraft}
                            onChange={(e) => setReplyDraft(e.target.value)}
                            placeholder="Write your faculty response..."
                            className="w-full p-2.5 text-xs rounded-xl border border-indigo-200 dark:border-indigo-800 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                          />
                          <div className="flex items-center justify-end gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                setReplyTargetId(null);
                                setReplyDraft('');
                              }}
                              className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-600 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-medium cursor-pointer"
                            >
                              Cancel
                            </button>
                            <button
                              type="button"
                              disabled={replying}
                              onClick={() => void handleSendReply(fb.id)}
                              className="px-3.5 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold cursor-pointer disabled:opacity-60"
                            >
                              {replying ? 'Sending...' : 'Send Reply'}
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
