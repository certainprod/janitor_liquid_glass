import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { GlassTabs } from '@/components/liquid-glass';
import { RangeSlider } from '@/components/liquid-glass/controls/RangeSlider';
import { Switch } from '@/components/liquid-glass/controls/Switch';
import { GlassSelect, type GlassSelectOption } from '@/components/liquid-glass/glass-select';

const PANEL_SELECTOR = '[class*="_panel_rum1c_"], [class*="_panel_"][class*="_docs_"]';
const SLOT_ATTR = 'data-lg-portal-slot';
const REPLACED_ATTR = 'data-lg-replaced';
const REPLACED_SELECT_ATTR = 'data-lg-replaced-select';
const REPLACED_SWITCH_ATTR = 'data-lg-replaced-switch';

type SlotKind = 'panel-tabs' | 'segmented' | 'select' | 'native-select' | 'slider' | 'switch';

interface PortalTarget {
  id: string;
  kind: SlotKind;
  slot: HTMLDivElement;
  nativeRoot: HTMLElement;
  input?: HTMLInputElement;
  select?: HTMLSelectElement;
  switchControl?: HTMLElement;
}

let nextSlotId = 1;

function createSlotAfter(anchor: HTMLElement, kind: SlotKind): HTMLDivElement {
  let next = anchor.nextElementSibling;
  while (next instanceof HTMLDivElement && next.getAttribute(SLOT_ATTR) === kind) {
    const stale = next;
    next = next.nextElementSibling;
    stale.remove();
  }
  const slot = document.createElement('div');
  slot.setAttribute(SLOT_ATTR, kind);
  if (kind === 'select' || kind === 'native-select') {
    // Prevent GlassPopupSurface from photographing and magnifying the trigger itself
    slot.setAttribute('data-glass-skip', '');
  }
  anchor.insertAdjacentElement('afterend', slot);
  return slot;
}

function setNativeInputValue(input: HTMLInputElement, value: number): void {
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
  if (setter) {
    setter.call(input, String(value));
  } else {
    input.value = String(value);
  }
  input.dispatchEvent(new Event('input', { bubbles: true }));
  input.dispatchEvent(new Event('change', { bubbles: true }));
}

function setNativeSelectValue(select: HTMLSelectElement, value: string): void {
  const setter = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value')?.set;
  if (setter) {
    setter.call(select, value);
  } else {
    select.value = value;
  }
  select.dispatchEvent(new Event('input', { bubbles: true }));
  select.dispatchEvent(new Event('change', { bubbles: true }));
}

function isOptionActive(el: HTMLElement, siblings: HTMLElement[]): boolean {
  if (
    el.getAttribute('aria-selected') === 'true' ||
    el.getAttribute('aria-pressed') === 'true' ||
    el.getAttribute('aria-checked') === 'true' ||
    el.getAttribute('data-state') === 'checked' ||
    el.getAttribute('data-state') === 'active' ||
    el.getAttribute('data-active') === 'true'
  ) {
    return true;
  }
  const radio = el.querySelector<HTMLInputElement>('input[type="radio"]');
  if (radio?.checked) return true;

  const cls = typeof el.className === 'string' ? el.className : '';
  if (/active|selected|checked/i.test(cls)) return true;

  // Fallback for CSS-module segmented buttons where active pill has a lighter background
  if (siblings.length >= 2) {
    const parseAlpha = (node: HTMLElement): number => {
      const bg = getComputedStyle(node).backgroundColor;
      const m = bg.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?\)/);
      if (!m) return 0;
      const lum = (Number(m[1]) + Number(m[2]) + Number(m[3])) / 3;
      const a = m[4] === undefined ? 1 : Number(m[4]);
      return lum * a;
    };
    const scores = siblings.map(parseAlpha);
    const max = Math.max(...scores);
    const min = Math.min(...scores);
    if (max - min > 8 && parseAlpha(el) === max) {
      return true;
    }
  }
  return false;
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

  useEffect(() => {
    const sync = () => setState(readTabs());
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

  if (state.options.length < 2) return null;

  return (
    <GlassTabs
      aria-label={kind === 'panel-tabs' ? 'Panel sections' : 'Response length'}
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
 * Discovers live options from the hidden native select once and clicks the matching
 * native `.custom-select__option` whenever the user picks a new value.
 */
function BridgedGlassSelect({ nativeRoot }: { nativeRoot: HTMLElement }) {
  const readCurrentValue = (): string => {
    const single = nativeRoot.querySelector<HTMLElement>('.custom-select__single-value');
    return (single?.textContent ?? '').trim();
  };

  const [value, setValue] = useState<string>(readCurrentValue);
  const [options, setOptions] = useState<GlassSelectOption[]>(() => {
    const initial = readCurrentValue();
    return initial ? [{ value: initial, label: initial }] : [];
  });

  useEffect(() => {
    let cancelled = false;

    const readOptionsFromDom = (): GlassSelectOption[] => {
      const nodes = Array.from(
        nativeRoot.querySelectorAll<HTMLElement>('.custom-select__option'),
      );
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

    const discoverOptions = () => {
      const control = nativeRoot.querySelector<HTMLElement>('.custom-select__control');
      if (!control) return;
      const existing = readOptionsFromDom();
      if (existing.length > 0) {
        if (!cancelled) setOptions(existing);
        return;
      }

      // Briefly open the visually-hidden native react-select to harvest live options.
      // Never dispatch Escape (it bubbles up and closes the entire Settings panel!).
      control.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true, button: 0 }));
      requestAnimationFrame(() => {
        if (cancelled) return;
        const found = readOptionsFromDom();
        if (found.length > 0) {
          setOptions(found);
        }
        // Close hidden native menu cleanly via blur (and toggle mousedown if still open)
        const input = nativeRoot.querySelector<HTMLElement>('input');
        input?.blur();
        if (nativeRoot.querySelector('.custom-select__menu')) {
          control.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true, button: 0 }));
        }
      });
    };

    const syncCurrent = () => {
      const next = readCurrentValue();
      if (next && !cancelled) {
        setValue(next);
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
      const nodes = Array.from(
        nativeRoot.querySelectorAll<HTMLElement>('.custom-select__option'),
      );
      const match = nodes.find((n) => (n.textContent ?? '').trim() === next);
      if (!match) return false;
      match.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true, button: 0 }));
      match.click();
      return true;
    };

    if (clickMatchingOption()) return;

    control.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true, button: 0 }));
    requestAnimationFrame(() => {
      if (!nativeRoot.isConnected) return;
      if (!clickMatchingOption()) {
        requestAnimationFrame(() => {
          if (!nativeRoot.isConnected) return;
          clickMatchingOption();
        });
      }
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
    const sync = () => {
      setValue(select.value);
      setOptions(readOptions());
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
 * Bridges JanitorAI's native `<input type="range" class="_panelSliderInput_">`
 * to `RangeSlider` from Liquid Glass UI with emphasized clear glass refraction.
 */
function BridgedRangeSlider({ input }: { input: HTMLInputElement }) {
  const readNum = (attr: string, fallback: number) => {
    const parsed = Number(input.getAttribute(attr));
    return Number.isFinite(parsed) ? parsed : fallback;
  };

  const min = readNum('min', 0);
  const max = readNum('max', 100);
  const step = readNum('step', 1);
  const [val, setVal] = useState<number>(() => {
    const parsed = Number(input.value);
    return Number.isFinite(parsed) ? parsed : min;
  });
  const [disabled, setDisabled] = useState<boolean>(() => input.disabled);

  useEffect(() => {
    const sync = () => {
      const parsed = Number(input.value);
      if (Number.isFinite(parsed)) setVal(parsed);
      setDisabled(input.disabled);
    };
    input.addEventListener('input', sync);
    input.addEventListener('change', sync);

    const row = input.closest('[class*="_panelSlider_"]') ?? input.parentElement?.parentElement;
    const mo = row ? new MutationObserver(sync) : null;
    mo?.observe(row!, { attributes: true, subtree: true, attributeFilter: ['value', 'disabled'] });

    return () => {
      input.removeEventListener('input', sync);
      input.removeEventListener('change', sync);
      mo?.disconnect();
    };
  }, [input]);

  return (
    <div className={disabled ? 'w-full opacity-45 pointer-events-none' : 'w-full'}>
      <RangeSlider
        label=""
        showValue={false}
        size="sm"
        theme="dark"
        color="#0A84FF"
        restFrost={0.18}
        refraction={56}
        dispersion={0.28}
        rimIntensity={0.85}
        pressSpeed={32}
        min={min}
        max={max}
        step={step}
        value={val}
        onChange={(next) => {
          if (disabled) return;
          setVal(next);
          setNativeInputValue(input, next);
        }}
      />
    </div>
  );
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

  const [checked, setChecked] = useState<boolean>(readChecked);
  const [disabled, setDisabled] = useState<boolean>(readDisabled);

  useEffect(() => {
    const sync = () => {
      setChecked(readChecked());
      setDisabled(readDisabled());
    };
    control.addEventListener('change', sync);
    control.addEventListener('click', sync);
    const mo = new MutationObserver(sync);
    mo.observe(control, {
      attributes: true,
      subtree: true,
      attributeFilter: ['aria-checked', 'aria-pressed', 'data-state', 'data-checked', 'checked', 'disabled', 'aria-disabled', 'class', 'style'],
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
      checked={checked}
      disabled={disabled}
      onChange={(next) => {
        if (disabled || next === readChecked()) return;
        setChecked(next);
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
        if (!nativeRoot.isConnected || !entry.slot.isConnected) {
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
        // 1. Top tabs: Settings | Memory | Customize | Glass
        const firstTab = panel.querySelector<HTMLElement>('button[class*="_docsSectionTab_"]');
        const tabBar = firstTab?.parentElement;
        if (
          tabBar &&
          !tabBar.closest(`[${SLOT_ATTR}]`) &&
          !tabBar.hasAttribute('data-lg-chat-settings-tab-slot') &&
          !registry.has(tabBar)
        ) {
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

        // 2. Segmented controls (Response length: Standard | Shorter)
        for (const seg of findSegmentedContainers(panel)) {
          if (
            seg.closest(`[${SLOT_ATTR}]`) ||
            seg.closest('[data-lg-chat-settings-panel-slot]') ||
            registry.has(seg)
          ) {
            continue;
          }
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

        // 3. React-Select dropdowns (Provider, etc.)
        panel.querySelectorAll<HTMLElement>('.custom-select__control').forEach((control) => {
          if (control.closest(`[${SLOT_ATTR}]`)) return;
          const container =
            control.closest<HTMLElement>('[class*="-container"]') ?? control.parentElement;
          if (!container || registry.has(container)) return;
          container.setAttribute(REPLACED_SELECT_ATTR, 'true');
          const slot = createSlotAfter(container, 'select');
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
          select.setAttribute(REPLACED_ATTR, 'true');
          const slot = createSlotAfter(select, 'native-select');
          registry.set(select, {
            id: `lg-slot-${nextSlotId++}`,
            kind: 'native-select',
            slot,
            nativeRoot: select,
            select,
          });
          changed = true;
        });

        // 4. Range sliders (Font size, Background opacity, Background blur)
        panel
          .querySelectorAll<HTMLInputElement>('input[type="range"][class*="_panelSliderInput_"]')
          .forEach((input) => {
            if (input.closest(`[${SLOT_ATTR}]`)) return;
            const track =
              input.closest<HTMLElement>('[class*="_panelSliderTrack_"]') ?? input.parentElement;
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
        panel.querySelectorAll<HTMLInputElement>('input[type="checkbox"]').forEach((cb) => {
          if (cb.closest(`[${SLOT_ATTR}]`)) return;
          if (cb.closest('[role="switch"]')) return;
          const wrapper = cb.closest<HTMLElement>('label, [class*="switch" i], [class*="toggle" i]');
          if (wrapper && (wrapper.textContent ?? '').trim().length === 0) {
            addSwitch(wrapper, cb);
            return;
          }
          // Label wraps both row text and visual switch track sibling: hide the track sibling too
          const sibling = cb.nextElementSibling;
          if (sibling instanceof HTMLElement && isPillSwitchVisual(sibling)) {
            cb.setAttribute(REPLACED_SWITCH_ATTR, 'true');
            addSwitch(sibling, cb);
            return;
          }
          addSwitch(cb, cb);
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
      });

      if (changed) {
        setTargets(Array.from(registry.values()));
      }
    };

    const scheduleScan = (mutations?: MutationRecord[]) => {
      if (mutations && registry.size === 0) {
        let relevant = false;
        for (const m of mutations) {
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
        if (target.kind === 'switch' && target.switchControl) {
          return createPortal(
            <BridgedSwitch key={target.id} control={target.switchControl} />,
            target.slot,
            target.id,
          );
        }
        return null;
      })}
    </>
  );
}
