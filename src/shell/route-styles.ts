import { isTouchMobile } from '@/adapters/mobile-env';
import type { JanitorRoute } from '@/adapters/route-observer';
import characterSkinCss from '@/styles/character-skin.css?inline';
import chatSkinCss from '@/styles/chat-skin.css?inline';
import designPrimitivesCss from '@/styles/design-primitives.css?inline';
import mobileSkinCss from '@/styles/mobile-skin.css?inline';
import siteCatalogCss from '@/styles/site/catalog.css?inline';
import siteProfileCss from '@/styles/site/profile.css?inline';
import siteScriptsCss from '@/styles/site/scripts.css?inline';
import siteSharedCss from '@/styles/site/shared.css?inline';
import siteWorkspaceCss from '@/styles/site/workspace.css?inline';

export const ROUTE_STYLE_ATTR = 'data-lg-route-style';
const ADOPTED_SENTINEL_PROP = '--lg-route-sheet';
const ADOPTED_SENTINEL_RULE = `:root{${ADOPTED_SENTINEL_PROP}:1}\n`;

export function isOwnedAdoptedSheet(sheet: CSSStyleSheet): boolean {
  try {
    const firstRule = sheet.cssRules?.[0]?.cssText;
    return typeof firstRule === 'string' && firstRule.includes(ADOPTED_SENTINEL_PROP);
  } catch {
    return false;
  }
}

/**
 * Removes any adopted route stylesheets left behind by a previous reloaded/orphaned
 * instance of this content script or userscript (works across isolated worlds via CSSOM).
 */
export function removeStaleAdoptedStyleSheets(doc: Document = document): void {
  if (!Array.isArray(doc.adoptedStyleSheets) || doc.adoptedStyleSheets.length === 0) return;
  try {
    const next = doc.adoptedStyleSheets.filter((s) => !isOwnedAdoptedSheet(s));
    if (next.length !== doc.adoptedStyleSheets.length) {
      doc.adoptedStyleSheets = next;
    }
  } catch {
    // Ignore isolated-world / Xray assignment errors
  }
}

export type RouteStyleKey =
  | 'design-primitives'
  | 'chat'
  | 'character'
  | 'site-shared'
  | 'site-workspace'
  | 'site-catalog'
  | 'site-profile'
  | 'site-scripts'
  | 'mobile';

/** Exact cascade order — design-primitives first, route skins next, mobile overrides last. */
export const ROUTE_STYLE_ORDER: readonly RouteStyleKey[] = [
  'design-primitives',
  'chat',
  'character',
  'site-shared',
  'site-workspace',
  'site-catalog',
  'site-profile',
  'site-scripts',
  'mobile',
];

const STYLE_CONTENT: Record<RouteStyleKey, string> = {
  'design-primitives': designPrimitivesCss,
  chat: chatSkinCss,
  character: characterSkinCss,
  'site-shared': siteSharedCss,
  'site-workspace': siteWorkspaceCss,
  'site-catalog': siteCatalogCss,
  'site-profile': siteProfileCss,
  'site-scripts': siteScriptsCss,
  mobile: mobileSkinCss,
};

const MOBILE_MEDIA_QUERY = '(max-width: 960px)';

/**
 * Computes the minimal ordered set of stylesheet keys needed for `route`.
 * Inactive route skins are detached so Blink's right-to-left selector matcher
 * never evaluates hundreds of irrelevant `[class*=...]` rules.
 */
export function getActiveStyleKeys(
  route: JanitorRoute,
  includeMobile: boolean,
): RouteStyleKey[] {
  if (route === 'other') return [];

  const keys: RouteStyleKey[] = ['design-primitives'];
  if (route === 'chat') {
    keys.push('chat');
  } else if (route === 'character') {
    keys.push('character');
  } else {
    keys.push('site-shared');
    if (route !== 'catalog' && route !== 'profile') {
      keys.push('site-workspace');
    }
    keys.push('site-catalog', 'site-profile');
    if (route === 'scripts') {
      keys.push('site-scripts');
    }
  }

  if (includeMobile) {
    keys.push('mobile');
  }
  return keys;
}

export interface RouteStyleManager {
  sync(route: JanitorRoute, active: boolean): void;
  dispose(): void;
}

function canUseAdoptedStyleSheets(doc: Document): boolean {
  if (typeof CSSStyleSheet === 'undefined' || !Array.isArray(doc.adoptedStyleSheets)) {
    return false;
  }
  try {
    const probe = new CSSStyleSheet();
    if (typeof probe.replaceSync !== 'function') return false;
    // Verify the isolated world is allowed to assign `doc.adoptedStyleSheets`
    // (Firefox Xray vision may throw when assigning an isolated-world array).
    const prev = doc.adoptedStyleSheets;
    doc.adoptedStyleSheets = [...prev];
    return true;
  } catch {
    return false;
  }
}

/**
 * Lazily parses and mounts only the stylesheets required for the active JanitorAI route,
 * preserving exact cascade order across Chrome MV3, Firefox MV2, and Safari Userscripts.
 *
 * Uses `document.adoptedStyleSheets` when supported (zero `<style>` nodes in `<head>`,
 * zero SSR hydration interference, zero re-parsing across SPA transitions) and falls back
 * transparently to `<style data-lg-route-style="...">` elements where unavailable.
 */
export function createRouteStyleManager(
  doc: Document = document,
  win: Window = window,
): RouteStyleManager {
  const useAdopted = canUseAdoptedStyleSheets(doc);
  const sheetCache = new Map<RouteStyleKey, CSSStyleSheet>();
  const styleElCache = new Map<RouteStyleKey, HTMLStyleElement>();
  const ownedSheets = new Set<CSSStyleSheet>();

  let currentRoute: JanitorRoute = 'other';
  let currentActive = false;
  let activeKeySig = '';
  let disposed = false;

  const mediaQuery =
    typeof win.matchMedia === 'function' ? win.matchMedia(MOBILE_MEDIA_QUERY) : null;

  const shouldIncludeMobile = () =>
    Boolean(mediaQuery?.matches) ||
    isTouchMobile({
      innerWidth: win.innerWidth,
      matchMedia:
        typeof win.matchMedia === 'function' ? (q: string) => win.matchMedia(q) : undefined,
    });

  const getConstructedSheet = (key: RouteStyleKey): CSSStyleSheet => {
    let sheet = sheetCache.get(key);
    if (!sheet) {
      sheet = new CSSStyleSheet();
      sheet.replaceSync(`${ADOPTED_SENTINEL_RULE}${STYLE_CONTENT[key]}`);
      sheetCache.set(key, sheet);
      ownedSheets.add(sheet);
    }
    return sheet;
  };

  const getStyleEl = (key: RouteStyleKey): HTMLStyleElement => {
    let el = styleElCache.get(key);
    if (!el) {
      el = doc.createElement('style');
      el.setAttribute(ROUTE_STYLE_ATTR, key);
      el.textContent = STYLE_CONTENT[key];
      styleElCache.set(key, el);
    }
    return el;
  };

  const applyAdopted = (desired: RouteStyleKey[]): boolean => {
    try {
      const foreign = doc.adoptedStyleSheets.filter(
        (s) => !ownedSheets.has(s) && !isOwnedAdoptedSheet(s),
      );
      const nextOwned = desired.map(getConstructedSheet);
      doc.adoptedStyleSheets = [...foreign, ...nextOwned];
      return true;
    } catch {
      return false;
    }
  };

  const applyStyleElements = (desired: RouteStyleKey[]) => {
    const desiredSet = new Set<RouteStyleKey>(desired);
    for (const [key, el] of styleElCache.entries()) {
      if (!desiredSet.has(key) && el.isConnected) {
        el.remove();
      }
    }

    const mountPoint = doc.head || doc.documentElement;
    if (mountPoint && desired.length > 0) {
      let prev: HTMLStyleElement | null = null;
      for (const key of desired) {
        const el = getStyleEl(key);
        if (!el.isConnected) {
          if (prev && prev.parentNode === mountPoint) {
            prev.insertAdjacentElement('afterend', el);
          } else {
            mountPoint.appendChild(el);
          }
        } else if (
          prev &&
          !(prev.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING)
        ) {
          prev.insertAdjacentElement('afterend', el);
        }
        prev = el;
      }
    }
  };

  let adoptedActive = useAdopted;

  const apply = () => {
    if (disposed) return;
    const desired = currentActive
      ? getActiveStyleKeys(currentRoute, shouldIncludeMobile())
      : [];
    const nextSig = desired.join('|');
    if (nextSig === activeKeySig) {
      if (adoptedActive) {
        const allAdopted = desired.every((k) => {
          const s = sheetCache.get(k);
          return s !== undefined && doc.adoptedStyleSheets.includes(s);
        });
        if (allAdopted) return;
      } else {
        const allConnected = desired.every((k) => styleElCache.get(k)?.isConnected);
        if (allConnected) return;
      }
    }

    if (adoptedActive) {
      if (!applyAdopted(desired)) {
        adoptedActive = false;
        applyStyleElements(desired);
      }
    } else {
      applyStyleElements(desired);
    }

    activeKeySig = nextSig;
  };

  const onMediaChange = () => {
    if (!disposed && currentActive) apply();
  };
  mediaQuery?.addEventListener?.('change', onMediaChange);

  return {
    sync(route, active) {
      currentRoute = route;
      currentActive = active;
      apply();
    },
    dispose() {
      disposed = true;
      mediaQuery?.removeEventListener?.('change', onMediaChange);
      if (adoptedActive && ownedSheets.size > 0) {
        try {
          doc.adoptedStyleSheets = doc.adoptedStyleSheets.filter((s) => !ownedSheets.has(s));
        } catch {
          // Ignore teardown errors on detached documents
        }
      }
      sheetCache.clear();
      ownedSheets.clear();
      for (const el of styleElCache.values()) {
        if (el.isConnected) el.remove();
      }
      styleElCache.clear();
      activeKeySig = '';
    },
  };
}
