import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { CalendarClock, UploadCloud, Users, ArrowRight, Sparkles } from 'lucide-react';
import { ShinyButton } from '@/components/ui/shiny-button';
import { ThreeGlassHero } from '../common/ThreeGlassHero';
import scholarisLogo from '../../assets/images/scholaris-logo.jpg';

interface MobileOnboardingProps {
  onComplete: () => void;
}

const SLIDES = [
  {
    id: 'deadlines',
    icon: CalendarClock,
    badge: 'Smart Deadlines',
    metricLabel: 'Deadline Sync',
    metricValue: '24/7 Live',
    secondaryLabel: 'Horizon',
    secondaryValue: 'Dusk -> Dawn',
    title: 'Track Deadlines',
    description:
      'Never miss a submission date. View upcoming due dates, instructions, and late rules across all courses at a glance.',
  },
  {
    id: 'uploads',
    icon: UploadCloud,
    badge: 'Fast Mobile Workflow',
    metricLabel: 'Receipt Mode',
    metricValue: 'SHA-256',
    secondaryLabel: 'Grades',
    secondaryValue: 'Instant Alerts',
    title: 'Instant Uploads',
    description:
      'Submit coursework directly from your phone, get instant submission receipts, and read faculty feedback as soon as marks publish.',
  },
  {
    id: 'workspace',
    icon: Users,
    badge: 'Campus Workspace',
    metricLabel: 'Access Control',
    metricValue: 'Role-Isolated',
    secondaryLabel: 'Sync',
    secondaryValue: 'Real-Time',
    title: 'Built for Campus',
    description:
      'Role-based workspaces for students, faculty, and department administrators — synced securely with your institution.',
  },
] as const;

export const MobileOnboarding: React.FC<MobileOnboardingProps> = ({ onComplete }) => {
  const [step, setStep] = useState(0);
  const [startedSuccess, setStartedSuccess] = useState(false);
  const current = SLIDES[step];
  const Icon = current.icon;
  const isLast = step === SLIDES.length - 1;
  const duskProgress = step / Math.max(1, SLIDES.length - 1);

  const handlePrimaryAdvance = () => {
    if (isLast) {
      setStartedSuccess(true);
      window.setTimeout(() => onComplete(), 320);
    } else {
      setStep((prev) => prev + 1);
    }
  };

  return (
    <div
      className={`min-h-dvh flex flex-col pt-safe pb-safe safe-inline font-body transition-colors duration-500 ${
        step === 0
          ? 'bg-[#0B091E] text-[#F8F5FF]'
          : step === 1
          ? 'bg-gradient-to-b from-[#0B091E] via-[#241054] to-[#5427B4] text-[#F8F5FF]'
          : 'bg-gradient-to-b from-[#241054] via-[#5427B4]/35 to-[#F8F5FF] dark:from-[#0B091E] dark:via-[#241054] dark:to-[#130E2E] text-[#1B133A] dark:text-[#F8F5FF]'
      }`}
    >
      {/* Top Bar (8px Grid) */}
      <div className="px-4 sm:px-6 pt-4 pb-2 flex items-center justify-between gap-4">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-xl overflow-hidden border border-[#874FFF]/40 bg-white p-0.5 shadow-xs">
            <img
              src={scholarisLogo}
              alt="Scholaris"
              className="w-full h-full object-cover rounded-[7px]"
            />
          </div>
          <span className="font-display text-base font-bold tracking-tight">Scholaris</span>
        </div>

        <ShinyButton
          id="onboarding-skip-btn"
          type="button"
          variant="ghost"
          size="sm"
          onClick={onComplete}
          className={step < 2 ? 'text-[#DDD2FF] hover:bg-white/10' : ''}
        >
          Skip
        </ShinyButton>
      </div>

      {/* Main Content */}
      <div className="flex-1 flex flex-col items-center justify-center px-4 sm:px-6 py-6 text-center max-w-2xl mx-auto w-full gap-6">
        <div className="w-full">
          <ThreeGlassHero
            compact
            dayProgress={duskProgress}
            title={`Scholaris · ${current.title}`}
            subtitle="Interactive 3D Workspace Preview"
            badgeLabel={`${step + 1} / ${SLIDES.length}`}
            primaryMetricLabel={current.metricLabel}
            primaryMetricValue={current.metricValue}
            secondaryMetricLabel={current.secondaryLabel}
            secondaryMetricValue={current.secondaryValue}
            footerLeft="Touch or move to tilt"
          />
        </div>

        <AnimatePresence mode="wait">
          <motion.div
            key={current.id}
            initial={{ opacity: 0, x: 24 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -24 }}
            transition={{ duration: 0.24, ease: 'easeOut' }}
            className="flex flex-col items-center space-y-4"
          >
            <span className="inline-flex items-center gap-2 px-4 py-2 rounded-full text-xs font-semibold bg-[#241054]/85 text-[#E5DAFF] border border-[#874FFF]/45 font-display">
              <Sparkles className="w-3.5 h-3.5 text-[#F97316]" aria-hidden="true" />
              <Icon className="w-3.5 h-3.5 text-[#C4B5FD]" aria-hidden="true" />
              {current.badge}
            </span>

            <h1 className="font-display text-[length:var(--type-display-headline)] font-bold tracking-tight leading-[0.95] break-words">
              {current.title}
            </h1>

            <p
              className={`font-body text-[length:var(--type-display-body)] leading-snug max-w-lg ${
                step < 2 ? 'text-[#DDD2FF]' : 'text-[#35177A] dark:text-[#DDD2FF]'
              }`}
            >
              {current.description}
            </p>
          </motion.div>
        </AnimatePresence>
      </div>

      {/* Bottom Controls (8px Grid + 10% Orange CTA) */}
      <div className="px-4 sm:px-6 pb-8 pt-2 max-w-md mx-auto w-full space-y-4">
        <div className="flex items-center justify-center gap-2">
          {SLIDES.map((s, idx) => (
            <button
              key={s.id}
              type="button"
              aria-label={`Slide ${idx + 1}`}
              onClick={() => setStep(idx)}
              className={`h-2 rounded-full transition-all duration-200 cursor-pointer ${
                idx === step
                  ? 'w-8 bg-[#D9480F]'
                  : 'w-2 bg-[#874FFF]/45 hover:bg-[#874FFF]'
              }`}
            />
          ))}
        </div>

        <ShinyButton
          id={isLast ? 'onboarding-get-started-btn' : 'onboarding-next-btn'}
          type="button"
          variant="cta"
          size="lg"
          isSuccess={startedSuccess}
          successText="Opening Portal"
          onClick={handlePrimaryAdvance}
          icon={<ArrowRight className="w-4 h-4 rtl:rotate-180" />}
          iconPosition="right"
          className="w-full"
        >
          {isLast ? 'Get Started' : 'Next'}
        </ShinyButton>
      </div>
    </div>
  );
};
