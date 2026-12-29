/**
 * Chat streaming state & virtualizer-safe progressive block reveal adapter.
 *
 * Watches JanitorAI's chat composer Stop button (`button[class*="_stopButton_"]`)
 * to toggle:
 * - `data-lg-streaming="true"` on `[data-chat-composer="true"]` (cold Tahoe conic aura)
 * - `data-lg-streaming-msg="true"` on the actively generating assistant `li._messageDisplayWrapper_`
 *   (pulsing blue status dot next to the bot's name)
 * - `data-lg-settled="true"` on pre-existing markdown blocks (`p`, `li`, `blockquote`, `pre`)
 *   before marking a message as streaming, and on newly appended blocks once their
 *   entrance animation settles — preventing virtualizer scroll-recycle animation replays.
 */

import { isOverlayElement } from './janitor-selectors';

const COMPOSER_SELECTOR = '[data-chat-composer="true"]';
const SCROLLER_SELECTOR = '[class*="_scroller_"]';
const MESSAGE_SELECTOR = 'li[class*="_messageDisplayWrapper_"]';
const ASSISTANT_MARKER_SELECTOR = '[class*="_nameIcon_"]';
const MARKDOWN_CONTAINER_SELECTOR = '[class*="_container_1hqc4_"]';
const BLOCK_SELECTOR = 'p, li, blockquote, pre';

const STOP_BUTTON_SELECTOR = [
  'button[class*="_stopButton_"]',
  'button[class*="_sendButton_"][aria-label*="stop" i]',
  'button[class*="_sendButton_"][aria-label*="cancel" i]',
  'button[class*="_sendButton_"][data-streaming="true"]',
].join(', ');

const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)';
const BLOCK_SETTLE_FALLBACK_MS = 320;

function prefersReducedMotion(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia(REDUCED_MOTION_QUERY).matches
  );
}

function findComposer(): HTMLElement | null {
  const candidates = document.querySelectorAll<HTMLElement>(COMPOSER_SELECTOR);
  for (const el of candidates) {
    if (!isOverlayElement(el)) return el;
  }
  return null;
}

function findScroller(): HTMLElement | null {
  const candidates = document.querySelectorAll<HTMLElement>(SCROLLER_SELECTOR);
  for (const el of candidates) {
    if (!isOverlayElement(el)) return el;
  }
  return null;
}

function hasActiveStopButton(composer: HTMLElement): boolean {
  const stopBtn = composer.querySelector<HTMLButtonElement>(STOP_BUTTON_SELECTOR);
  if (stopBtn && !isOverlayElement(stopBtn) && !stopBtn.disabled) {
    return true;
  }
  const inputContainer = composer.closest<HTMLElement>('[class*="_chatInputContainer_"]');
  if (inputContainer && inputContainer !== composer) {
    const outerStop = inputContainer.querySelector<HTMLButtonElement>(STOP_BUTTON_SELECTOR);
    if (outerStop && !isOverlayElement(outerStop) && !outerStop.disabled) {
      return true;
    }
  }
  return false;
}

function isAssistantMessage(li: HTMLElement): boolean {
  return li.querySelector(ASSISTANT_MARKER_SELECTOR) !== null;
}

function getVirtualizerIndex(li: HTMLElement): number | null {
  const indexed = li.closest<HTMLElement>('[data-index]');
  if (!indexed) return null;
  const parsed = Number.parseInt(indexed.getAttribute('data-index') ?? '', 10);
  return Number.isFinite(parsed) ? parsed : null;
}

function findLatestMessage(scope: ParentNode): { el: HTMLElement; index: number | null } | null {
  const nodes = scope.querySelectorAll<HTMLElement>(MESSAGE_SELECTOR);
  let bestEl: HTMLElement | null = null;
  let bestIndex: number | null = null;

  for (const li of nodes) {
    if (isOverlayElement(li)) continue;
    const idx = getVirtualizerIndex(li);
    if (bestEl === null) {
      bestEl = li;
      bestIndex = idx;
      continue;
    }
    if (idx !== null && (bestIndex === null || idx >= bestIndex)) {
      bestEl = li;
      bestIndex = idx;
    } else if (idx === null && bestIndex === null) {
      bestEl = li;
    }
  }

  return bestEl ? { el: bestEl, index: bestIndex } : null;
}

function collectMarkdownBlocks(msg: HTMLElement): HTMLElement[] {
  const containers = msg.querySelectorAll<HTMLElement>(MARKDOWN_CONTAINER_SELECTOR);
  if (containers.length === 0) return [];
  const blocks: HTMLElement[] = [];
  for (const container of containers) {
    container.querySelectorAll<HTMLElement>(BLOCK_SELECTOR).forEach((el) => {
      blocks.push(el);
    });
  }
  return blocks;
}

function markAllBlocksSettled(msg: HTMLElement) {
  for (const block of collectMarkdownBlocks(msg)) {
    block.setAttribute('data-lg-settled', 'true');
  }
}

export function installChatStreaming(): () => void {
  if (typeof document === 'undefined' || typeof window === 'undefined') {
    return () => undefined;
  }

  let disposed = false;
  let rafId: number | null = null;
  let syncScheduled = false;

  let activeComposer: HTMLElement | null = null;
  let composerObserver: MutationObserver | null = null;

  let isStreaming = false;
  let streamingMinIndex: number | null = null;
  const seenStreamingIndices = new Set<number>();

  let activeMessage: HTMLElement | null = null;
  let messageObserver: MutationObserver | null = null;

  const pendingSettleTimers = new Map<HTMLElement, number>();
  const pendingAnimCleanups = new Map<HTMLElement, () => void>();

  const cancelBlockSettle = (block: HTMLElement) => {
    const timer = pendingSettleTimers.get(block);
    if (timer !== undefined) {
      window.clearTimeout(timer);
      pendingSettleTimers.delete(block);
    }
    const cleanup = pendingAnimCleanups.get(block);
    if (cleanup) {
      cleanup();
      pendingAnimCleanups.delete(block);
    }
  };

  const clearAllPendingSettles = () => {
    for (const timer of pendingSettleTimers.values()) {
      window.clearTimeout(timer);
    }
    pendingSettleTimers.clear();
    for (const cleanup of pendingAnimCleanups.values()) {
      cleanup();
    }
    pendingAnimCleanups.clear();
  };

  const scheduleBlockSettle = (block: HTMLElement) => {
    if (disposed || block.hasAttribute('data-lg-settled')) return;

    if (prefersReducedMotion()) {
      block.setAttribute('data-lg-settled', 'true');
      return;
    }

    if (pendingSettleTimers.has(block)) return;

    const finalize = () => {
      cancelBlockSettle(block);
      if (!disposed && block.isConnected) {
        block.setAttribute('data-lg-settled', 'true');
      }
    };

    const onAnimEnd = (ev: AnimationEvent) => {
      if (ev.target === block) finalize();
    };
    block.addEventListener('animationend', onAnimEnd);
    pendingAnimCleanups.set(block, () => block.removeEventListener('animationend', onAnimEnd));

    const timer = window.setTimeout(finalize, BLOCK_SETTLE_FALLBACK_MS);
    pendingSettleTimers.set(block, timer);
  };

  const observeNewBlocks = (msg: HTMLElement) => {
    messageObserver?.disconnect();
    messageObserver = new MutationObserver((mutations) => {
      if (disposed || msg !== activeMessage) return;

      for (const m of mutations) {
        for (const node of m.addedNodes) {
          if (!(node instanceof HTMLElement)) continue;
          const container =
            node.matches(MARKDOWN_CONTAINER_SELECTOR)
              ? node
              : node.closest<HTMLElement>(MARKDOWN_CONTAINER_SELECTOR);
          if (!container || !msg.contains(container)) continue;

          if (node.matches(BLOCK_SELECTOR)) {
            scheduleBlockSettle(node);
          }
          node.querySelectorAll<HTMLElement>(BLOCK_SELECTOR).forEach((el) => {
            scheduleBlockSettle(el);
          });
        }
      }
    });
    messageObserver.observe(msg, { childList: true, subtree: true });
  };

  const detachActiveMessage = (clearSettledAttr: boolean) => {
    messageObserver?.disconnect();
    messageObserver = null;
    clearAllPendingSettles();
    if (activeMessage) {
      activeMessage.removeAttribute('data-lg-streaming-msg');
      if (clearSettledAttr) {
        activeMessage.querySelectorAll<HTMLElement>('[data-lg-settled]').forEach((el) => {
          el.removeAttribute('data-lg-settled');
        });
      }
      activeMessage = null;
    }
  };

  const attachActiveMessage = (msg: HTMLElement, isFreshStreamMessage: boolean) => {
    if (activeMessage === msg) return;
    detachActiveMessage(false);

    // Pre-existing or virtualizer-remounted messages must tag existing blocks settled
    // BEFORE activating `[data-lg-streaming-msg="true"]` so they never replay entrance motion.
    if (!isFreshStreamMessage || prefersReducedMotion()) {
      markAllBlocksSettled(msg);
    } else {
      for (const block of collectMarkdownBlocks(msg)) {
        scheduleBlockSettle(block);
      }
    }

    activeMessage = msg;
    msg.setAttribute('data-lg-streaming-msg', 'true');
    observeNewBlocks(msg);
  };

  const detachComposer = () => {
    composerObserver?.disconnect();
    composerObserver = null;
    if (activeComposer) {
      activeComposer.removeAttribute('data-lg-streaming');
      activeComposer = null;
    }
  };

  const syncStreamingMessage = (justStartedStreaming: boolean) => {
    const scope: ParentNode = findScroller() ?? document;
    const latest = findLatestMessage(scope);

    if (!latest) {
      detachActiveMessage(false);
      return;
    }

    const { el, index } = latest;

    if (index !== null) {
      if (streamingMinIndex === null) {
        streamingMinIndex = index;
      } else if (index > streamingMinIndex) {
        streamingMinIndex = index;
      } else if (index < streamingMinIndex) {
        // User scrolled up past the streaming turn — never tag an older scrolled-in message
        detachActiveMessage(false);
        return;
      }
    }

    if (!isAssistantMessage(el)) {
      // Waiting for the new assistant message to mount right after the user's turn
      detachActiveMessage(false);
      return;
    }

    if (activeMessage && !activeMessage.isConnected) {
      detachActiveMessage(false);
    }

    const wasAlreadySeen = index !== null && seenStreamingIndices.has(index);
    const isFreshStreamMessage =
      !justStartedStreaming &&
      !wasAlreadySeen &&
      activeMessage === null &&
      (index === null || streamingMinIndex === null || index === streamingMinIndex);

    if (index !== null) {
      seenStreamingIndices.add(index);
    }

    attachActiveMessage(el, isFreshStreamMessage);
  };

  const clearAllSettledAttrs = () => {
    const scope: ParentNode = findScroller() ?? document;
    scope.querySelectorAll<HTMLElement>('[data-lg-settled]').forEach((el) => {
      el.removeAttribute('data-lg-settled');
    });
  };

  const sync = () => {
    rafId = null;
    syncScheduled = false;
    if (disposed) return;

    if (!activeComposer || !activeComposer.isConnected) {
      const found = findComposer();
      if (found !== activeComposer) {
        detachComposer();
        activeComposer = found;
        if (activeComposer) {
          composerObserver = new MutationObserver(scheduleSync);
          const watchRoot =
            activeComposer.closest<HTMLElement>('[class*="_chatInputContainer_"]') ?? activeComposer;
          composerObserver.observe(watchRoot, {
            childList: true,
            subtree: true,
            attributes: true,
            attributeFilter: ['class', 'aria-label', 'disabled', 'data-streaming'],
          });
        }
      }
    }

    const nextStreaming = activeComposer !== null && hasActiveStopButton(activeComposer);

    if (nextStreaming) {
      const justStarted = !isStreaming;
      isStreaming = true;
      if (activeComposer && activeComposer.getAttribute('data-lg-streaming') !== 'true') {
        activeComposer.setAttribute('data-lg-streaming', 'true');
      }
      syncStreamingMessage(justStarted);
    } else {
      if (isStreaming) {
        isStreaming = false;
        streamingMinIndex = null;
        seenStreamingIndices.clear();
        clearAllSettledAttrs();
      }
      if (activeComposer) {
        activeComposer.removeAttribute('data-lg-streaming');
      }
      detachActiveMessage(true);
    }
  };

  const scheduleSync = () => {
    if (disposed || syncScheduled) return;
    syncScheduled = true;
    const id = window.requestAnimationFrame(sync);
    if (syncScheduled) {
      rafId = id;
    }
  };

  // Watch document.body strictly for structural mounts/unmounts (composer, scroller, messages)
  const bodyObserver = new MutationObserver((mutations) => {
    if (disposed) return;
    if (!activeComposer || !activeComposer.isConnected) {
      scheduleSync();
      return;
    }
    for (const m of mutations) {
      if (!(m.target instanceof Node)) continue;
      if (isOverlayElement(m.target instanceof Element ? m.target : m.target.parentElement)) {
        continue;
      }
      const watchRoot =
        activeComposer.closest<HTMLElement>('[class*="_chatInputContainer_"]') ?? activeComposer;
      if (watchRoot.contains(m.target)) {
        scheduleSync();
        return;
      }
      if (isStreaming) {
        const scroller = findScroller();
        if (!scroller || scroller.contains(m.target)) {
          scheduleSync();
          return;
        }
      }
    }
  });
  bodyObserver.observe(document.body, { childList: true, subtree: true });

  const mediaQuery =
    typeof window.matchMedia === 'function' ? window.matchMedia(REDUCED_MOTION_QUERY) : null;
  const onMotionChange = () => {
    if (!disposed && prefersReducedMotion() && activeMessage) {
      clearAllPendingSettles();
      markAllBlocksSettled(activeMessage);
    }
  };
  mediaQuery?.addEventListener?.('change', onMotionChange);

  // Initial sync
  sync();

  return () => {
    disposed = true;
    bodyObserver.disconnect();
    mediaQuery?.removeEventListener?.('change', onMotionChange);
    if (rafId !== null) {
      window.cancelAnimationFrame(rafId);
      rafId = null;
    }
    detachComposer();
    detachActiveMessage(true);
    clearAllSettledAttrs();
    seenStreamingIndices.clear();
    streamingMinIndex = null;
    isStreaming = false;
  };
}
