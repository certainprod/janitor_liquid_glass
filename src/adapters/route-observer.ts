export type JanitorRoute = 'chat' | 'catalog' | 'profile' | 'other';

export function classifyRoute(pathname: string): JanitorRoute {
  const normalized = pathname.toLowerCase();
  if (normalized.startsWith('/chats/') || normalized === '/chats') {
    return 'chat';
  }
  if (normalized.startsWith('/profiles/') || normalized === '/profiles') {
    return 'profile';
  }
  if (normalized === '/' || normalized.startsWith('/characters') || normalized.startsWith('/search')) {
    return 'catalog';
  }
  return 'other';
}

/**
 * Content scripts run in an isolated world (Firefox Xray / Chrome isolated world):
 * the page's own SPA router calls the native `history.pushState`, never our wrapper.
 * The history patch only catches calls made from this script, so a cheap pathname
 * poll is the authoritative fallback for page-driven navigation.
 */
export const ROUTE_POLL_INTERVAL_MS = 500;

export function observeRouteChanges(
  onChange: (route: JanitorRoute, pathname: string) => void,
  win: Window = window,
  pollIntervalMs: number = ROUTE_POLL_INTERVAL_MS,
): () => void {
  let lastPath = win.location.pathname;

  const emitIfChanged = () => {
    const nextPath = win.location.pathname;
    if (nextPath !== lastPath) {
      lastPath = nextPath;
      onChange(classifyRoute(nextPath), nextPath);
    }
  };

  const originalPushState = win.history.pushState.bind(win.history);
  const originalReplaceState = win.history.replaceState.bind(win.history);

  win.history.pushState = function pushStateWrapper(
    ...args: Parameters<History['pushState']>
  ) {
    const result = originalPushState(...args);
    emitIfChanged();
    return result;
  };

  win.history.replaceState = function replaceStateWrapper(
    ...args: Parameters<History['replaceState']>
  ) {
    const result = originalReplaceState(...args);
    emitIfChanged();
    return result;
  };

  win.addEventListener('popstate', emitIfChanged);
  win.addEventListener('hashchange', emitIfChanged);
  const pollId = win.setInterval(emitIfChanged, pollIntervalMs);

  return () => {
    win.clearInterval(pollId);
    win.history.pushState = originalPushState;
    win.history.replaceState = originalReplaceState;
    win.removeEventListener('popstate', emitIfChanged);
    win.removeEventListener('hashchange', emitIfChanged);
  };
}
