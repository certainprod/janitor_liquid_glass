import { describe, expect, it, beforeEach, vi } from 'vitest';
import {
  MAX_CARD_TAG_ROWS,
  clampCardTagList,
  computeCardBodyBudget,
  syncCardDescriptionState,
  syncCardTitleState,
  installCardTagsClamp,
} from '@/adapters/card-tags-clamp';

function mockRowLayout(list: HTMLElement, tagsPerRow: number, rowHeight = 26): void {
  const assignOffsets = () => {
    let visibleIdx = 0;
    for (const child of Array.from(list.children) as HTMLElement[]) {
      const hidden = child.hasAttribute('data-lg-tag-hidden');
      const row = hidden ? 0 : Math.floor(visibleIdx / tagsPerRow);
      Object.defineProperty(child, 'offsetTop', {
        configurable: true,
        get: () => {
          // Recompute dynamically based on current visible siblings before this child
          let idx = 0;
          for (const sib of Array.from(list.children) as HTMLElement[]) {
            if (sib.hasAttribute('data-lg-tag-hidden')) continue;
            if (sib === child) return Math.floor(idx / tagsPerRow) * rowHeight;
            idx++;
          }
          return row * rowHeight;
        },
      });
      if (!hidden) visibleIdx++;
    }
  };
  assignOffsets();

  // Also ensure dynamically appended children (like +N pill) get dynamic offsetTop
  const origAppend = list.appendChild.bind(list);
  list.appendChild = (<T extends Node>(node: T): T => {
    const res = origAppend(node);
    if (node instanceof HTMLElement) {
      Object.defineProperty(node, 'offsetTop', {
        configurable: true,
        get: () => {
          let idx = 0;
          for (const sib of Array.from(list.children) as HTMLElement[]) {
            if (sib.hasAttribute('data-lg-tag-hidden')) continue;
            if (sib === node) return Math.floor(idx / tagsPerRow) * rowHeight;
            idx++;
          }
          return 0;
        },
      });
    }
    return res;
  }) as typeof list.appendChild;
}

function createTagList(count: number): HTMLUListElement {
  const ul = document.createElement('ul');
  ul.className = 'chakra-wrap__list';
  for (let i = 0; i < count; i++) {
    const li = document.createElement('li');
    li.className = 'chakra-wrap__listitem pp-cc-tags-wrap';
    li.innerHTML = `<span class="pp-cc-tags-item">Tag ${i + 1}</span>`;
    ul.appendChild(li);
  }
  return ul;
}

describe('card-tags-clamp', () => {
  beforeEach(() => {
    document.body.innerHTML = '';
  });

  it('leaves tag lists with <= 4 rows untouched with no +N pill', () => {
    const ul = createTagList(8); // 8 tags / 2 per row = 4 rows
    document.body.appendChild(ul);
    mockRowLayout(ul, 2);

    const hidden = clampCardTagList(ul, MAX_CARD_TAG_ROWS);
    expect(hidden).toBe(0);
    expect(ul.querySelector('[data-lg-tag-more]')).toBeNull();
    expect(ul.querySelectorAll('[data-lg-tag-hidden]').length).toBe(0);
  });

  it('clamps tag lists exceeding 4 rows and places exact +N pill on row 4', () => {
    const ul = createTagList(11); // 11 tags / 2 per row = 6 rows
    document.body.appendChild(ul);
    mockRowLayout(ul, 2);

    const hidden = clampCardTagList(ul, 4);
    // 4 rows * 2 slots = 8 total slots -> 7 visible tags + 1 (+4) pill = 8 items
    expect(hidden).toBe(4);
    expect(ul.querySelectorAll('[data-lg-tag-hidden="true"]').length).toBe(4);

    const more = ul.querySelector<HTMLElement>('[data-lg-tag-more="true"]');
    expect(more).not.toBeNull();
    expect(more?.textContent).toBe('+4');
    // +N pill sits on row 4 (index 3 -> 3 * 26 = 78)
    expect(more?.offsetTop).toBe(78);
  });

  it('is idempotent and restores hidden tags when container widens', () => {
    const ul = createTagList(11);
    document.body.appendChild(ul);
    mockRowLayout(ul, 2);

    expect(clampCardTagList(ul, 4)).toBe(4);
    // Re-running must produce identical result and a single +N pill
    expect(clampCardTagList(ul, 4)).toBe(4);
    expect(ul.querySelectorAll('[data-lg-tag-more="true"]').length).toBe(1);

    // Widen container: now 3 tags per row -> 11 tags fit in 4 rows (ceil(11/3) = 4)
    mockRowLayout(ul, 3);
    expect(clampCardTagList(ul, 4)).toBe(0);
    expect(ul.querySelector('[data-lg-tag-more="true"]')).toBeNull();
    expect(ul.querySelectorAll('[data-lg-tag-hidden="true"]').length).toBe(0);
  });

  it('detects empty descriptions (including empty <p>) and clipped descriptions', () => {
    const emptyDesc = document.createElement('div');
    emptyDesc.className = 'pp-cc-description';
    emptyDesc.innerHTML = '<p>   </p>';
    document.body.appendChild(emptyDesc);

    syncCardDescriptionState(emptyDesc);
    expect(emptyDesc.getAttribute('data-lg-desc-empty')).toBe('true');
    expect(emptyDesc.hasAttribute('data-lg-desc-clipped')).toBe(false);

    const longDesc = document.createElement('div');
    longDesc.className = 'pp-cc-description';
    longDesc.innerHTML = '<p>Long character description text that overflows 3 lines.</p>';
    Object.defineProperty(longDesc, 'scrollHeight', { configurable: true, value: 120 });
    Object.defineProperty(longDesc, 'clientHeight', { configurable: true, value: 52 });
    document.body.appendChild(longDesc);

    syncCardDescriptionState(longDesc);
    expect(longDesc.hasAttribute('data-lg-desc-empty')).toBe(false);
    expect(longDesc.getAttribute('data-lg-desc-clipped')).toBe('true');

    const shortDesc = document.createElement('div');
    shortDesc.className = 'pp-cc-description';
    shortDesc.innerHTML = '<p>Short line.</p>';
    Object.defineProperty(shortDesc, 'scrollHeight', { configurable: true, value: 52 });
    Object.defineProperty(shortDesc, 'clientHeight', { configurable: true, value: 52 });
    document.body.appendChild(shortDesc);

    syncCardDescriptionState(shortDesc);
    expect(shortDesc.hasAttribute('data-lg-desc-empty')).toBe(false);
    expect(shortDesc.hasAttribute('data-lg-desc-clipped')).toBe(false);
  });

  it('installs on existing cards and cleans up all DOM mutations on dispose', () => {
    const card = document.createElement('div');
    card.className = 'pp-cc-wrapper';
    const desc = document.createElement('div');
    desc.className = 'pp-cc-description';
    desc.innerHTML = '<p></p>';
    const tagsWrap = document.createElement('div');
    tagsWrap.className = 'pp-cc-tags';
    const ul = createTagList(12); // Empty desc frees 2 lines -> 5 tag rows allowed (10 slots) -> 9 visible + (+3) pill
    mockRowLayout(ul, 2);
    tagsWrap.appendChild(ul);
    card.appendChild(desc);
    card.appendChild(tagsWrap);
    document.body.appendChild(card);

    vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => {
      cb(0);
      return 1;
    });

    const dispose = installCardTagsClamp();

    expect(desc.getAttribute('data-lg-desc-empty')).toBe('true');
    expect(desc.style.getPropertyValue('--lg-card-desc-lines')).toBe('1');
    expect(ul.querySelector('[data-lg-tag-more="true"]')?.textContent).toBe('+3');

    dispose();

    expect(desc.hasAttribute('data-lg-desc-empty')).toBe(false);
    expect(desc.style.getPropertyValue('--lg-card-desc-lines')).toBe('');
    expect(ul.querySelector('[data-lg-tag-more="true"]')).toBeNull();
    expect(ul.querySelectorAll('[data-lg-tag-hidden="true"]').length).toBe(0);
    vi.restoreAllMocks();
  });

  it('redistributes vertical budget between description lines and tag rows without growing cards', () => {
    // 1 tag row + long description (7 lines) -> expands description to 7 lines
    expect(computeCardBodyBudget(7, 1, false)).toEqual({ descLines: 7, maxTagRows: 4 });
    // 2 tag rows + long description (7 lines) -> expands description to 6 lines
    expect(computeCardBodyBudget(7, 2, false)).toEqual({ descLines: 6, maxTagRows: 4 });
    // 3 tag rows + long description (7 lines) -> expands description to 4 lines
    expect(computeCardBodyBudget(7, 3, false)).toEqual({ descLines: 4, maxTagRows: 4 });
    // Empty description + 6 tag rows -> shrinks desc to 1 line, grants 5 tag rows
    expect(computeCardBodyBudget(0, 6, true)).toEqual({ descLines: 1, maxTagRows: 5 });
    // 1-line description + 6 tag rows -> shrinks desc to 1 line, grants 5 tag rows
    expect(computeCardBodyBudget(1, 6, false)).toEqual({ descLines: 1, maxTagRows: 5 });
    // Balanced card -> keeps default 3 lines / 4 tag rows
    expect(computeCardBodyBudget(4, 5, false)).toEqual({ descLines: 3, maxTagRows: 4 });
  });

  it('sets data-lg-title-clipped only when card title overflows horizontally and clears it on dispose', () => {
    const card = document.createElement('div');
    card.className = 'pp-cc-wrapper';
    const title = document.createElement('div');
    title.className = 'pp-cc-name';
    title.textContent = 'Very Long Character Title That Overflows Horizontally';
    Object.defineProperty(title, 'scrollWidth', { configurable: true, value: 320 });
    Object.defineProperty(title, 'clientWidth', { configurable: true, value: 190 });
    card.appendChild(title);
    document.body.appendChild(card);

    syncCardTitleState(title);
    expect(title.getAttribute('data-lg-title-clipped')).toBe('true');

    // Short title fitting cleanly removes attribute
    Object.defineProperty(title, 'scrollWidth', { configurable: true, value: 190 });
    syncCardTitleState(title);
    expect(title.hasAttribute('data-lg-title-clipped')).toBe(false);

    // Full lifecycle via installCardTagsClamp + dispose cleanup
    Object.defineProperty(title, 'scrollWidth', { configurable: true, value: 260 });
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => {
      cb(0);
      return 1;
    });
    const dispose = installCardTagsClamp();
    expect(title.getAttribute('data-lg-title-clipped')).toBe('true');

    dispose();
    expect(title.hasAttribute('data-lg-title-clipped')).toBe(false);
    vi.restoreAllMocks();
  });

  it('marks image-only descriptions with data-lg-desc-media instead of data-lg-desc-empty and cleans up on dispose', () => {
    const card = document.createElement('div');
    card.className = 'pp-cc-wrapper';
    const desc = document.createElement('div');
    desc.className = 'pp-cc-description';
    desc.innerHTML = '<p><span class="_imageFrame_"><img src="https://example.com/banner.webp" alt=""></span></p>';
    const tagsWrap = document.createElement('div');
    tagsWrap.className = 'pp-cc-tags';
    const ul = createTagList(10); // 5 rows -> should stay at default 4 rows (not shrink media desc to 1 line)
    mockRowLayout(ul, 2);
    tagsWrap.appendChild(ul);
    card.appendChild(desc);
    card.appendChild(tagsWrap);
    document.body.appendChild(card);

    vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => {
      cb(0);
      return 1;
    });

    const dispose = installCardTagsClamp();

    expect(desc.getAttribute('data-lg-desc-media')).toBe('true');
    expect(desc.hasAttribute('data-lg-desc-empty')).toBe(false);
    expect(desc.hasAttribute('data-lg-desc-clipped')).toBe(false);
    expect(desc.style.getPropertyValue('--lg-card-desc-lines')).toBe('');
    // 4 rows * 2 slots = 8 -> 7 visible + (+3) pill
    expect(ul.querySelector('[data-lg-tag-more="true"]')?.textContent).toBe('+3');

    // Image + text description should be treated as normal text (no data-lg-desc-media)
    const mixedDesc = document.createElement('div');
    mixedDesc.className = 'pp-cc-description';
    mixedDesc.innerHTML = '<p><img src="https://example.com/banner.webp" alt=""> Actual character summary</p>';
    document.body.appendChild(mixedDesc);
    syncCardDescriptionState(mixedDesc);
    expect(mixedDesc.hasAttribute('data-lg-desc-media')).toBe(false);
    expect(mixedDesc.hasAttribute('data-lg-desc-empty')).toBe(false);

    // Reused node transitioning from image-only -> text -> empty clears data-lg-desc-media
    desc.innerHTML = '<p>Now text only</p>';
    syncCardDescriptionState(desc);
    expect(desc.hasAttribute('data-lg-desc-media')).toBe(false);
    expect(desc.hasAttribute('data-lg-desc-empty')).toBe(false);

    desc.innerHTML = '<p>   </p>';
    syncCardDescriptionState(desc);
    expect(desc.hasAttribute('data-lg-desc-media')).toBe(false);
    expect(desc.getAttribute('data-lg-desc-empty')).toBe('true');

    // Restore media before dispose check
    desc.innerHTML = '<p><img src="https://example.com/banner.webp" alt=""></p>';
    syncCardDescriptionState(desc);
    expect(desc.getAttribute('data-lg-desc-media')).toBe('true');

    dispose();

    expect(desc.hasAttribute('data-lg-desc-media')).toBe(false);
    vi.restoreAllMocks();
  });

  it('batches multiple cards in one rAF and ignores height-only resize events', () => {
    vi.useFakeTimers();
    const rafCallbacks: FrameRequestCallback[] = [];
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => {
      rafCallbacks.push(cb);
      return rafCallbacks.length;
    });

    const cards: HTMLElement[] = [];
    for (let c = 0; c < 3; c++) {
      const card = document.createElement('div');
      card.className = 'pp-cc-wrapper';
      const desc = document.createElement('div');
      desc.className = 'pp-cc-description';
      desc.innerHTML = '<p>A concise character summary.</p>';
      Object.defineProperty(desc, 'scrollHeight', { configurable: true, value: 36 });
      Object.defineProperty(desc, 'clientHeight', { configurable: true, value: 52 });
      const tagsWrap = document.createElement('div');
      tagsWrap.className = 'pp-cc-tags';
      const ul = createTagList(11);
      mockRowLayout(ul, 2);
      tagsWrap.appendChild(ul);
      card.append(desc, tagsWrap);
      document.body.appendChild(card);
      cards.push(card);
    }

    const dispose = installCardTagsClamp();
    expect(rafCallbacks).toHaveLength(1);
    rafCallbacks.shift()?.(16);

    for (const card of cards) {
      // 2-line desc + 6 tag rows -> budget allows 4 tag rows (7 visible + +4 pill)
      expect(card.querySelector('[data-lg-tag-more="true"]')?.textContent).toBe('+4');
    }

    // Height-only resize (same innerWidth) should NOT schedule a full rescan
    window.dispatchEvent(new Event('resize'));
    vi.advanceTimersByTime(200);
    expect(rafCallbacks).toHaveLength(0);

    dispose();
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('handles themed cards using fallback CSS-module classes without .pp-cc-name/.pp-cc-description/.pp-cc-tags', () => {
    const card = document.createElement('div');
    card.className = 'profile-character-card-wrapper _wrapperReddit_1lzk6_51';

    const nameRow = document.createElement('div');
    nameRow.className = '_nameRow_1lzk6_1083';
    const title = document.createElement('div');
    title.className = '_nameReddit_1lzk6_587';
    title.textContent = 'Very Long Reddit Themed Title That Overflows Horizontally';
    Object.defineProperty(title, 'scrollWidth', { configurable: true, value: 300 });
    Object.defineProperty(title, 'clientWidth', { configurable: true, value: 180 });
    nameRow.appendChild(title);

    const desc = document.createElement('div');
    desc.className = '_descriptionMarkdown_1lzk6_1215';
    desc.innerHTML = '<p>A long description overflowing the clamped container.</p>';
    Object.defineProperty(desc, 'scrollHeight', { configurable: true, value: 110 });
    Object.defineProperty(desc, 'clientHeight', { configurable: true, value: 52 });

    const tagsWrap = document.createElement('div');
    tagsWrap.className = '_tags_1lzk6_1240';
    const ul = createTagList(10);
    ul.className = '_tagsList_1lzk6_1246';
    mockRowLayout(ul, 2);
    tagsWrap.appendChild(ul);

    card.append(nameRow, desc, tagsWrap);
    document.body.appendChild(card);

    vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => {
      cb(0);
      return 1;
    });

    const dispose = installCardTagsClamp();

    expect(title.getAttribute('data-lg-title-clipped')).toBe('true');
    expect(desc.getAttribute('data-lg-desc-clipped')).toBe('true');
    expect(ul.querySelector('[data-lg-tag-more="true"]')?.textContent).toBe('+3');

    dispose();
    expect(title.hasAttribute('data-lg-title-clipped')).toBe(false);
    expect(desc.hasAttribute('data-lg-desc-clipped')).toBe(false);
    expect(ul.querySelector('[data-lg-tag-more="true"]')).toBeNull();
    vi.restoreAllMocks();
  });
});
