import { isTouchMobile } from '@/adapters/mobile-env';

export type RenderMode = 'webgl' | 'lite';
export type GlassMaterial = 'clear' | 'tinted';
export type DockPosition = 'bottom' | 'top';
export type ChatBackdrop = 'art' | 'tahoe' | 'grid' | 'dots' | 'plain';
export type ChatWidth = 'compact' | 'standard' | 'wide';
export type GlassBlurPreset = 'soft' | 'standard' | 'deep';
export type SiteBackdrop = 'tahoe' | 'dark_gray';
export type TitleCaseMode = 'off' | 'clean';

export interface SettingOption<T extends string> {
  value: T;
  label: string;
}

export const SITE_BACKDROP_OPTIONS: readonly SettingOption<SiteBackdrop>[] = [
  { value: 'tahoe', label: 'Tahoe' },
  { value: 'dark_gray', label: 'Dark Gray' },
];

export const TITLE_CASE_OPTIONS: readonly SettingOption<TitleCaseMode>[] = [
  { value: 'off', label: 'Off' },
  { value: 'clean', label: 'Clean' },
];

export interface ExtensionSettings {
  schemaVersion: 1;
  enabled: boolean;
  renderMode: RenderMode;
  material: GlassMaterial;
  chatBubbleGlass: boolean;
  dockPosition: DockPosition;
  chatBackdrop: ChatBackdrop;
  chatWidth: ChatWidth;
  glassBlur: GlassBlurPreset;
  artBlur: number;
  artBrightness: number;
  siteBackdrop: SiteBackdrop;
  titleCaseMode: TitleCaseMode;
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
  chatWidth: 'standard',
  glassBlur: 'standard',
  artBlur: 14,
  artBrightness: 66,
  siteBackdrop: 'tahoe',
  titleCaseMode: 'off',
};

function clampNumber(value: unknown, min: number, max: number, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  return Math.min(max, Math.max(min, Math.round(value)));
}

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
      raw.chatBackdrop === 'tahoe' ||
      raw.chatBackdrop === 'grid' ||
      raw.chatBackdrop === 'dots' ||
      raw.chatBackdrop === 'plain'
        ? raw.chatBackdrop
        : DEFAULT_SETTINGS.chatBackdrop,
    chatWidth:
      raw.chatWidth === 'compact' ||
      raw.chatWidth === 'standard' ||
      raw.chatWidth === 'wide'
        ? raw.chatWidth
        : DEFAULT_SETTINGS.chatWidth,
    glassBlur:
      raw.glassBlur === 'soft' ||
      raw.glassBlur === 'standard' ||
      raw.glassBlur === 'deep'
        ? raw.glassBlur
        : DEFAULT_SETTINGS.glassBlur,
    artBlur: clampNumber(raw.artBlur, 0, 32, DEFAULT_SETTINGS.artBlur),
    artBrightness: clampNumber(raw.artBrightness, 30, 100, DEFAULT_SETTINGS.artBrightness),
    siteBackdrop:
      raw.siteBackdrop === 'tahoe'
        ? 'tahoe'
        : raw.siteBackdrop === 'dark_gray' ||
            raw.siteBackdrop === 'dark_stock' ||
            raw.siteBackdrop === 'ti_black' ||
            raw.siteBackdrop === 'ti_blue' ||
            raw.siteBackdrop === 'bb_gray'
          ? 'dark_gray'
          : DEFAULT_SETTINGS.siteBackdrop,
    titleCaseMode:
      raw.titleCaseMode === 'off' || raw.titleCaseMode === 'clean'
        ? raw.titleCaseMode
        : DEFAULT_SETTINGS.titleCaseMode,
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

const LOCAL_CHANGE_EVENT = 'lg-jai-settings-change';

function getStorageApi(): { local: StorageAreaLike; onChanged?: StorageEventLike } | null {
  const g = globalThis as {
    browser?: { storage?: { local?: StorageAreaLike; onChanged?: StorageEventLike } };
    chrome?: { storage?: { local?: StorageAreaLike; onChanged?: StorageEventLike } };
  };
  const api = g.browser?.storage ?? g.chrome?.storage;
  if (!api?.local) return null;
  return { local: api.local, onChanged: api.onChanged };
}

function readLocalFallback(): unknown {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return undefined;
    const raw = window.localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : undefined;
  } catch {
    return undefined;
  }
}

function writeLocalFallback(next: ExtensionSettings): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage?.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore private-mode / quota errors gracefully
  }
  window.dispatchEvent(new CustomEvent<ExtensionSettings>(LOCAL_CHANGE_EVENT, { detail: next }));
}

function defaultForCurrentDevice(): ExtensionSettings {
  return {
    ...DEFAULT_SETTINGS,
    renderMode: isTouchMobile() ? 'lite' : DEFAULT_SETTINGS.renderMode,
  };
}

export async function loadSettings(): Promise<ExtensionSettings> {
  const storage = getStorageApi();
  if (storage) {
    const result = await storage.local.get(STORAGE_KEY);
    const raw = result[STORAGE_KEY];
    return raw === undefined ? defaultForCurrentDevice() : migrateSettings(raw);
  }
  const fallbackRaw = readLocalFallback();
  return fallbackRaw === undefined ? defaultForCurrentDevice() : migrateSettings(fallbackRaw);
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
    const storage = getStorageApi();
    if (storage) {
      await storage.local.set({ [STORAGE_KEY]: next });
    } else {
      writeLocalFallback(next);
    }
    return next;
  });
}

export function resetSettings(): Promise<ExtensionSettings> {
  return enqueueWrite(async () => {
    const next: ExtensionSettings = defaultForCurrentDevice();
    const storage = getStorageApi();
    if (storage) {
      await storage.local.set({ [STORAGE_KEY]: next });
    } else {
      writeLocalFallback(next);
    }
    return next;
  });
}

export function subscribeSettings(onChange: (settings: ExtensionSettings) => void): () => void {
  const storage = getStorageApi();
  if (storage?.onChanged) {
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

  if (typeof window === 'undefined') return () => {};

  const onLocalEvent = (event: Event) => {
    const detail = (event as CustomEvent<unknown>).detail;
    onChange(migrateSettings(detail));
  };
  const onStorageEvent = (event: StorageEvent) => {
    if (event.key !== STORAGE_KEY || !event.newValue) return;
    try {
      onChange(migrateSettings(JSON.parse(event.newValue)));
    } catch {
      // Ignore malformed JSON from external scripts
    }
  };

  window.addEventListener(LOCAL_CHANGE_EVENT, onLocalEvent);
  window.addEventListener('storage', onStorageEvent);
  return () => {
    window.removeEventListener(LOCAL_CHANGE_EVENT, onLocalEvent);
    window.removeEventListener('storage', onStorageEvent);
  };
}
