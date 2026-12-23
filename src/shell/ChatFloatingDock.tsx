import React, { useState } from 'react';
import type { ExtensionSettings } from '@/storage/settings';
import { SlidersIcon } from './Icons';
import { SettingsPopover } from './SettingsDrawer';

interface ChatFloatingDockProps {
  settings: ExtensionSettings;
  onUpdate: (patch: Partial<Omit<ExtensionSettings, 'schemaVersion'>>) => void;
}

/**
 * Compact floating settings trigger anchored in a free edge margin so it never
 * clips off-screen or overlaps JanitorAI's composer / Thinking / Send controls.
 */
export function ChatFloatingDock({ settings, onUpdate }: ChatFloatingDockProps) {
  const [liteMenuOpen, setLiteMenuOpen] = useState(false);

  const positionClass =
    settings.dockPosition === 'top' ? 'top-20 left-4' : 'bottom-4 left-4';

  if (settings.renderMode === 'lite') {
    const surfaceClass =
      settings.material === 'tinted'
        ? 'lg-lite-surface lg-lite-surface-tinted'
        : 'lg-lite-surface';

    const menuPositionClass =
      settings.dockPosition === 'top'
        ? 'top-full mt-2 left-0'
        : 'bottom-full mb-2 left-0';

    return (
      <div
        data-lg-interactive=""
        className={`fixed ${positionClass}`}
      >
        <div className="relative">
          <button
            type="button"
            aria-label="Liquid Glass settings"
            title="Liquid Glass settings"
            className={`${surfaceClass} lg-lite-btn !h-10 !w-10 rounded-full`}
            onClick={() => setLiteMenuOpen((open) => !open)}
          >
            <SlidersIcon />
          </button>

          {liteMenuOpen && (
            <div
              className={`${surfaceClass} ${menuPositionClass} absolute w-64 rounded-2xl p-3 text-sm`}
            >
              <div className="mb-2 flex items-center justify-between">
                <span className="font-semibold">Liquid Glass (Lite)</span>
                <button
                  type="button"
                  className="rounded-md px-1.5 py-0.5 text-xs opacity-75 hover:bg-white/15 hover:opacity-100"
                  onClick={() => setLiteMenuOpen(false)}
                >
                  Close
                </button>
              </div>
              <div className="flex flex-col gap-2">
                <div className="flex items-center justify-between">
                  <span className="opacity-80">Mode</span>
                  <div className="flex gap-1">
                    <button
                      type="button"
                      className="rounded-full px-2.5 py-1 text-xs hover:bg-white/15"
                      onClick={() => {
                        setLiteMenuOpen(false);
                        onUpdate({ renderMode: 'webgl' });
                      }}
                    >
                      WebGL2
                    </button>
                    <button
                      type="button"
                      className="rounded-full bg-white/25 px-2.5 py-1 text-xs font-medium"
                      onClick={() => onUpdate({ renderMode: 'lite' })}
                    >
                      Lite
                    </button>
                  </div>
                </div>
                <div className="flex items-center justify-between">
                  <span className="opacity-80">Material</span>
                  <button
                    type="button"
                    className="rounded-full bg-white/15 px-2.5 py-1 text-xs hover:bg-white/25"
                    onClick={() =>
                      onUpdate({
                        material: settings.material === 'tinted' ? 'clear' : 'tinted',
                      })
                    }
                  >
                    {settings.material === 'tinted' ? 'Tinted' : 'Clear'}
                  </button>
                </div>
                <div className="flex items-center justify-between">
                  <span className="opacity-80">Dock</span>
                  <button
                    type="button"
                    className="rounded-full bg-white/15 px-2.5 py-1 text-xs hover:bg-white/25"
                    onClick={() =>
                      onUpdate({
                        dockPosition: settings.dockPosition === 'top' ? 'bottom' : 'top',
                      })
                    }
                  >
                    {settings.dockPosition === 'top' ? 'Top' : 'Bottom'}
                  </button>
                </div>
                <div className="flex items-center justify-between">
                  <span className="opacity-80">Bubble glass</span>
                  <button
                    type="button"
                    className="rounded-full bg-white/15 px-2.5 py-1 text-xs hover:bg-white/25"
                    onClick={() =>
                      onUpdate({ chatBubbleGlass: !settings.chatBubbleGlass })
                    }
                  >
                    {settings.chatBubbleGlass ? 'On' : 'Off'}
                  </button>
                </div>
                <button
                  type="button"
                  className="mt-1 w-full rounded-xl bg-white/15 py-1.5 text-xs font-medium hover:bg-white/25"
                  onClick={() => onUpdate({ enabled: false })}
                >
                  Disable shell
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div
      data-lg-interactive=""
      className={`fixed ${positionClass}`}
    >
      <SettingsPopover settings={settings} onUpdate={onUpdate} />
    </div>
  );
}
