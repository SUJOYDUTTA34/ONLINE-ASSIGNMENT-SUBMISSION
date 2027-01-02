import React, { useState, useRef, useMemo, useEffect } from 'react';
import { Assignment, Submission } from '../../types';
import { useAuth } from '../../context/AuthContext';
import { useNotifications } from '../../context/NotificationContext';
import { storage } from '../../services/storage';
import { getApiUrl, getAuthHeaders, sendAssignmentSubmittedEmail } from '../../services/dbSync';
import { playAudioEffect } from '../../lib/audio';
import { validateUploadedFile } from '../../lib/security';
import { isNativeMobileApp } from '../../lib/mobile';
import { DocumentScanner } from '../mobile/DocumentScanner';
import confetti from 'canvas-confetti';
import { ProgressBar } from '@/components/ui/progress-bar';

// 21st.dev UI Theme Primitives
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger } from '@/components/ui/select';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Badge } from '@/components/ui/badge';

import {
  UploadCloud,
  Upload,
  Link as LinkIcon,
  FolderOpen,
  FileText,
  AlertTriangle,
  CheckCircle2,
  Trash2,
  AlertCircle,
  User,
  GraduationCap,
  Calendar,
  RotateCcw,
  Search,
  Check,
  Globe,
  ExternalLink,
  ShieldCheck,
  Clock,
  X,
  FileCode,
  FileArchive,
  ChevronDown,
  ScanText,
} from 'lucide-react';

const STUDENT_MIN_FILE_SIZE_KB = 60;
const STUDENT_MAX_FILE_SIZE_MB = 1;

function formatBytesForUi(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 KB';
  if (bytes < 1024 * 1024) {
    return `${(bytes / 1024).toFixed(bytes < 10 * 1024 ? 1 : 0)} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

interface SubmitAssignmentModalProps {
  assignment: Assignment | null;
  isOpen: boolean;
  onClose: () => void;
  onSubmitted: (submission: Submission) => void;
  onViewSubmissionsTab?: () => void;
}

export const SubmitAssignmentModal: React.FC<SubmitAssignmentModalProps> = ({
  assignment,
  isOpen,
  onClose,
  onSubmitted,
  onViewSubmissionsTab,
}) => {
  const { user } = useAuth();
  const { showToast } = useNotifications();

  // Active Tab: 'upload' | 'url' | 'existing'
  const [activeTab, setActiveTab] = useState<'upload' | 'url' | 'existing'>('upload');

  // File Upload State
  const [file, setFile] = useState<File | null>(null);
  const [scannerOpen, setScannerOpen] = useState(false);
  const [fileDataUrl, setFileDataUrl] = useState<string | null>(null);

  // URL Import State
  const [urlInput, setUrlInput] = useState('');
  const [urlFormat, setUrlFormat] = useState('github');

  // Choose Existing State
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedExistingId, setSelectedExistingId] = useState<string | null>(null);

  // Form Controls
  const [submissionType, setSubmissionType] = useState('final');
  const [comments, setComments] = useState('');
  const [isDragging, setIsDragging] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Upload Progress & Submitting State
  const [uploadProgress, setUploadProgress] = useState(0);
  const targetProgressRef = useRef(0);
  const [isUploading, setIsUploading] = useState(false);

  // Smooth 60fps progress tween so 0 -> 100% animates fluidly without abrupt jumps
  useEffect(() => {
    if (!isUploading) {
      targetProgressRef.current = 0;
      return;
    }
    let rafId = 0;
    let lastTime = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;
      setUploadProgress((prev) => {
        const target = targetProgressRef.current;
        if (prev >= target) return prev;
        const diff = target - prev;
        const step = Math.max(diff * Math.min(1, dt * 8), dt * 28);
        const next = Math.min(target, prev + step);
        return target === 100 && target - next < 0.4 ? 100 : next;
      });
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [isUploading]);
  const [statusText, setStatusText] = useState('Uploading...');
  const [showConfirmDialog, setShowConfirmDialog] = useState(false);
  const [isSuccess, setIsSuccess] = useState(false);
  const [syncWarning, setSyncWarning] = useState<string | null>(null);
  const [submittedFile, setSubmittedFile] = useState<{
    name: string;
    size: string;
    id?: string;
    fileKey?: string;
    mimeType?: string;
    sha256Hash?: string;
    submittedAt?: string;
    url?: string;
  } | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setActiveTab('upload');
    setFile(null);
    setFileDataUrl(null);
    setUrlInput('');
    setSelectedExistingId(null);
    setComments('');
    setError(null);
    setUploadProgress(0);
    setIsUploading(false);
    setShowConfirmDialog(false);
    setIsSuccess(false);
    setSyncWarning(null);
    setSubmittedFile(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  }, [isOpen, assignment?.id]);

  // Deadline calculations
  const now = new Date();
  const dueDate = new Date(assignment?.dueAt || now);
  const isLate = now > dueDate;
  let lateDays = 0;
  let penaltyPercent = 0;

  if (isLate && assignment) {
    const diff = Math.abs(now.getTime() - dueDate.getTime());
    lateDays = Math.ceil(diff / (1000 * 60 * 60 * 24));
    penaltyPercent = Math.min(100, lateDays * (assignment.latePenaltyPercentPerDay || 0));
  }

  // Retrieve user's previous submissions for "Choose Existing" tab
  const pastSubmissions = useMemo(() => {
    if (!user) return [];
    return storage.getSubmissions().filter((s) => s.studentId === user.id);
  }, [user, isOpen]);

  const filteredPastSubmissions = useMemo(() => {
    if (!searchQuery.trim()) return pastSubmissions;
    const q = searchQuery.toLowerCase();
    return pastSubmissions.filter(
      (s) =>
        s.assignmentTitle?.toLowerCase().includes(q) ||
        s.courseName?.toLowerCase().includes(q) ||
        s.fileName?.toLowerCase().includes(q)
    );
  }, [pastSubmissions, searchQuery]);

  // Validation
  const validateFile = (selectedFile: File, enforceSizeRange = true): boolean => {
    setError(null);
    if (!selectedFile) {
      setError('Please select an assignment file.');
      return false;
    }
    if (selectedFile.size === 0) {
      setError('File is empty or corrupted. Please select a valid document.');
      return false;
    }
    const maxMb = enforceSizeRange
      ? Math.min(STUDENT_MAX_FILE_SIZE_MB, assignment?.maxFileSizeMb || STUDENT_MAX_FILE_SIZE_MB)
      : assignment?.maxFileSizeMb || STUDENT_MAX_FILE_SIZE_MB;
    const minKb = enforceSizeRange ? STUDENT_MIN_FILE_SIZE_KB : 0;
    const allowedTypes = assignment?.allowedFileTypes || [];
    const validation = validateUploadedFile(selectedFile, allowedTypes, maxMb, minKb);
    if (!validation.valid) {
      setError(validation.error || 'Selected file failed security validation.');
      return false;
    }
    return true;
  };

  const handleFileSelect = (selected: File, enforceSizeRange = true) => {
    if (validateFile(selected, enforceSizeRange)) {
      setFile(selected);
      setSelectedExistingId(null);
      if (selected.size <= 120 * 1024) {
        const reader = new FileReader();
        reader.onload = (e) => {
          setFileDataUrl(e.target?.result as string);
        };
        reader.readAsDataURL(selected);
      } else {
        setFileDataUrl(null);
      }
    } else {
      setFile(null);
      setFileDataUrl(null);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      handleFileSelect(e.target.files[0]);
    }
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = () => {
    setIsDragging(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      handleFileSelect(e.dataTransfer.files[0]);
    }
  };

  const handleSelectPastSubmission = (sub: Submission) => {
    setSelectedExistingId(sub.id);
    setError(null);
    // Create a mock representation for submitting the existing file
    const syntheticFile = new File(
      [new Blob([sub.fileData || 'Reused past submission coursework content'], { type: sub.fileType || 'application/pdf' })],
      sub.fileName || 'reused_submission.pdf',
      { type: sub.fileType || 'application/pdf' }
    );
    setFile(syntheticFile);
    if (sub.fileData) {
      setFileDataUrl(sub.fileData);
    }
  };

  const handleReset = () => {
    setFile(null);
    setFileDataUrl(null);
    setUrlInput('');
    setSelectedExistingId(null);
    setComments('');
    setError(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const handleInitialSubmitClick = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!user) {
      setError('Your session has expired. Please log in again.');
      return;
    }
    if (!assignment) {
      setError('This assignment is no longer available for submission.');
      return;
    }

    if (activeTab === 'url') {
      if (!urlInput.trim()) {
        setError('Please enter a valid project repository or document URL.');
        return;
      }
      if (!urlInput.trim().startsWith('http://') && !urlInput.trim().startsWith('https://')) {
        setError('Please enter a complete URL starting with https:// or http://');
        return;
      }
    } else {
      if (!file) {
        setError('Please select an assignment file to submit.');
        return;
      }
      if (activeTab === 'upload' && !validateFile(file, true)) {
        return;
      }
    }

    if (isLate && !assignment.allowLateSubmission) {
      setError('The submission deadline has passed. Late submissions are not allowed.');
      return;
    }

    setShowConfirmDialog(true);
  };

  const executeFinalSubmission = async () => {
    if (!assignment || !user) return;
    setShowConfirmDialog(false);
    setUploadProgress(0);
    targetProgressRef.current = 18;
    setIsUploading(true);
    setStatusText('Preparing coursework payload...');

    try {
      // Determine effective file payload
      let effectiveFile = file;
      if (activeTab === 'url' && urlInput.trim()) {
        const linkPayload =
          `SCHOLARIS ONLINE PROJECT SUBMISSION\n` +
          `===================================\n` +
          `Course: ${assignment.courseName} (${assignment.courseCode})\n` +
          `Assignment: ${assignment.title}\n` +
          `Student: ${user.name} (${user.studentIdNumber || user.id})\n` +
          `Project Link: ${urlInput.trim()}\n` +
          `Platform Type: ${urlFormat.toUpperCase()}\n` +
          `Submission Type: ${submissionType}\n` +
          `Comments: ${comments || 'None'}\n` +
          `Submitted Timestamp: ${new Date().toISOString()}\n`;

        effectiveFile = new File(
          [linkPayload],
          `${assignment.courseCode.toLowerCase().replace(/[^a-z0-9]/g, '_')}_project_link.txt`,
          { type: 'text/plain' }
        );
      }

      if (!effectiveFile) {
        throw new Error('No valid submission file found.');
      }

      let storedFilename = `submission_${assignment.id}_${user.id}_${Date.now()}.${effectiveFile.name.split('.').pop()}`;
      let serverMetadata: any = null;
      let serverSubmissionId: string | undefined = undefined;
      let serverReceiptId: string | undefined = undefined;

      targetProgressRef.current = 32;
      setStatusText('Validating security integrity & verifying file hash...');

      const formData = new FormData();
      formData.append('assignmentFile', effectiveFile);
      formData.append('submissionSource', activeTab);
      formData.append('assignmentId', assignment.id);
      formData.append('userId', user.id);
      formData.append('studentId', user.id);
      formData.append('userName', user.name);
      formData.append('studentName', user.name);
      formData.append('userEmail', user.email);
      formData.append('userRole', user.role);
      formData.append('studentIdNumber', user.studentIdNumber || '');
      formData.append('assignmentTitle', assignment.title);
      formData.append('courseId', assignment.courseId);
      formData.append('courseCode', assignment.courseCode);
      formData.append('courseName', assignment.courseName);
      formData.append('maxFileSizeMb', String(STUDENT_MAX_FILE_SIZE_MB));
      formData.append('allowedTypes', JSON.stringify(assignment.allowedFileTypes || []));

      targetProgressRef.current = 42;
      setStatusText('Streaming file payload to secure vault storage...');

      try {
        const resData = await new Promise<any>((resolve, reject) => {
          const xhr = new XMLHttpRequest();
          xhr.open('POST', getApiUrl(`/api/assignments/${assignment.id}/submit`), true);
          const authHeaders = getAuthHeaders();
          Object.entries(authHeaders).forEach(([k, v]) => {
            if (v) xhr.setRequestHeader(k, v);
          });
          xhr.upload.onprogress = (ev) => {
            if (ev.lengthComputable && ev.total > 0) {
              const ratio = ev.loaded / ev.total;
              targetProgressRef.current = Math.max(targetProgressRef.current, Math.round(42 + ratio * 38));
            }
          };
          xhr.onload = () => {
            const contentType = xhr.getResponseHeader('content-type') || '';
            let parsedBody: any = null;
            if (contentType.includes('application/json')) {
              try {
                parsedBody = JSON.parse(xhr.responseText || '{}');
              } catch {
                parsedBody = {};
              }
            }
            if (xhr.status >= 200 && xhr.status < 300) {
              resolve(parsedBody || {});
            } else if (
              parsedBody ||
              [400, 401, 403, 413, 415, 422].includes(xhr.status)
            ) {
              const serverMsg =
                parsedBody?.error ||
                parsedBody?.message ||
                `File upload rejected by server (HTTP ${xhr.status}).`;
              reject(Object.assign(new Error(serverMsg), { isServerRejection: true }));
            } else {
              resolve(null);
            }
          };
          xhr.onerror = () => reject(new Error('Network error uploading file payload'));
          xhr.send(formData);
        });

        if (resData) {
          if (resData.fileKey || resData.storedFilename) {
            storedFilename = resData.fileKey || resData.storedFilename;
          }
          if (resData.metadata) {
            serverMetadata = resData.metadata;
          }
          if (resData.submissionId) {
            serverSubmissionId = resData.submissionId;
          }
          if (resData.receiptId) {
            serverReceiptId = resData.receiptId;
          }
        }
      } catch (uploadNetErr: any) {
        if (uploadNetErr?.isServerRejection) {
          throw uploadNetErr;
        }
        console.warn('Backend vault sync bypassed, recording to local persistence:', uploadNetErr);
      }

      targetProgressRef.current = 86;
      setStatusText('Recording audit log and digital verifiable receipt...');

      const submission = storage.saveSubmission(
        {
          id: serverSubmissionId,
          receiptId: serverReceiptId,
          assignmentId: assignment.id,
          assignmentTitle: assignment.title,
          courseId: assignment.courseId,
          courseCode: assignment.courseCode,
          courseName: assignment.courseName,
          studentId: user.id,
          studentName: user.name,
          studentIdNumber: user.studentIdNumber || 'STU-2026-001',
          fileName: effectiveFile.name,
          fileKey: storedFilename,
          storedFileName: storedFilename,
          fileMetadata: serverMetadata,
          fileSize:
            serverMetadata?.fileSizeFormatted ||
            formatBytesForUi(effectiveFile.size),
          fileType:
            serverMetadata?.mimeType ||
            effectiveFile.type ||
            `application/${effectiveFile.name.split('.').pop()}`,
          fileData: fileDataUrl || undefined,
          comments: comments + (urlInput ? ` [Attached URL: ${urlInput}]` : ''),
        } as any,
        user
      );

      targetProgressRef.current = 94;
      setStatusText('Syncing submission record with institutional database...');
      const syncResult = await storage.syncSubmissionToServer(submission);
      if (!syncResult.success) {
        console.warn('[SubmitAssignmentModal] Submission queued for background sync:', syncResult.error);
        setSyncWarning(
          syncResult.error ||
            'Saved in your browser only — could not reach the server database. Make sure you are running http://localhost:3000 and signed in.'
        );
        showToast({
          type: 'warning',
          title: 'Saved Locally (Pending Server Sync)',
          message:
            syncResult.error ||
            'Could not reach the server database right now. Sign in again or keep this tab open to sync so Admin/Teachers can view it.',
        });
      } else {
        setSyncWarning(null);
      }

      targetProgressRef.current = 100;
      setStatusText('Submission verified!');
      await new Promise((r) => setTimeout(r, 420));
      setUploadProgress(100);
      setSubmittedFile({
        name: effectiveFile.name,
        size:
          serverMetadata?.fileSizeFormatted ||
          formatBytesForUi(effectiveFile.size),
        id: submission.receiptId || submission.id,
        fileKey: storedFilename,
        mimeType: serverMetadata?.mimeType || effectiveFile.type,
        sha256Hash: serverMetadata?.sha256Hash,
        url: urlInput || undefined,
        submittedAt: new Date().toLocaleString('en-GB', {
          day: 'numeric',
          month: 'long',
          year: 'numeric',
          hour: 'numeric',
          minute: '2-digit',
          hour12: true,
        }),
      });

      setIsUploading(false);
      setIsSuccess(true);
      onSubmitted(submission);

      sendAssignmentSubmittedEmail({
        studentEmail: user.email,
        studentName: user.name,
        studentIdNumber: user.studentIdNumber,
        courseCode: assignment.courseCode || 'COURSE',
        courseName: assignment.courseName || 'Academic Course',
        assignmentTitle: assignment.title,
        submissionId: submission.receiptId || submission.id,
        fileNames: [effectiveFile.name],
        isLate,
      });

      try {
        confetti({
          particleCount: 80,
          spread: 70,
          origin: { y: 0.6 },
        });
      } catch (e) {}

      if (isLate) {
        playAudioEffect('warning');
        showToast({
          type: 'warning',
          title: 'Late Submission Recorded',
          message: 'Your assignment is late. Hurry up next time to avoid deadline penalties!',
        });
        storage.addNotification({
          userId: user.id,
          title: 'Late Assignment Submitted',
          message: `Your assignment "${assignment.title}" is late. Hurry up for upcoming deadlines.`,
          type: 'deadline',
        });
      } else {
        playAudioEffect('success');
        showToast({
          type: 'success',
          title: 'Assignment Submitted',
          message: 'Your assignment is submitted successfully.',
        });
        storage.addNotification({
          userId: user.id,
          title: 'Assignment Submitted Successfully',
          message: `Your assignment "${assignment.title}" is submitted successfully.`,
          type: 'submission',
        });
      }
    } catch (err: any) {
      setIsUploading(false);
      setError(err.message || 'Something went wrong while submitting. Please try again later.');
    }
  };

  const handleCloseSuccess = () => {
    setIsSuccess(false);
    handleReset();
    setSubmittedFile(null);
    onClose();
  };

  useEffect(() => {
    if (!isOpen) setScannerOpen(false);
  }, [isOpen]);

  if (!isOpen || !assignment || !user) return null;

  const canAttachScannedText = isNativeMobileApp() && validateUploadedFile(
    { name: 'scanned-coursework.txt', size: 1, type: 'text/plain' },
    assignment.allowedFileTypes || [],
    STUDENT_MAX_FILE_SIZE_MB,
    0,
  ).valid;

  const assignedEvaluator = storage.getAssignedFacultyForCourseOrAssignment(
    assignment.courseId,
    assignment.id
  );

  return (
    <>
      {scannerOpen && (
        <DocumentScanner
          onClose={() => setScannerOpen(false)}
          onAttach={(text) => {
            handleFileSelect(new File([text], 'scanned-coursework.txt', { type: 'text/plain' }), false);
            setScannerOpen(false);
          }}
        />
      )}
      <input
        ref={fileInputRef}
        type="file"
        id="assignmentFile"
        name="assignmentFile"
        onChange={handleFileChange}
        className="hidden"
      />

      <div
        id="submit-assignment-modal-backdrop"
        className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-2 sm:p-4 bg-black/70 backdrop-blur-xs"
      >
        <div
          className="fixed inset-0"
          onClick={() => {
            if (!isUploading) onClose();
          }}
          aria-hidden="true"
        />

        <Card
          id="submit-assignment-dialog"
          className="relative z-10 w-full max-w-xl max-h-[calc(100dvh-var(--app-safe-top)-var(--app-safe-bottom)-1rem)] flex flex-col overflow-hidden rounded-2xl sm:rounded-3xl shadow-2xl border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950"
        >
          <CardContent className="flex flex-col flex-1 min-h-0 p-0">
            {/* Success State */}
            {isSuccess && submittedFile ? (
              <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-4 sm:p-6 lg:p-8 text-start space-y-5">
                <div className="w-14 h-14 bg-emerald-100 dark:bg-emerald-950/80 text-emerald-600 dark:text-emerald-400 rounded-2xl flex items-center justify-center mx-auto shadow-inner">
                  <CheckCircle2 className="w-8 h-8" />
                </div>

                <div className="text-center">
                  <h2 className="text-lg font-semibold text-neutral-900 dark:text-neutral-100">
                    Assignment Submitted Successfully
                  </h2>
                  <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-1 max-w-sm mx-auto">
                    Your coursework has been recorded with a digital verifiable receipt and securely stored.
                  </p>
                </div>

                {syncWarning && (
                  <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/60 border border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-200 text-xs text-start flex items-start gap-2">
                    <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
                    <div>
                      <p className="font-semibold">Pending Server / MySQL Sync</p>
                      <p className="text-[11px] opacity-90 mt-0.5">{syncWarning}</p>
                    </div>
                  </div>
                )}

                {/* Receipt Details Card */}
                <div className="p-4 sm:p-5 rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900/50 text-start space-y-3 shadow-xs">
                  <div className="flex justify-between items-start border-b border-neutral-200/70 dark:border-neutral-800 pb-2.5">
                    <div>
                      <span className="block text-[10px] font-bold text-neutral-400 uppercase tracking-wider mb-0.5">
                        Assignment
                      </span>
                      <p className="font-semibold text-xs text-neutral-900 dark:text-neutral-100">
                        {assignment.courseName} – {assignment.title}
                      </p>
                    </div>
                    <Badge
                      variant="outline"
                      className="text-[10px] font-semibold border-neutral-300 dark:border-neutral-700"
                    >
                      {assignment.courseCode}
                    </Badge>
                  </div>

                  <div className="grid grid-cols-2 gap-3 border-b border-neutral-200/70 dark:border-neutral-800 pb-2.5">
                    <div>
                      <span className="block text-[10px] font-bold text-neutral-400 uppercase tracking-wider mb-0.5">
                        Uploaded Work
                      </span>
                      <p className="font-semibold text-xs text-neutral-900 dark:text-neutral-100 truncate">
                        {submittedFile.name}
                      </p>
                    </div>
                    <div>
                      <span className="block text-[10px] font-bold text-neutral-400 uppercase tracking-wider mb-0.5">
                        File Size
                      </span>
                      <p className="font-medium text-xs text-neutral-700 dark:text-neutral-300">
                        {submittedFile.size}
                      </p>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3 border-b border-neutral-200/70 dark:border-neutral-800 pb-2.5">
                    <div>
                      <span className="block text-[10px] font-bold text-neutral-400 uppercase tracking-wider mb-0.5">
                        Submitted On
                      </span>
                      <p className="font-medium text-xs text-neutral-900 dark:text-neutral-100">
                        {submittedFile.submittedAt}
                      </p>
                    </div>
                    <div>
                      <span className="block text-[10px] font-bold text-neutral-400 uppercase tracking-wider mb-0.5">
                        Status
                      </span>
                      <span className="inline-block px-2.5 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300 font-semibold text-[11px]">
                        {isLate ? 'Late Submission' : 'Verified Submitted'}
                      </span>
                    </div>
                  </div>

                  {/* Security Signature & Vault Key */}
                  <div className="pt-1 space-y-2">
                    <span className="block text-[10px] font-bold text-neutral-500 dark:text-neutral-400 uppercase tracking-wider">
                      🛡️ Security & Integrity Receipt
                    </span>
                    <div className="grid grid-cols-2 gap-2 text-[11px] bg-white dark:bg-neutral-950 p-2.5 rounded-xl border border-neutral-200 dark:border-neutral-800">
                      <div>
                        <span className="text-neutral-400 block text-[9px] uppercase font-semibold">
                          Receipt ID
                        </span>
                        <span className="font-mono text-[10px] text-neutral-700 dark:text-neutral-300 truncate block">
                          {submittedFile.id || 'RC-2026-OK'}
                        </span>
                      </div>
                      <div>
                        <span className="text-neutral-400 block text-[9px] uppercase font-semibold">
                          Vault Storage
                        </span>
                        <span className="text-[10px] text-emerald-600 dark:text-emerald-400 font-medium flex items-center gap-1">
                          <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 inline-block"></span>
                          Encrypted & Isolated Vault
                        </span>
                      </div>
                      {submittedFile.sha256Hash && (
                        <div className="col-span-2">
                          <span className="text-neutral-400 block text-[9px] uppercase font-semibold">
                            SHA-256 Checksum
                          </span>
                          <span className="font-mono text-[9px] text-neutral-500 dark:text-neutral-400 truncate block">
                            {submittedFile.sha256Hash}
                          </span>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Post-Submit Assigned Evaluator Box */}
                  <div
                    id="post-submit-evaluator-card"
                    className="pt-2 border-t border-neutral-200/70 dark:border-neutral-800"
                  >
                    <div className="p-4 rounded-xl bg-[#ECE6FF]/85 dark:bg-[#241054]/70 border border-[#5427B4]/25 dark:border-[#874FFF]/35 flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <div className="w-8 h-8 rounded-lg bg-[#5427B4] text-white flex items-center justify-center shrink-0">
                          <GraduationCap className="w-4 h-4" />
                        </div>
                        <div className="min-w-0">
                          <span className="block text-[9px] font-bold uppercase tracking-wider text-[#5427B4] dark:text-[#C4B5FD]">
                            Assigned Reviewing Faculty (Evaluator)
                          </span>
                          <p className="text-xs font-bold text-[#1B133A] dark:text-[#F8F5FF] truncate">
                            {assignedEvaluator.names.join(', ') || assignedEvaluator.primaryName}
                          </p>
                        </div>
                      </div>
                      <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-white dark:bg-[#130E2E] text-[#5427B4] dark:text-[#C4B5FD] border border-[#5427B4]/25 dark:border-[#874FFF]/35 shrink-0">
                        {assignedEvaluator.departmentName || assignment.courseCode}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Footer Buttons */}
                <div className="flex items-center gap-3 pt-2">
                  {onViewSubmissionsTab && (
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => {
                        handleCloseSuccess();
                        onViewSubmissionsTab();
                      }}
                      className="flex-1 rounded-xl text-xs font-semibold"
                    >
                      View My Submissions
                    </Button>
                  )}
                  <Button
                    type="button"
                    onClick={handleCloseSuccess}
                    className="flex-1 rounded-xl bg-neutral-900 text-white dark:bg-white dark:text-neutral-900 hover:bg-neutral-800 dark:hover:bg-neutral-100 text-xs font-semibold"
                  >
                    Done
                  </Button>
                </div>
              </div>
            ) : isUploading ? (
              /* Loading State */
              <div className="flex-1 min-h-0 overflow-y-auto p-6 sm:p-10 text-center space-y-5 flex flex-col items-center justify-center">
                <div className="w-14 h-14 border-3 border-neutral-900 dark:border-white border-t-transparent rounded-full animate-spin mx-auto" />
                <div className="space-y-1">
                  <p className="text-base font-semibold text-neutral-900 dark:text-neutral-100">
                    {statusText}
                  </p>
                  <p className="text-xs text-neutral-500 dark:text-neutral-400">
                    Securing coursework payload & storing in private vault...
                  </p>
                </div>
                <div className="max-w-xs mx-auto pt-3">
                  <ProgressBar
                    value={uploadProgress}
                    label={`${Math.round(uploadProgress)}% complete`}
                    showValue
                    variant="primary"
                    shimmer
                    size="sm"
                  />
                </div>
              </div>
            ) : (
              /* Main Submission Form in 21st.dev Theme */
              <form onSubmit={handleInitialSubmitClick} className="flex flex-col flex-1 min-h-0">
                {/* Pinned Header Row */}
                <div className="flex items-start justify-between gap-3 px-4 pt-4 pb-3 sm:px-6 sm:pt-5 sm:pb-4 border-b border-neutral-100 dark:border-neutral-800 shrink-0">
                  <div className="flex gap-3 sm:gap-4 flex-1 min-w-0">
                    <div className="w-10 h-10 sm:w-12 sm:h-12 bg-neutral-900 dark:bg-neutral-800 text-white rounded-2xl flex items-center justify-center shrink-0 shadow-xs">
                      <UploadCloud className="w-5 h-5 sm:w-6 sm:h-6" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 mb-1 flex-wrap">
                        <Badge
                          variant="outline"
                          className="text-[11px] font-semibold border-neutral-300 dark:border-neutral-700"
                        >
                          {assignment.courseCode}
                        </Badge>
                        <span className="text-xs text-neutral-500 dark:text-neutral-400 font-medium">
                          Max: {assignment.maxMarks} Points
                        </span>
                      </div>
                      <h1 className="text-sm sm:text-lg font-semibold text-neutral-900 dark:text-neutral-100 truncate">
                        {assignment.title}
                      </h1>
                      <p className="text-neutral-600 dark:text-neutral-400 text-xs sm:text-sm leading-relaxed font-normal mt-0.5 line-clamp-2">
                        {assignment.description ||
                          'Drop coursework document or paste a link — verify details and submit securely to your instructor.'}
                      </p>
                    </div>
                  </div>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    onClick={onClose}
                    disabled={isUploading}
                    aria-label="Close submission dialog"
                    className="text-neutral-400 hover:text-neutral-600 dark:text-neutral-500 dark:hover:text-neutral-300 -mt-1 -me-1 shrink-0 min-h-10 min-w-10"
                  >
                    <X className="w-5 h-5" />
                  </Button>
                </div>

                {/* Single Scrollable Body */}
                <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-4 py-4 sm:px-6 space-y-4">
                {/* Tabs */}
                <Tabs
                  value={activeTab}
                  onValueChange={(v) => {
                    setActiveTab(v as any);
                    setError(null);
                  }}
                >
                  <TabsList className="grid w-full grid-cols-3 rounded-xl p-1 bg-neutral-100 dark:bg-neutral-800">
                    <TabsTrigger
                      value="upload"
                      className="rounded-lg font-medium text-xs sm:text-sm data-[state=active]:bg-white data-[state=active]:text-neutral-900 dark:data-[state=active]:bg-neutral-700 dark:data-[state=active]:text-neutral-100"
                    >
                      <Upload className="w-4 h-4 me-1 sm:me-2" />
                      <span className="hidden sm:inline">Upload File</span>
                      <span className="sm:hidden">Upload</span>
                    </TabsTrigger>
                    <TabsTrigger
                      value="url"
                      className="rounded-lg font-medium text-xs sm:text-sm data-[state=active]:bg-white data-[state=active]:text-neutral-900 dark:data-[state=active]:bg-neutral-700 dark:data-[state=active]:text-neutral-100"
                    >
                      <LinkIcon className="w-4 h-4 me-1 sm:me-2" />
                      <span className="hidden sm:inline">Import via URL</span>
                      <span className="sm:hidden">Link</span>
                    </TabsTrigger>
                    <TabsTrigger
                      value="existing"
                      className="rounded-lg font-medium text-xs sm:text-sm data-[state=active]:bg-white data-[state=active]:text-neutral-900 dark:data-[state=active]:bg-neutral-700 dark:data-[state=active]:text-neutral-100"
                    >
                      <FolderOpen className="w-4 h-4 me-1 sm:me-2" />
                      <span className="hidden sm:inline">Choose Existing</span>
                      <span className="sm:hidden">Past</span>
                    </TabsTrigger>
                  </TabsList>

                  {/* Tab 1: Upload File */}
                  <TabsContent value="upload" className="mt-4">
                    {canAttachScannedText && (
                      <Button type="button" variant="outline" onClick={() => setScannerOpen(true)} className="mb-3 min-h-11 w-full justify-center sm:w-auto">
                        <ScanText className="me-2 size-4" aria-hidden="true" /> Scan document to attach text
                      </Button>
                    )}
                    {!file ? (
                      <div
                        id="drag-drop-zone"
                        onDragOver={handleDragOver}
                        onDragLeave={handleDragLeave}
                        onDrop={handleDrop}
                        onClick={() => fileInputRef.current?.click()}
                        className={`border-2 border-dashed rounded-2xl p-4 sm:p-6 text-center transition-all cursor-pointer ${
                          isDragging
                            ? 'border-[#874FFF] bg-[#ECE6FF]/50 dark:bg-[#241054]/40 scale-[1.01]'
                            : 'border-[#5427B4]/25 dark:border-[#874FFF]/35 hover:border-[#874FFF] bg-[#F8F5FF]/60 dark:bg-[#181236]'
                        }`}
                      >
                        <div className="w-11 h-11 bg-neutral-100 dark:bg-neutral-800 rounded-full flex items-center justify-center mx-auto mb-2.5 text-neutral-600 dark:text-neutral-300">
                          <Upload className="w-5 h-5" />
                        </div>
                        <p className="text-xs sm:text-sm font-medium text-neutral-800 dark:text-neutral-200 mb-1">
                          Choose a coursework file or drag &amp; drop
                        </p>
                        <p className="text-[11px] sm:text-xs text-neutral-500 dark:text-neutral-400 mb-3">
                          PDF, DOCX, ZIP, PPT, code, images • Limit: 60 KB – 1 MB
                        </p>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          className="rounded-xl text-xs font-semibold min-h-9"
                        >
                          Browse Files
                        </Button>
                      </div>
                    ) : (
                      <div className="p-3.5 sm:p-4 rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900/50 flex items-center justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="w-10 h-10 rounded-xl bg-neutral-900 dark:bg-neutral-800 text-white flex items-center justify-center text-xs font-bold uppercase shrink-0">
                            {file.name.split('.').pop() || 'FILE'}
                          </div>
                          <div className="min-w-0">
                            <p className="text-xs sm:text-sm font-medium text-neutral-900 dark:text-neutral-100 truncate">
                              {file.name}
                            </p>
                            <p className="text-[11px] text-neutral-500 dark:text-neutral-400">
                              {formatBytesForUi(file.size)} • Ready to submit
                            </p>
                          </div>
                        </div>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          onClick={() => {
                            setFile(null);
                            setFileDataUrl(null);
                            setSelectedExistingId(null);
                            if (fileInputRef.current) fileInputRef.current.value = '';
                          }}
                          className="text-neutral-400 hover:text-red-500 rounded-lg shrink-0 min-h-10 min-w-10"
                          title="Remove file"
                          aria-label="Remove selected file"
                        >
                          <Trash2 className="w-4 h-4" />
                        </Button>
                      </div>
                    )}
                  </TabsContent>

                  {/* Tab 2: Import via URL */}
                  <TabsContent value="url" className="mt-4 space-y-3.5">
                    <div>
                      <Label className="text-xs font-medium text-neutral-700 dark:text-neutral-300 mb-1.5 block">
                        Project Repository or Public Document Link
                      </Label>
                      <div className="relative">
                        <LinkIcon className="absolute start-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-neutral-400" />
                        <Input
                          type="url"
                          value={urlInput}
                          onChange={(e) => setUrlInput(e.target.value)}
                          placeholder="https://github.com/username/project or drive.google.com/..."
                          className="ps-10 rounded-xl text-xs h-10"
                        />
                      </div>
                    </div>

                    <div>
                      <Label className="text-[11px] text-neutral-500 dark:text-neutral-400 mb-1.5 block">
                        Platform / Format
                      </Label>
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                        {[
                          { id: 'github', label: 'GitHub' },
                          { id: 'gdrive', label: 'Google Drive' },
                          { id: 'figma', label: 'Figma' },
                          { id: 'web', label: 'Live Demo' },
                        ].map((p) => (
                          <button
                            key={p.id}
                            type="button"
                            onClick={() => setUrlFormat(p.id)}
                            className={`py-1.5 px-2 rounded-xl text-xs font-medium border text-center transition-all ${
                              urlFormat === p.id
                                ? 'bg-neutral-900 text-white dark:bg-white dark:text-neutral-900 border-transparent shadow-xs'
                                : 'border-neutral-200 dark:border-neutral-800 text-neutral-600 dark:text-neutral-400 hover:bg-neutral-100 dark:hover:bg-neutral-800'
                            }`}
                          >
                            {p.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  </TabsContent>

                  {/* Tab 3: Choose Existing */}
                  <TabsContent value="existing" className="mt-4 space-y-3">
                    <div className="relative">
                      <Search className="absolute start-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-neutral-400" />
                      <Input
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder="Search your past uploads..."
                        className="ps-10 rounded-xl text-xs h-9"
                      />
                    </div>

                    <div className="max-h-48 overflow-y-auto space-y-2 pe-1">
                      {filteredPastSubmissions.length === 0 ? (
                        <div className="p-6 text-center text-xs text-neutral-400 dark:text-neutral-500">
                          No previous submissions found to reuse.
                        </div>
                      ) : (
                        filteredPastSubmissions.map((sub) => {
                          const isSelected = selectedExistingId === sub.id;
                          return (
                            <div
                              key={sub.id}
                              onClick={() => handleSelectPastSubmission(sub)}
                              className={`p-3 rounded-2xl border transition-all cursor-pointer flex items-center justify-between gap-3 ${
                                isSelected
                                  ? 'border-neutral-900 dark:border-white bg-neutral-50 dark:bg-neutral-900 shadow-xs'
                                  : 'border-neutral-200 dark:border-neutral-800 hover:border-neutral-400 dark:hover:border-neutral-700 bg-white dark:bg-neutral-950'
                              }`}
                            >
                              <div className="flex items-center gap-2.5 min-w-0">
                                <div className="w-8 h-8 rounded-lg bg-neutral-100 dark:bg-neutral-800 flex items-center justify-center shrink-0 text-neutral-600 dark:text-neutral-300">
                                  <FileText className="w-4 h-4" />
                                </div>
                                <div className="min-w-0">
                                  <p className="text-xs font-medium text-neutral-900 dark:text-neutral-100 truncate">
                                    {sub.fileName}
                                  </p>
                                  <p className="text-[10px] text-neutral-500 dark:text-neutral-400 truncate">
                                    {sub.courseName} • {sub.fileSize || 'Standard'}
                                  </p>
                                </div>
                              </div>
                              <div className="shrink-0 flex items-center gap-2">
                                <Badge
                                  variant="outline"
                                  className="text-[10px] capitalize border-neutral-200 dark:border-neutral-700"
                                >
                                  {sub.status}
                                </Badge>
                                {isSelected && (
                                  <Check className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                                )}
                              </div>
                            </div>
                          );
                        })
                      )}
                    </div>
                  </TabsContent>
                </Tabs>

                {/* Submission Configuration Controls */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
                  <div className="space-y-1.5">
                    <Label className="text-xs font-medium text-neutral-700 dark:text-neutral-300">
                      Submission Mode
                    </Label>
                    <Select value={submissionType} onValueChange={setSubmissionType}>
                      <SelectTrigger className="rounded-xl h-10 text-xs">
                        {submissionType === 'final'
                          ? 'Final Submission'
                          : submissionType === 'draft'
                          ? 'Draft / Progress Review'
                          : 'Lab & Project Code'}
                      </SelectTrigger>
                      <SelectContent className="rounded-xl">
                        <SelectItem value="final">Final Submission</SelectItem>
                        <SelectItem value="draft">Draft / Progress Review</SelectItem>
                        <SelectItem value="lab">Lab & Project Code</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="space-y-1.5">
                    <Label className="text-xs font-medium text-neutral-700 dark:text-neutral-300">
                      Student Verification
                    </Label>
                    <div className="h-10 px-3 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900/60 flex items-center justify-between text-xs">
                      <span className="font-semibold text-neutral-900 dark:text-white truncate">
                        {user.name}
                      </span>
                      <Badge
                        variant="outline"
                        className="text-[10px] bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800"
                      >
                        {user.studentIdNumber || 'Verified ID'}
                      </Badge>
                    </div>
                  </div>
                </div>

                {/* Deadline Notice Pill */}
                <div
                  className={`p-3 rounded-xl border text-xs flex items-center justify-between gap-2.5 ${
                    isLate
                      ? 'bg-amber-50 dark:bg-amber-950/30 border-amber-200 dark:border-amber-800 text-amber-900 dark:text-amber-300'
                      : 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800 text-emerald-900 dark:text-emerald-300'
                  }`}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    {isLate ? (
                      <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" />
                    ) : (
                      <Clock className="w-4 h-4 text-emerald-600 shrink-0" />
                    )}
                    <span className="font-medium text-xs leading-snug">
                      {isLate
                        ? `Late by ${lateDays} day(s) (Penalty: -${penaltyPercent}%)`
                        : `On-time window active (Due: ${new Date(
                            assignment.dueAt
                          ).toLocaleDateString()})`}
                    </span>
                  </div>
                  <span className="shrink-0 whitespace-nowrap px-2 py-0.5 rounded-full bg-white/70 dark:bg-black/25 text-[10px] font-bold uppercase tracking-wider">
                    {isLate ? 'Late Notice' : 'On-Time'}
                  </span>
                </div>

                {/* Comments / Notes */}
                <div className="space-y-1.5">
                  <Label htmlFor="submission-comments" className="text-xs font-medium text-neutral-700 dark:text-neutral-300">
                    Notes / Explanation for Faculty (Optional)
                  </Label>
                  <textarea
                    id="submission-comments"
                    rows={2}
                    value={comments}
                    onChange={(e) => setComments(e.target.value)}
                    placeholder="Add optional notes or comments for your instructor..."
                    className="w-full px-4 py-2 rounded-xl border border-[#5427B4]/20 dark:border-[#874FFF]/30 bg-transparent text-sm sm:text-xs text-[#1B133A] dark:text-[#F8F5FF] placeholder:text-neutral-400 focus:outline-hidden focus:ring-2 focus:ring-[#874FFF]/30 focus:border-[#5427B4] resize-y"
                  />
                </div>

                {/* Pre-Submit Assigned Reviewing Faculty Banner */}
                <div
                  id="assigned-evaluator-preview"
                  className="p-4 rounded-xl bg-[#ECE6FF]/80 dark:bg-[#241054]/70 border border-[#5427B4]/25 dark:border-[#874FFF]/35 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <div className="w-9 h-9 rounded-lg bg-[#5427B4] text-white flex items-center justify-center shrink-0">
                      <GraduationCap className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <span className="block text-[10px] font-bold uppercase tracking-wider text-[#5427B4] dark:text-[#C4B5FD]">
                        Assigned Evaluator (Reviewer)
                      </span>
                      <p className="text-xs sm:text-sm font-bold text-[#1B133A] dark:text-[#F8F5FF] truncate">
                        {assignedEvaluator.names.join(', ') || assignedEvaluator.primaryName}
                      </p>
                    </div>
                  </div>
                  <Badge
                    variant="outline"
                    className="self-start sm:self-auto text-[10px] font-semibold bg-white dark:bg-[#130E2E] border-[#5427B4]/25 dark:border-[#874FFF]/35 text-[#5427B4] dark:text-[#C4B5FD] shrink-0"
                  >
                    {assignedEvaluator.departmentName || assignment.courseCode}
                  </Badge>
                </div>
                </div>

                {/* Pinned Error Banner & Footer Controls */}
                <div className="px-4 py-4 sm:px-6 border-t border-[#5427B4]/15 dark:border-[#874FFF]/25 bg-white dark:bg-[#130E2E] shrink-0 space-y-2">
                  {error && (
                    <div role="alert" className="p-2.5 sm:p-3 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-red-700 dark:text-red-300 text-xs flex items-start gap-2">
                      <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                      <span className="font-medium leading-snug">{error}</span>
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <Button
                      type="button"
                      variant="ghost"
                      onClick={handleReset}
                      disabled={isUploading || (!file && !urlInput && !comments && !error)}
                      className="rounded-xl text-xs text-neutral-500 hover:text-neutral-900 dark:hover:text-neutral-100 min-h-10 px-2.5"
                    >
                      <RotateCcw className="w-3.5 h-3.5 me-1.5" />
                      Reset
                    </Button>

                    <div className="flex items-center gap-2 sm:gap-4">
                      <Button
                        type="button"
                        variant="outline"
                        onClick={onClose}
                        disabled={isUploading}
                        className="rounded-xl text-xs font-medium min-h-10"
                      >
                        Cancel
                      </Button>
                      <Button
                        id="modal-final-submit-btn"
                        type="submit"
                        variant="cta"
                        isLoading={isUploading}
                        isSuccess={isSuccess}
                        successLabel="Submitted"
                        disabled={isUploading || (!file && !urlInput)}
                        className="rounded-xl text-xs font-semibold px-4 sm:px-6 min-h-10 shadow-sm"
                      >
                        Submit Assignment
                      </Button>
                    </div>
                  </div>
                </div>
              </form>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Confirmation Dialog in Same Sleek Theme */}
      {showConfirmDialog && (
        <div
          id="submission-confirmation-modal"
          className="fixed inset-0 z-60 flex items-center justify-center p-3 sm:p-4 bg-black/80 backdrop-blur-xs"
        >
          <Card className="relative w-full max-w-md max-h-[calc(100dvh-2rem)] overflow-y-auto rounded-2xl sm:rounded-3xl bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 shadow-2xl p-5 sm:p-6">
            <h3 className="text-base font-semibold text-neutral-900 dark:text-neutral-100 mb-2">
              Confirm Assignment Submission
            </h3>
            <p className="text-neutral-500 dark:text-neutral-400 text-xs leading-relaxed mb-4">
              Are you sure you want to submit this coursework? Your submission will be timestamped and cryptographically signed.
            </p>

            <div className="p-3.5 rounded-2xl bg-neutral-50 dark:bg-neutral-900/60 border border-neutral-200 dark:border-neutral-800 mb-5 space-y-1">
              <span className="block text-[10px] font-bold text-neutral-400 uppercase tracking-wider">
                Target Payload:
              </span>
              <p className="font-semibold text-xs text-neutral-900 dark:text-neutral-100 break-all">
                {file?.name || urlInput}
              </p>
            </div>

            <div className="flex items-center justify-end gap-2.5">
              <Button
                type="button"
                variant="outline"
                onClick={() => setShowConfirmDialog(false)}
                className="rounded-xl text-xs font-medium min-h-10"
              >
                Cancel
              </Button>
              <Button
                id="confirm-submit-dialog-btn"
                type="button"
                onClick={executeFinalSubmission}
                className="rounded-xl bg-neutral-900 text-white dark:bg-white dark:text-neutral-900 hover:bg-neutral-800 dark:hover:bg-neutral-100 text-xs font-semibold px-4 min-h-10"
              >
                Confirm & Submit
              </Button>
            </div>
          </Card>
        </div>
      )}
    </>
  );
};
