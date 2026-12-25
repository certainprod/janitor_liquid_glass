import { isOverlayElement, queryByRegistry } from './janitor-selectors';

function findOutsideOverlay<T extends Element = HTMLElement>(
  key: Parameters<typeof queryByRegistry>[0],
  root: ParentNode,
): T | null {
  const el = queryByRegistry<T>(key, root);
  if (!el || isOverlayElement(el)) return null;
  return el;
}

export function findChatScrollContainer(root: ParentNode = document): HTMLElement | null {
  const candidate = findOutsideOverlay<HTMLElement>('chatScrollContainer', root);
  if (candidate) return candidate;

  // Fallback: pick the largest scrollable container in main/body
  const docEl = root instanceof Document ? root.documentElement : null;
  if (docEl && docEl.scrollHeight > docEl.clientHeight) {
    return docEl;
  }
  return null;
}

export function focusComposer(root: ParentNode = document): boolean {
  const textarea = findOutsideOverlay<HTMLTextAreaElement>('composer', root);
  if (!textarea) return false;
  textarea.focus();
  return true;
}

export function scrollToBottom(root: ParentNode = document): boolean {
  const container = findChatScrollContainer(root);
  if (!container) return false;
  if (typeof container.scrollTo === 'function') {
    container.scrollTo({ top: container.scrollHeight, behavior: 'smooth' });
  } else {
    container.scrollTop = container.scrollHeight;
  }
  return true;
}

export function triggerRegenerate(root: ParentNode = document): boolean {
  const btn = findOutsideOverlay<HTMLButtonElement>('regenerateButton', root);
  if (!btn || btn.disabled) return false;
  btn.click();
  return true;
}

export function toggleNativeSidebar(root: ParentNode = document): boolean {
  const btn = findOutsideOverlay<HTMLButtonElement>('sidebarToggle', root);
  if (!btn || btn.disabled) return false;
  btn.click();
  return true;
}

const BOT_AVATAR_SELECTORS = [
  '[class*="_messageDisplayWrapper_"] img[src*="bot-avatars"]',
  '[class*="_accordionPanel_"] img[src*="bot-avatars"]',
  '[class*="_peekWrapper_"] img[src*="bot-avatars"]',
  'img[class*="_charAvatar_"][src*="bot-avatars"]',
  '[class*="_chatLayoutContainer_"] img[src*="bot-avatars"]',
  'img[src*="bot-avatars"]',
] as const;

const FALLBACK_AVATAR_SELECTORS = [
  '[class*="_accordionPanel_"] img',
  '[class*="_peekWrapper_"] img',
  '[class*="_headerContainer_"] img',
] as const;

const NON_BOT_AVATAR_PATH = /\/(emojis|profile-avatar|avatars)\//i;

/**
 * Resolves the active chat's bot avatar URL, prioritizing the current chat layout
 * container so stale/off-screen cards from previous routes cannot leak into the art backdrop.
 */
export function findChatBotAvatarUrl(root: ParentNode = document): string | null {
  const chatRoot: ParentNode =
    root.querySelector<HTMLElement>('[class*="_chatLayoutContainer_"]') ?? root;
  const searchRoots = chatRoot === root ? [root] : [chatRoot, root];

  for (const scope of searchRoots) {
    for (const selector of BOT_AVATAR_SELECTORS) {
      const imgs = scope.querySelectorAll<HTMLImageElement>(selector);
      for (const img of imgs) {
        if (isOverlayElement(img)) continue;
        const src = (img.currentSrc || img.getAttribute('src') || img.src || '').trim();
        if (!src || !src.includes('bot-avatars')) continue;
        return src;
      }
    }
  }

  for (const selector of FALLBACK_AVATAR_SELECTORS) {
    const imgs = chatRoot.querySelectorAll<HTMLImageElement>(selector);
    for (const img of imgs) {
      if (isOverlayElement(img)) continue;
      const src = (img.currentSrc || img.getAttribute('src') || img.src || '').trim();
      if (!src || NON_BOT_AVATAR_PATH.test(src)) continue;
      return src;
    }
  }

  return null;
}
