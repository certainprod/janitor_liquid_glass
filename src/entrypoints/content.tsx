import { defineContentScript } from 'wxt/sandbox';
import { mountJanitorLiquidGlass } from '@/shell/mount-shell';

export default defineContentScript({
  matches: ['https://janitorai.com/*', 'https://*.janitorai.com/*'],
  // Use `document_end` instead of `document_idle` so hanging third-party scripts/images
  // (e.g. Turnstile or throttled CDN avatars) never block the Liquid Glass skin from mounting.
  runAt: 'document_end',
  main(ctx) {
    const cleanup = mountJanitorLiquidGlass({
      isInvalid: () => ctx.isInvalid,
    });

    // Fires on extension reload/update/disable (about:debugging "Reload"), so a dead
    // instance never leaves an orphaned overlay, poll timer or patched history behind.
    // No unload handler: it is redundant on navigation and would break bfcache restores.
    ctx.onInvalidated(cleanup);
  },
});
