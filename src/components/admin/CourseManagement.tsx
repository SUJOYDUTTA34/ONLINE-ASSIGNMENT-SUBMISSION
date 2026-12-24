import React, { useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useNotifications } from '../../context/NotificationContext';
import { storage } from '../../services/storage';
import {
  getApiUrl,
  getAuthHeaders,
  getCourseDocumentUrl,
  sendCourseAssignedEmail,
  sendCourseOrAssignmentAnnouncementEmail,
} from '../../services/dbSync';
import { openFileUrl } from '../../lib/mobile';
import { Course } from '../../types';
import { UploadDocumentModal } from '../common/UploadDocumentModal';
import {
  BookOpen,
  PlusCircle,
  Search,
  Edit,
  Trash2,
  X,
  CheckCircle2,
  Users,
  Building2,
  FileText,
  AlertCircle,
  Download,
  RefreshCw,
  UserCheck,
} from 'lucide-react';

interface CourseManagementProps {
  isAddModalOpen?: boolean;
  onCloseAddModal?: () => void;
}

export const CourseManagement: React.FC<CourseManagementProps> = ({
  isAddModalOpen = false,
  onCloseAddModal,
}) => {
  const { user: currentUser } = useAuth();
  const { showToast } = useNotifications();

  const [courses, setCourses] = useState<Course[]>(() => storage.getCourses());
  const [departments, setDepartments] = useState(() => storage.getDepartments());
  const [allUsersSnapshot, setAllUsersSnapshot] = useState(() => storage.getUsers());
  const facultyUsers = allUsersSnapshot.filter((u) => u.role === 'faculty' && u.status !== 'inactive');
  const allStudents = allUsersSnapshot.filter((u) => u.role === 'student' && u.status !== 'inactive');

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedDept, setSelectedDept] = useState('ALL');
  const [syncingCourses, setSyncingCourses] = useState(false);

  // Quick Faculty-to-Subject Allocation Panel State
  const [allocDeptFilter, setAllocDeptFilter] = useState('ALL');
  const [allocCourseId, setAllocCourseId] = useState<string>(() => storage.getCourses()[0]?.id || '');
  const [allocFacultyIds, setAllocFacultyIds] = useState<string[]>(() => {
    const first = storage.getCourses()[0];
    if (!first) return [];
    return first.facultyIds?.length ? first.facultyIds : first.facultyId ? [first.facultyId] : [];
  });
  const [savingAlloc, setSavingAlloc] = useState(false);

  // Modal State
  const [modalOpen, setModalOpen] = useState(isAddModalOpen);
  const [editingCourse, setEditingCourse] = useState<Course | null>(null);
  const [selectedCourseForDocs, setSelectedCourseForDocs] = useState<Course | null>(null);
  const [isUploadModalOpen, setIsUploadModalOpen] = useState(false);
  const [refreshTrigger, setRefreshTrigger] = useState(0);

  // Form Fields
  const [code, setCode] = useState('');
  const [title, setTitle] = useState('');
  const [departmentId, setDepartmentId] = useState(departments[0]?.id || '');
  const [selectedFacultyIds, setSelectedFacultyIds] = useState<string[]>(
    facultyUsers[0]?.id ? [facultyUsers[0].id] : []
  );
  const [credits, setCredits] = useState(3);
  const [description, setDescription] = useState('');
  const [syllabus, setSyllabus] = useState('');
  const [selectedStudentIds, setSelectedStudentIds] = useState<string[]>([]);
  const [formError, setFormError] = useState<string | null>(null);

  const reloadCourseCatalog = React.useCallback(() => {
    const freshCourses = storage.getCourses();
    setCourses(freshCourses);
    setDepartments(storage.getDepartments());
    setAllUsersSnapshot(storage.getUsers());
    setRefreshTrigger((prev) => prev + 1);
  }, []);

  const handleSyncCatalogFromServer = React.useCallback(
    async (isManual = false) => {
      setSyncingCourses(true);
      try {
        const res = await storage.syncFromDatabaseDetailed();
        reloadCourseCatalog();
        if (isManual) {
          if (!res.ok) {
            showToast({
              type: 'error',
              title: 'Sync Failed',
              message: res.error || 'Could not reach the backend server.',
            });
          } else if (!res.authenticated) {
            showToast({
              type: 'warning',
              title: 'Session Expired',
              message: 'Please Sign Out and Sign In again to refresh course allocations.',
            });
          } else {
            showToast({
              type: 'success',
              title: 'Catalog & Faculty Synced',
              message: `Loaded ${storage.getCourses().length} course(s) from database.`,
            });
          }
        }
      } finally {
        setSyncingCourses(false);
      }
    },
    [reloadCourseCatalog, showToast]
  );

  React.useEffect(() => {
    void handleSyncCatalogFromServer(false);
    const onSynced = () => reloadCourseCatalog();
    window.addEventListener('oass:db-synced', onSynced);
    return () => window.removeEventListener('oass:db-synced', onSynced);
  }, [handleSyncCatalogFromServer, reloadCourseCatalog]);

  const selectCourseForAllocation = (courseIdToSelect: string) => {
    setAllocCourseId(courseIdToSelect);
    const target = storage.getCourses().find((c) => c.id === courseIdToSelect);
    if (target) {
      const fIds =
        target.facultyIds && target.facultyIds.length > 0
          ? target.facultyIds
          : target.facultyId
          ? [target.facultyId]
          : [];
      setAllocFacultyIds(fIds);
    } else {
      setAllocFacultyIds([]);
    }
  };

  const toggleAllocFaculty = (fid: string) => {
    setAllocFacultyIds((prev) =>
      prev.includes(fid) ? prev.filter((id) => id !== fid) : [...prev, fid]
    );
  };

  const handleSaveQuickAllocation = async () => {
    const targetCourse = storage.getCourseById(allocCourseId);
    if (!targetCourse) {
      showToast({
        type: 'error',
        title: 'Select a Course',
        message: 'Please choose a subject/course first.',
      });
      return;
    }
    if (allocFacultyIds.length === 0) {
      showToast({
        type: 'error',
        title: 'Select Teacher(s)',
        message: 'Please appoint at least one faculty member to this subject.',
      });
      return;
    }

    setSavingAlloc(true);
    try {
      const prevIds = new Set(
        targetCourse.facultyIds?.length
          ? targetCourse.facultyIds
          : targetCourse.facultyId
          ? [targetCourse.facultyId]
          : []
      );
      const assignedObjects = facultyUsers.filter((f) => allocFacultyIds.includes(f.id));
      const names = assignedObjects.map((f) => f.name);
      const targetDeptId =
        allocDeptFilter !== 'ALL' ? allocDeptFilter : targetCourse.departmentId;
      const targetDept = departments.find((d) => d.id === targetDeptId);

      const updated = storage.updateCourse(
        targetCourse.id,
        {
          departmentId: targetDeptId,
          departmentCode: targetDept?.code || targetCourse.departmentCode,
          departmentName: targetDept?.name || targetCourse.departmentName,
          facultyId: allocFacultyIds[0],
          facultyIds: allocFacultyIds,
          facultyName: names[0] || 'Assigned Faculty',
          facultyNames: names,
        },
        currentUser || undefined
      );

      const apiRes = await storage.syncCourseToServer(updated);
      reloadCourseCatalog();

      for (const f of assignedObjects) {
        if (!prevIds.has(f.id)) {
          sendCourseAssignedEmail({
            facultyId: f.id,
            facultyEmail: f.email,
            facultyName: f.name,
            courseCode: updated.code || updated.courseCode,
            courseName: updated.title || updated.courseName,
            departmentName: updated.departmentName || 'Department',
            semester: updated.semester || 1,
            credits: updated.credits,
            assignedBy: currentUser?.name || 'Administrator',
          });
        }
      }

      if (apiRes.success) {
        showToast({
          type: 'success',
          title: 'Faculty Allocation Saved',
          message: `${updated.code} (${updated.departmentName || 'Department'}) is now assigned to ${names.join(', ')}.`,
        });
      } else {
        showToast({
          type: 'warning',
          title: 'Saved Locally (Server Sync Pending)',
          message: apiRes.error || 'Could not confirm backend database write.',
        });
      }
    } finally {
      setSavingAlloc(false);
    }
  };


  const activeCourseForDocs = selectedCourseForDocs
    ? (storage.getCourseById(selectedCourseForDocs.id) || selectedCourseForDocs)
    : null;

  const handleDownloadDocument = (doc: any) => {
    const url = getCourseDocumentUrl(doc);
    if (!url) return;
    openFileUrl(url, 'download', doc.fileName || doc.name);
  };

  const handleDeleteDocument = async (doc: any) => {
    if (!activeCourseForDocs) return;
    if (window.confirm(`Are you sure you want to delete "${doc.name}"? This action is permanent.`)) {
      if (doc.fileKey) {
        try {
          await fetch(getApiUrl(`/api/files/${encodeURIComponent(doc.fileKey)}`), {
            method: 'DELETE',
            headers: getAuthHeaders(),
          });
        } catch (e) {
          console.warn('Backend file deletion sync error:', e);
        }
      }

      storage.deleteCourseDocument(activeCourseForDocs.id, doc.id, currentUser || undefined);

      setCourses(storage.getCourses());
      setRefreshTrigger((prev) => prev + 1);
      showToast({
        type: 'success',
        title: 'Document Deleted',
        message: `"${doc.name}" was removed from this course.`,
      });
    }
  };

  React.useEffect(() => {
    if (isAddModalOpen) {
      resetForm();
      setModalOpen(true);
    }
  }, [isAddModalOpen]);

  const resetForm = () => {
    const defaultDeptId = departments[0]?.id || '';
    setEditingCourse(null);
    setCode('');
    setTitle('');
    setDepartmentId(defaultDeptId);
    setSelectedFacultyIds(facultyUsers[0]?.id ? [facultyUsers[0].id] : []);
    setCredits(3);
    setDescription('');
    setSyllabus('');
    const deptStudents = allStudents.filter((s) => !defaultDeptId || s.departmentId === defaultDeptId);
    setSelectedStudentIds((deptStudents.length > 0 ? deptStudents : allStudents).map((s) => s.id));
    setFormError(null);
  };

  const handleOpenEdit = (c: Course) => {
    setEditingCourse(c);
    setCode(c.code || c.courseCode || '');
    setTitle(c.title || c.courseName || '');
    setDepartmentId(c.departmentId || '');
    const initialFacIds =
      c.facultyIds && c.facultyIds.length > 0
        ? c.facultyIds
        : c.facultyId
        ? [c.facultyId]
        : [];
    setSelectedFacultyIds(initialFacIds);
    setCredits(c.credits || 3);
    setDescription(c.description || '');
    setSyllabus(c.syllabus || '');
    setSelectedStudentIds(c.enrolledStudentIds || []);
    setFormError(null);
    setModalOpen(true);
  };

  const toggleModalFaculty = (fid: string) => {
    setSelectedFacultyIds((prev) =>
      prev.includes(fid) ? prev.filter((id) => id !== fid) : [...prev, fid]
    );
  };

  const handleSaveCourse = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!code.trim() || !title.trim()) {
      setFormError('Course code and title are required.');
      return;
    }

    if (selectedFacultyIds.length === 0) {
      setFormError('Please assign at least one faculty instructor to this course.');
      return;
    }

    const assignedFacultyList = facultyUsers.filter((f) => selectedFacultyIds.includes(f.id));
    const assignedNames = assignedFacultyList.map((f) => f.name);
    const deptObj = departments.find((d) => d.id === departmentId);

    try {
      const courseData: any = {
        code: code.trim().toUpperCase(),
        title: title.trim(),
        departmentId,
        departmentCode: deptObj?.code || '',
        departmentName: deptObj?.name || 'Department',
        facultyId: selectedFacultyIds[0],
        facultyIds: selectedFacultyIds,
        facultyName: assignedNames[0] || 'Assigned Faculty',
        facultyNames: assignedNames,
        credits: Number(credits),
        description: description.trim(),
        syllabus: syllabus.trim(),
        enrolledStudentIds: selectedStudentIds,
      };

      let saved: Course;
      if (editingCourse) {
        const prevIds = new Set(
          editingCourse.facultyIds?.length
            ? editingCourse.facultyIds
            : editingCourse.facultyId
            ? [editingCourse.facultyId]
            : []
        );
        saved = storage.updateCourse(editingCourse.id, courseData, currentUser || undefined);
        await storage.syncCourseToServer(saved);
        setCourses(storage.getCourses());
        for (const fac of assignedFacultyList) {
          if (!prevIds.has(fac.id)) {
            sendCourseAssignedEmail({
              facultyId: fac.id,
              facultyEmail: fac.email,
              facultyName: fac.name,
              courseCode: saved.code || saved.courseCode,
              courseName: saved.title || saved.courseName,
              departmentName: saved.departmentName || 'Computer Science Department',
              semester: saved.semester || 1,
              credits: saved.credits,
              assignedBy: currentUser?.name || 'Administrator',
            });
          }
        }
      } else {
        saved = storage.createCourse(courseData, currentUser || undefined);
        await storage.syncCourseToServer(saved);
        setCourses(storage.getCourses());
        for (const fac of assignedFacultyList) {
          sendCourseAssignedEmail({
            facultyId: fac.id,
            facultyEmail: fac.email,
            facultyName: fac.name,
            courseCode: saved.code || saved.courseCode,
            courseName: saved.title || saved.courseName,
            departmentName: saved.departmentName || 'Computer Science Department',
            semester: saved.semester || 1,
            credits: saved.credits,
            assignedBy: currentUser?.name || 'Administrator',
          });
        }
        const recipients = storage
          .getUsers()
          .filter(
            (u) =>
              u.email &&
              u.status === 'active' &&
              (u.role === 'faculty' || u.role === 'student') &&
              (!saved.departmentId || !u.departmentId || u.departmentId === saved.departmentId)
          )
          .map((u) => ({ email: u.email, name: u.name, role: u.role }));
        sendCourseOrAssignmentAnnouncementEmail({
          announcementType: 'new_course',
          courseId: saved.id,
          courseCode: saved.code || saved.courseCode,
          courseName: saved.title || saved.courseName,
          departmentId: saved.departmentId,
          title: `${saved.code || saved.courseCode} — ${saved.title || saved.courseName}`,
          description:
            saved.description ||
            `A new course has been added to ${saved.departmentName || 'the curriculum'} (Assigned Faculty: ${assignedNames.join(', ') || 'Faculty'}).`,
          semester: saved.semester || 1,
          announcedBy: currentUser?.name || 'Administrator',
          extraRecipients: recipients,
        });
      }

      showToast({
        type: 'success',
        title: editingCourse ? 'Course & Faculty Updated' : 'Course Added',
        message: `${saved.code} — ${saved.title} (${assignedNames.join(', ')}) saved to database.`,
      });

      setModalOpen(false);
      if (onCloseAddModal) onCloseAddModal();
      resetForm();
    } catch (err: any) {
      setFormError(err.message || 'Failed to save course.');
    }
  };

  const handleDeleteCourse = (id: string, code: string) => {
    if (window.confirm(`Are you sure you want to delete course ${code}?`)) {
      storage.deleteCourse(id, currentUser || undefined);
      setCourses(courses.filter((c) => c.id !== id));
      showToast({
        type: 'success',
        title: 'Course Removed',
        message: `${code} has been deleted.`,
      });
    }
  };

  const toggleStudentEnrollment = (id: string) => {
    if (selectedStudentIds.includes(id)) {
      setSelectedStudentIds(selectedStudentIds.filter((sid) => sid !== id));
    } else {
      setSelectedStudentIds([...selectedStudentIds, id]);
    }
  };

  const filteredCourses = courses.filter((c) => {
    const codeStr = c.code || c.courseCode || '';
    const titleStr = c.title || c.courseName || '';
    const facStr = c.facultyName || '';
    const matchesSearch =
      codeStr.toLowerCase().includes(searchQuery.toLowerCase()) ||
      titleStr.toLowerCase().includes(searchQuery.toLowerCase()) ||
      facStr.toLowerCase().includes(searchQuery.toLowerCase());

    if (!matchesSearch) return false;
    if (selectedDept !== 'ALL' && c.departmentId !== selectedDept) return false;
    return true;
  });

  return (
    <div id="admin-courses-view" className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-white">Course & Faculty Allocation</h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Appoint faculty instructors to subjects & departments, and manage student rosters
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            id="courses-sync-db-btn"
            type="button"
            disabled={syncingCourses}
            onClick={() => void handleSyncCatalogFromServer(true)}
            className="px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-60 text-xs font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1.5 shadow-xs cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 text-blue-600 ${syncingCourses ? 'animate-spin' : ''}`} />
            {syncingCourses ? 'Syncing...' : 'Sync DB'}
          </button>
          <button
            id="add-course-btn"
            type="button"
            onClick={() => {
              resetForm();
              setModalOpen(true);
            }}
            className="px-4 py-2 rounded-xl bg-purple-600 hover:bg-purple-700 text-white text-xs font-semibold shadow-xs flex items-center gap-2 cursor-pointer"
          >
            <PlusCircle className="w-4 h-4" />
            Add Course
          </button>
        </div>
      </div>

      {/* Quick Faculty-to-Subject & Department Allocation Card */}
      <div
        id="faculty-allocation-panel"
        className="p-5 rounded-2xl bg-gradient-to-br from-indigo-50/80 via-white to-purple-50/60 dark:from-slate-900 dark:via-slate-900 dark:to-indigo-950/30 border border-indigo-200/80 dark:border-indigo-900/50 shadow-xs space-y-4"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-indigo-600 text-white flex items-center justify-center shadow-xs">
              <UserCheck className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                Appoint Faculty Teacher(s) to Subject & Department
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Only the appointed faculty instructor(s) can view & evaluate submissions from students of that department & subject.
              </p>
            </div>
          </div>
          <button
            id="save-faculty-allocation-btn"
            type="button"
            disabled={savingAlloc || !allocCourseId}
            onClick={() => void handleSaveQuickAllocation()}
            className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white text-xs font-semibold shadow-xs flex items-center gap-1.5 cursor-pointer self-start sm:self-auto"
          >
            <CheckCircle2 className="w-3.5 h-3.5" />
            {savingAlloc ? 'Saving...' : 'Save Faculty Allocation'}
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
          <div>
            <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
              1. Department
            </label>
            <select
              id="alloc-department-select"
              value={allocDeptFilter}
              onChange={(e) => {
                const deptVal = e.target.value;
                setAllocDeptFilter(deptVal);
                const matching =
                  deptVal === 'ALL' ? courses : courses.filter((c) => c.departmentId === deptVal);
                if (matching.length > 0 && !matching.some((c) => c.id === allocCourseId)) {
                  selectCourseForAllocation(matching[0].id);
                }
              }}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
            >
              <option value="ALL">Keep Subject&apos;s Department / Filter All</option>
              {departments.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name} ({d.code})
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-2">
            <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
              2. Subject / Course
            </label>
            <select
              id="alloc-course-select"
              value={allocCourseId}
              onChange={(e) => selectCourseForAllocation(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
            >
              {(allocDeptFilter === 'ALL'
                ? courses
                : courses.filter((c) => c.departmentId === allocDeptFilter)
              ).map((c) => (
                <option key={c.id} value={c.id}>
                  {c.code || c.courseCode} — {c.title || c.courseName} ({c.departmentName || 'Dept'})
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="text-xs">
          <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
            3. Select Teacher(s) Who Will Teach & Review Submissions ({allocFacultyIds.length} selected)
          </label>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 max-h-40 overflow-y-auto p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white/80 dark:bg-slate-900/60">
            {facultyUsers.map((f) => {
              const checked = allocFacultyIds.includes(f.id);
              return (
                <label
                  key={f.id}
                  className={`flex items-center gap-2 p-2 rounded-lg border transition-colors cursor-pointer ${
                    checked
                      ? 'bg-indigo-50 dark:bg-indigo-950/50 border-indigo-300 dark:border-indigo-700'
                      : 'bg-slate-50/70 dark:bg-slate-800/40 border-slate-200/70 dark:border-slate-700/60 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => toggleAllocFaculty(f.id)}
                    className="rounded text-indigo-600 focus:ring-indigo-500"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold text-slate-900 dark:text-white truncate">{f.name}</p>
                    <p className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                      {f.departmentName || 'Faculty'} • {f.employeeIdNumber || f.id}
                    </p>
                  </div>
                </label>
              );
            })}
          </div>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-xs flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search courses by code, title, or instructor..."
            className="w-full pl-9 pr-4 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
          />
        </div>

        <select
          value={selectedDept}
          onChange={(e) => setSelectedDept(e.target.value)}
          className="px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
        >
          <option value="ALL">All Departments</option>
          {departments.map((d) => (
            <option key={d.id} value={d.id}>
              {d.name} ({d.code})
            </option>
          ))}
        </select>
      </div>

      {/* Courses Table */}
      <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 dark:bg-slate-800/50 text-slate-500 dark:text-slate-400 uppercase tracking-wider text-[10px] font-bold border-b border-slate-100 dark:border-slate-800">
              <tr>
                <th className="py-3.5 px-4">Course</th>
                <th className="py-3.5 px-4">Department</th>
                <th className="py-3.5 px-4">Assigned Instructor</th>
                <th className="py-3.5 px-4">Credits</th>
                <th className="py-3.5 px-4">Enrolled Students</th>
                <th className="py-3.5 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
              {filteredCourses.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-slate-400">
                    No courses found matching criteria.
                  </td>
                </tr>
              ) : (
                filteredCourses.map((c) => {
                  const dept = departments.find((d) => d.id === c.departmentId);
                  return (
                    <tr
                      key={c.id}
                      className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors"
                    >
                      <td className="py-3.5 px-4">
                        <span className="font-bold text-blue-600 dark:text-blue-400 text-xs">
                          {c.code}
                        </span>
                        <p className="font-semibold text-slate-900 dark:text-white">{c.title}</p>
                      </td>

                      <td className="py-3.5 px-4 font-medium text-slate-700 dark:text-slate-300">
                        {dept?.name || 'Department'}
                      </td>

                      <td className="py-3.5 px-4 text-slate-800 dark:text-slate-200 font-semibold">
                        <div className="flex flex-wrap gap-1">
                          {(c.facultyNames && c.facultyNames.length > 0
                            ? c.facultyNames
                            : c.facultyName
                            ? [c.facultyName]
                            : ['Unassigned']
                          ).map((fname, idx) => (
                            <span
                              key={`${c.id}-fac-${idx}`}
                              className="px-2 py-0.5 rounded-lg bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border border-indigo-200/70 dark:border-indigo-800/70 text-[11px]"
                            >
                              {fname}
                            </span>
                          ))}
                        </div>
                      </td>

                      <td className="py-3.5 px-4 text-slate-600 dark:text-slate-400 font-mono">
                        {c.credits} Cr
                      </td>

                      <td className="py-3.5 px-4">
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                          {c.enrolledStudentIds?.length || 0} Students
                        </span>
                      </td>

                      <td className="py-3.5 px-4 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            onClick={() => setSelectedCourseForDocs(c)}
                            className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-blue-50 dark:hover:bg-blue-950/40 text-slate-700 dark:text-slate-300 flex items-center gap-1 cursor-pointer"
                            title="Manage Reference Materials"
                          >
                            <FileText className="w-3.5 h-3.5 text-blue-500" />
                            <span className="text-[10px] font-bold hidden md:inline">{c.documents?.length || 0} Docs</span>
                          </button>
                          <button
                            onClick={() => handleOpenEdit(c)}
                            className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 dark:text-slate-400 cursor-pointer"
                            title="Edit Course"
                          >
                            <Edit className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={() => handleDeleteCourse(c.id, c.code || c.courseCode || 'Course')}
                            className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-rose-50 dark:hover:bg-rose-950/40 text-rose-500 cursor-pointer"
                            title="Delete Course"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-xs overflow-y-auto">
          <div className="relative w-full max-w-lg rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl p-6 text-xs my-8">
            <div className="flex items-center justify-between pb-4 border-b border-slate-100 dark:border-slate-800 mb-4">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-blue-100 dark:bg-blue-950 text-blue-600 flex items-center justify-center font-bold">
                  <BookOpen className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                    {editingCourse ? 'Edit Course Catalog Entry' : 'Create Course Offering'}
                  </h3>
                  <p className="text-[10px] text-slate-400">Curriculum & Cohort Allocation</p>
                </div>
              </div>
              <button
                onClick={() => {
                  setModalOpen(false);
                  if (onCloseAddModal) onCloseAddModal();
                }}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {formError && (
              <div className="mb-4 p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 text-xs text-rose-700 dark:text-rose-300 flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{formError}</span>
              </div>
            )}

            <form onSubmit={handleSaveCourse} className="space-y-3.5 max-h-[70dvh] overflow-y-auto pr-1">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Course Code *
                  </label>
                  <input
                    type="text"
                    value={code}
                    onChange={(e) => setCode(e.target.value)}
                    placeholder="e.g. CS-450"
                    className="w-full px-3 py-2 uppercase font-mono font-bold rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                    required
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Academic Credits *
                  </label>
                  <input
                    type="number"
                    value={credits}
                    onChange={(e) => setCredits(Number(e.target.value))}
                    min={1}
                    max={8}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                    required
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Course Title *
                </label>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. Distributed Computing & Microservices"
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                  required
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Department *
                </label>
                <select
                  value={departmentId}
                  onChange={(e) => setDepartmentId(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                >
                  {departments.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name} ({d.code})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Assigned Instructor(s) * ({selectedFacultyIds.length} selected)
                </label>
                <div className="max-h-36 overflow-y-auto border border-slate-200 dark:border-slate-700 rounded-xl p-2 space-y-1 bg-slate-50 dark:bg-slate-800/40">
                  {facultyUsers.map((f) => (
                    <label
                      key={f.id}
                      className="flex items-center justify-between gap-2 p-1.5 rounded-lg hover:bg-white dark:hover:bg-slate-800 cursor-pointer"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <input
                          type="checkbox"
                          checked={selectedFacultyIds.includes(f.id)}
                          onChange={() => toggleModalFaculty(f.id)}
                          className="rounded text-indigo-600 focus:ring-indigo-500"
                        />
                        <span className="text-slate-800 dark:text-slate-200 font-medium truncate">{f.name}</span>
                      </div>
                      <span className="text-[10px] text-slate-400 shrink-0">
                        {f.departmentName || 'Faculty'} • {f.employeeIdNumber}
                      </span>
                    </label>
                  ))}
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Catalog Description
                </label>
                <textarea
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  rows={2}
                  placeholder="Course summary..."
                  className="w-full p-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Enroll Students ({selectedStudentIds.length} selected)
                </label>
                <div className="max-h-32 overflow-y-auto border border-slate-200 dark:border-slate-700 rounded-xl p-2 space-y-1 bg-slate-50 dark:bg-slate-800/40">
                  {allStudents.map((s) => (
                    <label
                      key={s.id}
                      className="flex items-center gap-2 p-1.5 rounded-lg hover:bg-white dark:hover:bg-slate-800 cursor-pointer"
                    >
                      <input
                        type="checkbox"
                        checked={selectedStudentIds.includes(s.id)}
                        onChange={() => toggleStudentEnrollment(s.id)}
                        className="rounded text-blue-600 focus:ring-blue-500"
                      />
                      <span className="text-slate-800 dark:text-slate-200 font-medium">{s.name}</span>
                      <span className="text-slate-400 font-mono text-[10px]">({s.studentIdNumber})</span>
                    </label>
                  ))}
                </div>
              </div>

            <div className="pt-4 border-t border-slate-100 dark:border-slate-800 flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => {
                  setModalOpen(false);
                  if (onCloseAddModal) onCloseAddModal();
                }}
                className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 font-medium cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-5 py-2.5 rounded-xl bg-purple-600 hover:bg-purple-700 text-white font-semibold shadow-xs flex items-center gap-2 cursor-pointer"
              >
                {editingCourse ? 'Update Course' : 'Create Course'}
                <CheckCircle2 className="w-4 h-4" />
              </button>
            </div>
          </form>
        </div>
      </div>
    )}

    {/* Course Materials & Reference Documents Modal */}
    {selectedCourseForDocs && activeCourseForDocs && (
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-xs overflow-y-auto text-left">
        <div className="relative w-full max-w-xl rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl p-6 text-xs max-h-[85dvh] flex flex-col">
          <div className="flex items-center justify-between pb-4 border-b border-slate-100 dark:border-slate-800 mb-4 shrink-0">
            <div>
              <span className="text-[10px] font-bold uppercase tracking-wider text-purple-600 dark:text-purple-400">
                {activeCourseForDocs.code || activeCourseForDocs.courseCode}
              </span>
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                Course Materials & Resources ({activeCourseForDocs.documents?.length || 0})
              </h3>
            </div>
            <button
              onClick={() => setSelectedCourseForDocs(null)}
              className="text-slate-400 hover:text-slate-600 dark:hover:text-white p-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Quick Actions Header */}
          <div className="mb-4 shrink-0">
            <button
              onClick={() => setIsUploadModalOpen(true)}
              className="w-full py-2.5 rounded-xl bg-purple-600 hover:bg-purple-700 text-white font-bold text-xs flex items-center justify-center gap-2 transition-colors cursor-pointer shadow-md shadow-purple-600/10"
            >
              <PlusCircle className="w-4 h-4" />
              Upload Reference Document
            </button>
          </div>

          {/* Documents List */}
          <div className="flex-1 overflow-y-auto space-y-3 pr-1">
            {(!activeCourseForDocs.documents || activeCourseForDocs.documents.length === 0) ? (
              <div className="p-8 text-center border-2 border-dashed border-slate-200 dark:border-slate-800 rounded-2xl bg-slate-50/50 dark:bg-slate-800/25">
                <FileText className="w-8 h-8 text-slate-400 mx-auto mb-2" />
                <p className="font-bold text-slate-700 dark:text-slate-300">No documents registered yet</p>
                <p className="text-[11px] text-slate-400 mt-1">Upload syllabi guides, textbooks, or worksheet documents.</p>
              </div>
            ) : (
              activeCourseForDocs.documents.map((doc) => (
                <div
                  key={doc.id}
                  className="p-3.5 rounded-xl border border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/30 flex items-start justify-between gap-3 hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors"
                >
                  <div className="flex gap-2.5 min-w-0">
                    <div className="w-8 h-8 rounded-lg bg-blue-50 dark:bg-blue-950/40 text-blue-500 flex items-center justify-center shrink-0 mt-0.5">
                      <FileText className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <p className="font-bold text-slate-800 dark:text-slate-200 truncate">{doc.name}</p>
                      <p className="text-[10px] text-slate-400 mt-0.5 font-mono">
                        {doc.fileSize} • {doc.fileType} • By {doc.uploadedBy}
                      </p>
                      {doc.description && (
                        <p className="text-[10px] text-slate-500 dark:text-slate-400 mt-2 italic bg-white dark:bg-slate-900/40 p-2 rounded-lg border border-slate-100/80 dark:border-slate-800/60 leading-relaxed">
                          {doc.description}
                        </p>
                      )}
                      <p className="text-[9px] text-slate-400 mt-2">
                        Uploaded on {new Date(doc.uploadedAt).toLocaleString()}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      onClick={() => handleDownloadDocument(doc)}
                      className="p-1.5 rounded-lg hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 transition-colors"
                      title="Download file"
                    >
                      <Download className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() => handleDeleteDocument(doc)}
                      className="p-1.5 rounded-lg hover:bg-rose-100 dark:hover:bg-rose-950/40 text-rose-600 dark:text-rose-400 transition-colors"
                      title="Delete document"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>

          {/* Footer controls */}
          <div className="pt-4 border-t border-slate-100 dark:border-slate-800 text-right mt-4 shrink-0">
            <button
              onClick={() => setSelectedCourseForDocs(null)}
              className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 text-slate-700 dark:text-slate-300 font-semibold cursor-pointer"
            >
              Close Catalog View
            </button>
          </div>
        </div>
      </div>
    )}

    {/* Standalone Upload Modal */}
    {selectedCourseForDocs && (
      <UploadDocumentModal
        isOpen={isUploadModalOpen}
        onClose={() => setIsUploadModalOpen(false)}
        preselectedCourseId={selectedCourseForDocs.id}
        onUploaded={() => {
          setCourses(storage.getCourses());
          setRefreshTrigger((prev) => prev + 1);
        }}
      />
    )}
  </div>
);
};
