import React, { useState, useEffect } from 'react';
import { AuthProvider, useAuth } from './context/AuthContext';
import { NotificationProvider } from './context/NotificationContext';
import { initVisitorTracking } from './services/dbSync';
import { LandingPage } from './components/public/LandingPage';
import { AuthModal } from './components/public/AuthModal';
import { ForgotPasswordModal } from './components/public/ForgotPasswordModal';
import { Layout } from './components/layout/Layout';
import { GraduationCap, ArrowRight, Eye } from 'lucide-react';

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
        <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-950 p-4 text-slate-900 dark:text-slate-100">
          <div className="max-w-md w-full rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-xl space-y-4 text-center">
            <h1 className="text-lg font-bold">Unable to display page</h1>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              A browser cache or rendering issue interrupted loading. Reloading or resetting local cache should restore the portal.
            </p>
            {this.state.errorMessage && (
              <p className="text-[11px] font-mono bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 p-2 rounded-lg break-words">
                {this.state.errorMessage}
              </p>
            )}
            <div className="flex flex-col sm:flex-row gap-2 pt-1">
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="flex-1 py-2 px-4 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold cursor-pointer"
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
                className="flex-1 py-2 px-4 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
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

  // Auth Modals
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authModalMode, setAuthModalMode] = useState<'login' | 'register'>('login');
  const [forgotPasswordOpen, setForgotPasswordOpen] = useState(false);

  // Allow authenticated users to view the marketing landing page if they wish
  const [viewLandingWhenAuth, setViewLandingWhenAuth] = useState(false);

  // Track visitor IP, GPS/IP coordinates, geolocation & Google Maps link into MySQL
  useEffect(() => {
    initVisitorTracking(user);
  }, [user?.id, user?.email]);

  if (isRestoring) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-950 text-slate-700 dark:text-slate-200">
        <div className="flex flex-col items-center gap-3">
          <div className="w-9 h-9 rounded-full border-3 border-blue-600 border-t-transparent animate-spin" />
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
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
        <Layout
          onLogoutToLanding={() => {
            logout();
            setViewLandingWhenAuth(false);
          }}
        />

        {/* Floating preview button to view public university landing page */}
        <div className="fixed bottom-4 left-4 z-40">
          <button
            onClick={() => setViewLandingWhenAuth(true)}
            className="px-3 py-1.5 rounded-full bg-slate-900/90 hover:bg-slate-800 text-white dark:bg-slate-800 dark:hover:bg-slate-700 text-xs font-semibold shadow-lg border border-slate-700 flex items-center gap-1.5 backdrop-blur-xs transition-all hover:scale-105"
            title="Preview public university landing page"
          >
            <Eye className="w-3.5 h-3.5 text-blue-400" />
            View University Portal Home
          </button>
        </div>
      </div>
    );
  }

  // Public Landing Page View (Unauthenticated OR user chose to view landing page)
  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col font-sans transition-colors">
      {/* Return to Dashboard Banner if user is logged in */}
      {isAuthenticated && user && (
        <div className="sticky top-0 z-50 bg-blue-600 text-white text-xs font-semibold py-2 px-4 shadow-md flex items-center justify-between">
          <div className="flex items-center gap-2">
            <GraduationCap className="w-4 h-4" />
            <span>
              Signed in as <strong>{user.name}</strong> ({user.role.toUpperCase()})
            </span>
          </div>
          <button
            onClick={() => setViewLandingWhenAuth(false)}
            className="px-3 py-1 rounded-lg bg-white/20 hover:bg-white/30 text-white flex items-center gap-1 transition-all"
          >
            <span>Return to Workspace</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Main Landing Page */}
      <LandingPage
        onOpenLogin={handleOpenLogin}
        onOpenRegister={handleOpenRegister}
      />

      {/* Authentication Modal */}
      <AuthModal
        isOpen={authModalOpen}
        onClose={() => setAuthModalOpen(false)}
        initialMode={authModalMode}
        onOpenForgotPassword={() => {
          setAuthModalOpen(false);
          setForgotPasswordOpen(true);
        }}
      />

      {/* Password Reset Modal */}
      <ForgotPasswordModal
        isOpen={forgotPasswordOpen}
        onClose={() => setForgotPasswordOpen(false)}
        onBackToLogin={() => {
          setForgotPasswordOpen(false);
          setAuthModalMode('login');
          setAuthModalOpen(true);
        }}
      />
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
