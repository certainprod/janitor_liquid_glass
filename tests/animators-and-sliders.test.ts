// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { installDetailsAnimator } from '@/adapters/details-animator';
import { installPopupExitAnimator } from '@/adapters/exit-animator';
import { installSegmentedSliders } from '@/adapters/segmented-slider';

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
