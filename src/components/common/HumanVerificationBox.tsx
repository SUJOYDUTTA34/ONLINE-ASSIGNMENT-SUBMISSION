import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  consumePreloadedHumanChallenge,
  fetchHumanChallenge,
  HumanChallengePayload,
} from '../../services/dbSync';
import { ShieldCheck, RefreshCw, CheckCircle2, Loader2 } from 'lucide-react';

export interface HumanProofValue {
  challengeToken: string;
  challengeAnswer: string;
  honeypot: string;
}

interface HumanVerificationBoxProps {
  resetTrigger?: number;
  onProofChange: (proof: HumanProofValue | null) => void;
  onVerifiedEnter?: () => void;
  compact?: boolean;
}

export const HumanVerificationBox: React.FC<HumanVerificationBoxProps> = ({
  resetTrigger = 0,
  onProofChange,
  onVerifiedEnter,
  compact = false,
}) => {
  const [challenge, setChallenge] = useState<HumanChallengePayload | null>(() =>
    consumePreloadedHumanChallenge()
  );
  const [loadingChallenge, setLoadingChallenge] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [answer, setAnswer] = useState('');
  const [honeypot, setHoneypot] = useState('');
  const [verified, setVerified] = useState(false);
  const [challengeError, setChallengeError] = useState(false);
  const onProofChangeRef = useRef(onProofChange);
  onProofChangeRef.current = onProofChange;
  const containerRef = useRef<HTMLDivElement | null>(null);
  const retryCountRef = useRef(0);
  const retryTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isInitialMountRef = useRef(true);

  const clearRetryTimer = () => {
    if (retryTimerRef.current) {
      clearTimeout(retryTimerRef.current);
      retryTimerRef.current = null;
    }
  };

  const loadChallenge = useCallback(async (forceFresh = false, isAutoRetry = false) => {
    clearRetryTimer();
    if (!isAutoRetry) {
      retryCountRef.current = 0;
      setExpanded(false);
    }
    setChallengeError(false);
    setVerified(false);
    setAnswer('');
    onProofChangeRef.current(null);

    if (!forceFresh) {
      const preloaded = consumePreloadedHumanChallenge();
      if (preloaded) {
        setChallenge(preloaded);
        setLoadingChallenge(false);
        return;
      }
    }

    setLoadingChallenge(true);
    const data = await fetchHumanChallenge(forceFresh);
    setChallenge(data);
    setLoadingChallenge(false);

    if (!data) {
      setChallengeError(true);
      if (retryCountRef.current < 3) {
        retryCountRef.current += 1;
        retryTimerRef.current = setTimeout(() => {
          void loadChallenge(true, true);
        }, 1200);
      }
    }
  }, []);

  useEffect(() => {
    if (isInitialMountRef.current) {
      isInitialMountRef.current = false;
      if (challenge) {
        onProofChangeRef.current(null);
        return clearRetryTimer;
      }
    }
    void loadChallenge(false, false);
    return clearRetryTimer;
  }, [resetTrigger, loadChallenge]);

  const handleAnswerChange = (val: string) => {
    const clean = val.replace(/\D/g, '').slice(0, 3);
    setAnswer(clean);
    if (!challenge || !clean) {
      setVerified(false);
      onProofChangeRef.current(null);
      return;
    }

    // Parse "a + b = ?" locally for instant visual check; server still verifies HMAC + answer + nonce
    const match = challenge.prompt.match(/(\d+)\s*\+\s*(\d+)/);
    const expected = match ? String(Number(match[1]) + Number(match[2])) : null;

    if (expected && clean === expected) {
      const proofPayload: HumanProofValue = {
        challengeToken: challenge.challengeToken,
        challengeAnswer: clean,
        honeypot,
      };
      setVerified(true);
      onProofChangeRef.current(proofPayload);

      // Keep keyboard focus inside the parent form (submit button) when Ans unmounts so pressing Enter submits immediately
      setTimeout(() => {
        const form = containerRef.current?.closest('form');
        const submitBtn = form?.querySelector<HTMLButtonElement>('button[type="submit"]');
        submitBtn?.focus();
      }, 0);
    } else {
      setVerified(false);
      onProofChangeRef.current(null);
    }
  };

  const handleCheckboxClick = () => {
    if (verified) return;
    setExpanded(true);
    if (!challenge && !loadingChallenge) {
      void loadChallenge(false, true);
    }
  };

  return (
    <div
      ref={containerRef}
      className={`rounded-xl border transition-colors ${
        verified
          ? 'border-emerald-300 dark:border-emerald-800 bg-emerald-50/70 dark:bg-emerald-950/30'
          : 'border-slate-200 dark:border-slate-700 bg-slate-50/80 dark:bg-slate-800/60'
      } ${compact ? 'px-3 py-2' : 'px-3.5 py-2.5'}`}
    >
      {/* Hidden Honeypot Trap for Automated Bots */}
      <input
        type="text"
        name="website_url_hp"
        value={honeypot}
        onChange={(e) => setHoneypot(e.target.value)}
        tabIndex={-1}
        autoComplete="off"
        aria-hidden="true"
        className="hidden"
      />

      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={handleCheckboxClick}
          className="flex items-center gap-2.5 text-start cursor-pointer select-none"
        >
          <span
            className={`w-5 h-5 rounded-md border flex items-center justify-center transition-colors shrink-0 ${
              verified
                ? 'bg-emerald-600 border-emerald-600 text-white'
                : expanded
                ? 'border-blue-500 bg-blue-50 dark:bg-blue-950/50'
                : 'border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900'
            }`}
          >
            {expanded && !verified && loadingChallenge ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin text-blue-500" />
            ) : verified ? (
              <CheckCircle2 className="w-3.5 h-3.5" />
            ) : null}
          </span>
          <span className="text-xs font-semibold text-slate-800 dark:text-slate-100">
            {verified ? "Verified: I'm not a robot" : "I'm not a robot"}
          </span>
        </button>

        <div className="flex items-center gap-1.5 text-[10px] text-slate-400 dark:text-slate-500 shrink-0">
          <ShieldCheck className={`w-3.5 h-3.5 ${verified ? 'text-emerald-600 dark:text-emerald-400' : 'text-blue-500'}`} />
          <span>Firewall</span>
          <button
            type="button"
            onClick={() => void loadChallenge(true, false)}
            title="Refresh verification check"
            className="p-0.5 hover:text-slate-600 dark:hover:text-slate-300 cursor-pointer"
          >
            <RefreshCw className="w-3 h-3" />
          </button>
        </div>
      </div>

      {expanded && !verified && (
        <div className="mt-2 pt-2 border-t border-slate-200/80 dark:border-slate-700/70 flex items-center justify-between gap-2">
          <span className="text-[11px] font-medium text-slate-600 dark:text-slate-300">
            {loadingChallenge ? (
              'Preparing check...'
            ) : challenge?.prompt ? (
              <>
                Quick check:{' '}
                <strong className="font-mono text-slate-900 dark:text-white">
                  {challenge.prompt}
                </strong>
              </>
            ) : challengeError ? (
              <span className="text-amber-600 dark:text-amber-400">
                Waking server — tap ↻ to retry
              </span>
            ) : (
              'Loading...'
            )}
          </span>
          <input
            type="text"
            dir="ltr"
            inputMode="numeric"
            enterKeyHint="go"
            value={answer}
            onChange={(e) => handleAnswerChange(e.target.value)}
            onKeyDown={(e) => {
              if ((e.key === 'Enter' || e.keyCode === 13) && verified && onVerifiedEnter) {
                e.preventDefault();
                onVerifiedEnter();
              }
            }}
            placeholder="Ans"
            autoFocus
            className="w-16 px-2 py-1 text-center text-xs font-mono font-bold rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-slate-900 dark:text-white outline-none focus:border-blue-500"
          />
        </div>
      )}
    </div>
  );
};
