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
    });

    expect(result).toEqual({
      schemaVersion: 1,
      enabled: false,
      renderMode: 'lite',
      material: 'clear',
      chatBubbleGlass: false,
      dockPosition: 'top',
    });
  });
});
