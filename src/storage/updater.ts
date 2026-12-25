declare const __LG_BUILD_VERSION__: string | undefined;
declare const __LG_UPDATE_URL__: string | undefined;

export type PlatformTarget = 'userscript' | 'firefox' | 'chrome';

export interface UpdateManifest {
  version: string;
  url?: string;
  userscriptUrl?: string;
  firefoxUrl?: string;
  chromeUrl?: string;
  notes?: string;
}

export type UpdateCheckResult =
  | {
      status: 'up_to_date';
      currentVersion: string;
      latestVersion: string;
    }
  | {
      status: 'update_available';
      currentVersion: string;
      latestVersion: string;
      downloadUrl: string;
      notes?: string;
    }
  | {
      status: 'unconfigured';
      currentVersion: string;
      message: string;
    }
  | {
      status: 'error';
      currentVersion: string;
      message: string;
    };

export function getCurrentVersion(): string {
  if (typeof __LG_BUILD_VERSION__ !== 'undefined' && __LG_BUILD_VERSION__) {
    return __LG_BUILD_VERSION__;
  }
  return '0.1.0';
}

export function getDefaultUpdateUrl(): string {
  if (typeof __LG_UPDATE_URL__ !== 'undefined' && __LG_UPDATE_URL__) {
    return __LG_UPDATE_URL__;
  }
  return '';
}

export function detectPlatformTarget(): PlatformTarget {
  const g = globalThis as {
    browser?: { runtime?: { id?: string } };
    chrome?: { runtime?: { id?: string } };
  };
  if (g.browser?.runtime?.id && navigator.userAgent.includes('Firefox')) {
    return 'firefox';
  }
  if (g.chrome?.runtime?.id) {
    return navigator.userAgent.includes('Firefox') ? 'firefox' : 'chrome';
  }
  return 'userscript';
}

/**
 * Compares dotted numeric versions such as `0.1.0` and `0.1.0.25912`.
 * Returns `1` if `a > b`, `-1` if `a < b`, `0` if equal.
 */
export function compareVersions(a: string, b: string): number {
  const pa = a.trim().replace(/^v/i, '').split('.').map((n) => Number.parseInt(n, 10) || 0);
  const pb = b.trim().replace(/^v/i, '').split('.').map((n) => Number.parseInt(n, 10) || 0);
  const len = Math.max(pa.length, pb.length);
  for (let i = 0; i < len; i++) {
    const da = pa[i] ?? 0;
    const db = pb[i] ?? 0;
    if (da > db) return 1;
    if (da < db) return -1;
  }
  return 0;
}

export function extractUserscriptVersion(source: string): string | null {
  const match = source.match(/^\/\/\s*@version\s+([^\s]+)/m);
  return match ? match[1].trim() : null;
}

function pickDownloadUrl(
  manifest: UpdateManifest,
  fallbackUrl: string,
  target: PlatformTarget,
): string {
  if (target === 'userscript' && manifest.userscriptUrl) return manifest.userscriptUrl;
  if (target === 'firefox' && manifest.firefoxUrl) return manifest.firefoxUrl;
  if (target === 'chrome' && manifest.chromeUrl) return manifest.chromeUrl;
  return manifest.url || fallbackUrl;
}

export async function checkForUpdate(
  updateUrl: string = getDefaultUpdateUrl(),
  currentVersion: string = getCurrentVersion(),
  target: PlatformTarget = detectPlatformTarget(),
  fetchImpl: typeof fetch = fetch,
): Promise<UpdateCheckResult> {
  const trimmed = updateUrl.trim();
  if (!trimmed) {
    return {
      status: 'unconfigured',
      currentVersion,
      message: 'Update URL is not set',
    };
  }

  try {
    const res = await fetchImpl(trimmed, { cache: 'no-store' });
    if (!res.ok) {
      return {
        status: 'error',
        currentVersion,
        message: `HTTP ${res.status}`,
      };
    }

    const contentType = res.headers.get('content-type') || '';
    const text = await res.text();

    let latestVersion: string | null = null;
    let downloadUrl = trimmed;
    let notes: string | undefined;

    if (contentType.includes('json') || text.trimStart().startsWith('{')) {
      const data = JSON.parse(text) as UpdateManifest;
      if (typeof data.version === 'string' && data.version.trim()) {
        latestVersion = data.version.trim();
        downloadUrl = pickDownloadUrl(data, trimmed, target);
        notes = typeof data.notes === 'string' ? data.notes : undefined;
      }
    } else {
      latestVersion = extractUserscriptVersion(text);
    }

    if (!latestVersion) {
      return {
        status: 'error',
        currentVersion,
        message: 'Invalid update manifest',
      };
    }

    if (compareVersions(latestVersion, currentVersion) > 0) {
      return {
        status: 'update_available',
        currentVersion,
        latestVersion,
        downloadUrl,
        notes,
      };
    }

    return {
      status: 'up_to_date',
      currentVersion,
      latestVersion,
    };
  } catch (err) {
    return {
      status: 'error',
      currentVersion,
      message: err instanceof Error ? err.message : 'Network error',
    };
  }
}

export async function triggerManualUpdate(downloadUrl?: string): Promise<boolean> {
  const g = globalThis as {
    chrome?: {
      runtime?: {
        requestUpdateCheck?: (cb: (status: string) => void) => void;
      };
    };
  };

  if (typeof g.chrome?.runtime?.requestUpdateCheck === 'function' && !downloadUrl) {
    return new Promise((resolve) => {
      try {
        g.chrome!.runtime!.requestUpdateCheck!((status) => {
          resolve(status === 'update_available');
        });
      } catch {
        resolve(false);
      }
    });
  }

  if (downloadUrl && typeof window !== 'undefined') {
    window.open(downloadUrl, '_blank', 'noopener,noreferrer');
    return true;
  }

  return false;
}
