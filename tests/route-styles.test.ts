// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  createRouteStyleManager,
  getActiveStyleKeys,
  ROUTE_STYLE_ATTR,
} from '@/shell/route-styles';

afterEach(() => {
  document.head.innerHTML = '';
  document.body.innerHTML = '';
  vi.restoreAllMocks();
});

describe('RouteStyleManager', () => {
  it('mounts only active route stylesheets and detaches inactive route skins on SPA transitions', () => {
    vi.spyOn(window, 'matchMedia').mockImplementation((query: string) => ({
      matches: false,
      media: query,
      onchange: null,
      addListener: () => undefined,
      removeListener: () => undefined,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
      dispatchEvent: () => false,
    }));

    const mgr = createRouteStyleManager();

    // Catalog route on desktop: excludes chat, character, workspace, scripts, and mobile
    mgr.sync('catalog', true);
    const catalogKeys = Array.from(document.head.querySelectorAll(`style[${ROUTE_STYLE_ATTR}]`)).map(
      (el) => el.getAttribute(ROUTE_STYLE_ATTR),
    );
    expect(catalogKeys).toEqual(['design-primitives', 'site-shared', 'site-catalog', 'site-profile']);

    // Transition to chat: detaches all site skins and mounts only design-primitives + chat
    mgr.sync('chat', true);
    const chatKeys = Array.from(document.head.querySelectorAll(`style[${ROUTE_STYLE_ATTR}]`)).map(
      (el) => el.getAttribute(ROUTE_STYLE_ATTR),
    );
    expect(chatKeys).toEqual(['design-primitives', 'chat']);

    // Transition to scripts: includes workspace + scripts in exact cascade order
    mgr.sync('scripts', true);
    const scriptsKeys = Array.from(document.head.querySelectorAll(`style[${ROUTE_STYLE_ATTR}]`)).map(
      (el) => el.getAttribute(ROUTE_STYLE_ATTR),
    );
    expect(scriptsKeys).toEqual([
      'design-primitives',
      'site-shared',
      'site-workspace',
      'site-catalog',
      'site-profile',
      'site-scripts',
    ]);

    // Disabling removes all mounted route style elements
    mgr.sync('scripts', false);
    expect(document.head.querySelectorAll(`style[${ROUTE_STYLE_ATTR}]`)).toHaveLength(0);

    mgr.dispose();
  });

  it('includes mobile skin only on compact/touch viewports and returns empty for other routes', () => {
    expect(getActiveStyleKeys('other', true)).toEqual([]);
    expect(getActiveStyleKeys('character', false)).toEqual(['design-primitives', 'character']);
    expect(getActiveStyleKeys('character', true)).toEqual([
      'design-primitives',
      'character',
      'mobile',
    ]);
    expect(getActiveStyleKeys('profile', false)).toEqual([
      'design-primitives',
      'site-shared',
      'site-catalog',
      'site-profile',
    ]);
  });

  it('uses document.adoptedStyleSheets when supported without touching document.head', () => {
    vi.spyOn(window, 'matchMedia').mockImplementation((query: string) => ({
      matches: false,
      media: query,
      onchange: null,
      addListener: () => undefined,
      removeListener: () => undefined,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
      dispatchEvent: () => false,
    }));

    const origCSSStyleSheet = (globalThis as Record<string, unknown>).CSSStyleSheet;
    const origAdopted = Object.getOwnPropertyDescriptor(document, 'adoptedStyleSheets');

    class FakeCSSStyleSheet {
      css = '';
      replaceSync(text: string) {
        this.css = text;
      }
    }

    const foreignSheet = new FakeCSSStyleSheet();
    let sheets: unknown[] = [foreignSheet];
    (globalThis as Record<string, unknown>).CSSStyleSheet = FakeCSSStyleSheet;
    Object.defineProperty(document, 'adoptedStyleSheets', {
      configurable: true,
      get: () => sheets,
      set: (next: unknown[]) => {
        sheets = next;
      },
    });

    try {
      const mgr = createRouteStyleManager();
      mgr.sync('chat', true);

      expect(document.head.querySelectorAll(`style[${ROUTE_STYLE_ATTR}]`)).toHaveLength(0);
      // foreignSheet + design-primitives + chat
      expect(sheets).toHaveLength(3);
      expect(sheets[0]).toBe(foreignSheet);

      // Switching to catalog replaces chat sheet with site sheets (preserving foreignSheet)
      mgr.sync('catalog', true);
      expect(sheets).toHaveLength(5);
      expect(sheets[0]).toBe(foreignSheet);

      // Dispose removes all owned sheets while keeping foreignSheet intact
      mgr.dispose();
      expect(sheets).toEqual([foreignSheet]);
    } finally {
      (globalThis as Record<string, unknown>).CSSStyleSheet = origCSSStyleSheet;
      if (origAdopted) {
        Object.defineProperty(document, 'adoptedStyleSheets', origAdopted);
      } else {
        delete (document as unknown as Record<string, unknown>).adoptedStyleSheets;
      }
    }
  });
});
