export const MAX_CARD_TAG_ROWS = 4;
export const DEFAULT_CARD_DESC_LINES = 3;

const MAX_EXPANDED_DESC_LINES = 8;
const MAX_EXPANDED_TAG_ROWS = 6;
const DESC_LINE_HEIGHT_PX = 12 * 1.42;
const TAG_ROW_PITCH_PX = 27.5;
const DESC_LINES_VAR = '--lg-card-desc-lines';

const CARD_SELECTOR = '.pp-cc-wrapper';
const TITLE_SELECTOR = '.pp-cc-name';
const TAG_LIST_SELECTOR = '.pp-cc-tags .chakra-wrap__list, .pp-cc-tags ul';
const DESC_SELECTOR = '.pp-cc-description';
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

/**
 * Marks a card title container with `data-lg-title-clipped="true"` only when
 * its single-line text actually overflows horizontally, so short titles stay crisp.
 */
export function syncCardTitleState(title: HTMLElement): void {
  const clipped = title.clientWidth > 0 && title.scrollWidth > title.clientWidth + 1;
  if (clipped) {
    title.setAttribute(TITLE_CLIPPED_ATTR, 'true');
  } else {
    title.removeAttribute(TITLE_CLIPPED_ATTR);
  }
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

function measureNaturalDescLines(desc: HTMLElement): number {
  desc.style.setProperty('min-height', '0px', 'important');
  desc.style.setProperty('max-height', 'none', 'important');
  desc.style.setProperty('-webkit-line-clamp', 'unset', 'important');
  const naturalHeight = desc.scrollHeight;
  desc.style.removeProperty('min-height');
  desc.style.removeProperty('max-height');
  desc.style.removeProperty('-webkit-line-clamp');
  if (naturalHeight <= 0) return 0;
  return Math.max(1, Math.ceil((naturalHeight - 1) / DESC_LINE_HEIGHT_PX));
}

function processCard(card: HTMLElement): void {
  if (!card.isConnected) return;
  const title = card.querySelector<HTMLElement>(TITLE_SELECTOR);
  const desc = card.querySelector<HTMLElement>(DESC_SELECTOR);
  const tagList = card.querySelector<HTMLElement>(TAG_LIST_SELECTOR);

  if (title) {
    syncCardTitleState(title);
  }

  if (tagList) {
    restoreTagList(tagList);
  }
  const naturalTagRows = tagList ? countVisibleRows(tagList) : 0;

  let isDescEmpty = true;
  let naturalDescLines = 0;
  if (desc) {
    desc.style.removeProperty(DESC_LINES_VAR);
    const hasText = (desc.textContent ?? '').trim().length > 0;
    const hasMedia = !hasText && desc.querySelector(DESC_MEDIA_SELECTOR) !== null;
    isDescEmpty = !hasText && !hasMedia;
    if (hasMedia) {
      naturalDescLines = DEFAULT_CARD_DESC_LINES;
    } else if (hasText) {
      desc.removeAttribute(DESC_MEDIA_ATTR);
      naturalDescLines = measureNaturalDescLines(desc);
    }
  }

  const budget = computeCardBodyBudget(naturalDescLines, naturalTagRows, isDescEmpty);

  if (desc) {
    if (budget.descLines !== DEFAULT_CARD_DESC_LINES) {
      desc.style.setProperty(DESC_LINES_VAR, String(budget.descLines));
    } else {
      desc.style.removeProperty(DESC_LINES_VAR);
    }
    syncCardDescriptionState(desc);
  }

  if (tagList) {
    clampCardTagList(tagList, budget.maxTagRows);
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
  let rafId: number | null = null;
  let resizeTimer: number | null = null;
  let disposed = false;
  let isMutating = false;

  const flush = () => {
    rafId = null;
    if (disposed) return;

    const cards = Array.from(pendingCards);
    pendingCards.clear();

    isMutating = true;
    try {
      for (const card of cards) {
        processCard(card);
      }
    } finally {
      isMutating = false;
    }
  };

  const schedule = () => {
    if (disposed || rafId !== null) return;
    rafId = window.requestAnimationFrame(flush);
  };

  const enqueueSubtree = (root: HTMLElement) => {
    if (!root.isConnected) return;
    const closestCard = root.closest<HTMLElement>(CARD_SELECTOR);
    if (closestCard) {
      pendingCards.add(closestCard);
    }
    root.querySelectorAll<HTMLElement>(CARD_SELECTOR).forEach((card) => {
      pendingCards.add(card);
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
    if (resizeTimer !== null) {
      window.clearTimeout(resizeTimer);
    }
    resizeTimer = window.setTimeout(() => {
      resizeTimer = null;
      if (disposed) return;
      enqueueSubtree(document.body);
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
