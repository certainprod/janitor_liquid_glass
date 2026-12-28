// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { installChatStreaming } from '@/adapters/chat-streaming';

function createComposer(streaming = false): HTMLDivElement {
  const container = document.createElement('div');
  container.className = '_chatInputContainer_1ffjz_1';

  const composer = document.createElement('div');
  composer.setAttribute('data-chat-composer', 'true');
  composer.className = '_chatInputInner_1ffjz_30';

  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = streaming ? '_stopButton_5a2bc_1' : '_sendButton_5a2bc_26';
  btn.setAttribute('aria-label', streaming ? 'Cancel' : 'Send');
  composer.appendChild(btn);

  container.appendChild(composer);
  document.body.appendChild(container);
  return composer;
}

function setComposerStreaming(composer: HTMLElement, streaming: boolean) {
  composer.innerHTML = '';
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = streaming ? '_stopButton_5a2bc_1' : '_sendButton_5a2bc_26';
  btn.setAttribute('aria-label', streaming ? 'Cancel' : 'Send');
  composer.appendChild(btn);
}

function createMessage(opts: {
  index: number;
  isBot: boolean;
  paragraphs?: string[];
}): { row: HTMLDivElement; li: HTMLLIElement; mdContainer: HTMLDivElement } {
  const row = document.createElement('div');
  row.setAttribute('data-index', String(opts.index));

  const li = document.createElement('li');
  li.className = '_messageDisplayWrapper_1iman_2';

  const nameContainer = document.createElement('div');
  nameContainer.className = '_nameContainer_bdlxg_124';
  const nameText = document.createElement('div');
  nameText.className = '_nameText_bdlxg_131';
  nameText.textContent = opts.isBot ? 'Artemis' : 'Alex';
  nameContainer.appendChild(nameText);

  if (opts.isBot) {
    const icon = document.createElement('img');
    icon.className = '_nameIcon_bdlxg_139';
    icon.alt = 'Character Icon';
    nameContainer.appendChild(icon);
  }
  li.appendChild(nameContainer);

  const mdContainer = document.createElement('div');
  mdContainer.className = '_container_1hqc4_5 css-1u309pa';
  for (const text of opts.paragraphs ?? []) {
    appendMarkdownLine(mdContainer, 'p', text);
  }
  li.appendChild(mdContainer);

  row.appendChild(li);
  return { row, li, mdContainer };
}

function appendMarkdownLine(
  mdContainer: HTMLElement,
  tag: 'p' | 'blockquote' | 'pre' | 'li',
  text: string,
): HTMLElement {
  const line = document.createElement('div');
  line.className = 'css-0';
  const inner = document.createElement('div');
  let block: HTMLElement;
  if (tag === 'li') {
    const ul = document.createElement('ul');
    block = document.createElement('li');
    block.textContent = text;
    ul.appendChild(block);
    inner.appendChild(ul);
  } else {
    block = document.createElement(tag);
    block.textContent = text;
    inner.appendChild(block);
  }
  line.appendChild(inner);
  mdContainer.appendChild(line);
  return block;
}

async function flushMutations() {
  await Promise.resolve();
  await Promise.resolve();
}

describe('installChatStreaming', () => {
  let reducedMotion = false;

  beforeEach(() => {
    vi.useFakeTimers();
    reducedMotion = false;
    document.body.innerHTML = '';

    vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => {
      cb(0);
      return 1;
    });
    vi.spyOn(window, 'cancelAnimationFrame').mockImplementation(() => undefined);

    Object.defineProperty(window, 'matchMedia', {
      writable: true,
      configurable: true,
      value: vi.fn((query: string) => ({
        matches: query.includes('prefers-reduced-motion: reduce') ? reducedMotion : false,
        media: query,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        addListener: vi.fn(),
        removeListener: vi.fn(),
        dispatchEvent: vi.fn(),
      })),
    });
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    document.body.innerHTML = '';
  });

  it('toggles data-lg-streaming on composer and data-lg-streaming-msg on the active assistant message', async () => {
    const scroller = document.createElement('div');
    scroller.className = '_scroller_1reev_25';
    const userMsg = createMessage({ index: 0, isBot: false, paragraphs: ['Hello'] });
    const botMsg = createMessage({ index: 1, isBot: true, paragraphs: ['Existing paragraph'] });
    scroller.append(userMsg.row, botMsg.row);
    document.body.appendChild(scroller);

    const composer = createComposer(false);
    const dispose = installChatStreaming();

    expect(composer.hasAttribute('data-lg-streaming')).toBe(false);
    expect(botMsg.li.hasAttribute('data-lg-streaming-msg')).toBe(false);

    // Start streaming (Continue / Regenerate on existing bot message)
    setComposerStreaming(composer, true);
    await flushMutations();

    expect(composer.getAttribute('data-lg-streaming')).toBe('true');
    expect(botMsg.li.getAttribute('data-lg-streaming-msg')).toBe('true');
    expect(userMsg.li.hasAttribute('data-lg-streaming-msg')).toBe(false);

    // Pre-existing paragraph is marked settled immediately so it never re-animates
    const existingP = botMsg.mdContainer.querySelector('p')!;
    expect(existingP.getAttribute('data-lg-settled')).toBe('true');

    // Newly appended paragraph starts unsettled (animates in), then settles
    const newP = appendMarkdownLine(botMsg.mdContainer, 'p', 'Fresh streamed paragraph');
    await flushMutations();
    expect(newP.hasAttribute('data-lg-settled')).toBe(false);

    vi.advanceTimersByTime(350);
    expect(newP.getAttribute('data-lg-settled')).toBe('true');

    // Stop streaming -> clean up streaming flags and settled attrs
    setComposerStreaming(composer, false);
    await flushMutations();

    expect(composer.hasAttribute('data-lg-streaming')).toBe(false);
    expect(botMsg.li.hasAttribute('data-lg-streaming-msg')).toBe(false);
    expect(botMsg.mdContainer.querySelector('[data-lg-settled]')).toBeNull();

    dispose();
  });

  it('does not tag a previous assistant message when waiting for a new bot reply after a user turn', async () => {
    const scroller = document.createElement('div');
    scroller.className = '_scroller_1reev_25';
    const prevBot = createMessage({ index: 0, isBot: true, paragraphs: ['Prev reply'] });
    const newUser = createMessage({ index: 1, isBot: false, paragraphs: ['User prompt'] });
    scroller.append(prevBot.row, newUser.row);
    document.body.appendChild(scroller);

    const composer = createComposer(true);
    const dispose = installChatStreaming();

    expect(composer.getAttribute('data-lg-streaming')).toBe('true');
    expect(prevBot.li.hasAttribute('data-lg-streaming-msg')).toBe(false);
    expect(newUser.li.hasAttribute('data-lg-streaming-msg')).toBe(false);

    // Assistant streaming turn mounts at index 2
    const nextBot = createMessage({ index: 2, isBot: true, paragraphs: ['First streamed line'] });
    scroller.appendChild(nextBot.row);
    await flushMutations();

    expect(nextBot.li.getAttribute('data-lg-streaming-msg')).toBe('true');
    expect(prevBot.li.hasAttribute('data-lg-streaming-msg')).toBe(false);

    // Fresh streaming turn's initial paragraph is allowed to animate in, then settles
    const firstP = nextBot.mdContainer.querySelector('p')!;
    expect(firstP.hasAttribute('data-lg-settled')).toBe(false);
    vi.advanceTimersByTime(350);
    expect(firstP.getAttribute('data-lg-settled')).toBe('true');

    dispose();
  });

  it('guards against virtualizer scroll-up and remount animation replays', async () => {
    const scroller = document.createElement('div');
    scroller.className = '_scroller_1reev_25';
    const olderBot = createMessage({ index: 5, isBot: true, paragraphs: ['Older turn'] });
    const activeBot = createMessage({ index: 20, isBot: true, paragraphs: ['Line 1'] });
    scroller.append(olderBot.row, activeBot.row);
    document.body.appendChild(scroller);

    createComposer(true);
    const dispose = installChatStreaming();

    expect(activeBot.li.getAttribute('data-lg-streaming-msg')).toBe('true');

    // User scrolls up: virtualizer unmounts index 20, leaving only index 5
    activeBot.row.remove();
    await flushMutations();
    expect(olderBot.li.hasAttribute('data-lg-streaming-msg')).toBe(false);

    // User scrolls back down: virtualizer remounts index 20 with two already-rendered paragraphs
    const remountedBot = createMessage({
      index: 20,
      isBot: true,
      paragraphs: ['Line 1', 'Line 2'],
    });
    scroller.appendChild(remountedBot.row);
    await flushMutations();

    expect(remountedBot.li.getAttribute('data-lg-streaming-msg')).toBe('true');
    // Both pre-existing blocks on the remounted turn MUST be settled immediately
    const remountedPs = [...remountedBot.mdContainer.querySelectorAll('p')];
    expect(remountedPs).toHaveLength(2);
    expect(remountedPs.every((p) => p.getAttribute('data-lg-settled') === 'true')).toBe(true);

    // Subsequent new block still animates in
    const line3 = appendMarkdownLine(remountedBot.mdContainer, 'blockquote', 'Line 3');
    await flushMutations();
    expect(line3.hasAttribute('data-lg-settled')).toBe(false);

    dispose();
  });

  it('marks newly appended blocks settled immediately under prefers-reduced-motion: reduce while keeping steady status flags', async () => {
    reducedMotion = true;

    const scroller = document.createElement('div');
    scroller.className = '_scroller_1reev_25';
    const botMsg = createMessage({ index: 1, isBot: true, paragraphs: ['Initial'] });
    scroller.appendChild(botMsg.row);
    document.body.appendChild(scroller);

    const composer = createComposer(true);
    const dispose = installChatStreaming();

    expect(composer.getAttribute('data-lg-streaming')).toBe('true');
    expect(botMsg.li.getAttribute('data-lg-streaming-msg')).toBe('true');

    const newBlock = appendMarkdownLine(botMsg.mdContainer, 'pre', 'code block');
    await flushMutations();

    expect(newBlock.getAttribute('data-lg-settled')).toBe('true');

    dispose();
  });
});
