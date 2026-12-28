// @vitest-environment jsdom
import React from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { App } from '@/entrypoints/popup/App';
import { GlassShellRoot } from '@/shell/GlassShellRoot';
import { DEFAULT_SETTINGS, STORAGE_KEY } from '@/storage/settings';

function installMockStorage(initial?: Record<string, unknown>) {
  const data: Record<string, unknown> = { ...(initial ?? {}) };
  const listeners = new Set<(changes: Record<string, { newValue?: unknown }>, area: string) => void>();

  (globalThis as { browser?: unknown }).browser = {
    storage: {
      local: {
        async get(key: string) {
          return { [key]: data[key] };
        },
        async set(items: Record<string, unknown>) {
          const changes: Record<string, { newValue?: unknown }> = {};
          for (const [k, v] of Object.entries(items)) {
            data[k] = v;
            changes[k] = { newValue: v };
          }
          listeners.forEach((fn) => fn(changes, 'local'));
        },
      },
      onChanged: {
        addListener(fn: (changes: Record<string, { newValue?: unknown }>, area: string) => void) {
          listeners.add(fn);
        },
        removeListener(fn: (changes: Record<string, { newValue?: unknown }>, area: string) => void) {
          listeners.delete(fn);
        },
      },
    },
  };

  return { data, listeners };
}

describe('Extension Popup (SET-01)', () => {
  afterEach(() => {
    cleanup();
    delete (globalThis as { browser?: unknown }).browser;
  });

  it('exposes all ExtensionSettings controls and persists changes', async () => {
    const { data } = installMockStorage();
    render(<App />);

    // Master switch
    const enableSwitch = screen.getByRole('switch', { name: 'Enable shell' });
    expect(enableSwitch.getAttribute('aria-checked')).toBe('true');

    // Appearance: Material & Glass intensity
    fireEvent.click(screen.getByRole('radio', { name: 'Tinted' }));
    fireEvent.click(screen.getByRole('radio', { name: 'Deep' }));

    // Site backdrop (2 presets: Tahoe & Dark Gray) and Title casing (Off & Clean)
    expect(screen.getByRole('radio', { name: 'Dark Gray' })).toBeTruthy();
    expect(screen.queryByRole('radio', { name: 'Dark Stock' })).toBeNull();
    expect(screen.queryByRole('radio', { name: 'Ti Black' })).toBeNull();
    expect(screen.queryByRole('radio', { name: 'Ti Blue' })).toBeNull();
    expect(screen.queryByRole('radio', { name: 'BB Gray' })).toBeNull();
    fireEvent.click(screen.getByRole('radio', { name: 'Dark Gray' }));
    fireEvent.click(screen.getByRole('radio', { name: 'Clean' }));

    // Chat width & Bubble glass
    fireEvent.click(screen.getByRole('radio', { name: 'Wide' }));
    fireEvent.click(screen.getByRole('switch', { name: 'Bubble glass' }));

    // Art sliders are visible when chatBackdrop === 'art'
    const blurSlider = screen.getByRole('slider', { name: 'Art blur' }) as HTMLInputElement;
    const brightSlider = screen.getByRole('slider', { name: 'Art brightness' }) as HTMLInputElement;
    expect(blurSlider.value).toBe('14');
    expect(brightSlider.value).toBe('66');

    fireEvent.pointerDown(blurSlider);
    fireEvent.change(blurSlider, { target: { value: '24' } });
    fireEvent.pointerUp(blurSlider);

    // Render mode
    fireEvent.click(screen.getByRole('radio', { name: 'Lite' }));

    await waitFor(() => {
      expect(data[STORAGE_KEY]).toMatchObject({
        material: 'tinted',
        glassBlur: 'deep',
        siteBackdrop: 'dark_gray',
        titleCaseMode: 'clean',
        chatWidth: 'wide',
        chatBubbleGlass: false,
        artBlur: 24,
        renderMode: 'lite',
      });
    });

    // Switching chat backdrop away from Art hides art sliders
    fireEvent.click(screen.getByRole('radio', { name: 'Grid' }));
    expect(screen.queryByRole('slider', { name: 'Art blur' })).toBeNull();
    expect(screen.queryByRole('slider', { name: 'Art brightness' })).toBeNull();

    // Reset defaults restores DEFAULT_SETTINGS
    fireEvent.click(screen.getByRole('button', { name: 'Reset defaults' }));
    await waitFor(() => {
      expect(data[STORAGE_KEY]).toEqual(DEFAULT_SETTINGS);
    });
  });

  it('supports keyboard arrow navigation on segmented controls', async () => {
    installMockStorage();
    render(<App />);

    const [glassStandardBtn] = screen.getAllByRole('radio', { name: 'Standard' });
    fireEvent.keyDown(glassStandardBtn, { key: 'ArrowRight' });

    await waitFor(() => {
      expect(screen.getByRole('radio', { name: 'Deep' }).getAttribute('aria-checked')).toBe('true');
    });
  });
});

describe('GlassShellRoot WebExtension vs Userscript isolation (SET-01)', () => {
  afterEach(() => {
    cleanup();
    document.body.innerHTML = '';
  });

  it('does not inject ChatSettingsSection, SiteSettingsSection, or FloatingDock when showFloatingDock is false', () => {
    // Provide native JanitorAI containers that old settings sections used to hijack
    document.body.innerHTML = `
      <div class="_menuList_yuabn_1"><button class="_menuItem_yuabn_45">Settings</button></div>
      <div class="_navWrapper_smz2k_1"><button class="_navLink_smz2k_123">Profile</button></div>
      <div class="_tabContent_smz2k_1"><div>Native tab</div></div>
    `;

    render(
      <GlassShellRoot
        settings={{ ...DEFAULT_SETTINGS, renderMode: 'lite' }}
        route="chat"
        onUpdate={() => {}}
        showFloatingDock={false}
      />,
    );

    expect(document.querySelector('[data-lg-chat-settings-menu-slot]')).toBeNull();
    expect(document.querySelector('[data-lg-settings-nav-slot]')).toBeNull();
    expect(document.querySelector('.lg-floating-dock')).toBeNull();
  });

  it('renders ChatFloatingDock when showFloatingDock is true (Safari Userscript)', () => {
    render(
      <GlassShellRoot
        settings={{ ...DEFAULT_SETTINGS, renderMode: 'lite' }}
        route="chat"
        onUpdate={() => {}}
        showFloatingDock={true}
      />,
    );

    expect(document.querySelector('.lg-floating-dock')).not.toBeNull();
  });
});
