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
  return '0.1.3';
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

export function deriveGithubApiUrl(updateUrl: string): string | null {
  const match = updateUrl.match(
    /^https:\/\/github\.com\/([^/]+)\/([^/]+)\/releases\/latest\/download\//i,
  );
  if (!match) return null;
  return `https://api.github.com/repos/${match[1]}/${match[2]}/releases/latest`;
}

function pickGithubAssetUrl(
  assets: unknown,
  fallbackUrl: string,
  target: PlatformTarget,
): string {
  if (!Array.isArray(assets)) return fallbackUrl;
  const matcher = (name: string): boolean => {
    const lower = name.toLowerCase();
    if (target === 'userscript') return lower.endsWith('.user.js');
    if (target === 'firefox') return lower.includes('firefox') && (lower.endsWith('.zip') || lower.endsWith('.xpi'));
    return lower.includes('chrome') && lower.endsWith('.zip');
  };
  for (const item of assets) {
    if (!item || typeof item !== 'object') continue;
    const rec = item as { name?: unknown; browser_download_url?: unknown };
    if (
      typeof rec.name === 'string' &&
      matcher(rec.name) &&
      typeof rec.browser_download_url === 'string' &&
      rec.browser_download_url.trim()
    ) {
      return rec.browser_download_url.trim();
    }
  }
  return fallbackUrl;
}

function parseUpdatePayload(
  text: string,
  contentType: string,
  fallbackUrl: string,
  target: PlatformTarget,
): { version: string; downloadUrl: string; notes?: string } | null {
  if (contentType.includes('json') || text.trimStart().startsWith('{')) {
    const data = JSON.parse(text) as UpdateManifest & {
      tag_name?: unknown;
      assets?: unknown;
      html_url?: unknown;
      body?: unknown;
    };
    if (typeof data.version === 'string' && data.version.trim()) {
      return {
        version: data.version.trim(),
        downloadUrl: pickDownloadUrl(data, fallbackUrl, target),
        notes: typeof data.notes === 'string' ? data.notes : undefined,
      };
    }
    if (typeof data.tag_name === 'string' && data.tag_name.trim()) {
      const htmlFallback =
        typeof data.html_url === 'string' && data.html_url.trim()
          ? data.html_url.trim()
          : fallbackUrl;
      return {
        version: data.tag_name.trim().replace(/^v/i, ''),
        downloadUrl: pickGithubAssetUrl(data.assets, htmlFallback, target),
        notes: typeof data.body === 'string' ? data.body : undefined,
      };
    }
    return null;
  }

  const version = extractUserscriptVersion(text);
  return version ? { version, downloadUrl: fallbackUrl } : null;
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

  const githubApiUrl = deriveGithubApiUrl(trimmed);
  const candidates = githubApiUrl
    ? target === 'userscript'
      ? [githubApiUrl, trimmed]
      : [trimmed, githubApiUrl]
    : [trimmed];

  let lastError = 'Network error';

  for (const candidate of candidates) {
    try {
      const isGithubApi = candidate.startsWith('https://api.github.com/');
      const res = await fetchImpl(
        candidate,
        isGithubApi
          ? { cache: 'no-store', headers: { Accept: 'application/vnd.github+json' } }
          : { cache: 'no-store' },
      );
      if (!res.ok) {
        lastError = `HTTP ${res.status}`;
        continue;
      }

      const contentType = res.headers.get('content-type') || '';
      const text = await res.text();
      const parsed = parseUpdatePayload(text, contentType, trimmed, target);

      if (!parsed) {
        lastError = 'Invalid update manifest';
        continue;
      }

      if (compareVersions(parsed.version, currentVersion) > 0) {
        return {
          status: 'update_available',
          currentVersion,
          latestVersion: parsed.version,
          downloadUrl: parsed.downloadUrl,
          notes: parsed.notes,
        };
      }

      return {
        status: 'up_to_date',
        currentVersion,
        latestVersion: parsed.version,
      };
    } catch (err) {
      lastError = err instanceof Error ? err.message : 'Network error';
    }
  }

  return {
    status: 'error',
    currentVersion,
    message: lastError,
  };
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
