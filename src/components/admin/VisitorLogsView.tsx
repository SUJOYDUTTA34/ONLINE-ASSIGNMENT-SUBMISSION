import React, { useEffect, useMemo, useState } from 'react';
import {
  Globe,
  RefreshCw,
  ExternalLink,
  Search,
  MapPin,
  Clock,
  Monitor,
  Copy,
  Check,
  Download,
  Activity,
  Shield,
  Radar,
} from 'lucide-react';
import {
  fetchVisitorLogsFromServer,
  VisitorLogRecord,
} from '../../services/dbSync';
import { useNotifications } from '../../context/NotificationContext';
import { isNativeMobileApp, openExternalUrl, downloadPortalFile } from '../../lib/mobile';

export function formatVisitDuration(secondsInput?: number): string {
  const total = Math.max(0, Math.round(Number(secondsInput || 0)));
  if (total < 60) return `${total}s`;
  const mins = Math.floor(total / 60);
  const secs = total % 60;
  if (mins < 60) return `${mins}m ${secs}s`;
  const hrs = Math.floor(mins / 60);
  const remMins = mins % 60;
  return `${hrs}h ${remMins}m`;
}

export function isSafeMapsUrl(url?: string | null): url is string {
  return Boolean(url && /^https:\/\/www\.google\.com\/maps\?/i.test(url.trim()));
}

interface VisitorCompactTableProps {
  visitors: VisitorLogRecord[];
  loading?: boolean;
  maxRows?: number;
  variant?: 'default' | 'telemetry';
}

export const VisitorCompactTable: React.FC<VisitorCompactTableProps> = ({
  visitors,
  loading = false,
  maxRows,
  variant = 'default',
}) => {
  const { showToast } = useNotifications();
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const isTelemetry = variant === 'telemetry';

  const visibleRows = useMemo(
    () => (typeof maxRows === 'number' ? visitors.slice(0, maxRows) : visitors),
    [visitors, maxRows]
  );

  const handleCopyUrl = async (id: string, url: string) => {
    try {
      await navigator.clipboard.writeText(url);
      setCopiedId(id);
      setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 1500);
    } catch {
      showToast({
        type: 'info',
        title: 'Copy URL',
        message: url,
      });
    }
  };

  return (
    <div className="overflow-x-auto">
      <table className="w-full text-start border-collapse text-xs">
        <thead>
          <tr
            className="border-b border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 text-[11px] font-bold uppercase tracking-wide text-slate-700 dark:text-slate-200"
          >
            <th className="py-2 px-2.5 whitespace-nowrap">Visited Time</th>
            <th className="py-2 px-2.5 whitespace-nowrap">Duration</th>
            <th className="py-2 px-2.5 whitespace-nowrap">IP Address</th>
            <th className="py-2 px-2.5 whitespace-nowrap">Lat / Lng</th>
            <th className="py-2 px-2.5 whitespace-nowrap">Google Maps</th>
            <th className="py-2 px-2.5 whitespace-nowrap">Web Browser</th>
            <th className="py-2 px-2.5 whitespace-nowrap">Visitor</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
          {loading && visibleRows.length === 0 ? (
            <tr>
              <td colSpan={7} className="py-8 text-center text-slate-500 dark:text-slate-400">
                Loading visitor telemetry...
              </td>
            </tr>
          ) : visibleRows.length === 0 ? (
            <tr>
              <td colSpan={7} className="py-8 text-center text-slate-500 dark:text-slate-400">
                No visitor records found yet.
              </td>
            </tr>
          ) : (
            visibleRows.map((v) => {
              const hasCoords = v.latitude != null && v.longitude != null;
              const mapsUrl = isSafeMapsUrl(v.google_maps_url)
                ? v.google_maps_url
                : hasCoords
                ? `https://www.google.com/maps?q=${v.latitude},${v.longitude}`
                : null;

              return (
                <tr
                  key={v.id}
                  className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors"
                >
                  <td className="py-2 px-2.5 whitespace-nowrap text-slate-800 dark:text-slate-100">
                    <div className="font-semibold">{v.visited_at_ist || v.visited_at || '-'}</div>
                    {v.updated_at_ist && v.updated_at_ist !== v.visited_at_ist && (
                      <div className="text-[10px] text-slate-600 dark:text-slate-300">
                        Last seen: {v.updated_at_ist}
                      </div>
                    )}
                  </td>

                  <td className="py-2 px-2.5 whitespace-nowrap">
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200/80 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 font-semibold text-[11px]">
                      <Clock className="w-3 h-3" />
                      {formatVisitDuration(v.duration_seconds)}
                    </span>
                  </td>

                  <td className="py-2 px-2.5 whitespace-nowrap font-mono font-bold text-[11px] text-slate-900 dark:text-white">
                    {v.ip_address}
                  </td>

                  <td className="py-2 px-2.5 whitespace-nowrap">
                    {hasCoords ? (
                      <div>
                        <div className="font-mono text-[11px] font-semibold text-blue-700 dark:text-sky-300 flex items-center gap-1">
                          <span>
                            {Number(v.latitude).toFixed(5)}, {Number(v.longitude).toFixed(5)}
                          </span>
                          <span
                            className={`px-1.5 py-0.5 rounded text-[9px] font-bold uppercase ${
                              v.location_source === 'gps'
                                ? 'bg-blue-100 text-blue-800 dark:bg-blue-900/60 dark:text-sky-200'
                                : 'bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-200'
                            }`}
                          >
                            {v.location_source || 'ip'}
                          </span>
                        </div>
                        {v.geolocation && (
                          <div
                            className="text-[10px] text-slate-600 dark:text-slate-300 truncate max-w-[190px] mt-0.5"
                            title={v.geolocation}
                          >
                            {v.geolocation}
                          </div>
                        )}
                      </div>
                    ) : (
                      <span className="text-slate-600 dark:text-slate-300 text-[11px]">
                        {v.geolocation || 'Unavailable'}
                      </span>
                    )}
                  </td>

                  <td className="py-1.5 px-2.5 whitespace-nowrap">
                    {mapsUrl ? (
                      <div className="inline-flex items-center gap-1">
                        <a
                          href={mapsUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={(e) => {
                            if (isNativeMobileApp()) {
                              e.preventDefault();
                              void openExternalUrl(mapsUrl);
                            }
                          }}
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 hover:bg-blue-100 dark:hover:bg-blue-900/50 font-medium text-[11px]"
                          title={mapsUrl}
                        >
                          <MapPin className="w-3 h-3" />
                          Open Map
                          <ExternalLink className="w-2.5 h-2.5" />
                        </a>
                        <button
                          type="button"
                          onClick={() => void handleCopyUrl(v.id, mapsUrl)}
                          className="p-1 rounded hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                          title={`Copy Google Maps URL: ${mapsUrl}`}
                        >
                          {copiedId === v.id ? (
                            <Check className="w-3 h-3 text-emerald-500" />
                          ) : (
                            <Copy className="w-3 h-3" />
                          )}
                        </button>
                      </div>
                    ) : (
                      <span className="text-slate-400 text-[11px]">N/A</span>
                    )}
                  </td>

                  <td className="py-2 px-2.5 whitespace-nowrap" title={v.user_agent || ''}>
                    <span className="inline-flex items-center gap-1 text-slate-800 dark:text-slate-100 font-medium">
                      <Monitor className="w-3 h-3 text-slate-500 dark:text-slate-300 shrink-0" />
                      <span className="truncate max-w-[160px]">
                        {v.browser_name || 'Web Browser'}
                      </span>
                    </span>
                  </td>

                  <td className="py-2 px-2.5 whitespace-nowrap">
                    <div className="font-semibold text-slate-900 dark:text-white">
                      {v.user_name || 'Guest Visitor'}
                    </div>
                    <div className="text-[10px] text-slate-600 dark:text-slate-300 uppercase">
                      {v.user_role || 'visitor'}
                      {v.page_url ? ` · ${v.page_url}` : ''}
                    </div>
                  </td>
                </tr>
              );
            })
          )}
        </tbody>
      </table>
    </div>
  );
};

export const VisitorLogsView: React.FC = () => {
  const [visitors, setVisitors] = useState<VisitorLogRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');

  const loadVisitors = async (silent = false) => {
    if (!silent) setLoading(true);
    setError(null);
    const res = await fetchVisitorLogsFromServer();
    if (res.success) {
      setVisitors(res.visitors);
    } else if (!silent) {
      setError(res.error || 'Could not fetch visitor logs.');
    }
    if (!silent) setLoading(false);
  };

  useEffect(() => {
    void loadVisitors(false);
    const timer = window.setInterval(() => {
      void loadVisitors(true);
    }, 15000);
    return () => window.clearInterval(timer);
  }, []);

  const filteredVisitors = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return visitors;
    return visitors.filter((v) => {
      const hay = [
        v.ip_address,
        v.browser_name,
        v.user_agent,
        v.geolocation,
        v.google_maps_url,
        v.user_name,
        v.user_email,
        v.user_role,
        v.visited_at_ist,
        v.latitude != null ? String(v.latitude) : '',
        v.longitude != null ? String(v.longitude) : '',
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return hay.includes(q);
    });
  }, [visitors, searchQuery]);

  const handleExportCsv = () => {
    const headers = [
      'Visited Time',
      'Duration (s)',
      'IP Address',
      'Latitude',
      'Longitude',
      'Source',
      'Location',
      'Google Maps URL',
      'Browser',
      'Visitor',
      'Role',
    ];
    const escapeCell = (val: unknown) => `"${String(val ?? '').replace(/"/g, '""')}"`;
    const rows = filteredVisitors.map((v) => [
      escapeCell(v.visited_at_ist || v.visited_at),
      escapeCell(v.duration_seconds ?? 0),
      escapeCell(v.ip_address),
      escapeCell(v.latitude ?? ''),
      escapeCell(v.longitude ?? ''),
      escapeCell(v.location_source || 'ip'),
      escapeCell(v.geolocation || ''),
      escapeCell(v.google_maps_url || ''),
      escapeCell(v.browser_name || v.user_agent || ''),
      escapeCell(v.user_name || 'Guest Visitor'),
      escapeCell(v.user_role || 'visitor'),
    ]);
    const csv = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    downloadPortalFile(blob, `Visitor_Logs_${new Date().toISOString().slice(0, 10)}.csv`);
  };

  const stats = useMemo(() => {
    const uniqueIps = new Set(visitors.map((v) => v.ip_address).filter(Boolean)).size;
    const gpsTagged = visitors.filter((v) => v.latitude != null && v.longitude != null).length;
    const guestCount = visitors.filter((v) => !v.user_role || v.user_role === 'visitor').length;
    return { total: visitors.length, uniqueIps, gpsTagged, guestCount };
  }, [visitors]);

  return (
    <div
      id="admin-visitor-logs-view"
      className="space-y-5 p-5 rounded-3xl bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-800 shadow-xs"
    >
      {/* Clean White Header (Day) / Crisp Dark Header (Night) */}
      <div className="p-5 rounded-2xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-full bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-700 text-emerald-700 dark:text-emerald-300 text-[11px] font-semibold mb-2">
            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
            Live Network &amp; Geolocation Telemetry
          </div>
          <h1 className="text-xl font-black tracking-tight text-slate-900 dark:text-white flex items-center gap-2">
            <Radar className="w-5 h-5 text-blue-600 dark:text-cyan-400" />
            Visitor Telemetry &amp; Access Logs
          </h1>
          <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
            Dedicated real-time traffic monitor: IP addresses, GPS/IP coordinates, Google Maps links, browsers &amp; visit duration.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleExportCsv}
            disabled={filteredVisitors.length === 0}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-50 cursor-pointer transition-colors"
          >
            <Download className="w-3.5 h-3.5 text-blue-600 dark:text-cyan-400" />
            Export CSV
          </button>
          <button
            id="visitor-logs-refresh-btn"
            type="button"
            onClick={() => void loadVisitors(false)}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 dark:bg-cyan-500 dark:hover:bg-cyan-400 text-white dark:text-slate-950 text-xs font-bold disabled:opacity-60 cursor-pointer shadow-sm transition-colors"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh Telemetry
          </button>
        </div>
      </div>

      {/* Telemetry KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {[
          { label: 'Total Visits Logged', value: stats.total, icon: Activity, accent: 'text-blue-600 dark:text-teal-400' },
          { label: 'Unique IP Addresses', value: stats.uniqueIps, icon: Shield, accent: 'text-indigo-600 dark:text-cyan-400' },
          { label: 'Geo-Tagged Sessions', value: stats.gpsTagged, icon: MapPin, accent: 'text-emerald-600 dark:text-emerald-400' },
          { label: 'Guest Traffic', value: stats.guestCount, icon: Globe, accent: 'text-sky-600 dark:text-sky-400' },
        ].map((card) => {
          const CardIcon = card.icon;
          return (
            <div
              key={card.label}
              className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 flex items-center justify-between"
            >
              <div>
                <p className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">{card.label}</p>
                <p className="text-xl font-black text-slate-900 dark:text-white mt-0.5 tabular-nums">{card.value}</p>
              </div>
              <div className="w-9 h-9 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 flex items-center justify-center">
                <CardIcon className={`w-4 h-4 ${card.accent}`} />
              </div>
            </div>
          );
        })}
      </div>

      {/* Telemetry Filter & Summary Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 rounded-xl px-3.5 py-2.5">
        <div className="relative flex-1 max-w-md">
          <Search className="w-3.5 h-3.5 text-slate-500 dark:text-slate-300 absolute start-2.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Filter by IP, browser, coordinates, location, or user..."
            className="w-full ps-8 pe-3 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
        </div>
        <div className="text-[11px] text-slate-600 dark:text-slate-300 font-medium">
          Showing <span className="text-slate-900 dark:text-white font-bold">{filteredVisitors.length}</span> of{' '}
          {visitors.length} visits
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/50 px-3 py-2 text-xs text-rose-700 dark:text-rose-200">
          {error}
        </div>
      )}

      {/* Telemetry Table Surface */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xs overflow-hidden">
        <VisitorCompactTable visitors={filteredVisitors} loading={loading} variant="default" />
      </div>
    </div>
  );
};
