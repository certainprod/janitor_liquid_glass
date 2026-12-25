import { describe, expect, it, beforeEach, vi } from 'vitest';
import {
  findChatBotAvatarUrl,
  focusComposer,
  scrollToBottom,
  toggleNativeSidebar,
  triggerRegenerate,
} from '@/adapters/dom-bridge';

describe('dom-bridge', () => {
  beforeEach(() => {
    document.body.innerHTML = '';
  });

  it('returns false cleanly when elements are missing', () => {
    expect(focusComposer(document)).toBe(false);
    expect(scrollToBottom(document)).toBe(false);
    expect(triggerRegenerate(document)).toBe(false);
    expect(toggleNativeSidebar(document)).toBe(false);
  });

  it('focuses native composer outside overlay', () => {
    document.body.innerHTML = `
      <main><textarea id="native-ta" placeholder="Message"></textarea></main>
    `;
    const ta = document.getElementById('native-ta') as HTMLTextAreaElement;
    const focusSpy = vi.spyOn(ta, 'focus');
    expect(focusComposer(document)).toBe(true);
    expect(focusSpy).toHaveBeenCalledOnce();
  });

  it('ignores controls inside [data-lg-overlay-root]', () => {
    document.body.innerHTML = `
      <div data-lg-overlay-root>
        <textarea id="overlay-ta" placeholder="Overlay"></textarea>
        <button aria-label="Regenerate">Regen</button>
      </div>
    `;
    expect(focusComposer(document)).toBe(false);
    expect(triggerRegenerate(document)).toBe(false);
  });

  it('clicks regenerate button when present and enabled', () => {
    document.body.innerHTML = '<main><button id="regen" aria-label="Regenerate response"></button></main>';
    const btn = document.getElementById('regen') as HTMLButtonElement;
    const clickSpy = vi.spyOn(btn, 'click');
    expect(triggerRegenerate(document)).toBe(true);
    expect(clickSpy).toHaveBeenCalledOnce();
  });

  it('scrolls chat container to bottom', () => {
    document.body.innerHTML = '<main><div role="log" id="log"></div></main>';
    const log = document.getElementById('log') as HTMLDivElement;
    Object.defineProperty(log, 'scrollHeight', { value: 1200, configurable: true });
    expect(scrollToBottom(document)).toBe(true);
    expect(log.scrollTop).toBe(1200);
  });

  it('prefers bot avatar inside active chat layout container over stale outside cards', () => {
    document.body.innerHTML = `
      <div class="stale-card">
        <img src="https://ella.janitorai.com/bot-avatars/artemis-stale.webp" alt="Artemis" />
      </div>
      <div class="_chatLayoutContainer_r55xs_12">
        <div class="_messageDisplayWrapper_1">
          <img src="https://ella.janitorai.com/bot-avatars/eva-active.webp?width=1200" alt="Eva" />
        </div>
      </div>
    `;
    expect(findChatBotAvatarUrl(document)).toBe(
      'https://ella.janitorai.com/bot-avatars/eva-active.webp?width=1200',
    );
  });

  it('skips user avatars and emojis in chat fallback lookup', () => {
    document.body.innerHTML = `
      <div class="_chatLayoutContainer_r55xs_12">
        <div class="_headerContainer_1">
          <img src="https://ella.janitorai.com/emojis/blush.png" alt="emoji" />
          <img src="https://ella.janitorai.com/avatars/user-persona.webp" alt="User" />
        </div>
        <div class="_peekWrapper_1">
          <img src="https://ella.janitorai.com/bot-avatars/eva-peek.webp" alt="Eva" />
        </div>
      </div>
    `;
    expect(findChatBotAvatarUrl(document)).toBe(
      'https://ella.janitorai.com/bot-avatars/eva-peek.webp',
    );
  });
});
