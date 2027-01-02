import React, { useEffect, useLayoutEffect, useRef } from 'react';
import { gsap } from 'gsap';

const useIsomorphicLayoutEffect =
  typeof window !== 'undefined' ? useLayoutEffect : useEffect;

export interface TextBlockAnimationProps {
  children?: React.ReactNode;
  text?: string | string[];
  blockColor?: string;
  textColor?: string;
  duration?: number;
  delay?: number;
  stagger?: number;
  direction?: 'left-to-right' | 'right-to-left' | 'top-to-bottom';
  className?: string;
  textClassName?: string;
  as?: React.ElementType;
  triggerOnView?: boolean;
  repeat?: boolean;
  onComplete?: () => void;
}

export const TextBlockAnimation: React.FC<TextBlockAnimationProps> = ({
  children,
  text,
  blockColor = '#2563eb',
  textColor,
  duration = 0.45,
  delay = 0.05,
  stagger = 0.1,
  direction = 'left-to-right',
  className = '',
  textClassName = '',
  as: Component = 'div',
  triggerOnView = true,
  repeat = false,
  onComplete,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const hasAnimatedRef = useRef(false);
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;

  // Value-based stable key prevents inline array literals from resetting GSAP on parent re-renders
  const lineKey = React.useMemo(() => {
    if (Array.isArray(text)) return text.join('\u0001');
    if (typeof text === 'string') return text;
    if (typeof children === 'string') return children;
    return '';
  }, [text, children]);

  const lines: string[] = React.useMemo(() => {
    if (!lineKey) return [];
    return Array.isArray(text) ? text : lineKey.split('\n');
  }, [lineKey]);

  const hasCenteredParent = className.includes('items-center');

  useIsomorphicLayoutEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const blockElements = el.querySelectorAll<HTMLElement>('.tba-block');
    const textElements = el.querySelectorAll<HTMLElement>('.tba-text');

    if (blockElements.length === 0 || textElements.length === 0) return;

    if (hasAnimatedRef.current && !repeat) {
      gsap.set(textElements, { opacity: 1, clearProps: 'transform' });
      gsap.set(blockElements, { scaleX: 0, scaleY: 0, opacity: 0, display: 'none' });
      return;
    }

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (prefersReducedMotion) {
      hasAnimatedRef.current = true;
      gsap.set(textElements, { opacity: 1 });
      gsap.set(blockElements, { scaleX: 0, scaleY: 0, opacity: 0, display: 'none' });
      return;
    }

    let observer: IntersectionObserver | null = null;
    let safetyTimer: number | null = null;

    const revealImmediately = () => {
      hasAnimatedRef.current = true;
      gsap.set(textElements, { opacity: 1, clearProps: 'transform' });
      gsap.set(blockElements, { scaleX: 0, scaleY: 0, opacity: 0, display: 'none' });
    };

    // Hide text synchronously before paint to eliminate FOUC flash before wipe
    gsap.set(textElements, { opacity: 0 });
    gsap.set(blockElements, { scaleX: 0, scaleY: direction === 'top-to-bottom' ? 0 : 1, opacity: 0, display: 'block' });

    const ctx = gsap.context(() => {
      const runAnimation = () => {
        if (hasAnimatedRef.current && !repeat) return;

        const maxDurationMs = Math.ceil(
          (delay + duration * 1.2 + Math.max(1, blockElements.length) * stagger) * 1000
        ) + 350;

        if (safetyTimer) window.clearTimeout(safetyTimer);
        safetyTimer = window.setTimeout(() => {
          revealImmediately();
        }, maxDurationMs);

        const tl = gsap.timeline({
          delay,
          onComplete: () => {
            if (safetyTimer) {
              window.clearTimeout(safetyTimer);
              safetyTimer = null;
            }
            revealImmediately();
            onCompleteRef.current?.();
          },
        });

        const itemCount = Math.max(lines.length, textElements.length);
        for (let index = 0; index < itemCount; index++) {
          const block = blockElements[index];
          const txt = textElements[index];
          if (!block || !txt) continue;

          const lineDelay = index * stagger;

          if (direction === 'left-to-right') {
            gsap.set(block, { transformOrigin: 'left center', scaleX: 0, scaleY: 1, opacity: 1, force3D: true });
            tl.to(
              block,
              { scaleX: 1, duration: duration * 0.5, ease: 'power2.inOut', force3D: true },
              lineDelay
            )
              .set(txt, { opacity: 1 }, lineDelay + duration * 0.48)
              .set(block, { transformOrigin: 'right center' }, lineDelay + duration * 0.5)
              .to(
                block,
                { scaleX: 0, duration: duration * 0.48, ease: 'power2.inOut', force3D: true },
                lineDelay + duration * 0.5
              );
          } else if (direction === 'right-to-left') {
            gsap.set(block, { transformOrigin: 'right center', scaleX: 0, scaleY: 1, opacity: 1, force3D: true });
            tl.to(
              block,
              { scaleX: 1, duration: duration * 0.5, ease: 'power2.inOut', force3D: true },
              lineDelay
            )
              .set(txt, { opacity: 1 }, lineDelay + duration * 0.48)
              .set(block, { transformOrigin: 'left center' }, lineDelay + duration * 0.5)
              .to(
                block,
                { scaleX: 0, duration: duration * 0.48, ease: 'power2.inOut', force3D: true },
                lineDelay + duration * 0.5
              );
          } else {
            gsap.set(block, { transformOrigin: 'top center', scaleX: 1, scaleY: 0, opacity: 1, force3D: true });
            tl.to(
              block,
              { scaleY: 1, duration: duration * 0.5, ease: 'power2.inOut', force3D: true },
              lineDelay
            )
              .set(txt, { opacity: 1 }, lineDelay + duration * 0.48)
              .set(block, { transformOrigin: 'bottom center' }, lineDelay + duration * 0.5)
              .to(
                block,
                { scaleY: 0, duration: duration * 0.48, ease: 'power2.inOut', force3D: true },
                lineDelay + duration * 0.5
              );
          }
        }
      };

      if (triggerOnView && typeof IntersectionObserver !== 'undefined') {
        let hasTriggered = false;
        observer = new IntersectionObserver(
          (entries) => {
            entries.forEach((entry) => {
              if (entry.isIntersecting && (!hasTriggered || repeat)) {
                hasTriggered = true;
                runAnimation();
                if (!repeat && observer) {
                  observer.disconnect();
                }
              }
            });
          },
          { threshold: 0.05 }
        );
        observer.observe(el);
      } else {
        runAnimation();
      }
    }, containerRef);

    return () => {
      if (safetyTimer) window.clearTimeout(safetyTimer);
      observer?.disconnect();
      ctx.revert();
    };
  }, [lineKey, blockColor, duration, delay, stagger, direction, triggerOnView, repeat]);

  if (lines.length === 0 && children) {
    return (
      <Component ref={containerRef as any} className={`relative inline-block ${className}`}>
        <div className="relative inline-block overflow-hidden">
          <div className="tba-text" style={{ color: textColor }}>
            {children}
          </div>
          <div
            className="tba-block absolute inset-0 pointer-events-none z-10 rounded-md"
            style={{ backgroundColor: blockColor, transform: 'scaleX(0)' }}
          />
        </div>
      </Component>
    );
  }

  return (
    <Component ref={containerRef as any} className={`flex flex-col gap-1.5 ${className}`}>
      {lines.map((line, idx) => (
        <div
          key={idx}
          className={`relative inline-block overflow-hidden max-w-full ${
            hasCenteredParent ? 'self-center text-center' : 'self-start text-start'
          }`}
        >
          <span
            className={`tba-text inline-block ${textClassName}`}
            style={{ color: textColor }}
          >
            {line}
          </span>
          <div
            className="tba-block absolute inset-0 pointer-events-none z-10 rounded-md"
            style={{ backgroundColor: blockColor, transform: 'scaleX(0)' }}
          />
        </div>
      ))}
    </Component>
  );
};

export default TextBlockAnimation;
