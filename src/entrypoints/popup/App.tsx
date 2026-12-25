import React, { useEffect, useState } from 'react';
import {
  DEFAULT_SETTINGS,
  type ExtensionSettings,
  loadSettings,
  resetSettings,
  saveSettings,
  subscribeSettings,
} from '@/storage/settings';

export function App() {
  const [settings, setSettings] = useState<ExtensionSettings>(DEFAULT_SETTINGS);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const unsubscribe = subscribeSettings((next) => {
      if (!cancelled) {
        setSettings(next);
        setLoaded(true);
      }
    });

    loadSettings()
      .then((s) => {
        if (!cancelled) {
          setSettings(s);
          setLoaded(true);
        }
      })
      .catch((error: unknown) => {
        console.warn('[JanitorAI Liquid Glass] Failed to load settings in popup:', error);
        if (!cancelled) setLoaded(true);
      });

    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, []);

  const update = (patch: Partial<Omit<ExtensionSettings, 'schemaVersion'>>) => {
    saveSettings(patch).then(setSettings, (error: unknown) => {
      console.warn('[JanitorAI Liquid Glass] Failed to save settings in popup:', error);
    });
  };

  const handleReset = () => {
    resetSettings().then(setSettings, (error: unknown) => {
      console.warn('[JanitorAI Liquid Glass] Failed to reset settings in popup:', error);
    });
  };

  return (
    <main className="w-[300px] space-y-4 bg-neutral-950 p-4 text-neutral-100">
      <header className="flex items-center justify-between border-b border-white/10 pb-3">
        <div>
          <h1 className="text-sm font-semibold tracking-tight">JanitorAI Liquid Glass</h1>
          <p className="text-xs text-neutral-400">macOS Tahoe · Liquid Glass</p>
        </div>
        <span
          className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${
            settings.enabled
              ? 'bg-emerald-500/20 text-emerald-300'
              : 'bg-neutral-800 text-neutral-400'
          }`}
        >
          {settings.enabled ? 'On' : 'Off'}
        </span>
      </header>

      <div className={`space-y-3 ${loaded ? 'opacity-100' : 'opacity-60'}`}>
        <label className="flex cursor-pointer items-center justify-between gap-3">
          <span className="text-sm">Enable shell</span>
          <input
            type="checkbox"
            className="size-4 accent-sky-500"
            checked={settings.enabled}
            onChange={(e) => void update({ enabled: e.target.checked })}
          />
        </label>

        <div className="flex items-center justify-between gap-3">
          <span className="text-sm">Render mode</span>
          <div className="flex gap-1 rounded-lg bg-white/5 p-0.5">
            <button
              type="button"
              onClick={() => void update({ renderMode: 'webgl' })}
              className={`rounded-md px-2.5 py-1 text-xs font-medium ${
                settings.renderMode === 'webgl'
                  ? 'bg-white/15 text-white'
                  : 'text-neutral-400 hover:text-neutral-200'
              }`}
            >
              WebGL2
            </button>
            <button
              type="button"
              onClick={() => void update({ renderMode: 'lite' })}
              className={`rounded-md px-2.5 py-1 text-xs font-medium ${
                settings.renderMode === 'lite'
                  ? 'bg-white/15 text-white'
                  : 'text-neutral-400 hover:text-neutral-200'
              }`}
            >
              Lite
            </button>
          </div>
        </div>

        <label className="flex cursor-pointer items-center justify-between gap-3">
          <span className="text-sm">Chat bubble glass</span>
          <input
            type="checkbox"
            className="size-4 accent-sky-500"
            checked={settings.chatBubbleGlass}
            onChange={(e) => void update({ chatBubbleGlass: e.target.checked })}
          />
        </label>
      </div>

      <footer className="flex items-center justify-between border-t border-white/10 pt-3">
        <span className="text-[11px] text-neutral-500">v0.1.0 · schema v1</span>
        <button
          type="button"
          onClick={() => void handleReset()}
          className="cursor-pointer rounded-md px-2 py-1 text-xs text-neutral-300 hover:bg-white/10 hover:text-white"
        >
          Reset defaults
        </button>
      </footer>
    </main>
  );
}
