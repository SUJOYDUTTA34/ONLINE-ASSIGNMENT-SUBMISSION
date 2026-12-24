import { useEffect, useState } from 'react';
import { Capacitor, registerPlugin } from '@capacitor/core';
import { App as CapApp } from '@capacitor/app';
import { Browser } from '@capacitor/browser';
import { Network } from '@capacitor/network';
import { SplashScreen } from '@capacitor/splash-screen';
import { StatusBar, Style } from '@capacitor/status-bar';

export const ANDROID_APK_DOWNLOAD_URL =
  ((import.meta as any).env?.VITE_ANDROID_APK_URL || '').trim() ||
  'https://raw.githubusercontent.com/SUJOYDUTTA34/ONLINE-ASSIGNMENT-SUBMISSION/main/public/downloads/Scholaris.apk';

export const ONBOARDING_SEEN_KEY = 'scholaris_onboarding_seen_v1';

export interface MobileDeepLinkTarget {
  tab: string;
  assignmentId?: string;
  submissionId?: string;
}

const backHandlers: Array<() => boolean> = [];
const deepLinkListeners = new Set<(target: MobileDeepLinkTarget) => void>();
let bridgeInitialized = false;
let splashHidden = false;
let lastRootBackAt = 0;
let exitPromptCallback: (() => void) | null = null;

const portalFiles = registerPlugin<{
  begin(): Promise<void>;
  append(options: { chunk: string }): Promise<void>;
  save(options: { filename: string; mimeType: string }): Promise<void>;
  clear(): Promise<void>;
  printReceipt(): Promise<void>;
}>('PortalFiles');

export function downloadPortalFile(file: Blob | string, filename: string): void {
  const external = typeof file === 'string' && !/^(data|blob):/i.test(file);
  if (getMobilePlatform() === 'android') {
    if (external) {
      const url = new URL(file, document.baseURI);
      if (url.protocol === 'https:' || url.protocol === 'http:') void openExternalUrl(url.href);
      return;
    }
    void (async () => {
      const blob = typeof file === 'string' ? await (await fetch(file)).blob() : file;
      await portalFiles.begin();
      try {
        const chunkSize = 32 * 1024;
        for (let offset = 0; offset < blob.size; offset += chunkSize) {
          const bytes = new Uint8Array(await blob.slice(offset, offset + chunkSize).arrayBuffer());
          await portalFiles.append({ chunk: btoa(String.fromCharCode(...bytes)) });
        }
        await portalFiles.save({ filename, mimeType: blob.type.split(';')[0] || 'application/octet-stream' });
      } finally {
        await portalFiles.clear();
      }
    })().catch(() => window.alert('Could not save this file. Please try again.'));
    return;
  }

  const url = typeof file === 'string' ? file : URL.createObjectURL(file);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  if (external) {
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
  }
  link.click();
  if (typeof file !== 'string') setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function printPortalReceipt(): void {
  if (getMobilePlatform() === 'android') {
    void portalFiles.printReceipt().catch(() => window.alert('Could not open the print dialog.'));
  } else {
    window.print();
  }
}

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

export function hasSeenMobileOnboarding(): boolean {
  try {
    return localStorage.getItem(ONBOARDING_SEEN_KEY) === '1';
  } catch {
    return false;
  }
}

export function markMobileOnboardingSeen(): void {
  try {
    localStorage.setItem(ONBOARDING_SEEN_KEY, '1');
  } catch {}
}

/**
 * Hides the native splash screen smoothly once session state has resolved.
 */
export function hideNativeSplashScreen(): void {
  if (splashHidden || !isNativeMobileApp()) return;
  splashHidden = true;
  void SplashScreen.hide({ fadeOutDuration: 250 }).catch(() => {});
}

/**
 * Registers a callback used to show the "Press back again to exit" toast on root dashboard.
 */
export function registerExitPromptHandler(cb: (() => void) | null): void {
  exitPromptCallback = cb;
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
      downloadPortalFile(url, downloadFilename || 'download');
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
 * Parses notification / app deep links (e.g. ?tab=assignments&assignmentId=asg-1 or scholaris://grades).
 */
export function parseMobileDeepLink(rawUrl: string): MobileDeepLinkTarget | null {
  if (!rawUrl) return null;
  try {
    const parsed = new URL(rawUrl, 'https://localhost');
    const tabParam = (parsed.searchParams.get('tab') || parsed.searchParams.get('screen') || '').trim();
    const assignmentId = (parsed.searchParams.get('assignmentId') || '').trim() || undefined;
    const submissionId = (parsed.searchParams.get('submissionId') || '').trim() || undefined;

    const pathSegments = parsed.pathname
      .replace(/^\/+|\/+$/g, '')
      .split('/')
      .filter(Boolean);
    const hostSegment =
      parsed.protocol !== 'http:' && parsed.protocol !== 'https:'
        ? parsed.hostname
        : '';
    const routeHint = (tabParam || hostSegment || pathSegments[0] || '').toLowerCase();

    const allowedTabs = new Map<string, string>([
      ['assignment', 'assignments'],
      ['assignments', 'assignments'],
      ['submission', 'submissions'],
      ['submissions', 'submissions'],
      ['my-submissions', 'my-submissions'],
      ['grade', 'grades'],
      ['grades', 'grades'],
      ['grading', 'grading'],
      ['feedback', 'feedback'],
      ['faculty-feedback', 'feedback'],
      ['notifications', 'notifications'],
      ['courses', 'my-courses'],
      ['my-courses', 'my-courses'],
    ]);

    const resolvedTab =
      allowedTabs.get(routeHint) ||
      (assignmentId ? 'assignments' : submissionId ? 'submissions' : '');

    if (!resolvedTab) return null;
    return {
      tab: resolvedTab,
      assignmentId: assignmentId || (routeHint === 'assignment' ? pathSegments[1] : undefined),
      submissionId: submissionId || (routeHint === 'submission' ? pathSegments[1] : undefined),
    };
  } catch {
    return null;
  }
}

export function getInitialDeepLinkFromWindow(): MobileDeepLinkTarget | null {
  if (typeof window === 'undefined') return null;
  return parseMobileDeepLink(window.location.href);
}

export function subscribeDeepLinks(
  listener: (target: MobileDeepLinkTarget) => void
): () => void {
  deepLinkListeners.add(listener);
  return () => {
    deepLinkListeners.delete(listener);
  };
}

function emitDeepLink(target: MobileDeepLinkTarget) {
  deepLinkListeners.forEach((cb) => {
    try {
      cb(target);
    } catch {}
  });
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
 * Reactive online/offline hook combining @capacitor/network with browser navigator.onLine.
 */
export function useNetworkStatus(): { isOnline: boolean; connectionType: string } {
  const [status, setStatus] = useState<{ isOnline: boolean; connectionType: string }>(() => ({
    isOnline: typeof navigator !== 'undefined' ? navigator.onLine !== false : true,
    connectionType: 'unknown',
  }));

  useEffect(() => {
    let active = true;
    let handle: { remove: () => Promise<void> } | null = null;

    const handleOnline = () => {
      if (active) setStatus((prev) => ({ ...prev, isOnline: true }));
    };
    const handleOffline = () => {
      if (active) setStatus({ isOnline: false, connectionType: 'none' });
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    if (isNativeMobileApp()) {
      void Network.getStatus()
        .then((s) => {
          if (active) {
            setStatus({ isOnline: s.connected, connectionType: s.connectionType });
          }
        })
        .catch(() => {});

      void Network.addListener('networkStatusChange', (s) => {
        if (active) {
          setStatus({ isOnline: s.connected, connectionType: s.connectionType });
        }
      })
        .then((h) => {
          handle = h;
        })
        .catch(() => {});
    }

    return () => {
      active = false;
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      if (handle) {
        void handle.remove().catch(() => {});
      }
    };
  }, []);

  return status;
}

/**
 * Initializes native mobile lifecycle bridges (StatusBar, SplashScreen fallback, deep links, Android back button).
 */
export function initMobileBridge(): void {
  if (typeof window === 'undefined' || bridgeInitialized) return;
  bridgeInitialized = true;

  if (!isNativeMobileApp()) return;

  document.documentElement.classList.add('native-mobile-app');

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

  // Safety fallback in case splash screen was not hidden by App mount
  window.setTimeout(() => {
    hideNativeSplashScreen();
  }, 6000);

  void CapApp.getLaunchUrl()
    .then((res) => {
      const target = res?.url ? parseMobileDeepLink(res.url) : null;
      if (target) emitDeepLink(target);
    })
    .catch(() => {});

  void CapApp.addListener('appUrlOpen', ({ url }) => {
    const target = parseMobileDeepLink(url);
    if (target) emitDeepLink(target);
  });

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

    const now = Date.now();
    if (now - lastRootBackAt < 2000) {
      void CapApp.exitApp().catch(() => {
        void CapApp.minimizeApp().catch(() => {});
      });
      return;
    }

    lastRootBackAt = now;
    if (exitPromptCallback) {
      exitPromptCallback();
    }
  });
}
