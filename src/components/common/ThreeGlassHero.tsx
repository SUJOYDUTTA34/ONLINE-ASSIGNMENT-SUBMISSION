import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { ShieldCheck, CheckCircle2, Sparkles, Lock } from 'lucide-react';

export interface ThreeGlassHeroProps {
  totalSubmissions?: number;
  totalCourses?: number;
  /** 0 = night dusk sky, 1 = day dusk sky (driven by GSAP ScrollTrigger) */
  dayProgress?: number;
  title?: string;
  subtitle?: string;
  badgeLabel?: string;
  primaryMetricLabel?: string;
  primaryMetricValue?: string | number;
  secondaryMetricLabel?: string;
  secondaryMetricValue?: string | number;
  footerLeft?: string;
  compact?: boolean;
  onCardAction?: () => void;
}

/**
 * Cursor- & touch-reactive Three.js 3D frosted-glass card showcase for Scholaris.
 * Pairs a real WebGL physical glass prism & orbital light spheres with an interactive
 * synced glass HUD card and degrades gracefully if WebGL or reduced motion is active.
 */
export const ThreeGlassHero: React.FC<ThreeGlassHeroProps> = ({
  totalSubmissions = 0,
  totalCourses = 0,
  dayProgress = 0,
  title = 'Scholaris Vault 3D',
  subtitle = 'SHA-256 Timestamped',
  badgeLabel = 'Live',
  primaryMetricLabel = 'Verified Submissions',
  primaryMetricValue,
  secondaryMetricLabel = 'Catalog',
  secondaryMetricValue,
  footerLeft = 'Role-Isolated Access',
  compact = false,
  onCardAction,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasHostRef = useRef<HTMLDivElement>(null);
  const hudCardRef = useRef<HTMLDivElement>(null);
  const pointerTargetRef = useRef({ x: 0, y: 0 });
  const dayProgressRef = useRef(dayProgress);
  dayProgressRef.current = dayProgress;
  const [webglReady, setWebglReady] = useState(true);
  const [verifiedPulse, setVerifiedPulse] = useState(false);

  const resolvedPrimaryValue =
    primaryMetricValue !== undefined
      ? primaryMetricValue
      : totalSubmissions > 0
      ? totalSubmissions.toLocaleString()
      : 'Active Portal';

  const resolvedSecondaryValue =
    secondaryMetricValue !== undefined
      ? secondaryMetricValue
      : totalCourses > 0
      ? `${totalCourses} Courses`
      : 'Synced';

  useEffect(() => {
    const container = containerRef.current;
    const canvasHost = canvasHostRef.current;
    if (!container || !canvasHost) return;

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    let renderer: THREE.WebGLRenderer | null = null;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: true,
        powerPreference: 'high-performance',
      });
    } catch {
      setWebglReady(false);
      return;
    }

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 100);
    camera.position.set(0, 0, 7.2);

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    canvasHost.innerHTML = '';
    canvasHost.appendChild(renderer.domElement);
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.display = 'block';

    // Rounded rectangle glass slab geometry
    const shape = new THREE.Shape();
    const w = 3.5;
    const h = 2.35;
    const r = 0.28;
    shape.moveTo(-w / 2 + r, -h / 2);
    shape.lineTo(w / 2 - r, -h / 2);
    shape.quadraticCurveTo(w / 2, -h / 2, w / 2, -h / 2 + r);
    shape.lineTo(w / 2, h / 2 - r);
    shape.quadraticCurveTo(w / 2, h / 2, w / 2 - r, h / 2);
    shape.lineTo(-w / 2 + r, h / 2);
    shape.quadraticCurveTo(-w / 2, h / 2, -w / 2, h / 2 - r);
    shape.lineTo(-w / 2, -h / 2 + r);
    shape.quadraticCurveTo(-w / 2, -h / 2, -w / 2 + r, -h / 2);

    const cardGeo = new THREE.ExtrudeGeometry(shape, {
      depth: 0.16,
      bevelEnabled: true,
      bevelThickness: 0.06,
      bevelSize: 0.05,
      bevelSegments: 4,
      curveSegments: 16,
    });
    cardGeo.center();

    const glassMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color('#874FFF'),
      emissive: new THREE.Color('#241054'),
      emissiveIntensity: 0.35,
      roughness: 0.14,
      metalness: 0.08,
      transmission: 0.72,
      thickness: 0.9,
      ior: 1.48,
      clearcoat: 1.0,
      clearcoatRoughness: 0.08,
      transparent: true,
      opacity: 0.88,
    });

    const cardGroup = new THREE.Group();
    const glassMesh = new THREE.Mesh(cardGeo, glassMat);
    cardGroup.add(glassMesh);

    const edgesGeo = new THREE.EdgesGeometry(cardGeo, 18);
    const edgesMat = new THREE.LineBasicMaterial({
      color: new THREE.Color('#E0D4FF'),
      transparent: true,
      opacity: 0.42,
    });
    const edgeWire = new THREE.LineSegments(edgesGeo, edgesMat);
    cardGroup.add(edgeWire);

    const violetOrbGeo = new THREE.SphereGeometry(0.68, 32, 32);
    const violetOrbMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#5427B4'),
      emissive: new THREE.Color('#874FFF'),
      emissiveIntensity: 0.75,
      roughness: 0.25,
      metalness: 0.2,
    });
    const violetOrb = new THREE.Mesh(violetOrbGeo, violetOrbMat);
    violetOrb.position.set(-1.55, 0.82, -1.15);

    const orangeOrbGeo = new THREE.SphereGeometry(0.42, 32, 32);
    const orangeOrbMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#D9480F'),
      emissive: new THREE.Color('#F97316'),
      emissiveIntensity: 0.85,
      roughness: 0.2,
      metalness: 0.15,
    });
    const orangeOrb = new THREE.Mesh(orangeOrbGeo, orangeOrbMat);
    orangeOrb.position.set(1.68, -0.78, -0.9);

    const duskRingGeo = new THREE.TorusGeometry(2.15, 0.02, 16, 80);
    const duskRingMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color('#C4B5FD'),
      transparent: true,
      opacity: 0.32,
    });
    const duskRing = new THREE.Mesh(duskRingGeo, duskRingMat);
    duskRing.rotation.x = Math.PI * 0.36;
    duskRing.position.z = -0.75;

    scene.add(cardGroup, violetOrb, orangeOrb, duskRing);

    const ambient = new THREE.AmbientLight('#D8CCFF', 1.15);
    const keyLight = new THREE.DirectionalLight('#FFFFFF', 1.85);
    keyLight.position.set(3.5, 4.2, 5.0);
    const cursorLight = new THREE.PointLight('#F97316', 4.5, 14);
    cursorLight.position.set(1.2, 0.8, 3.6);
    const violetFill = new THREE.PointLight('#874FFF', 3.6, 14);
    violetFill.position.set(-2.5, -1.5, 3.0);
    scene.add(ambient, keyLight, cursorLight, violetFill);

    const resize = () => {
      if (!container || !renderer) return;
      const rect = container.getBoundingClientRect();
      const width = Math.max(1, rect.width);
      const height = Math.max(1, rect.height);
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      renderer.setSize(width, height, false);
    };

    const resizeObserver = new ResizeObserver(resize);
    resizeObserver.observe(container);
    resize();

    const updateTargetFromClient = (clientX: number, clientY: number) => {
      const rect = container.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return;
      const nx = ((clientX - rect.left) / rect.width) * 2 - 1;
      const ny = ((clientY - rect.top) / rect.height) * 2 - 1;
      pointerTargetRef.current = {
        x: Math.max(-1, Math.min(1, nx)),
        y: Math.max(-1, Math.min(1, ny)),
      };
    };

    const onPointerMove = (e: PointerEvent) => {
      updateTargetFromClient(e.clientX, e.clientY);
    };

    const onTouchMove = (e: TouchEvent) => {
      const touch = e.touches[0];
      if (touch) updateTargetFromClient(touch.clientX, touch.clientY);
    };

    const onPointerLeave = () => {
      pointerTargetRef.current = { x: 0, y: 0 };
    };

    window.addEventListener('pointermove', onPointerMove, { passive: true });
    container.addEventListener('touchmove', onTouchMove, { passive: true });
    container.addEventListener('pointerleave', onPointerLeave);
    container.addEventListener('touchend', onPointerLeave);

    let isVisible = true;
    const io =
      typeof IntersectionObserver !== 'undefined'
        ? new IntersectionObserver(
            (entries) => {
              isVisible = entries[0]?.isIntersecting ?? true;
            },
            { threshold: 0.05 }
          )
        : null;
    if (io) io.observe(container);

    let rafId = 0;
    let currentX = 0;
    let currentY = 0;
    const startTime = performance.now();

    const renderFrame = (now: number) => {
      rafId = requestAnimationFrame(renderFrame);
      if (!isVisible || document.visibilityState === 'hidden' || !renderer) return;

      const t = (now - startTime) * 0.001;
      const ease = prefersReducedMotion ? 0.04 : 0.09;
      currentX += (pointerTargetRef.current.x - currentX) * ease;
      currentY += (pointerTargetRef.current.y - currentY) * ease;

      const floatY = prefersReducedMotion ? 0 : Math.sin(t * 1.4) * 0.07;
      cardGroup.rotation.y = currentX * 0.28;
      cardGroup.rotation.x = -currentY * 0.2;
      cardGroup.position.y = floatY;

      cursorLight.position.x = currentX * 3.2;
      cursorLight.position.y = -currentY * 2.2;

      if (!prefersReducedMotion) {
        violetOrb.position.y = 0.82 + Math.sin(t * 1.1) * 0.14 - currentY * 0.18;
        violetOrb.position.x = -1.55 - currentX * 0.22;
        orangeOrb.position.y = -0.78 + Math.cos(t * 1.3) * 0.14 + currentY * 0.18;
        orangeOrb.position.x = 1.68 - currentX * 0.22;
        duskRing.rotation.z = t * 0.12;
      }

      const day = Math.max(0, Math.min(1, dayProgressRef.current));
      glassMat.emissiveIntensity = 0.35 - day * 0.18;
      ambient.intensity = 1.05 + day * 0.55;

      if (hudCardRef.current) {
        const degY = (currentX * 9).toFixed(2);
        const degX = (-currentY * 7).toFixed(2);
        hudCardRef.current.style.transform = `perspective(1100px) rotateX(${degX}deg) rotateY(${degY}deg) translateZ(0)`;
      }

      renderer.render(scene, camera);
    };

    rafId = requestAnimationFrame(renderFrame);

    return () => {
      cancelAnimationFrame(rafId);
      resizeObserver.disconnect();
      io?.disconnect();
      window.removeEventListener('pointermove', onPointerMove);
      container.removeEventListener('touchmove', onTouchMove);
      container.removeEventListener('pointerleave', onPointerLeave);
      container.removeEventListener('touchend', onPointerLeave);
      cardGeo.dispose();
      glassMat.dispose();
      edgesGeo.dispose();
      edgesMat.dispose();
      violetOrbGeo.dispose();
      violetOrbMat.dispose();
      orangeOrbGeo.dispose();
      orangeOrbMat.dispose();
      duskRingGeo.dispose();
      duskRingMat.dispose();
      renderer?.dispose();
    };
  }, []);

  return (
    <div
      ref={containerRef}
      className={`relative w-full ${
        compact ? 'h-[264px] sm:h-[304px]' : 'h-[340px] sm:h-[400px] lg:h-[440px]'
      } flex items-center justify-center select-none`}
      aria-label={`Interactive 3D ${title} preview`}
    >
      {/* WebGL Canvas Layer */}
      <div
        ref={canvasHostRef}
        className={`absolute inset-0 pointer-events-none transition-opacity duration-500 ${
          webglReady ? 'opacity-100' : 'opacity-0'
        }`}
        aria-hidden="true"
      />

      {/* Interactive Frosted-Glass Overlay HUD synced to cursor tilt */}
      <button
        type="button"
        ref={hudCardRef as unknown as React.Ref<HTMLButtonElement>}
        onClick={() => {
          setVerifiedPulse(true);
          window.setTimeout(() => setVerifiedPulse(false), 1800);
          onCardAction?.();
        }}
        className="relative z-10 w-full max-w-[360px] sm:max-w-[400px] rounded-3xl p-6 border border-white/25 bg-[#1B123F]/60 backdrop-blur-xl shadow-2xl shadow-[#0B091E]/50 text-[#F8F5FF] cursor-pointer transition-all duration-200 hover:border-[#874FFF]/75 active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-[#F97316]"
        style={{ transformStyle: 'preserve-3d' }}
      >
        <div className="flex items-center justify-between gap-4 pb-4 border-b border-white/15">
          <div className="flex items-center gap-2">
            <span className="w-8 h-8 rounded-xl bg-[#5427B4] border border-[#874FFF]/60 flex items-center justify-center shadow-inner">
              <ShieldCheck className="w-4 h-4 text-[#F8F5FF]" aria-hidden="true" />
            </span>
            <div className="text-start">
              <p className="font-display text-sm font-bold tracking-tight text-[#F8F5FF]">
                {title}
              </p>
              <p className="text-xs text-[#D8CCFF]">{subtitle}</p>
            </div>
          </div>
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#D9480F] text-white text-xs font-bold shadow-sm">
            <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
            {badgeLabel}
          </span>
        </div>

        <div className="py-4 space-y-4 text-start">
          <div className="p-4 rounded-2xl bg-white/10 border border-white/15 flex items-center justify-between gap-4">
            <div className="min-w-0">
              <p className="text-xs font-medium text-[#D8CCFF] truncate">{primaryMetricLabel}</p>
              <p className="font-display text-2xl font-bold tabular-nums text-white mt-1 truncate">
                {resolvedPrimaryValue}
              </p>
            </div>
            <div className="text-end shrink-0">
              <p className="text-xs font-medium text-[#D8CCFF]">{secondaryMetricLabel}</p>
              <p className="font-display text-2xl font-bold tabular-nums text-[#FDBA74] mt-1">
                {resolvedSecondaryValue}
              </p>
            </div>
          </div>

          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="inline-flex items-center gap-1.5 text-[#E5DAFF]">
              <Lock className="w-3.5 h-3.5 text-[#874FFF]" aria-hidden="true" />
              {footerLeft}
            </span>
            <span
              className={`inline-flex items-center gap-1.5 font-semibold transition-colors duration-200 ${
                verifiedPulse ? 'text-emerald-300' : 'text-[#FDBA74]'
              }`}
            >
              <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
              {verifiedPulse ? 'Integrity Verified' : 'Tap to verify'}
            </span>
          </div>
        </div>
      </button>
    </div>
  );
};

export default ThreeGlassHero;
