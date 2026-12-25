/**
 * Mobile & iOS Safari environment detection.
 * Used to activate mobile CSS/safe-area rules, default to Lite glass mode
 * (avoiding WebKit WebGL2 context limits & Jetsam RAM spikes on DPR=3),
 * and keep TahoeSilkCanvas battery-friendly on phones.
 */

export interface MobileEnvInput {
  userAgent?: string;
  maxTouchPoints?: number;
  innerWidth?: number;
  matchMedia?: (query: string) => { matches: boolean };
}

function getEnv(input?: MobileEnvInput) {
  const nav = typeof navigator !== 'undefined' ? navigator : undefined;
  const win = typeof window !== 'undefined' ? window : undefined;
  return {
    ua: input?.userAgent ?? nav?.userAgent ?? '',
    maxTouchPoints: input?.maxTouchPoints ?? nav?.maxTouchPoints ?? 0,
    innerWidth: input?.innerWidth ?? win?.innerWidth ?? 1280,
    matchMedia:
      input?.matchMedia ??
      (win?.matchMedia ? (q: string) => win.matchMedia(q) : () => ({ matches: false })),
  };
}

/** True on iPhone, iPod, iPad (including iPadOS desktop-class Safari UA). */
export function isIOSSafari(input?: MobileEnvInput): boolean {
  const { ua, maxTouchPoints } = getEnv(input);
  if (/iPhone|iPad|iPod/i.test(ua)) return true;
  if (/Macintosh/i.test(ua) && maxTouchPoints > 1) return true;
  return false;
}

/** True on mobile phones/tablets or coarse-pointer touch viewports (<= 900px). */
export function isTouchMobile(input?: MobileEnvInput): boolean {
  const { ua, innerWidth, matchMedia } = getEnv(input);
  if (isIOSSafari(input)) return true;
  if (/Android|Mobile|IEMobile|Opera Mini/i.test(ua)) return true;
  if (matchMedia('(pointer: coarse)').matches && innerWidth <= 900) return true;
  return false;
}

/** True when viewport width is phone/compact tablet sized (<= 768px). */
export function isCompactViewport(input?: MobileEnvInput): boolean {
  const { innerWidth } = getEnv(input);
  return innerWidth <= 768;
}

/**
 * Keeps `data-lg-mobile` and `data-lg-ios` attributes in sync on `<html>`
 * so CSS can scope safe-area, touch-target, and bottom-sheet rules cleanly.
 */
export function installMobileEnvFlags(
  doc: Document = document,
  win: Window = window,
): () => void {
  const html = doc.documentElement;

  const sync = () => {
    const mobile = isTouchMobile() || isCompactViewport();
    const ios = isIOSSafari();
    if (mobile) html.setAttribute('data-lg-mobile', 'on');
    else html.removeAttribute('data-lg-mobile');

    if (ios) html.setAttribute('data-lg-ios', 'on');
    else html.removeAttribute('data-lg-ios');
  };

  sync();

  const onResize = () => sync();
  win.addEventListener('resize', onResize, { passive: true });
  win.addEventListener('orientationchange', onResize, { passive: true });

  return () => {
    win.removeEventListener('resize', onResize);
    win.removeEventListener('orientationchange', onResize);
    html.removeAttribute('data-lg-mobile');
    html.removeAttribute('data-lg-ios');
  };
}
