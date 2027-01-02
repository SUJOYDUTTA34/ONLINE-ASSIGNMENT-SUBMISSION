import React, { useState, useEffect, Suspense, lazy } from 'react';
import { AuthProvider, useAuth } from './context/AuthContext';
import { NotificationProvider } from './context/NotificationContext';
import { initVisitorTracking } from './services/dbSync';
import { LandingPage } from './components/public/LandingPage';
import { MobileAppEntry } from './components/mobile/MobileAppEntry';
import { Eye } from 'lucide-react';
import { isPublicDestination } from './components/public/navigation';
import {
  getInitialDeepLinkFromWindow,
  hideNativeSplashScreen,
  isNativeMobileApp,
  MobileDeepLinkTarget,
  registerAndroidBackHandler,
  subscribeDeepLinks,
} from './lib/mobile';

const AuthModal = lazy(() =>
  import('./components/public/AuthModal').then((m) => ({ default: m.AuthModal }))
);
const ForgotPasswordModal = lazy(() =>
  import('./components/public/ForgotPasswordModal').then((m) => ({ default: m.ForgotPasswordModal }))
);
const Layout = lazy(() =>
  import('./components/layout/Layout').then((m) => ({ default: m.Layout }))
);

const VIEW_LANDING_KEY = 'oass_view_landing_v1';

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

class AppErrorBoundary extends React.Component<{ children: React.ReactNode }, ErrorBoundaryState> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, errorMessage: error?.message || 'Unexpected rendering error' };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    console.error('[AppErrorBoundary]', error, info?.componentStack);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-[#F8F5FF] dark:bg-[#0B091E] p-4 text-[#1B133A] dark:text-[#F8F5FF] font-body">
          <div className="max-w-md w-full rounded-2xl border border-[#5427B4]/20 dark:border-[#874FFF]/30 bg-white dark:bg-[#130E2E] p-6 shadow-xl space-y-4 text-center">
            <h1 className="font-display text-lg font-bold">Unable to display page</h1>
            <p className="text-xs text-[#4C3F78] dark:text-[#CFC3F7]">
              A browser cache or rendering issue interrupted loading. Reloading or resetting local cache should restore the portal.
            </p>
            {this.state.errorMessage && (
              <p className="text-[11px] font-mono bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 p-2 rounded-lg break-words">
                {this.state.errorMessage}
              </p>
            )}
            <div className="flex flex-col sm:flex-row gap-2 pt-2">
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="flex-1 py-2 px-4 rounded-xl bg-[#D9480F] hover:bg-[#C2410C] text-white text-xs font-semibold cursor-pointer"
              >
                Reload Page
              </button>
              <button
                type="button"
                onClick={() => {
                  try {
                    localStorage.clear();
                    sessionStorage.clear();
                  } catch {}
                  window.location.reload();
                }}
                className="flex-1 py-2 px-4 rounded-xl border border-[#5427B4]/25 dark:border-[#874FFF]/35 text-xs font-semibold hover:bg-[#ECE6FF] dark:hover:bg-[#241054] cursor-pointer"
              >
                Reset Cache & Reload
              </button>
            </div>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

const AppContent: React.FC = () => {
  const { user, isAuthenticated, isRestoring, logout } = useAuth();
  const isNativeApp = isNativeMobileApp();

  // Auth Modals
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authModalMode, setAuthModalMode] = useState<'login' | 'register'>('login');
  const [forgotPasswordOpen, setForgotPasswordOpen] = useState(false);
  const [showPublicPortal, setShowPublicPortal] = useState(isPublicDestination);
  const [deepLinkTarget, setDeepLinkTarget] = useState<MobileDeepLinkTarget | null>(() =>
    getInitialDeepLinkFromWindow()
  );

  // Close auth modals and reset landing preview whenever user signs out
  useEffect(() => {
    if (!isAuthenticated) {
      setViewLandingWhenAuth(false);
      setAuthModalOpen(false);
      setForgotPasswordOpen(false);
      setShowPublicPortal(isPublicDestination());
    }
  }, [isAuthenticated]);

  // Hold native Capacitor SplashScreen until session restore finishes
  useEffect(() => {
    if (!isRestoring) {
      hideNativeSplashScreen();
    }
  }, [isRestoring]);

  useEffect(() => {
    return subscribeDeepLinks((target) => {
      setDeepLinkTarget(target);
    });
  }, []);

  // Allow authenticated users to view the marketing landing page if they wish
  const [viewLandingWhenAuth, setViewLandingWhenAuth] = useState<boolean>(() => {
    if (isRestoring && isPublicDestination()) return true;
    try {
      return sessionStorage.getItem(VIEW_LANDING_KEY) === '1';
    } catch {
      return false;
    }
  });

  // Keep deep links open during session restoration and clear the public
  // URL when returning to the dashboard or signing in.
  useEffect(() => {
    if (isRestoring) return;
    try {
      if (isAuthenticated && viewLandingWhenAuth) {
        sessionStorage.setItem(VIEW_LANDING_KEY, '1');
      } else {
        sessionStorage.removeItem(VIEW_LANDING_KEY);
      }
    } catch {}
    if (isAuthenticated && !viewLandingWhenAuth && isPublicDestination()) {
      window.history.replaceState(null, '', '/');
    }
  }, [isRestoring, isAuthenticated, viewLandingWhenAuth]);

  // A section URL can also be opened while the dashboard is already mounted.
  useEffect(() => {
    if (!isAuthenticated || viewLandingWhenAuth) return;
    const openSection = () => {
      if (isPublicDestination()) setViewLandingWhenAuth(true);
    };
    window.addEventListener('hashchange', openSection);
    return () => window.removeEventListener('hashchange', openSection);
  }, [isAuthenticated, viewLandingWhenAuth]);

  // Track visitor IP, GPS/IP coordinates, geolocation & Google Maps link into MySQL (deferred so first paint is instant)
  useEffect(() => {
    const timer = window.setTimeout(() => {
      initVisitorTracking(user);
    }, 300);
    const preloadTimer = window.setTimeout(() => {
      void import('./components/public/AuthModal');
    }, 600);
    return () => {
      window.clearTimeout(timer);
      window.clearTimeout(preloadTimer);
    };
  }, [user?.id, user?.email]);

  // Handle Android hardware back button for auth modals and landing preview
  useEffect(() => {
    return registerAndroidBackHandler(() => {
      if (forgotPasswordOpen) {
        setForgotPasswordOpen(false);
        return true;
      }
      if (authModalOpen) {
        setAuthModalOpen(false);
        return true;
      }
      if (isAuthenticated && viewLandingWhenAuth) {
        setViewLandingWhenAuth(false);
        return true;
      }
      if (isNativeApp && !isAuthenticated && showPublicPortal) {
        if (isPublicDestination()) window.history.replaceState(null, '', '/');
        setShowPublicPortal(false);
        return true;
      }
      return false;
    });
  }, [forgotPasswordOpen, authModalOpen, isAuthenticated, viewLandingWhenAuth, isNativeApp, showPublicPortal]);

  if (isRestoring) {
    if (isNativeApp) {
      // Keep native Capacitor splash screen covering viewport until auth check resolves
      return <div className="min-h-dvh bg-[#0B091E]" aria-hidden="true" />;
    }
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F8F5FF] dark:bg-[#0B091E] text-[#1B133A] dark:text-[#F8F5FF] font-body">
        <div className="flex flex-col items-center gap-4">
          <div className="w-10 h-10 rounded-full border-3 border-[#5427B4] border-t-transparent animate-spin" />
          <p className="text-xs font-medium text-[#4C3F78] dark:text-[#CFC3F7]">
            Restoring your portal session...
          </p>
        </div>
      </div>
    );
  }

  const handleOpenLogin = () => {
    setAuthModalMode('login');
    setAuthModalOpen(true);
  };

  const handleOpenRegister = () => {
    setAuthModalMode('register');
    setAuthModalOpen(true);
  };

  // If user is authenticated and hasn't chosen to view landing page
  if (isAuthenticated && user && !viewLandingWhenAuth) {
    return (
      <div className="relative min-h-screen">
        <Suspense
          fallback={
            <div className="min-h-screen flex items-center justify-center bg-[#F8F5FF] dark:bg-[#0B091E]">
              <div className="w-8 h-8 rounded-full border-3 border-[#5427B4] border-t-transparent animate-spin" />
            </div>
          }
        >
          <Layout
            deepLinkTarget={deepLinkTarget}
            onConsumeDeepLink={() => setDeepLinkTarget(null)}
            onLogoutToLanding={() => {
              logout();
              setViewLandingWhenAuth(false);
            }}
            onGoHome={() => setViewLandingWhenAuth(true)}
          />
        </Suspense>

        {/* Floating preview button to view public university landing page (desktop web only) */}
        {!isNativeApp && (
          <div className="hidden lg:block fixed bottom-4 start-4 z-40">
            <button
              onClick={() => setViewLandingWhenAuth(true)}
              className="px-4 py-2 rounded-full bg-[#1B123F]/95 hover:bg-[#5427B4] text-[#F8F5FF] text-xs font-semibold shadow-lg border border-[#874FFF]/40 flex items-center gap-2 backdrop-blur-xs transition-all hover:scale-105 cursor-pointer"
              title="Preview public university landing page"
            >
              <Eye className="w-3.5 h-3.5 text-[#FDBA74]" />
              View University Portal Home
            </button>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="min-h-dvh bg-[#F8F5FF] dark:bg-[#0B091E] text-[#1B133A] dark:text-[#F8F5FF] flex flex-col font-body transition-colors">
      {/* Main Landing Page */}
      {isNativeApp && !isAuthenticated && !showPublicPortal ? (
        <MobileAppEntry
          onOpenForgotPassword={() => setForgotPasswordOpen(true)}
          onBrowsePortal={() => setShowPublicPortal(true)}
        />
      ) : (
        <LandingPage
          onOpenLogin={handleOpenLogin}
          onOpenRegister={handleOpenRegister}
          onReturnToPortal={() => setViewLandingWhenAuth(false)}
        />
      )}

      {/* Authentication Modal */}
      {authModalOpen && (
        <Suspense fallback={null}>
          <AuthModal
            isOpen={authModalOpen}
            onClose={() => setAuthModalOpen(false)}
            initialMode={authModalMode}
            onOpenForgotPassword={() => {
              setAuthModalOpen(false);
              setForgotPasswordOpen(true);
            }}
          />
        </Suspense>
      )}

      {/* Password Reset Modal */}
      {forgotPasswordOpen && (
        <Suspense fallback={null}>
          <ForgotPasswordModal
            isOpen={forgotPasswordOpen}
            onClose={() => setForgotPasswordOpen(false)}
            onBackToLogin={() => {
              setForgotPasswordOpen(false);
              if (isNativeApp && !showPublicPortal) return;
              setAuthModalMode('login');
              setAuthModalOpen(true);
            }}
          />
        </Suspense>
      )}
    </div>
  );
};

export default function App() {
  useEffect(() => {
    const handlePreloadError = () => {
      window.location.reload();
    };
    window.addEventListener('vite:preloadError', handlePreloadError);
    return () => window.removeEventListener('vite:preloadError', handlePreloadError);
  }, []);

  return (
    <AppErrorBoundary>
      <AuthProvider>
        <NotificationProvider>
          <AppContent />
        </NotificationProvider>
      </AuthProvider>
    </AppErrorBoundary>
  );
}
