import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Switch } from '@/components/liquid-glass/controls/Switch';
import type {
  ChatBackdrop,
  ChatWidth,
  ExtensionSettings,
  GlassBlurPreset,
  GlassMaterial,
  RenderMode,
} from '@/storage/settings';
import { SlidersIcon } from './Icons';

declare const __LG_BUILD_VERSION__: string | undefined;

interface SiteSettingsSectionProps {
  settings: ExtensionSettings;
  onUpdate: (patch: Partial<Omit<ExtensionSettings, 'schemaVersion'>>) => void;
}

const NAV_SLOT_ATTR = 'data-lg-settings-nav-slot';
const PANEL_SLOT_ATTR = 'data-lg-settings-panel-slot';
const HIDDEN_ATTR = 'data-lg-settings-hidden';

interface SegmentedOption<T extends string> {
  value: T;
  label: string;
}

function SegmentedRow<T extends string>({
  title,
  description,
  value,
  options,
  onChange,
}: {
  title: string;
  description: string;
  value: T;
  options: readonly SegmentedOption<T>[];
  onChange: (next: T) => void;
}) {
  const stackOnMobile = options.length >= 4;
  return (
    <div
      className={`flex gap-3 border-b border-white/[0.08] py-4 last:border-b-0 ${
        stackOnMobile
          ? 'flex-col sm:flex-row sm:items-center sm:justify-between'
          : 'flex-wrap items-center justify-between gap-4'
      }`}
    >
      <div className="min-w-[140px] flex-1">
        <div className="text-sm font-medium text-white/95">{title}</div>
        <div className="mt-0.5 text-xs text-white/55">{description}</div>
      </div>
      <div
        role="radiogroup"
        aria-label={title}
        className={`inline-flex flex-nowrap items-center gap-0.5 overflow-x-auto rounded-full border border-white/15 bg-white/[0.07] p-[3px] [scrollbar-width:none] ${
          stackOnMobile ? 'w-full justify-between sm:w-auto' : 'max-w-full'
        }`}
      >
        {options.map((opt) => {
          const active = opt.value === value;
          return (
            <button
              key={opt.value}
              type="button"
              role="radio"
              aria-checked={active}
              onClick={() => {
                if (!active) onChange(opt.value);
              }}
              className={`h-7 rounded-full px-2 sm:px-3 text-[11.5px] sm:text-xs font-medium whitespace-nowrap transition-colors duration-150 ${
                stackOnMobile ? 'flex-1 text-center sm:flex-none' : ''
              } ${
                active
                  ? 'bg-[#0a84ff] text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.34),0_2px_10px_rgba(10,132,255,0.35)]'
                  : 'text-white/68 hover:bg-white/[0.08] hover:text-white/95'
              }`}
            >
              {opt.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function ToggleRow({
  title,
  description,
  checked,
  onChange,
}: {
  title: string;
  description: string;
  checked: boolean;
  onChange: (next: boolean) => void;
}) {
  return (
    <div className="flex items-center justify-between gap-4 border-b border-white/[0.08] py-4 last:border-b-0">
      <div className="min-w-0 flex-1">
        <div className="text-sm font-medium text-white/95">{title}</div>
        <div className="mt-0.5 text-xs text-white/55">{description}</div>
      </div>
      <div data-glass-skip="" className="inline-flex shrink-0 items-center">
        <Switch
          label=""
          size="sm"
          theme="dark"
          color="#0A84FF"
          refraction={42}
          lensScale={1.65}
          checked={checked}
          onChange={onChange}
        />
      </div>
    </div>
  );
}

/**
 * Integrates Liquid Glass settings directly into JanitorAI's `/profile-settings`
 * sidebar (`_navWrapper_smz2k_`) and content pane (`_tabContent_smz2k_`) so no
 * floating corner button overlaps the site UI.
 */
export function SiteSettingsSection({ settings, onUpdate }: SiteSettingsSectionProps) {
  const [active, setActive] = useState(false);
  const [navSlot, setNavSlot] = useState<HTMLDivElement | null>(null);
  const [panelSlot, setPanelSlot] = useState<HTMLDivElement | null>(null);
  const [navBtnClass, setNavBtnClass] = useState('_navLink_smz2k_123');
  const [activeBtnClass, setActiveBtnClass] = useState('_navLinkActive_smz2k_162');

  useEffect(() => {
    let mounted = true;
    let currentNavSlot: HTMLDivElement | null = null;
    let currentPanelSlot: HTMLDivElement | null = null;
    let currentContent: HTMLElement | null = null;
    let currentNav: HTMLElement | null = null;

    const ensureSlots = () => {
      const nav = document.querySelector<HTMLElement>('[class*="_navWrapper_smz2k_"]');
      const content = document.querySelector<HTMLElement>('[class*="_tabContent_smz2k_"]');
      if (!nav || !content) return;

      if (currentNav !== nav) {
        currentNav = nav;
        const sample = nav.querySelector<HTMLElement>('button[class*="_navLink_"]');
        if (sample) {
          const baseClasses = Array.from(sample.classList).filter(
            (c) => !c.includes('Active'),
          );
          if (baseClasses.length > 0) setNavBtnClass(baseClasses.join(' '));
          const activeClass = Array.from(sample.classList).find((c) => c.includes('Active'));
          if (activeClass) setActiveBtnClass(activeClass);
        }
      }

      if (!currentNavSlot || !currentNavSlot.isConnected || currentNavSlot.parentElement !== nav) {
        nav.querySelectorAll(`[${NAV_SLOT_ATTR}]`).forEach((el) => el.remove());
        const slot = document.createElement('div');
        slot.setAttribute(NAV_SLOT_ATTR, '');
        slot.style.display = 'contents';
        nav.appendChild(slot);
        currentNavSlot = slot;
        if (mounted) setNavSlot(slot);
      }

      if (!currentPanelSlot || !currentPanelSlot.isConnected || currentPanelSlot.parentElement !== content) {
        content.querySelectorAll(`[${PANEL_SLOT_ATTR}]`).forEach((el) => el.remove());
        const slot = document.createElement('div');
        slot.setAttribute(PANEL_SLOT_ATTR, '');
        content.appendChild(slot);
        currentPanelSlot = slot;
        currentContent = content;
        if (mounted) setPanelSlot(slot);
      }
    };

    const onDocClick = (event: MouseEvent) => {
      const target = event.target;
      if (!(target instanceof Element)) return;
      const clickedNav = target.closest('[class*="_navWrapper_smz2k_"]');
      if (!clickedNav) return;
      if (target.closest(`[${NAV_SLOT_ATTR}]`)) return;
      if (target.closest('button, a')) {
        setActive(false);
      }
    };

    ensureSlots();
    const mo = new MutationObserver(ensureSlots);
    mo.observe(document.body, { childList: true, subtree: true });
    document.addEventListener('click', onDocClick, true);

    return () => {
      mounted = false;
      mo.disconnect();
      document.removeEventListener('click', onDocClick, true);
      if (currentContent) {
        currentContent
          .querySelectorAll(`[${HIDDEN_ATTR}]`)
          .forEach((el) => el.removeAttribute(HIDDEN_ATTR));
      }
      currentNavSlot?.remove();
      currentPanelSlot?.remove();
    };
  }, []);

  // Toggle visibility of the native settings section while Liquid Glass tab is active.
  useEffect(() => {
    const content = panelSlot?.parentElement;
    if (!content) return;
    Array.from(content.children).forEach((child) => {
      if (child === panelSlot) return;
      if (active) {
        child.setAttribute(HIDDEN_ATTR, 'true');
      } else {
        child.removeAttribute(HIDDEN_ATTR);
      }
    });

    // Clear active highlight from native sidebar buttons while Liquid Glass is selected
    const nav = navSlot?.parentElement;
    if (nav && active) {
      nav.querySelectorAll('button').forEach((btn) => {
        if (navSlot?.contains(btn)) return;
        btn.classList.remove(activeBtnClass);
      });
    }
  }, [active, panelSlot, navSlot, activeBtnClass]);

  return (
    <>
      {navSlot &&
        navSlot.isConnected &&
        createPortal(
          <button
            type="button"
            aria-current={active ? 'page' : undefined}
            onClick={() => setActive(true)}
            className={`${navBtnClass}${active ? ` ${activeBtnClass}` : ''} lg-settings-nav-btn`}
          >
            <span className="inline-flex h-4 w-4 shrink-0 items-center justify-center opacity-85">
              <SlidersIcon />
            </span>
            <span>Liquid Glass</span>
          </button>,
          navSlot,
        )}

      {active &&
        panelSlot &&
        panelSlot.isConnected &&
        createPortal(
          <section
            data-lg-settings-section=""
            className="flex flex-col gap-5 text-white"
            style={{
              fontFamily:
                'var(--lg-site-font, "SF Pro Text", -apple-system, BlinkMacSystemFont, "Helvetica Neue", system-ui, sans-serif)',
            }}
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="flex items-center gap-2.5">
                  <h2
                    className="text-2xl font-semibold tracking-[-0.025em] text-white/95"
                    style={{ fontFamily: 'var(--lg-site-display, inherit)' }}
                  >
                    Liquid Glass
                  </h2>
                  <span className="lg-ui-version">
                    v{typeof __LG_BUILD_VERSION__ !== 'undefined' ? __LG_BUILD_VERSION__ : '0.1.0'}
                  </span>
                </div>
                <p className="mt-1 text-sm text-white/58">
                  Customize the macOS Tahoe appearance, wallpaper, and chat effects.
                </p>
              </div>
              <button
                type="button"
                onClick={() => onUpdate({ enabled: false })}
                className="h-9 rounded-full border border-white/18 bg-white/[0.08] px-4 text-xs font-medium text-white/88 transition-colors duration-150 hover:bg-white/16 hover:text-white"
              >
                Disable shell
              </button>
            </div>

            <div className="lg-settings-card rounded-[22px] border px-5 py-1">
              <SegmentedRow<GlassMaterial>
                title="Material"
                description="Choose between translucent clear glass or a deeper tinted surface."
                value={settings.material}
                options={[
                  { value: 'clear', label: 'Clear' },
                  { value: 'tinted', label: 'Tinted' },
                ]}
                onChange={(material) => onUpdate({ material })}
              />

              <SegmentedRow<GlassBlurPreset>
                title="Glass intensity"
                description="Adjust blur strength and frosted depth across glass panels and cards."
                value={settings.glassBlur}
                options={[
                  { value: 'soft', label: 'Soft' },
                  { value: 'standard', label: 'Standard' },
                  { value: 'deep', label: 'Deep' },
                ]}
                onChange={(glassBlur) => onUpdate({ glassBlur })}
              />
            </div>

            <div className="lg-settings-card rounded-[22px] border px-5 py-1">
              <div className="border-b border-white/[0.08] py-3.5 text-xs font-semibold tracking-[0.06em] text-[#409cff] uppercase">
                Chat &amp; Character Pages
              </div>

              <SegmentedRow<ChatBackdrop>
                title="Chat backdrop"
                description="Background style shown behind messages inside chat rooms."
                value={settings.chatBackdrop}
                options={[
                  { value: 'art', label: 'Art' },
                  { value: 'tahoe', label: 'Tahoe' },
                  { value: 'grid', label: 'Grid' },
                  { value: 'dots', label: 'Dots' },
                  { value: 'plain', label: 'Plain' },
                ]}
                onChange={(chatBackdrop) => onUpdate({ chatBackdrop })}
              />

              <SegmentedRow<ChatWidth>
                title="Chat width"
                description="Maximum width of the message stream and composer inside chat rooms."
                value={settings.chatWidth}
                options={[
                  { value: 'compact', label: 'Compact' },
                  { value: 'standard', label: 'Standard' },
                  { value: 'wide', label: 'Wide' },
                ]}
                onChange={(chatWidth) => onUpdate({ chatWidth })}
              />

              {settings.chatBackdrop === 'art' && (
                <>
                  <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/[0.08] py-4">
                    <div className="min-w-0 flex-1">
                      <div className="text-sm font-medium text-white/95">Art blur</div>
                      <div className="mt-0.5 text-xs text-white/55">
                        Gaussian blur applied to the bot avatar chat backdrop.
                      </div>
                    </div>
                    <div className="flex items-center gap-3">
                      <input
                        type="range"
                        min={0}
                        max={32}
                        step={1}
                        value={settings.artBlur}
                        aria-label="Art blur"
                        onChange={(e) => onUpdate({ artBlur: Number(e.target.value) })}
                        className="lg-chat-range w-36 cursor-pointer"
                      />
                      <span className="w-11 text-right text-xs font-medium text-white/85 tabular-nums">
                        {settings.artBlur}px
                      </span>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/[0.08] py-4">
                    <div className="min-w-0 flex-1">
                      <div className="text-sm font-medium text-white/95">Art brightness</div>
                      <div className="mt-0.5 text-xs text-white/55">
                        Dim or brighten the blurred avatar behind chat messages.
                      </div>
                    </div>
                    <div className="flex items-center gap-3">
                      <input
                        type="range"
                        min={30}
                        max={100}
                        step={1}
                        value={settings.artBrightness}
                        aria-label="Art brightness"
                        onChange={(e) => onUpdate({ artBrightness: Number(e.target.value) })}
                        className="lg-chat-range w-36 cursor-pointer"
                      />
                      <span className="w-11 text-right text-xs font-medium text-white/85 tabular-nums">
                        {settings.artBrightness}%
                      </span>
                    </div>
                  </div>
                </>
              )}

              <ToggleRow
                title="Chat bubble glass"
                description="Apply frosted Liquid Glass styling to message bubbles."
                checked={settings.chatBubbleGlass}
                onChange={(chatBubbleGlass) => onUpdate({ chatBubbleGlass })}
              />

              <SegmentedRow<RenderMode>
                title="Interactive controls"
                description="Use WebGL2 refraction controls on chat/character pages or lightweight CSS."
                value={settings.renderMode}
                options={[
                  { value: 'webgl', label: 'WebGL2' },
                  { value: 'lite', label: 'Lite' },
                ]}
                onChange={(renderMode) => onUpdate({ renderMode })}
              />
            </div>
          </section>,
          panelSlot,
        )}
    </>
  );
}
