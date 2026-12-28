const HEX_CLASS_RE = /_(?:sm|md|lg)?([0-9A-Fa-f]{6})_/;
const PROCESSED_ATTR = 'data-lg-tag-accent';
const TAG_SELECTOR = `.pp-cc-tags-custom:not([${PROCESSED_ATTR}]), button[class*="_tag_fgxac_"]:not([${PROCESSED_ATTR}]), [class*="customTag" i]:not([${PROCESSED_ATTR}]), .pp-fl-tags-filter [class*="_1sxu6_"]:not([${PROCESSED_ATTR}])`;

function extractTagHex(el: HTMLElement): string | null {
  for (const cls of el.classList) {
    const match = HEX_CLASS_RE.exec(cls);
    if (match?.[1]) {
      return `#${match[1].toUpperCase()}`;
    }
  }
  return null;
}

function applyTagColor(el: HTMLElement): void {
  if (el.hasAttribute(PROCESSED_ATTR)) return;
  el.setAttribute(PROCESSED_ATTR, '1');
  const hex = extractTagHex(el);
  if (hex) {
    el.style.setProperty('--tag-accent', hex);
  }
}

function scanRoot(root: HTMLElement): void {
  if (!root.isConnected) return;
  if (root.matches(TAG_SELECTOR)) {
    applyTagColor(root);
  }
  root.querySelectorAll<HTMLElement>(TAG_SELECTOR).forEach(applyTagColor);
}

/**
 * Extracts JanitorAI's encoded hex color from custom tag CSS module class names
 * (e.g. `_smC71585_1sxu6_79` -> `#C71585`) and exposes it as `--tag-accent`
 * so the Tahoe tinted-glass CSS preset can preserve color association cleanly.
 */
export function installTagColorBridge(): () => void {
  if (typeof document === 'undefined' || typeof window === 'undefined') {
    return () => undefined;
  }

  const pendingRoots = new Set<HTMLElement>();
  let rafId: number | null = null;
  let disposed = false;

  const flush = () => {
    rafId = null;
    if (disposed) return;

    const roots = Array.from(pendingRoots);
    pendingRoots.clear();
    for (const root of roots) {
      scanRoot(root);
    }
  };

  const schedule = () => {
    if (disposed || rafId !== null) return;
    rafId = window.requestAnimationFrame(flush);
  };

  const mo = new MutationObserver((mutations) => {
    if (disposed) return;
    let added = false;
    for (const m of mutations) {
      if (m.addedNodes.length === 0) continue;
      for (const node of m.addedNodes) {
        if (!(node instanceof HTMLElement)) continue;
        if (
          node.hasAttribute('data-lg-overlay-root') ||
          node.hasAttribute('data-lg-exit-ghost') ||
          node.closest('[data-lg-overlay-root], [data-lg-exit-ghost]')
        ) {
          continue;
        }
        pendingRoots.add(node);
        added = true;
      }
    }
    if (added) schedule();
  });

  mo.observe(document.body, { childList: true, subtree: true });
  scanRoot(document.body);

  return () => {
    disposed = true;
    mo.disconnect();
    pendingRoots.clear();
    if (rafId !== null) {
      window.cancelAnimationFrame(rafId);
      rafId = null;
    }
  };
}
