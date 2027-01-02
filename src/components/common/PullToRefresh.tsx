import React, { useRef, useState } from 'react';
import { RefreshCw } from 'lucide-react';

interface PullToRefreshProps {
  onRefresh: () => Promise<void> | void;
  children: React.ReactNode;
  className?: string;
}

const MAX_PULL = 84;
const TRIGGER_PULL = 54;

export const PullToRefresh: React.FC<PullToRefreshProps> = ({
  onRefresh,
  children,
  className = '',
}) => {
  const startYRef = useRef<number | null>(null);
  const [pullDistance, setPullDistance] = useState(0);
  const [refreshing, setRefreshing] = useState(false);

  const isAtTop = () => {
    if (typeof window === 'undefined') return true;
    return (window.scrollY || document.documentElement.scrollTop || 0) <= 2;
  };

  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    if (refreshing || e.touches.length !== 1 || !isAtTop()) {
      startYRef.current = null;
      return;
    }
    startYRef.current = e.touches[0].clientY;
  };

  const handleTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
    if (refreshing || startYRef.current === null || e.touches.length !== 1) return;
    if (!isAtTop()) {
      startYRef.current = null;
      if (pullDistance !== 0) setPullDistance(0);
      return;
    }
    const dy = e.touches[0].clientY - startYRef.current;
    if (dy > 10) {
      setPullDistance(Math.min(MAX_PULL, (dy - 10) * 0.45));
    } else if (pullDistance !== 0) {
      setPullDistance(0);
    }
  };

  const handleTouchEnd = async () => {
    startYRef.current = null;
    if (refreshing) return;

    if (pullDistance >= TRIGGER_PULL) {
      setRefreshing(true);
      setPullDistance(44);
      try {
        await onRefresh();
      } finally {
        setRefreshing(false);
        setPullDistance(0);
      }
    } else {
      setPullDistance(0);
    }
  };

  const activeHeight = refreshing ? 44 : pullDistance;
  const readyToTrigger = pullDistance >= TRIGGER_PULL;

  return (
    <div
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={() => void handleTouchEnd()}
      onTouchCancel={() => {
        startYRef.current = null;
        if (!refreshing) setPullDistance(0);
      }}
      className={className}
    >
      <div
        style={{ height: `${Math.round(activeHeight)}px` }}
        className="overflow-hidden transition-[height] duration-150 ease-out flex items-center justify-center"
        aria-live="polite"
      >
        {activeHeight > 8 && (
          <div className="inline-flex items-center gap-2 px-4 py-1 rounded-full bg-[#F8F5FF]/95 dark:bg-[#130E2E]/95 border border-[#5427B4]/25 dark:border-[#874FFF]/35 text-[11px] font-semibold text-[#35177A] dark:text-[#E5DAFF] shadow-xs">
            <RefreshCw
              className={`w-3.5 h-3.5 text-[#5427B4] dark:text-[#C4B5FD] transition-transform ${
                refreshing ? 'animate-spin' : readyToTrigger ? 'rotate-180' : ''
              }`}
            />
            <span>
              {refreshing
                ? 'Refreshing portal data...'
                : readyToTrigger
                ? 'Release to refresh'
                : 'Pull down to refresh'}
            </span>
          </div>
        )}
      </div>
      {children}
    </div>
  );
};
