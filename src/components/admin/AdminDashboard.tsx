import React, { useState, useEffect, useCallback } from 'react';
import { motion } from 'motion/react';
import { useAuth } from '../../context/AuthContext';
import { useNotifications } from '../../context/NotificationContext';
import { storage } from '../../services/storage';
import { PullToRefresh } from '../common/PullToRefresh';
import {
  fetchAccountDeletionRequests,
  fetchLoginSessions,
  fetchVisitorLogsFromServer,
  AccountDeletionRequestRecord,
  LoginSessionRecord,
  VisitorLogRecord,
} from '../../services/dbSync';
import { VisitorCompactTable } from './VisitorLogsView';
import { FacultyInvitePanel } from './FacultyInvitePanel';
import {
  Users,
  UserPlus,
  BookOpen,
  Building2,
  FileText,
  UploadCloud,
  CheckCircle2,
  Clock,
  ScrollText,
  PlusCircle,
  RefreshCw,
  Shield,
  AlertCircle,
  ChevronRight,
  Globe,
  Sparkles,
  FileSpreadsheet,
} from 'lucide-react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
} from 'recharts';

interface AdminDashboardProps {
  onNavigateTab: (tab: string) => void;
  onOpenAddUser: () => void;
  onOpenAddCourse: () => void;
}

export const AdminDashboard: React.FC<AdminDashboardProps> = ({
  onNavigateTab,
  onOpenAddUser,
  onOpenAddCourse,
}) => {
  const { user } = useAuth();
  const { showToast } = useNotifications();
  const [syncing, setSyncing] = useState(false);
  const [pendingDeletions, setPendingDeletions] = useState<AccountDeletionRequestRecord[]>([]);
  const [loginSessions, setLoginSessions] = useState<LoginSessionRecord[]>([]);
  const [visitorLogs, setVisitorLogs] = useState<VisitorLogRecord[]>([]);
  const [, setRefreshTick] = useState(0);

  const loadLiveAdminFeeds = useCallback(async (isManual = false, silent = false) => {
    if (!silent) setSyncing(true);
    try {
      const syncRes = await storage.syncFromDatabaseDetailed();
      const [reqs, sessions, visRes] = await Promise.all([
        fetchAccountDeletionRequests(),
        fetchLoginSessions(),
        fetchVisitorLogsFromServer(),
      ]);
      setPendingDeletions(reqs.filter((r) => r.status === 'pending'));
      setLoginSessions(sessions.slice(0, 8));
      if (visRes.success) {
        setVisitorLogs(visRes.visitors);
      }
      setRefreshTick((t) => t + 1);

      if (isManual) {
        if (!syncRes.ok) {
          showToast({
            type: 'error',
            title: 'Sync DB Failed',
            message: syncRes.error || 'Could not reach the backend server. Please verify the server is running.',
          });
        } else if (!syncRes.authenticated) {
          showToast({
            type: 'warning',
            title: 'Session Verification Required',
            message: 'Your server auth token is missing or expired. Please Sign Out and Sign In again to sync live DB records.',
          });
        } else {
          showToast({
            type: 'success',
            title: 'Database Synced',
            message: `Loaded ${syncRes.assignmentsCount} assignment(s) and ${syncRes.submissionsCount} submission(s) (${syncRes.mode || 'mysql'}).`,
          });
        }
      }
    } finally {
      if (!silent) setSyncing(false);
    }
  }, [showToast]);

  useEffect(() => {
    void loadLiveAdminFeeds(false, false);
    const onSynced = () => setRefreshTick((t) => t + 1);
    const onDeletionUpdate = () => {
      void fetchAccountDeletionRequests().then((reqs) =>
        setPendingDeletions(reqs.filter((r) => r.status === 'pending'))
      );
    };
    const onFocusOrVisible = () => {
      if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
      if (typeof document === 'undefined' || document.visibilityState === 'visible') {
        void loadLiveAdminFeeds(false, true);
      }
    };
    window.addEventListener('oass:db-synced', onSynced);
    window.addEventListener('oass:submissions-updated', onSynced);
    window.addEventListener('oass:deletion-requests-updated', onDeletionUpdate);
    window.addEventListener('focus', onFocusOrVisible);
    document.addEventListener('visibilitychange', onFocusOrVisible);

    // Real-time background refresh every 12 seconds while visible
    const intervalId = window.setInterval(onFocusOrVisible, 12000);

    return () => {
      window.removeEventListener('oass:db-synced', onSynced);
      window.removeEventListener('oass:submissions-updated', onSynced);
      window.removeEventListener('oass:deletion-requests-updated', onDeletionUpdate);
      window.removeEventListener('focus', onFocusOrVisible);
      document.removeEventListener('visibilitychange', onFocusOrVisible);
      window.clearInterval(intervalId);
    };
  }, [loadLiveAdminFeeds]);

  if (!user) return null;

  const stats = storage.getSystemStats();
  const users = storage.getUsers(user);
  const departments = storage.getDepartments();
  const courses = storage.getCourses();
  const assignments = storage.getAssignments(user);
  const auditLogs = storage.getAuditLogs(user).slice(0, 6);

  const adminCount = users.filter((u) => u.role === 'admin').length;
  const roleData = [
    { name: 'Students', value: stats.totalStudents, color: '#10b981' },
    { name: 'Faculty', value: stats.totalFaculty, color: '#3b82f6' },
    { name: 'Admins', value: adminCount, color: '#8b5cf6' },
  ].filter((d) => d.value > 0);

  const departmentChartData = departments.map((dept) => {
    const deptCourses = courses.filter((c) => c.departmentId === dept.id);
    const deptCourseIds = new Set(deptCourses.map((c) => c.id));
    const deptAssignments = assignments.filter((a) => deptCourseIds.has(a.courseId));
    return {
      code: dept.code,
      Courses: deptCourses.length,
      Assignments: deptAssignments.length,
    };
  });

  const kpiCards = [
    {
      label: 'Total Students',
      value: stats.totalStudents,
      sub: 'Registered accounts',
      icon: Users,
      iconColor: 'text-emerald-500',
      textColor: 'text-emerald-600 dark:text-emerald-400',
      onClick: () => onNavigateTab('users'),
    },
    {
      label: 'Faculty Members',
      value: stats.totalFaculty,
      sub: 'Active instructors',
      icon: Shield,
      iconColor: 'text-blue-500',
      textColor: 'text-blue-600 dark:text-blue-400',
      onClick: () => onNavigateTab('users'),
    },
    {
      label: 'Active Courses',
      value: stats.totalCourses,
      sub: `${stats.totalDepartments || departments.length} departments`,
      icon: BookOpen,
      iconColor: 'text-indigo-500',
      textColor: 'text-indigo-600 dark:text-indigo-400',
      onClick: () => onNavigateTab('courses'),
    },
    {
      label: 'Assignments',
      value: stats.totalAssignments,
      sub: 'Published & draft',
      icon: FileText,
      iconColor: 'text-purple-500',
      textColor: 'text-purple-600 dark:text-purple-400',
      onClick: () => onNavigateTab('assignments-admin'),
    },
    {
      label: 'Submissions',
      value: stats.totalSubmissions,
      sub: `${stats.gradedSubmissions} graded`,
      icon: UploadCloud,
      iconColor: 'text-cyan-500',
      textColor: 'text-cyan-600 dark:text-cyan-400',
      onClick: () => onNavigateTab('submissions-admin'),
    },
    {
      label: 'Pending Reviews',
      value: stats.pendingReviews,
      sub: 'Awaiting grading',
      icon: Clock,
      iconColor: 'text-amber-500',
      textColor: 'text-amber-600 dark:text-amber-400',
      onClick: () => onNavigateTab('submissions-admin'),
    },
  ];

  return (
    <PullToRefresh onRefresh={() => loadLiveAdminFeeds(true)}>
    <div id="admin-dashboard" className="space-y-6">
      {/* Admin Hero Banner */}
      <motion.div
        initial={{ opacity: 0, y: 15 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35, ease: 'easeOut' }}
        className="p-6 rounded-2xl bg-gradient-to-r from-slate-900 via-purple-950 to-indigo-950 text-white shadow-lg relative overflow-hidden"
      >
        <div className="absolute right-0 top-0 w-80 h-80 bg-purple-500/10 rounded-full blur-3xl pointer-events-none" />
        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-purple-500/20 text-purple-200 text-xs font-semibold mb-3 border border-purple-400/20">
              <Sparkles className="w-3.5 h-3.5 text-amber-300" />
              System Administration • Academic Year 2026–2027
            </div>
            <h1 className="text-2xl sm:text-3xl font-black tracking-tight">
              Welcome, {user.name}
            </h1>
            <div className="flex flex-wrap items-center gap-3 text-xs text-slate-300 mt-2 font-medium">
              <span>
                Admin ID:{' '}
                <strong className="font-mono text-white">{user.employeeIdNumber || 'ADM-001'}</strong>
              </span>
              <span>•</span>
              <span>{user.email}</span>
              <span>•</span>
              <span>{departments.length} Departments Managed</span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <motion.button
              whileHover={{ scale: 1.03 }}
              whileTap={{ scale: 0.97 }}
              onClick={onOpenAddUser}
              className="px-4 py-2.5 rounded-xl bg-purple-600 hover:bg-purple-500 text-xs font-semibold text-white shadow-md shadow-purple-600/30 flex items-center gap-2 transition-all cursor-pointer"
            >
              <UserPlus className="w-4 h-4" />
              Add User
            </motion.button>
            <motion.button
              whileHover={{ scale: 1.03 }}
              whileTap={{ scale: 0.97 }}
              onClick={onOpenAddCourse}
              className="px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 border border-white/20 text-xs font-semibold text-white transition-all backdrop-blur-xs flex items-center gap-2 cursor-pointer"
            >
              <PlusCircle className="w-4 h-4" />
              Add Course
            </motion.button>
            <motion.button
              id="admin-sync-db-btn"
              whileHover={{ scale: 1.03 }}
              whileTap={{ scale: 0.97 }}
              onClick={() => void loadLiveAdminFeeds(true)}
              disabled={syncing}
              className="px-3.5 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 border border-white/20 text-xs font-semibold text-white transition-all backdrop-blur-xs flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} />
              {syncing ? 'Syncing...' : 'Sync DB'}
            </motion.button>
          </div>
        </div>
      </motion.div>

      {/* Pending Student Deletion Requests Alert */}
      {pendingDeletions.length > 0 && (
        <div className="p-4 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/70 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start sm:items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-amber-100 dark:bg-amber-900/60 text-amber-700 dark:text-amber-300 flex items-center justify-center shrink-0">
              <AlertCircle className="w-5 h-5" />
            </div>
            <div>
              <p className="text-xs font-bold text-amber-900 dark:text-amber-200">
                {pendingDeletions.length} Account Deletion Request{pendingDeletions.length > 1 ? 's' : ''} (Student / Faculty) Awaiting Approval
              </p>
              <p className="text-[11px] text-amber-700 dark:text-amber-400">
                Review and Accept or Decline deletion requests in User Directory.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onNavigateTab('users')}
            className="px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold flex items-center gap-1.5 self-start sm:self-auto cursor-pointer"
          >
            Review Requests <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* KPI Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4">
        {kpiCards.map((stat, i) => {
          const StatIcon = stat.icon;
          return (
            <motion.div
              key={stat.label}
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.25, delay: 0.04 * i }}
              whileHover={{ y: -3, transition: { duration: 0.15 } }}
              onClick={stat.onClick}
              className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-xs hover:shadow-md transition-all cursor-pointer"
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

      {/* Analytics Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-xs">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                Department Courses & Assignments
              </h2>
              <p className="text-xs text-slate-400">
                Live breakdown across academic departments
              </p>
            </div>
            <button
              onClick={() => onNavigateTab('departments')}
              className="text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline flex items-center gap-1 cursor-pointer"
            >
              Departments <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="h-56 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={departmentChartData} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" opacity={0.15} />
                <XAxis dataKey="code" tick={{ fontSize: 11, fill: '#94a3b8' }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#94a3b8' }} />
                <Tooltip />
                <Bar dataKey="Courses" fill="#6366f1" radius={[6, 6, 0, 0]} />
                <Bar dataKey="Assignments" fill="#10b981" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-xs flex flex-col justify-between">
          <div>
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">User Distribution</h2>
            <p className="text-xs text-slate-400">Students, Faculty & Administrators</p>
          </div>
          <div className="h-44 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={roleData}
                  dataKey="value"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  outerRadius={60}
                  innerRadius={38}
                  paddingAngle={4}
                >
                  {roleData.map((entry, idx) => (
                    <Cell key={idx} fill={entry.color} />
                  ))}
                </Pie>
                <Tooltip />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <div className="grid grid-cols-3 gap-2 pt-2 border-t border-slate-100 dark:border-slate-800 text-center text-xs">
            <div className="p-2 rounded-xl bg-emerald-50 dark:bg-emerald-950/40">
              <span className="text-[10px] text-slate-500 dark:text-slate-400 block">Students</span>
              <span className="font-bold text-emerald-600 dark:text-emerald-400">{stats.totalStudents}</span>
            </div>
            <div className="p-2 rounded-xl bg-blue-50 dark:bg-blue-950/40">
              <span className="text-[10px] text-slate-500 dark:text-slate-400 block">Faculty</span>
              <span className="font-bold text-blue-600 dark:text-blue-400">{stats.totalFaculty}</span>
            </div>
            <div className="p-2 rounded-xl bg-purple-50 dark:bg-purple-950/40">
              <span className="text-[10px] text-slate-500 dark:text-slate-400 block">Admins</span>
              <span className="font-bold text-purple-600 dark:text-purple-400">{adminCount}</span>
            </div>
          </div>
        </div>
      </div>

      {/* Quick Admin Actions */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4">
        {[
          { label: 'Users', desc: 'Add, delete & approve users', icon: Users, tab: 'users' },
          { label: 'Courses', desc: 'Manage courses & faculty', icon: BookOpen, tab: 'courses' },
          { label: 'Reports', desc: 'View institutional analytics', icon: FileSpreadsheet, tab: 'reports' },
          { label: 'Departments', desc: 'Manage academic units', icon: Building2, tab: 'departments' },
        ].map((item) => (
          <button
            key={item.tab}
            type="button"
            onClick={() => onNavigateTab(item.tab)}
            className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 hover:border-purple-400 dark:hover:border-purple-600 text-left transition-all shadow-xs cursor-pointer group"
          >
            <item.icon className="w-5 h-5 text-purple-600 dark:text-purple-400 mb-2 group-hover:scale-110 transition-transform" />
            <p className="text-xs font-bold text-slate-900 dark:text-white">{item.label}</p>
            <p className="text-[11px] text-slate-400 mt-0.5">{item.desc}</p>
          </button>
        ))}
      </div>

      {/* Admin 1-Click Teacher / Faculty Invite Code Generator */}
      <FacultyInvitePanel />

      {/* Live Login Sessions (IP & Login/Logout Time) + Audit Logs */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Login & IP Sessions */}
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-xs overflow-hidden">
          <div className="p-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Globe className="w-4 h-4 text-blue-600 dark:text-blue-400" />
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                Recent Login & IP Sessions
              </h2>
            </div>
            <button
              type="button"
              onClick={() => void loadLiveAdminFeeds(true)}
              className="text-xs text-blue-600 dark:text-blue-400 font-semibold hover:underline cursor-pointer"
            >
              Refresh
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 dark:bg-slate-800/50 text-slate-500 dark:text-slate-400 uppercase text-[10px] font-bold">
                <tr>
                  <th className="py-2.5 px-4">User</th>
                  <th className="py-2.5 px-4">IP / Location</th>
                  <th className="py-2.5 px-4">Status</th>
                  <th className="py-2.5 px-4 text-right">Login Time</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {loginSessions.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="py-8 text-center text-slate-400">
                      No login sessions recorded yet.
                    </td>
                  </tr>
                ) : (
                  loginSessions.map((s) => (
                    <tr key={s.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                      <td className="py-2.5 px-4">
                        <p className="font-semibold text-slate-900 dark:text-white">{s.user_name}</p>
                        <p className="text-[10px] text-slate-400 uppercase">{s.user_role}</p>
                      </td>
                      <td className="py-2.5 px-4">
                        <p className="font-mono text-[11px] text-blue-600 dark:text-blue-400">{s.ip_address}</p>
                        <p className="text-[10px] text-slate-400">{s.location || 'Unknown'}</p>
                      </td>
                      <td className="py-2.5 px-4">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                            s.session_status === 'active'
                              ? 'bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300'
                              : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400'
                          }`}
                        >
                          {s.session_status === 'active' ? 'Active' : 'Logged Out'}
                        </span>
                      </td>
                      <td className="py-2.5 px-4 text-right text-[11px] text-slate-500 dark:text-slate-400">
                        {new Date(s.login_at).toLocaleString()}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Recent Security Audit Logs */}
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-xs overflow-hidden">
          <div className="p-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <ScrollText className="w-4 h-4 text-purple-600 dark:text-purple-400" />
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                Recent Audit Logs
              </h2>
            </div>
            <button
              type="button"
              onClick={() => onNavigateTab('audit-logs')}
              className="text-xs text-purple-600 dark:text-purple-400 font-semibold hover:underline flex items-center gap-1 cursor-pointer"
            >
              View All <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {auditLogs.length === 0 ? (
              <div className="py-8 text-center text-xs text-slate-400">
                No audit events recorded yet.
              </div>
            ) : (
              auditLogs.map((log) => (
                <div key={log.id} className="p-3.5 flex items-start justify-between gap-3 text-xs">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                      <span className="font-mono font-semibold text-purple-600 dark:text-purple-400 text-[11px]">
                        {log.action}
                      </span>
                    </div>
                    <p className="text-slate-600 dark:text-slate-300 mt-1 line-clamp-1">{log.details}</p>
                    <p className="text-[10px] text-slate-400 mt-0.5">
                      {log.userName} ({log.userRole}) • {log.ipAddress}
                    </p>
                  </div>
                  <span className="text-[10px] text-slate-400 shrink-0">
                    {new Date(log.timestamp).toLocaleTimeString()}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Live Website Visitors Compact Table (All Visitors: Guest, Student, Faculty, Admin) */}
      <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-xs overflow-hidden">
        <div className="p-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Globe className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">
              Live Website Visitors (IP, Coordinates, Maps, Browser &amp; Duration)
            </h2>
          </div>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => void loadLiveAdminFeeds(true)}
              className="text-xs text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200 font-semibold cursor-pointer"
            >
              Refresh
            </button>
            <button
              type="button"
              onClick={() => onNavigateTab('visitor-logs')}
              className="text-xs text-blue-600 dark:text-blue-400 font-semibold hover:underline flex items-center gap-1 cursor-pointer"
            >
              View All <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
        <VisitorCompactTable visitors={visitorLogs} maxRows={8} />
      </div>
    </div>
    </PullToRefresh>
  );
};
