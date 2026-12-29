interface SliderSpec {
  containerSelector: string;
  activeSelector: string;
  priorityActiveSelector?: string;
  orientation?: 'horizontal' | 'vertical';
  /** When true, the capsule glides on hover/focus instead of an active-state selector (e.g. vertical menus). */
  hoverMode?: boolean;
  /** Item selector for `hoverMode` containers. */
  itemSelector?: string;
  /** Optional radio-input fallback for containers whose active state is driven by `<input type="radio">`. */
  radioActiveTargetSelector?: string;
}

const SLIDER_SPECS: SliderSpec[] = [
  {
    containerSelector: 'header nav[class*="_nav_85eqn_"], header .pp-top-bar-tabs',
    activeSelector: 'a[class*="_tabActive_85eqn_"], a[aria-current="page"]',
  },
  {
    containerSelector: '.jn-radio-filter',
    priorityActiveSelector: '.jn-radio-filter__option:has(input:checked) .jn-radio-filter__name',
    activeSelector: '.jn-radio-filter__option:has(input:checked), .jn-radio-filter__option[data-active="true"]',
    radioActiveTargetSelector: '.jn-radio-filter__name',
  },
  {
    containerSelector: '.jn-filter-bar',
    activeSelector:
      '.jn-filter-bar__tab--active, [class*="_active_ergpp_"], [aria-pressed="true"], [aria-selected="true"], [aria-current="page"], [aria-current="true"]',
  },
  {
    containerSelector: '[class*="_periodToggle_98mcy_"]',
    activeSelector: 'button[class*="_periodActive_98mcy_"], button[aria-pressed="true"]',
  },
  {
    containerSelector: '.pp-tabs-wrapper',
    activeSelector: '.pp-tabs-button[aria-selected="true"]',
  },
  {
    containerSelector: '[class*="_tabs_14s0l_"]',
    activeSelector: 'button[class*="_tabActive_14s0l_"], button[aria-selected="true"]',
  },
  {
    containerSelector: '[data-lg-settings-panel-slot] [role="radiogroup"]',
    activeSelector: 'button[role="radio"][aria-checked="true"]',
  },
  {
    containerSelector: '[data-lg-chat-settings-panel-slot] [role="radiogroup"]',
    activeSelector: 'button[role="radio"][aria-checked="true"]',
  },
  {
    containerSelector: '[class*="_docsSectionSwitch_"]',
    priorityActiveSelector: 'button[aria-current="page"]',
    activeSelector: 'button[aria-current="true"], button[class*="_docsSectionTabActive_"]',
  },
  {
    containerSelector: 'nav.pp-mnb-wrapper .pp-mnb-container',
    activeSelector: 'a[aria-current="page"] .pp-mnb-item, a[aria-current="page"]',
  },
  {
    containerSelector: '[class*="_navList_smz2k_"], nav[class*="_sidebarNav_"]',
    activeSelector:
      '[class*="_navLinkActive_smz2k_"], a[aria-current="page"], button[aria-current="page"]',
    orientation: 'vertical',
  },
  {
    containerSelector: '[class*="_navWrapper_smz2k_"]',
    activeSelector:
      '[class*="_navLinkActive_smz2k_"], a[aria-current="page"], button[aria-current="page"]',
    orientation: 'vertical',
  },
  {
    containerSelector: '.pp-top-bar-app-menu-list',
    activeSelector: '[role="menuitem"][data-focus], .chakra-menu__menuitem[data-focus]',
    itemSelector: '[role="menuitem"], .chakra-menu__menuitem, a, button',
    orientation: 'vertical',
    hoverMode: true,
  },
  {
    containerSelector: '[class*="_container_14au1_"]',
    activeSelector: 'button[class*="_tabButton_14au1_"][class*="_active_14au1_"], button[aria-selected="true"]',
  },
  {
    containerSelector: '[class*="_tabs_ghfyg_"]',
    activeSelector: 'button[class*="_tab_ghfyg_"][class*="_activeTab_ghfyg_"], button[aria-selected="true"]',
  },
  {
    containerSelector: '[class*="_viewToggle_b9f6y_"]',
    activeSelector: 'button[class*="_viewButton_b9f6y_"][class*="_active_b9f6y_"], button[aria-pressed="true"]',
  },
  {
    containerSelector: '[class*="_tablistEnclosed_7ragp_"]',
    activeSelector: 'button[class*="_tabEnclosedSm_7ragp_"][aria-selected="true"]',
  },
];

const THUMB_CLASS = 'lg-sliding-thumb';
const HOST_ATTR = 'data-lg-slider-host';
const READY_ATTR = 'data-lg-slider-ready';
const ORIENTATION_ATTR = 'data-lg-slider-orientation';
const SKIPPED_HOST_SELECTOR = '[data-lg-replaced], [data-lg-portal-slot]';

const IGNORED_SUBTREE_SELECTOR =
  '.pp-cc-wrapper, [class*="_chatCard_1qat4_"], [data-lg-exit-ghost], [data-lg-portal-slot], [data-lg-overlay-root]';
const LEAF_SKIP_TAGS = new Set([
  'SPAN',
  'P',
  'IMG',
  'SVG',
  'PATH',
  'BR',
  'HR',
  'B',
  'I',
  'STRONG',
  'EM',
  'SMALL',
  'CODE',
]);

interface HostEntry {
  spec: SliderSpec;
  thumb: HTMLSpanElement;
  positioned: boolean;
  hoveredItem: HTMLElement | null;
  lastX: number;
  lastY: number;
  lastW: number;
  lastH: number;
  lastVisible: boolean;
}

function isSkippedHost(host: HTMLElement): boolean {
  return host.matches(SKIPPED_HOST_SELECTOR) || host.closest(SKIPPED_HOST_SELECTOR) !== null;
}

function prefersReducedMotion(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

function resolveActiveElement(host: HTMLElement, entry: HostEntry): HTMLElement | null {
  if (entry.spec.hoverMode) {
    if (entry.hoveredItem && entry.hoveredItem.isConnected && host.contains(entry.hoveredItem)) {
      return entry.hoveredItem;
    }
    return host.querySelector<HTMLElement>(entry.spec.activeSelector);
  }

  let activeEl: HTMLElement | null = null;
  if (entry.spec.priorityActiveSelector) {
    try {
      activeEl = host.querySelector<HTMLElement>(entry.spec.priorityActiveSelector);
    } catch {
      // Fallback for environments without `:has()` selector support.
    }
  }
  if (!activeEl) {
    try {
      activeEl = host.querySelector<HTMLElement>(entry.spec.activeSelector);
    } catch {
      // Fallback handled below for radio-backed controls.
    }
  }

  if (!activeEl && entry.spec.radioActiveTargetSelector) {
    const radios = host.querySelectorAll<HTMLInputElement>('input[type="radio"]');
    for (const radio of radios) {
      if (radio.checked) {
        const option = radio.closest<HTMLElement>('.jn-radio-filter__option, label') ?? radio.parentElement;
        activeEl =
          option?.querySelector<HTMLElement>(entry.spec.radioActiveTargetSelector) ?? option ?? null;
        break;
      }
    }
  }

  return activeEl;
}

export interface SegmentedSliderOptions {
  /**
   * Defer the initial host discovery & layout measurement to the next animation frame
   * so mounting right after root attribute changes never triggers synchronous forced reflows
   * and lets WebGL bridges mark `[data-lg-replaced]` in the same frame first.
   */
  deferInitial?: boolean;
}

interface HostMeasurement {
  host: HTMLElement;
  entry: HostEntry;
  visible: boolean;
  x: number;
  y: number;
  w: number;
  h: number;
}

/**
 * Adds a spring-animated Liquid Glass sliding pill behind the active item of
 * segmented controls and vertical navigation menus on JanitorAI (Home/For you,
 * All/Limited Only, Trending/Popular/..., 24hrs/Weekly, Profile tabs, Sidebar nav).
 */
export function installSegmentedSliders(options: SegmentedSliderOptions = {}): () => void {
  if (typeof document === 'undefined' || typeof window === 'undefined') {
    return () => undefined;
  }

  const motionQuery =
    typeof window.matchMedia === 'function'
      ? window.matchMedia('(prefers-reduced-motion: reduce)')
      : null;
  let reducedMotion = motionQuery?.matches ?? prefersReducedMotion();
  const onMotionChange = (e: MediaQueryListEvent) => {
    reducedMotion = e.matches;
  };
  motionQuery?.addEventListener?.('change', onMotionChange);

  const hosts = new Map<HTMLElement, HostEntry>();
  const dirtyHosts = new Set<HTMLElement>();
  const pendingTimers = new Set<number>();
  let rafId: number | null = null;
  let discoveryTimer: number | null = null;
  let needsDiscovery = false;
  let needsPrune = false;
  let resizeObserver: ResizeObserver | null = null;
  let disposed = false;

  /**
   * Strictly separates layout reads (`getBoundingClientRect`) from style writes
   * across all target hosts so N segmented controls trigger at most ONE browser
   * layout instead of 2N interleaved forced reflows (and zero synchronous `offsetWidth`).
   */
  const positionBatch = (batch: Array<[HTMLElement, HostEntry]>) => {
    if (batch.length === 0) return;

    // Phase 1: Pure READ pass (single layout for all hosts)
    const measurements: HostMeasurement[] = [];
    for (const [host, entry] of batch) {
      const activeEl = resolveActiveElement(host, entry);
      if (!activeEl) {
        measurements.push({ host, entry, visible: false, x: 0, y: 0, w: 0, h: 0 });
        continue;
      }
      const hostRect = host.getBoundingClientRect();
      const activeRect = activeEl.getBoundingClientRect();
      if (activeRect.width <= 0 || activeRect.height <= 0) {
        measurements.push({ host, entry, visible: false, x: 0, y: 0, w: 0, h: 0 });
        continue;
      }
      measurements.push({
        host,
        entry,
        visible: true,
        x: activeRect.left - hostRect.left - host.clientLeft + host.scrollLeft,
        y: activeRect.top - hostRect.top - host.clientTop + host.scrollTop,
        w: activeRect.width,
        h: activeRect.height,
      });
    }

    // Phase 2: Pure WRITE pass
    const reduced = reducedMotion;
    for (const m of measurements) {
      const { host, entry } = m;
      if (!m.visible) {
        if (entry.lastVisible || !entry.positioned) {
          if (entry.positioned) {
            entry.thumb.style.transition = reduced ? 'none' : '';
          }
          entry.thumb.style.opacity = '0';
          entry.lastVisible = false;
        }
        continue;
      }

      if (
        entry.positioned &&
        entry.lastVisible &&
        Math.abs(m.x - entry.lastX) < 0.25 &&
        Math.abs(m.y - entry.lastY) < 0.25 &&
        Math.abs(m.w - entry.lastW) < 0.25 &&
        Math.abs(m.h - entry.lastH) < 0.25
      ) {
        continue;
      }

      const transform = `translate3d(${m.x.toFixed(1)}px, ${m.y.toFixed(1)}px, 0)`;
      const width = `${m.w.toFixed(1)}px`;
      const height = `${m.h.toFixed(1)}px`;

      if (!entry.positioned) {
        // Keep `transition: none` for the initial paint so the pill never flies in
        // from (0,0) without forcing a synchronous `offsetWidth` reflow; subsequent
        // updates clear `transition` back to the stylesheet spring before moving.
        entry.thumb.style.transition = 'none';
        entry.thumb.style.transform = transform;
        entry.thumb.style.width = width;
        entry.thumb.style.height = height;
        entry.thumb.style.opacity = '1';
        entry.positioned = true;
        entry.lastX = m.x;
        entry.lastY = m.y;
        entry.lastW = m.w;
        entry.lastH = m.h;
        entry.lastVisible = true;
        host.setAttribute(READY_ATTR, 'true');
        continue;
      }

      entry.thumb.style.transition = reduced ? 'none' : '';
      entry.thumb.style.transform = transform;
      entry.thumb.style.width = width;
      entry.thumb.style.height = height;
      entry.thumb.style.opacity = '1';
      entry.lastX = m.x;
      entry.lastY = m.y;
      entry.lastW = m.w;
      entry.lastH = m.h;
      entry.lastVisible = true;
    }
  };

  const detachHost = (host: HTMLElement, entry: HostEntry) => {
    resizeObserver?.unobserve(host);
    entry.thumb.remove();
    host.removeAttribute(HOST_ATTR);
    host.removeAttribute(READY_ATTR);
    host.removeAttribute(ORIENTATION_ATTR);
    hosts.delete(host);
    dirtyHosts.delete(host);
  };

  const registerHost = (host: HTMLElement, spec: SliderSpec): HostEntry | null => {
    if (isSkippedHost(host)) {
      const existing = hosts.get(host);
      if (existing) detachHost(host, existing);
      return null;
    }

    const existing = hosts.get(host);
    if (existing) return existing;

    // Avoid nesting a slider host inside or around another slider host.
    if (host.parentElement?.closest(`[${HOST_ATTR}]`) || host.querySelector(`[${HOST_ATTR}]`)) {
      return null;
    }

    let thumb = host.querySelector<HTMLSpanElement>(`:scope > .${THUMB_CLASS}`);
    if (!thumb) {
      thumb = document.createElement('span');
      thumb.className = THUMB_CLASS;
      thumb.setAttribute('aria-hidden', 'true');
      thumb.style.position = 'absolute';
      thumb.style.top = '0';
      thumb.style.left = '0';
      thumb.style.pointerEvents = 'none';
      host.prepend(thumb);
    }
    host.setAttribute(HOST_ATTR, 'true');
    if (spec.orientation === 'vertical') {
      host.setAttribute(ORIENTATION_ATTR, 'vertical');
    }

    const entry: HostEntry = {
      spec,
      thumb,
      positioned: false,
      hoveredItem: null,
      lastX: Number.NaN,
      lastY: Number.NaN,
      lastW: Number.NaN,
      lastH: Number.NaN,
      lastVisible: false,
    };
    hosts.set(host, entry);
    resizeObserver?.observe(host);
    return entry;
  };

  const pruneDetached = () => {
    for (const [host, entry] of hosts) {
      if (!host.isConnected) {
        resizeObserver?.unobserve(host);
        hosts.delete(host);
        dirtyHosts.delete(host);
      } else if (isSkippedHost(host)) {
        detachHost(host, entry);
      }
    }
  };

  const discoverAndSync = () => {
    pruneDetached();
    // Phase 0: Register all newly discovered hosts first (DOM writes only)
    const batch: Array<[HTMLElement, HostEntry]> = [];
    const seen = new Set<HTMLElement>();
    for (const spec of SLIDER_SPECS) {
      document.querySelectorAll<HTMLElement>(spec.containerSelector).forEach((host) => {
        if (seen.has(host)) return;
        const entry = registerHost(host, spec);
        if (entry) {
          seen.add(host);
          batch.push([host, entry]);
        }
      });
    }
    // Phase 1 & 2: Single batched layout read + write pass across all hosts
    positionBatch(batch);
  };

  const flush = () => {
    rafId = null;
    if (disposed) return;

    if (needsDiscovery) {
      needsDiscovery = false;
      needsPrune = false;
      dirtyHosts.clear();
      discoverAndSync();
      return;
    }

    if (needsPrune) {
      needsPrune = false;
      pruneDetached();
    }

    if (dirtyHosts.size === 0) return;
    const toUpdate = Array.from(dirtyHosts);
    dirtyHosts.clear();
    const batch: Array<[HTMLElement, HostEntry]> = [];
    for (const host of toUpdate) {
      if (!host.isConnected) {
        resizeObserver?.unobserve(host);
        hosts.delete(host);
        continue;
      }
      const entry = hosts.get(host);
      if (entry) {
        if (isSkippedHost(host)) {
          detachHost(host, entry);
          continue;
        }
        batch.push([host, entry]);
      }
    }
    positionBatch(batch);
  };

  const scheduleFlush = () => {
    if (disposed || typeof window === 'undefined') return;
    if (rafId === null) {
      rafId = window.requestAnimationFrame(flush);
    }
  };

  const scheduleDiscovery = () => {
    if (disposed) return;
    needsDiscovery = true;
    if (discoveryTimer === null) {
      discoveryTimer = window.setTimeout(() => {
        discoveryTimer = null;
        if (!disposed) scheduleFlush();
      }, 60);
    }
  };

  const markHostDirty = (host: HTMLElement) => {
    if (!hosts.has(host)) return;
    dirtyHosts.add(host);
    scheduleFlush();
  };

  const markAllDirty = () => {
    for (const host of hosts.keys()) {
      dirtyHosts.add(host);
    }
    if (dirtyHosts.size > 0) scheduleFlush();
  };

  if (typeof ResizeObserver !== 'undefined') {
    resizeObserver = new ResizeObserver((entries) => {
      for (const roEntry of entries) {
        if (roEntry.target instanceof HTMLElement && hosts.has(roEntry.target)) {
          dirtyHosts.add(roEntry.target);
        }
      }
      if (dirtyHosts.size > 0) scheduleFlush();
    });
  }

  const mutationObserver = new MutationObserver((mutations) => {
    if (disposed) return;
    let triggerDiscovery = false;
    let triggerPrune = false;

    for (const m of mutations) {
      if (m.type === 'attributes') {
        const target = m.target;
        if (!(target instanceof HTMLElement)) continue;
        if (target.classList.contains(THUMB_CLASS)) continue;
        if (m.attributeName === 'data-lg-replaced') {
          const tracked = hosts.get(target);
          if (tracked && isSkippedHost(target)) {
            detachHost(target, tracked);
          } else if (!tracked && !isSkippedHost(target)) {
            triggerDiscovery = true;
          }
          continue;
        }
        if (hosts.size === 0) continue;
        // Fast-path: only react to attribute changes inside an already-tracked slider host.
        const host = target.closest<HTMLElement>(`[${HOST_ATTR}]`);
        if (host && hosts.has(host)) {
          dirtyHosts.add(host);
        }
      } else if (m.type === 'childList') {
        const target = m.target;
        const onlyThumbMutation =
          m.removedNodes.length === 0 &&
          m.addedNodes.length === 1 &&
          m.addedNodes[0] instanceof HTMLElement &&
          m.addedNodes[0].classList.contains(THUMB_CLASS);
        if (onlyThumbMutation) continue;

        if (target instanceof HTMLElement) {
          if (target.classList.contains(THUMB_CLASS) || target.closest('[data-lg-exit-ghost]')) {
            continue;
          }
          const host = target.closest<HTMLElement>(`[${HOST_ATTR}]`);
          if (host && hosts.has(host)) {
            dirtyHosts.add(host);
          }
        }
        if (m.removedNodes.length > 0 && hosts.size > 0) {
          triggerPrune = true;
        }
        if (!triggerDiscovery && m.addedNodes.length > 0) {
          for (const node of m.addedNodes) {
            if (!(node instanceof HTMLElement)) continue;
            if (node.classList.contains(THUMB_CLASS)) continue;
            if (LEAF_SKIP_TAGS.has(node.tagName)) continue;
            if (node.matches(IGNORED_SUBTREE_SELECTOR) || node.closest(IGNORED_SUBTREE_SELECTOR)) {
              continue;
            }
            triggerDiscovery = true;
            break;
          }
        }
      }
    }

    if (triggerDiscovery) {
      scheduleDiscovery();
    } else if (triggerPrune) {
      needsPrune = true;
      scheduleFlush();
    } else if (dirtyHosts.size > 0) {
      scheduleFlush();
    }
  });

  if (options.deferInitial) {
    needsDiscovery = true;
    scheduleFlush();
  } else {
    discoverAndSync();
  }

  mutationObserver.observe(document.body, {
    childList: true,
    subtree: true,
    attributes: true,
    attributeFilter: [
      'class',
      'aria-selected',
      'aria-current',
      'aria-pressed',
      'aria-checked',
      'checked',
      'data-focus',
      'data-active',
      'data-lg-replaced',
    ],
  });

  const onInteraction = (event: Event) => {
    if (disposed) return;
    const host =
      event.target instanceof Element ? event.target.closest<HTMLElement>(`[${HOST_ATTR}]`) : null;
    if (host && hosts.has(host)) {
      // Schedule twice: immediate frame + follow-up after React commits state.
      markHostDirty(host);
      const timerId = window.setTimeout(() => {
        pendingTimers.delete(timerId);
        if (!disposed && host.isConnected) {
          markHostDirty(host);
        }
      }, 40);
      pendingTimers.add(timerId);
    }
  };

  const onPointerOver = (event: PointerEvent) => {
    if (disposed || !(event.target instanceof Element)) return;
    const host = event.target.closest<HTMLElement>(`[${HOST_ATTR}]`);
    if (!host) return;
    const entry = hosts.get(host);
    if (!entry || !entry.spec.hoverMode || !entry.spec.itemSelector) return;
    const item = event.target.closest<HTMLElement>(entry.spec.itemSelector);
    if (!item || !host.contains(item) || item === entry.hoveredItem) return;
    entry.hoveredItem = item;
    markHostDirty(host);
  };

  const onPointerOut = (event: PointerEvent) => {
    if (disposed || !(event.target instanceof Element)) return;
    const host = event.target.closest<HTMLElement>(`[${HOST_ATTR}]`);
    if (!host) return;
    const entry = hosts.get(host);
    if (!entry || !entry.spec.hoverMode || !entry.hoveredItem) return;
    const related = event.relatedTarget;
    if (related instanceof Node && host.contains(related)) return;
    entry.hoveredItem = null;
    markHostDirty(host);
  };

  document.addEventListener('click', onInteraction, true);
  document.addEventListener('change', onInteraction, true);
  document.addEventListener('pointerover', onPointerOver, { passive: true });
  document.addEventListener('pointerout', onPointerOut, { passive: true });
  window.addEventListener('resize', markAllDirty, { passive: true });

  return () => {
    disposed = true;
    motionQuery?.removeEventListener?.('change', onMotionChange);
    mutationObserver.disconnect();
    resizeObserver?.disconnect();
    document.removeEventListener('click', onInteraction, true);
    document.removeEventListener('change', onInteraction, true);
    document.removeEventListener('pointerover', onPointerOver);
    document.removeEventListener('pointerout', onPointerOut);
    window.removeEventListener('resize', markAllDirty);
    if (rafId !== null) {
      window.cancelAnimationFrame(rafId);
      rafId = null;
    }
    if (discoveryTimer !== null) {
      window.clearTimeout(discoveryTimer);
      discoveryTimer = null;
    }
    for (const timerId of pendingTimers) {
      window.clearTimeout(timerId);
    }
    pendingTimers.clear();
    dirtyHosts.clear();
    for (const [host, entry] of hosts) {
      entry.thumb.remove();
      host.removeAttribute(HOST_ATTR);
      host.removeAttribute(READY_ATTR);
      host.removeAttribute(ORIENTATION_ATTR);
    }
    hosts.clear();
  };
}
