import { useEffect, useState } from 'react';
import { useNetworkStatus } from '../../lib/mobile';
import { fetchPortalStatistics } from '../../services/dbSync';
import type { PortalStatistics as Statistics } from '../../types';

const REFRESH_MS = 10_000;

const cards = [
  { key: 'totalStudents', title: 'Students', description: 'Registered accounts', color: 'text-blue-600 dark:text-blue-400' },
  { key: 'totalFaculty', title: 'Faculty', description: 'Registered accounts', color: 'text-indigo-600 dark:text-indigo-400' },
  { key: 'totalAssignments', title: 'Assignments', description: 'Published coursework', color: 'text-emerald-600 dark:text-emerald-400' },
  { key: 'totalSubmissions', title: 'Submissions', description: 'Coursework received', color: 'text-violet-600 dark:text-violet-400' },
  { key: 'totalCourses', title: 'Courses', description: 'In the catalog', color: 'text-purple-600 dark:text-purple-400' },
] as const;

export function PortalStatistics() {
  const { isOnline } = useNetworkStatus();
  const [counts, setCounts] = useState<Statistics | null>(null);
  const [refreshFailed, setRefreshFailed] = useState(false);

  useEffect(() => {
    if (!isOnline) return;

    const controller = new AbortController();
    let inFlight = false;
    const refresh = async () => {
      if (document.hidden || inFlight || controller.signal.aborted) return;
      inFlight = true;
      const result = await fetchPortalStatistics(controller.signal);
      inFlight = false;
      if (controller.signal.aborted) return;
      if (result) setCounts(result);
      setRefreshFailed(!result);
    };

    void refresh();
    const interval = window.setInterval(refresh, REFRESH_MS);
    window.addEventListener('focus', refresh);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      controller.abort();
      window.clearInterval(interval);
      window.removeEventListener('focus', refresh);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [isOnline]);

  let status = 'Loading portal totals…';
  if (!isOnline) status = counts ? 'Offline · Showing last confirmed totals' : 'Connect to the internet to see portal totals';
  else if (refreshFailed) status = counts ? 'Refresh unavailable · Showing last confirmed totals' : 'Portal totals unavailable · Retrying automatically';
  else if (counts) status = `Connected · Refreshes every ${REFRESH_MS / 1000} seconds`;

  return (
    <section id="statistics" aria-labelledby="portal-statistics-heading" className="py-16 bg-white dark:bg-slate-900 border-y border-slate-200 dark:border-slate-800">
      <div className="max-w-7xl mx-auto px-4 sm:px-6">
        <div className="text-center mb-10">
          <h2 id="portal-statistics-heading" className="text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white">Portal Statistics</h2>
          <p role="status" className="mt-2 inline-flex items-center gap-2 text-sm text-slate-600 dark:text-slate-300">
            <span aria-hidden="true" className={`size-2 shrink-0 rounded-full ${isOnline && counts && !refreshFailed ? 'bg-emerald-500' : 'bg-slate-400'}`} />
            {status}
          </p>
        </div>
        <dl className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 sm:gap-5 text-center">
          {cards.map(({ key, title, description, color }) => (
            <div key={key} className="p-4 sm:p-6 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-800 shadow-xs last:col-span-2 sm:last:col-span-1">
              <dt className="text-sm font-semibold text-slate-800 dark:text-slate-200">{title}</dt>
              <dd className={`mt-1 text-3xl sm:text-4xl font-black tabular-nums ${color}`}>{counts?.[key].toLocaleString() ?? '—'}</dd>
              <dd className="text-xs text-slate-500 dark:text-slate-400 mt-1">{description}</dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  );
}
