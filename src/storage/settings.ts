export type RenderMode = 'webgl' | 'lite';
export type GlassMaterial = 'clear' | 'tinted';
export type DockPosition = 'bottom' | 'top';
export type ChatBackdrop = 'art' | 'grid' | 'dots' | 'plain';

export interface ExtensionSettings {
  schemaVersion: 1;
  enabled: boolean;
  renderMode: RenderMode;
  material: GlassMaterial;
  chatBubbleGlass: boolean;
  dockPosition: DockPosition;
  chatBackdrop: ChatBackdrop;
}

export const STORAGE_KEY = 'lg_jai_settings';

export const DEFAULT_SETTINGS: ExtensionSettings = {
  schemaVersion: 1,
  enabled: true,
  renderMode: 'webgl',
  material: 'clear',
  chatBubbleGlass: true,
  dockPosition: 'bottom',
  chatBackdrop: 'art',
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

export function migrateSettings(raw: unknown): ExtensionSettings {
  if (!isRecord(raw)) {
    return { ...DEFAULT_SETTINGS };
  }

  return {
    schemaVersion: 1,
    enabled: typeof raw.enabled === 'boolean' ? raw.enabled : DEFAULT_SETTINGS.enabled,
    renderMode: raw.renderMode === 'lite' || raw.renderMode === 'webgl'
      ? raw.renderMode
      : DEFAULT_SETTINGS.renderMode,
    material: raw.material === 'tinted' || raw.material === 'clear'
      ? raw.material
      : DEFAULT_SETTINGS.material,
    chatBubbleGlass: typeof raw.chatBubbleGlass === 'boolean'
      ? raw.chatBubbleGlass
      : DEFAULT_SETTINGS.chatBubbleGlass,
    dockPosition: raw.dockPosition === 'top' || raw.dockPosition === 'bottom'
      ? raw.dockPosition
      : DEFAULT_SETTINGS.dockPosition,
    chatBackdrop:
      raw.chatBackdrop === 'art' ||
      raw.chatBackdrop === 'grid' ||
      raw.chatBackdrop === 'dots' ||
      raw.chatBackdrop === 'plain'
        ? raw.chatBackdrop
        : DEFAULT_SETTINGS.chatBackdrop,
  };
}

interface StorageAreaLike {
  get(keys: string): Promise<Record<string, unknown>>;
  set(items: Record<string, unknown>): Promise<void>;
}

interface StorageChangeLike {
  newValue?: unknown;
}

interface StorageEventLike {
  addListener(callback: (changes: Record<string, StorageChangeLike>, areaName: string) => void): void;
  removeListener(callback: (changes: Record<string, StorageChangeLike>, areaName: string) => void): void;
}

function getStorageApi(): { local: StorageAreaLike; onChanged?: StorageEventLike } | null {
  const g = globalThis as {
    browser?: { storage?: { local?: StorageAreaLike; onChanged?: StorageEventLike } };
    chrome?: { storage?: { local?: StorageAreaLike; onChanged?: StorageEventLike } };
  };
  const api = g.browser?.storage ?? g.chrome?.storage;
  if (!api?.local) return null;
  return { local: api.local, onChanged: api.onChanged };
}

export async function loadSettings(): Promise<ExtensionSettings> {
  const storage = getStorageApi();
  if (!storage) return { ...DEFAULT_SETTINGS };
  const result = await storage.local.get(STORAGE_KEY);
  return migrateSettings(result[STORAGE_KEY]);
}

/**
 * Serializes writes within one JS context so concurrent read-modify-write
 * patches (e.g. fast toggles) cannot overwrite each other. A failed write
 * rejects its own caller but never blocks later writes.
 */
let writeQueue: Promise<unknown> = Promise.resolve();

function enqueueWrite<T>(task: () => Promise<T>): Promise<T> {
  const run = writeQueue.then(task, task);
  writeQueue = run.catch(() => undefined);
  return run;
}

export function saveSettings(patch: Partial<Omit<ExtensionSettings, 'schemaVersion'>>): Promise<ExtensionSettings> {
  return enqueueWrite(async () => {
    const current = await loadSettings();
    const next: ExtensionSettings = migrateSettings({ ...current, ...patch, schemaVersion: 1 });
    await getStorageApi()?.local.set({ [STORAGE_KEY]: next });
    return next;
  });
}

export function resetSettings(): Promise<ExtensionSettings> {
  return enqueueWrite(async () => {
    const next: ExtensionSettings = { ...DEFAULT_SETTINGS };
    await getStorageApi()?.local.set({ [STORAGE_KEY]: next });
    return next;
  });
}

export function subscribeSettings(onChange: (settings: ExtensionSettings) => void): () => void {
  const storage = getStorageApi();
  if (!storage?.onChanged) {
    return () => {};
  }

  const listener = (changes: Record<string, StorageChangeLike>, areaName: string) => {
    if (areaName !== 'local') return;
    if (!(STORAGE_KEY in changes)) return;
    onChange(migrateSettings(changes[STORAGE_KEY]?.newValue));
  };

  storage.onChanged.addListener(listener);
  return () => {
    storage.onChanged?.removeListener(listener);
  };
}
