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
