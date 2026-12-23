import { afterEach, describe, expect, it } from 'vitest';
import { STORAGE_KEY, loadSettings, saveSettings } from '@/storage/settings';

const tick = () => new Promise<void>((resolve) => setTimeout(resolve, 5));

function installAsyncStorage() {
  const data: Record<string, unknown> = {};
  (globalThis as { browser?: unknown }).browser = {
    storage: {
      local: {
        async get(key: string) {
          await tick();
          return { [key]: data[key] };
        },
        async set(items: Record<string, unknown>) {
          await tick();
          Object.assign(data, items);
        },
      },
    },
  };
  return data;
}

describe('saveSettings', () => {
  afterEach(() => {
    delete (globalThis as { browser?: unknown }).browser;
  });

  it('does not lose concurrent patches (read-modify-write race)', async () => {
    const data = installAsyncStorage();

    await Promise.all([
      saveSettings({ enabled: false }),
      saveSettings({ material: 'tinted' }),
      saveSettings({ renderMode: 'lite' }),
    ]);

    expect(data[STORAGE_KEY]).toMatchObject({
      enabled: false,
      material: 'tinted',
      renderMode: 'lite',
    });
    expect(await loadSettings()).toMatchObject({
      enabled: false,
      material: 'tinted',
      renderMode: 'lite',
    });
  });

  it('keeps the write queue alive after a failed write', async () => {
    const data = installAsyncStorage();
    const api = (globalThis as unknown as { browser: { storage: { local: { set: unknown } } } }).browser;
    const realSet = api.storage.local.set as (items: Record<string, unknown>) => Promise<void>;
    api.storage.local.set = async () => {
      throw new Error('quota');
    };

    await expect(saveSettings({ enabled: false })).rejects.toThrow('quota');

    api.storage.local.set = realSet;
    await saveSettings({ material: 'tinted' });
    expect(data[STORAGE_KEY]).toMatchObject({ material: 'tinted' });
  });
});
