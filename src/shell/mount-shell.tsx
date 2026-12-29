import React from 'react';
import ReactDOM from 'react-dom/client';
import { isCloudflareChallenge } from '@/adapters/cloudflare-guard';
import {
  bindIdleCallbacksToWindow,
  installFirefoxWebGLGuard,
} from '@/adapters/firefox-webgl-bridge';
import { installDetailsAnimator } from '@/adapters/details-animator';
import { installCardSpotlight } from '@/adapters/card-spotlight';
import { installCardTagsClamp } from '@/adapters/card-tags-clamp';
import { installChatStreaming } from '@/adapters/chat-streaming';
import { installPopupExitAnimator } from '@/adapters/exit-animator';
import { installMobileEnvFlags } from '@/adapters/mobile-env';
import { installNativeSelectGlass } from '@/adapters/native-select-glass';
import { installPanelTransitions } from '@/adapters/panel-transitions';
import { installScrollFadeObserver } from '@/adapters/scroll-fade';
import { installSegmentedSliders } from '@/adapters/segmented-slider';
import { installTagColorBridge } from '@/adapters/tag-colors';
import { installTitleNormalizer } from '@/adapters/title-normalizer';
import { findChatBotAvatarUrl } from '@/adapters/dom-bridge';
import {
  classifyRoute,
  isSiteSkinRoute,
  type JanitorRoute,
  observeRouteChanges,
} from '@/adapters/route-observer';
import {
  type ExtensionSettings,
  loadSettings,
  saveSettings,
  subscribeSettings,
} from '@/storage/settings';
import { GlassShellRoot } from '@/shell/GlassShellRoot';
import {
  createRouteStyleManager,
  removeStaleAdoptedStyleSheets,
  ROUTE_STYLE_ATTR,
} from '@/shell/route-styles';
import '@/styles/overlay.css';

const OVERLAY_ATTR = 'data-lg-overlay-root';
const LOG_PREFIX = '[JanitorAI Liquid Glass]';

export interface MountShellOptions {
  /** Show the compact floating dock trigger (e.g. in iOS Safari Userscripts without a toolbar popup). */
  showFloatingDock?: boolean;
  /** Optional invalidation checker for WXT content script lifecycle. */
  isInvalid?: () => boolean;
}

function setAttrIfChanged(el: Element, name: string, value: string): void {
  if (el.getAttribute(name) !== value) {
    el.setAttribute(name, value);
  }
}

function removeAttrIfPresent(el: Element, name: string): void {
  if (el.hasAttribute(name)) {
    el.removeAttribute(name);
  }
}

/** Overlays and portal slots left by a previous (reloaded/updated) instance of this script. */
function removeStaleOverlays() {
  removeStaleAdoptedStyleSheets(document);
  document.querySelectorAll(`style[${ROUTE_STYLE_ATTR}]`).forEach((el) => el.remove());
  document.querySelectorAll(`[${OVERLAY_ATTR}]`).forEach((el) => el.remove());
  document.querySelectorAll('[data-lg-portal-slot]').forEach((el) => el.remove());
  document.querySelectorAll('[data-lg-site-switch-slot]').forEach((el) => el.remove());
  document.querySelectorAll('[data-lg-site-backdrop-layer]').forEach((el) => el.remove());
  document
    .querySelectorAll(
      '[data-lg-chat-settings-tab-slot], [data-lg-chat-settings-panel-slot], [data-lg-chat-settings-menu-slot], [data-lg-settings-nav-slot], [data-lg-settings-panel-slot]',
    )
    .forEach((el) => el.remove());
  document
    .querySelectorAll(
      '[data-lg-settings-hidden], [data-lg-chat-settings-hidden], [data-lg-chat-settings-active]',
    )
    .forEach((el) => {
      el.removeAttribute('data-lg-settings-hidden');
      el.removeAttribute('data-lg-chat-settings-hidden');
      el.removeAttribute('data-lg-chat-settings-active');
    });
  document
    .querySelectorAll('[data-lg-replaced], [data-lg-replaced-select], [data-lg-replaced-switch]')
    .forEach((el) => {
      el.removeAttribute('data-lg-replaced');
      el.removeAttribute('data-lg-replaced-select');
      el.removeAttribute('data-lg-replaced-switch');
    });
  document.querySelectorAll('[data-lg-site-switch-replaced]').forEach((el) => {
    const mode = el.getAttribute('data-lg-site-switch-replaced');
    el.removeAttribute('data-lg-site-switch-replaced');
    if (el instanceof HTMLElement && mode === 'hidden') {
      el.style.removeProperty('position');
      el.style.removeProperty('opacity');
      el.style.removeProperty('width');
      el.style.removeProperty('height');
      el.style.removeProperty('margin');
      el.style.removeProperty('padding');
      el.style.removeProperty('overflow');
      el.style.removeProperty('pointer-events');
    }
    if (el instanceof HTMLElement) {
      el.querySelectorAll<HTMLElement>('input[type="checkbox"], [class*="_toggleTrack_"], .chakra-switch__track, [class*="toggleTrack" i]').forEach((child) => {
        if (child.style.display === 'none') child.style.removeProperty('display');
        if (child.style.pointerEvents === 'none' && child.style.opacity === '0') {
          child.style.removeProperty('position');
          child.style.removeProperty('opacity');
          child.style.removeProperty('width');
          child.style.removeProperty('height');
          child.style.removeProperty('margin');
          child.style.removeProperty('padding');
          child.style.removeProperty('overflow');
          child.style.removeProperty('pointer-events');
        }
      });
    }
  });
}

/**
 * Shared bootstrapper used by both the WXT WebExtension content script
 * (Chrome / Firefox / Android / Safari Web Extension) and the standalone
 * Safari iOS Userscript bundle.
 */
export function mountJanitorLiquidGlass(options: MountShellOptions = {}): () => void {
  if (isCloudflareChallenge(document)) {
    return () => {};
  }

  const isInvalid = options.isInvalid ?? (() => false);
  const showFloatingDock = options.showFloatingDock ?? false;

  const restoreIdleCallbacks = bindIdleCallbacksToWindow();
  const restoreWebGLGuard = installFirefoxWebGLGuard();
  const stopMobileEnv = installMobileEnvFlags();
  removeStaleOverlays();
  const routeStyles = createRouteStyleManager();

  let currentRoute: JanitorRoute = classifyRoute(window.location.pathname);
  let currentPath = window.location.pathname;
  let lastChatPath: string | null = null;
  let lastArtUrl = '';
  let lastResolvedArtUrl = '';
  let staleArtUrl: string | null = null;
  let currentSettings: ExtensionSettings | null = null;
  let hostEl: HTMLDivElement | null = null;
  let reactRoot: ReactDOM.Root | null = null;
  let stopExitAnimator: (() => void) | null = null;
  let stopDetailsAnimator: (() => void) | null = null;
  let stopScrollFade: (() => void) | null = null;
  let stopChatStreaming: (() => void) | null = null;
  let stopPanelTransitions: (() => void) | null = null;
  let stopCardSpotlight: (() => void) | null = null;
  let stopCardTagsClamp: (() => void) | null = null;
  let stopSegmentedSliders: (() => void) | null = null;
  let stopTagColorBridge: (() => void) | null = null;
  let stopNativeSelectGlass: (() => void) | null = null;
  let stopTitleNormalizer: (() => void) | null = null;

  const clearDomFlags = () => {
    const html = document.documentElement;
    html.removeAttribute('data-lg-jai');
    html.removeAttribute('data-lg-route');
    html.removeAttribute('data-lg-mode');
    html.removeAttribute('data-lg-material');
    html.removeAttribute('data-lg-bubbles');
    html.removeAttribute('data-lg-backdrop');
    html.removeAttribute('data-lg-chat-width');
    html.removeAttribute('data-lg-blur');
    html.removeAttribute('data-lg-site-backdrop');
    html.style.removeProperty('--lg-jai-art-url');
    html.style.removeProperty('--lg-jai-art-blur');
    html.style.removeProperty('--lg-jai-art-brightness');
    lastChatPath = null;
    lastArtUrl = '';
    staleArtUrl = null;
  };

  let artTimer: number | null = null;
  const stopArtTimer = () => {
    if (artTimer !== null) {
      window.clearTimeout(artTimer);
      artTimer = null;
    }
  };

  const sanitizeCssImageUrl = (raw: string): string | null => {
    const trimmed = raw.trim();
    if (!trimmed) return null;
    if (trimmed.startsWith('data:image/')) {
      return trimmed.replace(/[\r\n]/g, '').replace(/\\/g, '\\\\').replace(/"/g, '\\"');
    }
    try {
      const parsed = new URL(trimmed, window.location.href);
      if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;
      return parsed.href.replace(/[\r\n]/g, '').replace(/\\/g, '\\\\').replace(/"/g, '\\"');
    } catch {
      return null;
    }
  };

  const artBaseKey = (url: string): string => url.split('?')[0] ?? url;

  const ART_RETRY_DELAYS_MS = [150, 300, 500, 800, 1200, 1800, 2500] as const;

  /**
   * Reads the active bot avatar image URL from the chat DOM and exposes it via CSS
   * `--lg-jai-art-url` so the Art backdrop uses pure CSS blur (no canvas CORS taint).
   * During SPA transitions between chats, ignores the previous chat's URL while retrying
   * so another bot's art cannot get stuck behind the newly opened chat.
   */
  const syncChatArt = (attempt = 0) => {
    stopArtTimer();
    if (isInvalid() || currentRoute !== 'chat') return;
    const html = document.documentElement;
    const raw = findChatBotAvatarUrl(document);
    const safeUrl = raw ? sanitizeCssImageUrl(raw) : null;
    const isStaleFromPreviousChat =
      safeUrl !== null && staleArtUrl !== null && artBaseKey(safeUrl) === artBaseKey(staleArtUrl);
    const hasMoreRetries = attempt < ART_RETRY_DELAYS_MS.length;

    if (safeUrl && (!isStaleFromPreviousChat || attempt >= ART_RETRY_DELAYS_MS.length - 2)) {
      lastArtUrl = safeUrl;
      lastResolvedArtUrl = safeUrl;
      if (!isStaleFromPreviousChat) {
        staleArtUrl = null;
      }
      html.style.setProperty('--lg-jai-art-url', `url("${safeUrl}")`);
      return;
    }

    if (hasMoreRetries) {
      artTimer = window.setTimeout(() => syncChatArt(attempt + 1), ART_RETRY_DELAYS_MS[attempt]);
    }
  };

  const unmountOverlay = () => {
    stopArtTimer();
    stopExitAnimator?.();
    stopExitAnimator = null;
    stopDetailsAnimator?.();
    stopDetailsAnimator = null;
    stopScrollFade?.();
    stopScrollFade = null;
    stopChatStreaming?.();
    stopChatStreaming = null;
    stopPanelTransitions?.();
    stopPanelTransitions = null;
    stopCardSpotlight?.();
    stopCardSpotlight = null;
    stopCardTagsClamp?.();
    stopCardTagsClamp = null;
    stopSegmentedSliders?.();
    stopSegmentedSliders = null;
    stopTagColorBridge?.();
    stopTagColorBridge = null;
    stopNativeSelectGlass?.();
    stopNativeSelectGlass = null;
    stopTitleNormalizer?.();
    stopTitleNormalizer = null;
    reactRoot?.unmount();
    reactRoot = null;
    hostEl?.remove();
    hostEl = null;
  };

  const sync = () => {
    if (isInvalid()) return;

    const active =
      currentSettings !== null &&
      currentSettings.enabled &&
      isSiteSkinRoute(currentRoute) &&
      !isCloudflareChallenge(document);

    if (!active || !currentSettings) {
      routeStyles.sync(currentRoute, false);
      clearDomFlags();
      unmountOverlay();
      return;
    }

    routeStyles.sync(currentRoute, true);

    const html = document.documentElement;
    setAttrIfChanged(html, 'data-lg-jai', 'on');
    setAttrIfChanged(html, 'data-lg-route', currentRoute);
    setAttrIfChanged(html, 'data-lg-mode', currentSettings.renderMode);
    setAttrIfChanged(html, 'data-lg-material', currentSettings.material);
    setAttrIfChanged(html, 'data-lg-bubbles', currentSettings.chatBubbleGlass ? 'on' : 'off');
    setAttrIfChanged(html, 'data-lg-blur', currentSettings.glassBlur);

    if (currentRoute === 'chat') {
      if (lastChatPath !== currentPath) {
        if (lastChatPath !== null || lastResolvedArtUrl) {
          staleArtUrl = lastArtUrl || lastResolvedArtUrl || null;
        }
        lastChatPath = currentPath;
        lastArtUrl = '';
        html.style.removeProperty('--lg-jai-art-url');
      }
      setAttrIfChanged(html, 'data-lg-backdrop', currentSettings.chatBackdrop);
      setAttrIfChanged(html, 'data-lg-chat-width', currentSettings.chatWidth);
      const artBlurVal = `${currentSettings.artBlur}px`;
      if (html.style.getPropertyValue('--lg-jai-art-blur') !== artBlurVal) {
        html.style.setProperty('--lg-jai-art-blur', artBlurVal);
      }
      const artBrightVal = `${currentSettings.artBrightness / 100}`;
      if (html.style.getPropertyValue('--lg-jai-art-brightness') !== artBrightVal) {
        html.style.setProperty('--lg-jai-art-brightness', artBrightVal);
      }
      removeAttrIfPresent(html, 'data-lg-site-backdrop');
      if (currentSettings.chatBackdrop === 'art') {
        if (!lastArtUrl || staleArtUrl !== null) {
          syncChatArt();
        }
      } else {
        stopArtTimer();
      }
    } else {
      // Keep native page background untouched on creator profile pages
      lastChatPath = null;
      lastArtUrl = '';
      removeAttrIfPresent(html, 'data-lg-backdrop');
      removeAttrIfPresent(html, 'data-lg-chat-width');
      html.style.removeProperty('--lg-jai-art-url');
      html.style.removeProperty('--lg-jai-art-blur');
      html.style.removeProperty('--lg-jai-art-brightness');
      if (currentRoute !== 'profile') {
        setAttrIfChanged(html, 'data-lg-site-backdrop', currentSettings.siteBackdrop);
      } else {
        removeAttrIfPresent(html, 'data-lg-site-backdrop');
      }
      stopArtTimer();
    }

    if (!stopExitAnimator) {
      stopExitAnimator = installPopupExitAnimator();
    }
    if (!stopDetailsAnimator) {
      stopDetailsAnimator = installDetailsAnimator();
    }
    if (currentRoute === 'chat') {
      stopCardSpotlight?.();
      stopCardSpotlight = null;
      stopCardTagsClamp?.();
      stopCardTagsClamp = null;
      stopTagColorBridge?.();
      stopTagColorBridge = null;
      stopNativeSelectGlass?.();
      stopNativeSelectGlass = null;
      stopTitleNormalizer?.();
      stopTitleNormalizer = null;
      if (currentSettings.renderMode === 'lite') {
        if (!stopSegmentedSliders) {
          stopSegmentedSliders = installSegmentedSliders({ deferInitial: true });
        }
      } else {
        stopSegmentedSliders?.();
        stopSegmentedSliders = null;
      }
      if (!stopScrollFade) {
        stopScrollFade = installScrollFadeObserver();
      }
      if (!stopChatStreaming) {
        stopChatStreaming = installChatStreaming();
      }
      if (!stopPanelTransitions) {
        stopPanelTransitions = installPanelTransitions();
      }
    } else {
      if (!stopSegmentedSliders) {
        stopSegmentedSliders = installSegmentedSliders({ deferInitial: true });
      }
      if (!stopTagColorBridge) {
        stopTagColorBridge = installTagColorBridge();
      }
      if (!stopCardTagsClamp) {
        stopCardTagsClamp = installCardTagsClamp();
      }
      if (!stopNativeSelectGlass) {
        stopNativeSelectGlass = installNativeSelectGlass();
      }
      const useTitleNormalizer =
        currentSettings.titleCaseMode === 'clean' && currentRoute !== 'create_character';
      if (useTitleNormalizer && !stopTitleNormalizer) {
        stopTitleNormalizer = installTitleNormalizer();
      } else if (!useTitleNormalizer && stopTitleNormalizer) {
        stopTitleNormalizer();
        stopTitleNormalizer = null;
      }
      const useSpotlight =
        currentRoute === 'catalog' ||
        currentRoute === 'my_chats' ||
        currentRoute === 'my_characters' ||
        currentRoute === 'my_personas' ||
        currentRoute === 'profile' ||
        currentRoute === 'scripts';
      if (!stopCardSpotlight && useSpotlight) {
        stopCardSpotlight = installCardSpotlight();
      } else if (!useSpotlight) {
        stopCardSpotlight?.();
        stopCardSpotlight = null;
      }
      stopScrollFade?.();
      stopScrollFade = null;
      stopChatStreaming?.();
      stopChatStreaming = null;
      stopPanelTransitions?.();
      stopPanelTransitions = null;
    }

    // Mount in Light DOM with data-glass-skip so liquid-glass's dom-snapshot
    // walks document.body directly to refract the real JanitorAI page behind it.
    if (!hostEl || !reactRoot) {
      hostEl = document.createElement('div');
      hostEl.setAttribute(OVERLAY_ATTR, '');
      hostEl.setAttribute('data-glass-skip', '');
      document.body.appendChild(hostEl);
      reactRoot = ReactDOM.createRoot(hostEl);
    }

    reactRoot.render(
      <React.StrictMode>
        <GlassShellRoot
          settings={currentSettings}
          route={currentRoute}
          pathname={currentPath}
          onUpdate={handleUpdate}
          showFloatingDock={showFloatingDock}
        />
      </React.StrictMode>,
    );
  };

  let disposed = false;

  const applySettings = (next: ExtensionSettings) => {
    if (disposed) return;
    currentSettings = next;
    sync();
  };

  function handleUpdate(patch: Partial<Omit<ExtensionSettings, 'schemaVersion'>>) {
    saveSettings(patch).then(applySettings, (error: unknown) => {
      console.warn(`${LOG_PREFIX} Failed to save settings:`, error);
    });
  }

  const stopRoute = observeRouteChanges((route, pathname) => {
    if (disposed) return;
    currentRoute = route;
    currentPath = pathname;
    sync();
  });

  const stopSettings = subscribeSettings(applySettings);

  loadSettings().then(
    (initial) => {
      // A storage change may have arrived first; it is newer than this initial read.
      if (!disposed && currentSettings === null) applySettings(initial);
    },
    (error: unknown) => {
      console.warn(`${LOG_PREFIX} Failed to load settings:`, error);
    },
  );

  return () => {
    disposed = true;
    stopRoute();
    stopSettings();
    routeStyles.dispose();
    clearDomFlags();
    unmountOverlay();
    stopMobileEnv();
    restoreWebGLGuard();
    restoreIdleCallbacks();
  };
}
