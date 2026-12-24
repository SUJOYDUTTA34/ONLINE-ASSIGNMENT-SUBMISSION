import { Download, Smartphone } from 'lucide-react';
import { ANDROID_APK_DOWNLOAD_URL, isNativeMobileApp, openExternalUrl } from '../../lib/mobile';

interface AndroidDownloadLinkProps {
  placement: 'hero' | 'menu';
  onDownload?: () => void;
}

export function AndroidDownloadLink({ placement, onDownload }: AndroidDownloadLinkProps) {
  const inHero = placement === 'hero';

  return (
    <a
      id={inHero ? 'hero-download-android-apk-btn' : 'mobile-nav-download-apk-btn'}
      href={ANDROID_APK_DOWNLOAD_URL}
      download="Scholaris.apk"
      onClick={(event) => {
        if (isNativeMobileApp()) {
          // Let the browser handle the APK download outside the app's WebView.
          event.preventDefault();
          void openExternalUrl(event.currentTarget.href);
        }
        onDownload?.();
      }}
      className={`items-center justify-center gap-2 text-xs font-semibold border transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-500 ${
        inHero
          ? 'inline-flex min-h-11 mt-4 w-full max-w-sm sm:w-auto px-4 py-2.5 rounded-xl shadow-sm border-slate-200 bg-white text-slate-700 hover:bg-emerald-50 hover:border-emerald-300 dark:bg-slate-800 dark:border-slate-700 dark:text-slate-100 dark:hover:border-emerald-500 dark:hover:bg-slate-700'
          : 'flex w-full min-h-11 px-3 py-2.5 rounded-lg border-slate-700 bg-slate-800 text-white hover:bg-slate-700'
      }`}
    >
      <Smartphone className={inHero ? 'size-4 text-emerald-600 dark:text-emerald-400' : 'size-3.5 shrink-0 text-emerald-400'} />
      <span>Download Android App (.apk)</span>
      <Download
        className={inHero
          ? 'ml-1 box-content size-3.5 border-l border-slate-200 pl-3 text-slate-500 dark:border-slate-600 dark:text-slate-300'
          : 'size-3 shrink-0 text-slate-300'}
      />
    </a>
  );
}
