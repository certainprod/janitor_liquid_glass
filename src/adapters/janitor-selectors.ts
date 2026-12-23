export type SelectorKey =
  | 'chatScrollContainer'
  | 'composer'
  | 'sendButton'
  | 'regenerateButton'
  | 'sidebarToggle';

export interface SelectorEntry {
  key: SelectorKey;
  /** Ordered from most semantic/resilient to structural fallback. */
  candidates: readonly string[];
}

export const JANITOR_SELECTORS: Record<SelectorKey, SelectorEntry> = {
  chatScrollContainer: {
    key: 'chatScrollContainer',
    candidates: [
      '[data-lg-chat-scroll]',
      'main [role="log"]',
      '[role="log"]',
      'main [style*="overflow-y"]',
      'main',
    ],
  },
  composer: {
    key: 'composer',
    candidates: [
      'main textarea',
      'form textarea',
      'textarea[placeholder]',
      'textarea',
    ],
  },
  sendButton: {
    key: 'sendButton',
    candidates: [
      'button[type="submit"]',
      'button[aria-label*="send" i]',
      'button[title*="send" i]',
    ],
  },
  regenerateButton: {
    key: 'regenerateButton',
    candidates: [
      'button[aria-label*="regenerate" i]',
      'button[title*="regenerate" i]',
      'button[aria-label*="swipe" i]',
      'button[aria-label*="retry" i]',
    ],
  },
  sidebarToggle: {
    key: 'sidebarToggle',
    candidates: [
      'button[aria-label*="sidebar" i]',
      'button[aria-label*="menu" i]',
      'button[aria-expanded][aria-controls]',
      'header button',
    ],
  },
};

export function queryByRegistry<T extends Element = HTMLElement>(
  key: SelectorKey,
  root: ParentNode = document,
): T | null {
  const entry = JANITOR_SELECTORS[key];
  for (const selector of entry.candidates) {
    try {
      const el = root.querySelector<T>(selector);
      if (el) return el;
    } catch {
      // Ignore malformed selectors if registry is edited
    }
  }
  return null;
}

export function isOverlayElement(node: Element | null): boolean {
  if (!node) return false;
  return Boolean(node.closest('[data-lg-overlay-root]'));
}
