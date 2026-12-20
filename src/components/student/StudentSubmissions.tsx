import React, { useState, useEffect, useCallback } from 'react';
import { useAuth } from '../../context/AuthContext';
import { storage } from '../../services/storage';
import { getAuthenticatedFileUrl } from '../../services/dbSync';
import { isNativeMobileApp, openFileUrl } from '../../lib/mobile';
import { Submission, Assignment } from '../../types';
import { ReceiptModal } from '../common/ReceiptModal';
import { FileMetadataModal } from '../common/FileMetadataModal';
import {
  UploadCloud,
  FileText,
  Clock,
  CheckCircle2,
  Award,
  Download,
  Receipt,
  RotateCcw,
  Search,
  MessageSquare,
  AlertTriangle,
  Trash2,
  ShieldCheck,
  X,
  RefreshCw,
  GraduationCap,
} from 'lucide-react';
import { useNotifications } from '../../context/NotificationContext';
import { PullToRefresh } from '../common/PullToRefresh';

interface StudentSubmissionsProps {
  onOpenSubmitModal: (assignment: Assignment) => void;
  onOpenQuickSubmit?: () => void;
}

export const StudentSubmissions: React.FC<StudentSubmissionsProps> = ({
  onOpenSubmitModal,
  onOpenQuickSubmit,
}) => {
  const { user } = useAuth();
  const { showToast } = useNotifications();

  const [submissions, setSubmissions] = useState<Submission[]>(() =>
    user ? storage.getSubmissions(user).filter((s) => s.studentId === user.id) : []
  );

  const reloadStudentSubmissions = useCallback(() => {
    if (!user) return;
    setSubmissions(storage.getSubmissions(user).filter((s) => s.studentId === user.id));
  }, [user]);

  useEffect(() => {
    if (!user) return;
    reloadStudentSubmissions();
    void storage.syncFromDatabase().then(() => {
      reloadStudentSubmissions();
    });
    const onSynced = () => reloadStudentSubmissions();
    window.addEventListener('oass:db-synced', onSynced);
    window.addEventListener('oass:submissions-updated', onSynced);
    return () => {
      window.removeEventListener('oass:db-synced', onSynced);
      window.removeEventListener('oass:submissions-updated', onSynced);
    };
  }, [user, reloadStudentSubmissions]);

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedReceiptSubmission, setSelectedReceiptSubmission] = useState<Submission | null>(null);
  const [selectedFeedbackSubmission, setSelectedFeedbackSubmission] = useState<Submission | null>(null);
  const [selectedMetadataSubmission, setSelectedMetadataSubmission] = useState<Submission | null>(null);
  const [submissionToDelete, setSubmissionToDelete] = useState<Submission | null>(null);
  const [syncing, setSyncing] = useState(false);

  const handleManualRefresh = async () => {
    setSyncing(true);
    try {
      const res = await storage.syncFromDatabaseDetailed();
      reloadStudentSubmissions();
      if (!res.ok) {
        showToast({
          type: 'error',
          title: 'Refresh Failed',
          message: res.error || 'Could not reach the backend server.',
        });
      } else if (!res.authenticated) {
        showToast({
          type: 'warning',
          title: 'Session Expired',
          message: 'Please Sign Out and Sign In again to view your live submissions.',
        });
      } else {
        showToast({
          type: 'success',
          title: 'Submissions Synced',
          message: 'Updated your submission history from database.',
        });
      }
    } finally {
      setSyncing(false);
    }
  };

  if (!user) return null;

  const assignments = storage.getAssignments(user);

  const confirmDeleteSubmission = () => {
    if (!submissionToDelete) return;
    try {
      storage.deleteSubmission(submissionToDelete.id, user);
      setSubmissions((prev) => prev.filter((item) => item.id !== submissionToDelete.id));
      showToast({
        type: 'success',
        title: 'Submission Deleted',
        message: `Your submission for "${submissionToDelete.assignmentTitle}" has been deleted.`,
      });
      setSubmissionToDelete(null);
    } catch (err: any) {
      showToast({
        type: 'error',
        title: 'Error Deleting Submission',
        message: err.message || 'Failed to delete submission.',
      });
      setSubmissionToDelete(null);
    }
  };

  const filtered = submissions.filter((s) =>
    s.assignmentTitle.toLowerCase().includes(searchQuery.toLowerCase()) ||
    s.courseCode.toLowerCase().includes(searchQuery.toLowerCase()) ||
    s.fileName.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const handleDownloadUploadedFile = (s: Submission) => {
    if (s.fileData && s.fileData.startsWith('data:')) {
      const a = document.createElement('a');
      a.href = s.fileData;
      a.download = s.fileName.replace(/[^a-zA-Z0-9._-]/g, '_');
      a.click();
      return;
    }

    const fileKey = s.fileKey || s.storedFileName;
    if (fileKey && user) {
      openFileUrl(getAuthenticatedFileUrl('download', fileKey), 'download', s.fileName);
      return;
    }
    // Fallback binary download
    const blob = new Blob([`Institutional Coursework Submission File: ${s.fileName}\nSubmitted By: ${s.studentName} (${s.studentIdNumber})\nSubmission Timestamp: ${s.submittedAt}\nDigital Receipt: ${s.receiptId}`], {
      type: 'application/octet-stream',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = s.fileName.replace(/[^a-zA-Z0-9._-]/g, '_');
    a.click();
    URL.revokeObjectURL(url);
  };

  const handlePullRefresh = async () => {
    await storage.syncFromDatabaseDetailed();
    reloadStudentSubmissions();
  };

  return (
    <PullToRefresh onRefresh={handlePullRefresh}>
    <div id="student-submissions-view" className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-white">Submission History</h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Complete archive of your submitted coursework, downloadable files, and grading receipts
          </p>
        </div>
        <div className="flex items-center gap-3">
          <button
            id="student-submissions-refresh-btn"
            type="button"
            disabled={syncing}
            onClick={() => void handleManualRefresh()}
            className="px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-60 text-xs font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1.5 shadow-xs cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 text-blue-600 ${syncing ? 'animate-spin' : ''}`} />
            {syncing ? 'Syncing...' : 'Refresh'}
          </button>
          {onOpenQuickSubmit && (
            <button
              id="submissions-header-submit-btn"
              onClick={onOpenQuickSubmit}
              className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs flex items-center gap-2 shadow-sm transition-all cursor-pointer"
            >
              <UploadCloud className="w-4 h-4" />
              + Submit Assignment
            </button>
          )}
          <div className="text-xs font-semibold text-slate-500 dark:text-slate-400 bg-white dark:bg-slate-900 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-800">
            {submissions.length} Total Submissions
          </div>
        </div>
      </div>

      {/* Search Bar */}
      <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-xs">
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search submissions by assignment title, course, or filename..."
            className="w-full pl-9 pr-4 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
        </div>
      </div>

      {/* Submissions Empty State or Table */}
      <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-xs overflow-hidden">
        {filtered.length === 0 ? (
          <div className="py-12 px-4 text-center text-slate-400">
            <UploadCloud className="w-10 h-10 text-slate-300 dark:text-slate-600 mx-auto mb-2" />
            <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">No submissions found</p>
            <p className="text-[11px] text-slate-400 mt-1 max-w-xs mx-auto">
              You haven&apos;t uploaded coursework matching this query.
            </p>
          </div>
        ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 dark:bg-slate-800/50 text-slate-500 dark:text-slate-400 uppercase tracking-wider text-[10px] font-bold border-b border-slate-100 dark:border-slate-800">
              <tr>
                <th className="py-3.5 px-4">Assignment & Course</th>
                <th className="py-3.5 px-4">Assigned Faculty</th>
                <th className="py-3.5 px-4">File Uploaded</th>
                <th className="py-3.5 px-4">Submitted At</th>
                <th className="py-3.5 px-4">Status & Penalty</th>
                <th className="py-3.5 px-4">Grade & Feedback</th>
                <th className="py-3.5 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
              {filtered.map((s) => {
                  const assignment = assignments.find((a) => a.id === s.assignmentId);
                  const evaluator = storage.getAssignedFacultyForCourseOrAssignment(
                    s.courseId,
                    s.assignmentId,
                    s.facultyNames
                  );

                  return (
                    <tr
                      key={s.id}
                      className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors"
                    >
                      <td className="py-4 px-4">
                        <div className="flex items-center gap-2 mb-0.5">
                          <span className="font-bold text-blue-600 dark:text-blue-400 text-[11px]">
                            {s.courseCode}
                          </span>
                          <span className="text-[10px] text-slate-400 font-mono">v{s.version}</span>
                        </div>
                        <p className="font-semibold text-slate-900 dark:text-white truncate max-w-[220px]">
                          {s.assignmentTitle}
                        </p>
                      </td>

                      <td className="py-4 px-4">
                        <div className="flex items-center gap-1.5">
                          <GraduationCap className="w-3.5 h-3.5 text-indigo-500 shrink-0" />
                          <div className="min-w-0">
                            <p className="font-semibold text-slate-800 dark:text-slate-200 truncate max-w-[160px]">
                              {s.grade?.gradedByName || s.grade?.facultyName || evaluator.names.join(', ')}
                            </p>
                            {evaluator.departmentName && (
                              <p className="text-[10px] text-slate-400 truncate max-w-[160px]">
                                {evaluator.departmentName}
                              </p>
                            )}
                          </div>
                        </div>
                      </td>

                      <td className="py-4 px-4">
                        <div className="flex items-center gap-2">
                          <FileText className="w-4 h-4 text-slate-400 shrink-0" />
                          <div className="min-w-0 max-w-[160px]">
                            <p className="font-medium text-slate-800 dark:text-slate-200 truncate">
                              {s.fileName}
                            </p>
                            <p className="text-[10px] text-slate-400">{s.fileSize}</p>
                          </div>
                        </div>
                      </td>

                      <td className="py-4 px-4 text-slate-600 dark:text-slate-400">
                        <p className="font-medium text-slate-800 dark:text-slate-200">
                          {new Date(s.submittedAt).toLocaleDateString([], { month: 'short', day: 'numeric' })}
                        </p>
                        <p className="text-[10px] text-slate-400">
                          {new Date(s.submittedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                        </p>
                      </td>

                      <td className="py-4 px-4">
                        {s.isLate ? (
                          <div>
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 dark:bg-amber-950 text-amber-800 dark:text-amber-300">
                              Late ({s.lateDays}d)
                            </span>
                            <p className="text-[10px] text-rose-500 font-medium mt-0.5">
                              -{s.latePenaltyPercent}% late penalty
                            </p>
                          </div>
                        ) : (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300">
                            On Time
                          </span>
                        )}
                      </td>

                      <td className="py-4 px-4">
                        {s.grade ? (
                          <div>
                            <div className="flex items-center gap-1.5 font-bold text-slate-900 dark:text-white">
                              <Award className="w-3.5 h-3.5 text-purple-500" />
                              <span>{s.grade.marksObtained} / {s.grade.maxMarks}</span>
                              <span className="text-[10px] text-purple-600 dark:text-purple-400 font-semibold">
                                ({s.grade.percentage}%)
                              </span>
                            </div>
                            {s.grade.feedback && (
                              <button
                                onClick={() => setSelectedFeedbackSubmission(s)}
                                className="text-[11px] text-blue-600 dark:text-blue-400 hover:underline flex items-center gap-1 mt-0.5 cursor-pointer"
                              >
                                <MessageSquare className="w-3 h-3" />
                                View Faculty Feedback
                              </button>
                            )}
                          </div>
                        ) : (
                          <span className="text-slate-400 text-[11px] italic">
                            Pending Grading
                          </span>
                        )}
                      </td>

                      <td className="py-4 px-4 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            id={`view-receipt-btn-${s.id}`}
                            onClick={() => setSelectedReceiptSubmission(s)}
                            className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 text-xs font-semibold flex items-center gap-1 cursor-pointer"
                            title="View Official Receipt"
                          >
                            <Receipt className="w-3.5 h-3.5 text-blue-500" />
                            Receipt
                          </button>

                          <button
                            id={`view-metadata-btn-${s.id}`}
                            onClick={() => setSelectedMetadataSubmission(s)}
                            className="px-2 py-1 rounded-lg border border-blue-200 dark:border-blue-900/60 bg-blue-50/50 hover:bg-blue-100 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 text-xs font-semibold flex items-center gap-1 cursor-pointer"
                            title="Inspect File Security & Upload Metadata"
                          >
                            <ShieldCheck className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                            Security
                          </button>

                          {(s.fileKey || s.storedFileName) && (
                            <a
                              href={getAuthenticatedFileUrl('preview', s.fileKey || s.storedFileName || '')}
                              target="_blank"
                              rel="noopener noreferrer"
                              onClick={(e) => {
                                if (isNativeMobileApp()) {
                                  e.preventDefault();
                                  openFileUrl(
                                    getAuthenticatedFileUrl('preview', s.fileKey || s.storedFileName || ''),
                                    'preview',
                                    s.fileName
                                  );
                                }
                              }}
                              className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 dark:text-slate-400 flex items-center cursor-pointer"
                              title="Secure Sandboxed Preview"
                            >
                              <FileText className="w-3.5 h-3.5 text-red-500" />
                            </a>
                          )}

                          <button
                            id={`download-submission-btn-${s.id}`}
                            onClick={() => handleDownloadUploadedFile(s)}
                            className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 dark:text-slate-400 cursor-pointer"
                            title="Download Uploaded File (Authorized)"
                          >
                            <Download className="w-3.5 h-3.5" />
                          </button>

                          <button
                            id={`delete-submission-btn-${s.id}`}
                            onClick={() => setSubmissionToDelete(s)}
                            className="p-1.5 rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50/50 hover:bg-red-100 dark:bg-red-950/40 dark:hover:bg-red-900/80 text-red-600 dark:text-red-400 hover:text-red-700 dark:hover:text-red-300 transition-colors cursor-pointer"
                            title="Delete / Retract Submission"
                            aria-label="Delete Submission"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>

                          {assignment && assignment.allowResubmission && (s.version < assignment.maxResubmissions) && (
                            <button
                              onClick={() => {
                                onOpenSubmitModal(assignment);
                                document.getElementById('assignmentFile')?.click();
                              }}
                              className="px-2.5 py-1 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold flex items-center gap-1 shadow-xs cursor-pointer"
                              title="Resubmit new version"
                            >
                              <RotateCcw className="w-3.5 h-3.5" />
                              Resubmit
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
            </tbody>
          </table>
        </div>
        )}
      </div>

      {/* Delete Submission Confirmation Modal */}
      {submissionToDelete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-xs">
          <div className="relative w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl p-6 text-xs">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800 mb-4">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-red-100 dark:bg-red-950 text-red-600 flex items-center justify-center font-bold">
                  <Trash2 className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="font-bold text-slate-900 dark:text-white text-sm">
                    Delete / Retract Submission
                  </h3>
                  <p className="text-[10px] text-slate-400">
                    Are you sure you want to remove this coursework submission?
                  </p>
                </div>
              </div>
              <button
                onClick={() => setSubmissionToDelete(null)}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-white p-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-700 mb-4 space-y-1.5">
              <p className="text-slate-700 dark:text-slate-200 font-semibold text-xs">
                {submissionToDelete.assignmentTitle}
              </p>
              <div className="flex items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                <span className="font-medium text-blue-600 dark:text-blue-400">{submissionToDelete.courseCode}</span>
                <span>•</span>
                <span className="truncate">{submissionToDelete.fileName}</span>
                <span>•</span>
                <span>v{submissionToDelete.version}</span>
              </div>
            </div>

            <p className="text-[11px] text-slate-500 dark:text-slate-400 mb-5">
              This will retract your uploaded file and remove the record from your submission history. You can resubmit anytime before the deadline.
            </p>

            <div className="flex items-center justify-end gap-2.5">
              <button
                onClick={() => setSubmissionToDelete(null)}
                className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                id="confirm-delete-submission-btn"
                onClick={confirmDeleteSubmission}
                className="px-4 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white font-semibold flex items-center gap-1.5 shadow-xs cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Yes, Delete Submission
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Receipt Modal */}
      <ReceiptModal
        submission={selectedReceiptSubmission}
        isOpen={!!selectedReceiptSubmission}
        onClose={() => setSelectedReceiptSubmission(null)}
      />

      {/* Feedback Dialog */}
      {selectedFeedbackSubmission && selectedFeedbackSubmission.grade && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-xs">
          <div className="relative w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl p-6 text-xs">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800 mb-4">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-lg bg-purple-100 dark:bg-purple-950 text-purple-600 flex items-center justify-center font-bold">
                  <Award className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="font-bold text-slate-900 dark:text-white text-sm">
                    Faculty Evaluation & Feedback
                  </h3>
                  <p className="text-[10px] text-slate-400">
                    Graded by {selectedFeedbackSubmission.grade.gradedByName || selectedFeedbackSubmission.grade.facultyName}
                  </p>
                </div>
              </div>
              <button
                onClick={() => setSelectedFeedbackSubmission(null)}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-white cursor-pointer"
              >
                ✕
              </button>
            </div>

            <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-700 flex justify-between items-center mb-4">
              <span className="text-slate-500 font-medium">Score Awarded</span>
              <span className="font-mono font-bold text-base text-purple-600 dark:text-purple-400">
                {selectedFeedbackSubmission.grade.marksObtained} / {selectedFeedbackSubmission.grade.maxMarks} ({selectedFeedbackSubmission.grade.percentage}%)
              </span>
            </div>

            <div className="space-y-2 mb-6">
              <label className="font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider text-[10px]">
                Detailed Feedback:
              </label>
              <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 leading-relaxed whitespace-pre-line">
                {selectedFeedbackSubmission.grade.feedback}
              </div>
            </div>

            <div className="text-right">
              <button
                onClick={() => setSelectedFeedbackSubmission(null)}
                className="px-4 py-2 rounded-xl bg-blue-600 text-white font-semibold cursor-pointer"
              >
                Close Feedback
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Security File Metadata Modal */}
      <FileMetadataModal
        isOpen={!!selectedMetadataSubmission}
        onClose={() => setSelectedMetadataSubmission(null)}
        submission={selectedMetadataSubmission}
      />
    </div>
    </PullToRefresh>
  );
};
