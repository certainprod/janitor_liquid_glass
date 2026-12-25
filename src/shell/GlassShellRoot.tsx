import React from 'react';
import type { JanitorRoute } from '@/adapters/route-observer';
import { GlassStyles } from '@/components/liquid-glass';
import type { ExtensionSettings } from '@/storage/settings';
import { CharacterControlsBridge } from './CharacterControlsBridge';
import { ChatFloatingDock } from './ChatFloatingDock';
import { ChatSettingsSection } from './ChatSettingsSection';
import { ShellErrorBoundary } from './ErrorBoundary';
import { NativeControlsBridge } from './NativeControlsBridge';
import { SiteBackdropLayer } from './SiteBackdropLayer';
import { SiteSettingsSection } from './SiteSettingsSection';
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
  const useWebglBridges =
    settings.renderMode === 'webgl' && (route === 'chat' || route === 'character');
  const useSiteSwitches = route !== 'chat' && route !== 'character' && route !== 'other';

  return (
    <>
      <SiteBackdropLayer
        backdrop={settings.siteBackdrop}
        chatBackdrop={settings.chatBackdrop}
        route={route}
      />
      {route === 'chat' && (
        <ChatSettingsSection settings={settings} onUpdate={onUpdate} />
      )}
      {route === 'settings' && (
        <SiteSettingsSection settings={settings} onUpdate={onUpdate} />
      )}
      {useSiteSwitches && <SiteSwitchesBridge />}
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
        {useWebglBridges && <GlassStyles />}
        {useWebglBridges && route === 'chat' && <NativeControlsBridge />}
        {useWebglBridges && route === 'character' && <CharacterControlsBridge />}
      </ShellErrorBoundary>
    </>
  );
}
