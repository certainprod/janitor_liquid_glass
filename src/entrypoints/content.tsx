import { defineContentScript } from 'wxt/sandbox';
import { mountJanitorLiquidGlass } from '@/shell/mount-shell';

export default defineContentScript({
  matches: ['https://janitorai.com/*', 'https://*.janitorai.com/*'],
  runAt: 'document_idle',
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
