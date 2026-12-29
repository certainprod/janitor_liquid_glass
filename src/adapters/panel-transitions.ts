/**
 * Smooth entrance transitions for dynamic content inside JanitorAI's
 * Settings / Memory / Customize panel (`_panel_rum1c_`):
 * - Tab switches (Settings <-> Memory <-> Customize)
 * - Sub-view navigation (Generation controls, Custom prompt, Prefill, Forbidden words)
 * - Expandable color pickers in Customize
 *
 * Purely visual via Web Animations API; never mutates React's DOM structure.
 */

import { LG_ANIM_ID } from './exit-animator';

const PANEL_SELECTOR = '[class*="_panel_rum1c_"], [class*="_panel_"][class*="_docs_"]';
const LEAF_SKIP_TAGS = new Set([
  'SPAN',
  'P',
  'A',
  'IMG',
  'SVG',
  'PATH',
  'BR',
  'HR',
  'INPUT',
  'LABEL',
  'B',
  'I',
  'STRONG',
  'EM',
  'SMALL',
  'CODE',
  'BUTTON',
]);

/** True while the panel (or an ancestor) is still playing an entry animation (ours or native). */
function isPanelEntering(panel: HTMLElement): boolean {
  for (let cur: HTMLElement | null = panel, d = 0; cur && d < 4; cur = cur.parentElement, d++) {
    if (typeof cur.getAnimations !== 'function') return false;
    if (cur.getAnimations().some((a) => a.playState === 'running')) return true;
  }
  return false;
}

function prefersReducedMotion(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

function shouldAnimateNode(el: HTMLElement): boolean {
  if (el.hasAttribute('data-lg-portal-slot') || el.closest('[data-lg-portal-slot]')) return false;
  if (el.hasAttribute('data-lg-exit-ghost') || el.hasAttribute('data-glass-popup')) return false;
  if (el.hasAttribute('data-lg-replaced') || el.hasAttribute('data-lg-replaced-select')) return false;
  if (el.matches('canvas, svg, style, script, input, option')) return false;

  const rect = el.getBoundingClientRect();
  return rect.width >= 140 && rect.height >= 48;
}

/** While the panel itself plays its entry animation, inner content must not animate on top of it. */
const PANEL_ENTRY_QUIET_MS = 420;

export function installPanelTransitions(): () => void {
  const animatedRecently = new WeakSet<HTMLElement>();
  const panelSeenAt = new WeakMap<HTMLElement, number>();
  const pendingCandidates = new Set<HTMLElement>();
  let rafId: number | null = null;
  let disposed = false;

  const motionQuery =
    typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia('(prefers-reduced-motion: reduce)')
      : null;
  let reducedMotion = motionQuery?.matches ?? prefersReducedMotion();
  const onMotionChange = (e: MediaQueryListEvent) => {
    reducedMotion = e.matches;
  };
  motionQuery?.addEventListener?.('change', onMotionChange);

  document.querySelectorAll<HTMLElement>(PANEL_SELECTOR).forEach((p) => panelSeenAt.set(p, 0));

  const animateIn = (el: HTMLElement) => {
    if (reducedMotion || typeof el.animate !== 'function') return;
    if (animatedRecently.has(el) || !el.isConnected) return;
    if (!shouldAnimateNode(el)) return;

    animatedRecently.add(el);
    const anim = el.animate(
      [
        { opacity: 0, transform: 'translateY(6px)' },
        { opacity: 1, transform: 'translateY(0)' },
      ],
      {
        duration: 210,
        easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
      },
    );
    anim.id = LG_ANIM_ID;
  };

  const flushCandidates = () => {
    rafId = null;
    if (disposed || pendingCandidates.size === 0) return;
    const batch = Array.from(pendingCandidates);
    pendingCandidates.clear();

    // Only animate top-most added containers so nested children don't double-animate
    for (const el of batch) {
      if (!el.isConnected) continue;
      let hasParentInSet = false;
      for (const other of batch) {
        if (other !== el && other.contains(el)) {
          hasParentInSet = true;
          break;
        }
      }
      if (!hasParentInSet) {
        animateIn(el);
      }
    }
  };

  const mo = new MutationObserver((mutations) => {
    if (disposed || reducedMotion) return;
    let added = false;

    const now = performance.now();
    for (const mutation of mutations) {
      if (mutation.type !== 'childList' || mutation.addedNodes.length === 0) continue;
      if (!(mutation.target instanceof HTMLElement)) continue;
      if (
        mutation.target.closest(
          '[data-lg-overlay-root], [data-lg-exit-ghost], li[class*="_messageDisplayWrapper_"]',
        )
      ) {
        continue;
      }

      const panel = mutation.target.closest<HTMLElement>(PANEL_SELECTOR);

      // Record freshly mounted panels so their initial content fill is not animated twice
      if (!panel) {
        mutation.addedNodes.forEach((node) => {
          if (!(node instanceof HTMLElement) || LEAF_SKIP_TAGS.has(node.tagName)) return;
          if (node.matches(PANEL_SELECTOR)) panelSeenAt.set(node, now);
          node.querySelectorAll<HTMLElement>(PANEL_SELECTOR).forEach((p) => panelSeenAt.set(p, now));
        });
        continue;
      }

      const seen = panelSeenAt.get(panel);
      if (seen === undefined) {
        panelSeenAt.set(panel, now);
        continue;
      }
      if (now - seen < PANEL_ENTRY_QUIET_MS) continue;
      // Panel stays mounted and is re-shown: its entry tween is running — don't stack inner tweens on it.
      if (isPanelEntering(panel)) {
        panelSeenAt.set(panel, now);
        continue;
      }

      mutation.addedNodes.forEach((node) => {
        if (node instanceof HTMLElement) {
          pendingCandidates.add(node);
          added = true;
        }
      });
    }

    if (added && rafId === null) {
      rafId = window.requestAnimationFrame(flushCandidates);
    }
  });

  mo.observe(document.body, { childList: true, subtree: true });
  return () => {
    disposed = true;
    mo.disconnect();
    motionQuery?.removeEventListener?.('change', onMotionChange);
    if (rafId !== null) {
      window.cancelAnimationFrame(rafId);
      rafId = null;
    }
    pendingCandidates.clear();
  };
}
