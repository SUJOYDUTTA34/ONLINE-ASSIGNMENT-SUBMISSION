import React, { useEffect, useRef } from 'react';
import { EllipsisVertical, WifiOff, ArrowRight } from 'lucide-react';
import { AuthForm } from '@/components/ui/premium-auth';
import { ShinyButton } from '@/components/ui/shiny-button';
import { DuskScrollStage } from '../common/DuskScrollStage';
import { AndroidDownloadLink } from '../common/AndroidDownloadLink';
import { ThemeToggle } from '../common/ThemeToggle';
import { storage } from '../../services/storage';
import { registerAndroidBackHandler, useNetworkStatus } from '../../lib/mobile';
import scholarisLogo from '../../assets/images/scholaris-logo.jpg';

interface MobileAppEntryProps {
  onOpenForgotPassword: () => void;
  onBrowsePortal: () => void;
}

export const MobileAppEntry: React.FC<MobileAppEntryProps> = ({
  onOpenForgotPassword,
  onBrowsePortal,
}) => {
  const { isOnline } = useNetworkStatus();
  const menuRef = useRef<HTMLDivElement>(null);
  const authCardRef = useRef<HTMLDivElement>(null);
  const stats = storage.getSystemStats();

  useEffect(() => registerAndroidBackHandler(() => {
    const menu = menuRef.current;
    if (!menu?.matches(':popover-open')) return false;
    menu.hidePopover();
    return true;
  }), []);

  return (
    <div className="min-h-dvh bg-[#F8F5FF] dark:bg-[#0B091E] text-[#1B133A] dark:text-[#F8F5FF] flex flex-col pt-safe safe-inline font-body">
      {/* Native-style top app bar (8px Grid + 60-30-10) */}
      <header className="px-4 sm:px-6 py-4 has-[:popover-open]:mb-12 flex items-center justify-between border-b border-[#5427B4]/15 dark:border-[#874FFF]/25 bg-[#F8F5FF]/95 dark:bg-[#0B091E]/95 backdrop-blur-md sticky top-0 z-20">
        <div className="flex items-center gap-4">
          <div className="w-10 h-10 rounded-xl overflow-hidden border border-[#5427B4]/25 dark:border-[#874FFF]/40 bg-white p-0.5 shadow-xs">
            <img
              src={scholarisLogo}
              alt="Scholaris Crest"
              className="w-full h-full object-cover rounded-[8px]"
            />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="font-display text-base font-bold tracking-tight text-[#1B133A] dark:text-[#F8F5FF] leading-none">
                Scholaris
              </span>
              <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-[#ECE6FF] dark:bg-[#241054] text-[#5427B4] dark:text-[#C4B5FD]">
                Mobile App
              </span>
            </div>
            <p className="text-xs text-[#4C3F78] dark:text-[#CFC3F7] mt-1 leading-none">
              Academic Assignment Portal
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <ThemeToggle id="mobile-auth-theme-toggle" variant="button" />
          <button
            type="button"
            aria-label="More options"
            popoverTarget="mobile-app-options"
            className="p-2 rounded-xl text-[#35177A] dark:text-[#DDD2FF] hover:bg-[#ECE6FF] dark:hover:bg-[#241054] cursor-pointer"
          >
            <EllipsisVertical className="w-5 h-5" />
          </button>
          <div
            ref={menuRef}
            id="mobile-app-options"
            popover="auto"
            className="fixed inset-auto top-[calc(var(--app-safe-top)+4rem)] end-4 m-0 max-w-[calc(100vw-2rem)] rounded-lg bg-transparent shadow-xl"
          >
            <AndroidDownloadLink placement="menu" onDownload={() => menuRef.current?.hidePopover()} />
          </div>
        </div>
      </header>

      {!isOnline && (
        <div className="px-4 py-2 bg-amber-500/15 border-b border-amber-500/30 text-amber-800 dark:text-amber-300 text-xs font-semibold flex items-center justify-center gap-2">
          <WifiOff className="w-4 h-4 shrink-0" />
          <span>Offline mode — showing saved data</span>
        </div>
      )}

      {/* Main Mobile App Entry Stage: 3D Hero + Night-to-Day Scroll + Sign-In Card */}
      <main className="flex-1 overflow-y-auto px-4 sm:px-6 pt-4 pb-[calc(2rem+var(--app-safe-bottom))] max-w-6xl mx-auto w-full">
        <DuskScrollStage
          id="mobile-entry-stage"
          eyebrow="Scholaris Mobile"
          headline="Scholaris App"
          subtitle="Track coursework, upload assignments with SHA-256 verification, and receive real-time faculty feedback."
          horizonTitle="Night Study to Daytime Grading"
          horizonSubtitle="Scroll smoothly to transition into sign in and portal tools."
          hero3D={{
            totalSubmissions: stats.totalSubmissions,
            totalCourses: stats.totalCourses,
            title: 'Scholaris 3D App',
            subtitle: 'Cursor & Touch Reactive Vault',
            badgeLabel: 'App Ready',
            footerLeft: 'Real-Time DB Sync',
          }}
          actions={
            <>
              <ShinyButton
                variant="cta"
                size="md"
                onClick={() => authCardRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' })}
                icon={<ArrowRight className="w-4 h-4 rtl:rotate-180" />}
                iconPosition="right"
              >
                Sign In to Workspace
              </ShinyButton>
              <ShinyButton
                variant="outline"
                size="md"
                onClick={onBrowsePortal}
                className="bg-white/10 hover:bg-white/20 text-[#F8F5FF] border-[#874FFF]/50 hover:border-[#F8F5FF]/70"
              >
                Browse Public Portal
              </ShinyButton>
            </>
          }
        >
          <div ref={authCardRef} className="w-full max-w-md mx-auto py-2">
            <AuthForm
              defaultMode="login"
              showCloseButton={false}
              showThemeToggle={false}
              showLogo={false}
              onOpenForgotPassword={onOpenForgotPassword}
            />
            <div className="flex justify-center mt-4">
              <ShinyButton
                type="button"
                variant="secondary"
                size="md"
                onClick={onBrowsePortal}
                icon={<ArrowRight className="w-4 h-4 rtl:rotate-180" />}
                iconPosition="right"
              >
                Browse public portal
              </ShinyButton>
            </div>
          </div>
        </DuskScrollStage>
      </main>
    </div>
  );
};
