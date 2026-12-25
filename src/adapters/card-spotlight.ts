const CARD_SELECTOR = '.pp-cc-wrapper, [class*="_chatCard_1qat4_"], [class*="_card_lixs0_"]';

/**
 * Lightweight delegated pointermove tracker that updates `--lg-mx` / `--lg-my`
 * on the hovered catalog card so CSS specular spotlight follows the cursor
 * without attaching per-card listeners or running WebGL per card.
 */
export function installCardSpotlight(): () => void {
  if (typeof window === 'undefined' || !window.matchMedia('(hover: hover)').matches) {
    return () => undefined;
  }

  let rafId: number | null = null;
  let lastCard: HTMLElement | null = null;
  let pendingEvent: PointerEvent | null = null;

  const flush = () => {
    rafId = null;
    const event = pendingEvent;
    pendingEvent = null;
    if (!event) return;

    const target = event.target instanceof Element ? event.target.closest<HTMLElement>(CARD_SELECTOR) : null;
    if (lastCard && lastCard !== target) {
      lastCard.removeAttribute('data-lg-hover');
    }
    if (!target) {
      lastCard = null;
      return;
    }

    const rect = target.getBoundingClientRect();
    target.style.setProperty('--lg-mx', `${Math.round(event.clientX - rect.left)}px`);
    target.style.setProperty('--lg-my', `${Math.round(event.clientY - rect.top)}px`);
    target.setAttribute('data-lg-hover', 'true');
    lastCard = target;
  };

  const onPointerMove = (event: PointerEvent) => {
    if (document.documentElement.getAttribute('data-lg-mode') === 'lite') return;
    pendingEvent = event;
    if (rafId === null) {
      rafId = window.requestAnimationFrame(flush);
    }
  };

  const onPointerLeave = () => {
    if (lastCard) {
      lastCard.removeAttribute('data-lg-hover');
      lastCard = null;
    }
  };

  document.addEventListener('pointermove', onPointerMove, { passive: true });
  document.addEventListener('pointerleave', onPointerLeave, { passive: true });

  return () => {
    document.removeEventListener('pointermove', onPointerMove);
    document.removeEventListener('pointerleave', onPointerLeave);
    if (rafId !== null) {
      window.cancelAnimationFrame(rafId);
      rafId = null;
    }
    if (lastCard) {
      lastCard.removeAttribute('data-lg-hover');
      lastCard = null;
    }
  };
}
