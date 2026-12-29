import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  type ChatBackdrop,
  type ChatWidth,
  DEFAULT_SETTINGS,
  type ExtensionSettings,
  type GlassBlurPreset,
  type GlassMaterial,
  loadSettings,
  type RenderMode,
  resetSettings,
  saveSettings,
  type SiteBackdrop,
  SITE_BACKDROP_OPTIONS,
  subscribeSettings,
  TITLE_CASE_OPTIONS,
  type TitleCaseMode,
} from '@/storage/settings';
import {
  checkForUpdate,
  detectPlatformTarget,
  getCurrentVersion,
  getDefaultUpdateUrl,
  reloadExtensionRuntime,
  triggerManualUpdate,
  triggerNativeBrowserUpdate,
  type UpdateCheckResult,
} from '@/storage/updater';

interface SegmentedOption<T extends string> {
  value: T;
  label: string;
}

function GlassIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className="h-[18px] w-[18px]"
    >
      <path
        d="M12 3.2c-4.5 5.1-6.8 8.3-6.8 11.4a6.8 6.8 0 0 0 13.6 0c0-3.1-2.3-6.3-6.8-11.4Z"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinejoin="round"
        fill="currentColor"
        fillOpacity="0.16"
      />
      <path
        d="M9.4 14.3a2.7 2.7 0 0 0 2.6 2.7"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinecap="round"
      />
    </svg>
  );
}

/**
 * 60fps spring-animated Liquid Glass segmented control with a gliding #0A84FF capsule
 * and full arrow-key keyboard navigation.
 */
function SegmentedControl<T extends string>({
  'aria-label': ariaLabel,
  value,
  onValueChange,
  options,
  compact = false,
}: {
  'aria-label': string;
  value: T;
  onValueChange: (value: T) => void;
  options: readonly SegmentedOption<T>[];
  compact?: boolean;
}) {
  const trackRef = useRef<HTMLDivElement | null>(null);
  const btnRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const [thumb, setThumb] = useState<{ x: number; w: number; ready: boolean }>({
    x: 0,
    w: 0,
    ready: false,
  });

  const measure = useCallback(() => {
    const track = trackRef.current;
    const btn = btnRefs.current[value];
    if (!track || !btn) return;
    const x = btn.offsetLeft;
    const w = btn.offsetWidth;
    if (w > 0) {
      setThumb((prev) =>
        prev.x === x && prev.w === w && prev.ready ? prev : { x, w, ready: true },
      );
    }
  }, [value]);

  useLayoutEffect(() => {
    measure();
  }, [measure, options.length]);

  useEffect(() => {
    const track = trackRef.current;
    if (!track || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(measure);
    ro.observe(track);
    return () => ro.disconnect();
  }, [measure]);

  return (
    <div
      ref={trackRef}
      role="radiogroup"
      aria-label={ariaLabel}
      className="lg-seg"
      data-ready={thumb.ready ? 'true' : undefined}
    >
      <span
        aria-hidden="true"
        className="lg-seg-thumb"
        style={{
          width: `${thumb.w}px`,
          transform: `translate3d(${thumb.x}px, 0, 0)`,
          opacity: thumb.ready ? 1 : 0,
        }}
      />
      {options.map((opt, idx) => {
        const active = opt.value === value;
        return (
          <button
            key={opt.value}
            ref={(el) => {
              btnRefs.current[opt.value] = el;
            }}
            type="button"
            role="radio"
            aria-checked={active}
            tabIndex={active ? 0 : -1}
            onClick={() => {
              if (!active) onValueChange(opt.value);
            }}
            onKeyDown={(e) => {
              let nextIdx: number | null = null;
              if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
                nextIdx = (idx + 1) % options.length;
              } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
                nextIdx = (idx - 1 + options.length) % options.length;
              } else if (e.key === 'Home') {
                nextIdx = 0;
              } else if (e.key === 'End') {
                nextIdx = options.length - 1;
              }
              if (nextIdx !== null) {
                e.preventDefault();
                const nextOpt = options[nextIdx];
                if (nextOpt) {
                  onValueChange(nextOpt.value);
                  btnRefs.current[nextOpt.value]?.focus();
                }
              }
            }}
            className={`lg-seg-btn ${compact ? 'lg-seg-btn-compact' : ''}`}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}

function GlassSwitch({
  checked,
  onChange,
  'aria-label': ariaLabel,
}: {
  checked: boolean;
  onChange: (checked: boolean) => void;
  'aria-label': string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-label={ariaLabel}
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className="lg-switch"
    >
      <span aria-hidden="true" className="lg-switch-thumb" />
    </button>
  );
}

/**
 * Smooth range slider that tracks local draft state synchronously during pointer drag
 * and coalesces async storage writes via requestAnimationFrame, preventing thumb snap-back.
 */
function SmoothSlider({
  label,
  value,
  min,
  max,
  unit,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  unit: string;
  onChange: (value: number) => void;
}) {
  const [draft, setDraft] = useState(value);
  const draggingRef = useRef(false);
  const rafRef = useRef<number | null>(null);
  const pendingRef = useRef<number | null>(null);
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  useEffect(() => {
    if (!draggingRef.current) {
      setDraft(value);
    }
  }, [value]);

  const flush = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (pendingRef.current !== null) {
      const next = pendingRef.current;
      pendingRef.current = null;
      onChangeRef.current(next);
    }
  }, []);

  useEffect(() => {
    window.addEventListener('pagehide', flush);
    return () => {
      window.removeEventListener('pagehide', flush);
      flush();
    };
  }, [flush]);

  const scheduleEmit = (next: number) => {
    pendingRef.current = next;
    if (rafRef.current === null) {
      rafRef.current = requestAnimationFrame(() => {
        rafRef.current = null;
        if (pendingRef.current !== null) {
          const val = pendingRef.current;
          pendingRef.current = null;
          onChangeRef.current(val);
        }
      });
    }
  };

  const endDrag = () => {
    if (!draggingRef.current) return;
    draggingRef.current = false;
    flush();
  };

  const pct = max > min ? ((draft - min) / (max - min)) * 100 : 0;

  return (
    <div className="lg-popup-row-stack">
      <div className="lg-popup-row-head">
        <span className="lg-popup-label">{label}</span>
        <span className="lg-popup-value-pill">
          {draft}
          {unit}
        </span>
      </div>
      <div className="lg-slider-wrap">
        <input
          type="range"
          min={min}
          max={max}
          step={1}
          value={draft}
          aria-label={label}
          aria-valuetext={`${draft}${unit}`}
          onPointerDown={() => {
            draggingRef.current = true;
          }}
          onPointerUp={endDrag}
          onPointerCancel={endDrag}
          onBlur={endDrag}
          onChange={(e) => {
            const next = Number(e.target.value);
            setDraft(next);
            if (draggingRef.current) {
              scheduleEmit(next);
            } else {
              pendingRef.current = next;
              flush();
            }
          }}
          className="lg-slider"
          style={{ '--lg-slider-pct': `${pct}%` } as React.CSSProperties}
        />
      </div>
    </div>
  );
}

const MATERIAL_OPTIONS: readonly SegmentedOption<GlassMaterial>[] = [
  { value: 'clear', label: 'Clear' },
  { value: 'tinted', label: 'Tinted' },
];

const BLUR_OPTIONS: readonly SegmentedOption<GlassBlurPreset>[] = [
  { value: 'soft', label: 'Soft' },
  { value: 'standard', label: 'Standard' },
  { value: 'deep', label: 'Deep' },
];

const CHAT_WIDTH_OPTIONS: readonly SegmentedOption<ChatWidth>[] = [
  { value: 'compact', label: 'Compact' },
  { value: 'standard', label: 'Standard' },
  { value: 'wide', label: 'Wide' },
];

const CHAT_BACKDROP_OPTIONS: readonly SegmentedOption<ChatBackdrop>[] = [
  { value: 'art', label: 'Art' },
  { value: 'tahoe', label: 'Tahoe' },
  { value: 'grid', label: 'Grid' },
  { value: 'dots', label: 'Dots' },
  { value: 'plain', label: 'Plain' },
];

const RENDER_MODE_OPTIONS: readonly SegmentedOption<RenderMode>[] = [
  { value: 'webgl', label: 'WebGL2' },
  { value: 'lite', label: 'Lite' },
];

export function App() {
  const [settings, setSettings] = useState<ExtensionSettings>(DEFAULT_SETTINGS);
  const [loaded, setLoaded] = useState(false);
  const [updateState, setUpdateState] = useState<
    'idle' | 'checking' | 'updating' | 'reloading' | 'done'
  >('idle');
  const [updateResult, setUpdateResult] = useState<UpdateCheckResult | null>(null);
  const [updateNotice, setUpdateNotice] = useState<string | null>(null);
  const [justReset, setJustReset] = useState(false);
  const resetTimerRef = useRef<number | null>(null);
  const reloadTimerRef = useRef<number | null>(null);
  const revRef = useRef(0);

  useEffect(() => {
    let cancelled = false;
    const unsubscribe = subscribeSettings((next) => {
      if (!cancelled) {
        revRef.current += 1;
        setSettings(next);
        setLoaded(true);
      }
    });

    const loadRev = revRef.current;
    loadSettings()
      .then((s) => {
        if (!cancelled && revRef.current === loadRev) {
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
      if (resetTimerRef.current !== null) {
        window.clearTimeout(resetTimerRef.current);
      }
      if (reloadTimerRef.current !== null) {
        window.clearTimeout(reloadTimerRef.current);
      }
    };
  }, []);

  const update = useCallback(
    (patch: Partial<Omit<ExtensionSettings, 'schemaVersion'>>) => {
      const writeRev = ++revRef.current;
      setSettings((prev) => ({ ...prev, ...patch }));
      saveSettings(patch).then(
        (saved) => {
          if (revRef.current === writeRev) {
            setSettings(saved);
          }
        },
        (error: unknown) => {
          console.warn('[JanitorAI Liquid Glass] Failed to save settings in popup:', error);
        },
      );
    },
    [],
  );

  const handleReset = useCallback(() => {
    const resetRev = ++revRef.current;
    resetSettings().then(
      (next) => {
        if (revRef.current === resetRev) {
          setSettings(next);
        }
        setJustReset(true);
        if (resetTimerRef.current !== null) {
          window.clearTimeout(resetTimerRef.current);
        }
        resetTimerRef.current = window.setTimeout(() => {
          setJustReset(false);
          resetTimerRef.current = null;
        }, 1400);
      },
      (error: unknown) => {
        console.warn('[JanitorAI Liquid Glass] Failed to reset settings in popup:', error);
      },
    );
  }, []);

  const handleUpdateClick = useCallback(async () => {
    if (updateResult?.status === 'update_available') {
      const target = detectPlatformTarget();
      if (target === 'chrome' || target === 'firefox') {
        setUpdateState('updating');
        setUpdateNotice(null);
        const nativeRes = await triggerNativeBrowserUpdate(target, updateResult.downloadUrl);
        if (nativeRes.status === 'updated') {
          const verLabel = nativeRes.version || updateResult.latestVersion;
          setUpdateState('reloading');
          setUpdateNotice(`Updated to v${verLabel} — reloading…`);
          reloadTimerRef.current = window.setTimeout(() => {
            reloadExtensionRuntime();
          }, 500);
          return;
        }
        if (nativeRes.status === 'host_missing') {
          if (target === 'firefox' && updateResult.downloadUrl) {
            await triggerManualUpdate(updateResult.downloadUrl);
            setUpdateState('done');
            setUpdateNotice('Opened Firefox update (.xpi) — confirm install in browser');
            return;
          }
          await triggerManualUpdate(nativeRes.fallbackUrl);
          setUpdateState('done');
          setUpdateNotice('Run downloaded .bat once to enable 1-click updates');
          return;
        }
        setUpdateState('done');
        setUpdateNotice(nativeRes.message);
        return;
      }
      await triggerManualUpdate(updateResult.downloadUrl);
      return;
    }
    const url = getDefaultUpdateUrl();
    if (!url) {
      const ok = await triggerManualUpdate();
      setUpdateResult(
        ok
          ? {
              status: 'update_available',
              currentVersion: getCurrentVersion(),
              latestVersion: getCurrentVersion(),
              downloadUrl: '',
            }
          : {
              status: 'unconfigured',
              currentVersion: getCurrentVersion(),
              message: 'Update URL is not set',
            },
      );
      setUpdateState('done');
      return;
    }
    setUpdateNotice(null);
    setUpdateState('checking');
    const res = await checkForUpdate(url);
    setUpdateResult(res);
    setUpdateState('done');
  }, [updateResult]);

  const currentVersion = getCurrentVersion();

  const updateHint =
    updateState === 'checking'
      ? 'Checking for updates…'
      : updateState === 'updating'
        ? 'Downloading & installing…'
        : updateNotice
          ? updateNotice
          : updateResult?.status === 'update_available'
            ? `v${updateResult.latestVersion} available`
            : updateResult?.status === 'up_to_date'
              ? `Up to date (v${currentVersion})`
              : updateResult?.status === 'unconfigured'
                ? `v${currentVersion} · no update URL`
                : updateResult?.status === 'error'
                  ? updateResult.message
                  : `Installed v${currentVersion}`;

  return (
    <main className="lg-popup" data-material={settings.material}>
      <header className="lg-popup-header">
        <div className="lg-popup-brand">
          <span className="lg-popup-badge">
            <GlassIcon />
          </span>
          <div className="min-w-0">
            <div className="lg-popup-title-row">
              <h1 className="lg-popup-title">Liquid Glass</h1>
              <span
                className="lg-popup-status"
                data-enabled={settings.enabled ? 'true' : 'false'}
              >
                {settings.enabled ? 'On' : 'Off'}
              </span>
            </div>
            <p className="lg-popup-subtitle">macOS Tahoe · JanitorAI</p>
          </div>
        </div>
        <GlassSwitch
          aria-label="Enable shell"
          checked={settings.enabled}
          onChange={(enabled) => update({ enabled })}
        />
      </header>

      <div
        className="lg-popup-content"
        data-loaded={loaded ? 'true' : 'false'}
        data-shell-enabled={settings.enabled ? 'true' : 'false'}
      >
        {/* Appearance */}
        <section className="lg-popup-group" aria-label="Appearance">
          <div className="lg-popup-group-title">Appearance</div>

          <div className="lg-popup-row">
            <span className="lg-popup-label">Material</span>
            <div className="lg-popup-control">
              <SegmentedControl<GlassMaterial>
                aria-label="Material"
                value={settings.material}
                onValueChange={(material) => update({ material })}
                options={MATERIAL_OPTIONS}
              />
            </div>
          </div>

          <div className="lg-popup-row-stack">
            <span className="lg-popup-label">Glass intensity</span>
            <SegmentedControl<GlassBlurPreset>
              aria-label="Glass intensity"
              value={settings.glassBlur}
              onValueChange={(glassBlur) => update({ glassBlur })}
              options={BLUR_OPTIONS}
            />
          </div>
        </section>

        {/* Site */}
        <section className="lg-popup-group" aria-label="Site">
          <div className="lg-popup-group-title">Site</div>

          <div className="lg-popup-row">
            <span className="lg-popup-label">Site backdrop</span>
            <div className="lg-popup-control">
              <SegmentedControl<SiteBackdrop>
                aria-label="Site backdrop"
                value={settings.siteBackdrop}
                onValueChange={(siteBackdrop) => update({ siteBackdrop })}
                options={SITE_BACKDROP_OPTIONS}
              />
            </div>
          </div>

          <div className="lg-popup-row">
            <div className="min-w-0">
              <div className="lg-popup-label">Title casing</div>
              <div className="lg-popup-hint">Normalize ALL CAPS bot titles</div>
            </div>
            <div className="lg-popup-control">
              <SegmentedControl<TitleCaseMode>
                aria-label="Title casing"
                value={settings.titleCaseMode}
                onValueChange={(titleCaseMode) => update({ titleCaseMode })}
                options={TITLE_CASE_OPTIONS}
              />
            </div>
          </div>
        </section>

        {/* Chat */}
        <section className="lg-popup-group" aria-label="Chat">
          <div className="lg-popup-group-title">Chat</div>

          <div className="lg-popup-row-stack">
            <span className="lg-popup-label">Chat width</span>
            <SegmentedControl<ChatWidth>
              aria-label="Chat width"
              value={settings.chatWidth}
              onValueChange={(chatWidth) => update({ chatWidth })}
              options={CHAT_WIDTH_OPTIONS}
            />
          </div>

          <div className="lg-popup-row">
            <div className="min-w-0">
              <div className="lg-popup-label">Bubble glass</div>
              <div className="lg-popup-hint">Frosted cards on messages</div>
            </div>
            <GlassSwitch
              aria-label="Bubble glass"
              checked={settings.chatBubbleGlass}
              onChange={(chatBubbleGlass) => update({ chatBubbleGlass })}
            />
          </div>

          <div className="lg-popup-row-stack">
            <span className="lg-popup-label">Chat backdrop</span>
            <SegmentedControl<ChatBackdrop>
              aria-label="Chat backdrop"
              compact
              value={settings.chatBackdrop}
              onValueChange={(chatBackdrop) => update({ chatBackdrop })}
              options={CHAT_BACKDROP_OPTIONS}
            />
          </div>

          {settings.chatBackdrop === 'art' && (
            <>
              <SmoothSlider
                label="Art blur"
                value={settings.artBlur}
                min={0}
                max={32}
                unit="px"
                onChange={(artBlur) => update({ artBlur })}
              />
              <SmoothSlider
                label="Art brightness"
                value={settings.artBrightness}
                min={30}
                max={100}
                unit="%"
                onChange={(artBrightness) => update({ artBrightness })}
              />
            </>
          )}
        </section>

        {/* Engine & Maintenance */}
        <section className="lg-popup-group" aria-label="Engine & Maintenance">
          <div className="lg-popup-group-title">Engine &amp; Maintenance</div>

          <div className="lg-popup-row">
            <div className="min-w-0">
              <div className="lg-popup-label">Render mode</div>
              <div className="lg-popup-hint">Refraction engine</div>
            </div>
            <div className="lg-popup-control">
              <SegmentedControl<RenderMode>
                aria-label="Render mode"
                value={settings.renderMode}
                onValueChange={(renderMode) => update({ renderMode })}
                options={RENDER_MODE_OPTIONS}
              />
            </div>
          </div>

          <div className="lg-popup-row">
            <div className="min-w-0">
              <div className="lg-popup-label">Updates</div>
              <div className="lg-popup-hint">{updateHint}</div>
            </div>
            <button
              type="button"
              disabled={
                updateState === 'checking' ||
                updateState === 'updating' ||
                updateState === 'reloading'
              }
              onClick={() => void handleUpdateClick()}
              className={`lg-popup-btn ${
                updateResult?.status === 'update_available' ? 'lg-popup-btn-primary' : ''
              }`}
            >
              {updateState === 'checking'
                ? 'Checking…'
                : updateState === 'updating'
                  ? 'Updating…'
                  : updateState === 'reloading'
                    ? 'Reloading…'
                    : updateResult?.status === 'update_available'
                      ? 'Update'
                      : 'Check'}
            </button>
          </div>
        </section>
      </div>

      <footer className="lg-popup-footer">
        <span className="lg-popup-meta">v{currentVersion} · schema v1</span>
        <button
          type="button"
          onClick={handleReset}
          className="lg-popup-btn"
        >
          {justReset ? 'Restored' : 'Reset defaults'}
        </button>
      </footer>
    </main>
  );
}
