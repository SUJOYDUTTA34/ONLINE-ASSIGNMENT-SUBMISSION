import React, { createContext, useCallback, useContext, useState, useEffect } from 'react';
import { AppNotification } from '../types';
import { storage } from '../services/storage';
import { useAuth } from './AuthContext';
import { CheckCircle2, AlertCircle, Info, AlertTriangle, X } from 'lucide-react';

export interface ToastMessage {
  id: string;
  type: 'success' | 'error' | 'info' | 'warning';
  title?: string;
  message: string;
}

interface NotificationContextType {
  notifications: AppNotification[];
  unreadCount: number;
  markAsRead: (id: string) => void;
  markAllAsRead: () => void;
  deleteNotification: (id: string) => void;
  clearAll: () => void;
  refreshNotifications: () => void;
  showToast: (toast: Omit<ToastMessage, 'id'>) => void;
}

const NotificationContext = createContext<NotificationContextType | undefined>(undefined);

export const NotificationProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user } = useAuth();
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const refreshNotifications = useCallback(() => {
    if (user) {
      const list = storage.getNotifications(user.id, user.role);
      setNotifications(list);
    } else {
      setNotifications([]);
    }
  }, [user]);

  const refreshFromServer = useCallback(() => {
    if (!user) return;
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
    if (typeof document !== 'undefined' && document.visibilityState !== 'visible') return;
    void storage.refreshNotificationsFromServer(user.id, user.role);
  }, [user]);

  useEffect(() => {
    refreshNotifications();
    if (!user) return;

    const handleLocalUpdate = () => refreshNotifications();
    const handleStorage = (ev: StorageEvent) => {
      if (
        !ev.key ||
        ev.key === 'oass_notifications_v1' ||
        ev.key === 'oass_notif_sync_guards_v1'
      ) {
        refreshNotifications();
      }
    };
    const handleVisibilityOrFocus = () => {
      if (typeof document === 'undefined' || document.visibilityState === 'visible') {
        refreshFromServer();
      }
    };

    window.addEventListener('oass:db-synced', handleLocalUpdate);
    window.addEventListener('oass:notifications-updated', handleLocalUpdate);
    window.addEventListener('storage', handleStorage);
    window.addEventListener('focus', handleVisibilityOrFocus);
    window.addEventListener('online', handleVisibilityOrFocus);
    document.addEventListener('visibilitychange', handleVisibilityOrFocus);

    const pollId = window.setInterval(refreshFromServer, 10000);

    return () => {
      window.removeEventListener('oass:db-synced', handleLocalUpdate);
      window.removeEventListener('oass:notifications-updated', handleLocalUpdate);
      window.removeEventListener('storage', handleStorage);
      window.removeEventListener('focus', handleVisibilityOrFocus);
      window.removeEventListener('online', handleVisibilityOrFocus);
      document.removeEventListener('visibilitychange', handleVisibilityOrFocus);
      window.clearInterval(pollId);
    };
  }, [user, refreshNotifications, refreshFromServer]);

  const markAsRead = (id: string) => {
    storage.markNotificationAsRead(id, user?.id);
    refreshNotifications();
  };

  const markAllAsRead = () => {
    if (user) {
      storage.markAllNotificationsAsRead(user.id, user.role);
      refreshNotifications();
    }
  };

  const deleteNotification = (id: string) => {
    storage.deleteNotification(id, user?.id);
    refreshNotifications();
  };

  const clearAll = () => {
    if (user) {
      storage.clearNotifications(user.id, user.role);
      refreshNotifications();
    }
  };

  const showToast = useCallback((toast: Omit<ToastMessage, 'id'>) => {
    const id = `toast-${Date.now()}-${Math.random()}`;
    const newToast: ToastMessage = { ...toast, id };
    setToasts((prev) => [...prev, newToast]);

    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4500);
  }, []);

  const removeToast = (id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  };

  const unreadCount = notifications.filter((n) => !n.isRead).length;

  return (
    <NotificationContext.Provider
      value={{
        notifications,
        unreadCount,
        markAsRead,
        markAllAsRead,
        deleteNotification,
        clearAll,
        refreshNotifications,
        showToast,
      }}
    >
      {children}
      {/* Toast Notification Renderer */}
      <div id="toast-container" className="fixed bottom-20 sm:bottom-5 left-4 right-4 sm:left-auto sm:right-5 z-50 flex flex-col gap-2.5 sm:max-w-sm w-auto sm:w-full pointer-events-none">
        {toasts.map((toast) => (
          <div
            key={toast.id}
            id={`toast-${toast.id}`}
            className={`pointer-events-auto flex items-start gap-3 p-4 rounded-xl border shadow-lg backdrop-blur-sm transition-all duration-300 transform translate-y-0 ${
              toast.type === 'success'
                ? 'bg-emerald-950/90 border-emerald-500/30 text-emerald-100'
                : toast.type === 'error'
                ? 'bg-rose-950/90 border-rose-500/30 text-rose-100'
                : toast.type === 'warning'
                ? 'bg-amber-950/90 border-amber-500/30 text-amber-100'
                : 'bg-slate-900/90 border-slate-700 text-slate-100'
            }`}
          >
            <div className="shrink-0 mt-0.5">
              {toast.type === 'success' && <CheckCircle2 className="w-5 h-5 text-emerald-400" />}
              {toast.type === 'error' && <AlertCircle className="w-5 h-5 text-rose-400" />}
              {toast.type === 'warning' && <AlertTriangle className="w-5 h-5 text-amber-400" />}
              {toast.type === 'info' && <Info className="w-5 h-5 text-sky-400" />}
            </div>
            <div className="flex-1 min-w-0">
              {toast.title && <p className="text-sm font-semibold leading-tight">{toast.title}</p>}
              <p className="text-xs opacity-90 mt-0.5 leading-relaxed">{toast.message}</p>
            </div>
            <button
              onClick={() => removeToast(toast.id)}
              className="shrink-0 text-slate-400 hover:text-white transition-colors"
              aria-label="Close notification"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        ))}
      </div>
    </NotificationContext.Provider>
  );
};

export const useNotifications = () => {
  const context = useContext(NotificationContext);
  if (!context) {
    throw new Error('useNotifications must be used within a NotificationProvider');
  }
  return context;
};
