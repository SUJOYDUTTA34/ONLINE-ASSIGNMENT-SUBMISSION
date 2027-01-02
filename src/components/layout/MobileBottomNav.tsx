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
      className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-[#F8F5FF]/95 dark:bg-[#0B091E]/95 backdrop-blur-md border-t border-[#5427B4]/15 dark:border-[#874FFF]/25 pb-safe safe-inline shadow-[0_-4px_20px_rgba(11,9,30,0.12)]"
    >
      <div className="grid grid-cols-5 h-16 max-w-xl mx-auto px-2 gap-1">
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
              className={`flex flex-col items-center justify-center gap-1 rounded-2xl my-1 transition-all duration-200 cursor-pointer hover:-translate-y-0.5 active:scale-[0.95] ${
                isActive
                  ? 'text-[#5427B4] dark:text-[#C4B5FD] font-semibold'
                  : 'text-[#4C3F78]/80 dark:text-[#B8A9E8] hover:text-[#1B133A] dark:hover:text-[#F8F5FF]'
              }`}
            >
              <div
                className={`relative px-4 py-1 rounded-full transition-colors duration-200 ${
                  isActive ? 'bg-[#ECE6FF] dark:bg-[#241054]' : ''
                }`}
              >
                <Icon className="w-4.5 h-4.5" />
                {isActive && (
                  <span
                    aria-hidden="true"
                    className="absolute -top-0.5 end-1 w-1.5 h-1.5 rounded-full bg-[#D9480F]"
                  />
                )}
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
          className="flex flex-col items-center justify-center gap-1 rounded-2xl my-1 text-[#4C3F78]/80 dark:text-[#B8A9E8] hover:text-[#1B133A] dark:hover:text-[#F8F5FF] transition-all duration-200 cursor-pointer hover:-translate-y-0.5 active:scale-[0.95]"
        >
          <div className="px-4 py-1 rounded-full">
            <Menu className="w-4.5 h-4.5" />
          </div>
          <span className="text-[10px] leading-none">More</span>
        </button>
      </div>
    </nav>
  );
};
