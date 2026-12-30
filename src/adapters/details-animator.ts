/**
 * Smooth Web Animations API expand/collapse for native `<details>` / `<summary>`
 * blocks inside JanitorAI's character card (`_accordionPanel_`) and chat messages,
 * plus compositor-only WAAPI expand/collapse for React-driven accordions:
 *   - Character Definition 4 accordions (`_characterInfoAccordionItem_`)
 *   - Scripts Version History accordions (`_accordionCard_oustq_`)
 *   - Catalog/Home collapsible sections (`_section_yisgr_`, `_container_ajdre_`)
 *
 * All React-driven accordions use compositor-thread `opacity + transform` WAAPI
 * (no per-frame `height` mutation or `filter: blur`) so expanding/collapsing never
 * triggers 15–20 consecutive full-page layout recalculations.
 */

const SCOPE_SELECTOR =
  '[class*="_accordionPanel_"], [class*="_messageDisplayWrapper_"], [class*="_description_"], [class*="_description"][class*="_isbad_"], .character-card-box, [class*="_entryCard_b9f6y_"], [class*="_macrosCard_"], [class*="_section_zu1b3_"], .box';

const ACCORDION_ITEM_SELECTOR =
  '[class*="_characterInfoAccordionItem_"], [class*="_accordionCard_oustq_"], [class*="_section_yisgr_"], [class*="_container_ajdre_"]';

function prefersReducedMotion(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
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
  const activeAnims = new Map<HTMLElement, Animation>();
  const closingItems = new Set<HTMLElement>();
  const bypassClick = new WeakSet<HTMLElement>();
  const lastExpanded = new WeakMap<HTMLElement, boolean>();
  let disposed = false;

  const cancelItem = (item: HTMLElement) => {
    const anim = activeAnims.get(item);
    if (anim) {
      anim.onfinish = null;
      anim.oncancel = null;
      anim.cancel();
      activeAnims.delete(item);
    }
    closingItems.delete(item);
  };

  const runAccordionAnim = (
    item: HTMLElement,
    panel: HTMLElement,
    opening: boolean,
    onDone?: () => void,
  ) => {
    const prev = activeAnims.get(item);
    if (prev) {
      prev.onfinish = null;
      prev.oncancel = null;
      prev.cancel();
      activeAnims.delete(item);
    }
    const inner = panel.firstElementChild instanceof HTMLElement ? panel.firstElementChild : panel;
    // Cancel any lingering fill: 'forwards' WAAPI animation on `inner` (e.g. a finished close tween)
    // so re-opening never snaps back to opacity: 0 when the open tween finishes.
    if (typeof inner.getAnimations === 'function') {
      for (const existing of inner.getAnimations()) {
        existing.onfinish = null;
        existing.oncancel = null;
        existing.cancel();
      }
    }
    if (typeof inner.animate !== 'function') {
      onDone?.();
      return;
    }
    // Pure compositor-thread animation (no per-frame height mutation or filter: blur)
    // to avoid repeated full-page layout recalculations across large DOM trees.
    const anim = inner.animate(
      opening
        ? [
            { opacity: 0, transform: 'translate3d(0, -10px, 0) scaleY(0.95)', transformOrigin: 'top center' },
            { opacity: 1, transform: 'translate3d(0, 0, 0) scaleY(1)', transformOrigin: 'top center' },
          ]
        : [
            { opacity: 1, transform: 'translate3d(0, 0, 0) scaleY(1)', transformOrigin: 'top center' },
            { opacity: 0, transform: 'translate3d(0, -8px, 0) scaleY(0.95)', transformOrigin: 'top center' },
          ],
      {
        duration: opening ? 260 : 180,
        easing: opening ? 'cubic-bezier(0.22, 1, 0.36, 1)' : 'cubic-bezier(0.4, 0, 0.2, 1)',
        fill: opening ? 'none' : 'forwards',
      },
    );
    activeAnims.set(item, anim);
    anim.onfinish = () => {
      if (activeAnims.get(item) === anim) {
        activeAnims.delete(item);
      }
      if (!disposed) onDone?.();
      if (!opening) {
        anim.onfinish = null;
        anim.oncancel = null;
        anim.cancel();
      }
    };
  };

  const seed = () => {
    document.querySelectorAll<HTMLElement>(ACCORDION_ITEM_SELECTOR).forEach((item) => {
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

    const item = target.closest<HTMLElement>(ACCORDION_ITEM_SELECTOR);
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
      runAccordionAnim(item, panel, true);
      return;
    }

    closingItems.add(item);
    lastExpanded.set(item, false);
    runAccordionAnim(item, panel, false, () => {
      closingItems.delete(item);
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
        const item = trigger.closest<HTMLElement>(ACCORDION_ITEM_SELECTOR);
        if (!item || findAccordionTrigger(item) !== trigger) continue;
        const nowOpen = trigger.getAttribute('aria-expanded') === 'true';
        const prevOpen = lastExpanded.get(item) ?? false;
        lastExpanded.set(item, nowOpen);
        if (nowOpen && !prevOpen) {
          const panel = findAccordionPanel(item, trigger);
          if (!panel) continue;
          runAccordionAnim(item, panel, true);
        } else if (!nowOpen && prevOpen) {
          cancelItem(item);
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
          if (node.matches(ACCORDION_ITEM_SELECTOR)) {
            const trigger = findAccordionTrigger(node);
            if (trigger) lastExpanded.set(node, trigger.getAttribute('aria-expanded') === 'true');
          } else if (
            node.tagName !== 'SPAN' &&
            node.tagName !== 'P' &&
            node.tagName !== 'A' &&
            node.tagName !== 'IMG' &&
            node.tagName !== 'SVG'
          ) {
            node.querySelectorAll<HTMLElement>(ACCORDION_ITEM_SELECTOR).forEach((item) => {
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
    for (const [item, anim] of activeAnims.entries()) {
      anim.onfinish = null;
      anim.oncancel = null;
      anim.cancel();
      activeAnims.delete(item);
    }
    closingItems.clear();
  };
}

export function installDetailsAnimator(): () => void {
  const running = new Map<HTMLDetailsElement, Animation>();

  const resetDetailsStyles = (details: HTMLDetailsElement) => {
    details.style.height = '';
    details.style.overflow = '';
    details.style.willChange = '';
    details.style.contain = '';
    details.removeAttribute('data-lg-details-animating');
  };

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
      // Detach handlers BEFORE cancel() so an async oncancel from the old animation
      // never wipes the new animation's styles or deletes it from `running`.
      prev.onfinish = null;
      prev.oncancel = null;
      prev.cancel();
      running.delete(details);
    }

    const styles = getComputedStyle(details);
    const padY = parseFloat(styles.paddingTop) + parseFloat(styles.paddingBottom);
    const borderY = parseFloat(styles.borderTopWidth) + parseFloat(styles.borderBottomWidth);
    const summaryHeight = summary.getBoundingClientRect().height + padY + borderY;

    const finishStyles = (openState: boolean, anim: Animation) => {
      if (running.get(details) !== anim) return;
      details.open = openState;
      resetDetailsStyles(details);
      running.delete(details);
    };

    const handleCancel = (anim: Animation) => {
      if (running.get(details) !== anim) return;
      resetDetailsStyles(details);
      running.delete(details);
    };

    if (details.open && !wasClosing) {
      // Smoothly collapse before clearing `open`
      const startHeight = currentHeight;
      details.style.overflow = 'hidden';
      details.style.willChange = 'height';
      details.style.contain = 'layout style';
      details.setAttribute('data-lg-details-animating', 'closing');

      const anim = details.animate(
        [{ height: `${startHeight}px` }, { height: `${summaryHeight}px` }],
        { duration: 220, easing: 'cubic-bezier(0.4, 0, 0.2, 1)' },
      );
      running.set(details, anim);
      anim.onfinish = () => finishStyles(false, anim);
      anim.oncancel = () => handleCancel(anim);
    } else {
      // Open to measure target height, then animate from currentHeight -> endHeight
      const startHeight = currentHeight || summaryHeight;
      details.style.overflow = 'hidden';
      details.style.willChange = 'height';
      details.style.contain = 'layout style';
      details.open = true;
      const endHeight = details.scrollHeight + borderY;
      details.setAttribute('data-lg-details-animating', 'opening');

      const anim = details.animate(
        [{ height: `${startHeight}px` }, { height: `${endHeight}px` }],
        { duration: 280, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' },
      );
      running.set(details, anim);
      anim.onfinish = () => finishStyles(true, anim);
      anim.oncancel = () => handleCancel(anim);
    }
  };

  document.addEventListener('click', onClick, true);
  const stopCharAccordions = installCharacterAccordionAnimator();

  return () => {
    document.removeEventListener('click', onClick, true);
    stopCharAccordions();
    for (const [details, anim] of Array.from(running.entries())) {
      anim.onfinish = null;
      anim.oncancel = null;
      anim.cancel();
      resetDetailsStyles(details);
    }
    running.clear();
  };
}
