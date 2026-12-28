import fs from 'node:fs';
import path from 'node:path';
import { webkit, devices } from 'playwright';

const ROOT = process.cwd();
const BUNDLE_PATH = path.join(ROOT, '.output', 'userscript', 'janitorai-liquid-glass.user.js');

function parseArgs(argv) {
  const opts = {
    url: 'https://janitorai.com/',
    headless: false,
    screenshot: '',
    openDrawer: false,
    waitMs: 5000,
  };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--headless') opts.headless = true;
    else if (arg === '--open-drawer') opts.openDrawer = true;
    else if (arg === '--screenshot' && argv[i + 1]) opts.screenshot = argv[++i];
    else if (arg === '--url' && argv[i + 1]) opts.url = argv[++i];
    else if (arg === '--wait' && argv[i + 1]) opts.waitMs = Number(argv[++i]) || 5000;
  }
  return opts;
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  if (!fs.existsSync(BUNDLE_PATH)) {
    console.error(`[preview:ios] Missing ${BUNDLE_PATH}. Run "npm run build:userscript" first.`);
    process.exit(1);
  }

  const userscript = fs.readFileSync(BUNDLE_PATH, 'utf8');
  const iphone = devices['iPhone 15 Pro'];

  const browser = await webkit.launch({ headless: opts.headless });
  const context = await browser.newContext({
    ...iphone,
    colorScheme: 'dark',
    locale: 'en-US',
  });

  await context.addInitScript((code) => {
    if (!location.hostname.endsWith('janitorai.com')) return;
    const run = () => {
      try {
        // eslint-disable-next-line no-eval
        (0, eval)(code);
      } catch (err) {
        console.error('[preview:ios] userscript eval failed:', err);
      }
    };
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', run, { once: true });
    } else {
      run();
    }
  }, userscript);

  const page = await context.newPage();
  page.on('pageerror', (err) => console.error('[webkit:pageerror]', err.message));

  console.log(`[preview:ios] Opening ${opts.url} in WebKit (iPhone 15 Pro, headless=${opts.headless})...`);
  await page.goto(opts.url, { waitUntil: 'domcontentloaded', timeout: 30000 });
  await page.waitForTimeout(opts.waitMs);

  const info = await page.evaluate(() => ({
    url: location.href,
    title: document.title,
    jai: document.documentElement.dataset.lgJai || null,
    mobile: document.documentElement.dataset.lgMobile || null,
    ios: document.documentElement.dataset.lgIos || null,
    route: document.documentElement.dataset.lgRoute || null,
    hasDock: !!document.querySelector('.lg-dock-trigger'),
    cardCount: document.querySelectorAll('.pp-cc-wrapper').length,
  }));
  console.log('[preview:ios] Page state:', JSON.stringify(info));

  if (opts.openDrawer) {
    const trigger = page.locator('.lg-dock-trigger').first();
    if (await trigger.count()) {
      await trigger.click();
      await page.waitForSelector('.lg-settings-popover[data-state="open"]', { timeout: 5000 }).catch(() => {});
      await page.waitForTimeout(450);
    }
  }

  if (opts.screenshot) {
    const outPath = path.resolve(opts.screenshot);
    fs.mkdirSync(path.dirname(outPath), { recursive: true });
    await page.screenshot({ path: outPath });
    console.log(`[preview:ios] Saved screenshot -> ${outPath}`);
  }

  if (opts.headless) {
    await browser.close();
  } else {
    console.log('[preview:ios] Browser open for live Safari/WebKit debugging. Press Ctrl+C to exit.');
    await new Promise(() => {});
  }
}

main().catch((err) => {
  console.error('[preview:ios] Failed:', err);
  process.exit(1);
});
