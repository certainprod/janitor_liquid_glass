import { defineConfig } from 'wxt';
import tailwindcss from '@tailwindcss/vite';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  srcDir: 'src',
  modules: ['@wxt-dev/module-react'],
  manifest: {
    name: 'JanitorAI Liquid Glass',
    description: 'Liquid Glass UI overlay and adaptive chat skin for JanitorAI (Zen Browser / Firefox).',
    version: '0.1.0',
    permissions: ['storage'],
    host_permissions: ['https://janitorai.com/*'],
    browser_specific_settings: {
      gecko: {
        id: 'liquid-glass@janitorai.local',
        strict_min_version: '128.0',
      },
    },
  },
  vite: () => ({
    // @tailwindcss/vite resolves against root vite types while wxt@0.19 bundles its own vite types
    plugins: [tailwindcss() as any],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, './src'),
      },
    },
  }),
});
