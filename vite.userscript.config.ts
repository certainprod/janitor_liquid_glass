import { defineConfig, type Plugin } from 'vite';
import tailwindcss from '@tailwindcss/vite';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import pkg from './package.json' with { type: 'json' };

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const BUILD_VERSION = process.env.LG_BUILD_VERSION || pkg.version;
const DEFAULT_UPDATE_URL =
  'https://github.com/certainprod/janitor_liquid_glass/releases/latest/download/version.json';
const UPDATE_URL = process.env.LG_UPDATE_URL || DEFAULT_UPDATE_URL;
const USERSCRIPT_DOWNLOAD_URL =
  process.env.LG_USERSCRIPT_DOWNLOAD_URL ||
  UPDATE_URL.replace(/\/version\.json$/i, '/janitorai-liquid-glass.user.js');
const USERSCRIPT_META_URLS = USERSCRIPT_DOWNLOAD_URL
  ? `// @updateURL    ${USERSCRIPT_DOWNLOAD_URL}\n// @downloadURL  ${USERSCRIPT_DOWNLOAD_URL}\n`
  : '';

const USERSCRIPT_BANNER = `// ==UserScript==
// @name         JanitorAI Liquid Glass
// @namespace    https://janitorai.com/
// @version      ${BUILD_VERSION}
// @description  macOS Tahoe / iOS Liquid Glass UI skin for JanitorAI (Safari iOS via Userscripts/Stay & Android).
// @match        https://janitorai.com/*
${USERSCRIPT_META_URLS}// @run-at       document-idle
// @grant        GM_xmlhttpRequest
// @grant        GM.xmlHttpRequest
// @connect      api.github.com
// @connect      github.com
// @connect      objects.githubusercontent.com
// @connect      release-assets.githubusercontent.com
// ==/UserScript==
`;

/**
 * Inlines the compiled CSS directly into the single-file IIFE userscript and
 * prepends the ==UserScript== metadata block so Safari iOS Userscripts / Stay
 * can load everything from one `.user.js` file with zero external assets.
 */
function inlineCssAndBannerPlugin(): Plugin {
  return {
    name: 'lg-userscript-inline-css',
    enforce: 'post',
    generateBundle(_options, bundle) {
      let cssText = '';
      for (const [fileName, asset] of Object.entries(bundle)) {
        if (asset.type === 'asset' && fileName.endsWith('.css')) {
          cssText += typeof asset.source === 'string' ? asset.source : asset.source.toString();
          delete bundle[fileName];
        }
      }

      const cssInjector = cssText
        ? `(function(){var id="lg-jai-userscript-css";var el=document.getElementById(id);if(!el){el=document.createElement("style");el.id=id;(document.head||document.documentElement).appendChild(el);}el.textContent=${JSON.stringify(cssText)};})();\n`
        : '';

      for (const chunk of Object.values(bundle)) {
        if (chunk.type === 'chunk' && chunk.isEntry) {
          chunk.code = `${USERSCRIPT_BANNER}\n${cssInjector}${chunk.code}`;
        }
      }
    },
  };
}

export default defineConfig({
  plugins: [tailwindcss() as any, inlineCssAndBannerPlugin()],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
  define: {
    'process.env.NODE_ENV': JSON.stringify('production'),
    __LG_BUILD_VERSION__: JSON.stringify(BUILD_VERSION),
    __LG_UPDATE_URL__: JSON.stringify(UPDATE_URL),
  },
  esbuild: {
    jsx: 'automatic',
  },
  build: {
    outDir: '.output/userscript',
    emptyOutDir: true,
    cssCodeSplit: false,
    minify: 'esbuild',
    rollupOptions: {
      input: path.resolve(__dirname, 'src/userscript/index.tsx'),
      output: {
        format: 'iife',
        entryFileNames: 'janitorai-liquid-glass.user.js',
        inlineDynamicImports: true,
      },
    },
  },
});
