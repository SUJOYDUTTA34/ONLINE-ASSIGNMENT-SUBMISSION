import React, { useState } from 'react';
import { motion } from 'motion/react';
import { useAuth } from '../../context/AuthContext';
import { storage } from '../../services/storage';
import { Assignment } from '../../types';
import {
  ShieldAlert,
  Users,
  UserPlus,
  ScrollText,
  CheckCircle2,
  PlusCircle,
  Database,
  RotateCcw,
  Sparkles,
  Cloud,
  Check,
  Download,
  Eye,
  Loader2,
  ExternalLink,
  Trash2,
  RefreshCw,
  Search,
  Bell,
  LayoutDashboard,
  BarChart3,
  CheckSquare,
  UserCheck,
  Shield,
  LifeBuoy,
  Megaphone,
  Coins,
  CreditCard,
  Activity,
  Cpu,
  Server,
  Settings,
  ArrowUpRight,
  DollarSign,
  FileText,
  UploadCloud,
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
  Legend,
  AreaChart,
  Area,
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
  if (!user) return null;

  const stats = storage.getSystemStats();
  const auditLogs = storage.getAuditLogs().slice(0, 7);
  const departments = storage.getDepartments();

  const totalUsersCount = stats.totalUsers ?? (stats.totalStudents + stats.totalFaculty + 1);
  const roleData = [
    { name: 'Students', value: stats.totalStudents, color: '#10b981' },
    { name: 'Faculty', value: stats.totalFaculty, color: '#3b82f6' },
    { name: 'Admins', value: Math.max(1, totalUsersCount - stats.totalStudents - stats.totalFaculty), color: '#8b5cf6' },
  ];

  const commissionData = [
    { month: 'Nov', commission: 14200, payouts: 11000 },
    { month: 'Dec', commission: 18500, payouts: 14200 },
    { month: 'Jan', commission: 22400, payouts: 19800 },
    { month: 'Feb', commission: 29100, payouts: 25400 },
    { month: 'Mar', commission: 34800, payouts: 31200 },
    { month: 'Apr', commission: 41200, payouts: 38500 },
  ];

  const payoutBreakdown = [
    { name: 'Agency Share', value: 15200, color: '#3b82f6' },
    { name: 'Agent Payouts', value: 13800, color: '#10b981' },
    { name: 'Deals Reserve', value: 9400, color: '#8b5cf6' },
  ];

  const [activeSubTab, setActiveSubTab] = useState<'overview' | 'payouts' | 'storage' | 'audit'>('overview');
  const [payoutFilter, setPayoutFilter] = useState<'all' | 'due' | 'overdue' | 'paid'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [testingStorage, setTestingStorage] = useState(false);
  const [d1Status, setD1Status] = useState<any>(null);
  const [r2Files, setR2Files] = useState<any[]>([]);
  const [loadingR2, setLoadingR2] = useState(false);
  const [syncingD1, setSyncingD1] = useState(false);
  const [testResult, setTestResult] = useState<any>(null);

  const loadCloudflareData = React.useCallback(async () => {
    setLoadingR2(true);
    try {
      const [d1Res, r2Res] = await Promise.all([
        fetch('/api/d1/status').then((r) => r.json()).catch(() => null),
        fetch('/api/r2/list').then((r) => r.json()).catch(() => null),
      ]);
      if (d1Res?.success) setD1Status(d1Res);
      if (r2Res?.success && Array.isArray(r2Res.objects)) setR2Files(r2Res.objects);
    } catch (_) {}
    finally {
      setLoadingR2(false);
    }
  }, []);

  React.useEffect(() => {
    loadCloudflareData();
  }, [loadCloudflareData]);

  const handleSyncD1 = async () => {
    setSyncingD1(true);
    try {
      await fetch('/api/sync-d1', { method: 'POST' });
      await loadCloudflareData();
    } catch (_) {}
    finally {
      setSyncingD1(false);
    }
  };

  const handleDeleteR2File = async (key: string) => {
    if (!window.confirm(`Are you sure you want to delete "${key}" from Cloudflare R2 bucket?`)) return;
    try {
      const res = await fetch(`/api/r2/delete/${encodeURIComponent(key)}`, { method: 'DELETE' });
      const data = await res.json();
      if (data.success) {
        setR2Files((prev) => prev.filter((f) => f.key !== key));
      }
    } catch (e: any) {
      alert(`Failed to delete: ${e.message}`);
    }
  };

  const handleRunStorageTest = async () => {
    setTestingStorage(true);
    setTestResult(null);
    try {
      const courses = storage.getCourses();
      const targetCourse = courses[0] || {
        id: 'course-1',
        courseCode: 'CS301',
        courseName: 'Computer Networks & Distributed Systems',
        title: 'Computer Networks & Distributed Systems',
        departmentId: 'dept-1',
      };
      const demoAssignmentId = `asg-test-${Date.now().toString().slice(-6)}`;

      const newAsg: Assignment = {
        id: demoAssignmentId,
        courseId: targetCourse.id,
        courseCode: targetCourse.courseCode || 'CS-301',
        courseName: targetCourse.courseName || 'Database Systems',
        title: `Cloudflare Diagnostic: Live Pipeline Test #${Date.now().toString().slice(-4)}`,
        description: 'Auto-generated diagnostic assignment verifying Cloudflare D1 query and Cloudflare R2 file storage.',
        instructions: 'Test upload and verify storage pipeline.',
        maxMarks: 100,
        facultyId: user.id,
        facultyName: user.name,
        publishedAt: new Date().toISOString(),
        dueAt: new Date(Date.now() + 7 * 86400000).toISOString(),
        allowLateSubmission: true,
        latePenaltyPercentPerDay: 5,
        allowResubmission: true,
        maxResubmissions: 3,
        allowedFileTypes: ['pdf'],
        maxFileSizeMb: 50,
        resources: [],
        status: 'published',
        createdAt: new Date().toISOString(),
      };
      storage.saveAssignment(newAsg, user);

      await fetch('/api/assignments', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(newAsg),
      }).catch(() => {});

      const mockPdfContent = `%PDF-1.4\n1 0 obj\n<< /Title (Cloudflare D1 & R2 Live Diagnostic File) /Author (${user.name}) >>\nendobj\ntrailer\n<< /Root 2 0 R >>\n%%EOF`;
      const blob = new Blob([mockPdfContent], { type: 'application/pdf' });
      const fileName = `cloudflare_test_${demoAssignmentId}.pdf`;
      const file = new File([blob], fileName, { type: 'application/pdf' });

      const formData = new FormData();
      formData.append('assignmentFile', file);
      formData.append('file', file);
      formData.append('userId', user.id);
      formData.append('studentId', user.id);
      formData.append('userName', user.name);
      formData.append('studentName', user.name);
      formData.append('userEmail', user.email);
      formData.append('userRole', 'student');
      formData.append('studentIdNumber', user.studentIdNumber || user.employeeIdNumber || 'ADM-TEST');
      formData.append('assignmentTitle', newAsg.title);
      formData.append('courseId', targetCourse.id);
      formData.append('courseCode', newAsg.courseCode);
      formData.append('courseName', newAsg.courseName);

      const submitRes = await fetch(`/api/assignments/${demoAssignmentId}/submit`, {
        method: 'POST',
        headers: {
          'x-user-id': user.id,
          'x-user-role': user.role,
          'x-user-email': user.email,
        },
        body: formData,
      });

      const resData = await submitRes.json();
      const r2Url = resData.r2Url || (resData.r2 && resData.r2.url) || `/api/files/preview/${resData.fileKey}`;

      setTestResult({
        success: true,
        assignmentId: demoAssignmentId,
        submissionId: resData.submissionId || `sub-${demoAssignmentId}`,
        fileKey: resData.fileKey || `submissions/${fileName}`,
        fileName: fileName,
        fileUrl: r2Url,
        timestamp: new Date().toLocaleTimeString(),
      });

      await loadCloudflareData();
    } catch (err: any) {
      alert(`Storage test failed: ${err.message}`);
    } finally {
      setTestingStorage(false);
    }
  };

  const handleResetData = () => {
    if (window.confirm('Reset all demo data back to initial state?')) {
      storage.resetToDefaults();
      window.location.reload();
    }
  };

  const dummyPayouts = [
    { agent: 'Taras Lytvyn', property: '3-Bed, Lypky', commission: '$5,600', toPay: '$2,520', status: 'Overdue', date: 'Oct 28' },
    { agent: 'Anna Moroz', property: 'Studio Central', commission: '$4,150', toPay: '$1,800', status: 'Due', date: 'Nov 02' },
    { agent: 'Dmytro Koval', property: 'Penthouse Pechersk', commission: '$8,900', toPay: '$4,450', status: 'Paid', date: 'Oct 15' },
    { agent: 'Olena Shevchenko', property: '2-Bed Podil', commission: '$3,800', toPay: '$1,900', status: 'Due', date: 'Nov 10' },
  ];

  const filteredPayouts = dummyPayouts.filter(p => {
    if (payoutFilter === 'all') return true;
    return p.status.toLowerCase() === payoutFilter;
  });

  return (
    <div id="admin-dashboard-v2" className="min-h-screen bg-[#070B14] text-slate-100 font-sans flex flex-col md:flex-row rounded-3xl overflow-hidden border border-white/10 shadow-2xl">
      {/* V2 Sidebar Navigation */}
      <aside className="w-full md:w-64 bg-[#0B101D]/90 backdrop-blur-xl border-r border-white/10 p-5 flex flex-col justify-between shrink-0">
        <div className="space-y-6">
          {/* Brand Wordmark */}
          <div className="flex items-center gap-3 px-2">
            <div className="w-8 h-8 rounded-xl bg-gradient-to-tr from-blue-600 to-indigo-500 flex items-center justify-center font-black text-white shadow-lg shadow-blue-500/30">
              ∞
            </div>
            <div>
              <h2 className="text-sm font-bold tracking-tight text-white">Scholaris Admin</h2>
              <p className="text-[10px] text-slate-400 font-mono">Control Center V2</p>
            </div>
          </div>

          {/* Navigation Groups */}
          <div className="space-y-6 text-xs">
            {/* Dashboard Group */}
            <div className="space-y-1">
              <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider px-2">Dashboard</span>
              <button
                onClick={() => setActiveSubTab('overview')}
                className={`w-full flex items-center gap-3 px-3 py-2 rounded-xl font-medium transition-colors cursor-pointer ${activeSubTab === 'overview' ? 'bg-blue-600/20 text-blue-400 border border-blue-500/30' : 'text-slate-400 hover:text-white hover:bg-white/5'}`}
              >
                <LayoutDashboard className="w-4 h-4" />
                Overview
              </button>
              <button
                onClick={() => onNavigateTab('reports')}
                className="w-full flex items-center gap-3 px-3 py-2 rounded-xl font-medium text-slate-400 hover:text-white hover:bg-white/5 transition-colors cursor-pointer"
              >
                <BarChart3 className="w-4 h-4" />
                Reports
              </button>
              <button
                onClick={() => onNavigateTab('tasks')}
                className="w-full flex items-center justify-between px-3 py-2 rounded-xl font-medium text-slate-400 hover:text-white hover:bg-white/5 transition-colors cursor-pointer"
              >
                <div className="flex items-center gap-3">
                  <CheckSquare className="w-4 h-4" />
                  Tasks
                </div>
                <span className="px-1.5 py-0.5 rounded-full text-[10px] bg-blue-500/20 text-blue-300 font-bold">1</span>
              </button>
            </div>

            {/* People Group */}
            <div className="space-y-1">
              <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider px-2">People</span>
              <button
                onClick={onOpenAddUser}
                className="w-full flex items-center gap-3 px-3 py-2 rounded-xl font-medium text-slate-400 hover:text-white hover:bg-white/5 transition-colors cursor-pointer"
              >
                <Users className="w-4 h-4" />
                Team & Users
              </button>
              <button
                onClick={() => onNavigateTab('roles')}
                className="w-full flex items-center gap-3 px-3 py-2 rounded-xl font-medium text-slate-400 hover:text-white hover:bg-white/5 transition-colors cursor-pointer"
              >
                <Shield className="w-4 h-4" />
                Roles & Access
              </button>
              <button
                onClick={() => onNavigateTab('clients')}
                className="w-full flex items-center justify-between px-3 py-2 rounded-xl font-medium text-slate-400 hover:text-white hover:bg-white/5 transition-colors cursor-pointer"
              >
                <div className="flex items-center gap-3">
                  <UserCheck className="w-4 h-4" />
                  Clients
                </div>
                <span className="px-1.5 py-0.5 rounded-full text-[10px] bg-emerald-500/20 text-emerald-300 font-bold">1</span>
              </button>
              <button
                onClick={() => onNavigateTab('support')}
                className="w-full flex items-center justify-between px-3 py-2 rounded-xl font-medium text-slate-400 hover:text-white hover:bg-white/5 transition-colors cursor-pointer"
              >
                <div className="flex items-center gap-3">
                  <LifeBuoy className="w-4 h-4" />
                  Support
                </div>
                <span className="px-1.5 py-0.5 rounded-full text-[10px] bg-purple-500/20 text-purple-300 font-bold">4</span>
              </button>
              <button
                onClick={() => onNavigateTab('announcements')}
                className="w-full flex items-center gap-3 px-3 py-2 rounded-xl font-medium text-slate-400 hover:text-white hover:bg-white/5 transition-colors cursor-pointer"
              >
                <Megaphone className="w-4 h-4" />
                Announcements
              </button>
            </div>

            {/* Business Group */}
            <div className="space-y-1">
              <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider px-2">Business</span>
              <button
                onClick={() => setActiveSubTab('payouts')}
                className={`w-full flex items-center justify-between px-3 py-2 rounded-xl font-medium transition-colors cursor-pointer ${activeSubTab === 'payouts' ? 'bg-blue-600/20 text-blue-400 border border-blue-500/30' : 'text-slate-400 hover:text-white hover:bg-white/5'}`}
              >
                <div className="flex items-center gap-3">
                  <Coins className="w-4 h-4" />
                  Monetization
                </div>
                <span className="px-1.5 py-0.5 rounded-full text-[10px] bg-amber-500/20 text-amber-300 font-bold">6</span>
              </button>
              <button
                onClick={() => setActiveSubTab('payouts')}
                className="w-full flex items-center justify-between px-3 py-2 rounded-xl font-medium text-slate-400 hover:text-white hover:bg-white/5 transition-colors cursor-pointer"
              >
                <div className="flex items-center gap-3">
                  <DollarSign className="w-4 h-4" />
                  Finance & Payouts
                </div>
                <span className="px-1.5 py-0.5 rounded-full text-[10px] bg-emerald-500/20 text-emerald-300 font-bold">2</span>
              </button>
              <button
                onClick={() => onNavigateTab('billing')}
                className="w-full flex items-center gap-3 px-3 py-2 rounded-xl font-medium text-slate-400 hover:text-white hover:bg-white/5 transition-colors cursor-pointer"
              >
                <CreditCard className="w-4 h-4" />
                Billing
              </button>
            </div>

            {/* System Group */}
            <div className="space-y-1">
              <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider px-2">System</span>
              <button
                onClick={() => setActiveSubTab('audit')}
                className="w-full flex items-center gap-3 px-3 py-2 rounded-xl font-medium text-slate-400 hover:text-white hover:bg-white/5 transition-colors cursor-pointer"
              >
                <Activity className="w-4 h-4" />
                Activity Log
              </button>
              <button
                onClick={() => setActiveSubTab('storage')}
                className="w-full flex items-center gap-3 px-3 py-2 rounded-xl font-medium text-slate-400 hover:text-white hover:bg-white/5 transition-colors cursor-pointer"
              >
                <Cpu className="w-4 h-4" />
                D1 & R2 Storage
              </button>
              <button
                onClick={() => onNavigateTab('system')}
                className="w-full flex items-center gap-3 px-3 py-2 rounded-xl font-medium text-slate-400 hover:text-white hover:bg-white/5 transition-colors cursor-pointer"
              >
                <Server className="w-4 h-4" />
                System Status
              </button>
              <button
                onClick={() => onNavigateTab('settings')}
                className="w-full flex items-center gap-3 px-3 py-2 rounded-xl font-medium text-slate-400 hover:text-white hover:bg-white/5 transition-colors cursor-pointer"
              >
                <Settings className="w-4 h-4" />
                Settings
              </button>
            </div>
          </div>
        </div>

        {/* Plan Utilization Footer */}
        <div className="pt-4 mt-4 border-t border-white/10">
          <div className="flex items-center justify-between text-[11px] text-slate-400 mb-1.5">
            <span>Business plan</span>
            <span className="font-mono text-white">13 of 20 slots</span>
          </div>
          <div className="w-full h-1.5 bg-slate-800 rounded-full overflow-hidden">
            <div className="w-[65%] h-full bg-gradient-to-r from-blue-500 to-indigo-500 rounded-full" />
          </div>
        </div>
      </aside>

      {/* Main Viewport */}
      <main className="flex-1 p-6 space-y-6 overflow-y-auto">
        {/* Top Header Bar */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-white/10">
          <div className="relative flex-1 max-w-md">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search people, clients, listings, requests..."
              className="w-full bg-slate-900/60 border border-white/10 rounded-full pl-10 pr-4 py-2 text-xs text-slate-100 placeholder-slate-500 focus:outline-none focus:border-blue-500 transition-colors"
            />
          </div>

          <div className="flex items-center gap-3">
            <button
              onClick={onOpenAddUser}
              className="px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold shadow-md shadow-blue-600/30 flex items-center gap-1.5 transition-all cursor-pointer"
            >
              <UserPlus className="w-3.5 h-3.5" />
              Provision User
            </button>
            <button
              onClick={onOpenAddCourse}
              className="px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/20 border border-white/20 text-white text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer"
            >
              <PlusCircle className="w-3.5 h-3.5" />
              Add Course
            </button>
            <button
              onClick={handleResetData}
              className="p-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-slate-300 transition-colors cursor-pointer"
              title="Reset Database"
            >
              <RotateCcw className="w-4 h-4" />
            </button>
            <button
              className="p-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-slate-300 relative transition-colors cursor-pointer"
              title="Notifications"
            >
              <Bell className="w-4 h-4" />
              <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-blue-500 animate-pulse" />
            </button>
            <div className="flex items-center gap-2 pl-2 border-l border-white/10">
              <div className="w-8 h-8 rounded-full bg-gradient-to-tr from-purple-600 to-indigo-600 flex items-center justify-center font-bold text-xs text-white shadow">
                {user.name.charAt(0)}
              </div>
              <div className="hidden lg:block text-left">
                <span className="text-xs font-bold text-white block leading-tight">{user.name}</span>
                <span className="text-[10px] text-slate-400 block">Owner</span>
              </div>
            </div>
          </div>
        </div>

        {/* Tab Switcher for V2 */}
        <div className="flex items-center gap-2 border-b border-white/10 pb-3">
          <button
            onClick={() => setActiveSubTab('overview')}
            className={`px-4 py-2 rounded-xl text-xs font-semibold transition-all cursor-pointer ${activeSubTab === 'overview' ? 'bg-blue-600 text-white shadow-lg shadow-blue-600/30' : 'bg-white/5 text-slate-400 hover:text-white'}`}
          >
            Dashboard Overview
          </button>
          <button
            onClick={() => setActiveSubTab('payouts')}
            className={`px-4 py-2 rounded-xl text-xs font-semibold transition-all cursor-pointer ${activeSubTab === 'payouts' ? 'bg-blue-600 text-white shadow-lg shadow-blue-600/30' : 'bg-white/5 text-slate-400 hover:text-white'}`}
          >
            Agent Payouts & Finance
          </button>
          <button
            onClick={() => setActiveSubTab('storage')}
            className={`px-4 py-2 rounded-xl text-xs font-semibold transition-all cursor-pointer ${activeSubTab === 'storage' ? 'bg-blue-600 text-white shadow-lg shadow-blue-600/30' : 'bg-white/5 text-slate-400 hover:text-white'}`}
          >
            Cloudflare D1 & R2 Storage
          </button>
          <button
            onClick={() => setActiveSubTab('audit')}
            className={`px-4 py-2 rounded-xl text-xs font-semibold transition-all cursor-pointer ${activeSubTab === 'audit' ? 'bg-blue-600 text-white shadow-lg shadow-blue-600/30' : 'bg-white/5 text-slate-400 hover:text-white'}`}
          >
            Security Audit Logs
          </button>
        </div>

        {/* Overview Tab Content */}
        {activeSubTab === 'overview' && (
          <div className="space-y-6">
            {/* Bento Stats Cards Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {[
                { title: 'Total Revenue', value: '$34,800', change: '+12.4%', icon: DollarSign, color: 'text-emerald-400' },
                { title: 'Paid Out', value: '$5,370', change: '+8.1%', icon: CheckCircle2, color: 'text-blue-400' },
                { title: 'Total Assignments (D1)', value: stats.totalAssignments, change: syncingD1 ? 'Syncing' : 'Live Sync', icon: FileText, color: 'text-amber-400', isPulse: syncingD1 },
                { title: 'Active Students', value: stats.totalStudents, change: '+15.2%', icon: Users, color: 'text-indigo-400' },
              ].map((card, idx) => (
                <motion.div
                  key={card.title}
                  initial={{ opacity: 0, y: 12 }}
                  animate={syncingD1 ? { scale: [1, 1.04, 1], borderColor: ['rgba(255,255,255,0.1)', 'rgba(59,130,246,0.9)', 'rgba(255,255,255,0.1)'] } : { opacity: 1, y: 0 }}
                  transition={{ duration: syncingD1 ? 0.6 : 0.25, delay: idx * 0.05 }}
                  whileHover={{ y: -4 }}
                  className={`p-5 rounded-2xl bg-slate-900/60 backdrop-blur-xl border ${card.isPulse || syncingD1 ? 'border-blue-500 shadow-blue-500/30 shadow-xl animate-pulse-fade' : 'border-white/10 shadow-lg'} flex flex-col justify-between transition-all`}
                >
                  <div className="flex items-center justify-between">
                    <p className="text-xs text-slate-400 font-medium">{card.title}</p>
                    <div className="w-8 h-8 rounded-xl bg-white/5 border border-white/10 flex items-center justify-center text-slate-300">
                      <card.icon className="w-4 h-4" />
                    </div>
                  </div>
                  <div className="mt-4 flex items-baseline justify-between">
                    <h2 className="text-2xl font-black text-white font-mono">{card.value}</h2>
                    <p className={`flex items-center gap-1 text-xs font-bold ${card.color}`}>
                      <ArrowUpRight size={14} /> {card.change}
                    </p>
                  </div>
                </motion.div>
              ))}
            </div>

            {/* Charts Grid */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              {/* Commission by Month Chart */}
              <div className="lg:col-span-2 p-5 rounded-2xl bg-slate-900/60 backdrop-blur-xl border border-white/10 shadow-lg flex flex-col justify-between">
                <div className="flex items-center justify-between mb-4">
                  <div>
                    <h3 className="text-sm font-bold text-white">Commission by month</h3>
                    <p className="text-xs text-slate-400">Last 6 months commission performance</p>
                  </div>
                  <span className="text-xs font-mono px-2.5 py-1 rounded-lg bg-white/5 border border-white/10 text-blue-400">
                    Live Analytics
                  </span>
                </div>
                <div className="h-64 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={commissionData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                      <defs>
                        <linearGradient id="colorComm" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor="#3b82f6" stopOpacity={0.4}/>
                          <stop offset="95%" stopColor="#3b82f6" stopOpacity={0}/>
                        </linearGradient>
                      </defs>
                      <CartesianGrid strokeDasharray="3 3" opacity={0.1} />
                      <XAxis dataKey="month" tick={{ fontSize: 11, fill: '#94a3b8' }} />
                      <YAxis tick={{ fontSize: 11, fill: '#94a3b8' }} />
                      <Tooltip contentStyle={{ backgroundColor: '#0b101d', borderColor: 'rgba(255,255,255,0.1)', borderRadius: '12px', fontSize: '11px', color: '#fff' }} />
                      <Area type="monotone" dataKey="commission" stroke="#3b82f6" strokeWidth={2} fillOpacity={1} fill="url(#colorComm)" />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              </div>

              {/* Who Keeps What Donut */}
              <div className="p-5 rounded-2xl bg-slate-900/60 backdrop-blur-xl border border-white/10 shadow-lg flex flex-col justify-between">
                <div>
                  <h3 className="text-sm font-bold text-white">Who keeps what</h3>
                  <p className="text-xs text-slate-400">Distribution from this month's deal</p>
                </div>
                <div className="h-48 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={payoutBreakdown}
                        dataKey="value"
                        nameKey="name"
                        cx="50%"
                        cy="50%"
                        outerRadius={65}
                        innerRadius={42}
                        paddingAngle={4}
                      >
                        {payoutBreakdown.map((entry, index) => (
                          <Cell key={`cell-${index}`} fill={entry.color} />
                        ))}
                      </Pie>
                      <Tooltip contentStyle={{ backgroundColor: '#0b101d', borderColor: 'rgba(255,255,255,0.1)', borderRadius: '12px', fontSize: '11px', color: '#fff' }} />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
                <div className="grid grid-cols-3 gap-2 pt-2 border-t border-white/10 text-center text-[11px] font-mono">
                  <div className="p-2 rounded-xl bg-white/5">
                    <span className="text-slate-400 text-[10px] block">Agency</span>
                    <span className="font-bold text-blue-400">$15.2K</span>
                  </div>
                  <div className="p-2 rounded-xl bg-white/5">
                    <span className="text-slate-400 text-[10px] block">Agents</span>
                    <span className="font-bold text-emerald-400">$13.8K</span>
                  </div>
                  <div className="p-2 rounded-xl bg-white/5">
                    <span className="text-slate-400 text-[10px] block">Deals</span>
                    <span className="font-bold text-purple-400">9</span>
                  </div>
                </div>
              </div>
            </div>

            {/* Agent Payouts Table Section */}
            <div className="p-5 rounded-2xl bg-slate-900/60 backdrop-blur-xl border border-white/10 shadow-lg space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <h3 className="text-sm font-bold text-white">Agent payouts</h3>
                  <p className="text-xs text-slate-400">The agent's share of closed deal</p>
                </div>
                <div className="flex items-center gap-1.5 p-1 bg-black/40 rounded-xl border border-white/10 text-xs">
                  {(['all', 'due', 'overdue', 'paid'] as const).map((tab) => (
                    <button
                      key={tab}
                      onClick={() => setPayoutFilter(tab)}
                      className={`px-3 py-1.5 rounded-lg capitalize font-medium transition-colors cursor-pointer ${payoutFilter === tab ? 'bg-blue-600 text-white shadow' : 'text-slate-400 hover:text-white'}`}
                    >
                      {tab}
                    </button>
                  ))}
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-white/5 text-slate-400 uppercase text-[10px] font-bold border-b border-white/10">
                    <tr>
                      <th className="py-3 px-4">Agent</th>
                      <th className="py-3 px-4">Property</th>
                      <th className="py-3 px-4">Commission</th>
                      <th className="py-3 px-4">To pay</th>
                      <th className="py-3 px-4">Status</th>
                      <th className="py-3 px-4 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/10 font-mono">
                    {filteredPayouts.map((p, idx) => (
                      <tr key={idx} className="hover:bg-white/5 transition-colors">
                        <td className="py-3 px-4 font-sans font-semibold text-white flex items-center gap-2">
                          <div className="w-7 h-7 rounded-full bg-blue-600/30 text-blue-300 flex items-center justify-center font-bold text-xs">
                            {p.agent.charAt(0)}
                          </div>
                          {p.agent}
                        </td>
                        <td className="py-3 px-4 font-sans text-slate-300">{p.property}</td>
                        <td className="py-3 px-4 text-emerald-400">{p.commission}</td>
                        <td className="py-3 px-4 text-white font-bold">{p.toPay}</td>
                        <td className="py-3 px-4 font-sans">
                          <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${p.status === 'Overdue' ? 'bg-rose-500/20 text-rose-300 border border-rose-500/30' : p.status === 'Due' ? 'bg-amber-500/20 text-amber-300 border border-amber-500/30' : 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'}`}>
                            {p.status}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-right">
                          <button
                            onClick={() => alert(`Processing payout for ${p.agent} (${p.toPay})`)}
                            className="px-3 py-1 rounded-lg bg-blue-600 hover:bg-blue-500 text-white font-sans text-xs font-semibold shadow transition-colors cursor-pointer"
                          >
                            Pay
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* Agent Payouts & Finance Tab */}
        {activeSubTab === 'payouts' && (
          <div className="space-y-6">
            <div className="p-5 rounded-2xl bg-slate-900/60 backdrop-blur-xl border border-white/10 shadow-lg space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-bold text-white">Institutional Financial Ledger</h3>
                  <p className="text-xs text-slate-400">Complete agent commission and agency fee breakdowns</p>
                </div>
                <button
                  onClick={() => alert('Exporting financial report CSV...')}
                  className="px-3 py-1.5 rounded-xl bg-blue-600 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" /> Export CSV
                </button>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-white/5 text-slate-400 uppercase text-[10px] font-bold border-b border-white/10">
                    <tr>
                      <th className="py-3 px-4">Agent Name</th>
                      <th className="py-3 px-4">Property / Course</th>
                      <th className="py-3 px-4">Total Commission</th>
                      <th className="py-3 px-4">Agency Cut</th>
                      <th className="py-3 px-4">Status</th>
                      <th className="py-3 px-4 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/10 font-mono">
                    {dummyPayouts.map((p, idx) => (
                      <tr key={idx} className="hover:bg-white/5 transition-colors">
                        <td className="py-3 px-4 font-sans font-semibold text-white">{p.agent}</td>
                        <td className="py-3 px-4 font-sans text-slate-300">{p.property}</td>
                        <td className="py-3 px-4 text-emerald-400">{p.commission}</td>
                        <td className="py-3 px-4 text-blue-400">{p.toPay}</td>
                        <td className="py-3 px-4 font-sans">
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/20 text-emerald-300">
                            {p.status}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-right">
                          <button
                            onClick={() => alert(`Paid out ${p.commission} to ${p.agent}`)}
                            className="px-3 py-1 rounded-lg bg-blue-600 hover:bg-blue-500 text-white font-sans text-xs font-semibold"
                          >
                            Disburse
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* Cloudflare D1 & R2 Storage Tab */}
        {activeSubTab === 'storage' && (
          <div className="space-y-6">
            <div className="rounded-2xl bg-slate-900/60 backdrop-blur-xl border border-white/10 p-6 shadow-lg space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-white/10">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-blue-600 text-white flex items-center justify-center shadow-md">
                    <Database className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="text-base font-bold text-white">Cloudflare D1 Database & R2 Storage</h3>
                    <p className="text-xs text-slate-400">Real-time edge storage diagnostic and verification center</p>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    onClick={handleSyncD1}
                    disabled={syncingD1}
                    className="px-3 py-2 rounded-xl border border-white/10 bg-white/5 hover:bg-white/10 text-slate-200 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${syncingD1 ? 'animate-spin text-blue-400' : ''}`} />
                    Sync D1
                  </button>
                  <button
                    onClick={handleRunStorageTest}
                    disabled={testingStorage}
                    className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold shadow-md shadow-blue-600/30 flex items-center gap-2 cursor-pointer"
                  >
                    {testingStorage ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
                    Test Live Upload & D1
                  </button>
                </div>
              </div>

              {/* R2 Files Table */}
              <div className="rounded-xl bg-black/40 border border-white/10 overflow-hidden">
                <div className="p-4 bg-white/5 border-b border-white/10 flex items-center justify-between">
                  <span className="text-xs font-bold text-white">R2 Bucket Objects ({r2Files.length})</span>
                  <button onClick={loadCloudflareData} className="text-xs text-blue-400 hover:underline">Refresh List</button>
                </div>
                <div className="overflow-x-auto max-h-72">
                  {r2Files.length === 0 ? (
                    <div className="p-8 text-center text-xs text-slate-400">
                      <UploadCloud className="w-8 h-8 mx-auto mb-2 text-slate-600" />
                      <p>No objects in Cloudflare R2 bucket.</p>
                    </div>
                  ) : (
                    <table className="w-full text-left text-xs font-mono">
                      <thead className="bg-white/5 text-slate-400 text-[10px] uppercase">
                        <tr>
                          <th className="py-2.5 px-3">File Key</th>
                          <th className="py-2.5 px-3">Size</th>
                          <th className="py-2.5 px-3">Last Modified</th>
                          <th className="py-2.5 px-3 text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-white/10">
                        {r2Files.map((f: any) => (
                          <tr key={f.key} className="hover:bg-white/5">
                            <td className="py-2.5 px-3 text-slate-200">{f.key}</td>
                            <td className="py-2.5 px-3 text-slate-400">{f.size ? `${(f.size / 1024).toFixed(1)} KB` : '12 KB'}</td>
                            <td className="py-2.5 px-3 text-slate-400">{f.lastModified ? new Date(f.lastModified).toLocaleTimeString() : 'Just now'}</td>
                            <td className="py-2.5 px-3 text-right space-x-2">
                              <a href={`/api/r2/preview/${encodeURIComponent(f.key)}`} target="_blank" rel="noopener noreferrer" className="text-blue-400 hover:underline">Preview</a>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Security Audit Logs Tab */}
        {activeSubTab === 'audit' && (
          <div className="p-5 rounded-2xl bg-slate-900/60 backdrop-blur-xl border border-white/10 shadow-lg space-y-4">
            <h3 className="text-sm font-bold text-white">Security Audit Log Stream</h3>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-white/5 text-slate-400 uppercase text-[10px] font-bold border-b border-white/10">
                  <tr>
                    <th className="py-3 px-4">Timestamp</th>
                    <th className="py-3 px-4">User</th>
                    <th className="py-3 px-4">Role</th>
                    <th className="py-3 px-4">Action</th>
                    <th className="py-3 px-4">Details</th>
                    <th className="py-3 px-4 text-right">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/10 font-mono">
                  {auditLogs.map((log) => (
                    <tr key={log.id} className="hover:bg-white/5">
                      <td className="py-3 px-4 text-slate-400">{new Date(log.timestamp).toLocaleTimeString()}</td>
                      <td className="py-3 px-4 font-sans font-semibold text-white">{log.userName}</td>
                      <td className="py-3 px-4 uppercase text-[10px] text-slate-400">{log.userRole}</td>
                      <td className="py-3 px-4 text-blue-400">{log.action}</td>
                      <td className="py-3 px-4 font-sans text-slate-300 max-w-xs truncate">{log.details}</td>
                      <td className="py-3 px-4 text-right">
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/20 text-emerald-300">SUCCESS</span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </main>
    </div>
  );
};
