/**
 * Smooth Web Animations API expand/collapse for native `<details>` / `<summary>`
 * blocks inside JanitorAI's character card (`_accordionPanel_`) and chat messages,
 * plus exact `GlassAccordion` (`variant="tiles"`) spring physics for the 4
 * Character Definition accordions (`_characterInfoAccordionItem_`).
 *
 * Physics copied verbatim from `src/components/liquid-glass/glass-accordion.tsx`:
 *   - Height spring: stiffness 300, damping 20 (mass 1, zeta 0.58)
 *   - Content reveal (`ANSWER`): opacity + blur(2px) -> blur(0) over 300ms
 *     cubic-bezier(0.22, 1, 0.36, 1)
 */

const SCOPE_SELECTOR =
  '[class*="_accordionPanel_"], [class*="_messageDisplayWrapper_"], [class*="_description_"], [class*="_entryCard_b9f6y_"], [class*="_macrosCard_"], [class*="_section_zu1b3_"], .box';

const SECTION_ACCORDION_SELECTOR =
  '[class*="_section_yisgr_"], [class*="_container_ajdre_"]';

const CHAR_ACCORDION_ITEM_SELECTOR =
  `[class*="_characterInfoAccordionItem_"], [class*="_accordionCard_oustq_"], ${SECTION_ACCORDION_SELECTOR}`;

function isSectionAccordion(item: HTMLElement): boolean {
  return item.matches(SECTION_ACCORDION_SELECTOR);
}

const SPRING_STIFFNESS = 300;
const SPRING_DAMPING = 20;

function prefersReducedMotion(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

interface SpringState {
  x: number;
  v: number;
  to: number;
}

function stepSpring(s: SpringState, dt: number): boolean {
  if (s.x === s.to && s.v === 0) return false;
  const slices = Math.max(1, Math.ceil(dt / 0.00025));
  const h = dt / slices;
  for (let i = 0; i < slices; i++) {
    s.v += (-SPRING_STIFFNESS * (s.x - s.to) - SPRING_DAMPING * s.v) * h;
    s.x += s.v * h;
  }
  if (Math.abs(s.x - s.to) < 0.15 && Math.abs(s.v) < 1.5) {
    s.x = s.to;
    s.v = 0;
    return false;
  }
  return true;
}

function findAccordionTrigger(item: HTMLElement): HTMLButtonElement | null {
  return (
    item.querySelector<HTMLButtonElement>('button[aria-expanded]') ??
    item.querySelector<HTMLButtonElement>('button')
  );
}

function findAccordionPanel(item: HTMLElement, trigger: HTMLElement | null): HTMLElement | null {
  const controlsId = trigger?.getAttribute('aria-controls');
  if (controlsId) {
    const controlled = document.getElementById(controlsId);
    if (controlled) return controlled;
  }
  const byRole = item.querySelector<HTMLElement>(
    '[role="region"], .chakra-collapse, [class*="accordionPanel" i], [class*="accordionContent" i]',
  );
  if (byRole && byRole !== trigger) return byRole;
  const heading = trigger?.closest('h1, h2, h3, h4');
  if (heading?.nextElementSibling instanceof HTMLElement) {
    return heading.nextElementSibling;
  }
  if (trigger?.nextElementSibling instanceof HTMLElement) {
    return trigger.nextElementSibling;
  }
  if (item.children.length >= 2 && item.children[1] instanceof HTMLElement) {
    return item.children[1];
  }
  return null;
}

function installCharacterAccordionAnimator(): () => void {
  const activeSprings = new Map<HTMLElement, { rafId: number; panel: HTMLElement }>();
  const activeSectionAnims = new Map<HTMLElement, Animation>();
  const closingItems = new Set<HTMLElement>();
  const bypassClick = new WeakSet<HTMLElement>();
  const lastExpanded = new WeakMap<HTMLElement, boolean>();
  let disposed = false;

  const resetPanelStyles = (panel: HTMLElement) => {
    panel.style.height = '';
    panel.style.overflow = '';
    panel.style.marginBottom = '';
    panel.style.opacity = '';
    panel.style.filter = '';
    panel.style.transition = '';
    panel.style.willChange = '';
    panel.style.contain = '';
  };

  const cancelItem = (item: HTMLElement, panel: HTMLElement | null) => {
    const active = activeSprings.get(item);
    if (active) {
      cancelAnimationFrame(active.rafId);
      activeSprings.delete(item);
      resetPanelStyles(active.panel);
    } else if (panel) {
      resetPanelStyles(panel);
    }
    const secAnim = activeSectionAnims.get(item);
    if (secAnim) {
      secAnim.cancel();
      activeSectionAnims.delete(item);
    }
    closingItems.delete(item);
  };

  const runSectionAnim = (
    item: HTMLElement,
    panel: HTMLElement,
    opening: boolean,
    onDone?: () => void,
  ) => {
    const prev = activeSectionAnims.get(item);
    if (prev) {
      prev.onfinish = null;
      prev.cancel();
      activeSectionAnims.delete(item);
    }
    const inner = panel.firstElementChild instanceof HTMLElement ? panel.firstElementChild : panel;
    if (typeof inner.animate !== 'function') {
      onDone?.();
      return;
    }
    // Pure compositor-thread animation (no per-frame height mutation or filter: blur)
    // because JanitorAI's home page takes ~100ms per layout recalculation across ~4000 nodes.
    const anim = inner.animate(
      opening
        ? [
            { opacity: 0, transform: 'translate3d(0, -14px, 0) scaleY(0.92)', transformOrigin: 'top center' },
            { opacity: 1, transform: 'translate3d(0, 0, 0) scaleY(1)', transformOrigin: 'top center' },
          ]
        : [
            { opacity: 1, transform: 'translate3d(0, 0, 0) scaleY(1)', transformOrigin: 'top center' },
            { opacity: 0, transform: 'translate3d(0, -12px, 0) scaleY(0.92)', transformOrigin: 'top center' },
          ],
      {
        duration: opening ? 280 : 190,
        easing: opening ? 'cubic-bezier(0.22, 1, 0.36, 1)' : 'cubic-bezier(0.4, 0, 0.2, 1)',
        fill: opening ? 'none' : 'forwards',
      },
    );
    activeSectionAnims.set(item, anim);
    anim.onfinish = () => {
      if (activeSectionAnims.get(item) === anim) {
        activeSectionAnims.delete(item);
      }
      if (!disposed) onDone?.();
    };
  };

  const animateContent = (panel: HTMLElement, opening: boolean) => {
    const inner = panel.firstElementChild instanceof HTMLElement ? panel.firstElementChild : panel;
    if (typeof inner.animate !== 'function') return;
    inner.animate(
      opening
        ? [
            { opacity: 0, filter: 'blur(2px)' },
            { opacity: 1, filter: 'blur(0px)' },
          ]
        : [
            { opacity: 1, filter: 'blur(0px)' },
            { opacity: 0, filter: 'blur(2px)' },
          ],
      {
        duration: opening ? 300 : 180,
        easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
        fill: 'none',
      },
    );
  };

  const runSpring = (
    item: HTMLElement,
    panel: HTMLElement,
    from: number,
    to: number,
    stopAtZero: boolean,
    onDone: () => void,
  ) => {
    const prev = activeSprings.get(item);
    if (prev) {
      cancelAnimationFrame(prev.rafId);
      activeSprings.delete(item);
    }

    const isSection = isSectionAccordion(item);
    panel.style.overflow = 'hidden';
    panel.style.transition = 'none';
    if (isSection) {
      panel.style.willChange = 'height';
      panel.style.contain = 'layout style paint';
    }
    const state: SpringState = { x: from, v: 0, to };
    let last = performance.now();

    const tick = (now: number) => {
      if (disposed || !panel.isConnected) {
        activeSprings.delete(item);
        closingItems.delete(item);
        if (panel.isConnected) resetPanelStyles(panel);
        return;
      }
      const dt = Math.min(0.064, Math.max(0, (now - last) / 1000));
      last = now;
      const moving = stepSpring(state, dt);

      panel.style.height = `${Math.max(0, state.x).toFixed(2)}px`;
      panel.style.marginBottom = isSection || state.x >= 0 ? '' : `${state.x.toFixed(2)}px`;

      if (stopAtZero && state.x <= 0.5) {
        activeSprings.delete(item);
        onDone();
        return;
      }

      if (moving) {
        activeSprings.set(item, { rafId: requestAnimationFrame(tick), panel });
      } else {
        activeSprings.delete(item);
        onDone();
      }
    };

    panel.style.height = `${Math.max(0, from).toFixed(2)}px`;
    activeSprings.set(item, { rafId: requestAnimationFrame(tick), panel });
  };

  const seed = () => {
    document.querySelectorAll<HTMLElement>(CHAR_ACCORDION_ITEM_SELECTOR).forEach((item) => {
      const trigger = findAccordionTrigger(item);
      if (!trigger) return;
      lastExpanded.set(item, trigger.getAttribute('aria-expanded') === 'true');
    });
  };

  // Intercept closing click so the panel smoothly collapses BEFORE React unmounts/hides it
  const onClick = (event: MouseEvent) => {
    if (event.defaultPrevented || event.button !== 0 || prefersReducedMotion()) return;
    const target = event.target;
    if (!(target instanceof Element)) return;

    const item = target.closest<HTMLElement>(CHAR_ACCORDION_ITEM_SELECTOR);
    if (!item) return;
    const trigger = findAccordionTrigger(item);
    if (!trigger || !trigger.contains(target)) return;
    if (bypassClick.has(trigger)) return;

    const isOpen = trigger.getAttribute('aria-expanded') === 'true';
    if (!isOpen) return;

    const panel = findAccordionPanel(item, trigger);
    if (!panel) return;
    const startHeight = panel.getBoundingClientRect().height;
    if (startHeight <= 1) return;

    event.preventDefault();
    event.stopPropagation();

    // Re-clicking while a closing animation is in flight reverses back to open (React still sees it open).
    if (closingItems.has(item)) {
      closingItems.delete(item);
      lastExpanded.set(item, true);
      if (isSectionAccordion(item)) {
        runSectionAnim(item, panel, true);
        return;
      }
      const targetHeight = panel.scrollHeight;
      animateContent(panel, true);
      runSpring(item, panel, startHeight, targetHeight, false, () => {
        resetPanelStyles(panel);
      });
      return;
    }

    closingItems.add(item);
    lastExpanded.set(item, false);
    if (isSectionAccordion(item)) {
      runSectionAnim(item, panel, false, () => {
        closingItems.delete(item);
        if (disposed || !trigger.isConnected) return;
        bypassClick.add(trigger);
        try {
          trigger.click();
        } finally {
          bypassClick.delete(trigger);
        }
      });
      return;
    }
    animateContent(panel, false);
    runSpring(item, panel, startHeight, 0, true, () => {
      closingItems.delete(item);
      resetPanelStyles(panel);
      if (disposed || !trigger.isConnected) return;
      bypassClick.add(trigger);
      try {
        trigger.click();
      } finally {
        bypassClick.delete(trigger);
      }
    });
  };

  // Observe opening transitions driven by React setting `aria-expanded="true"`
  const mo = new MutationObserver((records) => {
    if (prefersReducedMotion()) return;
    for (const rec of records) {
      if (rec.type === 'attributes' && rec.attributeName === 'aria-expanded') {
        const trigger = rec.target;
        if (!(trigger instanceof HTMLElement)) continue;
        const item = trigger.closest<HTMLElement>(CHAR_ACCORDION_ITEM_SELECTOR);
        if (!item) continue;
        const nowOpen = trigger.getAttribute('aria-expanded') === 'true';
        const prevOpen = lastExpanded.get(item) ?? false;
        lastExpanded.set(item, nowOpen);
        if (nowOpen && !prevOpen) {
          const panel = findAccordionPanel(item, trigger);
          if (!panel) continue;
          if (isSectionAccordion(item)) {
            runSectionAnim(item, panel, true);
            continue;
          }
          panel.style.height = '';
          panel.style.overflow = '';
          panel.style.transition = 'none';
          const targetHeight = panel.scrollHeight;
          if (targetHeight <= 1) continue;
          animateContent(panel, true);
          runSpring(item, panel, 0, targetHeight, false, () => {
            resetPanelStyles(panel);
          });
        } else if (!nowOpen && prevOpen) {
          const panel = findAccordionPanel(item, trigger);
          cancelItem(item, panel);
        }
      } else if (rec.type === 'childList') {
        if (rec.addedNodes.length === 0) continue;
        rec.addedNodes.forEach((node) => {
          if (!(node instanceof HTMLElement)) return;
          if (
            node.classList.contains('pp-cc-wrapper') ||
            node.hasAttribute('data-lg-exit-ghost') ||
            node.hasAttribute('data-lg-overlay-root') ||
            node.closest('[data-lg-overlay-root], [data-lg-exit-ghost], .pp-cc-wrapper')
          ) {
            return;
          }
          if (node.matches(CHAR_ACCORDION_ITEM_SELECTOR)) {
            const trigger = findAccordionTrigger(node);
            if (trigger) lastExpanded.set(node, trigger.getAttribute('aria-expanded') === 'true');
          } else if (
            node.tagName !== 'SPAN' &&
            node.tagName !== 'P' &&
            node.tagName !== 'A' &&
            node.tagName !== 'IMG' &&
            node.tagName !== 'SVG'
          ) {
            node.querySelectorAll<HTMLElement>(CHAR_ACCORDION_ITEM_SELECTOR).forEach((item) => {
              const trigger = findAccordionTrigger(item);
              if (trigger) lastExpanded.set(item, trigger.getAttribute('aria-expanded') === 'true');
            });
          }
        });
      }
    }
  });

  seed();
  mo.observe(document.body, {
    subtree: true,
    childList: true,
    attributes: true,
    attributeFilter: ['aria-expanded'],
  });
  document.addEventListener('click', onClick, true);

  return () => {
    disposed = true;
    mo.disconnect();
    document.removeEventListener('click', onClick, true);
    for (const [item, { rafId, panel }] of activeSprings.entries()) {
      cancelAnimationFrame(rafId);
      resetPanelStyles(panel);
      activeSprings.delete(item);
    }
    for (const [item, anim] of activeSectionAnims.entries()) {
      anim.onfinish = null;
      anim.cancel();
      activeSectionAnims.delete(item);
    }
    closingItems.clear();
  };
}

export function installDetailsAnimator(): () => void {
  const running = new Map<HTMLDetailsElement, Animation>();

  const onClick = (event: MouseEvent) => {
    if (event.defaultPrevented || event.button !== 0 || prefersReducedMotion()) return;
    const target = event.target;
    if (!(target instanceof Element)) return;
    if (target.closest('a, button, input, select, textarea')) return;

    const summary = target.closest('summary');
    if (!summary) return;
    const details = summary.parentElement;
    if (!(details instanceof HTMLDetailsElement)) return;
    if (!details.closest(SCOPE_SELECTOR)) return;
    if (typeof details.animate !== 'function') return;

    event.preventDefault();

    const wasClosing = details.getAttribute('data-lg-details-animating') === 'closing';
    const currentHeight = details.getBoundingClientRect().height;
    const prev = running.get(details);
    if (prev) {
      prev.cancel();
      running.delete(details);
    }

    const styles = getComputedStyle(details);
    const padY = parseFloat(styles.paddingTop) + parseFloat(styles.paddingBottom);
    const borderY = parseFloat(styles.borderTopWidth) + parseFloat(styles.borderBottomWidth);
    const summaryHeight = summary.getBoundingClientRect().height + padY + borderY;

    const finishStyles = (openState: boolean) => {
      details.open = openState;
      details.style.height = '';
      details.style.overflow = '';
      details.removeAttribute('data-lg-details-animating');
      running.delete(details);
    };

    if (details.open && !wasClosing) {
      // Smoothly collapse before clearing `open`
      const startHeight = currentHeight;
      details.style.overflow = 'hidden';
      details.setAttribute('data-lg-details-animating', 'closing');

      const anim = details.animate(
        [{ height: `${startHeight}px` }, { height: `${summaryHeight}px` }],
        { duration: 220, easing: 'cubic-bezier(0.4, 0, 0.2, 1)' },
      );
      running.set(details, anim);
      anim.onfinish = () => finishStyles(false);
      anim.oncancel = () => {
        details.style.height = '';
        details.style.overflow = '';
        details.removeAttribute('data-lg-details-animating');
        running.delete(details);
      };
    } else {
      // Open to measure target height, then animate from currentHeight -> endHeight
      const startHeight = currentHeight || summaryHeight;
      details.style.overflow = 'hidden';
      details.open = true;
      const endHeight = details.scrollHeight + borderY;
      details.setAttribute('data-lg-details-animating', 'opening');

      const anim = details.animate(
        [{ height: `${startHeight}px` }, { height: `${endHeight}px` }],
        { duration: 280, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' },
      );
      running.set(details, anim);
      anim.onfinish = () => finishStyles(true);
      anim.oncancel = () => {
        details.style.height = '';
        details.style.overflow = '';
        details.removeAttribute('data-lg-details-animating');
        running.delete(details);
      };
    }
  };

  document.addEventListener('click', onClick, true);
  const stopCharAccordions = installCharacterAccordionAnimator();

  return () => {
    document.removeEventListener('click', onClick, true);
    stopCharAccordions();
    for (const [details, anim] of Array.from(running.entries())) {
      anim.cancel();
      details.style.height = '';
      details.style.overflow = '';
      details.removeAttribute('data-lg-details-animating');
    }
    running.clear();
  };
}
