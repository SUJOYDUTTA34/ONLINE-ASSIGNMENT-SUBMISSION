import React, { useState, useEffect, useCallback } from 'react';
import { motion } from 'motion/react';
import { useAuth } from '../../context/AuthContext';
import { useNotifications } from '../../context/NotificationContext';
import { storage } from '../../services/storage';
import { PullToRefresh } from '../common/PullToRefresh';
import { DuskScrollStage } from '../common/DuskScrollStage';
import { ShinyButton } from '@/components/ui/shiny-button';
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
  const [syncSuccess, setSyncSuccess] = useState(false);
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
          setSyncSuccess(true);
          window.setTimeout(() => setSyncSuccess(false), 1800);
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
    { name: 'Students', value: stats.totalStudents, color: '#874FFF' },
    { name: 'Faculty', value: stats.totalFaculty, color: '#5427B4' },
    { name: 'Admins', value: adminCount, color: '#D9480F' },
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
      iconColor: 'text-[#5427B4] dark:text-[#C4B5FD]',
      textColor: 'text-[#5427B4] dark:text-[#C4B5FD]',
      onClick: () => onNavigateTab('users'),
    },
    {
      label: 'Active Courses',
      value: stats.totalCourses,
      sub: `${stats.totalDepartments || departments.length} departments`,
      icon: BookOpen,
      iconColor: 'text-[#874FFF]',
      textColor: 'text-[#5427B4] dark:text-[#C4B5FD]',
      onClick: () => onNavigateTab('courses'),
    },
    {
      label: 'Assignments',
      value: stats.totalAssignments,
      sub: 'Published & draft',
      icon: FileText,
      iconColor: 'text-[#874FFF]',
      textColor: 'text-[#1B133A] dark:text-[#F8F5FF]',
      onClick: () => onNavigateTab('assignments-admin'),
    },
    {
      label: 'Submissions',
      value: stats.totalSubmissions,
      sub: `${stats.gradedSubmissions} graded`,
      icon: UploadCloud,
      iconColor: 'text-[#5427B4] dark:text-[#C4B5FD]',
      textColor: 'text-[#1B133A] dark:text-[#F8F5FF]',
      onClick: () => onNavigateTab('submissions-admin'),
    },
    {
      label: 'Pending Reviews',
      value: stats.pendingReviews,
      sub: 'Awaiting grading',
      icon: Clock,
      iconColor: 'text-[#D9480F]',
      textColor: 'text-[#D9480F] dark:text-[#FDBA74]',
      onClick: () => onNavigateTab('submissions-admin'),
    },
  ];

  return (
    <PullToRefresh onRefresh={() => loadLiveAdminFeeds(true)}>
    <DuskScrollStage
      id="admin-dashboard"
      eyebrow="System Administration · Academic Year 2026–2027"
      headline="Admin Console"
      subtitle={`Welcome, ${user.name} · ${departments.length} Departments Managed`}
      meta={
        <>
          <span>
            Admin ID:{' '}
            <strong className="font-mono text-[#F8F5FF]">{user.employeeIdNumber || 'ADM-001'}</strong>
          </span>
          <span>·</span>
          <span>{user.email}</span>
        </>
      }
      horizonTitle="Institutional Operations · Night to Day"
      horizonSubtitle="Directory metrics, visitor telemetry, and database audit streams."
      hero3D={{
        title: 'System Telemetry 3D',
        subtitle: 'Directory & Audit Matrix',
        badgeLabel: pendingDeletions.length > 0 ? `${pendingDeletions.length} Requests` : 'Healthy',
        primaryMetricLabel: 'Total Submissions',
        primaryMetricValue: stats.totalSubmissions,
        secondaryMetricLabel: 'Courses',
        secondaryMetricValue: stats.totalCourses,
        footerLeft: `${stats.totalStudents} Students · ${stats.totalFaculty} Faculty`,
        onCardAction: () => void loadLiveAdminFeeds(true),
      }}
      actions={
        <>
          <ShinyButton
            variant="cta"
            size="md"
            onClick={onOpenAddUser}
            icon={<UserPlus className="w-4 h-4" />}
          >
            Add User
          </ShinyButton>
          <ShinyButton
            variant="primary"
            size="md"
            onClick={onOpenAddCourse}
            icon={<PlusCircle className="w-4 h-4" />}
          >
            Add Course
          </ShinyButton>
          <ShinyButton
            id="admin-sync-db-btn"
            variant="outline"
            size="md"
            isLoading={syncing}
            isSuccess={syncSuccess}
            successText="Synced"
            onClick={() => void loadLiveAdminFeeds(true)}
            icon={<RefreshCw className={`w-4 h-4 ${syncing ? 'animate-spin' : ''}`} />}
            className="bg-white/10 hover:bg-white/20 text-[#F8F5FF] border-[#874FFF]/50 hover:border-[#F8F5FF]/70"
          >
            {syncing ? 'Syncing...' : 'Sync DB'}
          </ShinyButton>
        </>
      }
    >
      {/* Pending Student Deletion Requests Alert */}
      {pendingDeletions.length > 0 && (
        <div className="p-4 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/70 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start sm:items-center gap-4">
            <div className="w-10 h-10 rounded-xl bg-amber-100 dark:bg-amber-900/60 text-amber-700 dark:text-amber-300 flex items-center justify-center shrink-0">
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
          <ShinyButton
            type="button"
            variant="cta"
            size="sm"
            onClick={() => onNavigateTab('users')}
            icon={<ChevronRight className="w-3.5 h-3.5 rtl:rotate-180" />}
            iconPosition="right"
          >
            Review Requests
          </ShinyButton>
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
              className="p-4 rounded-2xl bg-white dark:bg-[#130E2E] border border-[#5427B4]/20 dark:border-[#874FFF]/30 shadow-xs hover:shadow-md transition-all cursor-pointer"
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

      {/* Analytics Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 p-6 rounded-2xl bg-white dark:bg-[#130E2E] border border-[#5427B4]/20 dark:border-[#874FFF]/30 shadow-xs">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="font-display text-sm font-bold text-[#1B133A] dark:text-[#F8F5FF]">
                Department Courses & Assignments
              </h2>
              <p className="text-xs text-[#4C3F78] dark:text-[#B8A9E8]">
                Live breakdown across academic departments
              </p>
            </div>
            <button
              onClick={() => onNavigateTab('departments')}
              className="text-xs font-semibold text-[#5427B4] dark:text-[#FDBA74] hover:underline flex items-center gap-1 cursor-pointer"
            >
              Departments <ChevronRight className="w-3.5 h-3.5 rtl:rotate-180" />
            </button>
          </div>
          <div className="h-56 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={departmentChartData} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" opacity={0.15} />
                <XAxis dataKey="code" tick={{ fontSize: 11, fill: '#94a3b8' }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#94a3b8' }} />
                <Tooltip />
                <Bar dataKey="Courses" fill="#5427B4" radius={[6, 6, 0, 0]} />
                <Bar dataKey="Assignments" fill="#D9480F" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="p-6 rounded-2xl bg-white dark:bg-[#130E2E] border border-[#5427B4]/20 dark:border-[#874FFF]/30 shadow-xs flex flex-col justify-between">
          <div>
            <h2 className="font-display text-sm font-bold text-[#1B133A] dark:text-[#F8F5FF]">User Distribution</h2>
            <p className="text-xs text-[#4C3F78] dark:text-[#B8A9E8]">Students, Faculty & Administrators</p>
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
          <div className="grid grid-cols-3 gap-2 pt-2 border-t border-[#5427B4]/15 dark:border-[#874FFF]/20 text-center text-xs">
            <div className="p-2 rounded-xl bg-[#ECE6FF] dark:bg-[#241054]/60">
              <span className="text-[10px] text-[#4C3F78] dark:text-[#B8A9E8] block">Students</span>
              <span className="font-bold text-[#874FFF]">{stats.totalStudents}</span>
            </div>
            <div className="p-2 rounded-xl bg-[#ECE6FF] dark:bg-[#241054]/60">
              <span className="text-[10px] text-[#4C3F78] dark:text-[#B8A9E8] block">Faculty</span>
              <span className="font-bold text-[#5427B4] dark:text-[#C4B5FD]">{stats.totalFaculty}</span>
            </div>
            <div className="p-2 rounded-xl bg-orange-50 dark:bg-orange-950/40">
              <span className="text-[10px] text-[#4C3F78] dark:text-[#B8A9E8] block">Admins</span>
              <span className="font-bold text-[#D9480F] dark:text-[#FDBA74]">{adminCount}</span>
            </div>
          </div>
        </div>
      </div>

      {/* Quick Admin Actions */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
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
            className="p-4 rounded-2xl bg-white dark:bg-[#130E2E] border border-[#5427B4]/20 dark:border-[#874FFF]/30 hover:border-[#874FFF] text-start transition-all shadow-xs cursor-pointer group hover:-translate-y-0.5"
          >
            <item.icon className="w-5 h-5 text-[#5427B4] dark:text-[#C4B5FD] mb-2 group-hover:scale-110 transition-transform" />
            <p className="font-display text-xs font-bold text-[#1B133A] dark:text-[#F8F5FF]">{item.label}</p>
            <p className="text-[11px] text-[#4C3F78] dark:text-[#B8A9E8] mt-1">{item.desc}</p>
          </button>
        ))}
      </div>

      {/* Admin 1-Click Teacher / Faculty Invite Code Generator */}
      <FacultyInvitePanel />

      {/* Live Login Sessions (IP & Login/Logout Time) + Audit Logs */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Login & IP Sessions */}
        <div className="rounded-2xl bg-white dark:bg-[#130E2E] border border-[#5427B4]/20 dark:border-[#874FFF]/30 shadow-xs overflow-hidden">
          <div className="p-4 border-b border-[#5427B4]/15 dark:border-[#874FFF]/20 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Globe className="w-4 h-4 text-[#5427B4] dark:text-[#C4B5FD]" />
              <h2 className="font-display text-sm font-bold text-[#1B133A] dark:text-[#F8F5FF]">
                Recent Login & IP Sessions
              </h2>
            </div>
            <button
              type="button"
              onClick={() => void loadLiveAdminFeeds(true)}
              className="text-xs text-[#5427B4] dark:text-[#FDBA74] font-semibold hover:underline cursor-pointer"
            >
              Refresh
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-start text-xs">
              <thead className="bg-[#F8F5FF] dark:bg-[#1B123F] text-[#4C3F78] dark:text-[#C4B5FD] uppercase text-[10px] font-bold">
                <tr>
                  <th className="py-2 px-4">User</th>
                  <th className="py-2 px-4">IP / Location</th>
                  <th className="py-2 px-4">Status</th>
                  <th className="py-2 px-4 text-end">Login Time</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#5427B4]/10 dark:divide-[#874FFF]/15">
                {loginSessions.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="py-8 text-center text-[#4C3F78] dark:text-[#B8A9E8]">
                      No login sessions recorded yet.
                    </td>
                  </tr>
                ) : (
                  loginSessions.map((s) => (
                    <tr key={s.id} className="hover:bg-[#F8F5FF]/70 dark:hover:bg-[#1B123F]/50">
                      <td className="py-2 px-4">
                        <p className="font-semibold text-[#1B133A] dark:text-[#F8F5FF]">{s.user_name}</p>
                        <p className="text-[10px] text-[#4C3F78] dark:text-[#B8A9E8] uppercase">{s.user_role}</p>
                      </td>
                      <td className="py-2 px-4">
                        <p className="font-mono text-[11px] text-[#5427B4] dark:text-[#C4B5FD]">{s.ip_address}</p>
                        <p className="text-[10px] text-[#4C3F78] dark:text-[#B8A9E8]">{s.location || 'Unknown'}</p>
                      </td>
                      <td className="py-2 px-4">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                            s.session_status === 'active'
                              ? 'bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300'
                              : 'bg-[#ECE6FF] dark:bg-[#241054] text-[#4C3F78] dark:text-[#B8A9E8]'
                          }`}
                        >
                          {s.session_status === 'active' ? 'Active' : 'Logged Out'}
                        </span>
                      </td>
                      <td className="py-2 px-4 text-end text-[11px] text-[#4C3F78] dark:text-[#CFC3F7]">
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
        <div className="rounded-2xl bg-white dark:bg-[#130E2E] border border-[#5427B4]/20 dark:border-[#874FFF]/30 shadow-xs overflow-hidden">
          <div className="p-4 border-b border-[#5427B4]/15 dark:border-[#874FFF]/20 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <ScrollText className="w-4 h-4 text-[#5427B4] dark:text-[#C4B5FD]" />
              <h2 className="font-display text-sm font-bold text-[#1B133A] dark:text-[#F8F5FF]">
                Recent Audit Logs
              </h2>
            </div>
            <button
              type="button"
              onClick={() => onNavigateTab('audit-logs')}
              className="text-xs text-[#5427B4] dark:text-[#FDBA74] font-semibold hover:underline flex items-center gap-1 cursor-pointer"
            >
              View All <ChevronRight className="w-3.5 h-3.5 rtl:rotate-180" />
            </button>
          </div>
          <div className="divide-y divide-[#5427B4]/10 dark:divide-[#874FFF]/15">
            {auditLogs.length === 0 ? (
              <div className="py-8 text-center text-xs text-[#4C3F78] dark:text-[#B8A9E8]">
                No audit events recorded yet.
              </div>
            ) : (
              auditLogs.map((log) => (
                <div key={log.id} className="p-4 flex items-start justify-between gap-4 text-xs">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                      <span className="font-mono font-semibold text-[#5427B4] dark:text-[#C4B5FD] text-[11px]">
                        {log.action}
                      </span>
                    </div>
                    <p className="text-[#4C3F78] dark:text-[#CFC3F7] mt-1 line-clamp-1">{log.details}</p>
                    <p className="text-[10px] text-[#4C3F78]/80 dark:text-[#B8A9E8] mt-0.5">
                      {log.userName} ({log.userRole}) · {log.ipAddress}
                    </p>
                  </div>
                  <span className="text-[10px] text-[#4C3F78] dark:text-[#B8A9E8] shrink-0">
                    {new Date(log.timestamp).toLocaleTimeString()}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Live Website Visitors Compact Table (All Visitors: Guest, Student, Faculty, Admin) */}
      <div className="rounded-2xl bg-white dark:bg-[#130E2E] border border-[#5427B4]/20 dark:border-[#874FFF]/30 shadow-xs overflow-hidden">
        <div className="p-4 border-b border-[#5427B4]/15 dark:border-[#874FFF]/20 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Globe className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
            <h2 className="font-display text-sm font-bold text-[#1B133A] dark:text-[#F8F5FF]">
              Live Website Visitors (IP, Coordinates, Maps, Browser &amp; Duration)
            </h2>
          </div>
          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={() => void loadLiveAdminFeeds(true)}
              className="text-xs text-[#4C3F78] hover:text-[#1B133A] dark:text-[#CFC3F7] dark:hover:text-white font-semibold cursor-pointer"
            >
              Refresh
            </button>
            <button
              type="button"
              onClick={() => onNavigateTab('visitor-logs')}
              className="text-xs text-[#5427B4] dark:text-[#FDBA74] font-semibold hover:underline flex items-center gap-1 cursor-pointer"
            >
              View All <ChevronRight className="w-3.5 h-3.5 rtl:rotate-180" />
            </button>
          </div>
        </div>
        <VisitorCompactTable visitors={visitorLogs} maxRows={8} />
      </div>
    </DuskScrollStage>
    </PullToRefresh>
  );
};
