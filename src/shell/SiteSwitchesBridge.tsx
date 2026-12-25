import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Switch } from '@/components/liquid-glass/controls/Switch';

const SLOT_ATTR = 'data-lg-site-switch-slot';
const REPLACED_ATTR = 'data-lg-site-switch-replaced';
const SWITCH_SELECTOR = '[class*="_toggleSwitch_1fy6c_"]';

interface SwitchEntry {
  id: string;
  host: HTMLElement;
  input: HTMLInputElement;
  slot: HTMLDivElement;
}

let nextId = 1;

function SiteLiquidSwitch({ input }: { input: HTMLInputElement }) {
  const [checked, setChecked] = useState<boolean>(() => input.checked);
  const [disabled, setDisabled] = useState<boolean>(() => input.disabled);

  useEffect(() => {
    const sync = () => {
      setChecked(input.checked);
      setDisabled(input.disabled);
    };
    input.addEventListener('change', sync);
    const mo = new MutationObserver(sync);
    mo.observe(input, { attributes: true, attributeFilter: ['checked', 'disabled'] });
    return () => {
      input.removeEventListener('change', sync);
      mo.disconnect();
    };
  }, [input]);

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
        if (disabled || !input.isConnected || next === input.checked) return;
        setChecked(next);
        input.click();
      }}
    />
  );
}

/**
 * Replaces JanitorAI's native checkbox toggle switches (`_toggleSwitch_1fy6c_`)
 * across all non-chat site routes with the real WebGL2 Liquid Glass UI `Switch`.
 * All instances share a single WebGL2 renderer inside `controls/glass/runtime`.
 */
export function SiteSwitchesBridge() {
  const [entries, setEntries] = useState<SwitchEntry[]>([]);

  useEffect(() => {
    const map = new Map<HTMLElement, SwitchEntry>();
    let rafId = 0;

    const scan = () => {
      rafId = 0;
      let changed = false;

      // Prune disconnected hosts
      for (const [host, entry] of map) {
        if (!host.isConnected || !entry.input.isConnected || !entry.slot.isConnected) {
          host.removeAttribute(REPLACED_ATTR);
          entry.slot.remove();
          map.delete(host);
          changed = true;
        }
      }

      const hosts = Array.from(document.querySelectorAll<HTMLElement>(SWITCH_SELECTOR));
      for (const host of hosts) {
        if (map.has(host)) continue;
        if (
          host.closest('[data-lg-overlay-root]') ||
          host.closest('[data-lg-settings-panel-slot]') ||
          host.closest('[data-lg-portal-slot]')
        ) {
          continue;
        }
        const input = host.querySelector<HTMLInputElement>('input[type="checkbox"]');
        if (!input) continue;

        const slot = document.createElement('div');
        slot.setAttribute(SLOT_ATTR, 'true');
        slot.setAttribute('data-glass-skip', '');
        slot.style.display = 'inline-flex';
        slot.style.alignItems = 'center';
        slot.style.justifyContent = 'center';
        slot.style.flexShrink = '0';

        host.setAttribute(REPLACED_ATTR, 'true');
        host.appendChild(slot);

        map.set(host, {
          id: `lg-site-sw-${nextId++}`,
          host,
          input,
          slot,
        });
        changed = true;
      }

      if (changed) {
        setEntries(Array.from(map.values()));
      }
    };

    const scheduleScan = () => {
      if (!rafId) rafId = requestAnimationFrame(scan);
    };

    scan();

    const mo = new MutationObserver((mutations) => {
      for (const m of mutations) {
        const target = m.target;
        if (
          target instanceof Element &&
          (target.closest(`[${SLOT_ATTR}]`) || target.hasAttribute(SLOT_ATTR))
        ) {
          continue;
        }
        scheduleScan();
        return;
      }
    });
    mo.observe(document.body, { childList: true, subtree: true });

    return () => {
      if (rafId) cancelAnimationFrame(rafId);
      mo.disconnect();
      for (const [host, entry] of map) {
        host.removeAttribute(REPLACED_ATTR);
        entry.slot.remove();
      }
      map.clear();
    };
  }, []);

  return (
    <>
      {entries.map((entry) =>
        createPortal(
          <SiteLiquidSwitch key={entry.id} input={entry.input} />,
          entry.slot,
          entry.id,
        ),
      )}
    </>
  );
}
