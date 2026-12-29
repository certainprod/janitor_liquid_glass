// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { installCardSpotlight } from '@/adapters/card-spotlight';
import { installDetailsAnimator } from '@/adapters/details-animator';
import { installPopupExitAnimator } from '@/adapters/exit-animator';
import { installScrollFadeObserver } from '@/adapters/scroll-fade';
import { installSegmentedSliders } from '@/adapters/segmented-slider';
import { installTagColorBridge } from '@/adapters/tag-colors';

afterEach(() => {
  document.body.innerHTML = '';
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('installSegmentedSliders', () => {
  it('subtracts host border offsets and does not re-inject thumb after teardown within 40ms', () => {
    vi.useFakeTimers();

    const nav = document.createElement('nav');
    nav.className = '_nav_85eqn_1';
    const header = document.createElement('header');
    header.appendChild(nav);

    const activeTab = document.createElement('a');
    activeTab.className = '_tab_85eqn_1 _tabActive_85eqn_1';
    activeTab.textContent = 'Home';
    nav.appendChild(activeTab);
    document.body.appendChild(header);

    Object.defineProperty(nav, 'clientLeft', { value: 2, configurable: true });
    Object.defineProperty(nav, 'clientTop', { value: 1, configurable: true });
    nav.getBoundingClientRect = () =>
      ({ left: 100, top: 20, width: 200, height: 40, right: 300, bottom: 60, x: 100, y: 20, toJSON: () => ({}) });
    activeTab.getBoundingClientRect = () =>
      ({ left: 110, top: 24, width: 80, height: 32, right: 190, bottom: 56, x: 110, y: 24, toJSON: () => ({}) });

    const stop = installSegmentedSliders();

    const thumb = nav.querySelector<HTMLSpanElement>('.lg-sliding-thumb');
    expect(thumb).not.toBeNull();
    // x = 110 - 100 - 2 = 8.0px, y = 24 - 20 - 1 = 3.0px
    expect(thumb!.style.transform).toBe('translate3d(8.0px, 3.0px, 0)');

    // Click triggers the 40ms delayed sync; teardown immediately (e.g. route change)
    activeTab.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    stop();

    expect(nav.querySelector('.lg-sliding-thumb')).toBeNull();
    expect(nav.hasAttribute('data-lg-slider-host')).toBe(false);

    vi.advanceTimersByTime(100);
    expect(nav.querySelector('.lg-sliding-thumb')).toBeNull();
    expect(nav.hasAttribute('data-lg-slider-host')).toBe(false);
  });
});

describe('installDetailsAnimator', () => {
  it('reverses closing animation to opening on rapid double-click and cancels on cleanup', () => {
    const scope = document.createElement('div');
    scope.className = '_accordionPanel_test';
    const details = document.createElement('details');
    details.open = true;
    const summary = document.createElement('summary');
    summary.textContent = 'Details';
    details.appendChild(summary);
    scope.appendChild(details);
    document.body.appendChild(scope);

    details.getBoundingClientRect = () =>
      ({ left: 0, top: 0, width: 200, height: 120, right: 200, bottom: 120, x: 0, y: 0, toJSON: () => ({}) });
    summary.getBoundingClientRect = () =>
      ({ left: 0, top: 0, width: 200, height: 30, right: 200, bottom: 30, x: 0, y: 0, toJSON: () => ({}) });

    const animations: Array<{ cancel: ReturnType<typeof vi.fn>; onfinish: (() => void) | null; oncancel: (() => void) | null }> = [];
    details.animate = vi.fn(() => {
      const anim = {
        cancel: vi.fn(function (this: { oncancel: (() => void) | null }) {
          this.oncancel?.();
        }),
        onfinish: null as (() => void) | null,
        oncancel: null as (() => void) | null,
      };
      animations.push(anim);
      return anim as unknown as Animation;
    });

    const stop = installDetailsAnimator();

    // First click on open <details> -> starts closing
    summary.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, button: 0 }));
    expect(details.getAttribute('data-lg-details-animating')).toBe('closing');
    expect(animations).toHaveLength(1);

    // Second click while still closing -> cancels close and reverses to opening
    summary.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, button: 0 }));
    expect(animations[0].cancel).toHaveBeenCalledTimes(1);
    expect(details.getAttribute('data-lg-details-animating')).toBe('opening');
    expect(animations).toHaveLength(2);

    // Teardown cancels in-flight animation and resets attributes/styles
    stop();
    expect(animations[1].cancel).toHaveBeenCalledTimes(1);
    expect(details.hasAttribute('data-lg-details-animating')).toBe(false);
    expect(details.style.overflow).toBe('');
  });

  it('animates My Chats (_container_ajdre_) and Recently viewed (_section_yisgr_) with compositor-only WAAPI', () => {
    const mc = document.createElement('div');
    mc.className = '_container_ajdre_1';
    const mcBtn = document.createElement('button');
    mcBtn.setAttribute('aria-expanded', 'true');
    mcBtn.setAttribute('aria-controls', 'homepage-chats-carousel');
    const mcPanel = document.createElement('div');
    mcPanel.id = 'homepage-chats-carousel';
    const mcInner = document.createElement('div');
    mcPanel.appendChild(mcInner);
    mc.append(mcBtn, mcPanel);
    document.body.appendChild(mc);

    mcPanel.getBoundingClientRect = () =>
      ({ left: 0, top: 0, width: 800, height: 300, right: 800, bottom: 300, x: 0, y: 0, toJSON: () => ({}) });

    const calls: Array<{ keyframes: Keyframe[]; cancel: ReturnType<typeof vi.fn> }> = [];
    mcInner.animate = vi.fn((keyframes: Keyframe[] | PropertyIndexedKeyframes | null) => {
      const anim = {
        cancel: vi.fn(),
        onfinish: null as (() => void) | null,
      };
      calls.push({ keyframes: Array.isArray(keyframes) ? keyframes : [], cancel: anim.cancel });
      return anim as unknown as Animation;
    });

    const stop = installDetailsAnimator();

    mcBtn.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, button: 0 }));
    expect(calls).toHaveLength(1);
    expect(mcPanel.style.height).toBe('');
    expect(calls[0].keyframes.every((kf) => !('filter' in kf))).toBe(true);

    stop();
    expect(calls[0].cancel).toHaveBeenCalledTimes(1);
  });

  it('animates Character Definition (_characterInfoAccordionItem_) and Scripts (_accordionCard_oustq_) accordions with compositor-only WAAPI', () => {
    const item = document.createElement('div');
    item.className = '_characterInfoAccordionItem_1';
    const btn = document.createElement('button');
    btn.setAttribute('aria-expanded', 'true');
    const panel = document.createElement('div');
    panel.setAttribute('role', 'region');
    const inner = document.createElement('div');
    panel.appendChild(inner);
    item.append(btn, panel);
    document.body.appendChild(item);

    panel.getBoundingClientRect = () =>
      ({ left: 0, top: 0, width: 400, height: 220, right: 400, bottom: 220, x: 0, y: 0, toJSON: () => ({}) });

    const calls: Array<{ keyframes: Keyframe[]; cancel: ReturnType<typeof vi.fn> }> = [];
    inner.animate = vi.fn((keyframes: Keyframe[] | PropertyIndexedKeyframes | null) => {
      const anim = {
        cancel: vi.fn(),
        onfinish: null as (() => void) | null,
        oncancel: null as (() => void) | null,
      };
      calls.push({ keyframes: Array.isArray(keyframes) ? keyframes : [], cancel: anim.cancel });
      return anim as unknown as Animation;
    });

    const stop = installDetailsAnimator();

    btn.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, button: 0 }));
    expect(calls).toHaveLength(1);
    expect(panel.style.height).toBe('');
    expect(calls[0].keyframes.every((kf) => !('filter' in kf) && !('height' in kf))).toBe(true);

    stop();
    expect(calls[0].cancel).toHaveBeenCalledTimes(1);
  });

  it('does not let an async prev.oncancel wipe the new animation state on rapid <details> double-click', async () => {
    const scope = document.createElement('div');
    scope.className = '_accordionPanel_test';
    const details = document.createElement('details');
    details.open = true;
    const summary = document.createElement('summary');
    summary.textContent = 'Details';
    details.appendChild(summary);
    scope.appendChild(details);
    document.body.appendChild(scope);

    details.getBoundingClientRect = () =>
      ({ left: 0, top: 0, width: 200, height: 120, right: 200, bottom: 120, x: 0, y: 0, toJSON: () => ({}) });
    summary.getBoundingClientRect = () =>
      ({ left: 0, top: 0, width: 200, height: 30, right: 200, bottom: 30, x: 0, y: 0, toJSON: () => ({}) });

    const animations: Array<{ cancel: ReturnType<typeof vi.fn>; onfinish: (() => void) | null; oncancel: (() => void) | null }> = [];
    details.animate = vi.fn(() => {
      const anim = {
        cancel: vi.fn(function (this: { oncancel: (() => void) | null }) {
          const cb = this.oncancel;
          if (cb) queueMicrotask(() => cb());
        }),
        onfinish: null as (() => void) | null,
        oncancel: null as (() => void) | null,
      };
      animations.push(anim);
      return anim as unknown as Animation;
    });

    const stop = installDetailsAnimator();

    summary.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, button: 0 }));
    summary.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, button: 0 }));
    await Promise.resolve();

    expect(details.getAttribute('data-lg-details-animating')).toBe('opening');
    expect(details.style.overflow).toBe('hidden');

    stop();
    expect(animations[1].cancel).toHaveBeenCalledTimes(1);
    expect(details.hasAttribute('data-lg-details-animating')).toBe(false);
  });
});

describe('installPopupExitAnimator', () => {
  it('cancels queued animation frames on teardown', () => {
    const cancelSpy = vi.spyOn(window, 'cancelAnimationFrame');
    const popup = document.createElement('div');
    popup.className = '_popover_cmayf_test';
    document.body.appendChild(popup);

    const stop = installPopupExitAnimator();
    stop();

    expect(cancelSpy).toHaveBeenCalled();
  });
});

describe('installCardSpotlight', () => {
  it('caches getBoundingClientRect across pointermoves, invalidates on scroll, and clears on pointerout', () => {
    const rafCallbacks: FrameRequestCallback[] = [];
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => {
      rafCallbacks.push(cb);
      return rafCallbacks.length;
    });
    vi.spyOn(window, 'matchMedia').mockImplementation((query: string) => ({
      matches: query === '(hover: hover)',
      media: query,
      onchange: null,
      addListener: () => undefined,
      removeListener: () => undefined,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
      dispatchEvent: () => false,
    }));

    const card = document.createElement('div');
    card.className = 'pp-cc-wrapper';
    const child = document.createElement('span');
    card.appendChild(child);
    document.body.appendChild(card);

    const rectSpy = vi.fn(() => ({
      left: 100,
      top: 50,
      width: 240,
      height: 320,
      right: 340,
      bottom: 370,
      x: 100,
      y: 50,
      toJSON: () => ({}),
    }));
    card.getBoundingClientRect = rectSpy;

    const stop = installCardSpotlight();

    // First pointermove -> reads rect once
    child.dispatchEvent(new MouseEvent('pointermove', { bubbles: true, clientX: 150, clientY: 90 }));
    rafCallbacks.shift()?.(16);
    expect(rectSpy).toHaveBeenCalledTimes(1);
    expect(card.getAttribute('data-lg-hover')).toBe('true');
    expect(card.style.getPropertyValue('--lg-mx')).toBe('50px');
    expect(card.style.getPropertyValue('--lg-my')).toBe('40px');

    // Second pointermove on same card -> uses cached rect (no extra layout read)
    child.dispatchEvent(new MouseEvent('pointermove', { bubbles: true, clientX: 180, clientY: 110 }));
    rafCallbacks.shift()?.(32);
    expect(rectSpy).toHaveBeenCalledTimes(1);
    expect(card.style.getPropertyValue('--lg-mx')).toBe('80px');
    expect(card.style.getPropertyValue('--lg-my')).toBe('60px');

    // Scroll invalidates cached rect -> next pointermove re-reads rect once
    window.dispatchEvent(new Event('scroll'));
    child.dispatchEvent(new MouseEvent('pointermove', { bubbles: true, clientX: 190, clientY: 120 }));
    rafCallbacks.shift()?.(48);
    expect(rectSpy).toHaveBeenCalledTimes(2);

    // Leaving card clears data-lg-hover immediately
    card.dispatchEvent(new MouseEvent('pointerout', { bubbles: true, relatedTarget: document.body }));
    expect(card.hasAttribute('data-lg-hover')).toBe(false);

    stop();
  });

  it('respects prefers-reduced-motion: reduce', () => {
    vi.spyOn(window, 'matchMedia').mockImplementation((query: string) => ({
      matches: query === '(hover: hover)' || query === '(prefers-reduced-motion: reduce)',
      media: query,
      onchange: null,
      addListener: () => undefined,
      removeListener: () => undefined,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
      dispatchEvent: () => false,
    }));

    const card = document.createElement('div');
    card.className = 'pp-cc-wrapper';
    document.body.appendChild(card);

    const stop = installCardSpotlight();
    card.dispatchEvent(new MouseEvent('pointermove', { bubbles: true, clientX: 120, clientY: 80 }));
    expect(card.hasAttribute('data-lg-hover')).toBe(false);
    stop();
  });
});

describe('installSegmentedSliders vertical & perf filtering', () => {
  it('supports vertical gliding capsule on workspace sidebar _navList_smz2k_ and skips outer _navWrapper_smz2k_', () => {
    const wrapper = document.createElement('aside');
    wrapper.className = '_navWrapper_smz2k_88';
    const list = document.createElement('nav');
    list.className = '_navList_smz2k_110';
    const item1 = document.createElement('button');
    item1.className = '_navLink_smz2k_123';
    item1.textContent = 'Profile';
    const item2 = document.createElement('button');
    item2.className = '_navLink_smz2k_123 _navLinkActive_smz2k_162';
    item2.textContent = 'Scripts';
    list.append(item1, item2);
    wrapper.appendChild(list);
    document.body.appendChild(wrapper);

    list.getBoundingClientRect = () =>
      ({ left: 10, top: 100, width: 200, height: 120, right: 210, bottom: 220, x: 10, y: 100, toJSON: () => ({}) });
    item2.getBoundingClientRect = () =>
      ({ left: 14, top: 148, width: 192, height: 40, right: 206, bottom: 188, x: 14, y: 148, toJSON: () => ({}) });

    const stop = installSegmentedSliders();

    expect(list.getAttribute('data-lg-slider-host')).toBe('true');
    expect(list.getAttribute('data-lg-slider-orientation')).toBe('vertical');
    expect(wrapper.hasAttribute('data-lg-slider-host')).toBe(false);

    const thumb = list.querySelector<HTMLSpanElement>(':scope > .lg-sliding-thumb');
    expect(thumb).not.toBeNull();
    expect(thumb!.style.transform).toBe('translate3d(4.0px, 48.0px, 0)');
    expect(thumb!.style.height).toBe('40px');

    stop();
  });

  it('glides radio filter via checked property fallback and ignores unrelated class mutations', async () => {
    const rafCallbacks: FrameRequestCallback[] = [];
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => {
      rafCallbacks.push(cb);
      return rafCallbacks.length;
    });

    const filter = document.createElement('div');
    filter.className = 'jn-radio-filter';
    const opt1 = document.createElement('label');
    opt1.className = 'jn-radio-filter__option';
    const radio1 = document.createElement('input');
    radio1.type = 'radio';
    radio1.checked = true;
    const name1 = document.createElement('span');
    name1.className = 'jn-radio-filter__name';
    name1.textContent = 'All';
    opt1.append(radio1, name1);
    filter.appendChild(opt1);

    const unrelatedCard = document.createElement('div');
    unrelatedCard.className = 'pp-cc-wrapper';
    document.body.append(filter, unrelatedCard);

    const rectSpy = vi.fn(() => ({
      left: 0,
      top: 0,
      width: 180,
      height: 36,
      right: 180,
      bottom: 36,
      x: 0,
      y: 0,
      toJSON: () => ({}),
    }));
    filter.getBoundingClientRect = rectSpy;
    name1.getBoundingClientRect = () =>
      ({ left: 4, top: 4, width: 70, height: 28, right: 74, bottom: 32, x: 4, y: 4, toJSON: () => ({}) });

    const stop = installSegmentedSliders();
    expect(rectSpy).toHaveBeenCalledTimes(1);

    // Mutating class on an unrelated card should NOT schedule a slider resync
    unrelatedCard.classList.add('hovered');
    await Promise.resolve();
    expect(rafCallbacks).toHaveLength(0);
    expect(rectSpy).toHaveBeenCalledTimes(1);

    stop();
  });

  it('skips [data-lg-replaced] hosts and [data-lg-portal-slot] descendants, detaching on replace and re-attaching on restore', async () => {
    vi.useFakeTimers();

    const radioFilter = document.createElement('div');
    radioFilter.className = 'jn-radio-filter';
    radioFilter.setAttribute('data-lg-replaced', 'true');
    const opt = document.createElement('label');
    opt.className = 'jn-radio-filter__option';
    const input = document.createElement('input');
    input.type = 'radio';
    input.checked = true;
    const name = document.createElement('span');
    name.className = 'jn-radio-filter__name';
    name.textContent = 'All';
    opt.append(input, name);
    radioFilter.appendChild(opt);

    const portalSlot = document.createElement('div');
    portalSlot.setAttribute('data-lg-portal-slot', 'catalog-tabs');
    const innerBar = document.createElement('div');
    innerBar.className = 'jn-filter-bar';
    portalSlot.appendChild(innerBar);

    const liveToggle = document.createElement('div');
    liveToggle.className = '_periodToggle_98mcy_1';
    const b1 = document.createElement('button');
    b1.className = '_periodButton_98mcy_59 _periodActive_98mcy_83';
    b1.textContent = '24hrs';
    liveToggle.appendChild(b1);

    document.body.append(radioFilter, portalSlot, liveToggle);

    radioFilter.getBoundingClientRect = () =>
      ({ left: 0, top: 0, width: 160, height: 40, right: 160, bottom: 40, x: 0, y: 0, toJSON: () => ({}) });
    name.getBoundingClientRect = () =>
      ({ left: 4, top: 4, width: 60, height: 32, right: 64, bottom: 36, x: 4, y: 4, toJSON: () => ({}) });
    liveToggle.getBoundingClientRect = () =>
      ({ left: 0, top: 0, width: 150, height: 40, right: 150, bottom: 40, x: 0, y: 0, toJSON: () => ({}) });
    b1.getBoundingClientRect = () =>
      ({ left: 4, top: 4, width: 68, height: 32, right: 72, bottom: 36, x: 4, y: 4, toJSON: () => ({}) });

    const stop = installSegmentedSliders();

    // Already replaced & portal-slot elements must be skipped
    expect(radioFilter.hasAttribute('data-lg-slider-host')).toBe(false);
    expect(radioFilter.querySelector('.lg-sliding-thumb')).toBeNull();
    expect(innerBar.hasAttribute('data-lg-slider-host')).toBe(false);
    expect(innerBar.querySelector('.lg-sliding-thumb')).toBeNull();

    // Non-replaced host gets its sliding thumb
    expect(liveToggle.getAttribute('data-lg-slider-host')).toBe('true');
    expect(liveToggle.querySelector('.lg-sliding-thumb')).not.toBeNull();

    // When a WebGL bridge replaces liveToggle dynamically, segmented-slider detaches immediately
    liveToggle.setAttribute('data-lg-replaced', 'true');
    await Promise.resolve();
    expect(liveToggle.hasAttribute('data-lg-slider-host')).toBe(false);
    expect(liveToggle.querySelector('.lg-sliding-thumb')).toBeNull();

    // When switching WebGL -> Lite removes data-lg-replaced, segmented-slider re-discovers it
    radioFilter.removeAttribute('data-lg-replaced');
    await Promise.resolve();
    vi.advanceTimersByTime(100);
    expect(radioFilter.getAttribute('data-lg-slider-host')).toBe('true');
    expect(radioFilter.querySelector('.lg-sliding-thumb')).not.toBeNull();

    stop();
  });

  it('supports deferInitial without synchronous offsetWidth reflows and restores transition on next rAF', () => {
    const rafCallbacks: FrameRequestCallback[] = [];
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => {
      rafCallbacks.push(cb);
      return rafCallbacks.length;
    });

    const nav = document.createElement('nav');
    nav.className = '_nav_85eqn_1';
    const header = document.createElement('header');
    header.appendChild(nav);
    const activeTab = document.createElement('a');
    activeTab.className = '_tab_85eqn_1 _tabActive_85eqn_1';
    activeTab.textContent = 'Home';
    nav.appendChild(activeTab);
    document.body.appendChild(header);

    const rectSpy = vi.fn(() => ({
      left: 0,
      top: 0,
      width: 200,
      height: 40,
      right: 200,
      bottom: 40,
      x: 0,
      y: 0,
      toJSON: () => ({}),
    }));
    nav.getBoundingClientRect = rectSpy;
    activeTab.getBoundingClientRect = () =>
      ({ left: 8, top: 4, width: 72, height: 32, right: 80, bottom: 36, x: 8, y: 4, toJSON: () => ({}) });

    const stop = installSegmentedSliders({ deferInitial: true });

    // No synchronous layout read on mount when deferInitial is set
    expect(rectSpy).not.toHaveBeenCalled();
    expect(rafCallbacks).toHaveLength(1);

    // Frame 1: registers & positions thumb with transition: none and no extra rAF or offsetWidth reflow
    rafCallbacks.shift()?.(16);
    expect(rectSpy).toHaveBeenCalledTimes(1);
    const thumb = nav.querySelector<HTMLSpanElement>('.lg-sliding-thumb');
    expect(thumb).not.toBeNull();
    expect(thumb!.style.transform).toBe('translate3d(8.0px, 4.0px, 0)');
    expect(thumb!.style.transition).toBe('none');
    expect(rafCallbacks).toHaveLength(0);

    // Subsequent movement clears inline transition: none so the pill glides smoothly
    activeTab.getBoundingClientRect = () =>
      ({ left: 90, top: 4, width: 72, height: 32, right: 162, bottom: 36, x: 90, y: 4, toJSON: () => ({}) });
    activeTab.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    rafCallbacks.shift()?.(32);
    expect(thumb!.style.transform).toBe('translate3d(90.0px, 4.0px, 0)');
    expect(thumb!.style.transition).toBe('');

    stop();
  });
});

describe('installPopupExitAnimator perf guard', () => {
  it('does not querySelectorAll on card subtree when style mutates during pointermove', async () => {
    const card = document.createElement('div');
    card.className = 'pp-cc-wrapper';
    document.body.appendChild(card);

    const qsaSpy = vi.spyOn(card, 'querySelectorAll');
    const stop = installPopupExitAnimator();

    card.style.setProperty('--lg-mx', '42px');
    await Promise.resolve();

    expect(qsaSpy).not.toHaveBeenCalled();
    stop();
  });
});

describe('installTagColorBridge & installScrollFadeObserver', () => {
  it('extracts hex color on newly added tags without rescanning unrelated subtrees', async () => {
    const rafCallbacks: FrameRequestCallback[] = [];
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => {
      rafCallbacks.push(cb);
      return rafCallbacks.length;
    });

    const stop = installTagColorBridge();
    const tag = document.createElement('span');
    tag.className = 'pp-cc-tags-custom _smC71585_1sxu6_79';
    document.body.appendChild(tag);

    await Promise.resolve();
    rafCallbacks.shift()?.(16);

    expect(tag.style.getPropertyValue('--tag-accent')).toBe('#C71585');
    stop();
  });

  it('does not run document.querySelector on unrelated mutations while scroller is connected', async () => {
    const scroller = document.createElement('div');
    scroller.className = '_scroller_test';
    const other = document.createElement('div');
    document.body.append(scroller, other);

    const stop = installScrollFadeObserver();
    const qsSpy = vi.spyOn(document, 'querySelector');

    other.appendChild(document.createElement('span'));
    await Promise.resolve();

    expect(qsSpy).not.toHaveBeenCalled();
    stop();
  });
});
