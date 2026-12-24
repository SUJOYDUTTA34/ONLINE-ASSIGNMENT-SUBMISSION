import React from 'react';
import {
  LayoutDashboard,
  BookOpen,
  FileText,
  UploadCloud,
  CheckSquare,
  BarChart3,
  Users,
  FileSpreadsheet,
  Menu,
} from 'lucide-react';
import { UserRole } from '../../types';

interface MobileBottomNavProps {
  role: UserRole;
  activeTab: string;
  onSelectTab: (tab: string) => void;
  onOpenMenu: () => void;
}

interface BottomNavItem {
  id: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  matchIds?: string[];
}

export const MobileBottomNav: React.FC<MobileBottomNavProps> = ({
  role,
  activeTab,
  onSelectTab,
  onOpenMenu,
}) => {
  const items: BottomNavItem[] =
    role === 'admin'
      ? [
          { id: 'dashboard', label: 'Home', icon: LayoutDashboard },
          { id: 'users', label: 'Users', icon: Users },
          { id: 'courses', label: 'Courses', icon: BookOpen },
          { id: 'reports', label: 'Reports', icon: FileSpreadsheet, matchIds: ['analytics'] },
        ]
      : role === 'faculty'
      ? [
          { id: 'dashboard', label: 'Home', icon: LayoutDashboard },
          { id: 'assignments', label: 'Tasks', icon: FileText },
          { id: 'submissions', label: 'Grade', icon: CheckSquare, matchIds: ['grading', 'my-submissions'] },
          { id: 'analytics', label: 'Stats', icon: BarChart3 },
        ]
      : [
          { id: 'dashboard', label: 'Home', icon: LayoutDashboard },
          { id: 'my-courses', label: 'Courses', icon: BookOpen },
          { id: 'assignments', label: 'Tasks', icon: FileText },
          { id: 'my-submissions', label: 'Uploads', icon: UploadCloud, matchIds: ['submissions'] },
        ];

  return (
    <nav
      aria-label="Mobile quick navigation"
      className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-t border-slate-200 dark:border-slate-800 pb-safe safe-inline shadow-[0_-4px_20px_rgba(15,23,42,0.08)]"
    >
      <div className="grid grid-cols-5 h-16 max-w-xl mx-auto px-1">
        {items.map((item) => {
          const Icon = item.icon;
          const isActive =
            activeTab === item.id || Boolean(item.matchIds?.includes(activeTab));

          return (
            <button
              key={item.id}
              id={`mobile-bottom-nav-${item.id}`}
              type="button"
              aria-current={isActive ? 'page' : undefined}
              onClick={() => onSelectTab(item.id)}
              className={`flex flex-col items-center justify-center gap-1 rounded-xl my-1 transition-colors cursor-pointer ${
                isActive
                  ? 'text-blue-600 dark:text-blue-400 font-semibold'
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
              }`}
            >
              <div
                className={`px-3 py-1 rounded-full transition-colors ${
                  isActive ? 'bg-blue-50 dark:bg-blue-950/60' : ''
                }`}
              >
                <Icon className="w-4.5 h-4.5" />
              </div>
              <span className="text-[10px] leading-none truncate max-w-[64px]">
                {item.label}
              </span>
            </button>
          );
        })}

        <button
          id="mobile-bottom-nav-more"
          type="button"
          onClick={onOpenMenu}
          className="flex flex-col items-center justify-center gap-1 rounded-xl my-1 text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 transition-colors cursor-pointer"
        >
          <div className="px-3 py-1 rounded-full">
            <Menu className="w-4.5 h-4.5" />
          </div>
          <span className="text-[10px] leading-none">More</span>
        </button>
      </div>
    </nav>
  );
};
