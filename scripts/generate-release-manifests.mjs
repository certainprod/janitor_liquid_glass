import fs from 'node:fs';
import path from 'node:path';

const REPO = process.env.GITHUB_REPOSITORY || 'certainprod/janitor_liquid_glass';
const BASE_URL = `https://github.com/${REPO}/releases/latest/download`;
const PKG = JSON.parse(fs.readFileSync(path.resolve('package.json'), 'utf8'));
const VERSION = (process.env.LG_BUILD_VERSION || PKG.version || '0.1.0').replace(/^v/i, '');
const OUT_DIR = path.resolve('dist-release');

fs.mkdirSync(OUT_DIR, { recursive: true });

const versionManifest = {
  version: VERSION,
  userscriptUrl: `${BASE_URL}/janitorai-liquid-glass.user.js`,
  firefoxUrl: `${BASE_URL}/janitorai-liquid-glass-firefox.zip`,
  chromeUrl: `${BASE_URL}/janitorai-liquid-glass-chrome.zip`,
  notes: process.env.LG_RELEASE_NOTES || `Release v${VERSION}`,
};

const firefoxUpdatesManifest = {
  addons: {
    'liquid-glass@janitorai.local': {
      updates: [
        {
          version: VERSION.split('.').slice(0, 3).join('.'),
          update_link: `${BASE_URL}/janitorai-liquid-glass-firefox.xpi`,
        },
      ],
    },
  },
};

fs.writeFileSync(
  path.join(OUT_DIR, 'version.json'),
  `${JSON.stringify(versionManifest, null, 2)}\n`,
  'utf8',
);

fs.writeFileSync(
  path.join(OUT_DIR, 'updates.json'),
  `${JSON.stringify(firefoxUpdatesManifest, null, 2)}\n`,
  'utf8',
);

const CHROME_EXT_ID = (process.env.CHROME_EXTENSION_ID || '').trim();
if (CHROME_EXT_ID) {
  const chromeUpdateXml = `<?xml version='1.0' encoding='UTF-8'?>
<gupdate xmlns='http://www.google.com/update2/response' protocol='2.0'>
  <app appid='${CHROME_EXT_ID}'>
    <updatecheck codebase='${BASE_URL}/janitorai-liquid-glass-chrome.crx' version='${VERSION.split('.').slice(0, 3).join('.')}' />
  </app>
</gupdate>
`;
  fs.writeFileSync(path.join(OUT_DIR, 'updates-chrome.xml'), chromeUpdateXml, 'utf8');
  console.log(`[release] Generated version.json, updates.json, and updates-chrome.xml for v${VERSION} -> ${OUT_DIR}`);
} else {
  console.log(`[release] Generated version.json and updates.json for v${VERSION} -> ${OUT_DIR}`);
}
