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
  hiddenHeaderEl?: HTMLElement;
  isFooter?: boolean;
  blockEl?: HTMLElement;
  reportEl?: HTMLElement;
}

const CHAR_HEADER_HIDDEN_ATTR = 'data-lg-char-header-hidden';
const CHAR_ACTIONS_FOOTER_ATTR = 'data-lg-char-actions-footer';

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
 * with gooey droplet merge on click and smooth hover marquee when the
 * character name is wider than the button interior.
 */
function BridgedChatActionButton({ nativeButton }: { nativeButton: HTMLElement }) {
  const readState = () => ({
    label: (nativeButton.textContent ?? '').replace(/\s+/g, ' ').trim() || 'Chat',
    disabled:
      nativeButton.hasAttribute('disabled') ||
      nativeButton.getAttribute('aria-disabled') === 'true',
  });

  const [state, setState] = useState(readState);
  const wrapRef = React.useRef<HTMLSpanElement>(null);
  const measureRef = React.useRef<HTMLSpanElement>(null);
  const [marquee, setMarquee] = useState<{ maxWidth: number; shift: number; dur: number } | null>(null);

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

  useEffect(() => {
    const wrap = wrapRef.current;
    const measure = measureRef.current;
    if (!wrap || !measure) return;

    const update = () => {
      const btn = wrap.querySelector<HTMLElement>('button[data-glass-host]');
      if (!btn || btn.clientWidth <= 0) return;
      // GlassActionButton size="lg": paddingLeft (24px) + apart droplet+gap (78px) = 102px
      const available = Math.max(0, Math.floor(btn.clientWidth - 102));
      const fullWidth = Math.ceil(measure.getBoundingClientRect().width);
      const overflow = fullWidth - available;
      if (available > 0 && overflow > 2) {
        const shift = overflow + 8;
        const dur = Number(Math.max(1.4, Math.min(5.0, shift / 48)).toFixed(2));
        setMarquee((prev) =>
          prev && prev.maxWidth === available && prev.shift === shift && prev.dur === dur
            ? prev
            : { maxWidth: available, shift, dur },
        );
      } else {
        setMarquee((prev) => (prev === null ? prev : null));
      }
    };

    update();
    const ro = new ResizeObserver(update);
    const btn = wrap.querySelector<HTMLElement>('button[data-glass-host]');
    if (btn) ro.observe(btn);
    ro.observe(measure);
    return () => ro.disconnect();
  }, [state.label]);

  const labelStyle = marquee
    ? ({
        width: `${marquee.maxWidth}px`,
        '--lg-cta-scroll': `-${marquee.shift}px`,
        '--lg-cta-scroll-dur': `${marquee.dur}s`,
      } as React.CSSProperties)
    : undefined;

  return (
    <span ref={wrapRef} className="lg-cta-bridge-wrap">
      <span ref={measureRef} className="lg-cta-label-measure" aria-hidden="true">
        {state.label}
      </span>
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
        <span
          className="lg-cta-label-viewport"
          data-lg-cta-clipped={marquee ? 'true' : undefined}
          style={labelStyle}
        >
          <span className="lg-cta-label-text">{state.label}</span>
        </span>
      </GlassActionButton>
    </span>
  );
}

/**
 * "Block" + "Report" actions merged into one `GlassButtonGroup` toolbar.
 */
function BridgedCharacterActions({
  blockEl,
  reportEl,
  inFooter = false,
}: {
  blockEl: HTMLElement;
  reportEl: HTMLElement;
  inFooter?: boolean;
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

  const group = (
    <GlassButtonGroup
      aria-label="Character actions"
      size={inFooter ? 'sm' : 'md'}
      material="clear"
      tint={inFooter ? 0.035 : 0.05}
      className="!text-white"
    >
      <GlassButtonGroupItem
        onClick={() => clickNative(blockEl)}
        className="gap-1.5 text-white/75 hover:text-white"
      >
        <BlockIcon />
        <span>{labels.block}</span>
      </GlassButtonGroupItem>
      <GlassButtonGroupSeparator />
      <GlassButtonGroupItem
        onClick={() => clickNative(reportEl)}
        className="gap-1.5 text-rose-300/90 hover:text-rose-200"
      >
        <ReportIcon />
        <span>{labels.report}</span>
      </GlassButtonGroupItem>
    </GlassButtonGroup>
  );

  if (!inFooter) return group;

  return (
    <>
      <span className="lg-char-mod-label">Модерация</span>
      {group}
    </>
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

const CHAR_TITLE_SPLIT_PREFIX_RE = /^([^|:—–]{2,28}?)\s*[|:—–]\s*(.+)$/;
const CHAR_TITLE_SPLIT_SUFFIX_RE = /^(.+?)\s*\|\s*([^|]{2,28})$/;
const CHAR_TITLE_SPLIT_ATTR = 'data-lg-title-split';
const CHAR_TITLE_LEN_ATTR = 'data-lg-title-len';

function applyHeroTitleLayout(titleEl: HTMLElement): string | null {
  if (titleEl.hasAttribute(CHAR_TITLE_SPLIT_ATTR) || titleEl.hasAttribute(CHAR_TITLE_LEN_ATTR)) {
    return null;
  }
  const raw = (titleEl.textContent ?? '').replace(/\s+/g, ' ').trim();
  if (!raw) return null;

  titleEl.setAttribute('title', raw);

  const prefixMatch = raw.match(CHAR_TITLE_SPLIT_PREFIX_RE);
  const suffixMatch = !prefixMatch ? raw.match(CHAR_TITLE_SPLIT_SUFFIX_RE) : null;
  const eyebrowText = prefixMatch ? prefixMatch[1].trim() : suffixMatch ? suffixMatch[2].trim() : null;
  const mainText = prefixMatch ? prefixMatch[2].trim() : suffixMatch ? suffixMatch[1].trim() : null;

  if (eyebrowText && mainText) {
    const eyebrow = document.createElement('span');
    eyebrow.className = 'lg-char-title-eyebrow';
    eyebrow.textContent = eyebrowText;

    const main = document.createElement('span');
    main.className = 'lg-char-title-main';
    main.textContent = mainText;

    titleEl.replaceChildren(eyebrow, main);
    titleEl.setAttribute(CHAR_TITLE_SPLIT_ATTR, 'true');
    const mainLen = mainText.length > 42 ? 'long' : mainText.length > 26 ? 'med' : 'short';
    titleEl.setAttribute(CHAR_TITLE_LEN_ATTR, mainLen);
  } else {
    const lenBucket = raw.length > 42 ? 'long' : raw.length > 26 ? 'med' : 'short';
    titleEl.setAttribute(CHAR_TITLE_LEN_ATTR, lenBucket);
  }
  return raw;
}

function restoreHeroTitleLayout(titleEl: HTMLElement, raw: string): void {
  if (titleEl.hasAttribute(CHAR_TITLE_SPLIT_ATTR)) {
    titleEl.textContent = raw;
    titleEl.removeAttribute(CHAR_TITLE_SPLIT_ATTR);
  }
  titleEl.removeAttribute(CHAR_TITLE_LEN_ATTR);
}

/**
 * Scans the character detail page DOM (`/characters/<slug>`) and bridges
 * primary controls to real WebGL2 Liquid Glass components via React Portals.
 */
export function CharacterControlsBridge() {
  const [targets, setTargets] = useState<CharPortalTarget[]>([]);

  useEffect(() => {
    const registry = new Map<HTMLElement, CharPortalTarget>();
    const enhancedTitles = new Map<HTMLElement, string>();
    let rafId: number | null = null;

    const scan = () => {
      rafId = null;
      let changed = false;

      for (const [nativeRoot, entry] of Array.from(registry.entries())) {
        if (!nativeRoot.isConnected || !entry.slot.isConnected) {
          nativeRoot.removeAttribute(REPLACED_ATTR);
          entry.hiddenHeaderEl?.removeAttribute(CHAR_HEADER_HIDDEN_ATTR);
          entry.slot.remove();
          registry.delete(nativeRoot);
          changed = true;
        }
      }

      for (const [titleEl, raw] of Array.from(enhancedTitles.entries())) {
        if (!titleEl.isConnected) {
          restoreHeroTitleLayout(titleEl, raw);
          enhancedTitles.delete(titleEl);
        }
      }

      // 0. Hero card title (`_title_isbad_` / `_titleReddit_isbad_` / themed variants) -> layout A4 (split eyebrow/name, centered)
      document
        .querySelectorAll<HTMLElement>(
          ':is(.character-card-box:not([class*="_avatarRow"]), [class*="_card"][class*="_isbad_"]) :is([class*="_title_isbad_"], [class*="_title"][class*="_isbad_"])',
        )
        .forEach((titleEl) => {
          if (enhancedTitles.has(titleEl)) return;
          const raw = applyHeroTitleLayout(titleEl);
          if (raw !== null) {
            enhancedTitles.set(titleEl, raw);
          }
        });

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

      // 2. "Block" + "Report" toolbar -> GlassButtonGroup relocated to left card footer (layout A2)
      document.querySelectorAll<HTMLElement>('[class*="_actions_kkcf6_"]').forEach((bar) => {
        if (bar.closest(`[${SLOT_ATTR}]`) || registry.has(bar)) return;
        const blockEl = bar.querySelector<HTMLElement>('[class*="_blockAction_"]');
        const reportEl = bar.querySelector<HTMLElement>('button[class*="_buttonRed_"]');
        if (!blockEl || !reportEl) return;

        const leftFooterHost =
          document.querySelector<HTMLElement>(
            ':is(.character-card-box:not([class*="_avatarRow"]), [class*="_card"][class*="_isbad_"]) [class*="_actions"][class*="_isbad_"]',
          ) ??
          document.querySelector<HTMLElement>(
            ':is(.character-card-box:not([class*="_avatarRow"]), [class*="_card"][class*="_isbad_"]) :is(.character-card-stack, [class*="_stack"][class*="_isbad_"])',
          );

        bar.setAttribute(REPLACED_ATTR, 'true');

        let slot: HTMLDivElement;
        let hiddenHeaderEl: HTMLElement | undefined;
        let isFooter = false;

        if (leftFooterHost) {
          slot = document.createElement('div');
          slot.setAttribute(SLOT_ATTR, 'char-actions');
          slot.setAttribute(CHAR_ACTIONS_FOOTER_ATTR, 'true');
          leftFooterHost.appendChild(slot);
          isFooter = true;

          const headerRoot = bar.closest<HTMLElement>('[class*="_root_kkcf6_"]');
          const headerRow = bar.closest<HTMLElement>('[class*="_header_kkcf6_"]');
          const hideTarget =
            headerRoot && headerRow && headerRoot.children.length === 1
              ? headerRoot
              : headerRow ?? headerRoot;
          if (hideTarget) {
            hideTarget.setAttribute(CHAR_HEADER_HIDDEN_ATTR, 'true');
            hiddenHeaderEl = hideTarget;
          }
        } else {
          slot = createSlotAfter(bar, 'char-actions');
        }

        registry.set(bar, {
          id: `lg-char-${nextCharSlotId++}`,
          kind: 'char-actions',
          slot,
          nativeRoot: bar,
          hiddenHeaderEl,
          isFooter,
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
        entry.hiddenHeaderEl?.removeAttribute(CHAR_HEADER_HIDDEN_ATTR);
        entry.slot.remove();
      }
      for (const [titleEl, raw] of enhancedTitles.entries()) {
        restoreHeroTitleLayout(titleEl, raw);
      }
      enhancedTitles.clear();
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
                  <BridgedCharacterActions
                    blockEl={t.blockEl}
                    reportEl={t.reportEl}
                    inFooter={t.isFooter}
                  />,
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
