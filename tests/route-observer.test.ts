import { describe, expect, it, vi } from 'vitest';
import { classifyRoute, observeRouteChanges } from '@/adapters/route-observer';

describe('classifyRoute', () => {
  it('classifies chat routes', () => {
    expect(classifyRoute('/chats/12345')).toBe('chat');
    expect(classifyRoute('/chats')).toBe('chat');
  });

  it('classifies profile routes', () => {
    expect(classifyRoute('/profiles/abc')).toBe('profile');
  });

  it('classifies catalog routes', () => {
    expect(classifyRoute('/')).toBe('catalog');
    expect(classifyRoute('/characters/bot-1')).toBe('catalog');
    expect(classifyRoute('/search')).toBe('catalog');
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
