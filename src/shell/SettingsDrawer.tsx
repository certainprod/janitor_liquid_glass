import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { JanitorRoute } from '@/adapters/route-observer';
import {
  type ChatBackdrop,
  type ChatWidth,
  type DockPosition,
  type ExtensionSettings,
  type GlassBlurPreset,
  type GlassMaterial,
  type RenderMode,
  type SiteBackdrop,
  SITE_BACKDROP_OPTIONS,
  TITLE_CASE_OPTIONS,
  type TitleCaseMode,
} from '@/storage/settings';
import {
  checkForUpdate,
  getCurrentVersion,
  getDefaultUpdateUrl,
  triggerManualUpdate,
  type UpdateCheckResult,
} from '@/storage/updater';
import { SlidersIcon } from './Icons';

interface SettingsPopoverProps {
  settings: ExtensionSettings;
  route: JanitorRoute;
  onUpdate: (patch: Partial<Omit<ExtensionSettings, 'schemaVersion'>>) => void;
}

interface SegmentedOption<T extends string> {
  value: T;
  label: string;
}

/**
 * 60fps spring-animated Liquid Glass segmented control with a gliding #0A84FF capsule.
 * Pure compositor transform/width transition — zero WebGL dom-snapshot overhead.
 */
function PopoverSegmented<T extends string>({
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
      setThumb((prev) => (prev.x === x && prev.w === w && prev.ready ? prev : { x, w, ready: true }));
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
      className="lg-ui-seg"
      data-ready={thumb.ready ? 'true' : undefined}
    >
      <span
        aria-hidden="true"
        className="lg-ui-seg-thumb"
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
            className={`lg-ui-seg-btn ${compact ? 'lg-ui-seg-btn-compact' : ''}`}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}

function PopoverSwitch({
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
      className="lg-ui-switch"
    >
      <span aria-hidden="true" className="lg-ui-switch-thumb" />
    </button>
  );
}

function PopoverSlider({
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

  useEffect(() => () => {
    if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
  }, []);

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
    <div className="lg-ui-row-stack">
      <div className="lg-ui-row-head">
        <span className="lg-ui-label">{label}</span>
        <span className="lg-ui-value-pill">
          {draft}
          {unit}
        </span>
      </div>
      <div className="lg-ui-slider-wrap">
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
          className="lg-ui-slider"
          style={{ '--lg-slider-pct': `${pct}%` } as React.CSSProperties}
        />
      </div>
    </div>
  );
}

function CloseIcon() {
  return (
    <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" className="h-3.5 w-3.5">
      <path d="M4 4l8 8M12 4l-8 8" />
    </svg>
  );
}

const CLOSE_MS = 180;

/**
 * Rebuilt macOS Tahoe / iOS 26 Control Center Liquid Glass settings popover.
 * Uses GPU-composited backdrop-filter + gliding segmented thumbs + grouped cards
 * instead of WebGL2 `GlassPopover` (zero dom-snapshot stall on open/close).
 */
export function SettingsPopover({ settings, route, onUpdate }: SettingsPopoverProps) {
  const [mounted, setMounted] = useState(false);
  const [open, setOpen] = useState(false);
  const [updateState, setUpdateState] = useState<'idle' | 'checking' | 'done'>('idle');
  const [updateResult, setUpdateResult] = useState<UpdateCheckResult | null>(null);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const closeTimerRef = useRef<number | null>(null);

  const clearCloseTimer = () => {
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
  };

  const openPopover = useCallback(() => {
    clearCloseTimer();
    setMounted(true);
    requestAnimationFrame(() => {
      requestAnimationFrame(() => setOpen(true));
    });
  }, []);

  const closePopover = useCallback(() => {
    setOpen(false);
    clearCloseTimer();
    closeTimerRef.current = window.setTimeout(() => {
      closeTimerRef.current = null;
      setMounted(false);
    }, CLOSE_MS);
  }, []);

  useEffect(() => {
    const html = document.documentElement;
    if (open) {
      html.setAttribute('data-lg-settings-open', 'true');
    } else {
      html.removeAttribute('data-lg-settings-open');
    }
    return () => {
      html.removeAttribute('data-lg-settings-open');
    };
  }, [open]);

  const togglePopover = () => {
    if (open) closePopover();
    else openPopover();
  };

  useEffect(() => () => clearCloseTimer(), []);

  // Re-sample WebGL2 glass tint across chat/character controls when switching Clear <-> Tinted.
  useEffect(() => {
    if (settings.renderMode !== 'webgl') return;
    const raf = requestAnimationFrame(() => {
      document
        .querySelectorAll('[data-glass-host], [data-glass-popup]')
        .forEach((el) => el.dispatchEvent(new Event('glass-measure')));
    });
    return () => cancelAnimationFrame(raf);
  }, [settings.material, settings.renderMode]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') closePopover();
    };
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target;
      if (target instanceof Node && rootRef.current && !rootRef.current.contains(target)) {
        closePopover();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    document.addEventListener('pointerdown', onPointerDown, true);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('pointerdown', onPointerDown, true);
    };
  }, [open, closePopover]);

  const isTop = settings.dockPosition === 'top';
  const isTinted = settings.material === 'tinted';
  const hasWebglControls = route === 'chat' || route === 'character' || route === 'catalog';
  const buildVer = getCurrentVersion();

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        aria-label="Liquid Glass settings"
        aria-expanded={open}
        aria-haspopup="dialog"
        title="Liquid Glass settings"
        onClick={togglePopover}
        className={`lg-dock-trigger ${isTinted ? 'lg-dock-trigger-tinted' : ''}`}
      >
        <SlidersIcon />
      </button>

      {mounted && (
        <>
          <div
            aria-hidden="true"
            data-state={open ? 'open' : 'closed'}
            onClick={closePopover}
            className="lg-settings-scrim sm:hidden"
          />
          <div
            role="dialog"
            aria-label="Liquid Glass settings"
            data-lg-settings-popover=""
            data-state={open ? 'open' : 'closed'}
            data-side={isTop ? 'bottom' : 'top'}
            className={`lg-settings-popover ${isTinted ? 'lg-settings-popover-tinted' : ''} ${
              isTop ? 'top-full mt-2.5 origin-top-left' : 'bottom-full mb-2.5 origin-bottom-left'
            } absolute left-0 w-[23.5rem] max-w-[calc(100vw-2rem)] rounded-[26px] text-white`}
          >
            {/* Mobile drag handle */}
            <div aria-hidden="true" className="lg-sheet-handle sm:hidden" />

            {/* Header */}
            <div className="lg-ui-header">
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="lg-ui-brand-badge">
                  <SlidersIcon />
                </span>
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <h2 className="lg-ui-title">Liquid Glass</h2>
                    <span className="lg-ui-version">v{buildVer}</span>
                  </div>
                  <p className="lg-ui-subtitle">
                    {route === 'chat'
                      ? 'Tahoe glass over chat view'
                      : 'Tahoe glass across JanitorAI'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                aria-label="Close Liquid Glass settings"
                onClick={closePopover}
                className="lg-ui-close-btn"
              >
                <CloseIcon />
              </button>
            </div>

            {/* Body */}
            <div className="lg-ui-body">
              {/* Group 1: Material & Surface */}
              <div className="lg-ui-group">
                <div className="lg-ui-group-title">Appearance</div>

                <div className="lg-ui-row">
                  <span className="lg-ui-label">Material</span>
                  <div className="lg-ui-control">
                    <PopoverSegmented<GlassMaterial>
                      aria-label="Glass material"
                      value={settings.material}
                      onValueChange={(value) => onUpdate({ material: value })}
                      options={[
                        { value: 'clear', label: 'Clear' },
                        { value: 'tinted', label: 'Tinted' },
                      ]}
                    />
                  </div>
                </div>

                <div className="lg-ui-row-stack">
                  <span className="lg-ui-label">Intensity</span>
                  <PopoverSegmented<GlassBlurPreset>
                    aria-label="Glass intensity"
                    value={settings.glassBlur}
                    onValueChange={(value) => onUpdate({ glassBlur: value })}
                    options={[
                      { value: 'soft', label: 'Soft' },
                      { value: 'standard', label: 'Standard' },
                      { value: 'deep', label: 'Deep' },
                    ]}
                  />
                </div>

                {route === 'chat' && (
                  <>
                    <div className="lg-ui-row-stack">
                      <span className="lg-ui-label">Chat width</span>
                      <PopoverSegmented<ChatWidth>
                        aria-label="Chat width"
                        value={settings.chatWidth}
                        onValueChange={(value) => onUpdate({ chatWidth: value })}
                        options={[
                          { value: 'compact', label: 'Compact' },
                          { value: 'standard', label: 'Standard' },
                          { value: 'wide', label: 'Wide' },
                        ]}
                      />
                    </div>

                    <div className="lg-ui-row">
                      <div className="min-w-0">
                        <div className="lg-ui-label">Bubble glass</div>
                        <div className="lg-ui-hint">Frosted cards on messages</div>
                      </div>
                      <PopoverSwitch
                        aria-label="Bubble glass"
                        checked={settings.chatBubbleGlass}
                        onChange={(checked) => onUpdate({ chatBubbleGlass: checked })}
                      />
                    </div>
                  </>
                )}
              </div>

              {/* Group 2: Wallpaper / Backdrop */}
              <div className="lg-ui-group">
                <div className="lg-ui-group-title">
                  {route === 'chat' ? 'Backdrop' : 'Site & Dock'}
                </div>

                {route !== 'chat' && (
                  <>
                    <div className="lg-ui-row">
                      <span className="lg-ui-label">Site backdrop</span>
                      <div className="lg-ui-control">
                        <PopoverSegmented<SiteBackdrop>
                          aria-label="Site backdrop"
                          value={settings.siteBackdrop}
                          onValueChange={(value) => onUpdate({ siteBackdrop: value })}
                          options={SITE_BACKDROP_OPTIONS}
                        />
                      </div>
                    </div>

                    <div className="lg-ui-row">
                      <div className="min-w-0">
                        <div className="lg-ui-label">Title casing</div>
                        <div className="lg-ui-hint">Normalize ALL CAPS titles</div>
                      </div>
                      <div className="lg-ui-control">
                        <PopoverSegmented<TitleCaseMode>
                          aria-label="Title casing"
                          value={settings.titleCaseMode}
                          onValueChange={(value) => onUpdate({ titleCaseMode: value })}
                          options={TITLE_CASE_OPTIONS}
                        />
                      </div>
                    </div>
                  </>
                )}

                {route === 'chat' && (
                  <>
                    <div className="lg-ui-row-stack">
                      <span className="lg-ui-label">Chat backdrop</span>
                      <PopoverSegmented<ChatBackdrop>
                        aria-label="Chat backdrop"
                        compact
                        value={settings.chatBackdrop}
                        onValueChange={(value) => onUpdate({ chatBackdrop: value })}
                        options={[
                          { value: 'art', label: 'Art' },
                          { value: 'tahoe', label: 'Tahoe' },
                          { value: 'grid', label: 'Grid' },
                          { value: 'dots', label: 'Dots' },
                          { value: 'plain', label: 'Plain' },
                        ]}
                      />
                    </div>

                    {settings.chatBackdrop === 'art' && (
                      <>
                        <PopoverSlider
                          label="Art blur"
                          value={settings.artBlur}
                          min={0}
                          max={32}
                          unit="px"
                          onChange={(artBlur) => onUpdate({ artBlur })}
                        />
                        <PopoverSlider
                          label="Art brightness"
                          value={settings.artBrightness}
                          min={30}
                          max={100}
                          unit="%"
                          onChange={(artBrightness) => onUpdate({ artBrightness })}
                        />
                      </>
                    )}
                  </>
                )}

                <div className="lg-ui-row">
                  <span className="lg-ui-label">Dock</span>
                  <div className="lg-ui-control">
                    <PopoverSegmented<DockPosition>
                      aria-label="Dock position"
                      value={settings.dockPosition}
                      onValueChange={(value) => onUpdate({ dockPosition: value })}
                      options={[
                        { value: 'bottom', label: 'Bottom' },
                        { value: 'top', label: 'Top' },
                      ]}
                    />
                  </div>
                </div>

                {hasWebglControls && (
                  <div className="lg-ui-row">
                    <div className="min-w-0">
                      <div className="lg-ui-label">Controls</div>
                      <div className="lg-ui-hint">Refraction engine</div>
                    </div>
                    <div className="lg-ui-control">
                      <PopoverSegmented<RenderMode>
                        aria-label="Render mode"
                        compact
                        value={settings.renderMode}
                        onValueChange={(value) => onUpdate({ renderMode: value })}
                        options={[
                          { value: 'webgl', label: 'WebGL2' },
                          { value: 'lite', label: 'Lite' },
                        ]}
                      />
                    </div>
                  </div>
                )}

                <div className="lg-ui-row">
                  <div className="min-w-0">
                    <div className="lg-ui-label">Updates</div>
                    <div className="lg-ui-hint">
                      {updateState === 'checking'
                        ? 'Checking…'
                        : updateResult?.status === 'update_available'
                          ? `v${updateResult.latestVersion} available`
                          : updateResult?.status === 'up_to_date'
                            ? `Up to date (v${getCurrentVersion()})`
                            : updateResult?.status === 'unconfigured'
                              ? `v${getCurrentVersion()} · no URL`
                              : updateResult?.status === 'error'
                                ? updateResult.message
                                : `v${getCurrentVersion()}`}
                    </div>
                  </div>
                  <div className="lg-ui-control">
                    <button
                      type="button"
                      disabled={updateState === 'checking'}
                      className="lg-ui-btn-secondary"
                      onClick={async () => {
                        if (updateResult?.status === 'update_available') {
                          await triggerManualUpdate(updateResult.downloadUrl);
                          return;
                        }
                        const url = getDefaultUpdateUrl();
                        if (!url) {
                          const ok = await triggerManualUpdate();
                          setUpdateResult(
                            ok
                              ? {
                                  status: 'up_to_date',
                                  currentVersion: getCurrentVersion(),
                                  latestVersion: getCurrentVersion(),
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
                        setUpdateState('checking');
                        const res = await checkForUpdate(url);
                        setUpdateResult(res);
                        setUpdateState('done');
                      }}
                    >
                      {updateState === 'checking'
                        ? '…'
                        : updateResult?.status === 'update_available'
                          ? 'Update'
                          : 'Check'}
                    </button>
                  </div>
                </div>
              </div>
            </div>

            {/* Footer */}
            <div className="lg-ui-footer">
              <button
                type="button"
                onClick={() => {
                  closePopover();
                  onUpdate({ enabled: false });
                }}
                className="lg-ui-btn-secondary"
              >
                Disable
              </button>
              <button
                type="button"
                onClick={closePopover}
                className="lg-ui-btn-primary"
              >
                Done
              </button>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
