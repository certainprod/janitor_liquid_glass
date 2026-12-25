import { describe, expect, it, vi } from 'vitest';
import {
  checkForUpdate,
  compareVersions,
  deriveGithubApiUrl,
  extractUserscriptVersion,
} from '@/storage/updater';

describe('updater', () => {
  it('compares dotted versions accurately', () => {
    expect(compareVersions('0.1.0.25910', '0.1.0.25901')).toBe(1);
    expect(compareVersions('0.1.0.25901', '0.1.0.25910')).toBe(-1);
    expect(compareVersions('0.1.0', '0.1.0')).toBe(0);
    expect(compareVersions('0.2.0', '0.1.9.99999')).toBe(1);
    expect(compareVersions('v0.1.1', '0.1.0')).toBe(1);
  });

  it('extracts userscript @version header', () => {
    const src = '// ==UserScript==\n// @name Test\n// @version      0.1.0.42\n// ==/UserScript==';
    expect(extractUserscriptVersion(src)).toBe('0.1.0.42');
    expect(extractUserscriptVersion('// no header')).toBeNull();
  });

  it('detects available update from JSON manifest', async () => {
    const fakeFetch = vi.fn(async () =>
      new Response(
        JSON.stringify({
          version: '0.1.0.999',
          userscriptUrl: 'https://example.com/lg.user.js',
        }),
        { headers: { 'content-type': 'application/json' } },
      ),
    ) as unknown as typeof fetch;

    const res = await checkForUpdate(
      'https://example.com/version.json',
      '0.1.0.100',
      'userscript',
      fakeFetch,
    );
    expect(res).toEqual({
      status: 'update_available',
      currentVersion: '0.1.0.100',
      latestVersion: '0.1.0.999',
      downloadUrl: 'https://example.com/lg.user.js',
      notes: undefined,
    });
  });

  it('reports up_to_date when versions match', async () => {
    const fakeFetch = vi.fn(async () =>
      new Response('// ==UserScript==\n// @version 0.1.0\n// ==/UserScript==', {
        headers: { 'content-type': 'text/javascript' },
      }),
    ) as unknown as typeof fetch;

    const res = await checkForUpdate(
      'https://example.com/lg.user.js',
      '0.1.0',
      'userscript',
      fakeFetch,
    );
    expect(res.status).toBe('up_to_date');
  });

  it('returns unconfigured when update URL is empty', async () => {
    const res = await checkForUpdate('', '0.1.0', 'chrome');
    expect(res.status).toBe('unconfigured');
  });

  it('derives GitHub API latest release URL from download URL', () => {
    expect(
      deriveGithubApiUrl(
        'https://github.com/certainprod/janitor_liquid_glass/releases/latest/download/version.json',
      ),
    ).toBe('https://api.github.com/repos/certainprod/janitor_liquid_glass/releases/latest');
    expect(deriveGithubApiUrl('https://example.com/version.json')).toBeNull();
  });

  it('prefers CORS-safe GitHub API for userscript target and parses release assets', async () => {
    const calls: string[] = [];
    const fakeFetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      calls.push(url);
      return new Response(
        JSON.stringify({
          tag_name: 'v0.1.2',
          body: 'Fix Safari CORS update check',
          assets: [
            {
              name: 'janitorai-liquid-glass.user.js',
              browser_download_url:
                'https://github.com/certainprod/janitor_liquid_glass/releases/download/v0.1.2/janitorai-liquid-glass.user.js',
            },
          ],
        }),
        { headers: { 'content-type': 'application/json' } },
      );
    }) as unknown as typeof fetch;

    const res = await checkForUpdate(
      'https://github.com/certainprod/janitor_liquid_glass/releases/latest/download/version.json',
      '0.1.0',
      'userscript',
      fakeFetch,
    );

    expect(calls[0]).toBe(
      'https://api.github.com/repos/certainprod/janitor_liquid_glass/releases/latest',
    );
    expect(res).toEqual({
      status: 'update_available',
      currentVersion: '0.1.0',
      latestVersion: '0.1.2',
      downloadUrl:
        'https://github.com/certainprod/janitor_liquid_glass/releases/download/v0.1.2/janitorai-liquid-glass.user.js',
      notes: 'Fix Safari CORS update check',
    });
  });

  it('falls back to GitHub API when version.json fetch throws CORS Load failed', async () => {
    const fakeFetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes('/releases/latest/download/version.json')) {
        throw new TypeError('Load failed');
      }
      return new Response(
        JSON.stringify({
          tag_name: 'v0.1.1',
          assets: [
            {
              name: 'janitorai-liquid-glass-chrome.zip',
              browser_download_url: 'https://example.com/chrome.zip',
            },
          ],
        }),
        { headers: { 'content-type': 'application/json' } },
      );
    }) as unknown as typeof fetch;

    const res = await checkForUpdate(
      'https://github.com/certainprod/janitor_liquid_glass/releases/latest/download/version.json',
      '0.1.0',
      'chrome',
      fakeFetch,
    );

    expect(res).toEqual({
      status: 'update_available',
      currentVersion: '0.1.0',
      latestVersion: '0.1.1',
      downloadUrl: 'https://example.com/chrome.zip',
      notes: undefined,
    });
  });

  it('omits cache-control and custom headers when fetching GitHub API', async () => {
    const fakeFetch = vi.fn(async (_input: RequestInfo | URL, init?: RequestInit) => {
      expect(init).toBeUndefined();
      return new Response(
        JSON.stringify({
          tag_name: 'v0.1.4',
          assets: [
            {
              name: 'janitorai-liquid-glass.user.js',
              browser_download_url: 'https://example.com/lg.user.js',
            },
          ],
        }),
        { headers: { 'content-type': 'application/json' } },
      );
    }) as unknown as typeof fetch;

    const res = await checkForUpdate(
      'https://github.com/certainprod/janitor_liquid_glass/releases/latest/download/version.json',
      '0.1.3',
      'userscript',
      fakeFetch,
    );

    expect(fakeFetch).toHaveBeenCalledTimes(1);
    expect(res.status).toBe('update_available');
  });

  it('uses GM.xmlHttpRequest when available to bypass page CSP', async () => {
    const g = globalThis as { GM?: { xmlHttpRequest?: unknown }; GM_xmlhttpRequest?: unknown };
    const origGm = g.GM;
    const origGmXhr = g.GM_xmlhttpRequest;
    const gmXhr = vi.fn((details: { url: string; onload?: (r: unknown) => void }) => {
      details.onload?.({
        status: 200,
        responseHeaders: 'content-type: application/json; charset=utf-8\r\n',
        responseText: JSON.stringify({
          tag_name: 'v0.1.4',
          assets: [
            {
              name: 'janitorai-liquid-glass.user.js',
              browser_download_url: 'https://example.com/lg.user.js',
            },
          ],
        }),
      });
    });
    g.GM = { xmlHttpRequest: gmXhr };
    g.GM_xmlhttpRequest = undefined;

    try {
      const res = await checkForUpdate(
        'https://github.com/certainprod/janitor_liquid_glass/releases/latest/download/version.json',
        '0.1.3',
        'userscript',
      );
      expect(gmXhr).toHaveBeenCalledWith(
        expect.objectContaining({
          method: 'GET',
          url: 'https://api.github.com/repos/certainprod/janitor_liquid_glass/releases/latest',
        }),
      );
      expect(res).toEqual({
        status: 'update_available',
        currentVersion: '0.1.3',
        latestVersion: '0.1.4',
        downloadUrl: 'https://example.com/lg.user.js',
        notes: undefined,
      });
    } finally {
      g.GM = origGm;
      g.GM_xmlhttpRequest = origGmXhr;
    }
  });

  it('falls back to legacy GM_xmlhttpRequest when GM namespace is absent', async () => {
    const g = globalThis as { GM?: { xmlHttpRequest?: unknown }; GM_xmlhttpRequest?: unknown };
    const origGm = g.GM;
    const origGmXhr = g.GM_xmlhttpRequest;
    const gmXhr = vi.fn((details: { onload?: (r: unknown) => void }) => {
      details.onload?.({
        status: 200,
        responseHeaders: 'Content-Type: application/json',
        responseText: JSON.stringify({ version: '0.1.4' }),
      });
    });
    g.GM = undefined;
    g.GM_xmlhttpRequest = gmXhr;

    try {
      const res = await checkForUpdate('https://example.com/version.json', '0.1.4', 'userscript');
      expect(gmXhr).toHaveBeenCalledTimes(1);
      expect(res).toEqual({
        status: 'up_to_date',
        currentVersion: '0.1.4',
        latestVersion: '0.1.4',
      });
    } finally {
      g.GM = origGm;
      g.GM_xmlhttpRequest = origGmXhr;
    }
  });
});
