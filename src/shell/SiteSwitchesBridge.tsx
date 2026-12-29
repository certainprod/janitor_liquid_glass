import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Switch } from '@/components/liquid-glass/controls/Switch';

const SLOT_ATTR = 'data-lg-site-switch-slot';
const REPLACED_ATTR = 'data-lg-site-switch-replaced';

const SWITCH_CANDIDATE_SELECTOR = [
  '[class*="_toggleSwitch_"]',
  '.chakra-switch',
  'button[role="switch"]',
  '[role="switch"]',
  'label[class*="switch" i]',
  'label[class*="toggle" i]',
].join(', ');

const TRACK_CHILD_SELECTOR = '[class*="_toggleTrack_"], .chakra-switch__track, [class*="toggleTrack" i]';

const IGNORED_MUTATION_SELECTOR =
  '.pp-cc-wrapper, [class*="_chatCard_1qat4_"], [data-lg-exit-ghost], [data-lg-overlay-root]';

interface SavedStyles {
  el: HTMLElement;
  cssText: string;
}

interface SwitchEntry {
  id: string;
  host: HTMLElement;
  control: HTMLElement;
  slot: HTMLDivElement;
  restoreStyles: SavedStyles[];
}

let nextId = 1;

function readControlChecked(control: HTMLElement): boolean {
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
  return false;
}

function readControlDisabled(control: HTMLElement): boolean {
  if (control instanceof HTMLInputElement || control instanceof HTMLButtonElement) {
    return control.disabled;
  }
  return control.getAttribute('aria-disabled') === 'true';
}

function hideVisually(el: HTMLElement, saved: SavedStyles[]) {
  saved.push({ el, cssText: el.style.cssText });
  el.style.position = 'absolute';
  el.style.opacity = '0';
  el.style.width = '0';
  el.style.height = '0';
  el.style.margin = '0';
  el.style.padding = '0';
  el.style.overflow = 'hidden';
  el.style.pointerEvents = 'none';
}

function hideDisplayNone(el: HTMLElement, saved: SavedStyles[]) {
  saved.push({ el, cssText: el.style.cssText });
  el.style.display = 'none';
}

function isExcludedHost(el: HTMLElement): boolean {
  return Boolean(
    el.closest('[data-lg-overlay-root]') ||
      el.closest('[data-lg-settings-panel-slot]') ||
      el.closest('[data-lg-portal-slot]') ||
      el.closest('[data-glass-popup]') ||
      el.closest(`[${SLOT_ATTR}]`) ||
      el.closest('.chakra-checkbox'),
  );
}

function SiteLiquidSwitch({ control }: { control: HTMLElement }) {
  const [state, setState] = useState(() => ({
    checked: readControlChecked(control),
    disabled: readControlDisabled(control),
  }));

  useEffect(() => {
    const sync = () => {
      const checked = readControlChecked(control);
      const disabled = readControlDisabled(control);
      setState((prev) =>
        prev.checked === checked && prev.disabled === disabled ? prev : { checked, disabled },
      );
    };
    control.addEventListener('change', sync);
    control.addEventListener('click', sync);
    const mo = new MutationObserver(sync);
    mo.observe(control, {
      attributes: true,
      attributeFilter: ['checked', 'disabled', 'aria-checked', 'aria-pressed', 'aria-disabled', 'data-state', 'data-checked'],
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
        if (state.disabled || !control.isConnected || next === readControlChecked(control)) return;
        setState((prev) => ({ ...prev, checked: next }));
        control.click();
      }}
    />
  );
}

/**
 * Replaces JanitorAI's native toggle switches (`_toggleSwitch_*`, `.chakra-switch`,
 * `button[role="switch"]`, Filters sidebar `Прокси`, `/profile-settings` toggles)
 * across non-chat site routes with the real WebGL2 Liquid Glass UI `Switch`.
 * All instances share a single WebGL2 renderer inside `controls/glass/runtime`.
 */
export function SiteSwitchesBridge() {
  const [entries, setEntries] = useState<SwitchEntry[]>([]);

  useEffect(() => {
    const map = new Map<HTMLElement, SwitchEntry>();
    const pendingRoots = new Set<HTMLElement>();
    let rafId = 0;
    let needsPrune = false;

    const cleanupEntry = (entry: SwitchEntry) => {
      entry.host.removeAttribute(REPLACED_ATTR);
      for (const saved of entry.restoreStyles) {
        saved.el.style.cssText = saved.cssText;
      }
      entry.slot.remove();
    };

    const tryMountCandidate = (candidate: HTMLElement): boolean => {
      if (map.has(candidate) || isExcludedHost(candidate)) return false;

      // Avoid double-mounting if an ancestor/descendant is already bridged.
      if (candidate.parentElement?.closest(`[${REPLACED_ATTR}]`)) return false;
      if (candidate.querySelector(`[${REPLACED_ATTR}]`)) return false;

      const isRoleSwitch = candidate.getAttribute('role') === 'switch';
      const input =
        candidate instanceof HTMLInputElement && candidate.type === 'checkbox'
          ? candidate
          : candidate.querySelector<HTMLInputElement>('input[type="checkbox"]');

      // For generic `label[class*="switch"|"toggle"]`, require a checkbox input and no inline text (or an explicit track child).
      const isKnownWrapper =
        candidate.matches('[class*="_toggleSwitch_"], .chakra-switch') || isRoleSwitch;
      if (!isKnownWrapper) {
        if (!input) return false;
        const hasTrack = candidate.querySelector(TRACK_CHILD_SELECTOR) !== null;
        if (!hasTrack && (candidate.textContent ?? '').trim().length > 0) return false;
      }

      // For `button[role="switch"]` or `[role="switch"]` without checkbox input, skip labeled text buttons.
      if (isRoleSwitch && !input && (candidate.textContent ?? '').trim().length > 0) {
        return false;
      }

      const control: HTMLElement | null = input ?? (isRoleSwitch ? candidate : null);
      if (!control) return false;

      const slot = document.createElement('div');
      slot.setAttribute(SLOT_ATTR, 'true');
      slot.setAttribute('data-glass-skip', '');
      slot.style.display = 'inline-flex';
      slot.style.alignItems = 'center';
      slot.style.justifyContent = 'center';
      slot.style.flexShrink = '0';

      const restoreStyles: SavedStyles[] = [];

      if (candidate instanceof HTMLButtonElement || candidate instanceof HTMLInputElement || isRoleSwitch) {
        // Never nest interactive Switch inside a <button> or <input>; mount as sibling afterend.
        candidate.setAttribute(REPLACED_ATTR, 'hidden');
        hideVisually(candidate, restoreStyles);
        candidate.insertAdjacentElement('afterend', slot);
      } else {
        const hasLabelText = (candidate.textContent ?? '').trim().length > 0;
        const track = candidate.querySelector<HTMLElement>(TRACK_CHILD_SELECTOR);
        if (input) {
          hideVisually(input, restoreStyles);
        }
        if (track) {
          hideDisplayNone(track, restoreStyles);
        }
        if (!hasLabelText) {
          // Empty wrapper: hide it and place the glass switch cleanly as a sibling.
          candidate.setAttribute(REPLACED_ATTR, 'hidden');
          hideVisually(candidate, restoreStyles);
          candidate.insertAdjacentElement('afterend', slot);
        } else {
          // Labeled <label> wrapper (e.g. .chakra-switch): keep the slot outside <label>
          // so clicking the slot never double-toggles the hidden input, and preserve track order.
          candidate.setAttribute(REPLACED_ATTR, 'true');
          const trackFollowsLabel =
            track !== null &&
            (() => {
              const walker = document.createTreeWalker(candidate, NodeFilter.SHOW_TEXT);
              let textNode = walker.nextNode();
              while (textNode) {
                if ((textNode.textContent ?? '').trim().length > 0 && !track.contains(textNode)) {
                  return Boolean(
                    textNode.compareDocumentPosition(track) & Node.DOCUMENT_POSITION_FOLLOWING,
                  );
                }
                textNode = walker.nextNode();
              }
              return false;
            })();
          candidate.insertAdjacentElement(trackFollowsLabel ? 'afterend' : 'beforebegin', slot);
        }
      }

      map.set(candidate, {
        id: `lg-site-sw-${nextId++}`,
        host: candidate,
        control,
        slot,
        restoreStyles,
      });
      return true;
    };

    const scanRoot = (root: HTMLElement): boolean => {
      if (!root.isConnected) return false;
      let changed = false;
      if (root.matches(SWITCH_CANDIDATE_SELECTOR)) {
        if (tryMountCandidate(root)) changed = true;
      }
      const candidates = root.querySelectorAll<HTMLElement>(SWITCH_CANDIDATE_SELECTOR);
      for (const candidate of candidates) {
        if (tryMountCandidate(candidate)) changed = true;
      }
      return changed;
    };

    const flush = () => {
      rafId = 0;
      let changed = false;

      if (needsPrune) {
        needsPrune = false;
        for (const [host, entry] of map) {
          if (!host.isConnected || !entry.control.isConnected || !entry.slot.isConnected) {
            cleanupEntry(entry);
            map.delete(host);
            changed = true;
          }
        }
      }

      if (pendingRoots.size > 0) {
        const roots = Array.from(pendingRoots);
        pendingRoots.clear();
        for (const root of roots) {
          if (scanRoot(root)) changed = true;
        }
      }

      if (changed) {
        setEntries(Array.from(map.values()));
      }
    };

    const scheduleFlush = () => {
      if (!rafId) rafId = requestAnimationFrame(flush);
    };

    // Initial full scan on mount
    if (scanRoot(document.body)) {
      setEntries(Array.from(map.values()));
    }

    const mo = new MutationObserver((mutations) => {
      let shouldSchedule = false;
      for (const m of mutations) {
        const target = m.target;
        if (
          target instanceof Element &&
          (target.hasAttribute(SLOT_ATTR) || target.closest(`[${SLOT_ATTR}]`))
        ) {
          continue;
        }
        if (m.removedNodes.length > 0 && map.size > 0) {
          needsPrune = true;
          shouldSchedule = true;
        }
        if (m.addedNodes.length > 0) {
          for (const node of m.addedNodes) {
            if (!(node instanceof HTMLElement)) continue;
            if (node.hasAttribute(SLOT_ATTR)) continue;
            if (node.matches(IGNORED_MUTATION_SELECTOR) || node.closest(IGNORED_MUTATION_SELECTOR)) {
              continue;
            }
            pendingRoots.add(node);
            shouldSchedule = true;
          }
        }
      }
      if (shouldSchedule) scheduleFlush();
    });
    mo.observe(document.body, { childList: true, subtree: true });

    return () => {
      if (rafId) cancelAnimationFrame(rafId);
      mo.disconnect();
      pendingRoots.clear();
      for (const [, entry] of map) {
        cleanupEntry(entry);
      }
      map.clear();
    };
  }, []);

  return (
    <>
      {entries.map((entry) =>
        createPortal(
          <SiteLiquidSwitch key={entry.id} control={entry.control} />,
          entry.slot,
          entry.id,
        ),
      )}
    </>
  );
}
