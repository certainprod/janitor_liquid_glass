import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { GlassTabs } from '@/components/liquid-glass';
import { RangeSlider } from '@/components/liquid-glass/controls/RangeSlider';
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

interface ChatSettingsSectionProps {
  settings: ExtensionSettings;
  onUpdate: (patch: Partial<Omit<ExtensionSettings, 'schemaVersion'>>) => void;
}

const PANEL_SELECTOR = '[class*="_panel_rum1c_"], [class*="_panel_"][class*="_docs_"]';
const TAB_BAR_SELECTOR = '[class*="_docsSectionSwitch_"]';
const BODY_SELECTOR = '[class*="_body_rum1c_"], [class*="_body_"]';
const MENU_LIST_SELECTOR = '[class*="_menuList_"]';

const TAB_SLOT_ATTR = 'data-lg-chat-settings-tab-slot';
const PANEL_SLOT_ATTR = 'data-lg-chat-settings-panel-slot';
const MENU_SLOT_ATTR = 'data-lg-chat-settings-menu-slot';
const HIDDEN_ATTR = 'data-lg-chat-settings-hidden';

interface SegmentedOption<T extends string> {
  value: T;
  label: string;
}

function ChatSegmented<T extends string>({
  label,
  value,
  options,
  onChange,
  compact = false,
  webgl = false,
}: {
  label: string;
  value: T;
  options: readonly SegmentedOption<T>[];
  onChange: (next: T) => void;
  compact?: boolean;
  webgl?: boolean;
}) {
  return (
    <div
      className="flex flex-col gap-1.5 py-2.5 border-b border-white/[0.07] last:border-b-0"
    >
      <div className="text-[12.5px] font-medium text-white/92">{label}</div>
      {webgl ? (
        <GlassTabs
          aria-label={label}
          size="sm"
          clearLens
          value={value}
          onValueChange={(next) => {
            if (next !== value) onChange(next);
          }}
          highlightClassName="bg-[#0a84ff] text-white"
          className={`w-full justify-between bg-white/[0.06] border border-white/12 !p-[3px] !gap-0.5 rounded-full [&>button]:flex-1 [&>button]:justify-center [&>button]:!h-7 [&>button]:rounded-full ${
            compact
              ? '[&>button]:!px-1.5 [&>button]:!text-[11px]'
              : '[&>button]:!px-2.5 [&>button]:!text-[11.5px]'
          }`}
          options={options.map((opt) => ({ value: opt.value, label: opt.label }))}
        />
      ) : (
        <div
          role="radiogroup"
          aria-label={label}
          className="inline-flex w-full items-center gap-0.5 rounded-full border border-white/15 bg-white/[0.07] p-[3px]"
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
                className={`h-7 flex-1 rounded-full ${
                  compact ? 'px-1.5 text-[11px]' : 'px-2.5 text-[11.5px]'
                } font-medium whitespace-nowrap text-center transition-colors duration-150 ${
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
      )}
    </div>
  );
}

function ChatToggle({
  title,
  description,
  checked,
  onChange,
  webgl = false,
}: {
  title: string;
  description: string;
  checked: boolean;
  onChange: (next: boolean) => void;
  webgl?: boolean;
}) {
  return (
    <div className="flex items-center justify-between gap-3 py-2.5 border-b border-white/[0.07] last:border-b-0">
      <div className="min-w-0 flex-1">
        <div className="text-[12.5px] font-medium text-white/92">{title}</div>
        <div className="mt-0.5 text-[11px] leading-snug text-white/55">{description}</div>
      </div>
      {webgl ? (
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
      ) : (
        <button
          type="button"
          role="switch"
          aria-label={title}
          aria-checked={checked}
          onClick={() => onChange(!checked)}
          className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full border transition-colors duration-200 ${
            checked
              ? 'border-[#409cff]/60 bg-[#0a84ff]'
              : 'border-white/20 bg-white/15'
          }`}
        >
          <span
            className={`pointer-events-none inline-block h-4 w-4 rounded-full bg-white shadow-sm transition-transform duration-200 ${
              checked ? 'translate-x-4' : 'translate-x-0.5'
            }`}
          />
        </button>
      )}
    </div>
  );
}

function ChatSlider({
  label,
  value,
  min,
  max,
  step = 1,
  unit,
  onChange,
  webgl = false,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  unit: string;
  onChange: (next: number) => void;
  webgl?: boolean;
}) {
  return (
    <div className="flex flex-col gap-1.5 py-2.5 border-b border-white/[0.07] last:border-b-0">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[12.5px] font-medium text-white/92">{label}</span>
        <span className="rounded-full border border-white/16 bg-white/[0.07] px-2 py-0.5 text-[11px] font-medium text-white/92 tabular-nums">
          {value}
          {unit}
        </span>
      </div>
      {webgl ? (
        <div className="w-full py-1 overflow-visible">
          <RangeSlider
            label=""
            showValue={false}
            size="sm"
            theme="dark"
            color="#0A84FF"
            restFrost={0.18}
            refraction={56}
            dispersion={0.28}
            rimIntensity={0.85}
            pressSpeed={32}
            min={min}
            max={max}
            step={step}
            value={value}
            onChange={onChange}
          />
        </div>
      ) : (
        <input
          type="range"
          min={min}
          max={max}
          step={step}
          value={value}
          aria-label={label}
          onChange={(e) => onChange(Number(e.target.value))}
          className="lg-chat-range w-full cursor-pointer"
        />
      )}
    </div>
  );
}

/**
 * Integrates a "Liquid Glass" tab directly into JanitorAI's chat Settings / Memory /
 * Customize panel (`_panel_rum1c_`) and adds a quick-access item in the header
 * hamburger menu (`_menuList_`) that opens the panel directly onto that tab.
 */
export function ChatSettingsSection({ settings, onUpdate }: ChatSettingsSectionProps) {
  const [active, setActive] = useState(false);
  const [tabSlot, setTabSlot] = useState<HTMLDivElement | null>(null);
  const [panelSlot, setPanelSlot] = useState<HTMLDivElement | null>(null);
  const [menuSlot, setMenuSlot] = useState<HTMLDivElement | null>(null);
  const [tabBtnClass, setTabBtnClass] = useState('_docsSectionTab_rum1c_1915');
  const [activeTabClass, setActiveTabClass] = useState('_docsSectionTabActive_rum1c_1947');
  const [menuBtnClass, setMenuBtnClass] = useState('_menuItem_yuabn_45');

  useEffect(() => {
    let mounted = true;
    let currentTabSlot: HTMLDivElement | null = null;
    let currentPanelSlot: HTMLDivElement | null = null;
    let currentMenuSlot: HTMLDivElement | null = null;
    let currentBody: HTMLElement | null = null;
    let openOnNextPanel = false;

    const ensureSlots = () => {
      // 1. Header hamburger menu item
      const menu = document.querySelector<HTMLElement>(MENU_LIST_SELECTOR);
      if (menu) {
        const sampleItem = menu.querySelector<HTMLElement>('button[class*="_menuItem_"]');
        if (sampleItem) {
          const cls = Array.from(sampleItem.classList).filter((c) => !c.includes('danger') && !c.includes('Danger')).join(' ');
          if (cls) setMenuBtnClass(cls);
        }
        if (!currentMenuSlot || !currentMenuSlot.isConnected || currentMenuSlot.parentElement !== menu) {
          menu.querySelectorAll(`[${MENU_SLOT_ATTR}]`).forEach((el) => el.remove());
          const slot = document.createElement('div');
          slot.setAttribute(MENU_SLOT_ATTR, '');
          slot.style.display = 'contents';
          menu.appendChild(slot);
          currentMenuSlot = slot;
          if (mounted) setMenuSlot(slot);
        }
      }

      // 2. Settings / Memory / Customize panel tab + body slot
      const panel = document.querySelector<HTMLElement>(PANEL_SELECTOR);
      if (!panel) {
        if (currentTabSlot && !currentTabSlot.isConnected) {
          currentTabSlot = null;
          if (mounted) setTabSlot(null);
        }
        if (currentPanelSlot && !currentPanelSlot.isConnected) {
          currentPanelSlot = null;
          currentBody = null;
          if (mounted) setPanelSlot(null);
        }
        return;
      }

      const tabBar = panel.querySelector<HTMLElement>(TAB_BAR_SELECTOR);
      const body = panel.querySelector<HTMLElement>(BODY_SELECTOR);
      if (!tabBar || !body) return;

      const sampleTab = tabBar.querySelector<HTMLElement>('button[class*="_docsSectionTab_"]');
      if (sampleTab) {
        const base = Array.from(sampleTab.classList).filter((c) => !c.includes('Active')).join(' ');
        if (base) setTabBtnClass(base);
        const act = Array.from(sampleTab.classList).find((c) => c.includes('Active'));
        if (act) setActiveTabClass(act);
      }

      if (!currentTabSlot || !currentTabSlot.isConnected || currentTabSlot.parentElement !== tabBar) {
        tabBar.querySelectorAll(`[${TAB_SLOT_ATTR}]`).forEach((el) => el.remove());
        const slot = document.createElement('div');
        slot.setAttribute(TAB_SLOT_ATTR, '');
        slot.style.display = 'contents';
        tabBar.appendChild(slot);
        currentTabSlot = slot;
        if (mounted) setTabSlot(slot);
      }

      if (!currentPanelSlot || !currentPanelSlot.isConnected || currentPanelSlot.parentElement !== body) {
        body.querySelectorAll(`[${PANEL_SLOT_ATTR}]`).forEach((el) => el.remove());
        const slot = document.createElement('div');
        slot.setAttribute(PANEL_SLOT_ATTR, '');
        body.appendChild(slot);
        currentPanelSlot = slot;
        currentBody = body;
        if (mounted) setPanelSlot(slot);
      }

      if (openOnNextPanel) {
        openOnNextPanel = false;
        if (mounted) setActive(true);
      }
    };

    const onDocClick = (event: MouseEvent) => {
      const target = event.target;
      if (!(target instanceof Element)) return;

      // Intercept click on our injected hamburger menu item
      if (target.closest(`[${MENU_SLOT_ATTR}]`)) {
        const panel = document.querySelector<HTMLElement>(PANEL_SELECTOR);
        if (panel) {
          // Close the menu if open by clicking the menu button
          const menuBtn = document.querySelector<HTMLButtonElement>('button[class*="_menuButton_"]');
          const openMenu = document.querySelector<HTMLElement>(`${MENU_LIST_SELECTOR}[class*="_open_"]`);
          if (openMenu && menuBtn) menuBtn.click();
          if (mounted) setActive(true);
        } else {
          openOnNextPanel = true;
          const settingsItem = Array.from(
            document.querySelectorAll<HTMLButtonElement>(`${MENU_LIST_SELECTOR} button`),
          ).find((b) => !b.closest(`[${MENU_SLOT_ATTR}]`) && (b.textContent ?? '').trim() === 'Settings');
          settingsItem?.click();
        }
        return;
      }

      // Clicking any native tab inside `_docsSectionSwitch_` switches back from Liquid Glass
      const tabBar = target.closest(TAB_BAR_SELECTOR);
      if (tabBar && !target.closest(`[${TAB_SLOT_ATTR}]`) && target.closest('button')) {
        if (mounted) setActive(false);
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
      if (currentBody) {
        currentBody
          .querySelectorAll(`[${HIDDEN_ATTR}]`)
          .forEach((el) => el.removeAttribute(HIDDEN_ATTR));
      }
      currentTabSlot?.remove();
      currentPanelSlot?.remove();
      currentMenuSlot?.remove();
    };
  }, []);

  // Toggle visibility of native panel body children & active tab state while Liquid Glass is active.
  useEffect(() => {
    const body = panelSlot?.parentElement;
    const panel = body?.closest(PANEL_SELECTOR);
    if (body) {
      Array.from(body.children).forEach((child) => {
        if (child === panelSlot) return;
        if (active) {
          child.setAttribute(HIDDEN_ATTR, 'true');
        } else {
          child.removeAttribute(HIDDEN_ATTR);
        }
      });
    }

    if (panel) {
      if (active) panel.setAttribute('data-lg-chat-settings-active', 'true');
      else panel.removeAttribute('data-lg-chat-settings-active');
    }
  }, [active, panelSlot, tabSlot]);

  return (
    <>
      {menuSlot &&
        menuSlot.isConnected &&
        createPortal(
          <button
            type="button"
            className={menuBtnClass}
            style={{ display: 'flex', alignItems: 'center', gap: '8px' }}
          >
            <span className="inline-flex h-4 w-4 shrink-0 items-center justify-center opacity-85">
              <SlidersIcon />
            </span>
            <span>Liquid Glass</span>
          </button>,
          menuSlot,
        )}

      {tabSlot &&
        tabSlot.isConnected &&
        createPortal(
          <button
            type="button"
            aria-current={active ? 'page' : undefined}
            onClick={() => setActive(true)}
            className={`${tabBtnClass}${active ? ` ${activeTabClass}` : ''}`}
          >
            Glass
          </button>,
          tabSlot,
        )}

      {active &&
        panelSlot &&
        panelSlot.isConnected &&
        createPortal(
          <section
            data-lg-chat-settings-section=""
            className="flex flex-col gap-3 p-1 text-white"
            style={{
              fontFamily:
                'var(--lg-apple-font, "SF Pro Text", -apple-system, BlinkMacSystemFont, "Helvetica Neue", system-ui, sans-serif)',
            }}
          >
            <div className="flex items-center justify-between gap-2 px-1">
              <div>
                <div className="flex items-center gap-2">
                  <h3
                    className="text-[15px] font-semibold tracking-[-0.02em] text-white/95"
                    style={{ fontFamily: 'var(--lg-apple-display, inherit)' }}
                  >
                    Liquid Glass
                  </h3>
                  <span className="lg-ui-version">
                    v{typeof __LG_BUILD_VERSION__ !== 'undefined' ? __LG_BUILD_VERSION__ : '0.1.0'}
                  </span>
                </div>
                <p className="text-[11px] text-white/55">
                  macOS Tahoe surface, layout &amp; backdrop controls.
                </p>
              </div>
              <button
                type="button"
                onClick={() => onUpdate({ enabled: false })}
                className="h-7 shrink-0 rounded-full border border-white/18 bg-white/[0.08] px-3 text-[11px] font-medium text-white/88 transition-colors duration-150 hover:bg-white/16 hover:text-white"
              >
                Disable
              </button>
            </div>

            <div className="rounded-[18px] border border-white/10 bg-white/[0.035] px-3.5 py-0.5 shadow-[inset_0_1px_0_rgba(255,255,255,0.1)]">
              <div className="border-b border-white/[0.07] py-2 text-[10px] font-semibold tracking-[0.08em] text-[#409cff] uppercase">
                Appearance
              </div>
              <ChatSegmented<GlassMaterial>
                webgl={settings.renderMode === 'webgl'}
                label="Material"
                value={settings.material}
                options={[
                  { value: 'clear', label: 'Clear' },
                  { value: 'tinted', label: 'Tinted' },
                ]}
                onChange={(material) => onUpdate({ material })}
              />

              <ChatSegmented<GlassBlurPreset>
                webgl={settings.renderMode === 'webgl'}
                label="Glass intensity"
                value={settings.glassBlur}
                options={[
                  { value: 'soft', label: 'Soft' },
                  { value: 'standard', label: 'Standard' },
                  { value: 'deep', label: 'Deep' },
                ]}
                onChange={(glassBlur) => onUpdate({ glassBlur })}
              />

              <ChatSegmented<ChatWidth>
                webgl={settings.renderMode === 'webgl'}
                label="Chat width"
                value={settings.chatWidth}
                options={[
                  { value: 'compact', label: 'Compact' },
                  { value: 'standard', label: 'Standard' },
                  { value: 'wide', label: 'Wide' },
                ]}
                onChange={(chatWidth) => onUpdate({ chatWidth })}
              />

              <ChatToggle
                webgl={settings.renderMode === 'webgl'}
                title="Message bubble glass"
                description="Frosted glass cards around chat messages."
                checked={settings.chatBubbleGlass}
                onChange={(chatBubbleGlass) => onUpdate({ chatBubbleGlass })}
              />
            </div>

            <div className="rounded-[18px] border border-white/10 bg-white/[0.035] px-3.5 py-0.5 shadow-[inset_0_1px_0_rgba(255,255,255,0.1)]">
              <div className="border-b border-white/[0.07] py-2 text-[10px] font-semibold tracking-[0.08em] text-[#409cff] uppercase">
                Backdrop &amp; Engine
              </div>
              <ChatSegmented<ChatBackdrop>
                webgl={settings.renderMode === 'webgl'}
                label="Chat backdrop"
                compact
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

              {settings.chatBackdrop === 'art' && (
                <>
                  <ChatSlider
                    webgl={settings.renderMode === 'webgl'}
                    label="Art blur"
                    value={settings.artBlur}
                    min={0}
                    max={32}
                    unit="px"
                    onChange={(artBlur) => onUpdate({ artBlur })}
                  />
                  <ChatSlider
                    webgl={settings.renderMode === 'webgl'}
                    label="Art brightness"
                    value={settings.artBrightness}
                    min={30}
                    max={100}
                    unit="%"
                    onChange={(artBrightness) => onUpdate({ artBrightness })}
                  />
                </>
              )}

              <ChatSegmented<RenderMode>
                webgl={settings.renderMode === 'webgl'}
                label="Interactive controls"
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
