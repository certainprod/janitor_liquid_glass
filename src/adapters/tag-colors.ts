const HEX_CLASS_RE = /_(?:sm|md|lg)?([0-9A-Fa-f]{6})_/;
const PROCESSED_ATTR = 'data-lg-tag-accent';

function extractTagHex(el: HTMLElement): string | null {
  for (const cls of el.classList) {
    const match = HEX_CLASS_RE.exec(cls);
    if (match?.[1]) {
      return `#${match[1].toUpperCase()}`;
    }
  }
  return null;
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

  let rafId: number | null = null;
  let disposed = false;

  const scan = () => {
    rafId = null;
    if (disposed) return;

    const tags = document.querySelectorAll<HTMLElement>(
      `.pp-cc-tags-custom:not([${PROCESSED_ATTR}]), button[class*="_tag_fgxac_"]:not([${PROCESSED_ATTR}]), [class*="customTag" i]:not([${PROCESSED_ATTR}])`,
    );

    tags.forEach((el) => {
      el.setAttribute(PROCESSED_ATTR, '1');
      const hex = extractTagHex(el);
      if (hex) {
        el.style.setProperty('--tag-accent', hex);
      }
    });
  };

  const schedule = () => {
    if (disposed || rafId !== null) return;
    rafId = window.requestAnimationFrame(scan);
  };

  const mo = new MutationObserver(schedule);
  mo.observe(document.body, { childList: true, subtree: true });
  scan();

  return () => {
    disposed = true;
    mo.disconnect();
    if (rafId !== null) {
      window.cancelAnimationFrame(rafId);
      rafId = null;
    }
  };
}
