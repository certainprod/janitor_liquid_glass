import React from 'react';
import ReactDOM from 'react-dom/client';
import { defineContentScript } from 'wxt/sandbox';
import { isCloudflareChallenge } from '@/adapters/cloudflare-guard';
import {
  bindIdleCallbacksToWindow,
  installFirefoxWebGLGuard,
} from '@/adapters/firefox-webgl-bridge';
import { classifyRoute, type JanitorRoute, observeRouteChanges } from '@/adapters/route-observer';
import {
  type ExtensionSettings,
  loadSettings,
  saveSettings,
  subscribeSettings,
} from '@/storage/settings';
import { GlassShellRoot } from '@/shell/GlassShellRoot';
import '@/styles/overlay.css';
import '@/styles/chat-skin.css';

const OVERLAY_ATTR = 'data-lg-overlay-root';
const LOG_PREFIX = '[JanitorAI Liquid Glass]';

/** Overlays left by a previous (reloaded/updated) instance of this content script. */
function removeStaleOverlays() {
  document.querySelectorAll(`[${OVERLAY_ATTR}]`).forEach((el) => el.remove());
}

export default defineContentScript({
  matches: ['https://janitorai.com/*'],
  runAt: 'document_idle',
  main(ctx) {
    if (isCloudflareChallenge(document)) {
      return;
    }

    const restoreIdleCallbacks = bindIdleCallbacksToWindow();
    const restoreWebGLGuard = installFirefoxWebGLGuard();
    removeStaleOverlays();

    let currentRoute: JanitorRoute = classifyRoute(window.location.pathname);
    let currentSettings: ExtensionSettings | null = null;
    let hostEl: HTMLDivElement | null = null;
    let reactRoot: ReactDOM.Root | null = null;

    const clearDomFlags = () => {
      const html = document.documentElement;
      html.removeAttribute('data-lg-jai');
      html.removeAttribute('data-lg-route');
      html.removeAttribute('data-lg-mode');
      html.removeAttribute('data-lg-material');
      html.removeAttribute('data-lg-bubbles');
      html.removeAttribute('data-lg-backdrop');
      html.style.removeProperty('--lg-jai-art-url');
    };

    let artTimer: number | null = null;
    const stopArtTimer = () => {
      if (artTimer !== null) {
        window.clearTimeout(artTimer);
        artTimer = null;
      }
    };

    /**
     * Reads the bot avatar image URL from the chat DOM and exposes it via CSS
     * `--lg-jai-art-url` so the Art backdrop uses pure CSS blur (no canvas CORS taint).
     */
    const syncChatArt = (retriesLeft = 6) => {
      stopArtTimer();
      const html = document.documentElement;
      const img =
        document.querySelector<HTMLImageElement>('img[src*="bot-avatars"]') ??
        document.querySelector<HTMLImageElement>('[class*="_accordionPanel_"] img') ??
        document.querySelector<HTMLImageElement>('[class*="_headerContainer_"] img');
      const src = img?.currentSrc || img?.src || '';
      if (src) {
        const escaped = src.replace(/"/g, '\\"');
        html.style.setProperty('--lg-jai-art-url', `url("${escaped}")`);
        return;
      }
      if (retriesLeft > 0 && currentRoute === 'chat' && !ctx.isInvalid) {
        artTimer = window.setTimeout(() => syncChatArt(retriesLeft - 1), 600);
      }
    };

    const unmountOverlay = () => {
      stopArtTimer();
      reactRoot?.unmount();
      reactRoot = null;
      hostEl?.remove();
      hostEl = null;
    };

    const sync = () => {
      if (ctx.isInvalid) return;

      const active =
        currentSettings !== null &&
        currentSettings.enabled &&
        currentRoute === 'chat' &&
        !isCloudflareChallenge(document);

      if (!active || !currentSettings) {
        clearDomFlags();
        unmountOverlay();
        return;
      }

      const html = document.documentElement;
      html.setAttribute('data-lg-jai', 'on');
      html.setAttribute('data-lg-route', currentRoute);
      html.setAttribute('data-lg-mode', currentSettings.renderMode);
      html.setAttribute('data-lg-material', currentSettings.material);
      html.setAttribute('data-lg-bubbles', currentSettings.chatBubbleGlass ? 'on' : 'off');
      html.setAttribute('data-lg-backdrop', currentSettings.chatBackdrop);
      if (currentSettings.chatBackdrop === 'art') {
        syncChatArt();
      } else {
        stopArtTimer();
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
          <GlassShellRoot settings={currentSettings} onUpdate={handleUpdate} />
        </React.StrictMode>,
      );
    };

    const applySettings = (next: ExtensionSettings) => {
      currentSettings = next;
      sync();
    };

    function handleUpdate(patch: Partial<Omit<ExtensionSettings, 'schemaVersion'>>) {
      saveSettings(patch).then(applySettings, (error: unknown) => {
        console.warn(`${LOG_PREFIX} Failed to save settings:`, error);
      });
    }

    const stopRoute = observeRouteChanges((route) => {
      currentRoute = route;
      sync();
    });

    const stopSettings = subscribeSettings(applySettings);

    loadSettings().then(
      (initial) => {
        // A storage change may have arrived first; it is newer than this initial read.
        if (currentSettings === null) applySettings(initial);
      },
      (error: unknown) => {
        console.warn(`${LOG_PREFIX} Failed to load settings:`, error);
      },
    );

    // Fires on extension reload/update/disable (about:debugging "Reload"), so a dead
    // instance never leaves an orphaned overlay, poll timer or patched history behind.
    // No unload handler: it is redundant on navigation and would break bfcache restores.
    ctx.onInvalidated(() => {
      stopRoute();
      stopSettings();
      clearDomFlags();
      unmountOverlay();
      restoreWebGLGuard();
      restoreIdleCallbacks();
    });
  },
});
