import { afterEach, describe, expect, it } from 'vitest';
import {
  installMobileEnvFlags,
  isCompactViewport,
  isIOSSafari,
  isTouchMobile,
} from '@/adapters/mobile-env';
import {
  loadSettings,
  saveSettings,
  STORAGE_KEY,
  subscribeSettings,
} from '@/storage/settings';

describe('mobile-env detection', () => {
  it('detects iPhone and iPadOS desktop-class Safari UAs', () => {
    expect(
      isIOSSafari({
        userAgent:
          'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1',
      }),
    ).toBe(true);

    expect(
      isIOSSafari({
        userAgent:
          'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15',
        maxTouchPoints: 5,
      }),
    ).toBe(true);

    expect(
      isIOSSafari({
        userAgent:
          'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15',
        maxTouchPoints: 0,
      }),
    ).toBe(false);
  });

  it('detects touch mobile devices and compact viewports accurately', () => {
    expect(
      isTouchMobile({
        userAgent:
          'Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36',
      }),
    ).toBe(true);

    expect(
      isTouchMobile({
        userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Firefox/134.0',
        innerWidth: 390,
        matchMedia: (q) => ({ matches: q === '(pointer: coarse)' }),
      }),
    ).toBe(true);

    expect(
      isTouchMobile({
        userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Firefox/134.0',
        innerWidth: 1440,
        matchMedia: () => ({ matches: false }),
      }),
    ).toBe(false);

    expect(isCompactViewport({ innerWidth: 390 })).toBe(true);
    expect(isCompactViewport({ innerWidth: 1280 })).toBe(false);
  });

  it('toggles and cleans up html data-lg-mobile / data-lg-ios attributes', () => {
    const cleanup = installMobileEnvFlags(document, window);
    cleanup();
    expect(document.documentElement.hasAttribute('data-lg-mobile')).toBe(false);
    expect(document.documentElement.hasAttribute('data-lg-ios')).toBe(false);
  });
});

describe('settings localStorage fallback (Safari iOS Userscript mode)', () => {
  const store = new Map<string, string>();
  const originalLocalStorage = Object.getOwnPropertyDescriptor(window, 'localStorage');

  afterEach(() => {
    store.clear();
    if (originalLocalStorage) {
      Object.defineProperty(window, 'localStorage', originalLocalStorage);
    }
  });

  it('persists and notifies subscribers when browser.storage is unavailable', async () => {
    Object.defineProperty(window, 'localStorage', {
      configurable: true,
      value: {
        getItem: (key: string) => store.get(key) ?? null,
        setItem: (key: string, value: string) => {
          store.set(key, value);
        },
        removeItem: (key: string) => {
          store.delete(key);
        },
      },
    });

    const received: string[] = [];
    const unsubscribe = subscribeSettings((next) => {
      received.push(next.material);
    });

    const saved = await saveSettings({ material: 'tinted', renderMode: 'lite' });
    expect(saved.material).toBe('tinted');
    expect(saved.renderMode).toBe('lite');
    expect(received).toContain('tinted');

    const loaded = await loadSettings();
    expect(loaded.material).toBe('tinted');
    expect(loaded.renderMode).toBe('lite');

    unsubscribe();
  });
});
