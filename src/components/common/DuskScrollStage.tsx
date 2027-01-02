import React, { useLayoutEffect, useRef, useState } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { Sparkles } from 'lucide-react';
import { ThreeGlassHero, ThreeGlassHeroProps } from './ThreeGlassHero';

if (typeof window !== 'undefined') {
  gsap.registerPlugin(ScrollTrigger);
}

interface DuskScrollStageProps {
  id?: string;
  eyebrow: string;
  headline: string;
  subtitle?: string;
  meta?: React.ReactNode;
  actions?: React.ReactNode;
  hero3D: Omit<ThreeGlassHeroProps, 'dayProgress' | 'compact'>;
  horizonTitle?: string;
  horizonSubtitle?: string;
  compactHero3D?: boolean;
  children: React.ReactNode;
}

/**
 * Shared 7-Point Scholaris In-App Stage:
 * - 60-30-10 Dusk Sky (#0B091E -> #F8F5FF), Deep Violet (#5427B4/#874FFF), Orange CTA (#D9480F)
 * - 8px Spacing Scale (8, 16, 24, 32, 48)
 * - 2 Fonts (Space Grotesk + Plus Jakarta Sans) & 3-Step Typography Scale (124px / 30px / 26px)
 * - Cursor/Touch-reactive Three.js 3D Glass Card
 * - GSAP ScrollTrigger Night-to-Day cinematic scroll transition
 */
export const DuskScrollStage: React.FC<DuskScrollStageProps> = ({
  id,
  eyebrow,
  headline,
  subtitle,
  meta,
  actions,
  hero3D,
  horizonTitle = 'Night-to-Day Workspace Transition',
  horizonSubtitle = 'Live academic continuity synced across courses, coursework, and reviews.',
  compactHero3D = true,
  children,
}) => {
  const stageRef = useRef<HTMLDivElement>(null);
  const horizonRef = useRef<HTMLDivElement>(null);
  const nightLayerRef = useRef<HTMLDivElement>(null);
  const dawnGlowRef = useRef<HTMLDivElement>(null);
  const moonOrbRef = useRef<HTMLDivElement>(null);
  const sunOrbRef = useRef<HTMLDivElement>(null);
  const [dayProgress, setDayProgress] = useState(0);

  useLayoutEffect(() => {
    const root = stageRef.current;
    const triggerEl = horizonRef.current;
    if (!root || !triggerEl || typeof window === 'undefined') return;

    const prefersReducedMotion = window.matchMedia?.(
      '(prefers-reduced-motion: reduce)'
    ).matches;

    if (prefersReducedMotion) {
      setDayProgress(0.65);
      return;
    }

    const ctx = gsap.context(() => {
      if (nightLayerRef.current) {
        gsap.to(nightLayerRef.current, {
          opacity: 0,
          ease: 'none',
          scrollTrigger: {
            trigger: triggerEl,
            start: 'top 90%',
            end: 'bottom 20%',
            scrub: 0.65,
            onUpdate: (self) => {
              const quantized = Math.round(self.progress * 20) / 20;
              setDayProgress((prev) => (prev === quantized ? prev : quantized));
            },
          },
        });
      }

      if (dawnGlowRef.current) {
        gsap.fromTo(
          dawnGlowRef.current,
          { opacity: 0.16, scale: 0.94 },
          {
            opacity: 1,
            scale: 1.06,
            ease: 'none',
            scrollTrigger: {
              trigger: triggerEl,
              start: 'top 92%',
              end: 'bottom 20%',
              scrub: 0.65,
            },
          }
        );
      }

      if (moonOrbRef.current) {
        gsap.to(moonOrbRef.current, {
          y: 48,
          opacity: 0,
          scale: 0.78,
          ease: 'none',
          scrollTrigger: {
            trigger: triggerEl,
            start: 'top 92%',
            end: 'bottom 35%',
            scrub: 0.65,
          },
        });
      }

      if (sunOrbRef.current) {
        gsap.fromTo(
          sunOrbRef.current,
          { y: 48, opacity: 0.15, scale: 0.82 },
          {
            y: -4,
            opacity: 1,
            scale: 1.04,
            ease: 'none',
            scrollTrigger: {
              trigger: triggerEl,
              start: 'top 92%',
              end: 'bottom 25%',
              scrub: 0.65,
            },
          }
        );
      }
    }, stageRef);

    return () => ctx.revert();
  }, []);

  return (
    <div id={id} ref={stageRef} className="space-y-6">
      {/* App Hero Card + GSAP Night-to-Day Horizon */}
      <section className="rounded-3xl overflow-hidden border border-[#5427B4]/25 dark:border-[#874FFF]/30 bg-[#0B091E] text-[#F8F5FF] shadow-xl">
        <div className="relative p-4 sm:p-8 lg:p-12 overflow-hidden">
          <div
            ref={nightLayerRef}
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top_left,rgba(84,39,180,0.52),transparent_58%),radial-gradient(ellipse_at_bottom_right,rgba(217,72,15,0.22),transparent_58%)]"
          />

          <div className="relative z-10 grid grid-cols-1 xl:grid-cols-12 gap-6 sm:gap-8 items-center">
            <div className="xl:col-span-7 space-y-4 sm:space-y-6 text-start">
              <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-[#241054]/85 border border-[#874FFF]/45 text-[#E5DAFF] font-display text-[length:var(--type-display-label)] font-semibold leading-none max-w-full">
                <Sparkles className="w-4 h-4 sm:w-5 sm:h-5 text-[#F97316] shrink-0" aria-hidden="true" />
                <span className="truncate">{eyebrow}</span>
              </div>

              <h1 className="font-display text-[length:var(--type-display-headline)] font-bold tracking-tight leading-[0.94] text-[#F8F5FF] break-words">
                {headline}
              </h1>

              {subtitle && (
                <p className="font-body text-[length:var(--type-display-body)] text-[#DDD2FF] leading-snug max-w-2xl">
                  {subtitle}
                </p>
              )}

              {meta && (
                <div className="flex flex-wrap items-center gap-4 text-xs sm:text-sm text-[#CFC3F7] font-medium">
                  {meta}
                </div>
              )}

              {actions && (
                <div className="pt-2 flex flex-wrap items-center gap-4">
                  {actions}
                </div>
              )}
            </div>

            <div className="xl:col-span-5">
              <ThreeGlassHero
                {...hero3D}
                dayProgress={dayProgress}
                compact={compactHero3D}
              />
            </div>
          </div>
        </div>

        {/* GSAP ScrollTrigger Night -> Day Horizon Transition Strip */}
        <div
          ref={horizonRef}
          className="relative overflow-hidden px-4 sm:px-8 py-4 sm:py-6 bg-gradient-to-b from-[#0B091E] via-[#5427B4]/65 to-[#ECE6FF] dark:from-[#0B091E] dark:via-[#2D1466] dark:to-[#181236] border-t border-white/10"
        >
          <div
            ref={dawnGlowRef}
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 bottom-0 h-32 bg-[radial-gradient(ellipse_at_bottom,rgba(249,115,22,0.38),transparent_72%)]"
          />
          <div className="relative z-10 flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-4">
              <div
                ref={moonOrbRef}
                aria-hidden="true"
                className="w-8 h-8 rounded-full bg-gradient-to-br from-[#C4B5FD] to-[#5427B4] border border-white/30 shadow-md shadow-[#874FFF]/40 shrink-0"
              />
              <div
                ref={sunOrbRef}
                aria-hidden="true"
                className="w-8 h-8 rounded-full bg-gradient-to-br from-[#FDBA74] via-[#F97316] to-[#D9480F] border border-amber-200/70 shadow-md shadow-orange-500/45 shrink-0"
              />
              <div className="text-start">
                <p className="font-display text-sm sm:text-base font-bold text-[#1B133A] dark:text-[#F8F5FF]">
                  {horizonTitle}
                </p>
                <p className="text-xs text-[#35177A] dark:text-[#CFC3F7]">
                  {horizonSubtitle}
                </p>
              </div>
            </div>

            <div
              className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-[#1B123F]/75 border border-white/20 text-xs font-semibold text-[#F8F5FF] tabular-nums"
              aria-hidden="true"
            >
              <span>Dusk Cycle</span>
              <span className="font-mono">{Math.round(dayProgress * 100)}%</span>
            </div>
          </div>
        </div>
      </section>

      {/* Main Content Workspace below Horizon */}
      <div className="space-y-6">{children}</div>
    </div>
  );
};

export default DuskScrollStage;
