import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { GlassTabs } from '@/components/liquid-glass';
import {
  createSlotAfter,
  isInsideBridgeOverlay,
  isOptionActive,
  REPLACED_ATTR,
  SLOT_ATTR,
  triggerNativeOption,
} from './bridge-utils';

type CatalogSlotKind = 'catalog-radio' | 'catalog-tabs' | 'catalog-period';

interface CatalogPortalTarget {
  id: string;
  kind: CatalogSlotKind;
  slot: HTMLDivElement;
  nativeRoot: HTMLElement;
}

interface CatalogControlSpec {
  kind: CatalogSlotKind;
  containerSelector: string;
  itemSelector: string;
  ariaLabel: string;
  /** When true, allow `null` value if no native option is currently active (e.g. default Home feed). */
  allowUnselected?: boolean;
}

const CATALOG_SPECS: readonly CatalogControlSpec[] = [
  {
    kind: 'catalog-radio',
    containerSelector: '.jn-radio-filter',
    itemSelector: ':scope > label, :scope > .jn-radio-filter__option',
    ariaLabel: 'Content filter',
  },
  {
    kind: 'catalog-tabs',
    containerSelector: '.jn-filter-bar',
    itemSelector: ':scope > button, :scope > [role="tab"]',
    ariaLabel: 'Catalog sections',
    allowUnselected: true,
  },
  {
    kind: 'catalog-period',
    containerSelector: '[class*="_periodToggle_"]',
    itemSelector: ':scope > button',
    ariaLabel: 'Trending period',
  },
];

const IGNORED_MUTATION_SELECTOR =
  '.pp-cc-wrapper, [class*="_chatCard_1qat4_"], [data-lg-exit-ghost], [data-lg-overlay-root]';

let nextCatalogSlotId = 1;

function readCatalogLabel(el: HTMLElement, kind: CatalogSlotKind): string {
  if (kind === 'catalog-radio') {
    const nameEl = el.querySelector<HTMLElement>('.jn-radio-filter__name');
    if (nameEl) {
      const text = (nameEl.textContent ?? '').replace(/\s+/g, ' ').trim();
      if (text) return text;
    }
  }
  return (el.textContent ?? '').replace(/\s+/g, ' ').trim();
}

function readCatalogActiveIndex(
  items: HTMLElement[],
  kind: CatalogSlotKind,
): number {
  if (kind === 'catalog-radio') {
    const checkedIdx = items.findIndex(
      (item) => item.querySelector<HTMLInputElement>('input[type="radio"]')?.checked === true,
    );
    if (checkedIdx >= 0) return checkedIdx;
  }

  if (kind === 'catalog-tabs') {
    const explicitIdx = items.findIndex(
      (item) =>
        item.getAttribute('aria-selected') === 'true' ||
        item.getAttribute('aria-pressed') === 'true' ||
        item.getAttribute('aria-current') === 'page' ||
        item.getAttribute('aria-current') === 'true' ||
        item.classList.contains('jn-filter-bar__tab--active') ||
        (typeof item.className === 'string' &&
          (item.className.includes('_active_ergpp_') || /_active_[a-z0-9]+_/i.test(item.className))),
    );
    return explicitIdx;
  }

  if (kind === 'catalog-period') {
    const periodIdx = items.findIndex(
      (item) =>
        item.getAttribute('aria-pressed') === 'true' ||
        item.getAttribute('aria-selected') === 'true' ||
        (typeof item.className === 'string' && item.className.includes('_periodActive_')),
    );
    if (periodIdx >= 0) return periodIdx;
  }

  return items.findIndex((item) => isOptionActive(item, items));
}

function BridgedCatalogTabs({
  nativeRoot,
  spec,
}: {
  nativeRoot: HTMLElement;
  spec: CatalogControlSpec;
}) {
  const readState = () => {
    const items = Array.from(nativeRoot.querySelectorAll<HTMLElement>(spec.itemSelector)).filter(
      (el) => readCatalogLabel(el, spec.kind).length > 0,
    );
    const options = items.map((el, index) => ({
      value: String(index),
      label: readCatalogLabel(el, spec.kind),
      el,
    }));
    const activeIdx = readCatalogActiveIndex(items, spec.kind);
    const active =
      activeIdx >= 0
        ? String(activeIdx)
        : spec.allowUnselected
          ? null
          : (options[0]?.value ?? null);
    return { options, active };
  };

  const [state, setState] = useState(readState);

  useEffect(() => {
    const sync = () => {
      const next = readState();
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
      characterData: true,
      attributeFilter: [
        'class',
        'checked',
        'aria-selected',
        'aria-pressed',
        'aria-checked',
        'aria-current',
        'data-state',
        'data-active',
      ],
    });
    nativeRoot.addEventListener('change', sync, true);
    nativeRoot.addEventListener('click', sync, true);

    return () => {
      mo.disconnect();
      nativeRoot.removeEventListener('change', sync, true);
      nativeRoot.removeEventListener('click', sync, true);
    };
  }, [nativeRoot, spec]);

  if (state.options.length < 2) return null;

  return (
    <GlassTabs
      aria-label={spec.ariaLabel}
      size="md"
      clearLens
      value={state.active}
      onValueChange={(next) => {
        const target = state.options.find((o) => o.value === next);
        if (!target) return;
        setState((prev) => ({ ...prev, active: next }));
        triggerNativeOption(target.el);
      }}
      highlightClassName="bg-white/[0.16] text-white"
      className="bg-[rgba(24,28,40,0.56)] border border-white/20 !p-1 !gap-1"
      options={state.options.map((o) => ({ value: o.value, label: o.label }))}
    />
  );
}

/**
 * Watches catalog routes (`/`, `/?segment=...`, `/search`, `/discover`) and
 * mounts real WebGL2 `GlassTabs` controls via React Portals for `.jn-radio-filter`,
 * `.jn-filter-bar`, and `[class*="_periodToggle_"]`.
 */
export function CatalogControlsBridge() {
  const [targets, setTargets] = useState<CatalogPortalTarget[]>([]);

  useEffect(() => {
    const registry = new Map<HTMLElement, CatalogPortalTarget>();
    let rafId: number | null = null;

    const scan = () => {
      rafId = null;
      let changed = false;

      for (const [nativeRoot, entry] of Array.from(registry.entries())) {
        if (!nativeRoot.isConnected || !entry.slot.isConnected) {
          nativeRoot.removeAttribute(REPLACED_ATTR);
          entry.slot.remove();
          registry.delete(nativeRoot);
          changed = true;
        }
      }

      for (const spec of CATALOG_SPECS) {
        document.querySelectorAll<HTMLElement>(spec.containerSelector).forEach((el) => {
          if (
            el.closest(`[${SLOT_ATTR}]`) ||
            el.closest('[data-lg-overlay-root]') ||
            registry.has(el)
          ) {
            return;
          }
          const labeledItems = Array.from(el.querySelectorAll<HTMLElement>(spec.itemSelector)).filter(
            (item) => readCatalogLabel(item, spec.kind).length > 0,
          );
          if (labeledItems.length < 2) return;

          el.setAttribute(REPLACED_ATTR, 'true');
          const slot = createSlotAfter(el, spec.kind);
          registry.set(el, {
            id: `lg-cat-${nextCatalogSlotId++}`,
            kind: spec.kind,
            slot,
            nativeRoot: el,
          });
          changed = true;
        });
      }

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
            let hasRelevantRemoval = false;
            for (const node of m.removedNodes) {
              if (!(node instanceof HTMLElement)) continue;
              if (
                node.matches(IGNORED_MUTATION_SELECTOR) ||
                node.closest(IGNORED_MUTATION_SELECTOR)
              ) {
                continue;
              }
              hasRelevantRemoval = true;
              break;
            }
            if (hasRelevantRemoval) {
              relevant = true;
              break;
            }
          }
          for (const node of m.addedNodes) {
            if (!(node instanceof HTMLElement)) continue;
            if (node.hasAttribute(SLOT_ATTR)) continue;
            if (
              node.matches(IGNORED_MUTATION_SELECTOR) ||
              node.closest(IGNORED_MUTATION_SELECTOR)
            ) {
              continue;
            }
            relevant = true;
            break;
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
        entry.slot.remove();
      }
      registry.clear();
    };
  }, []);

  return (
    <>
      {targets.map((target) => {
        if (!target.slot.isConnected) return null;
        const spec = CATALOG_SPECS.find((s) => s.kind === target.kind);
        if (!spec) return null;
        return createPortal(
          <BridgedCatalogTabs nativeRoot={target.nativeRoot} spec={spec} />,
          target.slot,
          target.id,
        );
      })}
    </>
  );
}
