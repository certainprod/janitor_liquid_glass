import React, { useEffect } from 'react';
import type { JanitorRoute } from '@/adapters/route-observer';
import { GlassStyles } from '@/components/liquid-glass';
import type { ExtensionSettings } from '@/storage/settings';
import { CatalogControlsBridge } from './CatalogControlsBridge';
import { CharacterControlsBridge } from './CharacterControlsBridge';
import { ChatFloatingDock } from './ChatFloatingDock';
import { ShellErrorBoundary } from './ErrorBoundary';
import { NativeControlsBridge } from './NativeControlsBridge';
import { SiteBackdropLayer } from './SiteBackdropLayer';
import { SiteSwitchesBridge } from './SiteSwitchesBridge';

const SIDE_PANEL_SELECTOR =
  '[class*="_panel_rum1c_"], [class*="_panel_"][class*="_docs_"], [class*="_dockedPanel_"]';
const PEEK_SELECTOR = '[class*="_peekWrapper_"]';
const CHAT_LAYOUT_FLAG_SELECTOR = `${SIDE_PANEL_SELECTOR}, ${PEEK_SELECTOR}`;

interface GlassShellRootProps {
  settings: ExtensionSettings;
  route: JanitorRoute;
  pathname?: string;
  onUpdate: (patch: Partial<Omit<ExtensionSettings, 'schemaVersion'>>) => void;
  showFloatingDock?: boolean;
}

export function GlassShellRoot({
  settings,
  route,
  pathname,
  onUpdate,
  showFloatingDock = false,
}: GlassShellRootProps) {
  const isWebgl = settings.renderMode === 'webgl' && route !== 'other';
  const useSiteSwitches = isWebgl && route !== 'chat' && route !== 'character';

  // Sync chat root layout flags (`data-lg-panel-open`, `data-lg-peek-open`) in both
  // WebGL and Lite modes without expensive root `html:has([class*=...])` selectors.
  useEffect(() => {
    const html = document.documentElement;
    if (route !== 'chat') {
      html.removeAttribute('data-lg-panel-open');
      html.removeAttribute('data-lg-peek-open');
      return;
    }

    let rafId: number | null = null;
    const syncFlags = () => {
      rafId = null;
      const panelOpen = document.querySelector(SIDE_PANEL_SELECTOR) !== null;
      const peekOpen = document.querySelector(PEEK_SELECTOR) !== null;
      if (panelOpen) {
        if (html.getAttribute('data-lg-panel-open') !== 'true') html.setAttribute('data-lg-panel-open', 'true');
      } else if (html.hasAttribute('data-lg-panel-open')) {
        html.removeAttribute('data-lg-panel-open');
      }
      if (peekOpen) {
        if (html.getAttribute('data-lg-peek-open') !== 'true') html.setAttribute('data-lg-peek-open', 'true');
      } else if (html.hasAttribute('data-lg-peek-open')) {
        html.removeAttribute('data-lg-peek-open');
      }
    };

    const matchesFlag = (nodes: NodeList): boolean => {
      for (const node of nodes) {
        if (
          node instanceof Element &&
          (node.matches(CHAT_LAYOUT_FLAG_SELECTOR) || node.querySelector(CHAT_LAYOUT_FLAG_SELECTOR) !== null)
        ) {
          return true;
        }
      }
      return false;
    };

    const mo = new MutationObserver((mutations) => {
      let relevant = false;
      for (const m of mutations) {
        if (matchesFlag(m.addedNodes) || matchesFlag(m.removedNodes)) {
          relevant = true;
          break;
        }
      }
      if (!relevant || rafId !== null) return;
      rafId = requestAnimationFrame(syncFlags);
    });

    syncFlags();
    mo.observe(document.body, { childList: true, subtree: true });

    return () => {
      if (rafId !== null) cancelAnimationFrame(rafId);
      mo.disconnect();
      html.removeAttribute('data-lg-panel-open');
      html.removeAttribute('data-lg-peek-open');
    };
  }, [route]);

  return (
    <>
      <SiteBackdropLayer
        backdrop={settings.siteBackdrop}
        chatBackdrop={settings.chatBackdrop}
        route={route}
        staticOnly={settings.renderMode === 'lite'}
      />
      {showFloatingDock && (
        <ChatFloatingDock
          settings={settings}
          route={route}
          pathname={pathname}
          onUpdate={onUpdate}
        />
      )}
      {/* Keyed by render mode so switching WebGL2 -> Lite recovers from a crashed overlay. */}
      <ShellErrorBoundary key={settings.renderMode}>
        {isWebgl && <GlassStyles />}
        {useSiteSwitches && <SiteSwitchesBridge />}
        {isWebgl && route === 'chat' && <NativeControlsBridge />}
        {isWebgl && route === 'character' && <CharacterControlsBridge />}
        {isWebgl && route === 'catalog' && <CatalogControlsBridge />}
      </ShellErrorBoundary>
    </>
  );
}
