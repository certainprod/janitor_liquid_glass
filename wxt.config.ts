import { defineConfig } from 'wxt';
import tailwindcss from '@tailwindcss/vite';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import pkg from './package.json' with { type: 'json' };

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const BUILD_VERSION = process.env.LG_BUILD_VERSION || pkg.version;
const DEFAULT_UPDATE_URL =
  'https://github.com/certainprod/janitor_liquid_glass/releases/latest/download/version.json';
const UPDATE_URL = process.env.LG_UPDATE_URL || DEFAULT_UPDATE_URL;
const FIREFOX_UPDATE_URL = process.env.LG_FIREFOX_UPDATE_URL || '';

export default defineConfig({
  srcDir: 'src',
  publicDir: path.resolve(__dirname, './public'),
  modules: ['@wxt-dev/module-react'],
  manifest: ({ browser }) => ({
    name: 'JanitorAI Liquid Glass',
    description: 'Liquid Glass UI overlay and adaptive macOS Tahoe skin for JanitorAI (Chrome, Firefox, Zen Browser).',
    version: BUILD_VERSION.split('.').slice(0, 3).join('.'),
    icons: {
      16: 'icon/16.png',
      32: 'icon/32.png',
      48: 'icon/48.png',
      96: 'icon/96.png',
      128: 'icon/128.png',
    },
    action: {
      default_title: 'JanitorAI Liquid Glass',
      default_icon: {
        16: 'icon/16.png',
        32: 'icon/32.png',
        48: 'icon/48.png',
        96: 'icon/96.png',
        128: 'icon/128.png',
      },
    },
    permissions: ['storage'],
    host_permissions: ['https://janitorai.com/*', 'https://*.janitorai.com/*'],
    ...(browser === 'firefox'
      ? {
          browser_specific_settings: {
            gecko: {
              id: 'liquid-glass@janitorai.local',
              strict_min_version: '128.0',
              data_collection_permissions: {
                required: ['none'],
              },
              ...(FIREFOX_UPDATE_URL ? { update_url: FIREFOX_UPDATE_URL } : {}),
            } as any,
            gecko_android: {
              strict_min_version: '128.0',
            },
          },
        }
      : {}),
  }),
  vite: () => ({
    // @tailwindcss/vite resolves against root vite types while wxt@0.19 bundles its own vite types
    plugins: [tailwindcss() as any],
    define: {
      __LG_BUILD_VERSION__: JSON.stringify(BUILD_VERSION),
      __LG_UPDATE_URL__: JSON.stringify(UPDATE_URL),
    },
    resolve: {
      alias: {
        '@': path.resolve(__dirname, './src'),
      },
    },
  }),
});
