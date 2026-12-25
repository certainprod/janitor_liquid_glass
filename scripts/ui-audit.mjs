import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);

function loadPlaywright() {
  const externalPath = path.join(os.homedir(), 'playwright-webkit', 'node_modules', 'playwright');
  if (fs.existsSync(externalPath)) {
    return require(externalPath);
  }
  return require('playwright');
}

const args = process.argv.slice(2);
const baseUrl = args.find((a) => a.startsWith('http')) || 'https://janitorai.com';
const routes = args.filter((a) => a.startsWith('/'));
const targets = routes.length > 0 ? routes : ['/search', '/my_chats'];
const outDir = path.resolve(process.cwd(), '.output', 'ui-audit');
const bundlePath = path.resolve(process.cwd(), '.output', 'userscript', 'janitorai-liquid-glass.user.js');

fs.mkdirSync(outDir, { recursive: true });

async function run() {
  const { webkit, devices } = loadPlaywright();
  const device = devices['iPhone 15 Pro'] || {
    viewport: { width: 393, height: 852 },
    deviceScaleFactor: 3,
    isMobile: true,
    hasTouch: true,
  };

  const browser = await webkit.launch({ headless: true });
  const context = await browser.newContext(device);
  const page = await context.newPage();

  const userscript = fs.existsSync(bundlePath) ? fs.readFileSync(bundlePath, 'utf8') : null;
  if (userscript) {
    await page.addInitScript({
      content: `document.addEventListener('DOMContentLoaded', () => {
        try { ${userscript} } catch (e) { console.error('[ui-audit] inject error', e); }
      }, { once: true });`,
    });
  }

  for (const route of targets) {
    const url = new URL(route, baseUrl).toString();
    console.log(`[ui-audit] Visiting ${url}`);
    const consoleErrors = [];
    const onConsole = (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    };
    page.on('console', onConsole);

    try {
      await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 25000 });
      await page.waitForTimeout(2500);

      const metrics = await page.evaluate(() => {
        const html = document.documentElement;
        const body = document.body;
        const header = document.querySelector('header');
        const nav = document.querySelector('nav.pp-mnb-wrapper, nav[class*="_navWeb_"]');
        return {
          title: document.title,
          lgActive: html.getAttribute('data-lg-jai'),
          lgRoute: html.getAttribute('data-lg-route'),
          lgMobile: html.getAttribute('data-lg-mobile'),
          lgIos: html.getAttribute('data-lg-ios'),
          scrollWidth: body ? body.scrollWidth : 0,
          innerWidth: window.innerWidth,
          overflowX: body ? body.scrollWidth > window.innerWidth + 1 : false,
          hasHeader: Boolean(header),
          headerHeight: header ? Math.round(header.getBoundingClientRect().height) : 0,
          hasBottomNav: Boolean(nav),
        };
      });

      const safeName = route.replace(/[^a-z0-9]+/gi, '_').replace(/^_|_$/g, '') || 'home';
      const shotPath = path.join(outDir, `${safeName}.png`);
      await page.screenshot({ path: shotPath, fullPage: false });

      console.log(JSON.stringify({ route, ...metrics, consoleErrorsCount: consoleErrors.length, screenshot: shotPath }, null, 2));
    } catch (err) {
      console.error(`[ui-audit] Failed ${route}:`, err?.message ?? err);
    } finally {
      page.off('console', onConsole);
    }
  }

  await browser.close();
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
