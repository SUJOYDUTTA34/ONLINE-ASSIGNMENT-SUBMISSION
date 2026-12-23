import React, { useState } from 'react';
import { generateInstitutionalId } from '../../lib/security';
import { useAuth } from '../../context/AuthContext';
import { useNotifications } from '../../context/NotificationContext';
import { storage } from '../../services/storage';
import {
  fetchAccountDeletionRequests,
  reviewAccountDeletionRequest,
  deleteAccountDeletionRequest,
  fetchDeletedAccounts,
  sendFacultyPermissionEmail,
  AccountDeletionRequestRecord,
  DeletedAccountRecord,
} from '../../services/dbSync';
import { User, UserRole } from '../../types';
import { UserAvatar } from '../common/UserAvatar';
import { FacultyInvitePanel } from './FacultyInvitePanel';
import {
  Users,
  UserPlus,
  Search,
  Filter,
  Download,
  Edit,
  Trash2,
  CheckCircle2,
  XCircle,
  X,
  AlertCircle,
  Building2,
  GraduationCap,
  ShieldCheck,
  Phone,
  Mail,
  Lock,
  RefreshCw,
} from 'lucide-react';

interface UserManagementProps {
  isAddModalOpen?: boolean;
  onCloseAddModal?: () => void;
}

export const UserManagement: React.FC<UserManagementProps> = ({
  isAddModalOpen = false,
  onCloseAddModal,
}) => {
  const { user: currentUser } = useAuth();
  const { showToast } = useNotifications();

  const [users, setUsers] = useState<User[]>(() => storage.getUsers(currentUser));
  const [deletingDeletionId, setDeletingDeletionId] = useState<string | null>(null);
  const departments = storage.getDepartments();

  // Search and Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedRole, setSelectedRole] = useState('ALL');
  const [selectedDept, setSelectedDept] = useState('ALL');
  const [selectedStatus, setSelectedStatus] = useState('ALL');

  // Modal State
  const [modalOpen, setModalOpen] = useState(isAddModalOpen);
  const [editingUser, setEditingUser] = useState<User | null>(null);

  // Form Fields
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<UserRole>('student');
  const [departmentId, setDepartmentId] = useState(departments[0]?.id || '');
  const [idNumber, setIdNumber] = useState('');
  const [phone, setPhone] = useState('');
  const [semester, setSemester] = useState(1);
  const [program, setProgram] = useState('');
  const [designation, setDesignation] = useState('');
  const [password, setPassword] = useState('');
  const [status, setStatus] = useState<'active' | 'inactive'>('active');

  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [deletionRequests, setDeletionRequests] = useState<AccountDeletionRequestRecord[]>([]);
  const [deletedAccounts, setDeletedAccounts] = useState<DeletedAccountRecord[]>([]);
  const [showDeletedLedger, setShowDeletedLedger] = useState(false);
  const [syncingUsers, setSyncingUsers] = useState(false);
  const [deletingUserId, setDeletingUserId] = useState<string | null>(null);
  const currentUserRef = React.useRef(currentUser);
  const isSyncingRef = React.useRef(false);

  React.useEffect(() => {
    currentUserRef.current = currentUser;
    setUsers(storage.getUsers(currentUser));
  }, [currentUser]);

  const loadDeletionAdminData = React.useCallback(async (isManual = false, silent = false) => {
    if (isSyncingRef.current && !isManual) return;
    isSyncingRef.current = true;
    if (!silent) setSyncingUsers(true);
    try {
      const syncRes = await storage.syncFromDatabaseDetailed();
      setUsers(storage.getUsers(currentUserRef.current));
      const [reqs, dels] = await Promise.all([
        fetchAccountDeletionRequests(),
        fetchDeletedAccounts(),
      ]);
      setDeletionRequests(reqs);
      setDeletedAccounts(dels);
      if (isManual) {
        if (!syncRes.ok) {
          showToast({
            type: 'error',
            title: 'Database sync failed',
            message: syncRes.error || 'Could not reach the backend server. Please verify the API server is running.',
          });
        } else if (!syncRes.authenticated) {
          showToast({
            type: 'warning',
            title: 'Session expired',
            message: 'Please sign out and sign in again to refresh live directory records.',
          });
        } else {
          const freshUsers = storage.getUsers(currentUserRef.current);
          showToast({
            type: 'success',
            title: 'Directory synced',
            message: `Loaded ${freshUsers.length} user(s) from database.`,
          });
        }
      }
    } finally {
      isSyncingRef.current = false;
      if (!silent) setSyncingUsers(false);
    }
  }, [showToast]);

  React.useEffect(() => {
    void loadDeletionAdminData(false, false);
    const onDbSynced = () => {
      setUsers(storage.getUsers(currentUserRef.current));
    };
    const onFocusOrVisible = () => {
      if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
      if (typeof document === 'undefined' || document.visibilityState === 'visible') {
        void loadDeletionAdminData(false, true);
      }
    };
    window.addEventListener('oass:db-synced', onDbSynced);
    window.addEventListener('focus', onFocusOrVisible);
    document.addEventListener('visibilitychange', onFocusOrVisible);

    // Real-time background directory refresh every 10 seconds while visible
    const intervalId = window.setInterval(onFocusOrVisible, 10000);

    return () => {
      window.removeEventListener('oass:db-synced', onDbSynced);
      window.removeEventListener('focus', onFocusOrVisible);
      document.removeEventListener('visibilitychange', onFocusOrVisible);
      window.clearInterval(intervalId);
    };
  }, [loadDeletionAdminData]);

  const handleReviewDeletion = async (
    reqItem: AccountDeletionRequestRecord,
    decision: 'approved' | 'rejected'
  ) => {
    const res = await reviewAccountDeletionRequest(reqItem.id, decision, {
      id: currentUser?.id,
      name: currentUser?.name || 'Administrator',
    });
    if (res.success) {
      setDeletionRequests((prev) =>
        prev.map((r) => (r.id === reqItem.id ? { ...r, status: decision } : r))
      );
      window.dispatchEvent(new CustomEvent('oass:deletion-requests-updated'));
      showToast({
        type: decision === 'approved' ? 'success' : 'info',
        title: decision === 'approved' ? 'Deletion Request Approved' : 'Deletion Request Declined',
        message: `${reqItem.userName} (${reqItem.userEmail}) has been notified via email and portal alert.`,
      });
    } else {
      showToast({
        type: 'error',
        title: 'Action Failed',
        message: res.error || 'Could not process deletion review.',
      });
    }
  };

  const handleDeleteDeletionRequest = async (reqItem: AccountDeletionRequestRecord) => {
    if (deletingDeletionId) return;
    setDeletingDeletionId(reqItem.id);
    try {
      const res = await deleteAccountDeletionRequest(reqItem.id);
      if (res.success) {
        setDeletionRequests((prev) => prev.filter((r) => r.id !== reqItem.id));
        window.dispatchEvent(new CustomEvent('oass:deletion-requests-updated'));
        showToast({
          type: 'success',
          title: 'Deletion Request Removed',
          message: `Removed request for ${reqItem.userName} (${reqItem.userEmail}).`,
        });
      } else {
        showToast({
          type: 'error',
          title: 'Delete Failed',
          message: res.error || 'Could not delete account deletion request.',
        });
      }
    } finally {
      setDeletingDeletionId(null);
    }
  };


  // React to prop change
  React.useEffect(() => {
    if (isAddModalOpen) {
      resetForm();
      setModalOpen(true);
    }
  }, [isAddModalOpen]);

  const generateIdForRole = (targetRole: UserRole) => {
    const taken = users.flatMap((u) => [u.studentIdNumber || '', u.employeeIdNumber || '']);
    return generateInstitutionalId(targetRole, taken);
  };

  const resetForm = () => {
    setEditingUser(null);
    setName('');
    setEmail('');
    setRole('student');
    setDepartmentId(departments[0]?.id || '');
    setIdNumber(generateIdForRole('student'));
    setPhone('');
    setSemester(1);
    setProgram('');
    setDesignation('');
    setPassword('');
    setStatus('active');
    setFormError(null);
  };

  const handleOpenEdit = (target: User) => {
    setEditingUser(target);
    setName(target.name);
    setEmail(target.email);
    setRole(target.role);
    setDepartmentId(target.departmentId);
    setIdNumber(target.studentIdNumber || target.employeeIdNumber || '');
    setPhone(target.phone || '');
    setSemester(target.semester || 1);
    setProgram(target.program || '');
    setDesignation(target.designation || '');
    setPassword('');
    setStatus(target.status);
    setFormError(null);
    setModalOpen(true);
  };

  const departmentKey = (value: string) => value.trim().toLowerCase().replace(/\s+department$/, '');
  const programDepartment = role === 'faculty' && departments.find(d =>
    [d.name, d.code].some(value => departmentKey(value) === departmentKey(program))
  );

  const selectDepartment = (id: string) => {
    setDepartmentId(id);
    // Keep custom specializations when moving a faculty member.
    if (role === 'faculty' && (!program.trim() || programDepartment || /\bdepartment$/i.test(program.trim()))) {
      setProgram(departments.find(d => d.id === id)?.name || '');
    }
  };

  const handleSaveUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;
    setFormError(null);

    if (!name.trim() || !email.trim()) {
      setFormError('Name and email are required.');
      return;
    }

    setSaving(true);
    try {
      const selectedDeptObj = departments.find(d => d.id === departmentId);
      if (!selectedDeptObj) throw new Error('Choose a department from the directory.');
      const resolvedProgram = program.trim() || selectedDeptObj.name;
      const resolvedDesignation = designation.trim() || (role === 'faculty' ? 'Faculty Member' : role === 'admin' ? 'System Administrator' : undefined);
      const userData: Partial<User> = {
        name: name.trim(),
        email: email.trim().toLowerCase(),
        role,
        departmentId,
        departmentName: selectedDeptObj.name,
        phone: phone.trim(),
        status,
        semester: role === 'student' ? Number(semester) : undefined,
        program: resolvedProgram,
        designation: resolvedDesignation,
        studentIdNumber: role === 'student' ? (idNumber.trim() || generateIdForRole('student')) : undefined,
        employeeIdNumber: role !== 'student' ? (idNumber.trim() || generateIdForRole(role)) : undefined,
      };

      if (password.trim()) {
        userData.password = password.trim();
      }

      const { user: saved, mode } = editingUser
        ? await storage.updateUser(editingUser.id, userData, currentUser || undefined)
        : await storage.createUser({ ...userData, password: password.trim() || 'password123' }, currentUser || undefined);

      setUsers(storage.getUsers(currentUser));
      showToast({
        type: mode === 'mysql' ? 'success' : 'warning',
        title: editingUser ? 'User Updated' : 'User Created',
        message: mode === 'mysql'
          ? `${saved.name} saved in ${saved.departmentName} (${saved.departmentId}).`
          : 'Saved to local server storage only. MySQL is not connected.',
      });

      setModalOpen(false);
      if (onCloseAddModal) onCloseAddModal();
      resetForm();
    } catch (err: any) {
      setUsers(storage.getUsers(currentUser));
      setFormError(err.message || 'Failed to save user.');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteUser = async (id: string, userName: string) => {
    if (deletingUserId) return;
    setDeletingUserId(id);
    const snapshot = users;
    setUsers((prev) => prev.filter((u) => u.id !== id));
    try {
      const serverRes = await storage.deleteUserAsync(id, currentUser || undefined);
      if (serverRes && !serverRes.success && serverRes.error && !/not found/i.test(serverRes.error)) {
        // Restore local state if server explicitly rejected deletion
        storage.syncFromDatabaseDetailed().then(() => {
          setUsers(storage.getUsers(currentUser));
        }).catch(() => setUsers(snapshot));
        showToast({
          type: 'error',
          title: 'Delete Failed',
          message: serverRes.error,
        });
        return;
      }
      const [reqs, dels] = await Promise.all([
        fetchAccountDeletionRequests(),
        fetchDeletedAccounts(),
      ]);
      setDeletionRequests(reqs);
      setDeletedAccounts(dels);
      showToast({
        type: 'success',
        title: 'User Removed',
        message: `Account for ${userName} (${id}) has been removed.`,
      });
    } catch (err: any) {
      setUsers(snapshot);
      showToast({
        type: 'error',
        title: 'Delete Failed',
        message: err?.message || 'Failed to remove user',
      });
    } finally {
      setDeletingUserId(null);
    }
  };

  const handleToggleStatus = async (target: User) => {
    if (saving) return;
    const newStatus = target.status === 'active' ? 'inactive' : 'active';
    setSaving(true);
    try {
      const { mode } = await storage.updateUser(target.id, { status: newStatus }, currentUser || undefined);
      setUsers(storage.getUsers(currentUser));
      if (mode === 'local-store') {
        showToast({ type: 'warning', title: 'Saved locally', message: 'MySQL is not connected.' });
        return;
      }
    } catch (err: any) {
      showToast({ type: 'error', title: 'Status update failed', message: err.message });
      return;
    } finally {
      setSaving(false);
    }
    if (target.role === 'faculty' && target.email) {
      sendFacultyPermissionEmail({
        facultyEmail: target.email,
        facultyName: target.name,
        permissionName: 'Faculty Portal & Course Access',
        decision: newStatus === 'active' ? 'approved' : 'revoked',
        details:
          newStatus === 'active'
            ? 'Your faculty portal privileges and grading permissions have been activated by the Administrator.'
            : 'Your faculty portal access has been temporarily suspended by the Administrator.',
        reviewedByName: currentUser?.name || 'Administrator',
      });
    }
    showToast({
      type: 'info',
      title: 'Status Updated',
      message: `${target.name} marked as ${newStatus}.`,
    });
  };

  const filteredUsers = users.filter((u) => {
    const matchesSearch =
      u.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      u.email.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (u.studentIdNumber && u.studentIdNumber.toLowerCase().includes(searchQuery.toLowerCase())) ||
      (u.employeeIdNumber && u.employeeIdNumber.toLowerCase().includes(searchQuery.toLowerCase()));

    if (!matchesSearch) return false;
    if (selectedRole !== 'ALL' && u.role !== selectedRole) return false;
    if (selectedDept !== 'ALL' && u.departmentId !== selectedDept) return false;
    if (selectedStatus !== 'ALL' && u.status !== selectedStatus) return false;

    return true;
  });

  const handleExportCsv = () => {
    const headers = ['ID', 'Name', 'Email', 'Role', 'Department', 'StudentID', 'EmployeeID', 'Status', 'RegisteredAt'];
    const rows = filteredUsers.map((u) => [
      u.id,
      `"${u.name}"`,
      u.email,
      u.role,
      `"${u.departmentName}"`,
      u.studentIdNumber || '',
      u.employeeIdNumber || '',
      u.status,
      u.createdAt,
    ]);

    const csvContent = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Institutional_Users_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div id="admin-users-view" className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-white">Institutional User Directory</h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Manage student enrollments, faculty profiles, and system administrative permissions
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            id="users-sync-db-btn"
            type="button"
            disabled={syncingUsers}
            onClick={() => loadDeletionAdminData(true)}
            className="px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-60 text-xs font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1.5 shadow-xs cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${syncingUsers ? 'animate-spin' : ''}`} />
            {syncingUsers ? 'Syncing...' : 'Sync DB'}
          </button>
          <button
            onClick={handleExportCsv}
            className="px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1.5 shadow-xs"
          >
            <Download className="w-4 h-4" />
            Export CSV
          </button>
          <button
            id="open-add-user-modal-btn"
            onClick={() => {
              resetForm();
              setModalOpen(true);
            }}
            className="px-4 py-2 rounded-xl bg-purple-600 hover:bg-purple-700 text-white text-xs font-semibold shadow-xs flex items-center gap-2"
          >
            <UserPlus className="w-4 h-4" />
            Add New User
          </button>
        </div>
      </div>

      {/* Pending Student Deletion Requests */}
      {deletionRequests.filter((r) => r.status === 'pending' || r.status === 'approved').length > 0 && (
        <div className="p-4 rounded-2xl bg-amber-50/90 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/70 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-amber-600 dark:text-amber-400" />
              <h2 className="text-xs font-bold uppercase tracking-wider text-amber-900 dark:text-amber-200">
                Account Deletion Requests — Student & Faculty ({deletionRequests.filter((r) => r.status === 'pending').length} Pending)
              </h2>
            </div>
            <button
              type="button"
              onClick={() => loadDeletionAdminData(true)}
              className="text-[11px] font-semibold text-amber-800 dark:text-amber-300 hover:underline cursor-pointer"
            >
              Refresh
            </button>
          </div>

          <div className="space-y-2">
            {deletionRequests
              .filter((r) => r.status === 'pending' || r.status === 'approved')
              .map((reqItem) =>
                reqItem.status === 'approved' ? (
                  <div
                    key={reqItem.id}
                    className="p-3 rounded-xl bg-white dark:bg-slate-900 border border-amber-200/80 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3 text-xs"
                  >
                    <div className="flex flex-wrap items-center gap-3 min-w-0">
                      <span className="font-mono font-bold px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200">
                        {reqItem.studentIdNumber || reqItem.userId || reqItem.id}
                      </span>
                      <span className="font-bold text-slate-900 dark:text-white">
                        {reqItem.userName}
                      </span>
                      <span className="text-slate-500 dark:text-slate-400">
                        {reqItem.userEmail}
                      </span>
                    </div>
                    <button
                      type="button"
                      id={`delete-deletion-req-${reqItem.id}`}
                      onClick={() => handleDeleteDeletionRequest(reqItem)}
                      disabled={deletingDeletionId === reqItem.id}
                      className="px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-rose-50 dark:hover:bg-rose-950/60 text-slate-600 dark:text-slate-300 hover:text-rose-600 dark:hover:text-rose-400 border border-slate-200 dark:border-slate-700 text-[11px] font-semibold flex items-center gap-1 disabled:opacity-50 cursor-pointer shrink-0"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Delete
                    </button>
                  </div>
                ) : (
                  <div
                    key={reqItem.id}
                    className="p-3 rounded-xl bg-white dark:bg-slate-900 border border-amber-200/80 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
                  >
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-bold text-slate-900 dark:text-white">{reqItem.userName}</span>
                        <span
                          className={`text-[10px] font-bold uppercase px-1.5 py-0.5 rounded ${
                            reqItem.userRole === 'faculty'
                              ? 'bg-blue-100 text-blue-700 dark:bg-blue-950 dark:text-blue-300'
                              : 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300'
                          }`}
                        >
                          {reqItem.userRole}
                        </span>
                        <span className="text-slate-500 dark:text-slate-400">{reqItem.userEmail}</span>
                        {reqItem.studentIdNumber && (
                          <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                            {reqItem.studentIdNumber}
                          </span>
                        )}
                        <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300">
                          {reqItem.status}
                        </span>
                      </div>
                      {reqItem.reason && (
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                          Reason: {reqItem.reason}
                        </p>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleReviewDeletion(reqItem, 'approved')}
                        className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-semibold flex items-center gap-1 cursor-pointer"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Accept & Allow Delete
                      </button>
                      <button
                        type="button"
                        onClick={() => handleReviewDeletion(reqItem, 'rejected')}
                        className="px-3 py-1.5 rounded-lg bg-rose-50 dark:bg-rose-950/60 hover:bg-rose-100 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800 text-[11px] font-semibold flex items-center gap-1 cursor-pointer"
                      >
                        <XCircle className="w-3.5 h-3.5" />
                        Decline
                      </button>
                      <button
                        type="button"
                        id={`delete-deletion-req-${reqItem.id}`}
                        onClick={() => handleDeleteDeletionRequest(reqItem)}
                        disabled={deletingDeletionId === reqItem.id}
                        className="px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-rose-50 dark:hover:bg-rose-950/60 text-slate-600 dark:text-slate-300 hover:text-rose-600 dark:hover:text-rose-400 border border-slate-200 dark:border-slate-700 text-[11px] font-semibold flex items-center gap-1 disabled:opacity-50 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        Delete
                      </button>
                    </div>
                  </div>
                )
              )}
          </div>
        </div>
      )}

      {/* Admin 1-Click Teacher / Faculty Invite Codes */}
      <FacultyInvitePanel />

      {/* Deleted Accounts Ledger Toggle */}
      <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-xs overflow-hidden">
        <button
          type="button"
          onClick={() => {
            setShowDeletedLedger(!showDeletedLedger);
            if (!showDeletedLedger) loadDeletionAdminData();
          }}
          className="w-full px-4 py-3 flex items-center justify-between text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800/50 cursor-pointer"
        >
          <span className="flex items-center gap-2">
            <Trash2 className="w-4 h-4 text-rose-500" />
            Deleted Accounts Ledger ({deletedAccounts.length})
          </span>
          <span className="text-[11px] text-blue-600 dark:text-blue-400">
            {showDeletedLedger ? 'Hide' : 'View Deleted Accounts'}
          </span>
        </button>
        {showDeletedLedger && (
          <div className="border-t border-slate-100 dark:border-slate-800 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 dark:bg-slate-800/50 text-slate-500 dark:text-slate-400 uppercase text-[10px] font-bold">
                <tr>
                  <th className="py-2.5 px-4">Name & Email</th>
                  <th className="py-2.5 px-4">Role / ID</th>
                  <th className="py-2.5 px-4">Approved By</th>
                  <th className="py-2.5 px-4">Status</th>
                  <th className="py-2.5 px-4">Deleted At</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {deletedAccounts.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-6 text-center text-slate-400">
                      No deleted accounts recorded yet.
                    </td>
                  </tr>
                ) : (
                  deletedAccounts.map((d) => (
                    <tr key={d.id}>
                      <td className="py-2.5 px-4">
                        <p className="font-semibold text-slate-900 dark:text-white">{d.userName}</p>
                        <p className="text-[11px] text-slate-400">{d.userEmail}</p>
                      </td>
                      <td className="py-2.5 px-4 font-mono text-[11px]">
                        {d.userRole.toUpperCase()} {d.studentIdNumber ? `• ${d.studentIdNumber}` : ''}
                      </td>
                      <td className="py-2.5 px-4 text-slate-600 dark:text-slate-300">
                        {d.approvedBy || 'Administrator'}
                      </td>
                      <td className="py-2.5 px-4">
                        <span className="px-2 py-0.5 rounded-full bg-rose-100 dark:bg-rose-950 text-rose-700 dark:text-rose-300 text-[10px] font-bold uppercase">
                          {d.deletionStatus}
                        </span>
                      </td>
                      <td className="py-2.5 px-4 text-[11px] text-slate-400">
                        {new Date(d.deletedAt).toLocaleString()}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Filter and Search Bar */}
      <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-xs space-y-3">
        <div className="flex flex-col md:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search by name, institutional email, student ID, or employee ID..."
              className="w-full pl-9 pr-4 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-purple-500"
            />
          </div>

          <select
            value={selectedRole}
            onChange={(e) => setSelectedRole(e.target.value)}
            className="px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
          >
            <option value="ALL">All Roles</option>
            <option value="student">Students</option>
            <option value="faculty">Faculty Members</option>
            <option value="admin">Administrators</option>
          </select>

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

          <select
            value={selectedStatus}
            onChange={(e) => setSelectedStatus(e.target.value)}
            className="px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
          >
            <option value="ALL">All Statuses</option>
            <option value="active">Active Accounts</option>
            <option value="inactive">Inactive / Suspended</option>
          </select>
        </div>
      </div>

      {/* Users Table */}
      <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 dark:bg-slate-800/50 text-slate-500 dark:text-slate-400 uppercase tracking-wider text-[10px] font-bold border-b border-slate-100 dark:border-slate-800">
              <tr>
                <th className="py-3.5 px-4">User</th>
                <th className="py-3.5 px-4">Role</th>
                <th className="py-3.5 px-4">Institutional ID</th>
                <th className="py-3.5 px-4">Department & Program</th>
                <th className="py-3.5 px-4">Status</th>
                <th className="py-3.5 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
              {filteredUsers.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-slate-400">
                    No institutional users found matching criteria.
                  </td>
                </tr>
              ) : (
                filteredUsers.map((u) => (
                  <tr
                    key={u.id}
                    className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors"
                  >
                    <td className="py-3.5 px-4">
                      <div className="flex items-center gap-3">
                        <UserAvatar
                          src={u.avatarUrl}
                          name={u.name}
                          size="md"
                        />
                        <div className="min-w-0">
                          <p className="font-semibold text-slate-900 dark:text-white truncate">
                            {u.name}
                          </p>
                          <p className="text-[11px] text-slate-400 truncate">{u.email}</p>
                        </div>
                      </div>
                    </td>

                    <td className="py-3.5 px-4">
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                          u.role === 'admin'
                            ? 'bg-purple-100 dark:bg-purple-950 text-purple-700 dark:text-purple-300'
                            : u.role === 'faculty'
                            ? 'bg-blue-100 dark:bg-blue-950 text-blue-700 dark:text-blue-300'
                            : 'bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300'
                        }`}
                      >
                        {u.role}
                      </span>
                    </td>

                    <td className="py-3.5 px-4 font-mono font-semibold text-slate-700 dark:text-slate-300">
                      {u.studentIdNumber || u.employeeIdNumber || '—'}
                    </td>

                    <td className="py-3.5 px-4">
                      <p className="font-medium text-slate-800 dark:text-slate-200">
                        {u.departmentName}
                        <span className="ml-1 text-[10px] font-mono text-slate-500">{u.departmentId}</span>
                      </p>
                      <p className="text-[10px] text-slate-400">
                        {u.program || (u.semester ? `Semester ${u.semester}` : '')}
                      </p>
                    </td>

                    <td className="py-3.5 px-4">
                      <button
                        disabled={saving}
                        onClick={() => handleToggleStatus(u)}
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold cursor-pointer transition-colors ${
                          u.status === 'active'
                            ? 'bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 hover:bg-rose-100 hover:text-rose-700'
                            : 'bg-rose-100 dark:bg-rose-950 text-rose-700 dark:text-rose-300 hover:bg-emerald-100 hover:text-emerald-700'
                        }`}
                        title="Click to toggle active status"
                      >
                        {u.status.toUpperCase()}
                      </button>
                    </td>

                    <td className="py-3.5 px-4 text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          onClick={() => handleOpenEdit(u)}
                          className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 dark:text-slate-400"
                          title="Edit User"
                        >
                          <Edit className="w-3.5 h-3.5" />
                        </button>
                        {u.role !== 'admin' && u.id !== currentUser?.id && (
                          <button
                            type="button"
                            disabled={deletingUserId === u.id}
                            onClick={() => void handleDeleteUser(u.id, u.name)}
                            className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-rose-50 dark:hover:bg-rose-950/40 text-rose-500 cursor-pointer disabled:opacity-50"
                            title="Delete User (1-Click)"
                          >
                            <Trash2 className={`w-3.5 h-3.5 ${deletingUserId === u.id ? 'animate-pulse' : ''}`} />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add / Edit User Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-xs overflow-y-auto">
          <div className="relative w-full max-w-lg rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl p-6 text-xs my-8">
            <div className="flex items-center justify-between pb-4 border-b border-slate-100 dark:border-slate-800 mb-4">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-purple-100 dark:bg-purple-950 text-purple-600 flex items-center justify-center font-bold">
                  <Users className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                    {editingUser ? 'Edit User Profile' : 'Provision Institutional User'}
                  </h3>
                  <p className="text-[10px] text-slate-400">
                    Administrator User Management Suite
                  </p>
                </div>
              </div>
              <button
                disabled={saving}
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
              <div className="mb-4 p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 text-rose-700 dark:text-rose-300 flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{formError}</span>
              </div>
            )}

            <form onSubmit={handleSaveUser} className="space-y-3.5 max-h-[70vh] overflow-y-auto pr-1">
              <fieldset disabled={saving} className="space-y-3.5">
              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Institutional Role *
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {(['student', 'faculty', 'admin'] as UserRole[]).map((r) => (
                    <button
                      key={r}
                      type="button"
                      onClick={() => {
                        setRole(r);
                        if (!editingUser) {
                          setIdNumber(generateIdForRole(r));
                        }
                      }}
                      className={`py-2 px-3 rounded-xl border text-xs font-semibold capitalize transition-all ${
                        role === r
                          ? 'border-purple-600 bg-purple-50 dark:bg-purple-950/40 text-purple-700 dark:text-purple-300 ring-2 ring-purple-600/20'
                          : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      {r}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Full Name *
                  </label>
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g. Maya Lin"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                    required
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    ID Number *
                  </label>
                  <input
                    type="text"
                    value={idNumber}
                    onChange={(e) => setIdNumber(e.target.value)}
                    placeholder={role === 'student' ? 'CS-2024-088' : 'FAC-302'}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                    required
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Email Address *
                  </label>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="name@gmail.com"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                    required
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Phone Number (India)
                  </label>
                  <input
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+91 98765 43210"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Department *
                  </label>
                  <select
                    value={departmentId}
                    required
                    aria-label="Department"
                    onChange={(e) => selectDepartment(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                  >
                    {!departments.some(d => d.id === departmentId) && <option value="">Select a department</option>}
                    {departments.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.name} ({d.code})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Account Status
                  </label>
                  <select
                    value={status}
                    onChange={(e) => setStatus(e.target.value as any)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                  >
                    <option value="active">Active</option>
                    <option value="inactive">Inactive / Suspended</option>
                  </select>
                </div>
              </div>

              {role === 'student' ? (
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      Current Semester
                    </label>
                    <select
                      value={semester}
                      onChange={(e) => setSemester(Number(e.target.value))}
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                    >
                      {[1, 2, 3, 4, 5, 6, 7, 8].map((s) => (
                        <option key={s} value={s}>
                          Semester {s}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      Degree Program
                    </label>
                    <input
                      type="text"
                      value={program}
                      onChange={(e) => setProgram(e.target.value)}
                      placeholder="e.g. B.S. Software Engineering"
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                    />
                  </div>
                </div>
              ) : (
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Program / Specialization
                  </label>
                  <input
                    type="text"
                    value={program}
                    onChange={(e) => setProgram(e.target.value)}
                    placeholder="e.g. Artificial Intelligence / Networks"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                  />
                  {role === 'faculty' && (
                    <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                      Choose Department above to change the faculty assignment. Program is a separate field.
                      {programDepartment && programDepartment.id !== departmentId && (
                        <button type="button" className="ml-1 font-semibold text-purple-600 dark:text-purple-300 underline"
                          onClick={() => selectDepartment(programDepartment.id)}>
                          Assign to {programDepartment.name}
                        </button>
                      )}
                    </p>
                  )}
                </div>
              )}

              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  {editingUser ? 'Reset Password (leave empty to keep current)' : 'Initial Password'}
                </label>
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={editingUser ? '••••••••' : 'Default: password123'}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                />
              </div>

              <div className="pt-4 border-t border-slate-100 dark:border-slate-800 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => {
                    setModalOpen(false);
                    if (onCloseAddModal) onCloseAddModal();
                  }}
                  className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 font-medium"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2.5 rounded-xl bg-purple-600 hover:bg-purple-700 text-white font-semibold shadow-xs flex items-center gap-2"
                >
                  {saving ? 'Saving…' : editingUser ? 'Update Profile' : 'Create User'}
                  <CheckCircle2 className="w-4 h-4" />
                </button>
              </div>
              </fieldset>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
