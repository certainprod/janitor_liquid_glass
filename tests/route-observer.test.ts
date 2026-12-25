import { describe, expect, it, vi } from 'vitest';
import { classifyRoute, isSiteSkinRoute, observeRouteChanges } from '@/adapters/route-observer';

describe('classifyRoute', () => {
  it('classifies chat routes', () => {
    expect(classifyRoute('/chats/12345')).toBe('chat');
    expect(classifyRoute('/chats')).toBe('chat');
  });

  it('classifies profile routes', () => {
    expect(classifyRoute('/profiles/abc')).toBe('profile');
  });

  it('classifies character detail routes', () => {
    expect(classifyRoute('/characters/bot-1')).toBe('character');
    expect(
      classifyRoute(
        '/characters/48461e49-4005-4368-9462-8e8d4ecfffaa_character-artemis-the-summer',
      ),
    ).toBe('character');
  });

  it('classifies catalog routes', () => {
    expect(classifyRoute('/')).toBe('catalog');
    expect(classifyRoute('/characters')).toBe('catalog');
    expect(classifyRoute('/search')).toBe('catalog');
    expect(classifyRoute('/discover')).toBe('catalog');
    expect(classifyRoute('/for-you')).toBe('catalog');
    expect(classifyRoute('/foru/27c3af40-e1d7-46a3-ae62-505dde7b1e4f')).toBe('catalog');
  });

  it('classifies workspace and account routes', () => {
    expect(classifyRoute('/my_chats')).toBe('my_chats');
    expect(classifyRoute('/my_characters')).toBe('my_characters');
    expect(classifyRoute('/my_personas')).toBe('my_personas');
    expect(classifyRoute('/create_character')).toBe('create_character');
    expect(classifyRoute('/characters/new')).toBe('create_character');
    expect(classifyRoute('/characters/create')).toBe('create_character');
    expect(classifyRoute('/scripts')).toBe('scripts');
    expect(classifyRoute('/profile-settings')).toBe('settings');
    expect(classifyRoute('/billing')).toBe('settings');
    expect(classifyRoute('/media-library')).toBe('media');
    expect(classifyRoute('/plus')).toBe('plus');
    expect(classifyRoute('/notifications')).toBe('notifications');
    expect(isSiteSkinRoute('notifications')).toBe(true);
    expect(classifyRoute('/analytics')).toBe('analytics');
    expect(isSiteSkinRoute('analytics')).toBe(true);
    expect(isSiteSkinRoute('catalog')).toBe(true);
    expect(isSiteSkinRoute('other')).toBe(false);
  });

  it('classifies other routes', () => {
    expect(classifyRoute('/settings')).toBe('other');
  });
});

describe('observeRouteChanges', () => {
  it('fires callback on pushState and cleans up', () => {
    const onChange = vi.fn();
    const stop = observeRouteChanges(onChange, window);

    window.history.pushState({}, '', '/chats/abc');
    expect(onChange).toHaveBeenCalledWith('chat', '/chats/abc');

    stop();
    window.history.pushState({}, '', '/profiles/xyz');
    expect(onChange).toHaveBeenCalledTimes(1);
  });

  it('detects page-world navigation that bypasses the patched pushState (isolated world)', () => {
    vi.useFakeTimers();
    try {
      window.history.replaceState({}, '', '/');
      const onChange = vi.fn();
      const stop = observeRouteChanges(onChange, window);

      // Page scripts call the native History method, never our content-script wrapper.
      History.prototype.pushState.call(window.history, {}, '', '/chats/page-world');
      expect(onChange).not.toHaveBeenCalled();

      vi.advanceTimersByTime(1000);
      expect(onChange).toHaveBeenCalledWith('chat', '/chats/page-world');

      stop();
      History.prototype.pushState.call(window.history, {}, '', '/profiles/after-stop');
      vi.advanceTimersByTime(1000);
      expect(onChange).toHaveBeenCalledTimes(1);
    } finally {
      vi.useRealTimers();
    }
  });
});
