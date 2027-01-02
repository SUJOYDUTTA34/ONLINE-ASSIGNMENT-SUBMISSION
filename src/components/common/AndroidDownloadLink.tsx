import { useEffect, useState } from 'react';
import { CheckCircle2, Download, Loader2, Smartphone } from 'lucide-react';
import { ANDROID_APK_DOWNLOAD_URL, isNativeMobileApp, openExternalUrl } from '../../lib/mobile';

interface AndroidDownloadLinkProps {
  placement: 'hero' | 'menu';
  onDownload?: () => void;
}

export function AndroidDownloadLink({ placement, onDownload }: AndroidDownloadLinkProps) {
  const inHero = placement === 'hero';
  const [downloadState, setDownloadState] = useState<'idle' | 'downloading' | 'started'>('idle');

  useEffect(() => {
    if (downloadState !== 'downloading') return;
    const readyTimer = window.setTimeout(() => setDownloadState('started'), 900);
    return () => window.clearTimeout(readyTimer);
  }, [downloadState]);

  useEffect(() => {
    if (downloadState !== 'started') return;
    const resetTimer = window.setTimeout(() => setDownloadState('idle'), 2400);
    return () => window.clearTimeout(resetTimer);
  }, [downloadState]);

  const resolvedDownloadUrl =
    ANDROID_APK_DOWNLOAD_URL.startsWith('/') && isNativeMobileApp()
      ? `https://online-assignment-submission.sujoydutta830.workers.dev${ANDROID_APK_DOWNLOAD_URL}`
      : ANDROID_APK_DOWNLOAD_URL;

  const isSuccess = downloadState === 'started';
  const isBusy = downloadState === 'downloading';

  return (
    <a
      id={inHero ? 'hero-download-android-apk-btn' : 'mobile-nav-download-apk-btn'}
      href={resolvedDownloadUrl}
      download="Scholaris.apk"
      onClick={(event) => {
        setDownloadState('downloading');
        if (isNativeMobileApp()) {
          // Let the browser handle the APK download outside the app's WebView.
          event.preventDefault();
          void openExternalUrl(resolvedDownloadUrl);
        }
        onDownload?.();
      }}
      className={`items-center justify-center gap-2 text-xs font-semibold transition-all duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#874FFF] ${
        inHero
          ? isSuccess
            ? 'inline-flex py-1.5 px-1 text-emerald-300 underline-offset-4 hover:underline'
            : 'inline-flex py-1.5 px-1 text-[#DDD2FF] hover:text-white underline-offset-4 hover:underline'
          : isSuccess
          ? 'flex w-full min-h-12 px-4 py-3 rounded-xl border border-emerald-500 bg-emerald-600 text-white'
          : 'flex w-full min-h-12 px-4 py-3 rounded-xl border border-[#874FFF]/35 bg-[#1B123F] text-white hover:bg-[#271B5B]'
      }`}
    >
      {!inHero && <Smartphone aria-hidden="true" className="size-4 shrink-0 text-[#F97316]" />}
      <span>
        {isSuccess
          ? 'Download Started'
          : isBusy
          ? 'Starting Download…'
          : 'Download Android App'}
      </span>
      {isSuccess ? (
        <CheckCircle2 aria-hidden="true" className="size-4 shrink-0 text-white" />
      ) : isBusy ? (
        <Loader2 aria-hidden="true" className="size-4 shrink-0 animate-spin" />
      ) : (
        <Download aria-hidden="true" className="size-4 shrink-0 opacity-85" />
      )}
    </a>
  );
}
