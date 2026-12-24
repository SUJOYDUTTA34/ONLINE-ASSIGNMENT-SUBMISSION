import React, { useState, useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { useAuth } from '../../context/AuthContext';
import { useNotifications } from '../../context/NotificationContext';
import { storage } from '../../services/storage';
import webpageLogo from '../../assets/images/scholaris-logo.jpg';
import {
  GraduationCap,
  Bell,
  CheckCheck,
  Trash2,
  User as UserIcon,
  Settings,
  LogOut,
  ChevronDown,
  Menu,
  Shield,
  BookOpen,
  Activity,
  CheckCircle2,
  ScanText,
} from 'lucide-react';
import { UserRole } from '../../types';
import { UserAvatar } from '../common/UserAvatar';
import { ThemeToggle } from '../common/ThemeToggle';
import { isNativeMobileApp } from '../../lib/mobile';

const TAB_TITLES: Record<string, string> = {
  dashboard: 'Dashboard',
  'my-courses': 'My Courses',
  courses: 'Course Catalog',
  assignments: 'Assignments',
  'assignments-admin': 'All Assignments',
  'my-submissions': 'My Submissions',
  submissions: 'Submissions',
  'submissions-admin': 'All Submissions',
  grading: 'Grading Hub',
  grades: 'Grades & GPA',
  analytics: 'Analytics',
  reports: 'System Reports',
  users: 'User Directory',
  departments: 'Departments',
  'audit-logs': 'Audit Logs',
  'visitor-logs': 'Visitor Logs',
  notifications: 'Notifications',
  'contact-authority': 'Contact Authority',
  profile: 'My Profile',
  settings: 'Settings',
};

interface HeaderProps {
  onToggleMobileSidebar: () => void;
  activeTab: string;
  setActiveTab: (tab: string) => void;
  onOpenQuickSubmit?: () => void;
  onGoHome?: () => void;
  onScanDocument?: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  onToggleMobileSidebar,
  activeTab,
  setActiveTab,
  onGoHome,
  onScanDocument,
}) => {
  const { user, logout } = useAuth();
  const { notifications, unreadCount, markAsRead, markAllAsRead, deleteNotification, clearAll } =
    useNotifications();

  const [notifOpen, setNotifOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);

  const notifRef = useRef<HTMLDivElement>(null);
  const profileRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (notifRef.current && !notifRef.current.contains(event.target as Node)) {
        setNotifOpen(false);
      }
      if (profileRef.current && !profileRef.current.contains(event.target as Node)) {
        setProfileOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  if (!user) return null;

  const roleLabels: Record<UserRole, { label: string; badge: string; icon: any; portalName: string }> = {
    admin: {
      label: 'Administrator',
      badge: 'bg-purple-100 text-purple-800 border-purple-300 dark:bg-purple-950/70 dark:text-purple-300 dark:border-purple-800',
      icon: Shield,
      portalName: 'Admin Portal',
    },
    faculty: {
      label: 'Faculty / Teacher',
      badge: 'bg-blue-100 text-blue-800 border-blue-300 dark:bg-blue-950/70 dark:text-blue-300 dark:border-blue-800',
      icon: BookOpen,
      portalName: 'Teacher Portal',
    },
    student: {
      label: 'Student',
      badge: 'bg-emerald-100 text-emerald-800 border-emerald-300 dark:bg-emerald-950/70 dark:text-emerald-300 dark:border-emerald-800',
      icon: GraduationCap,
      portalName: 'Student Portal',
    },
  };

  const currentRoleConfig = roleLabels[user.role];
  const isOnline = user.status === 'active';
  const isNative = isNativeMobileApp();
  const activeTabTitle = TAB_TITLES[activeTab] || 'Scholaris';

  return (
    <header id="app-header" className="sticky top-0 z-30 pt-safe bg-white/95 dark:bg-slate-900/95 backdrop-blur border-b border-slate-200 dark:border-slate-800 transition-colors">
      <div className="h-16 px-3 sm:px-6 flex items-center justify-between gap-2 sm:gap-4">
        {/* Left: Mobile Toggle & App Identity */}
        <div className="flex items-center gap-2 sm:gap-3 flex-1 min-w-0">
          <button
            id="mobile-sidebar-toggle-btn"
            onClick={onToggleMobileSidebar}
            className="p-2 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 lg:hidden focus:outline-none focus:ring-2 focus:ring-blue-500 shrink-0"
            aria-label="Toggle navigation menu"
          >
            <Menu className="w-5 h-5" />
          </button>

          <button
            id="header-scholaris-home-btn"
            type="button"
            onClick={onGoHome || (() => setActiveTab('dashboard'))}
            title={onGoHome ? 'Go to Scholaris Home Page (stay signed in)' : 'Go to Dashboard'}
            className="flex items-center gap-2 sm:gap-2.5 text-left rounded-xl p-1 -ml-1 hover:bg-slate-100/80 dark:hover:bg-slate-800/70 transition-colors cursor-pointer group focus:outline-none focus:ring-2 focus:ring-blue-500 min-w-0"
          >
            <div className="relative w-9 h-9 rounded-xl overflow-hidden shadow-xs border border-slate-200/80 dark:border-slate-700 bg-white flex items-center justify-center p-0.5 group-hover:scale-105 transition-transform shrink-0">
              <img
                src={webpageLogo}
                alt="Scholaris Crest"
                className="w-full h-full object-cover rounded-[9px]"
                referrerPolicy="no-referrer"
              />
            </div>
            <div className="sm:hidden min-w-0">
              <p className="text-sm font-bold tracking-tight text-slate-900 dark:text-white truncate">
                {activeTabTitle}
              </p>
              <p className="text-[10px] font-medium text-slate-500 dark:text-slate-400 truncate">
                Scholaris • {currentRoleConfig.portalName}
              </p>
            </div>
            <div className="hidden sm:block">
              <h1 className="text-base font-bold tracking-tight text-slate-900 dark:text-white leading-none flex items-center gap-1.5 font-serif group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-colors">
                Scholaris
                <span className="text-[9px] font-sans font-semibold px-1.5 py-0.5 rounded bg-blue-100 dark:bg-blue-950 text-blue-700 dark:text-blue-300">
                  {currentRoleConfig.portalName}
                </span>
              </h1>
              <p className="text-[10px] font-medium text-slate-500 dark:text-slate-400 mt-0.5">
                {isNative ? activeTabTitle : 'Online Assignment Submission System • Home'}
              </p>
            </div>
          </button>
        </div>

        {/* Center/Right Controls */}
        <div className="flex items-center gap-1.5 sm:gap-3 shrink-0">
          {/* Authenticated Role Badge & Active Status Indicator */}
          <div className={isNative ? 'hidden sm:flex items-center gap-2' : 'flex items-center gap-1.5 sm:gap-2'}>
            <div
              id="header-authenticated-role-badge"
              className={`inline-flex items-center gap-1.5 px-2 sm:px-2.5 py-1 rounded-lg border text-xs font-semibold shadow-xs ${currentRoleConfig.badge}`}
            >
              <currentRoleConfig.icon className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">{currentRoleConfig.label}</span>
            </div>

            {/* Active / Online Live Indicator */}
            <div
              id="header-user-active-status"
              className={`inline-flex items-center gap-1.5 px-2 sm:px-2.5 py-1 rounded-lg border text-[11px] font-medium shadow-xs ${
                isOnline
                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800'
                  : 'bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-800 dark:text-slate-400 dark:border-slate-700'
              }`}
              title={isOnline ? 'Account is currently Active & Online' : 'Account is Non-Active'}
            >
              <span className="relative flex h-2 w-2">
                {isOnline && (
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                )}
                <span
                  className={`relative inline-flex rounded-full h-2 w-2 ${
                    isOnline ? 'bg-emerald-500' : 'bg-slate-400'
                  }`}
                ></span>
              </span>
              <span className="hidden sm:inline font-semibold">{isOnline ? 'Active' : 'Non-Active'}</span>
            </div>
          </div>

          {/* Notifications Bell */}
          <div className="relative" ref={notifRef}>
            <motion.button
              whileTap={{ scale: 0.92 }}
              id="notifications-dropdown-btn"
              onClick={() => {
                const next = !notifOpen;
                setNotifOpen(next);
                if (next && user) {
                  void storage.refreshNotificationsFromServer(user.id, user.role);
                }
              }}
              className="relative p-2 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors focus:outline-none focus:ring-2 focus:ring-blue-500 cursor-pointer"
              aria-label="Notifications"
            >
              <Bell className="w-5 h-5" />
              {unreadCount > 0 && (
                <motion.span
                  initial={{ scale: 0 }}
                  animate={{ scale: 1 }}
                  id="unread-notifications-badge"
                  className="absolute top-1.5 right-1.5 w-4 h-4 rounded-full bg-rose-500 text-[10px] font-bold text-white flex items-center justify-center animate-pulse"
                >
                  {unreadCount > 9 ? '9+' : unreadCount}
                </motion.span>
              )}
            </motion.button>

            <AnimatePresence>
              {notifOpen && (
                <motion.div
                  initial={{ opacity: 0, scale: 0.95, y: -4 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.95, y: -4 }}
                  transition={{ duration: 0.15, ease: 'easeOut' }}
                  id="notifications-popover"
                  className="absolute right-0 mt-2 w-80 sm:w-96 rounded-2xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 shadow-2xl z-50 overflow-hidden origin-top-right"
                >
                  <div className="p-3.5 border-b border-slate-100 dark:border-slate-700/60 flex items-center justify-between bg-slate-50/50 dark:bg-slate-800/50">
                    <div className="flex items-center gap-2">
                      <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Notifications</h3>
                      {unreadCount > 0 && (
                        <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-blue-100 dark:bg-blue-900/50 text-blue-700 dark:text-blue-300">
                          {unreadCount} new
                        </span>
                      )}
                    </div>
                    {unreadCount > 0 && (
                      <button
                        id="mark-all-read-btn"
                        onClick={() => markAllAsRead()}
                        className="text-xs text-blue-600 dark:text-blue-400 hover:underline flex items-center gap-1 font-medium cursor-pointer"
                      >
                        <CheckCheck className="w-3.5 h-3.5" />
                        Mark all read
                      </button>
                    )}
                  </div>

                  <div className="max-h-80 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-700/50">
                    {notifications.length === 0 ? (
                      <div className="p-8 text-center text-xs text-slate-400 dark:text-slate-500">
                        No notifications yet.
                      </div>
                    ) : (
                      notifications.map((n) => (
                        <div
                          key={n.id}
                          id={`notif-item-${n.id}`}
                          onClick={() => {
                            markAsRead(n.id);
                            if (n.actionTab) {
                              setActiveTab(n.actionTab);
                              setNotifOpen(false);
                            }
                          }}
                          className={`p-3.5 text-left cursor-pointer transition-colors hover:bg-slate-50 dark:hover:bg-slate-700/40 ${
                            !n.isRead ? 'bg-blue-50/40 dark:bg-blue-950/20' : ''
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <p className={`text-xs ${!n.isRead ? 'font-bold text-slate-900 dark:text-white' : 'font-medium text-slate-700 dark:text-slate-300'}`}>
                              {n.title}
                            </p>
                            <div className="flex items-center gap-1.5 shrink-0">
                              {!n.isRead && (
                                <span className="w-2 h-2 rounded-full bg-blue-600 mt-0.5" />
                              )}
                              <button
                                type="button"
                                id={`header-notif-delete-${n.id}`}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  deleteNotification(n.id);
                                }}
                                aria-label="Delete notification"
                                title="Delete notification"
                                className="p-1 rounded-md text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
                            {n.message}
                          </p>
                          <p className="text-[10px] text-slate-400 mt-1.5 font-medium">
                            {new Date(n.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} • {new Date(n.createdAt).toLocaleDateString([], { month: 'short', day: 'numeric' })}
                          </p>
                        </div>
                      ))
                    )}
                  </div>

                  <div className="p-2 border-t border-slate-100 dark:border-slate-700/60 bg-slate-50 dark:bg-slate-800/40 space-y-1">
                    <button
                      id="header-view-all-notifs-btn"
                      onClick={() => {
                        setActiveTab('notifications');
                        setNotifOpen(false);
                      }}
                      className="w-full py-1.5 px-3 rounded-lg text-xs font-semibold text-center text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/40 transition-colors cursor-pointer"
                    >
                      View All Notifications
                    </button>
                    <button
                      type="button"
                      id="header-delete-all-notifs-btn"
                      onClick={() => clearAll()}
                      disabled={notifications.length === 0}
                      className="w-full py-1.5 px-3 rounded-lg text-xs font-semibold text-center text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors flex items-center justify-center gap-1.5 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Delete All Notifications
                    </button>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {isNative && (
            <>
              {onScanDocument && (
                <button type="button" onClick={onScanDocument} aria-label="Scan document" className="grid size-10 place-items-center rounded-lg text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800">
                  <ScanText className="size-5" aria-hidden="true" />
                </button>
              )}
              <button type="button" onClick={() => setActiveTab('settings')} aria-label="Settings" aria-current={activeTab === 'settings' ? 'page' : undefined} className="grid size-10 place-items-center rounded-lg text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800">
                <Settings className="size-5" aria-hidden="true" />
              </button>
            </>
          )}

          <ThemeToggle
            id="header-theme-toggle-btn"
            variant="button"
            className={`h-9 w-9 !p-2 rounded-xl ${isNative ? '!hidden sm:!inline-flex' : ''}`}
          />

          {/* User Profile Dropdown */}
          <div className="relative" ref={profileRef}>
            <motion.button
              whileTap={{ scale: 0.96 }}
              id="profile-dropdown-btn"
              onClick={() => setProfileOpen(!profileOpen)}
              className="flex items-center gap-2 p-1.5 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors focus:outline-none focus:ring-2 focus:ring-blue-500 cursor-pointer"
              aria-label="User profile menu"
            >
              <UserAvatar
                src={user.avatarUrl}
                name={user.name}
                size="md"
                className="border border-slate-200 dark:border-slate-700"
              />
              <div className="hidden lg:block text-left">
                <p className="text-xs font-semibold text-slate-800 dark:text-slate-200 leading-tight">
                  {user.name}
                </p>
                <p className="text-[10px] text-slate-400 dark:text-slate-400 leading-none mt-0.5">
                  {user.studentIdNumber || user.employeeIdNumber || user.email}
                </p>
              </div>
              <ChevronDown className={`w-3.5 h-3.5 text-slate-400 hidden sm:block transition-transform ${profileOpen ? 'rotate-180' : ''}`} />
            </motion.button>

            <AnimatePresence>
              {profileOpen && (
                <motion.div
                  initial={{ opacity: 0, scale: 0.95, y: -4 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.95, y: -4 }}
                  transition={{ duration: 0.15, ease: 'easeOut' }}
                  id="profile-dropdown-menu"
                  className="absolute right-0 mt-2 w-56 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 shadow-xl py-1.5 z-50 origin-top-right"
                >
                  <div className="px-3.5 py-2.5 border-b border-slate-100 dark:border-slate-700/60 mb-1">
                    <p className="text-xs font-bold text-slate-900 dark:text-white">{user.name}</p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">{user.email}</p>
                    <span className="inline-block mt-1 text-[10px] font-semibold px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-700 text-slate-700 dark:text-slate-300">
                      {user.departmentName}
                    </span>
                  </div>

                  <button
                    id="profile-menu-profile-btn"
                    onClick={() => {
                      setActiveTab('profile');
                      setProfileOpen(false);
                    }}
                    className="w-full text-left px-3.5 py-2 text-xs text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700/50 flex items-center gap-2 cursor-pointer"
                  >
                    <UserIcon className="w-4 h-4 text-slate-400" />
                    My Profile
                  </button>

                  <button
                    id="profile-menu-settings-btn"
                    onClick={() => {
                      setActiveTab('settings');
                      setProfileOpen(false);
                    }}
                    className="w-full text-left px-3.5 py-2 text-xs text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700/50 flex items-center gap-2 cursor-pointer"
                  >
                    <Settings className="w-4 h-4 text-slate-400" />
                    Settings & Preferences
                  </button>

                  <button
                    id="profile-menu-logout-btn"
                    onClick={() => {
                      logout();
                      setProfileOpen(false);
                    }}
                    className="w-full text-left px-3.5 py-2 text-xs text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/20 flex items-center gap-2 font-medium cursor-pointer"
                  >
                    <LogOut className="w-4 h-4" />
                    Sign Out
                  </button>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>
      </div>
    </header>
  );
};
