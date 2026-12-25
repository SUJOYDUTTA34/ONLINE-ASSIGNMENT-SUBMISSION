import React, { useEffect, useRef } from 'react';
import { cn } from '@/lib/utils';

export interface SonarGridProps extends React.HTMLAttributes<HTMLDivElement> {
  spacing?: number;
  dotSize?: number;
  dotColor?: string;
  ringColor?: string;
  maxRadius?: number;
  speed?: number;
  ambientInterval?: number;
  enableClick?: boolean;
  enableHover?: boolean;
  children?: React.ReactNode;
}

interface Ring {
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  speed: number;
  opacity: number;
  color: string;
}

export const SonarGrid: React.FC<SonarGridProps> = ({
  spacing = 28,
  dotSize = 1.2,
  dotColor,
  ringColor,
  maxRadius = 380,
  speed = 1.6,
  ambientInterval = 4000,
  enableClick = true,
  enableHover = false,
  className,
  children,
  ...props
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const ringsRef = useRef<Ring[]>([]);
  const animationFrameRef = useRef<number | null>(null);
  const lastAmbientTimeRef = useRef<number>(Date.now());

  useEffect(() => {
    const container = containerRef.current;
    const canvas = canvasRef.current;
    if (!container || !canvas) return;

    const ctx = canvas.getContext('2d', { alpha: true });
    if (!ctx) return;

    // Check system preference for reduced motion
    const prefersReducedMotion = window.matchMedia(
      '(prefers-reduced-motion: reduce)'
    ).matches;

    // Initial mid-flight ring at first paint
    const rect = container.getBoundingClientRect();
    const initialRingColor = ringColor || 'rgba(37, 99, 235, ';
    ringsRef.current = [
      {
        x: rect.width * 0.5,
        y: rect.height * 0.45,
        radius: Math.min(rect.width, rect.height) * 0.35,
        maxRadius: Math.max(rect.width, rect.height) * 0.75 || maxRadius,
        speed: prefersReducedMotion ? 0.4 : speed,
        opacity: 0.6,
        color: initialRingColor,
      },
    ];

    let dpr = Math.min(window.devicePixelRatio || 1, window.innerWidth < 768 ? 1.5 : 2);
    let width = 0;
    let height = 0;
    let isVisible = true;
    const offscreenCanvas = document.createElement('canvas');
    const offscreenCtx = offscreenCanvas.getContext('2d');
    let cachedDark: boolean | null = null;

    const rebuildStaticGrid = (dark: boolean) => {
      if (!offscreenCtx || width === 0 || height === 0) return;
      cachedDark = dark;
      offscreenCanvas.width = Math.max(1, Math.floor(width * dpr));
      offscreenCanvas.height = Math.max(1, Math.floor(height * dpr));
      offscreenCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
      offscreenCtx.clearRect(0, 0, width, height);
      offscreenCtx.fillStyle =
        dotColor || (dark ? 'rgba(255, 255, 255, 0.12)' : 'rgba(15, 23, 42, 0.10)');

      const cols = Math.ceil(width / spacing) + 1;
      const rows = Math.ceil(height / spacing) + 1;
      offscreenCtx.beginPath();
      for (let c = 0; c < cols; c++) {
        const dotX = c * spacing;
        for (let r = 0; r < rows; r++) {
          const dotY = r * spacing;
          offscreenCtx.moveTo(dotX + dotSize, dotY);
          offscreenCtx.arc(dotX, dotY, dotSize, 0, Math.PI * 2);
        }
      }
      offscreenCtx.fill();
    };

    const isDarkMode = () =>
      document.documentElement.classList.contains('dark');

    let idleTimeoutId: number | null = null;
    let isDisposed = false;

    const scheduleRender = () => {
      if (isDisposed || animationFrameRef.current !== null) return;
      if (!isVisible || document.visibilityState === 'hidden' || width === 0 || height === 0) return;
      if (idleTimeoutId !== null) {
        window.clearTimeout(idleTimeoutId);
        idleTimeoutId = null;
      }
      animationFrameRef.current = requestAnimationFrame(render);
    };

    const resize = () => {
      if (!container || !canvas) return;
      const bRect = container.getBoundingClientRect();
      width = bRect.width;
      height = bRect.height;
      dpr = Math.min(window.devicePixelRatio || 1, window.innerWidth < 768 ? 1.5 : 2);

      canvas.width = Math.max(1, Math.floor(width * dpr));
      canvas.height = Math.max(1, Math.floor(height * dpr));
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      rebuildStaticGrid(isDarkMode());
      scheduleRender();
    };

    const resizeObserver = new ResizeObserver(() => {
      resize();
    });
    resizeObserver.observe(container);

    const intersectionObserver =
      typeof IntersectionObserver !== 'undefined'
        ? new IntersectionObserver(
            (entries) => {
              isVisible = entries[0]?.isIntersecting ?? true;
              if (isVisible) {
                scheduleRender();
              } else if (idleTimeoutId !== null) {
                window.clearTimeout(idleTimeoutId);
                idleTimeoutId = null;
              }
            },
            { threshold: 0.01 }
          )
        : null;
    if (intersectionObserver) intersectionObserver.observe(container);
    resize();

    const addRing = (x: number, y: number, customMaxRadius?: number) => {
      if (prefersReducedMotion) return;
      const ringMax = customMaxRadius || Math.max(width, height) * 0.65 || maxRadius;
      ringsRef.current.push({
        x,
        y,
        radius: 0,
        maxRadius: ringMax,
        speed: speed,
        opacity: 1,
        color: ringColor || 'rgba(37, 99, 235, ',
      });
      scheduleRender();
    };

    const handleClick = (e: MouseEvent) => {
      if (!enableClick || !container) return;
      const rect = container.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;
      addRing(x, y);
    };

    const handleMouseMove = (e: MouseEvent) => {
      if (!enableHover || !container) return;
      const now = Date.now();
      if (now - lastAmbientTimeRef.current > 800) {
        const rect = container.getBoundingClientRect();
        const x = e.clientX - rect.left;
        const y = e.clientY - rect.top;
        addRing(x, y, 220);
        lastAmbientTimeRef.current = now;
      }
    };

    const handleVisibility = () => {
      if (document.visibilityState === 'visible' && isVisible) {
        scheduleRender();
      }
    };

    if (enableClick) {
      container.addEventListener('click', handleClick);
    }
    if (enableHover) {
      container.addEventListener('mousemove', handleMouseMove);
    }
    document.addEventListener('visibilitychange', handleVisibility);

    function render() {
      animationFrameRef.current = null;
      if (isDisposed || !ctx || width === 0 || height === 0 || !isVisible || document.visibilityState === 'hidden') {
        return;
      }

      const dark = isDarkMode();
      if (cachedDark !== dark) {
        rebuildStaticGrid(dark);
      }

      ctx.clearRect(0, 0, width, height);
      if (offscreenCanvas.width > 0 && offscreenCanvas.height > 0) {
        ctx.drawImage(offscreenCanvas, 0, 0, width, height);
      }

      const activeRingBaseColor = ringColor || (dark ? 'rgba(96, 165, 250, ' : 'rgba(37, 99, 235, ');

      // Ambient sonar pings
      const now = Date.now();
      if (
        !prefersReducedMotion &&
        ambientInterval > 0 &&
        now - lastAmbientTimeRef.current > ambientInterval
      ) {
        const randomX = width * (0.2 + Math.random() * 0.6);
        const randomY = height * (0.2 + Math.random() * 0.6);
        ringsRef.current.push({
          x: randomX,
          y: randomY,
          radius: 0,
          maxRadius: Math.max(width, height) * 0.65 || maxRadius,
          speed: speed,
          opacity: 1,
          color: activeRingBaseColor,
        });
        lastAmbientTimeRef.current = now;
      }

      // Update and filter active sonar rings
      const rings = ringsRef.current;
      for (let i = rings.length - 1; i >= 0; i--) {
        const ring = rings[i];
        ring.radius += ring.speed;
        const progress = ring.radius / ring.maxRadius;
        ring.opacity = Math.max(0, 1 - Math.pow(progress, 1.2));

        if (ring.radius >= ring.maxRadius || ring.opacity <= 0.01) {
          rings.splice(i, 1);
        }
      }

      // Batch illuminated dots into 3 opacity buckets for low GPU draw overhead
      if (rings.length > 0) {
        const maxCols = Math.ceil(width / spacing);
        const maxRows = Math.ceil(height / spacing);
        const ringThickness = 36;
        const buckets: Array<Array<[number, number, number]>> = [[], [], []];

        for (const ring of rings) {
          const outer = ring.radius + ringThickness;
          const minC = Math.max(0, Math.floor((ring.x - outer) / spacing));
          const maxC = Math.min(maxCols, Math.ceil((ring.x + outer) / spacing));
          const minR = Math.max(0, Math.floor((ring.y - outer) / spacing));
          const maxR = Math.min(maxRows, Math.ceil((ring.y + outer) / spacing));

          for (let c = minC; c <= maxC; c++) {
            const dotX = c * spacing;
            const dx = dotX - ring.x;
            for (let r = minR; r <= maxR; r++) {
              const dotY = r * spacing;
              const dy = dotY - ring.y;
              const dist = Math.sqrt(dx * dx + dy * dy);
              const distFromRingEdge = Math.abs(dist - ring.radius);
              if (distFromRingEdge < ringThickness) {
                const intensity = (1 - distFromRingEdge / ringThickness) * ring.opacity;
                if (intensity > 0.08) {
                  const bucketIdx = intensity > 0.55 ? 2 : intensity > 0.28 ? 1 : 0;
                  buckets[bucketIdx].push([dotX, dotY, dotSize + intensity * 1.6]);
                }
              }
            }
          }
        }

        const bucketAlphas = [0.25, 0.5, 0.8];
        for (let b = 0; b < 3; b++) {
          const pts = buckets[b];
          if (pts.length === 0) continue;
          ctx.beginPath();
          for (let p = 0; p < pts.length; p++) {
            const [x, y, rad] = pts[p];
            ctx.moveTo(x + rad, y);
            ctx.arc(x, y, rad, 0, Math.PI * 2);
          }
          ctx.fillStyle = `${activeRingBaseColor}${bucketAlphas[b]})`;
          ctx.fill();
        }
      }

      // Draw faint outer sonar ring strokes for visual echo
      for (const ring of rings) {
        ctx.beginPath();
        ctx.arc(ring.x, ring.y, ring.radius, 0, Math.PI * 2);
        ctx.lineWidth = 1.2;
        ctx.strokeStyle = `${activeRingBaseColor}${ring.opacity * 0.35})`;
        ctx.stroke();

        if (ring.radius > 20) {
          ctx.beginPath();
          ctx.arc(ring.x, ring.y, Math.max(0, ring.radius - 18), 0, Math.PI * 2);
          ctx.lineWidth = 0.8;
          ctx.strokeStyle = `${activeRingBaseColor}${ring.opacity * 0.15})`;
          ctx.stroke();
        }
      }

      if (rings.length === 0) {
        if (!prefersReducedMotion && ambientInterval > 0) {
          const elapsed = Date.now() - lastAmbientTimeRef.current;
          const waitMs = Math.max(120, ambientInterval - elapsed + 20);
          idleTimeoutId = window.setTimeout(() => {
            idleTimeoutId = null;
            scheduleRender();
          }, waitMs);
        }
        return;
      }

      animationFrameRef.current = requestAnimationFrame(render);
    }

    scheduleRender();

    return () => {
      isDisposed = true;
      if (idleTimeoutId !== null) {
        window.clearTimeout(idleTimeoutId);
      }
      if (animationFrameRef.current) {
        cancelAnimationFrame(animationFrameRef.current);
      }
      resizeObserver.disconnect();
      if (intersectionObserver) intersectionObserver.disconnect();
      document.removeEventListener('visibilitychange', handleVisibility);
      if (enableClick) {
        container.removeEventListener('click', handleClick);
      }
      if (enableHover) {
        container.removeEventListener('mousemove', handleMouseMove);
      }
    };
  }, [
    spacing,
    dotSize,
    dotColor,
    ringColor,
    maxRadius,
    speed,
    ambientInterval,
    enableClick,
    enableHover,
  ]);

  return (
    <div
      ref={containerRef}
      className={cn('relative w-full h-full overflow-hidden', className)}
      {...props}
    >
      <canvas
        ref={canvasRef}
        className="absolute inset-0 pointer-events-none block z-0"
        aria-hidden="true"
      />
      {children && <div className="relative z-10 w-full h-full">{children}</div>}
    </div>
  );
};

export default SonarGrid;
