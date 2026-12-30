// @vitest-environment jsdom
import React, { act } from 'react';
import ReactDOM from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CatalogControlsBridge } from '@/shell/CatalogControlsBridge';
import { GlassShellRoot } from '@/shell/GlassShellRoot';
import { DEFAULT_SETTINGS } from '@/storage/settings';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

function createRadioFilter(): HTMLElement {
  const root = document.createElement('div');
  root.className = '_radioInputs_zw1c0_4 jn-radio-filter';

  const makeOption = (label: string, checked: boolean) => {
    const lbl = document.createElement('label');
    lbl.className = '_radio_zw1c0_4 jn-radio-filter__option';
    const input = document.createElement('input');
    input.type = 'radio';
    input.name = 'mode';
    input.checked = checked;
    const span = document.createElement('span');
    span.className = '_name_zw1c0_42 jn-radio-filter__name';
    span.textContent = label;
    lbl.append(input, span);
    return { lbl, input };
  };

  const opt1 = makeOption('All', true);
  const opt2 = makeOption('Limited Only', false);
  root.append(opt1.lbl, opt2.lbl);
  return root;
}

function createFilterBar(activeLabel: string | null): HTMLElement {
  const root = document.createElement('div');
  root.className = '_container_ergpp_4 jn-filter-bar';
  root.setAttribute('role', 'tablist');

  for (const label of ['Following', 'Favorites', 'Trending', 'Popular']) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.setAttribute('role', 'tab');
    const isActive = label === activeLabel;
    btn.setAttribute('aria-selected', isActive ? 'true' : 'false');
    btn.className = isActive
      ? '_tab_ergpp_34 jn-filter-bar__tab _active_ergpp_67 jn-filter-bar__tab--active'
      : '_tab_ergpp_34 jn-filter-bar__tab';
    btn.textContent = label;
    root.appendChild(btn);
  }
  return root;
}

function createPeriodToggle(): HTMLElement {
  const root = document.createElement('div');
  root.className = '_periodToggle_98mcy_33';

  const b1 = document.createElement('button');
  b1.className = '_periodButton_98mcy_59';
  b1.textContent = '24hrs';

  const b2 = document.createElement('button');
  b2.className = '_periodButton_98mcy_59 _periodActive_98mcy_83';
  b2.textContent = 'Weekly';

  root.append(b1, b2);
  return root;
}

describe('CatalogControlsBridge & GlassShellRoot WebGL routing', () => {
  let host: HTMLDivElement | null = null;
  let root: ReactDOM.Root | null = null;

  afterEach(() => {
    if (root) {
      act(() => {
        root!.unmount();
      });
      root = null;
    }
    host?.remove();
    host = null;
    document.body.innerHTML = '';
    vi.restoreAllMocks();
  });

  it('mounts <GlassStyles /> on all WebGL routes (including analytics and catalog) and tears down CatalogControlsBridge in lite mode', () => {
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
    const radioFilter = createRadioFilter();
    document.body.appendChild(radioFilter);

    host = document.createElement('div');
    document.body.appendChild(host);
    root = ReactDOM.createRoot(host);

    // Non-chat/non-character WebGL route (analytics) still mounts <GlassStyles />
    act(() => {
      root!.render(
        <GlassShellRoot
          settings={{ ...DEFAULT_SETTINGS, renderMode: 'webgl' }}
          route="analytics"
          onUpdate={() => undefined}
        />,
      );
    });
    const styleText = Array.from(document.querySelectorAll('style'))
      .map((s) => s.textContent ?? '')
      .join('\n');
    expect(styleText).toContain('[data-glass-host]');
    expect(document.querySelector('[data-lg-portal-slot="catalog-radio"]')).toBeNull();

    // Catalog WebGL route mounts CatalogControlsBridge
    act(() => {
      root!.render(
        <GlassShellRoot
          settings={{ ...DEFAULT_SETTINGS, renderMode: 'webgl' }}
          route="catalog"
          onUpdate={() => undefined}
        />,
      );
    });
    expect(document.querySelector('[data-lg-portal-slot="catalog-radio"]')).not.toBeNull();

    // Switching to Lite mode unmounts CatalogControlsBridge and restores native control
    act(() => {
      root!.render(
        <GlassShellRoot
          settings={{ ...DEFAULT_SETTINGS, renderMode: 'lite' }}
          route="catalog"
          onUpdate={() => undefined}
        />,
      );
    });
    expect(document.querySelector('[data-lg-portal-slot="catalog-radio"]')).toBeNull();
    expect(radioFilter.hasAttribute('data-lg-replaced')).toBe(false);
  });

  it('bridges .jn-radio-filter, .jn-filter-bar (with nullable active), and _periodToggle_ to GlassTabs portals and cleans up', () => {
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
    const radioFilter = createRadioFilter();
    const filterBar = createFilterBar(null);
    const periodToggle = createPeriodToggle();
    document.body.append(radioFilter, filterBar, periodToggle);

    const limitedInput = radioFilter.querySelectorAll<HTMLInputElement>('input[type="radio"]')[1];
    const limitedClickSpy = vi.spyOn(limitedInput, 'click');
    const trendingBtn = filterBar.querySelectorAll<HTMLButtonElement>('button')[2];
    const trendingClickSpy = vi.spyOn(trendingBtn, 'click');
    const hoursBtn = periodToggle.querySelectorAll<HTMLButtonElement>('button')[0];
    const hoursClickSpy = vi.spyOn(hoursBtn, 'click');

    host = document.createElement('div');
    document.body.appendChild(host);
    root = ReactDOM.createRoot(host);

    act(() => {
      root!.render(<CatalogControlsBridge />);
    });

    // Native elements are marked replaced and followed by dedicated portal slots
    expect(radioFilter.getAttribute('data-lg-replaced')).toBe('true');
    expect(filterBar.getAttribute('data-lg-replaced')).toBe('true');
    expect(periodToggle.getAttribute('data-lg-replaced')).toBe('true');

    const radioSlot = document.querySelector<HTMLElement>('[data-lg-portal-slot="catalog-radio"]');
    const tabsSlot = document.querySelector<HTMLElement>('[data-lg-portal-slot="catalog-tabs"]');
    const periodSlot = document.querySelector<HTMLElement>('[data-lg-portal-slot="catalog-period"]');

    expect(radioSlot).not.toBeNull();
    expect(tabsSlot).not.toBeNull();
    expect(periodSlot).not.toBeNull();

    // Catalog GlassTabs re-enables clearLens for real backdrop refraction
    expect(radioSlot!.querySelector('[data-glass-host]')?.hasAttribute('data-glass-clear-lens')).toBe(true);
    expect(tabsSlot!.querySelector('[data-glass-host]')?.hasAttribute('data-glass-clear-lens')).toBe(true);
    expect(periodSlot!.querySelector('[data-glass-host]')?.hasAttribute('data-glass-clear-lens')).toBe(true);

    // Nullable active state on default Home filter bar: no button falsely checked
    const tabButtons = Array.from(tabsSlot!.querySelectorAll<HTMLButtonElement>('[role="radio"]'));
    expect(tabButtons.map((b) => b.textContent)).toEqual([
      'Following',
      'Favorites',
      'Trending',
      'Popular',
    ]);
    expect(tabButtons.some((b) => b.getAttribute('aria-checked') === 'true')).toBe(false);

    // Period toggle starts with Weekly active (index 1)
    const periodButtons = Array.from(
      periodSlot!.querySelectorAll<HTMLButtonElement>('[role="radio"]'),
    );
    expect(periodButtons[1].getAttribute('aria-checked')).toBe('true');

    // Clicking bridged options forwards to native inputs/buttons
    const radioButtons = Array.from(
      radioSlot!.querySelectorAll<HTMLButtonElement>('[role="radio"]'),
    );
    act(() => {
      radioButtons[1].click();
      tabButtons[2].click();
      periodButtons[0].click();
    });

    expect(limitedClickSpy).toHaveBeenCalledTimes(1);
    expect(trendingClickSpy).toHaveBeenCalledTimes(1);
    expect(hoursClickSpy).toHaveBeenCalledTimes(1);

    // Unmount restores native controls and removes portal slots
    act(() => {
      root!.unmount();
    });
    root = null;

    expect(radioFilter.hasAttribute('data-lg-replaced')).toBe(false);
    expect(filterBar.hasAttribute('data-lg-replaced')).toBe(false);
    expect(periodToggle.hasAttribute('data-lg-replaced')).toBe(false);
    expect(document.querySelector('[data-lg-portal-slot]')).toBeNull();
  });

  it('bridges period toggle and filter tabs even when CSS-module hashes rotate', () => {
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);

    const filterBar = document.createElement('div');
    filterBar.className = '_container_xyz99_4 jn-filter-bar';
    const t1 = document.createElement('button');
    t1.textContent = 'Following';
    const t2 = document.createElement('button');
    t2.className = '_tab_xyz99_34 _active_xyz99_67';
    t2.textContent = 'Trending';
    filterBar.append(t1, t2);

    const periodToggle = document.createElement('div');
    periodToggle.className = '_periodToggle_abc12_1';
    const p1 = document.createElement('button');
    p1.className = '_periodButton_abc12_5';
    p1.textContent = '24hrs';
    const p2 = document.createElement('button');
    p2.className = '_periodButton_abc12_5 _periodActive_abc12_9';
    p2.textContent = 'Weekly';
    periodToggle.append(p1, p2);

    document.body.append(filterBar, periodToggle);

    host = document.createElement('div');
    document.body.appendChild(host);
    root = ReactDOM.createRoot(host);
    act(() => {
      root!.render(<CatalogControlsBridge />);
    });

    const tabsSlot = document.querySelector<HTMLElement>('[data-lg-portal-slot="catalog-tabs"]');
    const periodSlot = document.querySelector<HTMLElement>('[data-lg-portal-slot="catalog-period"]');
    expect(tabsSlot).not.toBeNull();
    expect(periodSlot).not.toBeNull();

    const tabBtns = Array.from(tabsSlot!.querySelectorAll<HTMLButtonElement>('[role="radio"]'));
    expect(tabBtns[1].getAttribute('aria-checked')).toBe('true');

    const periodBtns = Array.from(periodSlot!.querySelectorAll<HTMLButtonElement>('[role="radio"]'));
    expect(periodBtns[1].getAttribute('aria-checked')).toBe('true');
  });

  it('syncs data-lg-panel-open and data-lg-peek-open in Lite mode, ignores non-drawer dialogs, and cleans up on unmount', async () => {
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
    const rafQueue: FrameRequestCallback[] = [];
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => {
      rafQueue.push(cb);
      return rafQueue.length;
    });
    const flushRaf = () => {
      while (rafQueue.length > 0) rafQueue.shift()!(performance.now());
    };

    host = document.createElement('div');
    document.body.appendChild(host);
    root = ReactDOM.createRoot(host);

    act(() => {
      root!.render(
        <GlassShellRoot
          settings={{ ...DEFAULT_SETTINGS, renderMode: 'lite' }}
          route="chat"
          onUpdate={() => undefined}
        />,
      );
    });

    expect(document.documentElement.hasAttribute('data-lg-panel-open')).toBe(false);
    expect(document.documentElement.hasAttribute('data-lg-peek-open')).toBe(false);

    // Non-drawer popover/dialog must NOT trigger data-lg-panel-open
    const popoverDialog = document.createElement('div');
    popoverDialog.setAttribute('role', 'dialog');
    document.body.appendChild(popoverDialog);
    await Promise.resolve();
    flushRaf();
    expect(document.documentElement.hasAttribute('data-lg-panel-open')).toBe(false);

    // Side drawer and peek card dynamically mount and set root flags
    const panel = document.createElement('div');
    panel.className = '_panel_rum1c_1';
    const peek = document.createElement('div');
    peek.className = '_peekWrapper_1';
    document.body.append(panel, peek);
    await Promise.resolve();
    flushRaf();
    expect(document.documentElement.getAttribute('data-lg-panel-open')).toBe('true');
    expect(document.documentElement.getAttribute('data-lg-peek-open')).toBe('true');

    // Removing them clears both flags even when no bridged controls existed
    panel.remove();
    peek.remove();
    await Promise.resolve();
    flushRaf();
    expect(document.documentElement.hasAttribute('data-lg-panel-open')).toBe(false);
    expect(document.documentElement.hasAttribute('data-lg-peek-open')).toBe(false);

    // Re-add and verify unmount cleanup removes flags
    document.body.append(panel, peek);
    await Promise.resolve();
    flushRaf();
    expect(document.documentElement.getAttribute('data-lg-panel-open')).toBe('true');

    act(() => {
      root!.unmount();
    });
    root = null;
    expect(document.documentElement.hasAttribute('data-lg-panel-open')).toBe(false);
    expect(document.documentElement.hasAttribute('data-lg-peek-open')).toBe(false);
  });
});
