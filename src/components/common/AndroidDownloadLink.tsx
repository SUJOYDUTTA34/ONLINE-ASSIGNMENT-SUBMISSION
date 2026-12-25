import { useEffect, useState } from 'react';
import { Download, Loader2, Smartphone } from 'lucide-react';
import { ANDROID_APK_DOWNLOAD_URL, isNativeMobileApp, openExternalUrl } from '../../lib/mobile';

interface AndroidDownloadLinkProps {
  placement: 'hero' | 'menu';
  onDownload?: () => void;
}

export function AndroidDownloadLink({ placement, onDownload }: AndroidDownloadLinkProps) {
  const inHero = placement === 'hero';
  const [downloading, setDownloading] = useState(false);

  useEffect(() => {
    if (!downloading) return;
    const timer = window.setTimeout(() => setDownloading(false), 3500);
    return () => window.clearTimeout(timer);
  }, [downloading]);

  const resolvedDownloadUrl =
    ANDROID_APK_DOWNLOAD_URL.startsWith('/') && isNativeMobileApp()
      ? `https://online-assignment-submission.sujoydutta830.workers.dev${ANDROID_APK_DOWNLOAD_URL}`
      : ANDROID_APK_DOWNLOAD_URL;

  return (
    <a
      id={inHero ? 'hero-download-android-apk-btn' : 'mobile-nav-download-apk-btn'}
      href={resolvedDownloadUrl}
      download="Scholaris.apk"
      onClick={(event) => {
        setDownloading(true);
        if (isNativeMobileApp()) {
          // Let the browser handle the APK download outside the app's WebView.
          event.preventDefault();
          void openExternalUrl(resolvedDownloadUrl);
        }
        onDownload?.();
      }}
      className={`items-center justify-center gap-2 text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-500 ${
        inHero
          ? 'inline-flex min-h-11 mt-4 px-4 py-2 rounded-full bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700'
          : 'flex w-full min-h-11 px-3 py-2.5 rounded-lg border border-slate-700 bg-slate-800 text-white hover:bg-slate-700'
      }`}
    >
      {!inHero && <Smartphone aria-hidden="true" className="size-3.5 shrink-0 text-emerald-400" />}
      <span>{downloading ? 'Starting Download…' : 'Download Android App'}</span>
      {downloading ? (
        <Loader2
          aria-hidden="true"
          className={`${inHero ? 'size-3.5 shrink-0' : 'size-3 shrink-0 text-slate-300'} animate-spin`}
        />
      ) : (
        <Download aria-hidden="true" className={inHero ? 'size-3.5 shrink-0' : 'size-3 shrink-0 text-slate-300'} />
      )}
    </a>
  );
}
