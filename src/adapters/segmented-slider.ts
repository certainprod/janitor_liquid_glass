interface SliderSpec {
  containerSelector: string;
  activeSelector: string;
  priorityActiveSelector?: string;
}

const SLIDER_SPECS: SliderSpec[] = [
  {
    containerSelector: 'header nav[class*="_nav_85eqn_"], header .pp-top-bar-tabs',
    activeSelector: 'a[class*="_tabActive_85eqn_"], a[aria-current="page"]',
  },
  {
    containerSelector: '.jn-radio-filter',
    activeSelector: '.jn-radio-filter__option:has(input:checked)',
  },
  {
    containerSelector: '.jn-filter-bar',
    activeSelector: '.jn-filter-bar__tab--active, [class*="_active_ergpp_"], [aria-pressed="true"]',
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
];

const THUMB_CLASS = 'lg-sliding-thumb';
const HOST_ATTR = 'data-lg-slider-host';
const READY_ATTR = 'data-lg-slider-ready';

/**
 * Adds a spring-animated Liquid Glass sliding pill behind the active item of
 * every segmented control on JanitorAI (Home/For you, All/Limited Only,
 * Trending/Popular/..., 24hrs/Weekly, Profile tabs).
 */
export function installSegmentedSliders(): () => void {
  if (typeof document === 'undefined' || typeof window === 'undefined') {
    return () => undefined;
  }

  const hosts = new Map<HTMLElement, { spec: SliderSpec; thumb: HTMLSpanElement; positioned: boolean }>();
  const pendingTimers = new Set<number>();
  let rafId: number | null = null;
  let resizeObserver: ResizeObserver | null = null;
  let disposed = false;

  const positionHost = (host: HTMLElement, entry: { spec: SliderSpec; thumb: HTMLSpanElement; positioned: boolean }) => {
    const activeEl =
      (entry.spec.priorityActiveSelector
        ? host.querySelector<HTMLElement>(entry.spec.priorityActiveSelector)
        : null) ?? host.querySelector<HTMLElement>(entry.spec.activeSelector);
    if (!activeEl) {
      entry.thumb.style.opacity = '0';
      return;
    }

    const hostRect = host.getBoundingClientRect();
    const activeRect = activeEl.getBoundingClientRect();
    if (activeRect.width <= 0 || activeRect.height <= 0) {
      entry.thumb.style.opacity = '0';
      return;
    }

    const x = activeRect.left - hostRect.left - host.clientLeft + host.scrollLeft;
    const y = activeRect.top - hostRect.top - host.clientTop + host.scrollTop;

    if (!entry.positioned) {
      entry.thumb.style.transition = 'none';
      entry.thumb.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0)`;
      entry.thumb.style.width = `${activeRect.width.toFixed(1)}px`;
      entry.thumb.style.height = `${activeRect.height.toFixed(1)}px`;
      entry.thumb.style.opacity = '1';
      // Force layout before enabling spring transition so initial paint never flies in from (0,0).
      void entry.thumb.offsetWidth;
      entry.thumb.style.transition = '';
      entry.positioned = true;
      host.setAttribute(READY_ATTR, 'true');
      return;
    }

    entry.thumb.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0)`;
    entry.thumb.style.width = `${activeRect.width.toFixed(1)}px`;
    entry.thumb.style.height = `${activeRect.height.toFixed(1)}px`;
    entry.thumb.style.opacity = '1';
  };

  const syncAll = () => {
    rafId = null;
    if (disposed) return;

    // Prune detached hosts
    for (const [host] of hosts) {
      if (!host.isConnected) {
        resizeObserver?.unobserve(host);
        hosts.delete(host);
      }
    }

    for (const spec of SLIDER_SPECS) {
      document.querySelectorAll<HTMLElement>(spec.containerSelector).forEach((host) => {
        let entry = hosts.get(host);
        if (!entry) {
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
          entry = { spec, thumb, positioned: false };
          hosts.set(host, entry);
          resizeObserver?.observe(host);
        }
        positionHost(host, entry);
      });
    }
  };

  const scheduleSync = () => {
    if (disposed) return;
    if (rafId === null) {
      rafId = window.requestAnimationFrame(syncAll);
    }
  };

  if (typeof ResizeObserver !== 'undefined') {
    resizeObserver = new ResizeObserver(scheduleSync);
  }

  const mutationObserver = new MutationObserver(scheduleSync);
  mutationObserver.observe(document.body, {
    childList: true,
    subtree: true,
    attributes: true,
    attributeFilter: ['class', 'aria-selected', 'aria-current', 'aria-pressed', 'aria-checked', 'checked'],
  });

  const onInteraction = (event: Event) => {
    if (disposed) return;
    const target = event.target instanceof Element ? event.target.closest(`[${HOST_ATTR}]`) : null;
    if (target) {
      // Schedule twice: immediate frame + next frame after React commits state.
      scheduleSync();
      const timerId = window.setTimeout(() => {
        pendingTimers.delete(timerId);
        scheduleSync();
      }, 40);
      pendingTimers.add(timerId);
    }
  };

  document.addEventListener('click', onInteraction, true);
  document.addEventListener('change', onInteraction, true);
  window.addEventListener('resize', scheduleSync, { passive: true });

  syncAll();

  return () => {
    disposed = true;
    mutationObserver.disconnect();
    resizeObserver?.disconnect();
    document.removeEventListener('click', onInteraction, true);
    document.removeEventListener('change', onInteraction, true);
    window.removeEventListener('resize', scheduleSync);
    if (rafId !== null) {
      window.cancelAnimationFrame(rafId);
      rafId = null;
    }
    for (const timerId of pendingTimers) {
      window.clearTimeout(timerId);
    }
    pendingTimers.clear();
    for (const [host, entry] of hosts) {
      entry.thumb.remove();
      host.removeAttribute(HOST_ATTR);
      host.removeAttribute(READY_ATTR);
    }
    hosts.clear();
  };
}
