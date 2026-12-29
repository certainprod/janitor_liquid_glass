/**
 * Smooth entry & exit animations for native JanitorAI popups (menus,
 * character card accordion, settings panels), whether React mounts/unmounts
 * them directly or toggles visibility via class/attribute changes.
 *
 * Purely visual: exit clones the detached node with `pointer-events: none`
 * at its last known viewport rect, runs a short Web Animations API fade/scale,
 * and removes the clone. Never mutates or blocks JanitorAI's own React tree.
 */

const ANIMATED_POPUP_SELECTOR =
  '[class*="_menuList_"], [class*="_accordionPanel_"], [class*="_popover_cmayf_"], [class*="_modalOverlay_1nhc3_"], [class*="_modal_1nl6c_"], .vertical-scroll-fade-mask, .chakra-menu__menu-list, .chakra-popover__content, .chakra-modal__content';

function resolvePopupElement(el: HTMLElement): HTMLElement {
  if (el.classList.contains('vertical-scroll-fade-mask')) {
    return (
      el.closest<HTMLElement>('[role="dialog"], [role="menu"], [role="listbox"], [data-popper-placement] > div, .chakra-popover__popper > div') ??
      el.parentElement ??
      el
    );
  }
  return el;
}

const GHOST_ATTR = 'data-lg-exit-ghost';

/** Id given to every WAAPI animation we create, so visibility checks can ignore our own opacity tweens. */
export const LG_ANIM_ID = 'lg-anim';

function hasOwnRunningAnimation(el: Element): boolean {
  if (typeof (el as HTMLElement).getAnimations !== 'function') return false;
  return (el as HTMLElement)
    .getAnimations()
    .some((a) => a.id === LG_ANIM_ID && a.playState !== 'finished' && a.playState !== 'idle');
}

function hasNativeEntryAnimation(el: HTMLElement): boolean {
  const cls = typeof el.className === 'string' ? el.className : '';
  // Settings/Memory/Customize/Glass panel runs its own native WAAPI scale+fade entry
  // starting at opacity: 0; running lg-anim after it finishes causes a visible jerk.
  if (cls.includes('_panel_rum1c_') || (cls.includes('_panel_') && cls.includes('_docs_'))) {
    return true;
  }
  if (typeof el.getAnimations === 'function') {
    return el
      .getAnimations()
      .some((a) => a.id !== LG_ANIM_ID && a.playState === 'running');
  }
  return false;
}

interface TrackedPopup {
  rect: DOMRect;
  origin: string;
  slideY: number;
  centeredX: boolean;
  wasVisible: boolean;
}

function getExitMotion(el: HTMLElement): { origin: string; slideY: number; centeredX: boolean } {
  const cls = typeof el.className === 'string' ? el.className : '';
  if (
    cls.includes('_modalOverlay_1nhc3_') ||
    cls.includes('_modal_1nl6c_') ||
    cls.includes('chakra-modal__content')
  ) {
    return { origin: 'center center', slideY: 10, centeredX: false };
  }
  if (cls.includes('_accordionPanel_')) {
    return { origin: 'top center', slideY: -16, centeredX: true };
  }
  if (cls.includes('_popover_cmayf_')) {
    return { origin: 'bottom center', slideY: 14, centeredX: false };
  }
  if (el.querySelector('.vertical-scroll-fade-mask')) {
    return { origin: 'bottom left', slideY: 14, centeredX: false };
  }
  if (cls.includes('_panel_') || cls.includes('chakra-menu__menu-list') || cls.includes('chakra-popover__content')) {
    return { origin: 'top right', slideY: -12, centeredX: false };
  }
  return { origin: 'top right', slideY: -12, centeredX: false };
}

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
]);

function isIgnoredElement(el: Element): boolean {
  return (
    el.hasAttribute(GHOST_ATTR) ||
    el.closest(`[${GHOST_ATTR}]`) !== null ||
    el.closest('[data-lg-overlay-root]') !== null
  );
}

function prefersReducedMotion(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

function isElementVisible(el: HTMLElement): boolean {
  if (!el.isConnected) return false;
  // Cheap class check before calling getComputedStyle/getBoundingClientRect
  const cls = typeof el.className === 'string' ? el.className : '';
  if (cls.includes('_menuList_') && !cls.includes('_open_')) {
    return false;
  }
  const style = getComputedStyle(el);
  if (style.display === 'none' || style.visibility === 'hidden') {
    return false;
  }
  // Our own entry tween starts at opacity 0 — never mistake it for "hidden".
  if (style.opacity === '0' && !hasOwnRunningAnimation(el)) {
    return false;
  }
  const rect = el.getBoundingClientRect();
  if (rect.width < 40 || rect.height < 40) {
    return false;
  }
  // Check ancestors up to 8 levels for opacity: 0 / visibility: hidden (e.g. Chakra Popper wrappers)
  let parent = el.parentElement;
  for (let depth = 0; parent && depth < 8; depth++, parent = parent.parentElement) {
    const ps = getComputedStyle(parent);
    if (
      ps.display === 'none' ||
      ps.visibility === 'hidden' ||
      (ps.opacity === '0' && !hasOwnRunningAnimation(parent))
    ) {
      return false;
    }
  }
  return true;
}

function playEntryAnimation(el: HTMLElement, slideY: number, centeredX: boolean): void {
  if (prefersReducedMotion() || typeof el.animate !== 'function') return;
  // Never restart an entry that is already in flight or fight a native entry animation.
  if (hasOwnRunningAnimation(el) || hasNativeEntryAnimation(el)) return;
  const xPrefix = centeredX ? 'translateX(-50%) ' : '';
  const anim = el.animate(
    [
      { opacity: 0, transform: `${xPrefix}translateY(${slideY}px) scale(0.95)` },
      { opacity: 1, transform: `${xPrefix}translateY(0) scale(1)` },
    ],
    {
      duration: 280,
      easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
    },
  );
  anim.id = LG_ANIM_ID;
}

function spawnExitGhost(
  el: HTMLElement,
  info: TrackedPopup,
  activeTimers: Set<number>,
  removedChildren?: Node[],
): void {
  if (prefersReducedMotion()) return;
  // Popups inside [data-popper-placement] with .vertical-scroll-fade-mask already
  // animate via CSS visibility-delayed fade-out in chat-skin.css (avoid double exit).
  if (
    el.closest('[data-popper-placement]') &&
    (el.classList.contains('vertical-scroll-fade-mask') ||
      el.querySelector('.vertical-scroll-fade-mask')) &&
    el.matches('[role="dialog"], [role="menu"], [role="listbox"]')
  ) {
    return;
  }
  const { rect, origin, slideY } = info;
  if (rect.width < 40 || rect.height < 40) return;

  const clone = el.cloneNode(true) as HTMLElement;
  if (clone.childElementCount === 0 && removedChildren && removedChildren.length > 0) {
    for (const child of removedChildren) {
      clone.appendChild(child.cloneNode(true));
    }
  }
  clone.removeAttribute('id');
  clone.querySelectorAll('[id]').forEach((node) => node.removeAttribute('id'));
  clone.setAttribute(GHOST_ATTR, 'true');
  clone.setAttribute('data-glass-skip', '');

  const isModalOverlay =
    typeof el.className === 'string' &&
    (el.className.includes('_modalOverlay_1nhc3_') ||
      el.className.includes('_modal_1nl6c_') ||
      el.className.includes('chakra-modal__content'));

  const computedZ = Number.parseInt(getComputedStyle(el).zIndex, 10);
  const ghostZ = isModalOverlay
    ? '3202'
    : String(
        Number.isFinite(computedZ) && computedZ > 39
          ? Math.min(3199, computedZ)
          : 3199,
      );

  Object.assign(clone.style, {
    position: 'fixed',
    display: 'flex',
    visibility: 'visible',
    opacity: '1',
    left: `${rect.left}px`,
    top: `${rect.top}px`,
    width: `${rect.width}px`,
    height: `${rect.height}px`,
    margin: '0',
    overflow: 'hidden',
    transform: 'none',
    transition: 'none',
    animation: 'none',
    pointerEvents: 'none',
    zIndex: ghostZ,
    transformOrigin: origin,
  });

  if (!isModalOverlay) {
    clone.style.display = 'block';
  }

  document.body.appendChild(clone);

  let fallbackTimer: number | null = null;
  const cleanup = () => {
    if (fallbackTimer !== null) {
      window.clearTimeout(fallbackTimer);
      activeTimers.delete(fallbackTimer);
      fallbackTimer = null;
    }
    if (clone.isConnected) clone.remove();
  };

  if (typeof clone.animate === 'function') {
    const anim = clone.animate(
      [
        { opacity: 1, transform: 'translateY(0) scale(1)' },
        { opacity: 0, transform: `translateY(${slideY}px) scale(0.95)` },
      ],
      {
        duration: 190,
        easing: 'cubic-bezier(0.4, 0, 1, 1)',
        fill: 'forwards',
      },
    );
    anim.onfinish = cleanup;
    anim.oncancel = cleanup;
    fallbackTimer = window.setTimeout(cleanup, 320);
    activeTimers.add(fallbackTimer);
  } else {
    cleanup();
  }
}

export function installPopupExitAnimator(): () => void {
  const tracked = new Map<HTMLElement, TrackedPopup>();
  const pendingRefresh = new Map<HTMLElement, boolean>();
  let refreshRafId: number | null = null;
  const ghostTimers = new Set<number>();
  let disposed = false;

  const updateTrackedState = (
    el: HTMLElement,
    allowEntry: boolean,
    allowHideExit = false,
    removedChildren?: Node[],
  ) => {
    if (!el.isConnected || isIgnoredElement(el)) return;
    const visible = isElementVisible(el);
    const existing = tracked.get(el);
    if (!existing) {
      const { origin, slideY, centeredX } = getExitMotion(el);
      tracked.set(el, {
        rect: el.getBoundingClientRect(),
        origin,
        slideY,
        centeredX,
        wasVisible: visible,
      });
      if (allowEntry && visible) {
        playEntryAnimation(el, slideY, centeredX);
      }
      return;
    }

    if (visible) {
      // While our entry tween runs, the rect is scaled/offset — keep the last settled one.
      if (!hasOwnRunningAnimation(el)) existing.rect = el.getBoundingClientRect();
      if (allowEntry && !existing.wasVisible) {
        playEntryAnimation(el, existing.slideY, existing.centeredX);
      }
    } else if (allowHideExit && existing.wasVisible) {
      const cls = typeof el.className === 'string' ? el.className : '';
      // _menuList_ has its own CSS exit transition when it stays mounted and loses _open_.
      if (!cls.includes('_menuList_')) {
        spawnExitGhost(el, existing, ghostTimers, removedChildren);
      }
    }
    existing.wasVisible = visible;
  };

  const flushPendingRefresh = () => {
    refreshRafId = null;
    if (disposed || pendingRefresh.size === 0) return;
    const items = Array.from(pendingRefresh.entries());
    pendingRefresh.clear();
    for (const [el, animateEntry] of items) {
      if (el.isConnected) {
        updateTrackedState(el, animateEntry, false);
      }
    }
  };

  const registerElement = (
    rawEl: HTMLElement,
    animateEntry: boolean,
    allowHideExit = false,
    removedChildren?: Node[],
  ) => {
    if (disposed) return;
    const el = resolvePopupElement(rawEl);
    if (isIgnoredElement(el)) return;
    updateTrackedState(el, animateEntry, allowHideExit, removedChildren);
    const prevAllow = pendingRefresh.get(el) ?? false;
    pendingRefresh.set(el, prevAllow || animateEntry);
    if (refreshRafId === null) {
      refreshRafId = requestAnimationFrame(flushPendingRefresh);
    }
  };

  const scanNode = (node: Node) => {
    if (!(node instanceof HTMLElement)) return;
    if (isIgnoredElement(node)) return;
    if (node.matches(ANIMATED_POPUP_SELECTOR)) {
      registerElement(node, true);
    }
    if (LEAF_SKIP_TAGS.has(node.tagName)) return;
    if (node.classList.contains('pp-cc-wrapper') || node.closest('.pp-cc-wrapper')) return;
    node
      .querySelectorAll<HTMLElement>(ANIMATED_POPUP_SELECTOR)
      .forEach((el) => registerElement(el, true));
  };

  const refreshVisible = () => {
    if (tracked.size === 0) return;
    for (const [el, info] of Array.from(tracked.entries())) {
      if (!el.isConnected) {
        tracked.delete(el);
        continue;
      }
      // Only re-measure popups that are currently visible (avoids 9x getComputedStyle
      // per hidden Chakra popover on every unrelated click across the page).
      if (!info.wasVisible) continue;
      updateTrackedState(el, false, false);
    }
  };

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === 'Escape') {
      refreshVisible();
    }
  };

  // Seed any popups already mounted when the animator activates (no entry flash).
  document
    .querySelectorAll<HTMLElement>(ANIMATED_POPUP_SELECTOR)
    .forEach((el) => registerElement(el, false, false));

  const observer = new MutationObserver((mutations) => {
    let sawRemoval = false;
    const touchedPopups = new Map<HTMLElement, Node[]>();

    const touchPopup = (el: HTMLElement, removed?: NodeList) => {
      if (isIgnoredElement(el)) return;
      let list = touchedPopups.get(el);
      if (!list) {
        list = [];
        touchedPopups.set(el, list);
      }
      if (removed && removed.length > 0) {
        removed.forEach((n) => list!.push(n));
      }
    };

    for (const mutation of mutations) {
      if (mutation.type === 'childList') {
        if (mutation.addedNodes.length > 0) {
          mutation.addedNodes.forEach(scanNode);
        }
        if (mutation.removedNodes.length > 0) {
          sawRemoval = true;
        }
        if (
          tracked.size > 0 &&
          mutation.target instanceof HTMLElement &&
          !isIgnoredElement(mutation.target)
        ) {
          for (const trackedEl of tracked.keys()) {
            if (trackedEl.contains(mutation.target)) {
              touchPopup(trackedEl, mutation.removedNodes);
            }
          }
        }
      } else if (mutation.type === 'attributes' && mutation.target instanceof HTMLElement) {
        const target = mutation.target;
        if (isIgnoredElement(target)) continue;

        // `style` mutates on every pointermove frame (e.g. card spotlight CSS vars):
        // only inspect already-tracked popups or their ancestor wrappers — never run
        // selector matching or subtree queries on arbitrary elements.
        if (mutation.attributeName === 'style') {
          if (tracked.size === 0) continue;
          if (tracked.has(target)) {
            touchPopup(target);
          } else {
            for (const trackedEl of tracked.keys()) {
              if (target.contains(trackedEl)) {
                touchPopup(trackedEl);
              }
            }
          }
          continue;
        }

        if (tracked.has(target) || target.matches(ANIMATED_POPUP_SELECTOR)) {
          touchPopup(target);
        }
        if (tracked.size > 0) {
          for (const trackedEl of tracked.keys()) {
            if (trackedEl !== target && (target.contains(trackedEl) || trackedEl.contains(target))) {
              touchPopup(trackedEl);
            }
          }
        }
      }
    }

    for (const [el, removedChildren] of touchedPopups.entries()) {
      if (el.isConnected) {
        registerElement(el, true, true, removedChildren);
      }
    }

    if (sawRemoval && tracked.size > 0) {
      for (const [el, info] of Array.from(tracked.entries())) {
        if (!el.isConnected) {
          tracked.delete(el);
          if (info.wasVisible) {
            spawnExitGhost(el, info, ghostTimers);
          }
        }
      }
    }
  });

  observer.observe(document.body, {
    childList: true,
    subtree: true,
    attributes: true,
    attributeFilter: ['class', 'style', 'data-state', 'data-open', 'aria-hidden', 'aria-expanded', 'hidden'],
  });
  window.addEventListener('pointerdown', refreshVisible, true);
  window.addEventListener('keydown', onKeyDown, true);

  return () => {
    disposed = true;
    observer.disconnect();
    window.removeEventListener('pointerdown', refreshVisible, true);
    window.removeEventListener('keydown', onKeyDown, true);
    if (refreshRafId !== null) {
      cancelAnimationFrame(refreshRafId);
      refreshRafId = null;
    }
    pendingRefresh.clear();
    for (const timerId of ghostTimers) {
      window.clearTimeout(timerId);
    }
    ghostTimers.clear();
    tracked.clear();
    document.querySelectorAll(`[${GHOST_ATTR}]`).forEach((el) => el.remove());
  };
}
