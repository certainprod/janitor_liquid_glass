import React from 'react';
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

  return (
    <>
      <SiteBackdropLayer
        backdrop={settings.siteBackdrop}
        chatBackdrop={settings.chatBackdrop}
        route={route}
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
