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
    });
  });

  it('preserves valid chatBackdrop values', () => {
    expect(migrateSettings({ chatBackdrop: 'grid' }).chatBackdrop).toBe('grid');
    expect(migrateSettings({ chatBackdrop: 'dots' }).chatBackdrop).toBe('dots');
    expect(migrateSettings({ chatBackdrop: 'plain' }).chatBackdrop).toBe('plain');
    expect(migrateSettings({ chatBackdrop: 'art' }).chatBackdrop).toBe('art');
  });
});
