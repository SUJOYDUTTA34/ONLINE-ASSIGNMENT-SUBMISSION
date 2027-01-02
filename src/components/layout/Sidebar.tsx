import React from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { useAuth } from '../../context/AuthContext';
import webpageLogo from '../../assets/images/scholaris-logo.jpg';
import { UserAvatar } from '../common/UserAvatar';
import {
  LayoutDashboard,
  BookOpen,
  FileText,
  UploadCloud,
  Award,
  Bell,
  User as UserIcon,
  Settings,
  LogOut,
  PlusCircle,
  CheckSquare,
  BarChart3,
  Users,
  Building2,
  ScrollText,
  FileSpreadsheet,
  X,
  GraduationCap,
  Mail,
  Globe,
  MessageSquare,
} from 'lucide-react';

interface SidebarProps {
  activeTab: string;
  setActiveTab: (tab: string) => void;
  mobileOpen: boolean;
  setMobileOpen: (open: boolean) => void;
  onGoHome?: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({
  activeTab,
  setActiveTab,
  mobileOpen,
  setMobileOpen,
  onGoHome,
}) => {
  const { user, logout } = useAuth();

  if (!user) return null;

  interface NavItem {
    id: string;
    label: string;
    icon: any;
    badge?: string;
  }

  const studentNav: NavItem[] = [
    { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { id: 'my-courses', label: 'My Courses', icon: BookOpen },
    { id: 'assignments', label: 'Assignments', icon: FileText },
    { id: 'my-submissions', label: 'My Submissions', icon: UploadCloud },
    { id: 'grades', label: 'Grades & GPA', icon: Award },
    { id: 'feedback', label: 'Faculty Feedback', icon: MessageSquare },
    { id: 'notifications', label: 'Notifications', icon: Bell },
    { id: 'contact-authority', label: 'Contact Authority', icon: Mail },
    { id: 'profile', label: 'My Profile', icon: UserIcon },
    { id: 'settings', label: 'Settings', icon: Settings },
  ];

  const facultyNav: NavItem[] = [
    { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { id: 'my-courses', label: 'My Courses', icon: BookOpen },
    { id: 'assignments', label: 'Assignments', icon: FileText },
    { id: 'create-assignment', label: 'Create Assignment', icon: PlusCircle },
    { id: 'submissions', label: 'Submissions', icon: UploadCloud },
    { id: 'grading', label: 'Grading Hub', icon: CheckSquare },
    { id: 'feedback', label: 'Faculty Feedback', icon: MessageSquare },
    { id: 'analytics', label: 'Analytics', icon: BarChart3 },
    { id: 'notifications', label: 'Notifications', icon: Bell },
    { id: 'contact-authority', label: 'Contact Authority', icon: Mail },
    { id: 'profile', label: 'Profile', icon: UserIcon },
    { id: 'settings', label: 'Settings', icon: Settings },
  ];

  const adminNav: NavItem[] = [
    { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { id: 'users', label: 'User Directory', icon: Users },
    { id: 'departments', label: 'Departments', icon: Building2 },
    { id: 'courses', label: 'Course Catalog', icon: BookOpen },
    { id: 'assignments-admin', label: 'All Assignments', icon: FileText },
    { id: 'submissions-admin', label: 'All Submissions', icon: UploadCloud },
    { id: 'feedback', label: 'Faculty Feedback', icon: MessageSquare },
    { id: 'reports', label: 'System Reports', icon: FileSpreadsheet },
    { id: 'audit-logs', label: 'Audit Logs', icon: ScrollText },
    { id: 'notifications', label: 'Notifications', icon: Bell },
    { id: 'contact-authority', label: 'Contact Authority', icon: Mail },
    { id: 'profile', label: 'Admin Profile', icon: UserIcon },
    { id: 'visitor-logs', label: 'Visitor Logs', icon: Globe },
    { id: 'settings', label: 'System Settings', icon: Settings },
  ];

  const navItems =
    user.role === 'admin'
      ? adminNav
      : user.role === 'faculty'
      ? facultyNav
      : studentNav;

  const content = (
    <div className="flex flex-col h-full bg-[#0B091E] text-[#DDD2FF] pt-safe pb-safe lg:pt-0 lg:pb-0">
      {/* Sidebar Header (8px grid + 60-30-10) */}
      <div className="p-4 border-b border-[#5427B4]/25 flex items-center justify-between">
        <button
          id="sidebar-scholaris-home-btn"
          type="button"
          onClick={() => {
            setMobileOpen(false);
            if (onGoHome) onGoHome();
          }}
          title="Go to Scholaris Home Page (stay signed in)"
          className="flex items-center gap-2 text-start rounded-xl p-1 -m-1 hover:bg-[#1B123F] transition-colors cursor-pointer group"
        >
          <div className="w-8 h-8 rounded-lg overflow-hidden border border-[#874FFF]/40 bg-white flex items-center justify-center p-0.5 group-hover:scale-105 transition-transform">
            <img
              src={webpageLogo}
              alt="Scholaris Logo"
              className="w-full h-full object-cover rounded-md"
              referrerPolicy="no-referrer"
            />
          </div>
          <div>
            <p className="font-display text-xs font-bold text-[#F8F5FF] tracking-wide uppercase group-hover:text-[#FDBA74] transition-colors">
              Scholaris · {user.role}
            </p>
            <p className="text-[11px] text-[#B8A9E8] truncate max-w-[140px]">
              {user.departmentName || 'Academic System'}
            </p>
          </div>
        </button>

        {/* Mobile close button */}
        <button
          id="close-mobile-sidebar-btn"
          onClick={() => setMobileOpen(false)}
          className="lg:hidden text-[#B8A9E8] hover:text-white p-1"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Nav List */}
      <nav id="sidebar-nav-menu" className="flex-1 px-4 py-4 space-y-2 overflow-y-auto">
        {navItems.map((item, idx) => {
          const Icon = item.icon;
          const isActive =
            activeTab === item.id ||
            (item.id === 'my-submissions' && activeTab === 'submissions') ||
            (item.id === 'submissions' && activeTab === 'my-submissions') ||
            (item.id === 'assignments-admin' && activeTab === 'assignments') ||
            (item.id === 'submissions-admin' && activeTab === 'submissions') ||
            (item.id === 'reports' && activeTab === 'analytics');

          return (
            <motion.button
              key={item.id}
              initial={{ opacity: 0, x: -10 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ duration: 0.2, delay: idx * 0.025 }}
              whileHover={{ x: 4 }}
              whileTap={{ scale: 0.98 }}
              id={`nav-item-${item.id}`}
              type="button"
              onClick={() => {
                setActiveTab(item.id);
                setMobileOpen(false);
              }}
              className={`w-full flex items-center gap-4 px-4 py-2 rounded-xl text-xs font-medium cursor-pointer transition-all relative ${
                isActive
                  ? 'bg-[#5427B4] text-white shadow-md shadow-[#5427B4]/35 font-semibold border border-[#874FFF]/40'
                  : 'text-[#CFC3F7] hover:text-[#F8F5FF] hover:bg-[#1B123F]'
              }`}
            >
              <Icon className={`w-4 h-4 shrink-0 ${isActive ? 'text-[#FDBA74]' : 'text-[#B8A9E8]'}`} />
              <span className="truncate">{item.label}</span>
              {isActive && (
                <span aria-hidden="true" className="ms-auto w-2 h-2 rounded-full bg-[#D9480F]" />
              )}
              {!isActive && item.badge && (
                <span className="ms-auto text-[10px] font-semibold px-2 py-0.5 rounded-full bg-[#5427B4]/40 text-[#E5DAFF]">
                  {item.badge}
                </span>
              )}
            </motion.button>
          );
        })}
      </nav>

      {/* User Mini Card in Sidebar Footer */}
      <div className="p-4 border-t border-[#5427B4]/25 bg-[#0B091E]">
        <div className="flex items-center gap-2 p-2 mb-2 rounded-xl bg-[#181236] border border-[#5427B4]/25">
          <UserAvatar
            src={user.avatarUrl}
            name={user.name}
            size="sm"
          />
          <div className="min-w-0 flex-1">
            <p className="text-xs font-semibold text-[#F8F5FF] truncate">{user.name}</p>
            <p className="text-[10px] text-[#B8A9E8] truncate">
              {user.studentIdNumber || user.employeeIdNumber || user.role}
            </p>
          </div>
        </div>

        <motion.button
          whileHover={{ scale: 1.02 }}
          whileTap={{ scale: 0.98 }}
          id="sidebar-logout-btn"
          onClick={logout}
          className="w-full flex items-center justify-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold text-rose-300 hover:bg-rose-950/40 hover:text-rose-200 border border-rose-500/20 transition-colors cursor-pointer"
        >
          <LogOut className="w-3.5 h-3.5" />
          <span>Sign Out</span>
        </motion.button>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop Sidebar */}
      <motion.aside
        initial={{ opacity: 0, x: -20 }}
        animate={{ opacity: 1, x: 0 }}
        transition={{ duration: 0.3, ease: 'easeOut' }}
        id="desktop-sidebar"
        className="hidden lg:block w-64 shrink-0 rounded-2xl overflow-hidden border border-[#5427B4]/30 h-[calc(100vh-5.5rem)] sticky top-20 shadow-xs z-10"
      >
        {content}
      </motion.aside>

      {/* Mobile Drawer */}
      <AnimatePresence>
        {mobileOpen && (
          <div id="mobile-sidebar-drawer" className="fixed inset-0 z-50 lg:hidden flex">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2 }}
              className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs transition-opacity"
              onClick={() => setMobileOpen(false)}
            />
            <motion.div
              initial={{ x: '-100%' }}
              animate={{ x: 0 }}
              exit={{ x: '-100%' }}
              transition={{ type: 'spring', damping: 25, stiffness: 200 }}
              className="relative w-72 max-w-[80vw] h-full shadow-2xl z-10"
            >
              {content}
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </>
  );
};
