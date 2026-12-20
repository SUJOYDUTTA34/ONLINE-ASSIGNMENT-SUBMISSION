import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  KeyRound,
  Plus,
  Eye,
  EyeOff,
  Copy,
  Check,
  RefreshCw,
  Ban,
  Trash2,
  ShieldCheck,
  Lock,
} from 'lucide-react';
import {
  fetchFacultyInviteCodes,
  generateFacultyInviteCode,
  revokeFacultyInviteCode,
  deleteFacultyInviteCode,
} from '../../services/dbSync';
import { FacultyInviteCodeRecord, FacultyInviteQuotaStatus } from '../../types';
import { useNotifications } from '../../context/NotificationContext';

export const FacultyInvitePanel: React.FC = () => {
  const { showToast } = useNotifications();
  const [invites, setInvites] = useState<FacultyInviteCodeRecord[]>([]);
  const [quota, setQuota] = useState<FacultyInviteQuotaStatus | null>(null);
  const [lockSecondsLeft, setLockSecondsLeft] = useState(0);
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [revokingId, setRevokingId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [revealedIds, setRevealedIds] = useState<Record<string, boolean>>({});
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const fetchSeqRef = useRef(0);
  const activeMutationsRef = useRef(0);
  const lastMutationAtRef = useRef(0);

  const applyQuota = useCallback((nextQuota?: FacultyInviteQuotaStatus | null) => {
    if (!nextQuota) return;
    setQuota(nextQuota);
    setLockSecondsLeft(Math.max(0, Number(nextQuota.remainingLockSeconds || 0)));
  }, []);

  const loadInvites = useCallback(
    async (silent = false) => {
      if (silent && activeMutationsRef.current > 0) return;
      const seq = ++fetchSeqRef.current;
      const startedAt = Date.now();
      if (!silent) setLoading(true);
      try {
        const res = await fetchFacultyInviteCodes();
        if (
          seq !== fetchSeqRef.current ||
          activeMutationsRef.current > 0 ||
          startedAt < lastMutationAtRef.current
        ) {
          return;
        }
        setInvites(res.invites);
        if (res.quota) applyQuota(res.quota);
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [applyQuota]
  );

  // Real-time status refresh (Unused <-> Used) every 10 seconds + focus/db-sync listeners
  useEffect(() => {
    void loadInvites(false);

    const onSync = () => {
      void loadInvites(true);
    };
    window.addEventListener('focus', onSync);
    window.addEventListener('oass:db-synced', onSync);

    const timer = window.setInterval(() => {
      if (
        activeMutationsRef.current === 0 &&
        (typeof document === 'undefined' || document.visibilityState === 'visible')
      ) {
        void loadInvites(true);
      }
    }, 10000);

    return () => {
      window.removeEventListener('focus', onSync);
      window.removeEventListener('oass:db-synced', onSync);
      window.clearInterval(timer);
    };
  }, [loadInvites]);

  // 1-second countdown ticker while 1-hour daily limit lock is active
  useEffect(() => {
    if (lockSecondsLeft <= 0) return;
    const id = window.setInterval(() => {
      setLockSecondsLeft((prev) => {
        if (prev <= 1) {
          void loadInvites(true);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [lockSecondsLeft, loadInvites]);

  const formatCountdown = (totalSeconds: number) => {
    const mins = Math.floor(totalSeconds / 60);
    const secs = totalSeconds % 60;
    return `${mins}m ${String(secs).padStart(2, '0')}s`;
  };

  const handleGenerate = async () => {
    if (generating || lockSecondsLeft > 0) return;
    setGenerating(true);
    activeMutationsRef.current += 1;
    fetchSeqRef.current += 1;
    lastMutationAtRef.current = Date.now();
    try {
      const res = await generateFacultyInviteCode();
      lastMutationAtRef.current = Date.now();
      if (res.quota) {
        applyQuota(res.quota);
      } else if (res.success) {
        setQuota((prev) =>
          prev ? { ...prev, generatedToday: prev.generatedToday + 1 } : prev
        );
      }
      if (!res.success || !res.invite) {
        showToast({
          type: 'error',
          title: res.locked ? 'Locked for 1 Hour' : 'Failed to Generate Invite Code',
          message: res.error || 'Could not generate invite code. Please check server connection.',
        });
        return;
      }
      setInvites((prev) => [
        res.invite!,
        ...prev.filter((item) => item.id !== res.invite!.id),
      ]);
      setRevealedIds((prev) => ({ ...prev, [res.invite!.id]: true }));
      try {
        await navigator.clipboard?.writeText(res.invite.code);
        setCopiedId(res.invite.id);
        setTimeout(() => setCopiedId((curr) => (curr === res.invite!.id ? null : curr)), 2500);
      } catch {}
      showToast({
        type: 'success',
        title: 'Faculty Invite Code Generated',
        message: 'New Teacher / Faculty invite code saved to SQL and copied to clipboard.',
      });
    } finally {
      activeMutationsRef.current = Math.max(0, activeMutationsRef.current - 1);
      setGenerating(false);
    }
  };

  const handleRevoke = async (inv: FacultyInviteCodeRecord) => {
    if (revokingId || lockSecondsLeft > 0) return;
    setRevokingId(inv.id);
    activeMutationsRef.current += 1;
    fetchSeqRef.current += 1;
    lastMutationAtRef.current = Date.now();
    try {
      const res = await revokeFacultyInviteCode(inv.id);
      lastMutationAtRef.current = Date.now();
      if (res.quota) {
        applyQuota(res.quota);
      } else if (res.success) {
        setQuota((prev) =>
          prev ? { ...prev, revokedToday: prev.revokedToday + 1 } : prev
        );
      }
      if (!res.success) {
        showToast({
          type: 'error',
          title: res.locked ? 'Locked for 1 Hour' : 'Revoke Failed',
          message: res.error || 'Unable to revoke invite code.',
        });
        return;
      }
      setInvites((prev) =>
        prev.map((item) => (item.id === inv.id ? { ...item, status: 'revoked' } : item))
      );
      showToast({
        type: 'info',
        title: 'Invite Code Revoked',
        message: 'Code marked as Revoked. You can now click Delete to remove it permanently.',
      });
    } finally {
      activeMutationsRef.current = Math.max(0, activeMutationsRef.current - 1);
      setRevokingId(null);
    }
  };

  const handleDelete = async (inv: FacultyInviteCodeRecord) => {
    if (deletingId) return;
    setDeletingId(inv.id);
    activeMutationsRef.current += 1;
    fetchSeqRef.current += 1;
    lastMutationAtRef.current = Date.now();
    try {
      const res = await deleteFacultyInviteCode(inv.id);
      lastMutationAtRef.current = Date.now();
      if (!res.success) {
        showToast({
          type: 'error',
          title: 'Delete Failed',
          message: res.error || 'Unable to delete invite code.',
        });
        return;
      }
      setInvites((prev) => prev.filter((item) => item.id !== inv.id));
      showToast({
        type: 'success',
        title: 'Invite Code Deleted',
        message: 'Revoked invite code permanently removed from database.',
      });
    } finally {
      activeMutationsRef.current = Math.max(0, activeMutationsRef.current - 1);
      setDeletingId(null);
    }
  };

  const toggleReveal = (id: string) => {
    setRevealedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const handleCopy = async (inv: FacultyInviteCodeRecord) => {
    try {
      await navigator.clipboard.writeText(inv.code);
      setCopiedId(inv.id);
      setTimeout(() => setCopiedId((curr) => (curr === inv.id ? null : curr)), 2000);
      showToast({
        type: 'success',
        message: 'Invite code copied to clipboard.',
      });
    } catch {
      showToast({
        type: 'warning',
        message: 'Clipboard access blocked. Use the eye icon to reveal and copy manually.',
      });
    }
  };

  const unusedCount = invites.filter((i) => i.status === 'active').length;
  const usedCount = invites.filter((i) => i.status === 'used').length;
  const isLocked = lockSecondsLeft > 0;

  return (
    <div
      id="admin-faculty-invite-panel"
      className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-xs overflow-hidden"
    >
      <div className="p-4 sm:p-5 border-b border-slate-100 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-purple-100 dark:bg-purple-950/70 text-purple-600 dark:text-purple-400 flex items-center justify-center shrink-0">
            <KeyRound className="w-4 h-4" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                Teacher / Faculty Invite Codes
              </h2>
              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300">
                {unusedCount} Unused
              </span>
              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-blue-100 dark:bg-blue-950 text-blue-700 dark:text-blue-300">
                {usedCount} Used
              </span>
              {quota && (
                <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                  Today: {quota.generatedToday}/{quota.maxGeneratePerDay} gen · {quota.revokedToday}/{quota.maxRevokePerDay} rev
                </span>
              )}
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Live status updates automatically (max 5 codes &amp; 5 revokes/day before a 1-hour lock).
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => void loadInvites(false)}
            disabled={loading}
            className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
          <button
            id="admin-generate-invite-code-btn"
            type="button"
            onClick={() => void handleGenerate()}
            disabled={generating || isLocked}
            className="px-4 py-2 rounded-xl bg-purple-600 hover:bg-purple-700 disabled:opacity-60 text-white text-xs font-bold shadow-xs flex items-center gap-1.5 cursor-pointer transition-colors"
          >
            {isLocked ? <Lock className="w-3.5 h-3.5" /> : <Plus className="w-4 h-4" />}
            {isLocked
              ? `Locked (${formatCountdown(lockSecondsLeft)})`
              : generating
              ? 'Generating...'
              : 'Generate Invite Code'}
          </button>
        </div>
      </div>

      {isLocked && (
        <div className="px-4 sm:px-5 py-2.5 bg-rose-50 dark:bg-rose-950/50 border-b border-rose-200 dark:border-rose-900/60 text-xs text-rose-700 dark:text-rose-300 flex items-center gap-2 font-semibold">
          <Lock className="w-3.5 h-3.5 shrink-0" />
          <span>
            Daily limit exceeded (5/day). Code generation &amp; revoke are locked for {formatCountdown(lockSecondsLeft)}.
          </span>
        </div>
      )}

      {loading && invites.length === 0 ? (
        <div className="py-8 px-4 text-center text-xs text-slate-400">
          Loading faculty invite codes...
        </div>
      ) : invites.length === 0 ? (
        <div className="py-8 px-4 text-center space-y-1.5">
          <ShieldCheck className="w-7 h-7 text-slate-300 dark:text-slate-600 mx-auto" />
          <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">
            No invite codes generated yet
          </p>
          <p className="text-[11px] text-slate-400 max-w-sm mx-auto">
            Click &ldquo;Generate Invite Code&rdquo; above to issue a code for a new teacher or faculty member.
          </p>
        </div>
      ) : (
        <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-80 overflow-y-auto">
          {invites.map((inv) => {
            const isRevealed = Boolean(revealedIds[inv.id]);
            const isCopied = copiedId === inv.id;
            const statusLabel =
              inv.status === 'active'
                ? 'Unused'
                : inv.status === 'used'
                ? 'Used'
                : 'Revoked';

            return (
              <div
                key={inv.id}
                className="p-3.5 sm:px-5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono font-bold text-slate-900 dark:text-white bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 px-2.5 py-1 rounded-lg tracking-wider">
                      {isRevealed ? inv.code : 'SCH-FAC-••••••••'}
                    </span>

                    <button
                      type="button"
                      onClick={() => toggleReveal(inv.id)}
                      aria-label={isRevealed ? 'Hide invite code' : 'Show invite code'}
                      title={isRevealed ? 'Hide invite code' : 'Show invite code'}
                      className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-slate-800 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                    >
                      {isRevealed ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                    </button>

                    <button
                      type="button"
                      onClick={() => void handleCopy(inv)}
                      title="Copy invite code"
                      className="px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 font-semibold flex items-center gap-1 cursor-pointer"
                    >
                      {isCopied ? (
                        <>
                          <Check className="w-3 h-3 text-emerald-500" />
                          <span>Copied</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3 h-3" />
                          <span>Copy</span>
                        </>
                      )}
                    </button>

                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                        inv.status === 'active'
                          ? 'bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300'
                          : inv.status === 'used'
                          ? 'bg-blue-100 dark:bg-blue-950 text-blue-700 dark:text-blue-300'
                          : 'bg-rose-100 dark:bg-rose-950 text-rose-700 dark:text-rose-300'
                      }`}
                    >
                      {statusLabel}
                    </span>
                  </div>

                  <div className="text-[11px] text-slate-500 dark:text-slate-400">
                    {inv.usedByName || inv.usedByEmail ? (
                      <span>
                        Used by <strong className="text-slate-700 dark:text-slate-200">{inv.usedByName || inv.usedByEmail}</strong>
                        {inv.usedByEmail && inv.usedByName ? ` (${inv.usedByEmail})` : ''}
                        {inv.usedAt ? ` · ${new Date(inv.usedAt).toLocaleString()}` : ''}
                      </span>
                    ) : (
                      <span>
                        Created {new Date(inv.createdAt).toLocaleString()}
                        {inv.createdByAdminName ? ` by ${inv.createdByAdminName}` : ''}
                      </span>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-2 self-start sm:self-auto shrink-0">
                  {inv.status !== 'revoked' ? (
                    <button
                      type="button"
                      disabled={revokingId === inv.id || isLocked}
                      onClick={() => void handleRevoke(inv)}
                      className="px-2.5 py-1.5 rounded-lg border border-amber-200 dark:border-amber-900/60 bg-amber-50/80 dark:bg-amber-950/30 text-amber-700 dark:text-amber-300 hover:bg-amber-100 dark:hover:bg-amber-900/50 text-[11px] font-semibold flex items-center gap-1 cursor-pointer disabled:opacity-50"
                    >
                      <Ban className="w-3 h-3" />
                      {revokingId === inv.id ? 'Revoking...' : 'Revoke'}
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={deletingId === inv.id}
                      onClick={() => void handleDelete(inv)}
                      className="px-2.5 py-1.5 rounded-lg border border-rose-200 dark:border-rose-900/60 bg-rose-50/80 dark:bg-rose-950/40 text-rose-600 dark:text-rose-400 hover:bg-rose-100 dark:hover:bg-rose-900/60 text-[11px] font-semibold flex items-center gap-1 cursor-pointer disabled:opacity-50"
                    >
                      <Trash2 className="w-3 h-3" />
                      {deletingId === inv.id ? 'Deleting...' : 'Delete'}
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
