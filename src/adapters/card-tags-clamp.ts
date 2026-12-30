export const MAX_CARD_TAG_ROWS = 4;
export const DEFAULT_CARD_DESC_LINES = 3;

const MAX_EXPANDED_DESC_LINES = 8;
const MAX_EXPANDED_TAG_ROWS = 6;
const DESC_LINE_HEIGHT_PX = 12 * 1.42;
const TAG_ROW_PITCH_PX = 27.5;
const DESC_LINES_VAR = '--lg-card-desc-lines';

const CARD_SELECTOR = '.pp-cc-wrapper, .profile-character-card-wrapper';
const TITLE_SELECTOR = '.pp-cc-name, [class*="_nameRow_"] > [class*="_name"]';
const TAG_LIST_SELECTOR = ':is(.pp-cc-tags, [class*="_tags_"]) :is(.chakra-wrap__list, ul, [class*="_tagsList_"])';
const DESC_SELECTOR = '.pp-cc-description, [class*="_descriptionMarkdown_"]';
const HIDDEN_ATTR = 'data-lg-tag-hidden';
const MORE_ATTR = 'data-lg-tag-more';
const TITLE_CLIPPED_ATTR = 'data-lg-title-clipped';
const DESC_EMPTY_ATTR = 'data-lg-desc-empty';
const DESC_CLIPPED_ATTR = 'data-lg-desc-clipped';
const DESC_MEDIA_ATTR = 'data-lg-desc-media';
const DESC_MEDIA_SELECTOR = 'img, picture, video';
const ROW_TOLERANCE_PX = 3;
const RESIZE_DEBOUNCE_MS = 120;

export interface CardBodyBudget {
  descLines: number;
  maxTagRows: number;
}

/**
 * Redistributes vertical space between the description and tag slots without
 * exceeding the baseline card height (`3` description lines + `4` tag rows):
 * - Fewer tags + long description -> expands description lines.
 * - Short/empty description + many tags -> grants extra tag rows.
 */
export function computeCardBodyBudget(
  naturalDescLines: number,
  naturalTagRows: number,
  isDescEmpty: boolean,
): CardBodyBudget {
  if (naturalTagRows < MAX_CARD_TAG_ROWS && !isDescEmpty && naturalDescLines > DEFAULT_CARD_DESC_LINES) {
    const unusedTagRows = MAX_CARD_TAG_ROWS - Math.max(1, naturalTagRows);
    const extraDescLines = Math.floor((unusedTagRows * TAG_ROW_PITCH_PX) / DESC_LINE_HEIGHT_PX);
    return {
      descLines: Math.min(MAX_EXPANDED_DESC_LINES, DEFAULT_CARD_DESC_LINES + extraDescLines),
      maxTagRows: MAX_CARD_TAG_ROWS,
    };
  }

  if (naturalTagRows > MAX_CARD_TAG_ROWS && (isDescEmpty || naturalDescLines < DEFAULT_CARD_DESC_LINES)) {
    const descLinesUsed = isDescEmpty ? 1 : Math.max(1, naturalDescLines);
    const freedDescPx = (DEFAULT_CARD_DESC_LINES - descLinesUsed) * DESC_LINE_HEIGHT_PX;
    const extraTagRows = Math.floor(freedDescPx / TAG_ROW_PITCH_PX);
    return {
      descLines: descLinesUsed,
      maxTagRows: Math.min(MAX_EXPANDED_TAG_ROWS, MAX_CARD_TAG_ROWS + extraTagRows),
    };
  }

  return {
    descLines: DEFAULT_CARD_DESC_LINES,
    maxTagRows: MAX_CARD_TAG_ROWS,
  };
}

function countVisibleRows(list: HTMLElement): number {
  const rowTops: number[] = [];
  for (const child of Array.from(list.children)) {
    if (!(child instanceof HTMLElement)) continue;
    if (child.hasAttribute(HIDDEN_ATTR)) continue;
    const top = child.offsetTop;
    if (!rowTops.some((t) => Math.abs(t - top) <= ROW_TOLERANCE_PX)) {
      rowTops.push(top);
    }
  }
  return rowTops.length;
}

function restoreTagList(list: HTMLElement): void {
  list.querySelectorAll(`[${MORE_ATTR}]`).forEach((el) => el.remove());
  for (const child of Array.from(list.children)) {
    if (!(child instanceof HTMLElement)) continue;
    if (child.hasAttribute(HIDDEN_ATTR)) {
      child.removeAttribute(HIDDEN_ATTR);
      child.style.removeProperty('display');
    }
  }
}

/**
 * Clamps a character card's tag list to at most `maxRows` rendered lines,
 * hiding overflowing items and appending a compact `+N` pill on the last row.
 */
export function clampCardTagList(
  list: HTMLElement,
  maxRows: number = MAX_CARD_TAG_ROWS,
): number {
  restoreTagList(list);

  const tags = Array.from(list.children).filter(
    (el): el is HTMLElement => el instanceof HTMLElement && !el.hasAttribute(MORE_ATTR),
  );
  if (tags.length <= 1 || maxRows < 1) return 0;
  if (countVisibleRows(list) <= maxRows) return 0;

  const moreItem = document.createElement('li');
  moreItem.className = 'chakra-wrap__listitem pp-cc-tags-wrap';
  moreItem.setAttribute(MORE_ATTR, 'true');

  const morePill = document.createElement('span');
  morePill.className = 'pp-cc-tags-item lg-tag-more-pill';
  moreItem.appendChild(morePill);
  list.appendChild(moreItem);

  let hiddenCount = 0;
  for (let i = tags.length - 1; i >= 1; i--) {
    const tag = tags[i];
    tag.setAttribute(HIDDEN_ATTR, 'true');
    tag.style.setProperty('display', 'none', 'important');
    hiddenCount++;
    morePill.textContent = `+${hiddenCount}`;
    if (countVisibleRows(list) <= maxRows) {
      break;
    }
  }

  return hiddenCount;
}

function applyTitleScrollVars(title: HTMLElement, clipped: boolean, overflow: number): void {
  if (clipped) {
    title.setAttribute(TITLE_CLIPPED_ATTR, 'true');
    const shift = Math.ceil(overflow) + 22;
    const dur = Math.max(1.6, Math.min(5.0, shift / 55)).toFixed(2);
    title.style.setProperty('--lg-title-scroll', `-${shift}px`);
    title.style.setProperty('--lg-title-scroll-dur', `${dur}s`);
  } else {
    title.removeAttribute(TITLE_CLIPPED_ATTR);
    title.style.removeProperty('--lg-title-scroll');
    title.style.removeProperty('--lg-title-scroll-dur');
  }
}

/**
 * Marks a card title container with `data-lg-title-clipped="true"` only when
 * its single-line text actually overflows horizontally, so short titles stay crisp.
 */
export function syncCardTitleState(title: HTMLElement): void {
  const overflow = title.scrollWidth - title.clientWidth;
  const clipped = title.clientWidth > 0 && overflow > 1;
  applyTitleScrollVars(title, clipped, overflow);
}

/**
 * Marks a card description container with:
 * - `data-lg-desc-media` when it has no text but contains an inline image/video banner.
 * - `data-lg-desc-empty` when it has neither text nor media (even if it holds `<p></p>`).
 * - `data-lg-desc-clipped` when its text content overflows the CSS clamp box.
 */
export function syncCardDescriptionState(desc: HTMLElement): void {
  const hasText = (desc.textContent ?? '').trim().length > 0;
  if (!hasText) {
    const hasMedia = desc.querySelector(DESC_MEDIA_SELECTOR) !== null;
    if (hasMedia) {
      desc.setAttribute(DESC_MEDIA_ATTR, 'true');
      desc.removeAttribute(DESC_EMPTY_ATTR);
      desc.removeAttribute(DESC_CLIPPED_ATTR);
      return;
    }
    desc.removeAttribute(DESC_MEDIA_ATTR);
    desc.setAttribute(DESC_EMPTY_ATTR, 'true');
    desc.removeAttribute(DESC_CLIPPED_ATTR);
    return;
  }

  desc.removeAttribute(DESC_MEDIA_ATTR);
  desc.removeAttribute(DESC_EMPTY_ATTR);
  const clipped = desc.clientHeight > 0 && desc.scrollHeight > desc.clientHeight + 2;
  if (clipped) {
    desc.setAttribute(DESC_CLIPPED_ATTR, 'true');
  } else {
    desc.removeAttribute(DESC_CLIPPED_ATTR);
  }
}

function countRowsFromTops(tops: number[]): number {
  const rowTops: number[] = [];
  for (const top of tops) {
    if (!rowTops.some((t) => Math.abs(t - top) <= ROW_TOLERANCE_PX)) {
      rowTops.push(top);
    }
  }
  return rowTops.length;
}

/**
 * Computes the largest prefix of `tags` whose pre-measured `offsetTop` values
 * span at most `maxRows` rows, returning the index of the first overflowing tag.
 */
function findFirstOverflowIndex(tops: number[], maxRows: number): number {
  const rowTops: number[] = [];
  for (let i = 0; i < tops.length; i++) {
    const top = tops[i];
    if (!rowTops.some((t) => Math.abs(t - top) <= ROW_TOLERANCE_PX)) {
      rowTops.push(top);
      if (rowTops.length > maxRows) {
        return i;
      }
    }
  }
  return tops.length;
}

interface CardBatchEntry {
  card: HTMLElement;
  title: HTMLElement | null;
  desc: HTMLElement | null;
  tagList: HTMLElement | null;
  tags: HTMLElement[];
  hasText: boolean;
  hasMedia: boolean;
  isDescEmpty: boolean;
  titleClipped: boolean;
  titleOverflow: number;
  initialDescClipped: boolean;
  tagTops: number[];
  naturalTagRows: number;
  naturalDescLines: number;
  budget: CardBodyBudget;
  morePill: HTMLSpanElement | null;
  hiddenCount: number;
  lastVisibleIdx: number;
}

/**
 * Processes an entire batch of character cards using strict read/write separation.
 * Skips temporary `desc` unclamping on the ~90% of cards whose budget is already
 * determined by `naturalTagRows` and the clamped `scrollHeight > clientHeight + 2` check.
 */
function processCardsBatch(cards: HTMLElement[]): void {
  const entries: CardBatchEntry[] = [];

  // Phase 1 (pure DOM WRITES): restore previously clamped tag lists & clear custom desc lines
  // without mutating `desc` inline clamp styles unnecessarily.
  for (const card of cards) {
    if (!card.isConnected) continue;
    const title = card.querySelector<HTMLElement>(TITLE_SELECTOR);
    const desc = card.querySelector<HTMLElement>(DESC_SELECTOR);
    const tagList = card.querySelector<HTMLElement>(TAG_LIST_SELECTOR);

    let tags: HTMLElement[] = [];
    if (tagList) {
      restoreTagList(tagList);
      tags = Array.from(tagList.children).filter(
        (el): el is HTMLElement => el instanceof HTMLElement && !el.hasAttribute(MORE_ATTR),
      );
    }

    let hasText = false;
    let hasMedia = false;
    let isDescEmpty = true;
    if (desc) {
      if (desc.style.getPropertyValue(DESC_LINES_VAR)) {
        desc.style.removeProperty(DESC_LINES_VAR);
      }
      hasText = (desc.textContent ?? '').trim().length > 0;
      hasMedia = !hasText && desc.querySelector(DESC_MEDIA_SELECTOR) !== null;
      isDescEmpty = !hasText && !hasMedia;
      if (hasText && desc.hasAttribute(DESC_MEDIA_ATTR)) {
        desc.removeAttribute(DESC_MEDIA_ATTR);
      }
    }

    entries.push({
      card,
      title,
      desc,
      tagList,
      tags,
      hasText,
      hasMedia,
      isDescEmpty,
      titleClipped: false,
      titleOverflow: 0,
      initialDescClipped: false,
      tagTops: [],
      naturalTagRows: 0,
      naturalDescLines: hasMedia ? DEFAULT_CARD_DESC_LINES : 0,
      budget: { descLines: DEFAULT_CARD_DESC_LINES, maxTagRows: MAX_CARD_TAG_ROWS },
      morePill: null,
      hiddenCount: 0,
      lastVisibleIdx: tags.length - 1,
    });
  }

  if (entries.length === 0) return;

  // Phase 2 (pure READS — ONE layout for all N cards): titles, tag row tops, clamped desc overflow.
  const toMeasureNatural: CardBatchEntry[] = [];
  for (const e of entries) {
    if (e.title) {
      const overflow = e.title.scrollWidth - e.title.clientWidth;
      e.titleOverflow = overflow;
      e.titleClipped = e.title.clientWidth > 0 && overflow > 1;
    }
    if (e.tags.length > 0) {
      e.tagTops = e.tags.map((tag) => tag.offsetTop);
      e.naturalTagRows = countRowsFromTops(e.tagTops);
    }
    if (e.desc && e.hasText) {
      const ch = e.desc.clientHeight;
      const sh = e.desc.scrollHeight;
      const overflowed = ch > 0 && sh > ch + 2;
      e.initialDescClipped = overflowed;

      if (e.naturalTagRows < MAX_CARD_TAG_ROWS && overflowed) {
        // Overflowing 3-line box proves naturalDescLines > DEFAULT_CARD_DESC_LINES;
        // computeCardBodyBudget only checks `naturalDescLines > DEFAULT_CARD_DESC_LINES`.
        e.naturalDescLines = DEFAULT_CARD_DESC_LINES + 1;
      } else if (e.naturalTagRows > MAX_CARD_TAG_ROWS && !overflowed) {
        // 5+ tag rows with a non-overflowing text desc: need natural height to distinguish 1-2 lines vs 3 lines.
        toMeasureNatural.push(e);
      } else {
        e.naturalDescLines = DEFAULT_CARD_DESC_LINES;
      }
    }
  }

  // Phase 2b (ONLY for the small subset with >4 tag rows AND short text desc):
  // batch-unclamp -> batch-read -> batch-restore.
  if (toMeasureNatural.length > 0) {
    for (const e of toMeasureNatural) {
      e.desc!.style.setProperty('min-height', '0px', 'important');
      e.desc!.style.setProperty('max-height', 'none', 'important');
      e.desc!.style.setProperty('-webkit-line-clamp', 'unset', 'important');
    }
    for (const e of toMeasureNatural) {
      const naturalHeight = e.desc!.scrollHeight;
      e.naturalDescLines =
        naturalHeight <= 0 ? 0 : Math.max(1, Math.ceil((naturalHeight - 1) / DESC_LINE_HEIGHT_PX));
    }
    for (const e of toMeasureNatural) {
      e.desc!.style.removeProperty('min-height');
      e.desc!.style.removeProperty('max-height');
      e.desc!.style.removeProperty('-webkit-line-clamp');
    }
  }

  // Phase 3 (pure WRITES): compute budgets, apply title/desc flags & `--lg-card-desc-lines`,
  // and hide overflowing tags in one pass from pre-measured `tagTops`.
  const clampedEntries: CardBatchEntry[] = [];
  const recheckDescEntries: CardBatchEntry[] = [];

  for (const e of entries) {
    e.budget = computeCardBodyBudget(e.naturalDescLines, e.naturalTagRows, e.isDescEmpty);

    if (e.title) {
      applyTitleScrollVars(e.title, e.titleClipped, e.titleOverflow);
    }

    if (e.desc) {
      const customLines = e.budget.descLines !== DEFAULT_CARD_DESC_LINES;
      if (customLines) {
        e.desc.style.setProperty(DESC_LINES_VAR, String(e.budget.descLines));
      } else {
        e.desc.style.removeProperty(DESC_LINES_VAR);
      }

      if (!e.hasText) {
        if (e.hasMedia) {
          e.desc.setAttribute(DESC_MEDIA_ATTR, 'true');
          e.desc.removeAttribute(DESC_EMPTY_ATTR);
          e.desc.removeAttribute(DESC_CLIPPED_ATTR);
        } else {
          e.desc.removeAttribute(DESC_MEDIA_ATTR);
          e.desc.setAttribute(DESC_EMPTY_ATTR, 'true');
          e.desc.removeAttribute(DESC_CLIPPED_ATTR);
        }
      } else {
        e.desc.removeAttribute(DESC_MEDIA_ATTR);
        e.desc.removeAttribute(DESC_EMPTY_ATTR);
        if (customLines) {
          // Box height changed via `--lg-card-desc-lines`: re-measure clip state in Phase 4.
          recheckDescEntries.push(e);
        } else if (e.initialDescClipped) {
          e.desc.setAttribute(DESC_CLIPPED_ATTR, 'true');
        } else {
          e.desc.removeAttribute(DESC_CLIPPED_ATTR);
        }
      }
    }

    if (e.tagList && e.tags.length > 1 && e.budget.maxTagRows >= 1 && e.naturalTagRows > e.budget.maxTagRows) {
      const firstOverflow = Math.max(1, findFirstOverflowIndex(e.tagTops, e.budget.maxTagRows));
      for (let i = firstOverflow; i < e.tags.length; i++) {
        e.tags[i].setAttribute(HIDDEN_ATTR, 'true');
        e.tags[i].style.setProperty('display', 'none', 'important');
      }
      e.hiddenCount = e.tags.length - firstOverflow;
      e.lastVisibleIdx = firstOverflow - 1;

      const moreItem = document.createElement('li');
      moreItem.className = 'chakra-wrap__listitem pp-cc-tags-wrap';
      moreItem.setAttribute(MORE_ATTR, 'true');

      const morePill = document.createElement('span');
      morePill.className = 'pp-cc-tags-item lg-tag-more-pill';
      morePill.textContent = `+${e.hiddenCount}`;
      moreItem.appendChild(morePill);
      e.tagList.appendChild(moreItem);
      e.morePill = morePill;
      clampedEntries.push(e);
    }
  }

  // Phase 4 (batched READ + WRITE): only re-read desc clip state for cards whose
  // `--lg-card-desc-lines` actually changed, and verify `+N` pill row fit on clamped cards.
  const descClipResults: Array<[HTMLElement, boolean]> = [];
  for (const e of recheckDescEntries) {
    const clipped = e.desc!.clientHeight > 0 && e.desc!.scrollHeight > e.desc!.clientHeight + 2;
    descClipResults.push([e.desc!, clipped]);
  }

  let needingTrim = clampedEntries.filter(
    (e) => e.tagList !== null && countVisibleRows(e.tagList) > e.budget.maxTagRows,
  );

  for (const [desc, clipped] of descClipResults) {
    if (clipped) {
      desc.setAttribute(DESC_CLIPPED_ATTR, 'true');
    } else {
      desc.removeAttribute(DESC_CLIPPED_ATTR);
    }
  }

  // Batched trim fixup: in practice at most 1–2 passes (only for cards where the `+N` pill wrapped).
  let safety = 0;
  while (needingTrim.length > 0 && safety++ < 16) {
    const nextCheck: CardBatchEntry[] = [];
    for (const e of needingTrim) {
      if (e.lastVisibleIdx < 1 || !e.morePill) continue;
      const tag = e.tags[e.lastVisibleIdx];
      tag.setAttribute(HIDDEN_ATTR, 'true');
      tag.style.setProperty('display', 'none', 'important');
      e.lastVisibleIdx--;
      e.hiddenCount++;
      e.morePill.textContent = `+${e.hiddenCount}`;
      nextCheck.push(e);
    }
    needingTrim = nextCheck.filter(
      (e) => e.tagList !== null && countVisibleRows(e.tagList) > e.budget.maxTagRows,
    );
  }
}

/**
 * Keeps character cards across catalog/profile grids uniform:
 * - Clamps tag lists to 4 real rendered rows with a `+N` overflow pill.
 * - Flags empty and truncated descriptions for CSS placeholder/fade styling.
 */
export function installCardTagsClamp(): () => void {
  if (typeof document === 'undefined' || typeof window === 'undefined') {
    return () => undefined;
  }

  const pendingCards = new Set<HTMLElement>();
  const processedCards = new WeakSet<HTMLElement>();
  let rafId: number | null = null;
  let resizeTimer: number | null = null;
  let lastWindowWidth = window.innerWidth;
  let disposed = false;
  let isMutating = false;

  const flush = () => {
    rafId = null;
    if (disposed) return;

    const cards = Array.from(pendingCards);
    pendingCards.clear();

    isMutating = true;
    try {
      processCardsBatch(cards);
      for (const card of cards) {
        if (card.isConnected) processedCards.add(card);
      }
    } finally {
      isMutating = false;
    }
  };

  const schedule = () => {
    if (disposed || rafId !== null) return;
    rafId = window.requestAnimationFrame(flush);
  };

  const enqueueSubtree = (root: HTMLElement, forceReprocess = false) => {
    if (!root.isConnected) return;
    const closestCard = root.closest<HTMLElement>(CARD_SELECTOR);
    if (closestCard) {
      if (
        forceReprocess ||
        !processedCards.has(closestCard) ||
        root.matches(`${TITLE_SELECTOR}, ${DESC_SELECTOR}, .pp-cc-tags, ${TAG_LIST_SELECTOR}`) ||
        root.closest(`${TITLE_SELECTOR}, ${DESC_SELECTOR}, .pp-cc-tags`) !== null ||
        (root.childElementCount > 0 &&
          root.querySelector(`${TITLE_SELECTOR}, ${DESC_SELECTOR}, .pp-cc-tags`) !== null)
      ) {
        pendingCards.add(closestCard);
      }
      return;
    }
    root.querySelectorAll<HTMLElement>(CARD_SELECTOR).forEach((card) => {
      if (forceReprocess || !processedCards.has(card)) {
        pendingCards.add(card);
      }
    });
  };

  const mo = new MutationObserver((mutations) => {
    if (disposed || isMutating) return;
    let queued = false;
    for (const m of mutations) {
      for (const node of m.addedNodes) {
        if (!(node instanceof HTMLElement)) continue;
        if (
          node.hasAttribute(MORE_ATTR) ||
          node.hasAttribute('data-lg-overlay-root') ||
          node.hasAttribute('data-lg-exit-ghost') ||
          node.closest('[data-lg-overlay-root], [data-lg-exit-ghost]')
        ) {
          continue;
        }
        enqueueSubtree(node);
        queued = true;
      }
    }
    if (queued && pendingCards.size > 0) {
      schedule();
    }
  });

  const onResize = () => {
    if (disposed) return;
    const nextWidth = window.innerWidth;
    if (nextWidth === lastWindowWidth) return;
    lastWindowWidth = nextWidth;
    if (resizeTimer !== null) {
      window.clearTimeout(resizeTimer);
    }
    resizeTimer = window.setTimeout(() => {
      resizeTimer = null;
      if (disposed) return;
      enqueueSubtree(document.body, true);
      if (pendingCards.size > 0) schedule();
    }, RESIZE_DEBOUNCE_MS);
  };

  mo.observe(document.body, { childList: true, subtree: true });
  window.addEventListener('resize', onResize, { passive: true });

  enqueueSubtree(document.body);
  if (pendingCards.size > 0) {
    schedule();
  }

  return () => {
    disposed = true;
    mo.disconnect();
    window.removeEventListener('resize', onResize);
    if (rafId !== null) {
      window.cancelAnimationFrame(rafId);
      rafId = null;
    }
    if (resizeTimer !== null) {
      window.clearTimeout(resizeTimer);
      resizeTimer = null;
    }
    pendingCards.clear();

    document.querySelectorAll<HTMLElement>(TAG_LIST_SELECTOR).forEach(restoreTagList);
    document.querySelectorAll<HTMLElement>(`[${TITLE_CLIPPED_ATTR}]`).forEach((el) => {
      el.removeAttribute(TITLE_CLIPPED_ATTR);
    });
    document
      .querySelectorAll<HTMLElement>(`[${DESC_EMPTY_ATTR}], [${DESC_CLIPPED_ATTR}], [${DESC_MEDIA_ATTR}]`)
      .forEach((el) => {
        el.removeAttribute(DESC_EMPTY_ATTR);
        el.removeAttribute(DESC_CLIPPED_ATTR);
        el.removeAttribute(DESC_MEDIA_ATTR);
        el.style.removeProperty(DESC_LINES_VAR);
      });
    document.querySelectorAll<HTMLElement>(DESC_SELECTOR).forEach((el) => {
      el.style.removeProperty(DESC_LINES_VAR);
    });
  };
}
