/**
 * Dynamic edge-fade state for JanitorAI's virtualized message scroller.
 *
 * Sets `data-lg-fade-top="on"|"off"` and `data-lg-fade-bottom="on"|"off"` on
 * `[class*="_scroller_"]` so the bottom fade mask smoothly hides scrolled-up
 * messages above the composer while turning completely off at the very bottom
 * (preserving the last message card's crisp 1px bottom border).
 */

const SCROLLER_SELECTOR = '[class*="_scroller_"]';
const EDGE_THRESHOLD_PX = 6;

export function installScrollFadeObserver(): () => void {
  let activeScroller: HTMLElement | null = null;
  let resizeObserver: ResizeObserver | null = null;
  let rafId: number | null = null;
  let attachRafId: number | null = null;
  let disposed = false;

  const updateEdges = () => {
    rafId = null;
    const el = activeScroller;
    if (disposed || !el || !el.isConnected) return;

    const maxScroll = el.scrollHeight - el.clientHeight;
    const fadeTop = maxScroll > EDGE_THRESHOLD_PX && el.scrollTop > EDGE_THRESHOLD_PX;
    const fadeBottom =
      maxScroll > EDGE_THRESHOLD_PX && maxScroll - el.scrollTop > EDGE_THRESHOLD_PX;

    const nextTop = fadeTop ? 'on' : 'off';
    const nextBottom = fadeBottom ? 'on' : 'off';
    if (el.getAttribute('data-lg-fade-top') !== nextTop) {
      el.setAttribute('data-lg-fade-top', nextTop);
    }
    if (el.getAttribute('data-lg-fade-bottom') !== nextBottom) {
      el.setAttribute('data-lg-fade-bottom', nextBottom);
    }
  };

  const scheduleUpdate = () => {
    if (disposed || rafId !== null) return;
    rafId = requestAnimationFrame(updateEdges);
  };

  const detach = () => {
    if (rafId !== null) {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
    if (activeScroller) {
      activeScroller.removeEventListener('scroll', scheduleUpdate);
      activeScroller.removeAttribute('data-lg-fade-top');
      activeScroller.removeAttribute('data-lg-fade-bottom');
      activeScroller = null;
    }
    resizeObserver?.disconnect();
    resizeObserver = null;
  };

  const attachIfNeeded = () => {
    attachRafId = null;
    if (disposed) return;
    if (activeScroller && activeScroller.isConnected) {
      scheduleUpdate();
      return;
    }
    const found = document.querySelector<HTMLElement>(SCROLLER_SELECTOR);
    if (found === activeScroller) return;
    detach();
    if (!found) return;

    activeScroller = found;
    activeScroller.addEventListener('scroll', scheduleUpdate, { passive: true });
    if (typeof ResizeObserver === 'function') {
      resizeObserver = new ResizeObserver(scheduleUpdate);
      resizeObserver.observe(activeScroller);
      if (activeScroller.firstElementChild) {
        resizeObserver.observe(activeScroller.firstElementChild);
      }
    }
    updateEdges();
  };

  const scheduleAttach = () => {
    if (disposed || attachRafId !== null) return;
    attachRafId = requestAnimationFrame(attachIfNeeded);
  };

  attachIfNeeded();

  const mo = new MutationObserver((mutations) => {
    if (disposed) return;
    if (activeScroller && activeScroller.isConnected) {
      // Scroller is already attached; only re-evaluate edges if nodes changed inside it.
      for (const m of mutations) {
        if (m.target instanceof Node && activeScroller.contains(m.target)) {
          scheduleUpdate();
          return;
        }
      }
      return;
    }
    scheduleAttach();
  });
  mo.observe(document.body, { childList: true, subtree: true });

  return () => {
    disposed = true;
    mo.disconnect();
    if (attachRafId !== null) {
      cancelAnimationFrame(attachRafId);
      attachRafId = null;
    }
    detach();
  };
}
