import React, { useCallback, useEffect, useState } from 'react';
import {
  KeyRound,
  Plus,
  Eye,
  EyeOff,
  Copy,
  Check,
  RefreshCw,
  Ban,
  ShieldCheck,
} from 'lucide-react';
import {
  fetchFacultyInviteCodes,
  generateFacultyInviteCode,
  revokeFacultyInviteCode,
} from '../../services/dbSync';
import { FacultyInviteCodeRecord } from '../../types';
import { useNotifications } from '../../context/NotificationContext';

export const FacultyInvitePanel: React.FC = () => {
  const { showToast } = useNotifications();
  const [invites, setInvites] = useState<FacultyInviteCodeRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [revokingId, setRevokingId] = useState<string | null>(null);
  const [revealedIds, setRevealedIds] = useState<Record<string, boolean>>({});
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const loadInvites = useCallback(async () => {
    setLoading(true);
    try {
      const list = await fetchFacultyInviteCodes();
      setInvites(list);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadInvites();
  }, [loadInvites]);

  const handleGenerate = async () => {
    if (generating) return;
    setGenerating(true);
    try {
      const res = await generateFacultyInviteCode();
      if (!res.success || !res.invite) {
        showToast({
          type: 'error',
          title: 'Failed to Generate Invite Code',
          message: res.error || 'Could not generate invite code. Please check server connection.',
        });
        return;
      }
      setInvites((prev) => [res.invite!, ...prev]);
      setRevealedIds((prev) => ({ ...prev, [res.invite!.id]: true }));
      try {
        await navigator.clipboard?.writeText(res.invite.code);
        setCopiedId(res.invite.id);
        setTimeout(() => setCopiedId((curr) => (curr === res.invite!.id ? null : curr)), 2500);
      } catch {}
      showToast({
        type: 'success',
        title: 'Faculty Invite Code Generated',
        message: 'New single-use Teacher / Faculty invite code saved to database and copied to clipboard.',
      });
    } finally {
      setGenerating(false);
    }
  };

  const handleRevoke = async (inv: FacultyInviteCodeRecord) => {
    if (revokingId) return;
    setRevokingId(inv.id);
    try {
      const res = await revokeFacultyInviteCode(inv.id);
      if (!res.success) {
        showToast({
          type: 'error',
          title: 'Revoke Failed',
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
        message: 'The unused faculty invite code has been deactivated.',
      });
    } finally {
      setRevokingId(null);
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

  const activeCount = invites.filter((i) => i.status === 'active').length;
  const usedCount = invites.filter((i) => i.status === 'used').length;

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
                {activeCount} Active
              </span>
              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                {usedCount} Used
              </span>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              One-click generate SQL-backed invite codes required for new Teacher / Faculty sign-ups.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => void loadInvites()}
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
            disabled={generating}
            className="px-4 py-2 rounded-xl bg-purple-600 hover:bg-purple-700 disabled:opacity-60 text-white text-xs font-bold shadow-xs flex items-center gap-1.5 cursor-pointer transition-colors"
          >
            <Plus className="w-4 h-4" />
            {generating ? 'Generating...' : 'Generate Invite Code'}
          </button>
        </div>
      </div>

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
            Click &ldquo;Generate Invite Code&rdquo; above to issue a single-use code for a new teacher or faculty member.
          </p>
        </div>
      ) : (
        <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-80 overflow-y-auto">
          {invites.map((inv) => {
            const isRevealed = Boolean(revealedIds[inv.id]);
            const isCopied = copiedId === inv.id;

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
                      {inv.status}
                    </span>
                  </div>

                  <div className="text-[11px] text-slate-500 dark:text-slate-400">
                    {inv.status === 'used' && (inv.usedByName || inv.usedByEmail) ? (
                      <span>
                        Redeemed by <strong className="text-slate-700 dark:text-slate-200">{inv.usedByName || inv.usedByEmail}</strong>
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

                {inv.status === 'active' && (
                  <button
                    type="button"
                    disabled={revokingId === inv.id}
                    onClick={() => void handleRevoke(inv)}
                    className="self-start sm:self-auto px-2.5 py-1.5 rounded-lg border border-rose-200 dark:border-rose-900/60 bg-rose-50/70 dark:bg-rose-950/30 text-rose-600 dark:text-rose-400 hover:bg-rose-100 dark:hover:bg-rose-900/50 text-[11px] font-semibold flex items-center gap-1 cursor-pointer shrink-0 disabled:opacity-60"
                  >
                    <Ban className="w-3 h-3" />
                    Revoke
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
