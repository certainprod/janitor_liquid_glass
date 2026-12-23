import React from 'react';
import { GlassStyles } from '@/components/liquid-glass';
import type { ExtensionSettings } from '@/storage/settings';
import { ChatFloatingDock } from './ChatFloatingDock';
import { ShellErrorBoundary } from './ErrorBoundary';

interface GlassShellRootProps {
  settings: ExtensionSettings;
  onUpdate: (patch: Partial<Omit<ExtensionSettings, 'schemaVersion'>>) => void;
}

export function GlassShellRoot({ settings, onUpdate }: GlassShellRootProps) {
  return (
    // Keyed by render mode so switching WebGL2 -> Lite recovers from a crashed overlay.
    <ShellErrorBoundary key={settings.renderMode}>
      {settings.renderMode === 'webgl' && <GlassStyles />}
      <ChatFloatingDock settings={settings} onUpdate={onUpdate} />
    </ShellErrorBoundary>
  );
}
