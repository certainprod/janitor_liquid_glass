import { mountJanitorLiquidGlass } from '@/shell/mount-shell';

declare global {
  interface Window {
    __lgJaiCleanup?: () => void;
  }
}

function bootstrap() {
  window.__lgJaiCleanup?.();
  window.__lgJaiCleanup = mountJanitorLiquidGlass({
    showFloatingDock: true,
  });
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', bootstrap, { once: true });
} else {
  bootstrap();
}
