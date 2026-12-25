import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  GlassActionButton,
  GlassButton,
  GlassButtonGroup,
  GlassButtonGroupItem,
  GlassButtonGroupSeparator,
} from '@/components/liquid-glass';
import { GlassSelect, type GlassSelectOption } from '@/components/liquid-glass/glass-select';

const SLOT_ATTR = 'data-lg-portal-slot';
const REPLACED_ATTR = 'data-lg-replaced';
const REPLACED_SELECT_ATTR = 'data-lg-replaced-select';

type CharSlotKind =
  | 'char-chat-cta'
  | 'char-actions'
  | 'char-sort-select'
  | 'char-post-btn'
  | 'char-load-more';

interface CharPortalTarget {
  id: string;
  kind: CharSlotKind;
  slot: HTMLDivElement;
  nativeRoot: HTMLElement;
  blockEl?: HTMLElement;
  reportEl?: HTMLElement;
}

let nextCharSlotId = 1;

function createSlotAfter(anchor: HTMLElement, kind: CharSlotKind): HTMLDivElement {
  // Always remove any stale slot left behind by a previous mount/reload so two
  // React portals can never render side-by-side inside the same container.
  let next = anchor.nextElementSibling;
  while (next instanceof HTMLDivElement && next.getAttribute(SLOT_ATTR) === kind) {
    const stale = next;
    next = next.nextElementSibling;
    stale.remove();
  }
  const slot = document.createElement('div');
  slot.setAttribute(SLOT_ATTR, kind);
  if (kind === 'char-sort-select') {
    // Prevent GlassPopupSurface from photographing and magnifying the trigger itself
    slot.setAttribute('data-glass-skip', '');
  }
  anchor.insertAdjacentElement('afterend', slot);
  return slot;
}

function BlockIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="12" cy="12" r="9" />
      <path d="M5.6 5.6 18.4 18.4" />
    </svg>
  );
}

function ReportIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0Z" />
      <path d="M12 9v4" />
      <path d="M12 17h.01" />
    </svg>
  );
}

/**
 * Primary "Chat with <Character>" CTA bridged to `GlassActionButton`
 * with gooey droplet merge on click.
 */
function BridgedChatActionButton({ nativeButton }: { nativeButton: HTMLElement }) {
  const readState = () => ({
    label: (nativeButton.textContent ?? '').replace(/\s+/g, ' ').trim() || 'Chat',
    disabled:
      nativeButton.hasAttribute('disabled') ||
      nativeButton.getAttribute('aria-disabled') === 'true',
  });

  const [state, setState] = useState(readState);

  useEffect(() => {
    const sync = () => setState(readState());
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

  return (
    <GlassActionButton
      material="tinted"
      size="lg"
      disabled={state.disabled}
      pendingLabel="Opening chat"
      successLabel="Opening"
      resetAfter={2200}
      className="w-full justify-center bg-[#0a84ff] text-white"
      onAction={() => {
        nativeButton.click();
        return new Promise<void>((resolve) => {
          window.setTimeout(resolve, 360);
        });
      }}
    >
      {state.label}
    </GlassActionButton>
  );
}

/**
 * "Block" + "Report" actions merged into one `GlassButtonGroup` toolbar.
 */
function BridgedCharacterActions({
  blockEl,
  reportEl,
}: {
  blockEl: HTMLElement;
  reportEl: HTMLElement;
}) {
  const readLabels = () => ({
    block: (blockEl.textContent ?? '').replace(/\s+/g, ' ').trim() || 'Block',
    report: (reportEl.textContent ?? '').replace(/\s+/g, ' ').trim() || 'Report',
  });

  const [labels, setLabels] = useState(readLabels);

  useEffect(() => {
    const sync = () => setLabels(readLabels());
    sync();
    const mo = new MutationObserver(sync);
    mo.observe(blockEl, { childList: true, subtree: true, characterData: true });
    mo.observe(reportEl, { childList: true, subtree: true, characterData: true });
    return () => mo.disconnect();
  }, [blockEl, reportEl]);

  const clickNative = (el: HTMLElement) => {
    const clickable = el.querySelector<HTMLElement>('button, a, [role="button"]') ?? el;
    clickable.click();
  };

  return (
    <GlassButtonGroup
      aria-label="Character actions"
      size="md"
      material="clear"
      tint={0.05}
      className="!text-white"
      style={{ '--glass-tint': '#ffffff' } as React.CSSProperties}
    >
      <GlassButtonGroupItem
        onClick={() => clickNative(blockEl)}
        className="gap-1.5 text-white/90 hover:text-white"
      >
        <BlockIcon />
        <span>{labels.block}</span>
      </GlassButtonGroupItem>
      <GlassButtonGroupSeparator />
      <GlassButtonGroupItem
        onClick={() => clickNative(reportEl)}
        className="gap-1.5 text-rose-300 hover:text-rose-200"
      >
        <ReportIcon />
        <span>{labels.report}</span>
      </GlassButtonGroupItem>
    </GlassButtonGroup>
  );
}

/**
 * Bridges comment sort react-select (`Latest | Oldest | Likes`) to `GlassSelect`.
 */
function BridgedCommentSortSelect({ nativeRoot }: { nativeRoot: HTMLElement }) {
  const readCurrent = () =>
    (
      nativeRoot.querySelector('.react-select__single-value')?.textContent ??
      nativeRoot.querySelector('[class*="singleValue"]')?.textContent ??
      ''
    ).trim();

  const [value, setValue] = useState<string>(readCurrent);
  const [options, setOptions] = useState<GlassSelectOption[]>(() => {
    const cur = readCurrent();
    const base = ['Latest', 'Oldest', 'Likes'];
    if (cur && !base.includes(cur)) base.unshift(cur);
    return base.map((text) => ({ value: text, label: text }));
  });

  const openNativeMenu = () => {
    const control = nativeRoot.querySelector<HTMLElement>('.react-select__control');
    const indicator = nativeRoot.querySelector<HTMLElement>('.react-select__dropdown-indicator');
    const target = indicator ?? control;
    if (!target) return;
    target.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true }));
    target.dispatchEvent(new MouseEvent('mouseup', { bubbles: true, cancelable: true }));
  };

  const closeNativeMenuQuietly = () => {
    const input = nativeRoot.querySelector<HTMLInputElement>('input');
    input?.blur();
  };

  const readOpenOptions = (): GlassSelectOption[] => {
    const nodes = Array.from(
      document.querySelectorAll<HTMLElement>('.react-select__option'),
    );
    const seen = new Set<string>();
    const list: GlassSelectOption[] = [];
    for (const node of nodes) {
      const text = (node.textContent ?? '').trim();
      if (!text || seen.has(text)) continue;
      seen.add(text);
      list.push({ value: text, label: text });
    }
    return list;
  };

  useEffect(() => {
    const syncCurrent = () => {
      const cur = readCurrent();
      if (!cur) return;
      setValue(cur);
      setOptions((prev) =>
        prev.some((o) => o.value === cur) ? prev : [{ value: cur, label: cur }, ...prev],
      );
    };
    syncCurrent();

    const mo = new MutationObserver(syncCurrent);
    mo.observe(nativeRoot, { childList: true, subtree: true, characterData: true });
    return () => mo.disconnect();
  }, [nativeRoot]);

  // Close the WebGL2 select popup on page scroll so its detached liquid neck never
  // drifts across the viewport while scrolling comments.
  useEffect(() => {
    const onScroll = (event: Event) => {
      const target = event.target;
      if (target instanceof Element && target.closest('[data-glass-popup]')) return;
      const openPopup = document.querySelector<HTMLElement>('[data-glass-popup][data-open]');
      if (!openPopup) return;
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    };
    window.addEventListener('scroll', onScroll, { passive: true, capture: true });
    return () => window.removeEventListener('scroll', onScroll, { capture: true });
  }, []);

  const handleSelect = (nextVal: string | null) => {
    if (!nextVal) return;
    setValue(nextVal);
    openNativeMenu();
    requestAnimationFrame(() => {
      if (!nativeRoot.isConnected) return;
      const found = readOpenOptions();
      if (found.length > 0) setOptions(found);
      const optionNodes = Array.from(
        document.querySelectorAll<HTMLElement>('.react-select__option'),
      );
      const match = optionNodes.find((n) => (n.textContent ?? '').trim() === nextVal);
      if (match) {
        match.click();
      } else {
        closeNativeMenuQuietly();
      }
    });
  };

  return (
    <GlassSelect
      label=""
      aria-label="Sort comments"
      options={options}
      value={value}
      onValueChange={handleSelect}
      placeholder={value || 'Sort'}
      className="!w-40"
    />
  );
}

/**
 * Bridges native action buttons (`Post comment`, `Post reply`, `Load more`)
 * to `GlassButton` while keeping React's native disabled state & click handlers.
 */
function BridgedGlassButton({
  nativeButton,
  variant,
}: {
  nativeButton: HTMLElement;
  variant: 'post' | 'load-more';
}) {
  const readState = () => {
    const text = (nativeButton.textContent ?? '').replace(/\s+/g, ' ').trim();
    const disabled =
      nativeButton.hasAttribute('disabled') ||
      nativeButton.getAttribute('aria-disabled') === 'true';
    const isReply = /reply/i.test(text);
    return { text: text || (variant === 'post' ? 'Post comment' : 'Load more'), disabled, isReply };
  };

  const [state, setState] = useState(readState);

  useEffect(() => {
    const sync = () => setState(readState());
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

  if (variant === 'post') {
    return (
      <GlassButton
        material="tinted"
        size="md"
        disabled={state.disabled}
        className={
          state.isReply
            ? 'bg-[#0a84ff] text-white'
            : 'w-full justify-center bg-[#0a84ff] text-white'
        }
        onClick={() => nativeButton.click()}
      >
        {state.text}
      </GlassButton>
    );
  }

  return (
    <GlassButton
      material="clear"
      tint={0.05}
      size="md"
      disabled={state.disabled}
      className="w-full justify-center !text-white"
      style={{ '--glass-tint': '#ffffff', color: 'rgba(255, 255, 255, 0.96)' } as React.CSSProperties}
      onClick={() => nativeButton.click()}
    >
      {state.text}
    </GlassButton>
  );
}

/**
 * Scans the character detail page DOM (`/characters/<slug>`) and bridges
 * primary controls to real WebGL2 Liquid Glass components via React Portals.
 */
export function CharacterControlsBridge() {
  const [targets, setTargets] = useState<CharPortalTarget[]>([]);

  useEffect(() => {
    const registry = new Map<HTMLElement, CharPortalTarget>();
    let rafId: number | null = null;

    const scan = () => {
      rafId = null;
      let changed = false;

      for (const [nativeRoot, entry] of Array.from(registry.entries())) {
        if (!nativeRoot.isConnected || !entry.slot.isConnected) {
          entry.slot.remove();
          registry.delete(nativeRoot);
          changed = true;
        }
      }

      // 1. Primary "Chat with <Name>" CTA -> GlassActionButton
      document.querySelectorAll<HTMLElement>('button[class*="_chatButton_"]').forEach((btn) => {
        if (btn.closest(`[${SLOT_ATTR}]`) || registry.has(btn)) return;
        btn.setAttribute(REPLACED_ATTR, 'true');
        const slot = createSlotAfter(btn, 'char-chat-cta');
        registry.set(btn, {
          id: `lg-char-${nextCharSlotId++}`,
          kind: 'char-chat-cta',
          slot,
          nativeRoot: btn,
        });
        changed = true;
      });

      // 2. "Block" + "Report" toolbar -> GlassButtonGroup
      document.querySelectorAll<HTMLElement>('[class*="_actions_kkcf6_"]').forEach((bar) => {
        if (bar.closest(`[${SLOT_ATTR}]`) || registry.has(bar)) return;
        const blockEl = bar.querySelector<HTMLElement>('[class*="_blockAction_"]');
        const reportEl = bar.querySelector<HTMLElement>('button[class*="_buttonRed_"]');
        if (!blockEl || !reportEl) return;
        bar.setAttribute(REPLACED_ATTR, 'true');
        const slot = createSlotAfter(bar, 'char-actions');
        registry.set(bar, {
          id: `lg-char-${nextCharSlotId++}`,
          kind: 'char-actions',
          slot,
          nativeRoot: bar,
          blockEl,
          reportEl,
        });
        changed = true;
      });

      // 3. Comment sort react-select (`Likes`) -> GlassSelect
      document.querySelectorAll<HTMLElement>('.react-select__control').forEach((control) => {
        if (control.closest(`[${SLOT_ATTR}]`)) return;
        const container =
          control.closest<HTMLElement>('[class*="-container"]') ?? control.parentElement;
        if (!container || registry.has(container)) return;
        container.setAttribute(REPLACED_SELECT_ATTR, 'true');
        const slot = createSlotAfter(container, 'char-sort-select');
        registry.set(container, {
          id: `lg-char-${nextCharSlotId++}`,
          kind: 'char-sort-select',
          slot,
          nativeRoot: container,
        });
        changed = true;
      });

      // 4. "Post comment" / "Post reply" -> GlassButton
      document
        .querySelectorAll<HTMLElement>('[class*="_formControl_1fzes_"] button, form button[type="submit"]')
        .forEach((btn) => {
          if (btn.closest(`[${SLOT_ATTR}]`) || registry.has(btn)) return;
          const text = (btn.textContent ?? '').replace(/\s+/g, ' ').trim();
          if (!/^Post (comment|reply)$/i.test(text)) return;
          btn.setAttribute(REPLACED_ATTR, 'true');
          const slot = createSlotAfter(btn, 'char-post-btn');
          registry.set(btn, {
            id: `lg-char-${nextCharSlotId++}`,
            kind: 'char-post-btn',
            slot,
            nativeRoot: btn,
          });
          changed = true;
        });

      // 5. "Load more" in Similar characters -> GlassButton
      document.querySelectorAll<HTMLElement>('button[class*="_loadMore_"]').forEach((btn) => {
        if (btn.closest(`[${SLOT_ATTR}]`) || registry.has(btn)) return;
        btn.setAttribute(REPLACED_ATTR, 'true');
        const slot = createSlotAfter(btn, 'char-load-more');
        registry.set(btn, {
          id: `lg-char-${nextCharSlotId++}`,
          kind: 'char-load-more',
          slot,
          nativeRoot: btn,
        });
        changed = true;
      });

      if (changed) {
        setTargets(Array.from(registry.values()));
      }
    };

    const scheduleScan = () => {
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
        entry.slot.remove();
      }
      registry.clear();
    };
  }, []);

  return (
    <>
      {targets.map((t) => {
        if (!t.slot.isConnected) return null;
        switch (t.kind) {
          case 'char-chat-cta':
            return createPortal(
              <BridgedChatActionButton nativeButton={t.nativeRoot} />,
              t.slot,
              t.id,
            );
          case 'char-actions':
            return t.blockEl && t.reportEl
              ? createPortal(
                  <BridgedCharacterActions blockEl={t.blockEl} reportEl={t.reportEl} />,
                  t.slot,
                  t.id,
                )
              : null;
          case 'char-sort-select':
            return createPortal(
              <BridgedCommentSortSelect nativeRoot={t.nativeRoot} />,
              t.slot,
              t.id,
            );
          case 'char-post-btn':
            return createPortal(
              <BridgedGlassButton nativeButton={t.nativeRoot} variant="post" />,
              t.slot,
              t.id,
            );
          case 'char-load-more':
            return createPortal(
              <BridgedGlassButton nativeButton={t.nativeRoot} variant="load-more" />,
              t.slot,
              t.id,
            );
        }
      })}
    </>
  );
}
