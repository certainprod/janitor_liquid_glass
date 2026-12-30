import { syncCardTitleState } from './card-tags-clamp';

const TITLE_SELECTORS = [
  '.pp-cc-name',
  '[class*="_characterLink_1qat4_"]',
  '[class*="_charName_lixs0_"]',
].join(', ');

const EXCLUDED_ANCESTOR_SELECTOR = [
  'input',
  'textarea',
  'select',
  '[contenteditable="true"]',
  '[contenteditable=""]',
  '[data-lg-overlay-root]',
  '[data-lg-portal-slot]',
  '[class*="_description_"]',
  '[class*="_description"][class*="_isbad_"]',
].join(', ');

const MIN_LATIN_LETTERS = 4;
const SHOUTING_UPPER_RATIO = 0.65;

const PRESERVED_ACRONYMS = new Set([
  'AI', 'AU', 'OC', 'CEO', 'CFO', 'CTO', 'COO', 'VIP', 'SFW', 'NSFW',
  'POV', 'RPG', 'FPS', 'SCP', 'MCU', 'DC', 'USA', 'UK', 'FBI', 'CIA',
  'SWAT', 'DNA', 'TV', 'DJ', 'NPC', 'DM', 'GM', 'HP', 'XP', 'VR', 'AR',
  'PR', 'HR', 'ID', 'IQ', 'UN', 'EU', 'WWI', 'WWII', 'MLM', 'WLW',
  'BL', 'GL', 'NB', 'PTSD', 'ADHD', 'OCD', 'MD', 'NYPD', 'LAPD', 'MI6',
  'KGB', 'USSR', 'NATO', 'NASA', 'AFAB', 'AMAB', 'BDSM', 'DND', 'TLDR',
  'ASAP', 'TBA', 'TBD', 'DIY', 'SOS', 'ATM',
]);

const MINOR_WORDS = new Set([
  'a', 'an', 'the', 'and', 'but', 'or', 'nor', 'for', 'yet', 'so',
  'at', 'by', 'from', 'in', 'into', 'of', 'on', 'onto', 'out', 'over',
  'per', 'to', 'up', 'via', 'with', 'as', 'is', 'are', 'was', 'were',
  'be', 'been', 'am', 'vs',
]);

const ROMAN_NUMERAL_RE = /^(?:I{2,3}|IV|VI{0,3}|IX|XI{0,3}|XIV|XV|XVI{0,3}|XIX|XX)$/;
const BRACKET_SEGMENT_RE = /(\[[^\]]*\]|\([^)]*\)|\{[^}]*\}|【[^】]*】)/g;
const WORD_RE = /[A-Za-z]+(?:['’][A-Za-z]+)*/g;
const CLAUSE_BREAK_RE = /[|•—–:;.!?/\\"“”()[\]{}]\s*$/;

function isLatinUpper(ch: string): boolean {
  const code = ch.charCodeAt(0);
  return code >= 65 && code <= 90;
}

function isLatinLower(ch: string): boolean {
  const code = ch.charCodeAt(0);
  return code >= 97 && code <= 122;
}

function isAllCapsLatinWord(word: string): boolean {
  let hasLetter = false;
  for (let i = 0; i < word.length; i++) {
    const ch = word[i];
    if (isLatinLower(ch)) return false;
    if (isLatinUpper(ch)) hasLetter = true;
  }
  return hasLetter;
}

function shouldNormalizeTitle(text: string): boolean {
  const stripped = text.replace(BRACKET_SEGMENT_RE, ' ');
  let latinTotal = 0;
  let latinUpper = 0;

  for (let i = 0; i < stripped.length; i++) {
    const ch = stripped[i];
    if (isLatinUpper(ch)) {
      latinTotal++;
      latinUpper++;
    } else if (isLatinLower(ch)) {
      latinTotal++;
    }
  }

  return latinTotal >= MIN_LATIN_LETTERS && latinUpper / latinTotal >= SHOUTING_UPPER_RATIO;
}

function formatShoutingWord(word: string, forceCapitalize: boolean): string {
  // Standalone English pronoun "I" stays uppercase; other single letters stay untouched
  if (word.length === 1) return word;
  if (PRESERVED_ACRONYMS.has(word) || ROMAN_NUMERAL_RE.test(word)) {
    return word;
  }

  // Handle contractions / possessives like FRIEND'S, DON'T, I'M
  const apoIdx = word.search(/['’]/);
  if (apoIdx > 0) {
    const base = word.slice(0, apoIdx);
    const suffix = word.slice(apoIdx).toLowerCase();
    if (base === 'I') return `I${suffix}`;
    if (PRESERVED_ACRONYMS.has(base) || ROMAN_NUMERAL_RE.test(base)) {
      return `${base}${suffix}`;
    }
    const lowerBase = base.toLowerCase();
    const formattedBase =
      !forceCapitalize && MINOR_WORDS.has(lowerBase)
        ? lowerBase
        : lowerBase[0].toUpperCase() + lowerBase.slice(1);
    return `${formattedBase}${suffix}`;
  }

  const lower = word.toLowerCase();
  if (!forceCapitalize && MINOR_WORDS.has(lower)) {
    return lower;
  }
  return lower[0].toUpperCase() + lower.slice(1);
}

/**
 * Pure DeArrow-style title normalizer:
 * - Triggers only when Latin uppercase ratio >= 65% across >= 4 Latin letters (outside brackets).
 * - Preserves bracketed tags (`[MLM]`, `[WLW]`, `(POV)`), common acronyms (`AI`, `CEO`, `NSFW`),
 *   Roman numerals (`II`, `III`, `IV`), mixed-case words, and non-Latin scripts.
 */
export function normalizeBotTitle(raw: string): string {
  if (!shouldNormalizeTitle(raw)) return raw;

  const segments = raw.split(BRACKET_SEGMENT_RE);
  let seenWord = false;

  return segments
    .map((segment, segIdx) => {
      // Odd indices are captured bracketed segments — preserve verbatim
      if (segIdx % 2 === 1) return segment;

      return segment.replace(WORD_RE, (word, offset: number) => {
        const prefix = segment.slice(0, offset);
        const atClauseStart = !seenWord || CLAUSE_BREAK_RE.test(prefix);
        seenWord = true;

        if (!isAllCapsLatinWord(word)) {
          return word;
        }
        return formatShoutingWord(word, atClauseStart);
      });
    })
    .join('');
}

function collectLeafTextNodes(root: HTMLElement): Text[] {
  const nodes: Text[] = [];
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  let current = walker.nextNode();
  while (current) {
    const parent = current.parentElement;
    if (parent && !parent.closest(EXCLUDED_ANCESTOR_SELECTOR)) {
      nodes.push(current as Text);
    }
    current = walker.nextNode();
  }
  return nodes;
}

/**
 * Opt-in DeArrow title casing adapter.
 * Mutates only leaf `Text.nodeValue` (never inserting/removing DOM nodes) and stores
 * originals in a WeakMap so disabling restores original text losslessly.
 */
export function installTitleNormalizer(): () => void {
  if (typeof document === 'undefined' || typeof window === 'undefined') {
    return () => undefined;
  }

  const originals = new WeakMap<Text, string>();
  const lastWritten = new WeakMap<Text, string>();
  const trackedNodes = new Set<Text>();
  const pendingTargets = new Set<HTMLElement>();

  let rafId: number | null = null;
  let disposed = false;
  let isMutating = false;

  const isEligibleTarget = (el: HTMLElement): boolean => {
    if (!el.isConnected) return false;
    if (el.closest(EXCLUDED_ANCESTOR_SELECTOR)) return false;
    if (window.location.pathname.startsWith('/create_character')) return false;
    return true;
  };

  const processTarget = (el: HTMLElement) => {
    if (!isEligibleTarget(el)) return;
    let changed = false;

    for (const textNode of collectLeafTextNodes(el)) {
      const currentValue = textNode.nodeValue ?? '';
      if (!currentValue.trim()) continue;

      const prevWritten = lastWritten.get(textNode);
      if (prevWritten === undefined || currentValue !== prevWritten) {
        // Fresh node or React updated text underneath us -> record new original
        originals.set(textNode, currentValue);
      }

      const orig = originals.get(textNode) ?? currentValue;
      const normalized = normalizeBotTitle(orig);

      if (normalized !== currentValue) {
        textNode.nodeValue = normalized;
        lastWritten.set(textNode, normalized);
        trackedNodes.add(textNode);
        changed = true;
      } else if (normalized !== orig) {
        lastWritten.set(textNode, normalized);
        trackedNodes.add(textNode);
      }
    }

    if (changed && el.classList.contains('pp-cc-name')) {
      syncCardTitleState(el);
    }
  };

  const flush = () => {
    rafId = null;
    if (disposed) return;
    const targets = Array.from(pendingTargets);
    pendingTargets.clear();

    // Prune detached Text nodes so infinite scroll/SPA navigation cannot retain subtrees.
    for (const node of trackedNodes) {
      if (!node.isConnected) trackedNodes.delete(node);
    }

    isMutating = true;
    try {
      for (const el of targets) {
        processTarget(el);
      }
    } finally {
      isMutating = false;
    }
  };

  const schedule = () => {
    if (disposed || rafId !== null) return;
    rafId = window.requestAnimationFrame(flush);
  };

  const enqueueSubtree = (root: Node) => {
    const el = root instanceof HTMLElement ? root : root.parentElement;
    if (!el || !el.isConnected) return;
    if (el.closest(EXCLUDED_ANCESTOR_SELECTOR)) return;

    const closestTitle = el.closest<HTMLElement>(TITLE_SELECTORS);
    if (closestTitle) {
      pendingTargets.add(closestTitle);
    }
    el.querySelectorAll<HTMLElement>(TITLE_SELECTORS).forEach((target) => {
      pendingTargets.add(target);
    });
  };

  const mo = new MutationObserver((mutations) => {
    if (disposed || isMutating) return;
    let queued = false;
    for (const m of mutations) {
      if (m.type === 'characterData') {
        enqueueSubtree(m.target);
        queued = true;
      } else {
        for (const node of m.addedNodes) {
          if (node instanceof HTMLElement || node instanceof Text) {
            enqueueSubtree(node);
            queued = true;
          }
        }
      }
    }
    if (queued && pendingTargets.size > 0) {
      schedule();
    }
  });

  mo.observe(document.body, { childList: true, subtree: true, characterData: true });
  enqueueSubtree(document.body);
  if (pendingTargets.size > 0) {
    schedule();
  }

  return () => {
    disposed = true;
    mo.disconnect();
    if (rafId !== null) {
      window.cancelAnimationFrame(rafId);
      rafId = null;
    }
    pendingTargets.clear();

    const titlesToResync = new Set<HTMLElement>();
    for (const textNode of trackedNodes) {
      if (!textNode.isConnected) continue;
      const orig = originals.get(textNode);
      const written = lastWritten.get(textNode);
      if (orig !== undefined && written !== undefined && textNode.nodeValue === written) {
        textNode.nodeValue = orig;
        const cardTitle = textNode.parentElement?.closest<HTMLElement>('.pp-cc-name');
        if (cardTitle) titlesToResync.add(cardTitle);
      }
    }
    trackedNodes.clear();

    for (const titleEl of titlesToResync) {
      syncCardTitleState(titleEl);
    }
  };
}
