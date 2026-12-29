declare const __LG_BUILD_VERSION__: string | undefined;
declare const __LG_UPDATE_URL__: string | undefined;

export type PlatformTarget = 'userscript' | 'firefox' | 'chrome';

export const NATIVE_UPDATER_HOST = 'com.janitorai.liquid_glass.updater';
export const DEFAULT_UPDATER_BAT_URL =
  'https://github.com/certainprod/janitor_liquid_glass/releases/latest/download/JanitorAI-Liquid-Glass-Updater.bat';

export type NativeUpdateResult =
  | { status: 'updated'; version: string }
  | { status: 'host_missing'; fallbackUrl: string }
  | { status: 'error'; message: string };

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
  return '0.2.7';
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
  const matchers: Array<(name: string) => boolean> =
    target === 'userscript'
      ? [(n) => n.endsWith('.user.js')]
      : target === 'firefox'
        ? [
            (n) => n.includes('firefox') && n.endsWith('.xpi'),
            (n) => n.includes('firefox') && n.endsWith('.zip'),
          ]
        : [(n) => n.includes('chrome') && n.endsWith('.zip')];

  for (const matcher of matchers) {
    for (const item of assets) {
      if (!item || typeof item !== 'object') continue;
      const rec = item as { name?: unknown; browser_download_url?: unknown };
      if (
        typeof rec.name === 'string' &&
        matcher(rec.name.toLowerCase()) &&
        typeof rec.browser_download_url === 'string' &&
        rec.browser_download_url.trim()
      ) {
        return rec.browser_download_url.trim();
      }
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

interface GmXhrResponse {
  status: number;
  responseText?: string;
  responseHeaders?: string;
}

interface GmXhrDetails {
  method: 'GET';
  url: string;
  responseType?: 'text';
  timeout?: number;
  onload?: (res: GmXhrResponse) => void;
  onerror?: (err: unknown) => void;
  ontimeout?: () => void;
}

type GmXhrFn = (details: GmXhrDetails) => unknown;

function getGmXmlHttpRequest(): GmXhrFn | null {
  const g = globalThis as {
    GM?: { xmlHttpRequest?: GmXhrFn };
    GM_xmlhttpRequest?: GmXhrFn;
  };
  if (typeof g.GM?.xmlHttpRequest === 'function') {
    return g.GM.xmlHttpRequest.bind(g.GM);
  }
  if (typeof g.GM_xmlhttpRequest === 'function') {
    return g.GM_xmlhttpRequest;
  }
  return null;
}

function readHeaderValue(rawHeaders: string | undefined, name: string): string {
  if (!rawHeaders) return '';
  const target = name.toLowerCase();
  for (const line of rawHeaders.split(/\r?\n/)) {
    const idx = line.indexOf(':');
    if (idx === -1) continue;
    if (line.slice(0, idx).trim().toLowerCase() === target) {
      return line.slice(idx + 1).trim();
    }
  }
  return '';
}

interface HttpTextResponse {
  ok: boolean;
  status: number;
  contentType: string;
  text: string;
}

function gmGetText(gmXhr: GmXhrFn, url: string): Promise<HttpTextResponse> {
  return new Promise((resolve, reject) => {
    try {
      gmXhr({
        method: 'GET',
        url,
        responseType: 'text',
        timeout: 15000,
        onload: (res) => {
          const status = Number(res.status) || 0;
          resolve({
            ok: status >= 200 && status < 300,
            status,
            contentType: readHeaderValue(res.responseHeaders, 'content-type'),
            text: typeof res.responseText === 'string' ? res.responseText : '',
          });
        },
        onerror: (err) => {
          if (err instanceof Error) {
            reject(err);
          } else {
            const msg =
              err && typeof err === 'object' && 'error' in err && typeof (err as { error?: unknown }).error === 'string'
                ? (err as { error: string }).error
                : 'Network error';
            reject(new Error(msg));
          }
        },
        ontimeout: () => reject(new Error('Request timed out')),
      });
    } catch (err) {
      reject(err instanceof Error ? err : new Error('Network error'));
    }
  });
}

async function fetchGetText(fetchImpl: typeof fetch, url: string): Promise<HttpTextResponse> {
  const isGithubApi = url.startsWith('https://api.github.com/');
  // Avoid `cache: 'no-store'` and custom `Accept` on api.github.com so CORS
  // preflight does not fail (`cache-control` is not in Access-Control-Allow-Headers).
  const res = isGithubApi ? await fetchImpl(url) : await fetchImpl(url, { cache: 'no-store' });
  return {
    ok: res.ok,
    status: res.status,
    contentType: res.headers.get('content-type') || '',
    text: await res.text(),
  };
}

export async function checkForUpdate(
  updateUrl: string = getDefaultUpdateUrl(),
  currentVersion: string = getCurrentVersion(),
  target: PlatformTarget = detectPlatformTarget(),
  fetchImpl?: typeof fetch,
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
  // Prefer api.github.com across all targets to avoid guaranteed CORS failure on
  // github.com/releases/latest/download/version.json when host_permissions omit GitHub.
  const candidates = githubApiUrl ? [githubApiUrl, trimmed] : [trimmed];

  const gmXhr = fetchImpl ? null : getGmXmlHttpRequest();
  const activeFetch = fetchImpl ?? fetch;

  let lastError = 'Network error';

  for (const candidate of candidates) {
    try {
      const res = gmXhr
        ? await gmGetText(gmXhr, candidate)
        : await fetchGetText(activeFetch, candidate);
      if (!res.ok) {
        lastError = `HTTP ${res.status}`;
        continue;
      }

      const parsed = parseUpdatePayload(res.text, res.contentType, trimmed, target);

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

function isHostMissingError(message: string): boolean {
  const lower = message.toLowerCase();
  return (
    lower.includes('not found') ||
    lower.includes('no such native application') ||
    lower.includes('forbidden') ||
    lower.includes('cannot find') ||
    lower.includes('invalid host') ||
    lower.includes('not installed')
  );
}

export async function triggerNativeBrowserUpdate(
  target: 'chrome' | 'firefox',
  downloadUrl?: string,
  fallbackBatUrl: string = DEFAULT_UPDATER_BAT_URL,
): Promise<NativeUpdateResult> {
  const g = globalThis as {
    browser?: {
      runtime?: {
        sendNativeMessage?: (app: string, msg: unknown) => Promise<unknown>;
      };
    };
    chrome?: {
      runtime?: {
        lastError?: { message?: string };
        sendNativeMessage?: (
          app: string,
          msg: unknown,
          cb?: (response: unknown) => void,
        ) => Promise<unknown> | void;
      };
    };
  };

  const payload = {
    action: 'update',
    browser: target,
    url: downloadUrl || '',
  };

  const parseResponse = (res: unknown): NativeUpdateResult => {
    if (res && typeof res === 'object') {
      const rec = res as { ok?: unknown; version?: unknown; error?: unknown };
      if (rec.ok === true) {
        return {
          status: 'updated',
          version: typeof rec.version === 'string' ? rec.version : '',
        };
      }
      if (typeof rec.error === 'string' && rec.error.trim()) {
        return { status: 'error', message: rec.error.trim() };
      }
    }
    return { status: 'error', message: 'Unexpected updater response' };
  };

  // Firefox WebExtension Promise API (`browser.runtime.sendNativeMessage`)
  if (typeof g.browser?.runtime?.sendNativeMessage === 'function') {
    try {
      const res = await g.browser.runtime.sendNativeMessage(NATIVE_UPDATER_HOST, payload);
      return parseResponse(res);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err || 'Native messaging error');
      if (isHostMissingError(msg)) {
        return { status: 'host_missing', fallbackUrl: fallbackBatUrl };
      }
      return { status: 'error', message: msg };
    }
  }

  // Chromium callback API (`chrome.runtime.sendNativeMessage`)
  if (typeof g.chrome?.runtime?.sendNativeMessage === 'function') {
    return new Promise((resolve) => {
      try {
        g.chrome!.runtime!.sendNativeMessage!(NATIVE_UPDATER_HOST, payload, (res) => {
          const lastErr = g.chrome?.runtime?.lastError?.message;
          if (lastErr) {
            if (isHostMissingError(lastErr)) {
              resolve({ status: 'host_missing', fallbackUrl: fallbackBatUrl });
            } else {
              resolve({ status: 'error', message: lastErr });
            }
            return;
          }
          resolve(parseResponse(res));
        });
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err || 'Native messaging error');
        if (isHostMissingError(msg)) {
          resolve({ status: 'host_missing', fallbackUrl: fallbackBatUrl });
        } else {
          resolve({ status: 'error', message: msg });
        }
      }
    });
  }

  return { status: 'host_missing', fallbackUrl: fallbackBatUrl };
}

export function reloadExtensionRuntime(): boolean {
  const g = globalThis as {
    browser?: { runtime?: { reload?: () => void } };
    chrome?: { runtime?: { reload?: () => void } };
  };
  try {
    if (typeof g.browser?.runtime?.reload === 'function') {
      g.browser.runtime.reload();
      return true;
    }
    if (typeof g.chrome?.runtime?.reload === 'function') {
      g.chrome.runtime.reload();
      return true;
    }
  } catch {
    return false;
  }
  return false;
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
    try {
      const parsed = new URL(downloadUrl);
      if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
        return false;
      }
      window.open(parsed.href, '_blank', 'noopener,noreferrer');
      return true;
    } catch {
      return false;
    }
  }

  return false;
}
