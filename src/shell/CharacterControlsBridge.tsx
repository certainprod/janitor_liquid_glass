import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  GlassActionButton,
  GlassButton,
  GlassButtonGroup,
  GlassButtonGroupItem,
  GlassButtonGroupSeparator,
} from '@/components/liquid-glass';
import {
  createSlotAfter,
  isInsideBridgeOverlay,
  REPLACED_ATTR,
  SLOT_ATTR,
} from './bridge-utils';

type CharSlotKind =
  | 'char-chat-cta'
  | 'char-actions'
  | 'char-post-btn';

interface CharPortalTarget {
  id: string;
  kind: CharSlotKind;
  slot: HTMLDivElement;
  nativeRoot: HTMLElement;
  blockEl?: HTMLElement;
  reportEl?: HTMLElement;
}

let nextCharSlotId = 1;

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
    const sync = () => {
      const next = readState();
      setState((prev) =>
        prev.label === next.label && prev.disabled === next.disabled ? prev : next,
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
    const sync = () => {
      const next = readLabels();
      setLabels((prev) =>
        prev.block === next.block && prev.report === next.report ? prev : next,
      );
    };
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
 * Bridges native action buttons (`Post comment`, `Post reply`)
 * to `GlassButton` while keeping React's native disabled state & click handlers.
 */
function BridgedGlassButton({
  nativeButton,
}: {
  nativeButton: HTMLElement;
}) {
  const readState = () => {
    const text = (nativeButton.textContent ?? '').replace(/\s+/g, ' ').trim();
    const disabled =
      nativeButton.hasAttribute('disabled') ||
      nativeButton.getAttribute('aria-disabled') === 'true';
    const isReply = /reply|ответ/i.test(text);
    return { text: text || 'Post comment', disabled, isReply };
  };

  const [state, setState] = useState(readState);

  useEffect(() => {
    const sync = () => {
      const next = readState();
      setState((prev) =>
        prev.text === next.text && prev.disabled === next.disabled && prev.isReply === next.isReply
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

      // 3. "Post comment" / "Post reply" -> GlassButton
      //    (Comment sort react-select and "Load more" stay native + CSS Tahoe Liquid Glass
      //     to eliminate WebGL2 snapshot click/hover stalls and preserve localized options.)
      document
        .querySelectorAll<HTMLElement>('[class*="_formControl_1fzes_"] button, form button[type="submit"]')
        .forEach((btn) => {
          if (btn.closest(`[${SLOT_ATTR}]`) || registry.has(btn)) return;
          const text = (btn.textContent ?? '').replace(/\s+/g, ' ').trim();
          if (!/^(?:Post (?:comment|reply)|Отправить(?: комментарий| ответ)?|Опубликовать|Ответить)$/i.test(text)) {
            return;
          }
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

      if (changed) {
        setTargets(Array.from(registry.values()));
      }
    };

    const IGNORED_MUTATION_SELECTOR =
      '.pp-cc-wrapper, [data-lg-exit-ghost], [data-lg-overlay-root], [role="tooltip"], .chakra-tooltip__content';

    const scheduleScan = (mutations?: MutationRecord[]) => {
      if (mutations && mutations.length > 0) {
        let relevant = false;
        for (const m of mutations) {
          if (isInsideBridgeOverlay(m.target)) continue;
          if (
            m.target instanceof Element &&
            (m.target.matches(IGNORED_MUTATION_SELECTOR) ||
              m.target.closest(IGNORED_MUTATION_SELECTOR))
          ) {
            continue;
          }
          if (m.removedNodes.length > 0 && registry.size > 0) {
            for (const node of m.removedNodes) {
              if (
                node instanceof HTMLElement &&
                !node.matches(IGNORED_MUTATION_SELECTOR) &&
                !node.closest(IGNORED_MUTATION_SELECTOR)
              ) {
                relevant = true;
                break;
              }
            }
            if (relevant) break;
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
          case 'char-post-btn':
            return createPortal(
              <BridgedGlassButton nativeButton={t.nativeRoot} />,
              t.slot,
              t.id,
            );
        }
      })}
    </>
  );
}
