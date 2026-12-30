import React, { useEffect, useRef } from 'react';
import { isTouchMobile } from '@/adapters/mobile-env';

interface SilkRibbon {
  cx: number;
  cy: number;
  rx: number;
  ry: number;
  ax: number;
  ay: number;
  speedX: number;
  speedY: number;
  phase: number;
  color: [number, number, number];
  alpha: number;
}

/**
 * Palette tuned to macOS Tahoe night lake / alpine dusk silk waves:
 * deep midnight navy base with slow sapphire, glacier teal, and silver-mist light bands.
 */
const RIBBONS: SilkRibbon[] = [
  {
    cx: 0.22,
    cy: 0.28,
    rx: 0.44,
    ry: 0.34,
    ax: 0.11,
    ay: 0.08,
    speedX: 0.14,
    speedY: 0.11,
    phase: 0.4,
    color: [10, 82, 180], // deep sapphire (pre-saturated 1.14x to avoid fullscreen CSS filter)
    alpha: 0.56,
  },
  {
    cx: 0.78,
    cy: 0.24,
    rx: 0.42,
    ry: 0.3,
    ax: 0.12,
    ay: 0.09,
    speedX: 0.12,
    speedY: 0.15,
    phase: 2.1,
    color: [14, 121, 167], // alpine lake teal
    alpha: 0.46,
  },
  {
    cx: 0.54,
    cy: 0.72,
    rx: 0.5,
    ry: 0.32,
    ax: 0.13,
    ay: 0.07,
    speedX: 0.1,
    speedY: 0.13,
    phase: 4.0,
    color: [30, 61, 136], // midnight indigo
    alpha: 0.5,
  },
  {
    cx: 0.36,
    cy: 0.52,
    rx: 0.34,
    ry: 0.22,
    ax: 0.15,
    ay: 0.1,
    speedX: 0.16,
    speedY: 0.12,
    phase: 1.3,
    color: [89, 178, 244], // glacier sky highlight
    alpha: 0.24,
  },
  {
    cx: 0.72,
    cy: 0.64,
    rx: 0.32,
    ry: 0.24,
    ax: 0.1,
    ay: 0.11,
    speedX: 0.11,
    speedY: 0.09,
    phase: 5.1,
    color: [145, 177, 213], // silver mist caustic
    alpha: 0.18,
  },
];

const CANVAS_W = 320;
const CANVAS_H = 180;
const FRAME_INTERVAL_MS = 84; // ~12 fps cap for silky slow waves with minimal GPU/compositor cost
const SCROLL_PAUSE_MS = 180; // pause backdrop repaints briefly during active scroll to avoid backdrop-filter churn

/**
 * Lightweight animated Canvas backdrop inspired by macOS Tahoe silk screensavers.
 * Renders soft radial silk bands at 320x180 and relies on GPU bilinear upscaling
 * (no expensive fullscreen CSS blur pass over 20-40 catalog cards).
 * Auto-pauses on hidden tabs and renders a static frame on mobile, reduced motion, or Lite mode.
 */
export function TahoeSilkCanvas({ staticOnly: forceStatic = false }: { staticOnly?: boolean }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) return;

    const motionQuery = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    let reducedMotion = motionQuery?.matches ?? false;
    // Keep the backdrop static on mobile, reduced motion, or Lite mode so scrolling
    // and hovering catalog cards stays locked at 60+ fps.
    const shouldStayStatic = () => reducedMotion || isTouchMobile() || forceStatic;

    const drawFrame = (tSec: number) => {
      // Base midnight gradient
      const base = ctx.createLinearGradient(0, 0, CANVAS_W, CANVAS_H);
      base.addColorStop(0, '#040812');
      base.addColorStop(0.52, '#071122');
      base.addColorStop(1, '#03060d');
      ctx.globalCompositeOperation = 'source-over';
      ctx.fillStyle = base;
      ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);

      // Soft additive silk light ribbons
      ctx.globalCompositeOperation = 'screen';
      for (const r of RIBBONS) {
        const x = (r.cx + Math.sin(tSec * r.speedX + r.phase) * r.ax) * CANVAS_W;
        const y = (r.cy + Math.cos(tSec * r.speedY + r.phase * 0.8) * r.ay) * CANVAS_H;
        const radius = Math.max(r.rx * CANVAS_W, r.ry * CANVAS_H);

        ctx.save();
        ctx.translate(x, y);
        ctx.scale(1, r.ry / r.rx);
        const grad = ctx.createRadialGradient(0, 0, 0, 0, 0, radius);
        const [red, green, blue] = r.color;
        grad.addColorStop(0, `rgba(${red}, ${green}, ${blue}, ${r.alpha})`);
        grad.addColorStop(0.48, `rgba(${red}, ${green}, ${blue}, ${(r.alpha * 0.42).toFixed(3)})`);
        grad.addColorStop(1, `rgba(${red}, ${green}, ${blue}, 0)`);
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(0, 0, radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // Subtle diagonal horizon sheen
      ctx.globalCompositeOperation = 'lighter';
      const sheenX = (0.5 + Math.sin(tSec * 0.08) * 0.2) * CANVAS_W;
      const sheen = ctx.createLinearGradient(sheenX - 110, 0, sheenX + 110, CANVAS_H);
      sheen.addColorStop(0, 'rgba(120, 190, 255, 0)');
      sheen.addColorStop(0.5, 'rgba(130, 198, 255, 0.065)');
      sheen.addColorStop(1, 'rgba(120, 190, 255, 0)');
      ctx.fillStyle = sheen;
      ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
    };

    // Draw first frame immediately
    drawFrame(3.2);

    // On Lite mode or touch mobile devices the backdrop stays permanently static,
    // so skip registering capture-phase scroll and visibility listeners completely.
    if (forceStatic || isTouchMobile()) {
      return;
    }

    let rafId: number | null = null;
    let timerId: number | null = null;
    let scrollResumeTimer: number | null = null;
    let scrollPaused = false;
    let elapsedSec = 3.2;
    let lastTick = performance.now();

    const clearScheduled = () => {
      if (timerId !== null) {
        window.clearTimeout(timerId);
        timerId = null;
      }
      if (rafId !== null) {
        cancelAnimationFrame(rafId);
        rafId = null;
      }
    };

    const scheduleNext = () => {
      if (timerId !== null || rafId !== null || document.hidden || scrollPaused || shouldStayStatic()) {
        return;
      }
      // Pace with setTimeout instead of waking requestAnimationFrame on every 60-165Hz VSync.
      timerId = window.setTimeout(() => {
        timerId = null;
        if (document.hidden || scrollPaused || shouldStayStatic()) return;
        rafId = requestAnimationFrame((now) => {
          rafId = null;
          if (document.hidden || scrollPaused || shouldStayStatic()) return;
          const dt = Math.max(0, Math.min((now - lastTick) / 1000, 0.25));
          elapsedSec += dt;
          lastTick = now;
          drawFrame(elapsedSec);
          scheduleNext();
        });
      }, FRAME_INTERVAL_MS);
    };

    const start = () => {
      if (document.hidden || scrollPaused || shouldStayStatic()) return;
      lastTick = performance.now();
      scheduleNext();
    };

    const stop = () => {
      clearScheduled();
    };

    const onScroll = () => {
      if (shouldStayStatic() || document.hidden) return;
      if (!scrollPaused) {
        scrollPaused = true;
        clearScheduled();
      }
      if (scrollResumeTimer !== null) {
        window.clearTimeout(scrollResumeTimer);
      }
      scrollResumeTimer = window.setTimeout(() => {
        scrollResumeTimer = null;
        scrollPaused = false;
        start();
      }, SCROLL_PAUSE_MS);
    };

    const onVisibility = () => {
      if (document.hidden) stop();
      else start();
    };

    const onMotionChange = (e: MediaQueryListEvent) => {
      reducedMotion = e.matches;
      if (shouldStayStatic()) stop();
      else start();
    };

    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('scroll', onScroll, { passive: true, capture: true });
    motionQuery?.addEventListener?.('change', onMotionChange);
    if (!shouldStayStatic()) start();

    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('scroll', onScroll, true);
      motionQuery?.removeEventListener?.('change', onMotionChange);
      if (scrollResumeTimer !== null) {
        window.clearTimeout(scrollResumeTimer);
        scrollResumeTimer = null;
      }
      stop();
    };
  }, [forceStatic]);

  return (
    <canvas
      ref={canvasRef}
      width={CANVAS_W}
      height={CANVAS_H}
      aria-hidden="true"
      data-lg-trusted-canvas=""
      style={{
        width: '100%',
        height: '100%',
        display: 'block',
        transform: 'scale(1.06)',
      }}
    />
  );
}
