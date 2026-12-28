import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS, migrateSettings } from '@/storage/settings';

describe('migrateSettings', () => {
  it('returns defaults for null/invalid input', () => {
    expect(migrateSettings(null)).toEqual(DEFAULT_SETTINGS);
    expect(migrateSettings('broken')).toEqual(DEFAULT_SETTINGS);
  });

  it('preserves valid fields and falls back on invalid ones', () => {
    const result = migrateSettings({
      enabled: false,
      renderMode: 'lite',
      material: 'invalid',
      chatBubbleGlass: false,
      dockPosition: 'top',
      chatBackdrop: 'invalid',
    });

    expect(result).toEqual({
      schemaVersion: 1,
      enabled: false,
      renderMode: 'lite',
      material: 'clear',
      chatBubbleGlass: false,
      dockPosition: 'top',
      chatBackdrop: 'art',
      chatWidth: 'standard',
      glassBlur: 'standard',
      artBlur: 14,
      artBrightness: 66,
      siteBackdrop: 'tahoe',
      titleCaseMode: 'off',
    });
  });

  it('preserves valid chatBackdrop, siteBackdrop, titleCaseMode, and migrates legacy backdrops to dark_gray', () => {
    expect(migrateSettings({ chatBackdrop: 'tahoe' }).chatBackdrop).toBe('tahoe');
    expect(migrateSettings({ chatBackdrop: 'grid' }).chatBackdrop).toBe('grid');
    expect(migrateSettings({ chatBackdrop: 'dots' }).chatBackdrop).toBe('dots');
    expect(migrateSettings({ chatBackdrop: 'plain' }).chatBackdrop).toBe('plain');
    expect(migrateSettings({ chatBackdrop: 'art' }).chatBackdrop).toBe('art');
    expect(migrateSettings({ siteBackdrop: 'tahoe' }).siteBackdrop).toBe('tahoe');
    expect(migrateSettings({ siteBackdrop: 'dark_gray' }).siteBackdrop).toBe('dark_gray');
    expect(migrateSettings({ siteBackdrop: 'dark_stock' }).siteBackdrop).toBe('dark_gray');
    expect(migrateSettings({ siteBackdrop: 'ti_black' }).siteBackdrop).toBe('dark_gray');
    expect(migrateSettings({ siteBackdrop: 'ti_blue' }).siteBackdrop).toBe('dark_gray');
    expect(migrateSettings({ siteBackdrop: 'bb_gray' }).siteBackdrop).toBe('dark_gray');
    expect(migrateSettings({ siteBackdrop: 'invalid' }).siteBackdrop).toBe('tahoe');
    expect(migrateSettings({ titleCaseMode: 'off' }).titleCaseMode).toBe('off');
    expect(migrateSettings({ titleCaseMode: 'clean' }).titleCaseMode).toBe('clean');
    expect(migrateSettings({ titleCaseMode: 'shout' }).titleCaseMode).toBe('off');
  });

  it('validates and clamps chat layout and art backdrop options', () => {
    expect(migrateSettings({ chatWidth: 'compact' }).chatWidth).toBe('compact');
    expect(migrateSettings({ chatWidth: 'wide' }).chatWidth).toBe('wide');
    expect(migrateSettings({ chatWidth: 'huge' }).chatWidth).toBe('standard');
    expect(migrateSettings({ glassBlur: 'soft' }).glassBlur).toBe('soft');
    expect(migrateSettings({ glassBlur: 'deep' }).glassBlur).toBe('deep');
    expect(migrateSettings({ glassBlur: 'ultra' }).glassBlur).toBe('standard');
    expect(migrateSettings({ artBlur: -5 }).artBlur).toBe(0);
    expect(migrateSettings({ artBlur: 99 }).artBlur).toBe(32);
    expect(migrateSettings({ artBlur: 20.4 }).artBlur).toBe(20);
    expect(migrateSettings({ artBrightness: 10 }).artBrightness).toBe(30);
    expect(migrateSettings({ artBrightness: 150 }).artBrightness).toBe(100);
    expect(migrateSettings({ artBrightness: 52.6 }).artBrightness).toBe(53);
  });
});
