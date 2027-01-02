import { useEffect, useState } from 'react';
import { useNetworkStatus } from '../../lib/mobile';
import { fetchPortalStatistics } from '../../services/dbSync';
import type { PortalStatistics as Statistics } from '../../types';

const REFRESH_MS = 10_000;

const cards = [
  { key: 'totalStudents', title: 'Students', description: 'Registered accounts' },
  { key: 'totalFaculty', title: 'Faculty', description: 'Registered accounts' },
  { key: 'totalAssignments', title: 'Assignments', description: 'Published coursework' },
  { key: 'totalSubmissions', title: 'Submissions', description: 'Coursework received' },
  { key: 'totalCourses', title: 'Courses', description: 'Active in catalog' },
] as const;

export function PortalStatistics() {
  const { isOnline } = useNetworkStatus();
  const [counts, setCounts] = useState<Statistics | null>(null);
  const [refreshFailed, setRefreshFailed] = useState(false);

  useEffect(() => {
    if (!isOnline) return;

    const controller = new AbortController();
    let inFlight = false;
    const refresh = async (forceVisible = false) => {
      if ((!forceVisible && document.hidden) || inFlight || controller.signal.aborted) return;
      inFlight = true;
      const result = await fetchPortalStatistics(controller.signal);
      inFlight = false;
      if (controller.signal.aborted) return;
      if (result) {
        setCounts(result);
        setRefreshFailed(false);
      } else {
        setRefreshFailed(true);
      }
    };

    const onFocusOrVisible = () => {
      if (document.visibilityState === 'visible') {
        void refresh(true);
      }
    };
    const onOnline = () => void refresh(true);
    const onDbMutation = () => void refresh(false);

    void refresh(true);
    const interval = window.setInterval(() => void refresh(false), REFRESH_MS);
    window.addEventListener('focus', onFocusOrVisible);
    window.addEventListener('online', onOnline);
    window.addEventListener('oass:db-synced', onDbMutation);
    window.addEventListener('oass:submissions-updated', onDbMutation);
    window.addEventListener('oass:live-activity-updated', onDbMutation);
    document.addEventListener('visibilitychange', onFocusOrVisible);
    return () => {
      controller.abort();
      window.clearInterval(interval);
      window.removeEventListener('focus', onFocusOrVisible);
      window.removeEventListener('online', onOnline);
      window.removeEventListener('oass:db-synced', onDbMutation);
      window.removeEventListener('oass:submissions-updated', onDbMutation);
      window.removeEventListener('oass:live-activity-updated', onDbMutation);
      document.removeEventListener('visibilitychange', onFocusOrVisible);
    };
  }, [isOnline]);

  // Hide standalone statistics until live platform volume grows beyond seed/staging counts.
  const hasSubstantialVolume =
    counts !== null &&
    counts.totalStudents >= 25 &&
    counts.totalSubmissions >= 50;

  if (!hasSubstantialVolume) {
    return null;
  }

  let status = `Connected · Refreshes every ${REFRESH_MS / 1000} seconds`;
  if (!isOnline) status = 'Offline · Showing last confirmed totals';
  else if (refreshFailed) status = 'Refresh unavailable · Showing last confirmed totals';

  const dotClass = !isOnline
    ? 'bg-slate-400'
    : refreshFailed
    ? 'bg-amber-500'
    : counts
    ? 'bg-emerald-500'
    : 'bg-[#874FFF] animate-pulse';

  return (
    <section
      id="statistics"
      aria-labelledby="portal-statistics-heading"
      className="py-12 lg:py-16 bg-white dark:bg-[#130E2E] border-y border-slate-200 dark:border-[#874FFF]/20"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6">
        <div className="text-center mb-8 space-y-2">
          <h2
            id="portal-statistics-heading"
            className="font-display text-2xl sm:text-3xl font-bold text-[#1B133A] dark:text-[#F8F5FF] tracking-tight"
          >
            Portal Statistics
          </h2>
          <p role="status" className="inline-flex items-center justify-center gap-2 text-sm text-slate-600 dark:text-[#CFC3F7]">
            <span aria-hidden="true" className={`size-2 shrink-0 rounded-full ${dotClass}`} />
            {status}
          </p>
        </div>
        <dl className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4 sm:gap-6 text-center">
          {cards.map(({ key, title, description }) => (
            <div
              key={key}
              className="p-6 rounded-2xl bg-slate-50/90 dark:bg-[#1B123F]/85 border border-slate-100 dark:border-[#874FFF]/25 shadow-xs last:col-span-2 sm:last:col-span-1 transition-all duration-200 hover:-translate-y-0.5 hover:border-[#5427B4]/35"
            >
              <dt className="text-sm font-semibold text-slate-800 dark:text-[#C4B5FD]">{title}</dt>
              <dd className="mt-2 font-display text-3xl sm:text-4xl font-black tabular-nums text-slate-900 dark:text-[#F8F5FF]">
                {counts?.[key].toLocaleString() ?? '—'}
              </dd>
              <dd className="text-xs text-slate-500 dark:text-[#B8A9E8] mt-2">{description}</dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  );
}
