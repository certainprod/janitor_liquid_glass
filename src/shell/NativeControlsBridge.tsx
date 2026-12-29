import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { GlassButton, GlassTabs } from '@/components/liquid-glass';
import { RangeSlider } from '@/components/liquid-glass/controls/RangeSlider';
import { Switch } from '@/components/liquid-glass/controls/Switch';
import { GlassSelect, type GlassSelectOption } from '@/components/liquid-glass/glass-select';
import {
  createSlotAfter,
  isInsideBridgeOverlay,
  isOptionActive,
  REPLACED_ATTR,
  REPLACED_SELECT_ATTR,
  REPLACED_SWITCH_ATTR,
  setNativeInputValue,
  setNativeSelectValue,
  SLOT_ATTR,
} from './bridge-utils';

const PANEL_SELECTOR = [
  '[class*="_panel_rum1c_"]',
  '[class*="_panel_"][class*="_docs_"]',
  '[class*="_dockedPanel_"]',
  '[class*="_popover_cmayf_"]',
  '[role="dialog"]:not([data-lg-overlay-root] *):not([data-glass-popup])',
].join(', ');

type SlotKind =
  | 'panel-tabs'
  | 'segmented'
  | 'select'
  | 'native-select'
  | 'slider'
  | 'aria-slider'
  | 'switch'
  | 'chat-button'
  | 'chat-button-full';

interface PortalTarget {
  id: string;
  kind: SlotKind;
  slot: HTMLDivElement;
  nativeRoot: HTMLElement;
  input?: HTMLInputElement;
  ariaSlider?: HTMLElement;
  select?: HTMLSelectElement;
  switchControl?: HTMLElement;
}

let nextSlotId = 1;

function readNumericAttr(el: Element, attr: string, fallback: number): number {
  const raw = el.getAttribute(attr);
  if (raw === null || raw.trim() === '') return fallback;
  const parsed = Number(raw);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function readAccessibleName(el: HTMLElement, fallback: string): string {
  const direct = el.getAttribute('aria-label')?.trim();
  if (direct) return direct;
  const labelledBy = el.getAttribute('aria-labelledby')?.trim();
  if (labelledBy) {
    const text = labelledBy
      .split(/\s+/)
      .map((id) => document.getElementById(id)?.textContent?.trim() ?? '')
      .filter(Boolean)
      .join(' ');
    if (text) return text;
  }
  return fallback;
}

function sameSelectOptions(a: GlassSelectOption[], b: GlassSelectOption[]): boolean {
  if (a.length !== b.length) return false;
  return a.every(
    (opt, i) =>
      opt.value === b[i]?.value &&
      opt.label === b[i]?.label &&
      Boolean(opt.disabled) === Boolean(b[i]?.disabled),
  );
}

/**
 * Bridges JanitorAI's Settings / Memory / Customize tabs (`_docsSectionTab_`)
 * and segmented controls (`Standard | Shorter`) to `GlassTabs`.
 */
function BridgedGlassTabs({
  nativeRoot,
  kind,
}: {
  nativeRoot: HTMLElement;
  kind: 'panel-tabs' | 'segmented';
}) {
  const readTabs = () => {
    const selector =
      kind === 'panel-tabs'
        ? 'button[class*="_docsSectionTab_"]'
        : ':scope > button, :scope > [role="radio"], :scope > [role="tab"], :scope > label';
    const buttons = Array.from(nativeRoot.querySelectorAll<HTMLElement>(selector)).filter(
      (b) => (b.textContent ?? '').trim().length > 0,
    );
    const options = buttons.map((b, i) => ({
      value: String(i),
      label: (b.textContent ?? '').trim(),
      el: b,
    }));
    const activeIdx =
      kind === 'panel-tabs'
        ? (() => {
            const pageIdx = buttons.findIndex((b) => b.getAttribute('aria-current') === 'page');
            if (pageIdx >= 0) return pageIdx;
            const currentIdx = buttons.findIndex((b) => b.getAttribute('aria-current') === 'true');
            if (currentIdx >= 0) return currentIdx;
            return buttons.findIndex((b) => isOptionActive(b, buttons));
          })()
        : buttons.findIndex((b) => isOptionActive(b, buttons));
    return {
      options,
      active: activeIdx >= 0 ? String(activeIdx) : options[0]?.value ?? '0',
    };
  };

  const [state, setState] = useState(readTabs);
  const canRender = state.options.length >= 2;

  useEffect(() => {
    if (canRender) {
      nativeRoot.setAttribute(REPLACED_ATTR, 'true');
    } else {
      nativeRoot.removeAttribute(REPLACED_ATTR);
    }
  }, [nativeRoot, canRender]);

  useEffect(() => {
    const sync = () => {
      const next = readTabs();
      setState((prev) =>
        prev.active === next.active &&
        prev.options.length === next.options.length &&
        prev.options.every(
          (o, i) =>
            o.value === next.options[i]?.value &&
            o.label === next.options[i]?.label &&
            o.el === next.options[i]?.el,
        )
          ? prev
          : next,
      );
    };
    sync();
    const mo = new MutationObserver(sync);
    mo.observe(nativeRoot, {
      attributes: true,
      subtree: true,
      childList: true,
      attributeFilter: [
        'class',
        'aria-selected',
        'aria-pressed',
        'aria-checked',
        'aria-current',
        'data-state',
        'data-active',
      ],
    });
    return () => mo.disconnect();
  }, [nativeRoot, kind]);

  if (!canRender) return null;

  const ariaLabel =
    kind === 'panel-tabs'
      ? readAccessibleName(nativeRoot, 'Panel sections')
      : readAccessibleName(nativeRoot, 'Options');

  return (
    <GlassTabs
      aria-label={ariaLabel}
      size="sm"
      clearLens
      value={state.active}
      onValueChange={(next) => {
        const target = state.options.find((o) => o.value === next);
        if (target) {
          setState((prev) => ({ ...prev, active: next }));
          target.el.click();
        }
      }}
      highlightClassName="bg-[#0a84ff] text-white"
      className={
        kind === 'segmented'
          ? 'w-full justify-between bg-white/[0.06] border border-white/12 [&>button]:flex-1 [&>button]:justify-center'
          : 'bg-white/[0.06] border border-white/12 !p-0.5 !gap-0.5 [&>button]:!h-6 [&>button]:!px-2.5 [&>button]:!text-[11px] [&>button]:!font-medium'
      }
      options={state.options.map((o) => ({ value: o.value, label: o.label }))}
    />
  );
}

/**
 * Bridges JanitorAI's react-select (`.custom-select__control`) to `GlassSelect`.
 * Discovers live options (including portaled menus on `document.body`) and only
 * hides the native container once usable options are available.
 */
function BridgedGlassSelect({ nativeRoot }: { nativeRoot: HTMLElement }) {
  const readCurrentValue = (): string => {
    const single = nativeRoot.querySelector<HTMLElement>('.custom-select__single-value');
    return (single?.textContent ?? '').trim();
  };

  const queryOptionNodes = (): HTMLElement[] => {
    const local = Array.from(nativeRoot.querySelectorAll<HTMLElement>('.custom-select__option'));
    if (local.length > 0) return local;
    const menus = Array.from(document.querySelectorAll<HTMLElement>('.custom-select__menu'));
    const lastMenu = menus[menus.length - 1];
    return lastMenu
      ? Array.from(lastMenu.querySelectorAll<HTMLElement>('.custom-select__option'))
      : [];
  };

  const hasOpenMenu = (): boolean =>
    Boolean(
      nativeRoot.querySelector('.custom-select__menu') ||
        document.querySelector('.custom-select__menu'),
    );

  const [value, setValue] = useState<string>(readCurrentValue);
  const [options, setOptions] = useState<GlassSelectOption[]>(() => {
    const initial = readCurrentValue();
    return initial ? [{ value: initial, label: initial }] : [];
  });

  useEffect(() => {
    if (options.length > 0) {
      nativeRoot.setAttribute(REPLACED_SELECT_ATTR, 'true');
    } else {
      nativeRoot.removeAttribute(REPLACED_SELECT_ATTR);
    }
  }, [nativeRoot, options.length]);

  useEffect(() => {
    let cancelled = false;

    const readOptionsFromDom = (): GlassSelectOption[] => {
      const nodes = queryOptionNodes();
      if (nodes.length === 0) return [];
      const seen = new Set<string>();
      const list: GlassSelectOption[] = [];
      for (const node of nodes) {
        const label = (node.textContent ?? '').trim();
        if (!label || seen.has(label)) continue;
        seen.add(label);
        list.push({
          value: label,
          label,
          disabled: node.getAttribute('aria-disabled') === 'true',
        });
      }
      return list;
    };

    const closeMenu = (control: HTMLElement) => {
      const input = nativeRoot.querySelector<HTMLElement>('input');
      input?.blur();
      if (hasOpenMenu()) {
        control.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true, button: 0 }));
      }
    };

    const discoverOptions = () => {
      const control = nativeRoot.querySelector<HTMLElement>('.custom-select__control');
      if (!control) return;
      const existing = readOptionsFromDom();
      if (existing.length > 0) {
        if (!cancelled) {
          setOptions((prev) => (sameSelectOptions(prev, existing) ? prev : existing));
        }
        return;
      }

      // Briefly open the native react-select to harvest live options.
      // Never dispatch Escape (it bubbles up and closes the entire Settings panel!).
      control.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true, button: 0 }));
      const finish = (attempt: number) => {
        if (cancelled) return;
        const found = readOptionsFromDom();
        if (found.length > 0) {
          setOptions((prev) => (sameSelectOptions(prev, found) ? prev : found));
          closeMenu(control);
          return;
        }
        if (attempt < 1) {
          requestAnimationFrame(() => finish(attempt + 1));
          return;
        }
        closeMenu(control);
      };
      requestAnimationFrame(() => finish(0));
    };

    const syncCurrent = () => {
      const next = readCurrentValue();
      if (next && !cancelled) {
        setValue((prev) => (prev === next ? prev : next));
        setOptions((prev) =>
          prev.some((o) => o.value === next) ? prev : [...prev, { value: next, label: next }],
        );
      }
    };

    discoverOptions();
    const mo = new MutationObserver(syncCurrent);
    mo.observe(nativeRoot, { childList: true, subtree: true, characterData: true });

    return () => {
      cancelled = true;
      mo.disconnect();
    };
  }, [nativeRoot]);

  const handleSelect = (next: string | null) => {
    if (!next || next === value) return;
    setValue(next);

    const control = nativeRoot.querySelector<HTMLElement>('.custom-select__control');
    if (!control) return;

    const clickMatchingOption = (): boolean => {
      const match = queryOptionNodes().find((n) => (n.textContent ?? '').trim() === next);
      if (!match) return false;
      match.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true, button: 0 }));
      match.click();
      return true;
    };

    if (clickMatchingOption()) return;

    control.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true, button: 0 }));
    const closeIfOpen = () => {
      nativeRoot.querySelector<HTMLElement>('input')?.blur();
      if (hasOpenMenu()) {
        control.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true, button: 0 }));
      }
    };
    requestAnimationFrame(() => {
      if (!nativeRoot.isConnected) return;
      if (clickMatchingOption()) return;
      requestAnimationFrame(() => {
        if (!nativeRoot.isConnected) return;
        if (!clickMatchingOption()) {
          closeIfOpen();
        }
      });
    });
  };

  if (options.length === 0) return null;

  return (
    <GlassSelect
      label=""
      placeholder={value || 'Select'}
      value={value}
      onValueChange={handleSelect}
      options={options}
      tempo="quick"
      className="!w-full"
    />
  );
}

/**
 * Bridges JanitorAI's native `<select>` elements (e.g. Font family in Customize)
 * to `GlassSelect`.
 */
function BridgedNativeSelect({ select }: { select: HTMLSelectElement }) {
  const readOptions = (): GlassSelectOption[] =>
    Array.from(select.options).map((opt) => ({
      value: opt.value,
      label: (opt.textContent ?? opt.value).trim(),
      disabled: opt.disabled,
    }));

  const [value, setValue] = useState<string>(() => select.value);
  const [options, setOptions] = useState<GlassSelectOption[]>(readOptions);

  useEffect(() => {
    if (options.length > 0) {
      select.setAttribute(REPLACED_ATTR, 'true');
    } else {
      select.removeAttribute(REPLACED_ATTR);
    }
  }, [select, options.length]);

  useEffect(() => {
    const sync = () => {
      const nextValue = select.value;
      const nextOptions = readOptions();
      setValue((prev) => (prev === nextValue ? prev : nextValue));
      setOptions((prev) => (sameSelectOptions(prev, nextOptions) ? prev : nextOptions));
    };
    select.addEventListener('change', sync);
    select.addEventListener('input', sync);
    const mo = new MutationObserver(sync);
    mo.observe(select, { childList: true, subtree: true, attributes: true });
    return () => {
      select.removeEventListener('change', sync);
      select.removeEventListener('input', sync);
      mo.disconnect();
    };
  }, [select]);

  if (options.length === 0) return null;

  return (
    <GlassSelect
      label=""
      placeholder={options.find((o) => o.value === value)?.label?.toString() || 'Select'}
      value={value}
      onValueChange={(next) => {
        if (next === null || next === value) return;
        setValue(next);
        setNativeSelectValue(select, next);
      }}
      options={options}
      tempo="quick"
      className="!w-full"
    />
  );
}

/**
 * Bridges JanitorAI's native `<input type="range">` sliders (Font size, Background
 * opacity/blur, Generation Settings: Temperature, Max tokens, Context size, etc.)
 * to `RangeSlider` from Liquid Glass UI with emphasized clear glass refraction.
 */
function BridgedRangeSlider({ input }: { input: HTMLInputElement }) {
  const readBounds = () => {
    const min = readNumericAttr(input, 'min', 0);
    const rawMax = readNumericAttr(input, 'max', 100);
    const max = rawMax > min ? rawMax : min + 100;
    const rawStepAttr = input.getAttribute('step');
    const parsedStep =
      rawStepAttr === null || rawStepAttr.trim() === '' || rawStepAttr === 'any'
        ? NaN
        : Number(rawStepAttr);
    const span = max - min;
    const step =
      Number.isFinite(parsedStep) && parsedStep > 0
        ? parsedStep
        : rawStepAttr === 'any' && span <= 2
          ? 0.05
          : 1;
    const rawVal = Number(input.value);
    const val = Number.isFinite(rawVal) ? rawVal : min;
    return { min, max, step, val, disabled: input.disabled };
  };

  const [state, setState] = useState(readBounds);

  useEffect(() => {
    const sync = () => {
      const next = readBounds();
      setState((prev) =>
        prev.min === next.min &&
        prev.max === next.max &&
        prev.step === next.step &&
        prev.val === next.val &&
        prev.disabled === next.disabled
          ? prev
          : next,
      );
    };
    input.addEventListener('input', sync);
    input.addEventListener('change', sync);

    const row = input.closest('[class*="_panelSlider_"]') ?? input.parentElement;
    const mo = row ? new MutationObserver(sync) : null;
    mo?.observe(row!, {
      attributes: true,
      subtree: true,
      attributeFilter: ['value', 'disabled', 'min', 'max', 'step'],
    });

    return () => {
      input.removeEventListener('input', sync);
      input.removeEventListener('change', sync);
      mo?.disconnect();
    };
  }, [input]);

  const ariaLabel = readAccessibleName(input, '');

  return (
    <div
      className={state.disabled ? 'w-full opacity-45 pointer-events-none' : 'w-full'}
      role={ariaLabel ? 'group' : undefined}
      aria-label={ariaLabel || undefined}
    >
      <RangeSlider
        label=""
        showValue={false}
        size="sm"
        theme="dark"
        color="#0A84FF"
        restFrost={1}
        refraction={56}
        dispersion={0.28}
        rimIntensity={0.85}
        pressSpeed={32}
        min={state.min}
        max={state.max}
        step={state.step}
        value={state.val}
        onChange={(next) => {
          if (state.disabled) return;
          setState((prev) => ({ ...prev, val: next }));
          setNativeInputValue(input, next);
        }}
      />
    </div>
  );
}

/**
 * Bridges discrete ARIA sliders (`[role="slider"]`, e.g. Chakra/Radix sliders in
 * Thinking level popovers or Generation Settings dialogs) to Liquid Glass `RangeSlider`.
 */
function BridgedAriaRangeSlider({ slider }: { slider: HTMLElement }) {
  const readState = () => {
    const min = readNumericAttr(slider, 'aria-valuemin', 0);
    const rawMax = readNumericAttr(slider, 'aria-valuemax', 100);
    const max = rawMax > min ? rawMax : min + 100;
    const span = max - min;
    const rawStepAttr = slider.getAttribute('data-step') ?? slider.getAttribute('step');
    const rawStep =
      rawStepAttr === null || rawStepAttr.trim() === '' ? NaN : Number(rawStepAttr);
    const step = Number.isFinite(rawStep) && rawStep > 0 ? rawStep : span <= 2 ? 0.05 : 1;
    const val = readNumericAttr(slider, 'aria-valuenow', min);
    const disabled =
      slider.getAttribute('aria-disabled') === 'true' || slider.hasAttribute('data-disabled');
    return { min, max, step, val, disabled };
  };

  const [state, setState] = useState(readState);

  useEffect(() => {
    const sync = () => {
      const next = readState();
      setState((prev) =>
        prev.min === next.min &&
        prev.max === next.max &&
        prev.step === next.step &&
        prev.val === next.val &&
        prev.disabled === next.disabled
          ? prev
          : next,
      );
    };
    const mo = new MutationObserver(sync);
    mo.observe(slider, {
      attributes: true,
      attributeFilter: [
        'aria-valuenow',
        'aria-valuemin',
        'aria-valuemax',
        'aria-disabled',
        'data-disabled',
        'data-step',
        'step',
      ],
    });
    return () => mo.disconnect();
  }, [slider]);

  const stepToTarget = (next: number) => {
    const { min, max, step, val: current } = readState();
    const diff = next - current;
    if (Math.abs(diff) < step * 0.5) return;
    if (next <= min) {
      slider.dispatchEvent(new KeyboardEvent('keydown', { key: 'Home', bubbles: true, cancelable: true }));
      return;
    }
    if (next >= max) {
      slider.dispatchEvent(new KeyboardEvent('keydown', { key: 'End', bubbles: true, cancelable: true }));
      return;
    }
    const steps = Math.min(40, Math.max(1, Math.round(Math.abs(diff) / step)));
    const key = diff > 0 ? 'ArrowRight' : 'ArrowLeft';
    for (let i = 0; i < steps; i++) {
      slider.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));
    }
  };

  const ariaLabel = readAccessibleName(slider, '');

  return (
    <div
      className={state.disabled ? 'w-full opacity-45 pointer-events-none' : 'w-full'}
      role={ariaLabel ? 'group' : undefined}
      aria-label={ariaLabel || undefined}
    >
      <RangeSlider
        label=""
        showValue={false}
        size="sm"
        theme="dark"
        color="#0A84FF"
        restFrost={1}
        refraction={56}
        dispersion={0.28}
        rimIntensity={0.85}
        pressSpeed={32}
        min={state.min}
        max={state.max}
        step={state.step}
        value={state.val}
        onChange={(next) => {
          if (state.disabled) return;
          setState((prev) => ({ ...prev, val: next }));
          stepToTarget(next);
        }}
      />
    </div>
  );
}

type ChatButtonTone = 'primary' | 'destructive' | 'secondary';

function classifyChatButton(btn: HTMLElement): { tone: ChatButtonTone; fullWidth: boolean } {
  const text = (btn.textContent ?? '').replace(/\s+/g, ' ').trim();
  const cls = typeof btn.className === 'string' ? btn.className : '';
  const inFooter = Boolean(btn.closest('[class*="_footer_"]'));

  const isDestructive =
    /danger|destructive|delete|remove|red/i.test(cls) ||
    /^(delete|clear|reset|remove|discard|удалить|сбросить|очистить)\b/i.test(text);

  const isPrimary =
    !isDestructive &&
    ((btn instanceof HTMLButtonElement && btn.type === 'submit') ||
      /_save|_primary|primary/i.test(cls) ||
      /^(save|apply|confirm|submit|create|generate|auto[- ]?summary|update|сохранить|применить|создать|обновить)\b/i.test(
        text,
      ) ||
      (inFooter && !/^(cancel|close|back|отмена|закрыть|назад)\b/i.test(text)));

  const tone: ChatButtonTone = isPrimary ? 'primary' : isDestructive ? 'destructive' : 'secondary';
  const fullWidth = inFooter && isPrimary;
  return { tone, fullWidth };
}

/**
 * Bridges labeled action buttons inside Chat Settings (`_panel_rum1c_`, `_panel_ _docs_`,
 * settings dialogs) to `GlassButton` from Liquid Glass UI.
 * Uses `material="tinted"` so buttons stay crisp over flat dark panels (per liquid-glass skill).
 */
function BridgedChatButton({
  nativeButton,
  fullWidth,
}: {
  nativeButton: HTMLElement;
  fullWidth: boolean;
}) {
  const readState = () => {
    const label = (nativeButton.textContent ?? '').replace(/\s+/g, ' ').trim();
    const disabled =
      nativeButton.hasAttribute('disabled') ||
      nativeButton.getAttribute('aria-disabled') === 'true';
    const { tone } = classifyChatButton(nativeButton);
    return { label, disabled, tone };
  };

  const [state, setState] = useState(readState);

  useEffect(() => {
    if (state.label) {
      nativeButton.setAttribute(REPLACED_ATTR, 'true');
    } else {
      nativeButton.removeAttribute(REPLACED_ATTR);
    }
  }, [nativeButton, state.label]);

  useEffect(() => {
    const sync = () => {
      const next = readState();
      setState((prev) =>
        prev.label === next.label && prev.disabled === next.disabled && prev.tone === next.tone
          ? prev
          : next,
      );
    };
    sync();
    const mo = new MutationObserver(sync);
    mo.observe(nativeButton, {
      childList: true,
      subtree: true,
      characterData: true,
      attributes: true,
      attributeFilter: ['disabled', 'aria-disabled', 'class'],
    });
    return () => mo.disconnect();
  }, [nativeButton]);

  if (!state.label) return null;

  const toneClass =
    state.tone === 'primary'
      ? 'bg-[#0a84ff] text-white'
      : state.tone === 'destructive'
        ? 'bg-[#ff453a]/85 text-white'
        : 'bg-white/[0.12] text-white';

  return (
    <GlassButton
      material="tinted"
      size="sm"
      disabled={state.disabled}
      className={`${fullWidth ? 'w-full justify-center' : ''} ${toneClass}`}
      onClick={() => {
        if (!state.disabled) nativeButton.click();
      }}
    >
      {state.label}
    </GlassButton>
  );
}

function isBridgeableChatButton(btn: HTMLButtonElement): boolean {
  if (
    btn.closest(`[${SLOT_ATTR}]`) ||
    btn.closest('[data-lg-overlay-root]') ||
    btn.closest('[data-lg-chat-settings-panel-slot]') ||
    btn.closest(`[${REPLACED_ATTR}]`) ||
    btn.closest(`[${REPLACED_SELECT_ATTR}]`) ||
    btn.closest(`[${REPLACED_SWITCH_ATTR}]`) ||
    btn.closest('[class*="_modal_4i2wy_"]') ||
    btn.closest('[class*="_card_13y95_"]') ||
    btn.closest('.image-input-dropzone, [class*="_dropzone_"]') ||
    btn.closest('.custom-select__control, .custom-select__menu') ||
    btn.closest('[role="tablist"], [role="radiogroup"], [role="menu"], [role="listbox"]')
  ) {
    return false;
  }

  if (
    btn.hasAttribute(REPLACED_ATTR) ||
    btn.hasAttribute(REPLACED_SWITCH_ATTR) ||
    btn.hasAttribute(REPLACED_SELECT_ATTR)
  ) {
    return false;
  }

  const role = btn.getAttribute('role');
  if (role === 'tab' || role === 'radio' || role === 'switch' || role === 'menuitem' || role === 'option') {
    return false;
  }

  if (
    btn.hasAttribute('aria-checked') ||
    btn.hasAttribute('aria-pressed') ||
    btn.hasAttribute('aria-expanded') ||
    btn.hasAttribute('aria-haspopup')
  ) {
    return false;
  }

  const cls = typeof btn.className === 'string' ? btn.className : '';
  if (
    /_docsSectionTab_|_docsInstructionButton_|_colorToggleButton_|_iconButton_|_genToggle|_menuItem_/i.test(
      cls,
    )
  ) {
    return false;
  }

  // Keep native multi-column settings list rows & color disclosure rows (label + value/swatch + chevron)
  // so BridgedChatButton never flattens their markup into a single pill text node.
  if (
    btn.querySelector(
      '[class*="_docsInstructionSummaryWrap_"], [class*="_docsInstructionChevron_"], [class*="_colorPreview_"], [class*="_toggleIcon_"]',
    )
  ) {
    return false;
  }

  if (btn.querySelector('input, select, textarea')) return false;

  const text = (btn.textContent ?? '').replace(/\s+/g, ' ').trim();
  if (text.length < 2) return false;

  return true;
}

function isSwitchOnByStyle(el: HTMLElement): boolean {
  const cls = typeof el.className === 'string' ? el.className : '';
  if (/(?:^|[_\s-])(?:checked|active|enabled|selected|on)(?:$|[_\s-]|[A-Z0-9])/i.test(cls)) {
    return true;
  }
  const probe =
    el.querySelector<HTMLElement>('[class*="track" i], [class*="switch" i], [class*="toggle" i]') ??
    el;
  const bg = getComputedStyle(probe).backgroundColor;
  const m = bg.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?\)/);
  if (m) {
    const r = Number(m[1]);
    const g = Number(m[2]);
    const b = Number(m[3]);
    const a = m[4] === undefined ? 1 : Number(m[4]);
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    // Active JanitorAI switches use vibrant purple/blue accent (high saturation & luminance)
    if (a > 0.3 && max > 110 && max - min > 30) {
      return true;
    }
  }
  return false;
}

/**
 * Bridges JanitorAI's toggle switches (`button[role="switch"]`, checkbox switches,
 * or custom CSS-module pill buttons) inside Settings / Memory / Customize to Liquid Glass UI's `Switch`.
 */
function BridgedSwitch({ control }: { control: HTMLElement }) {
  const readChecked = (): boolean => {
    if (control instanceof HTMLInputElement) return control.checked;
    if (
      control.getAttribute('aria-checked') === 'true' ||
      control.getAttribute('aria-pressed') === 'true' ||
      control.getAttribute('data-state') === 'checked' ||
      control.hasAttribute('data-checked')
    ) {
      return true;
    }
    if (
      control.getAttribute('aria-checked') === 'false' ||
      control.getAttribute('aria-pressed') === 'false' ||
      control.getAttribute('data-state') === 'unchecked'
    ) {
      return false;
    }
    const nested = control.querySelector<HTMLInputElement>('input[type="checkbox"]');
    if (nested) return nested.checked;
    return isSwitchOnByStyle(control);
  };

  const readDisabled = (): boolean => {
    if (control instanceof HTMLInputElement || control instanceof HTMLButtonElement) {
      return control.disabled;
    }
    return control.getAttribute('aria-disabled') === 'true';
  };

  const [state, setState] = useState(() => ({
    checked: readChecked(),
    disabled: readDisabled(),
  }));

  useEffect(() => {
    const sync = () => {
      const checked = readChecked();
      const disabled = readDisabled();
      setState((prev) =>
        prev.checked === checked && prev.disabled === disabled ? prev : { checked, disabled },
      );
    };
    control.addEventListener('change', sync);
    control.addEventListener('click', sync);
    const mo = new MutationObserver(sync);
    mo.observe(control, {
      attributes: true,
      subtree: !(control instanceof HTMLInputElement),
      attributeFilter: [
        'aria-checked',
        'aria-pressed',
        'data-state',
        'data-checked',
        'checked',
        'disabled',
        'aria-disabled',
        'class',
      ],
    });
    return () => {
      control.removeEventListener('change', sync);
      control.removeEventListener('click', sync);
      mo.disconnect();
    };
  }, [control]);

  return (
    <Switch
      label=""
      size="sm"
      theme="dark"
      color="#0A84FF"
      refraction={42}
      lensScale={1.65}
      checked={state.checked}
      disabled={state.disabled}
      onChange={(next) => {
        if (state.disabled || !control.isConnected || next === readChecked()) return;
        setState((prev) => ({ ...prev, checked: next }));
        control.click();
      }}
    />
  );
}

function isPillSwitchVisual(el: HTMLElement): boolean {
  if ((el.textContent ?? '').trim().length > 0) return false;
  if (el.querySelector('svg, img, input[type="range"], select')) return false;
  const rect = el.getBoundingClientRect();
  if (rect.width < 28 || rect.width > 72 || rect.height < 14 || rect.height > 36) return false;
  if (rect.width <= rect.height * 1.2) return false;
  const radius = parseFloat(getComputedStyle(el).borderTopLeftRadius) || 0;
  return radius >= rect.height * 0.35;
}

function findSegmentedContainers(panel: HTMLElement): HTMLElement[] {
  const found = new Set<HTMLElement>();

  panel.querySelectorAll<HTMLElement>('[role="radiogroup"]').forEach((rg) => {
    const items = rg.querySelectorAll(':scope > button, :scope > [role="radio"], :scope > label');
    if (items.length >= 2 && items.length <= 4) {
      found.add(rg);
    }
  });

  const candidates = Array.from(
    panel.querySelectorAll<HTMLElement>('button, [role="radio"], [role="tab"], label'),
  );
  for (const el of candidates) {
    if (el.closest(`[${SLOT_ATTR}]`)) continue;
    const text = (el.textContent ?? '').trim().toLowerCase();
    if (text !== 'standard') continue;
    const parent = el.parentElement;
    if (!parent) continue;
    const siblings = Array.from(parent.children).filter(
      (c): c is HTMLElement => c instanceof HTMLElement,
    );
    const hasShorter = siblings.some((s) => (s.textContent ?? '').trim().toLowerCase() === 'shorter');
    if (hasShorter && siblings.length >= 2 && siblings.length <= 4) {
      found.add(parent);
    }
  }

  return Array.from(found);
}

/**
 * Watches JanitorAI's Settings / Memory / Customize panel (`_panel_rum1c_`) and
 * mounts real `bilalgursen/liquid-glass` controls (`GlassSelect`, `GlassTabs`,
 * `RangeSlider`, `Switch`) via React Portals, bridged two-way to JanitorAI's native inputs.
 */
export function NativeControlsBridge() {
  const [targets, setTargets] = useState<PortalTarget[]>([]);

  useEffect(() => {
    const registry = new Map<HTMLElement, PortalTarget>();
    let rafId: number | null = null;

    const scan = () => {
      rafId = null;
      let changed = false;

      // Prune detached targets
      for (const [nativeRoot, entry] of Array.from(registry.entries())) {
        const switchDetached = Boolean(entry.switchControl && !entry.switchControl.isConnected);
        if (!nativeRoot.isConnected || !entry.slot.isConnected || switchDetached) {
          nativeRoot.removeAttribute(REPLACED_ATTR);
          nativeRoot.removeAttribute(REPLACED_SELECT_ATTR);
          nativeRoot.removeAttribute(REPLACED_SWITCH_ATTR);
          if (entry.switchControl && entry.switchControl !== nativeRoot) {
            entry.switchControl.removeAttribute(REPLACED_SWITCH_ATTR);
          }
          entry.slot.remove();
          registry.delete(nativeRoot);
          changed = true;
        }
      }

      const panels = document.querySelectorAll<HTMLElement>(PANEL_SELECTOR);
      panels.forEach((panel) => {
        if (panel.closest('[data-lg-overlay-root], [data-glass-popup]')) return;
        // 1. Top tabs: Settings | Memory | Customize | Glass
        const firstTab = panel.querySelector<HTMLElement>('button[class*="_docsSectionTab_"]');
        const tabBar = firstTab?.parentElement;
        if (
          tabBar &&
          !tabBar.closest(`[${SLOT_ATTR}]`) &&
          !tabBar.hasAttribute('data-lg-chat-settings-tab-slot') &&
          !registry.has(tabBar)
        ) {
          const labeledTabs = Array.from(
            tabBar.querySelectorAll<HTMLElement>('button[class*="_docsSectionTab_"]'),
          ).filter((b) => (b.textContent ?? '').trim().length > 0);
          if (labeledTabs.length >= 2) {
            tabBar.setAttribute(REPLACED_ATTR, 'true');
            const slot = createSlotAfter(tabBar, 'panel-tabs');
            registry.set(tabBar, {
              id: `lg-slot-${nextSlotId++}`,
              kind: 'panel-tabs',
              slot,
              nativeRoot: tabBar,
            });
            changed = true;
          }
        }

        // 2. Segmented controls (Response length: Standard | Shorter)
        for (const seg of findSegmentedContainers(panel)) {
          if (
            seg.closest(`[${SLOT_ATTR}]`) ||
            seg.closest('[data-lg-chat-settings-panel-slot]') ||
            registry.has(seg)
          ) {
            continue;
          }
          const labeled = Array.from(
            seg.querySelectorAll<HTMLElement>(
              ':scope > button, :scope > [role="radio"], :scope > [role="tab"], :scope > label',
            ),
          ).filter((b) => (b.textContent ?? '').trim().length > 0);
          if (labeled.length < 2) continue;
          seg.setAttribute(REPLACED_ATTR, 'true');
          const slot = createSlotAfter(seg, 'segmented');
          registry.set(seg, {
            id: `lg-slot-${nextSlotId++}`,
            kind: 'segmented',
            slot,
            nativeRoot: seg,
          });
          changed = true;
        }

        // 3. React-Select dropdowns (Provider, etc.) — gated inside BridgedGlassSelect
        panel.querySelectorAll<HTMLElement>('.custom-select__control').forEach((control) => {
          if (control.closest(`[${SLOT_ATTR}]`)) return;
          const container =
            control.closest<HTMLElement>('.custom-select__container') ?? control.parentElement;
          if (!container || registry.has(container)) return;
          const slot = createSlotAfter(container, 'select', { glassSkip: true });
          registry.set(container, {
            id: `lg-slot-${nextSlotId++}`,
            kind: 'select',
            slot,
            nativeRoot: container,
          });
          changed = true;
        });

        // 3b. Native <select> dropdowns (Font family in Customize, etc.)
        panel.querySelectorAll<HTMLSelectElement>('select').forEach((select) => {
          if (select.closest(`[${SLOT_ATTR}]`) || registry.has(select)) return;
          if (select.options.length === 0) return;
          select.setAttribute(REPLACED_ATTR, 'true');
          const slot = createSlotAfter(select, 'native-select', { glassSkip: true });
          registry.set(select, {
            id: `lg-slot-${nextSlotId++}`,
            kind: 'native-select',
            slot,
            nativeRoot: select,
            select,
          });
          changed = true;
        });

        // 4. Range sliders (Font size, Background opacity/blur, Generation Settings:
        //    Temperature, Max tokens, Context size, Repetition penalty, etc.)
        panel
          .querySelectorAll<HTMLInputElement>('input[type="range"]')
          .forEach((input) => {
            if (
              input.closest(`[${SLOT_ATTR}]`) ||
              input.closest('[data-lg-overlay-root]') ||
              input.closest('[data-lg-chat-settings-panel-slot]')
            ) {
              return;
            }
            const track =
              input.closest<HTMLElement>('[class*="_panelSliderTrack_"]') ?? input;
            if (!track || registry.has(track)) return;
            track.setAttribute(REPLACED_ATTR, 'true');
            const slot = createSlotAfter(track, 'slider');
            registry.set(track, {
              id: `lg-slot-${nextSlotId++}`,
              kind: 'slider',
              slot,
              nativeRoot: track,
              input,
            });
            changed = true;
          });

        // 4b. Discrete ARIA sliders ([role="slider"], e.g. Thinking level popover / Chakra sliders)
        panel.querySelectorAll<HTMLElement>('[role="slider"]').forEach((slider) => {
          if (
            slider.closest(`[${SLOT_ATTR}]`) ||
            slider.closest('[data-lg-overlay-root]') ||
            slider.closest('[data-lg-chat-settings-panel-slot]') ||
            slider.closest(`[${REPLACED_ATTR}]`)
          ) {
            return;
          }
          const min = Number(slider.getAttribute('aria-valuemin'));
          const max = Number(slider.getAttribute('aria-valuemax'));
          if (!Number.isFinite(min) || !Number.isFinite(max) || max <= min) return;

          const container = slider.closest<HTMLElement>(
            '.chakra-slider, [data-orientation="horizontal"], [class*="sliderTrack" i]',
          );
          const anchor =
            container &&
            !container.querySelector('input[type="range"], label, p, h1, h2, h3, h4, button, a, [role="button"]') &&
            (container.textContent ?? '').trim().length === 0
              ? container
              : slider;

          if (registry.has(anchor)) return;
          anchor.setAttribute(REPLACED_ATTR, 'true');
          const slot = createSlotAfter(anchor, 'slider');
          registry.set(anchor, {
            id: `lg-slot-${nextSlotId++}`,
            kind: 'aria-slider',
            slot,
            nativeRoot: anchor,
            ariaSlider: slider,
          });
          changed = true;
        });

        // 5. Toggle switches (Customize Options/Themes, Memory toggles, Prefill toggle)
        const switchPairs: Array<{ anchor: HTMLElement; control: HTMLElement }> = [];
        const seenAnchors = new Set<HTMLElement>();

        const addSwitch = (anchor: HTMLElement, control: HTMLElement) => {
          if (
            anchor.closest(`[${SLOT_ATTR}]`) ||
            anchor.closest('[data-lg-chat-settings-panel-slot]') ||
            seenAnchors.has(anchor) ||
            registry.has(anchor)
          ) {
            return;
          }
          seenAnchors.add(anchor);
          switchPairs.push({ anchor, control });
        };

        // 5a. Standard ARIA switches/checkboxes
        panel
          .querySelectorAll<HTMLElement>(
            'button[role="switch"], [role="switch"], button[aria-checked], button[aria-pressed]',
          )
          .forEach((el) => {
            if (el.closest(`[${SLOT_ATTR}]`)) return;
            if ((el.textContent ?? '').trim().length > 0 || el.querySelector('svg')) return;
            addSwitch(el, el);
          });

        // 5b. Checkbox-backed switches (including Chakra/Radix <label><input/><span/></label>)
        //     Do NOT convert plain checkboxes without switch/toggle wrapper or pill visual.
        panel.querySelectorAll<HTMLInputElement>('input[type="checkbox"]').forEach((cb) => {
          if (cb.closest(`[${SLOT_ATTR}]`)) return;
          if (cb.closest('[role="switch"]')) return;
          const switchWrapper = cb.closest<HTMLElement>('[class*="switch" i], [class*="toggle" i]');
          if (switchWrapper && (switchWrapper.textContent ?? '').trim().length === 0) {
            addSwitch(switchWrapper, cb);
            return;
          }
          const sibling = cb.nextElementSibling;
          if (sibling instanceof HTMLElement && isPillSwitchVisual(sibling)) {
            cb.setAttribute(REPLACED_SWITCH_ATTR, 'true');
            addSwitch(sibling, cb);
            return;
          }
          const emptyLabel = cb.closest<HTMLElement>('label');
          if (
            emptyLabel &&
            (emptyLabel.textContent ?? '').trim().length === 0 &&
            (switchWrapper !== null || isPillSwitchVisual(emptyLabel))
          ) {
            addSwitch(emptyLabel, cb);
          }
        });

        // 5c. Custom CSS-module pill switches without role="switch" or <input type="checkbox">
        panel
          .querySelectorAll<HTMLElement>(
            'button, [tabindex="0"], [class*="switch" i], [class*="toggle" i]',
          )
          .forEach((el) => {
            if (el.closest(`[${SLOT_ATTR}]`)) return;
            if (el.hasAttribute(REPLACED_ATTR) || el.hasAttribute(REPLACED_SWITCH_ATTR)) return;
            if (el.querySelector('input[type="checkbox"]')) return;
            if (!isPillSwitchVisual(el)) return;
            addSwitch(el, el);
          });

        for (const { anchor, control } of switchPairs) {
          anchor.setAttribute(REPLACED_SWITCH_ATTR, 'true');
          const slot = createSlotAfter(anchor, 'switch');
          registry.set(anchor, {
            id: `lg-slot-${nextSlotId++}`,
            kind: 'switch',
            slot,
            nativeRoot: anchor,
            switchControl: control,
          });
          changed = true;
        }

        // 6. Action buttons (Save Settings footer CTA, Reset, Clear, Auto-Summary, etc.) -> GlassButton
        panel.querySelectorAll<HTMLButtonElement>('button').forEach((btn) => {
          if (registry.has(btn) || !isBridgeableChatButton(btn)) return;
          const { fullWidth } = classifyChatButton(btn);
          const kind: SlotKind = fullWidth ? 'chat-button-full' : 'chat-button';
          btn.setAttribute(REPLACED_ATTR, 'true');
          const slot = createSlotAfter(btn, kind);
          registry.set(btn, {
            id: `lg-slot-${nextSlotId++}`,
            kind,
            slot,
            nativeRoot: btn,
          });
          changed = true;
        });
      });

      if (changed) {
        setTargets(Array.from(registry.values()));
      }
    };

    const scheduleScan = (mutations?: MutationRecord[]) => {
      if (mutations && mutations.length > 0) {
        let relevant = false;
        for (const m of mutations) {
          if (isInsideBridgeOverlay(m.target)) continue;
          if (m.removedNodes.length > 0 && registry.size > 0) {
            for (const node of m.removedNodes) {
              if (!(node instanceof Element)) continue;
              if (
                node.matches(PANEL_SELECTOR) ||
                node.querySelector(PANEL_SELECTOR) !== null ||
                node.hasAttribute(REPLACED_ATTR) ||
                node.hasAttribute(REPLACED_SELECT_ATTR) ||
                node.hasAttribute(REPLACED_SWITCH_ATTR) ||
                node.querySelector(`[${REPLACED_ATTR}], [${REPLACED_SELECT_ATTR}], [${REPLACED_SWITCH_ATTR}]`) !== null
              ) {
                relevant = true;
                break;
              }
            }
            if (relevant) break;
          }
          if (
            m.target instanceof Element &&
            (m.target.matches(PANEL_SELECTOR) || m.target.closest(PANEL_SELECTOR) !== null)
          ) {
            relevant = true;
            break;
          }
          for (const node of m.addedNodes) {
            if (
              node instanceof HTMLElement &&
              (node.matches(PANEL_SELECTOR) || node.querySelector(PANEL_SELECTOR) !== null)
            ) {
              relevant = true;
              break;
            }
          }
          if (relevant) break;
        }
        if (!relevant) return;
      }
      if (rafId !== null) return;
      rafId = requestAnimationFrame(scan);
    };

    scan();
    const mo = new MutationObserver(scheduleScan);
    mo.observe(document.body, { childList: true, subtree: true });

    return () => {
      if (rafId !== null) cancelAnimationFrame(rafId);
      mo.disconnect();
      for (const [nativeRoot, entry] of registry.entries()) {
        nativeRoot.removeAttribute(REPLACED_ATTR);
        nativeRoot.removeAttribute(REPLACED_SELECT_ATTR);
        nativeRoot.removeAttribute(REPLACED_SWITCH_ATTR);
        if (entry.switchControl && entry.switchControl !== nativeRoot) {
          entry.switchControl.removeAttribute(REPLACED_SWITCH_ATTR);
        }
        entry.slot.remove();
      }
      registry.clear();
    };
  }, []);

  return (
    <>
      {targets.map((target) => {
        if (!target.slot.isConnected) return null;
        if (target.kind === 'panel-tabs' || target.kind === 'segmented') {
          return createPortal(
            <BridgedGlassTabs key={target.id} nativeRoot={target.nativeRoot} kind={target.kind} />,
            target.slot,
            target.id,
          );
        }
        if (target.kind === 'select') {
          return createPortal(
            <BridgedGlassSelect key={target.id} nativeRoot={target.nativeRoot} />,
            target.slot,
            target.id,
          );
        }
        if (target.kind === 'native-select' && target.select) {
          return createPortal(
            <BridgedNativeSelect key={target.id} select={target.select} />,
            target.slot,
            target.id,
          );
        }
        if (target.kind === 'slider' && target.input) {
          return createPortal(
            <BridgedRangeSlider key={target.id} input={target.input} />,
            target.slot,
            target.id,
          );
        }
        if (target.kind === 'aria-slider' && target.ariaSlider) {
          return createPortal(
            <BridgedAriaRangeSlider key={target.id} slider={target.ariaSlider} />,
            target.slot,
            target.id,
          );
        }
        if (target.kind === 'switch' && target.switchControl) {
          return createPortal(
            <BridgedSwitch key={target.id} control={target.switchControl} />,
            target.slot,
            target.id,
          );
        }
        if (target.kind === 'chat-button' || target.kind === 'chat-button-full') {
          return createPortal(
            <BridgedChatButton
              key={target.id}
              nativeButton={target.nativeRoot}
              fullWidth={target.kind === 'chat-button-full'}
            />,
            target.slot,
            target.id,
          );
        }
        return null;
      })}
    </>
  );
}
