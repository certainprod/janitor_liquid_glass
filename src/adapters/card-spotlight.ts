const CARD_SELECTOR =
  '.pp-cc-wrapper, [class*="_chatCard_1qat4_"], [class*="_card_lixs0_"], [class*="_card_121dq_"], [class*="_card_1p3xh_"]';

function prefersReducedMotion(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

/**
 * Lightweight delegated pointermove tracker that updates `--lg-mx` / `--lg-my`
 * on the hovered catalog card so CSS specular spotlight follows the cursor
 * instantaneously without per-card listeners, per-frame layout thrash, or WebGL.
 */
export function installCardSpotlight(): () => void {
  if (
    typeof window === 'undefined' ||
    typeof window.matchMedia !== 'function' ||
    !window.matchMedia('(hover: hover)').matches
  ) {
    return () => undefined;
  }

  const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
  let reducedMotion = motionQuery?.matches ?? prefersReducedMotion();
  const onMotionChange = (e: MediaQueryListEvent) => {
    reducedMotion = e.matches;
    if (reducedMotion) clearHover();
  };
  motionQuery?.addEventListener?.('change', onMotionChange);

  let rafId: number | null = null;
  let lastCard: HTMLElement | null = null;
  let cachedRect: DOMRect | null = null;
  let rectDirty = false;
  let lastMx = Number.NaN;
  let lastMy = Number.NaN;
  let pendingTarget: Element | null = null;
  let pendingClientX = 0;
  let pendingClientY = 0;

  const clearHover = () => {
    if (lastCard) {
      lastCard.removeAttribute('data-lg-hover');
      lastCard = null;
    }
    cachedRect = null;
    rectDirty = false;
    lastMx = Number.NaN;
    lastMy = Number.NaN;
  };

  const flush = () => {
    rafId = null;
    const rawTarget = pendingTarget;
    pendingTarget = null;
    if (!rawTarget) return;

    if (
      document.documentElement.getAttribute('data-lg-mode') === 'lite' ||
      reducedMotion
    ) {
      clearHover();
      return;
    }

    const card = rawTarget.closest<HTMLElement>(CARD_SELECTOR);
    if (!card) {
      clearHover();
      return;
    }

    // Batch layout read before any style/attribute write, and cache rect per card.
    const switchedCard = card !== lastCard;
    if (switchedCard || cachedRect === null || rectDirty) {
      cachedRect = card.getBoundingClientRect();
      rectDirty = false;
    }

    if (switchedCard) {
      if (lastCard) {
        lastCard.removeAttribute('data-lg-hover');
      }
      lastCard = card;
      lastMx = Number.NaN;
      lastMy = Number.NaN;
      card.setAttribute('data-lg-hover', 'true');
    }

    const mx = Math.round(pendingClientX - cachedRect.left);
    const my = Math.round(pendingClientY - cachedRect.top);
    if (mx !== lastMx) {
      card.style.setProperty('--lg-mx', `${mx}px`);
      lastMx = mx;
    }
    if (my !== lastMy) {
      card.style.setProperty('--lg-my', `${my}px`);
      lastMy = my;
    }
  };

  const onPointerMove = (event: PointerEvent) => {
    if (
      document.documentElement.getAttribute('data-lg-mode') === 'lite' ||
      reducedMotion
    ) {
      if (lastCard) clearHover();
      return;
    }
    if (!(event.target instanceof Element)) return;
    pendingTarget = event.target;
    pendingClientX = event.clientX;
    pendingClientY = event.clientY;
    if (rafId === null) {
      rafId = window.requestAnimationFrame(flush);
    }
  };

  const onPointerOut = (event: PointerEvent) => {
    if (!lastCard) return;
    const related = event.relatedTarget;
    if (related instanceof Node && lastCard.contains(related)) return;
    if (event.target instanceof Node && lastCard.contains(event.target)) {
      pendingTarget = null;
      clearHover();
    }
  };

  const onPointerLeave = () => {
    pendingTarget = null;
    clearHover();
  };

  const invalidateRect = () => {
    if (cachedRect !== null) {
      rectDirty = true;
    }
  };

  document.addEventListener('pointermove', onPointerMove, { passive: true });
  document.addEventListener('pointerout', onPointerOut, { passive: true });
  document.addEventListener('pointerleave', onPointerLeave, { passive: true });
  window.addEventListener('blur', onPointerLeave, { passive: true });
  window.addEventListener('scroll', invalidateRect, { capture: true, passive: true });
  window.addEventListener('resize', invalidateRect, { passive: true });

  return () => {
    motionQuery?.removeEventListener?.('change', onMotionChange);
    document.removeEventListener('pointermove', onPointerMove);
    document.removeEventListener('pointerout', onPointerOut);
    document.removeEventListener('pointerleave', onPointerLeave);
    window.removeEventListener('blur', onPointerLeave);
    window.removeEventListener('scroll', invalidateRect, true);
    window.removeEventListener('resize', invalidateRect);
    if (rafId !== null) {
      window.cancelAnimationFrame(rafId);
      rafId = null;
    }
    pendingTarget = null;
    clearHover();
  };
}
