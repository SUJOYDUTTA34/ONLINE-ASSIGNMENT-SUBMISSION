import React from 'react';
import { WifiOff } from 'lucide-react';
import { AuthForm } from '@/components/ui/premium-auth';
import { ThemeToggle } from '../common/ThemeToggle';
import { useNetworkStatus } from '../../lib/mobile';
import scholarisLogo from '../../assets/images/scholaris-logo.jpg';

interface MobileAppEntryProps {
  onOpenForgotPassword: () => void;
}

export const MobileAppEntry: React.FC<MobileAppEntryProps> = ({
  onOpenForgotPassword,
}) => {
  const { isOnline } = useNetworkStatus();

  return (
    <div className="min-h-dvh bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col pt-safe">
      {/* Native-style top app bar */}
      <header className="px-4 py-3 flex items-center justify-between border-b border-slate-200/80 dark:border-slate-800/80 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md sticky top-0 z-20">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl overflow-hidden border border-slate-200 dark:border-slate-700 bg-white p-0.5 shadow-xs">
            <img
              src={scholarisLogo}
              alt="Scholaris Crest"
              className="w-full h-full object-cover rounded-[8px]"
            />
          </div>
          <div>
            <div className="flex items-center gap-1.5">
              <span className="text-base font-bold tracking-tight text-slate-900 dark:text-white leading-none">
                Scholaris
              </span>
              <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded-full bg-blue-100 dark:bg-blue-950 text-blue-700 dark:text-blue-300">
                Mobile
              </span>
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 leading-none">
              Academic Assignment Portal
            </p>
          </div>
        </div>

        <ThemeToggle id="mobile-auth-theme-toggle" variant="button" />
      </header>

      {!isOnline && (
        <div className="px-4 py-2 bg-amber-500/15 border-b border-amber-500/30 text-amber-800 dark:text-amber-300 text-xs font-semibold flex items-center justify-center gap-2">
          <WifiOff className="w-3.5 h-3.5 shrink-0" />
          <span>Offline mode — showing saved data</span>
        </div>
      )}

      {/* Main Mobile Sign-In / Registration View */}
      <main className="flex-1 overflow-y-auto flex flex-col justify-start sm:justify-center items-center px-4 pt-4 pb-[calc(2rem+var(--app-safe-bottom))]">
        <div className="w-full max-w-md">
          <AuthForm
            defaultMode="login"
            showCloseButton={false}
            showThemeToggle={false}
            showLogo={false}
            onOpenForgotPassword={onOpenForgotPassword}
          />
        </div>
      </main>
    </div>
  );
};
