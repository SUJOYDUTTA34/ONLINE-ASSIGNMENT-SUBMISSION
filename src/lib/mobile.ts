import { Capacitor } from '@capacitor/core';
import { App as CapApp } from '@capacitor/app';
import { Browser } from '@capacitor/browser';
import { SplashScreen } from '@capacitor/splash-screen';
import { StatusBar, Style } from '@capacitor/status-bar';

export const ANDROID_APK_DOWNLOAD_URL =
  ((import.meta as any).env?.VITE_ANDROID_APK_URL || '').trim() ||
  'https://github.com/SUJOYDUTTA34/ONLINE-ASSIGNMENT-SUBMISSION/releases/latest/download/Scholaris.apk';

const backHandlers: Array<() => boolean> = [];
let bridgeInitialized = false;

/**
 * Returns true when running inside a native Capacitor mobile shell (Android / iOS).
 */
export function isNativeMobileApp(): boolean {
  try {
    return Capacitor.isNativePlatform();
  } catch {
    return false;
  }
}

/**
 * Returns the active Capacitor platform ('android' | 'ios' | 'web').
 */
export function getMobilePlatform(): 'android' | 'ios' | 'web' {
  try {
    const platform = Capacitor.getPlatform();
    if (platform === 'android' || platform === 'ios') return platform;
    return 'web';
  } catch {
    return 'web';
  }
}

/**
 * Opens an external URL in Chrome Custom Tabs on native Android/iOS, or in a new tab on web.
 */
export async function openExternalUrl(url: string): Promise<void> {
  if (!url || typeof window === 'undefined') return;

  if (isNativeMobileApp() && /^https?:\/\//i.test(url)) {
    try {
      await Browser.open({ url, toolbarColor: '#1e3a8a' });
      return;
    } catch {
      // Fall through to window.open if Browser plugin is unavailable
    }
  }

  window.open(url, '_blank', 'noopener,noreferrer');
}

/**
 * Safely opens an authenticated file preview or download without navigating the WebView away.
 */
export function openFileUrl(
  url: string,
  mode: 'preview' | 'download' = 'preview',
  downloadFilename?: string
): void {
  if (!url || typeof window === 'undefined') return;

  if (url.startsWith('data:') || url.startsWith('blob:')) {
    if (mode === 'download') {
      const link = document.createElement('a');
      link.href = url;
      link.download = downloadFilename || 'download';
      link.click();
      return;
    }
    window.open(url, '_blank', 'noopener,noreferrer');
    return;
  }

  if (isNativeMobileApp()) {
    void openExternalUrl(url);
    return;
  }

  if (mode === 'download') {
    window.location.href = url;
    return;
  }

  window.open(url, '_blank', 'noopener,noreferrer');
}

/**
 * Syncs native Android status bar icon brightness and background color with app theme.
 */
export function syncMobileStatusBar(isDark: boolean): void {
  if (!isNativeMobileApp()) return;
  void StatusBar.setStyle({ style: isDark ? Style.Dark : Style.Light }).catch(() => {});
  void StatusBar.setBackgroundColor({ color: isDark ? '#0f172a' : '#ffffff' }).catch(() => {});
}

/**
 * Registers a LIFO Android hardware back-button handler. Return true if the press was consumed.
 */
export function registerAndroidBackHandler(handler: () => boolean): () => void {
  backHandlers.push(handler);
  return () => {
    const idx = backHandlers.lastIndexOf(handler);
    if (idx !== -1) {
      backHandlers.splice(idx, 1);
    }
  };
}

/**
 * Initializes native mobile lifecycle bridges (StatusBar, SplashScreen, Android back button).
 */
export function initMobileBridge(): void {
  if (typeof window === 'undefined' || bridgeInitialized) return;
  bridgeInitialized = true;

  if (!isNativeMobileApp()) return;

  const currentDark =
    document.documentElement.classList.contains('dark') ||
    localStorage.getItem('theme') === 'dark';
  syncMobileStatusBar(currentDark);

  window.addEventListener('theme-changed', (ev: Event) => {
    const customEv = ev as CustomEvent<{ isDark?: boolean }>;
    const nextDark =
      typeof customEv.detail?.isDark === 'boolean'
        ? customEv.detail.isDark
        : document.documentElement.classList.contains('dark');
    syncMobileStatusBar(nextDark);
  });

  void SplashScreen.hide({ fadeOutDuration: 250 }).catch(() => {});

  void CapApp.addListener('backButton', ({ canGoBack }) => {
    for (let i = backHandlers.length - 1; i >= 0; i--) {
      try {
        if (backHandlers[i]()) return;
      } catch {
        // Ignore handler errors and continue unwinding
      }
    }

    if (canGoBack) {
      window.history.back();
      return;
    }

    void CapApp.minimizeApp().catch(() => {});
  });
}
