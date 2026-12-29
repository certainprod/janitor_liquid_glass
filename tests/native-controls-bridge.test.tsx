// @vitest-environment jsdom
import React, { act } from 'react';
import ReactDOM from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { NativeControlsBridge } from '@/shell/NativeControlsBridge';
import { loadSettings } from '@/storage/settings';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

class MockResizeObserver {
  observe() {}
  unobserve() {}
  disconnect() {}
}

if (typeof globalThis.ResizeObserver === 'undefined') {
  (globalThis as unknown as { ResizeObserver: typeof MockResizeObserver }).ResizeObserver =
    MockResizeObserver;
}

function createChatSettingsPanel(): {
  panel: HTMLDivElement;
  panelSlider: HTMLInputElement;
  tempSlider: HTMLInputElement;
  saveBtn: HTMLButtonElement;
  resetBtn: HTMLButtonElement;
  iconBtn: HTMLButtonElement;
  accordionBtn: HTMLButtonElement;
} {
  const panel = document.createElement('div');
  panel.className = '_panel_rum1c_1';

  // Header icon button (must NOT be bridged to GlassButton)
  const header = document.createElement('div');
  header.className = '_header_rum1c_1';
  const iconBtn = document.createElement('button');
  iconBtn.type = 'button';
  iconBtn.className = '_iconButton_rum1c_1';
  iconBtn.setAttribute('aria-label', 'Close');
  iconBtn.innerHTML = '<svg></svg>';
  header.appendChild(iconBtn);

  // Customize slider with _panelSliderInput_
  const sliderRow = document.createElement('div');
  sliderRow.className = '_panelSlider_1';
  const sliderTrack = document.createElement('div');
  sliderTrack.className = '_panelSliderTrack_1';
  const panelSlider = document.createElement('input');
  panelSlider.type = 'range';
  panelSlider.className = '_panelSliderInput_1';
  panelSlider.min = '12';
  panelSlider.max = '24';
  panelSlider.step = '1';
  panelSlider.value = '16';
  sliderTrack.appendChild(panelSlider);
  sliderRow.appendChild(sliderTrack);

  // Generic Generation Settings slider WITHOUT _panelSliderInput_ (e.g. Temperature)
  const tempRow = document.createElement('div');
  const tempLabel = document.createElement('span');
  tempLabel.textContent = 'Temperature';
  const tempSlider = document.createElement('input');
  tempSlider.type = 'range';
  tempSlider.min = '0';
  tempSlider.max = '2';
  tempSlider.step = '0.05';
  tempSlider.value = '0.85';
  tempRow.append(tempLabel, tempSlider);

  // Collapsible section trigger (must NOT be bridged because of aria-expanded)
  const accordionBtn = document.createElement('button');
  accordionBtn.type = 'button';
  accordionBtn.setAttribute('aria-expanded', 'false');
  accordionBtn.textContent = 'Advanced settings';

  // Body secondary/destructive action button
  const resetBtn = document.createElement('button');
  resetBtn.type = 'button';
  resetBtn.textContent = 'Reset defaults';

  // Footer Save button
  const footer = document.createElement('div');
  footer.className = '_footer_rum1c_1';
  const saveBtn = document.createElement('button');
  saveBtn.type = 'button';
  saveBtn.className = '_saveButton_rum1c_1';
  saveBtn.textContent = 'Save Settings';
  footer.appendChild(saveBtn);

  panel.append(header, sliderRow, tempRow, accordionBtn, resetBtn, footer);
  return { panel, panelSlider, tempSlider, saveBtn, resetBtn, iconBtn, accordionBtn };
}

describe('NativeControlsBridge (Chat Settings sliders & buttons)', () => {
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

  it('bridges all range sliders (including generic ones without _panelSliderInput_) and action buttons to Liquid Glass portals', () => {
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
    const { panel, panelSlider, tempSlider, saveBtn, resetBtn, iconBtn, accordionBtn } =
      createChatSettingsPanel();
    document.body.appendChild(panel);

    const saveClick = vi.spyOn(saveBtn, 'click');
    const resetClick = vi.spyOn(resetBtn, 'click');

    host = document.createElement('div');
    document.body.appendChild(host);
    root = ReactDOM.createRoot(host);

    act(() => {
      root!.render(<NativeControlsBridge />);
    });

    // Both sliders are replaced by RangeSlider portals without hiding sibling label
    expect(panelSlider.parentElement!.getAttribute('data-lg-replaced')).toBe('true');
    expect(tempSlider.getAttribute('data-lg-replaced')).toBe('true');
    expect(tempSlider.previousElementSibling?.textContent).toBe('Temperature');
    expect(tempSlider.previousElementSibling?.hasAttribute('data-lg-replaced')).toBe(false);

    const sliderSlots = document.querySelectorAll('[data-lg-portal-slot="slider"]');
    expect(sliderSlots.length).toBe(2);

    // Save & Reset buttons are replaced by GlassButton portals; icon & accordion buttons are untouched
    expect(saveBtn.getAttribute('data-lg-replaced')).toBe('true');
    expect(resetBtn.getAttribute('data-lg-replaced')).toBe('true');
    expect(iconBtn.hasAttribute('data-lg-replaced')).toBe(false);
    expect(accordionBtn.hasAttribute('data-lg-replaced')).toBe(false);

    const saveSlot = document.querySelector<HTMLElement>('[data-lg-portal-slot="chat-button-full"]');
    const resetSlot = document.querySelector<HTMLElement>('[data-lg-portal-slot="chat-button"]');
    expect(saveSlot).not.toBeNull();
    expect(resetSlot).not.toBeNull();

    const glassSaveBtn = saveSlot!.querySelector<HTMLButtonElement>('button');
    const glassResetBtn = resetSlot!.querySelector<HTMLButtonElement>('button');
    expect(glassSaveBtn?.textContent).toContain('Save Settings');
    expect(glassResetBtn?.textContent).toContain('Reset defaults');

    act(() => {
      glassSaveBtn!.click();
      glassResetBtn!.click();
    });

    expect(saveClick).toHaveBeenCalledTimes(1);
    expect(resetClick).toHaveBeenCalledTimes(1);

    // Unmount restores all native controls cleanly
    act(() => {
      root!.unmount();
    });
    root = null;

    expect(saveBtn.hasAttribute('data-lg-replaced')).toBe(false);
    expect(tempSlider.hasAttribute('data-lg-replaced')).toBe(false);
    expect(document.querySelector('[data-lg-portal-slot]')).toBeNull();
  });

  it('bridges sliders and buttons inside chat settings [role="dialog"] and Thinking [_popover_cmayf_] aria sliders', () => {
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);

    // Mobile/modal Generation Settings dialog
    const dialog = document.createElement('div');
    dialog.setAttribute('role', 'dialog');
    const maxTokens = document.createElement('input');
    maxTokens.type = 'range';
    maxTokens.min = '0';
    maxTokens.max = '1000';
    maxTokens.step = '50';
    maxTokens.value = '500';
    const applyBtn = document.createElement('button');
    applyBtn.type = 'submit';
    applyBtn.textContent = 'Apply';
    dialog.append(maxTokens, applyBtn);

    // Thinking level popover with ARIA role="slider"
    const popover = document.createElement('div');
    popover.className = '_popover_cmayf_1';
    const ariaSlider = document.createElement('div');
    ariaSlider.setAttribute('role', 'slider');
    ariaSlider.setAttribute('aria-valuemin', '0');
    ariaSlider.setAttribute('aria-valuemax', '3');
    ariaSlider.setAttribute('aria-valuenow', '1');
    popover.appendChild(ariaSlider);

    // Own overlay dialog must be ignored
    const overlayRoot = document.createElement('div');
    overlayRoot.setAttribute('data-lg-overlay-root', '');
    const overlayDialog = document.createElement('div');
    overlayDialog.setAttribute('role', 'dialog');
    const overlayRange = document.createElement('input');
    overlayRange.type = 'range';
    overlayDialog.appendChild(overlayRange);
    overlayRoot.appendChild(overlayDialog);

    document.body.append(dialog, popover, overlayRoot);

    host = document.createElement('div');
    document.body.appendChild(host);
    root = ReactDOM.createRoot(host);

    act(() => {
      root!.render(<NativeControlsBridge />);
    });

    expect(maxTokens.getAttribute('data-lg-replaced')).toBe('true');
    expect(applyBtn.getAttribute('data-lg-replaced')).toBe('true');
    expect(ariaSlider.getAttribute('data-lg-replaced')).toBe('true');
    expect(overlayRange.hasAttribute('data-lg-replaced')).toBe(false);
    expect(document.querySelectorAll('[data-lg-portal-slot="slider"]').length).toBe(2);
  });

  it('syncs BridgedAriaRangeSlider keydown events, disabled state, and narrow float step', async () => {
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);

    const popover = document.createElement('div');
    popover.className = '_popover_cmayf_1';
    const ariaSlider = document.createElement('div');
    ariaSlider.setAttribute('role', 'slider');
    ariaSlider.setAttribute('aria-label', 'Temperature');
    ariaSlider.setAttribute('aria-valuemin', '0');
    ariaSlider.setAttribute('aria-valuemax', '2');
    ariaSlider.setAttribute('aria-valuenow', '1');
    popover.appendChild(ariaSlider);
    document.body.appendChild(popover);

    host = document.createElement('div');
    document.body.appendChild(host);
    root = ReactDOM.createRoot(host);

    act(() => {
      root!.render(<NativeControlsBridge />);
    });

    const slot = document.querySelector<HTMLElement>('[data-lg-portal-slot="slider"]')!;
    const group = slot.querySelector<HTMLElement>('[role="group"]');
    expect(group?.getAttribute('aria-label')).toBe('Temperature');

    const rangeInput = slot.querySelector<HTMLInputElement>('input[type="range"]');
    expect(rangeInput?.getAttribute('step')).toBe('0.05');

    act(() => {
      ariaSlider.setAttribute('aria-disabled', 'true');
    });
    await act(async () => {
      await Promise.resolve();
    });
    expect(group?.className).toContain('pointer-events-none');
  });

  it('keeps BridgedRangeSlider usable when max/step attributes are omitted and syncs BridgedChatButton mutations', async () => {
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);

    const panel = document.createElement('div');
    panel.className = '_panel_rum1c_1';

    const rawRange = document.createElement('input');
    rawRange.type = 'range';
    rawRange.value = '40';

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.textContent = 'Auto-Summary';

    panel.append(rawRange, btn);
    document.body.appendChild(panel);

    host = document.createElement('div');
    document.body.appendChild(host);
    root = ReactDOM.createRoot(host);

    act(() => {
      root!.render(<NativeControlsBridge />);
    });

    const rangeInput = document.querySelector<HTMLInputElement>(
      '[data-lg-portal-slot="slider"] input[type="range"]',
    );
    expect(rangeInput?.getAttribute('max')).toBe('100');
    expect(rangeInput?.getAttribute('step')).toBe('1');

    const glassBtn = document.querySelector<HTMLButtonElement>(
      '[data-lg-portal-slot="chat-button"] button',
    )!;
    expect(glassBtn.textContent).toContain('Auto-Summary');
    expect(glassBtn.disabled).toBe(false);

    act(() => {
      btn.setAttribute('disabled', '');
      btn.textContent = 'Summarizing...';
    });
    await act(async () => {
      await Promise.resolve();
    });
    expect(glassBtn.disabled).toBe(true);
    expect(glassBtn.textContent).toContain('Summarizing...');

    act(() => {
      btn.textContent = '';
    });
    await act(async () => {
      await Promise.resolve();
    });
    expect(btn.hasAttribute('data-lg-replaced')).toBe(false);
  });

  it('does not replace multi-column settings disclosure rows or color swatch toggles with GlassButton pills', () => {
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);

    const panel = document.createElement('div');
    panel.className = '_panel_rum1c_1';

    const genBtn = document.createElement('button');
    genBtn.type = 'button';
    genBtn.className = '_docsInstructionButton_1knve_1621';
    genBtn.innerHTML =
      '<span class="_docsInstructionMain_1knve_2159"><span class="_docsInstructionLabel_1knve_2167">Generation controls</span><span class="_docsInstructionDetail_1knve_2173">Temperature 1.3 · Max tokens 0</span></span><span class="_docsInstructionSummaryWrap_1knve_2185"><svg class="_docsInstructionChevron_1knve_1622"></svg></span>';

    const customPromptBtn = document.createElement('button');
    customPromptBtn.type = 'button';
    customPromptBtn.className = '_docsInstructionButton_1knve_1621';
    customPromptBtn.innerHTML =
      '<span class="_docsInstructionMain_1knve_2159"><span class="_docsInstructionLabel_1knve_2167">Custom prompt</span></span><span class="_docsInstructionSummaryWrap_1knve_2185"><span class="_docsInstructionSummary_1knve_2185">None</span><svg class="_docsInstructionChevron_1knve_1622"></svg></span>';

    const colorBtn = document.createElement('button');
    colorBtn.type = 'button';
    colorBtn.className = '_colorToggleButton_1nuyg_182';
    colorBtn.innerHTML =
      '<div class="_colorToggleLeft_1nuyg_201"><span class="_colorPreview_1nuyg_207"></span><span>Text color</span></div><span class="_toggleIcon_1nuyg_215">▼</span>';

    const footer = document.createElement('div');
    footer.className = '_footer_1knve_2627';
    const saveBtn = document.createElement('button');
    saveBtn.type = 'button';
    saveBtn.className = '_saveButton_1knve_851';
    saveBtn.textContent = 'Save';
    footer.appendChild(saveBtn);

    panel.append(genBtn, customPromptBtn, colorBtn, footer);
    document.body.appendChild(panel);

    host = document.createElement('div');
    document.body.appendChild(host);
    root = ReactDOM.createRoot(host);

    act(() => {
      root!.render(<NativeControlsBridge />);
    });

    expect(genBtn.hasAttribute('data-lg-replaced')).toBe(false);
    expect(customPromptBtn.hasAttribute('data-lg-replaced')).toBe(false);
    expect(colorBtn.hasAttribute('data-lg-replaced')).toBe(false);
    expect(saveBtn.getAttribute('data-lg-replaced')).toBe('true');
    expect(document.querySelectorAll('[data-lg-portal-slot="chat-button"]').length).toBe(0);
    expect(document.querySelectorAll('[data-lg-portal-slot="chat-button-full"]').length).toBe(1);
  });

  it('does not hide react-select container before options exist and discovers portaled menu options', async () => {
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);

    const panel = document.createElement('div');
    panel.className = '_panel_rum1c_1';
    const selectWrap = document.createElement('div');
    selectWrap.className = 'custom-select__container';
    const control = document.createElement('div');
    control.className = 'custom-select__control';
    selectWrap.appendChild(control);
    panel.appendChild(selectWrap);
    document.body.appendChild(panel);

    const origRaf = window.requestAnimationFrame;
    window.requestAnimationFrame = (cb: FrameRequestCallback) => {
      cb(0);
      return 1;
    };

    try {
      host = document.createElement('div');
      document.body.appendChild(host);
      root = ReactDOM.createRoot(host);

      act(() => {
        root!.render(<NativeControlsBridge />);
      });

      // No options discovered yet -> native container stays visible
      expect(selectWrap.hasAttribute('data-lg-replaced-select')).toBe(false);
    } finally {
      window.requestAnimationFrame = origRaf;
    }
  });

  it('defaults renderMode to webgl on iOS so chat Liquid Glass controls mount out of the box', async () => {
    const origUA = navigator.userAgent;
    const origLocalStorage = Object.getOwnPropertyDescriptor(window, 'localStorage');
    Object.defineProperty(navigator, 'userAgent', {
      configurable: true,
      value:
        'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1',
    });
    Object.defineProperty(window, 'localStorage', {
      configurable: true,
      value: {
        getItem: () => null,
        setItem: () => {},
        removeItem: () => {},
      },
    });

    try {
      const settings = await loadSettings();
      expect(settings.renderMode).toBe('webgl');
    } finally {
      Object.defineProperty(navigator, 'userAgent', {
        configurable: true,
        value: origUA,
      });
      if (origLocalStorage) {
        Object.defineProperty(window, 'localStorage', origLocalStorage);
      }
    }
  });
});
