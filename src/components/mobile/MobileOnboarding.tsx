import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { CalendarClock, UploadCloud, Users, ArrowRight } from 'lucide-react';
import scholarisLogo from '../../assets/images/scholaris-logo.jpg';

interface MobileOnboardingProps {
  onComplete: () => void;
}

const SLIDES = [
  {
    id: 'deadlines',
    icon: CalendarClock,
    badge: 'Smart Deadlines',
    accentBg: 'bg-blue-500/15 text-blue-600 dark:text-blue-400 border-blue-500/20',
    title: 'Track Assignments & Deadlines',
    description:
      'Never miss a submission date. View upcoming due dates, instructions, and late rules across all your courses at a glance.',
  },
  {
    id: 'uploads',
    icon: UploadCloud,
    badge: 'Fast Mobile Workflow',
    accentBg: 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-emerald-500/20',
    title: 'Instant Uploads & Grades',
    description:
      'Submit coursework directly from your phone, get instant submission receipts, and read faculty feedback as soon as marks publish.',
  },
  {
    id: 'workspace',
    icon: Users,
    badge: 'Campus Workspace',
    accentBg: 'bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 border-indigo-500/20',
    title: 'Built for Students & Faculty',
    description:
      'Role-based dashboards for students, teachers, and department administrators — synced securely with your institution.',
  },
] as const;

export const MobileOnboarding: React.FC<MobileOnboardingProps> = ({ onComplete }) => {
  const [step, setStep] = useState(0);
  const current = SLIDES[step];
  const Icon = current.icon;
  const isLast = step === SLIDES.length - 1;

  return (
    <div className="min-h-dvh bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col pt-safe pb-safe">
      {/* Top Bar with Skip */}
      <div className="px-5 pt-4 pb-2 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-xl overflow-hidden border border-slate-200 dark:border-slate-700 bg-white p-0.5">
            <img
              src={scholarisLogo}
              alt="Scholaris"
              className="w-full h-full object-cover rounded-[7px]"
            />
          </div>
          <span className="text-sm font-bold tracking-tight">Scholaris</span>
        </div>

        <button
          id="onboarding-skip-btn"
          type="button"
          onClick={onComplete}
          className="px-3 py-1.5 rounded-full text-xs font-semibold text-slate-500 dark:text-slate-400 hover:bg-slate-200/70 dark:hover:bg-slate-800 transition-colors cursor-pointer"
        >
          Skip
        </button>
      </div>

      {/* Slide Content */}
      <div className="flex-1 flex flex-col items-center justify-center px-6 py-8 text-center max-w-md mx-auto w-full">
        <AnimatePresence mode="wait">
          <motion.div
            key={current.id}
            initial={{ opacity: 0, x: 24 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -24 }}
            transition={{ duration: 0.22, ease: 'easeOut' }}
            className="flex flex-col items-center"
          >
            <div className="w-24 h-24 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-lg flex items-center justify-center mb-7">
              <div className={`w-14 h-14 rounded-2xl border flex items-center justify-center ${current.accentBg}`}>
                <Icon className="w-7 h-7" />
              </div>
            </div>

            <span className={`inline-flex items-center px-3 py-1 rounded-full text-[11px] font-bold border mb-4 ${current.accentBg}`}>
              {current.badge}
            </span>

            <h1 className="text-2xl font-black tracking-tight text-slate-900 dark:text-white leading-snug">
              {current.title}
            </h1>

            <p className="mt-3 text-sm text-slate-600 dark:text-slate-300 leading-relaxed max-w-xs">
              {current.description}
            </p>
          </motion.div>
        </AnimatePresence>
      </div>

      {/* Bottom Controls */}
      <div className="px-6 pb-8 pt-2 max-w-md mx-auto w-full space-y-5">
        {/* Progress Dots */}
        <div className="flex items-center justify-center gap-2">
          {SLIDES.map((s, idx) => (
            <button
              key={s.id}
              type="button"
              aria-label={`Slide ${idx + 1}`}
              onClick={() => setStep(idx)}
              className={`h-2 rounded-full transition-all cursor-pointer ${
                idx === step
                  ? 'w-7 bg-blue-600 dark:bg-blue-500'
                  : 'w-2 bg-slate-300 dark:bg-slate-700'
              }`}
            />
          ))}
        </div>

        <button
          id={isLast ? 'onboarding-get-started-btn' : 'onboarding-next-btn'}
          type="button"
          onClick={() => {
            if (isLast) {
              onComplete();
            } else {
              setStep((prev) => prev + 1);
            }
          }}
          className="w-full py-3.5 px-5 rounded-2xl bg-blue-600 hover:bg-blue-700 active:scale-[0.99] text-white text-sm font-bold shadow-lg shadow-blue-600/25 flex items-center justify-center gap-2 transition-all cursor-pointer"
        >
          <span>{isLast ? 'Get Started' : 'Next'}</span>
          <ArrowRight className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
};
