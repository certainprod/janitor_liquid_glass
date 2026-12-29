export type JanitorRoute =
  | 'chat'
  | 'character'
  | 'catalog'
  | 'my_chats'
  | 'my_characters'
  | 'my_personas'
  | 'create_character'
  | 'scripts'
  | 'profile'
  | 'settings'
  | 'media'
  | 'plus'
  | 'notifications'
  | 'analytics'
  | 'auth'
  | 'other';

export function isSiteSkinRoute(route: JanitorRoute): boolean {
  return route !== 'other';
}

const LOCALE_PREFIX_RE = /^\/[a-z]{2}(?:-[a-z]{2,4})?(?=\/|$)/;

function stripLocalePrefix(pathname: string): string {
  const stripped = pathname.replace(LOCALE_PREFIX_RE, '');
  return stripped || '/';
}

export function classifyRoute(pathname: string): JanitorRoute {
  const normalized = stripLocalePrefix(pathname.toLowerCase());
  if (normalized.startsWith('/chats/') || normalized === '/chats') {
    return 'chat';
  }
  if (normalized.startsWith('/my_chats')) {
    return 'my_chats';
  }
  if (normalized.startsWith('/my_characters')) {
    return 'my_characters';
  }
  if (normalized.startsWith('/my_personas')) {
    return 'my_personas';
  }
  if (
    normalized.startsWith('/create_character') ||
    normalized.startsWith('/edit_character') ||
    normalized.startsWith('/characters/new') ||
    normalized.startsWith('/characters/create')
  ) {
    return 'create_character';
  }
  if (normalized.startsWith('/scripts')) {
    return 'scripts';
  }
  if (
    normalized.startsWith('/profile-settings') ||
    normalized.startsWith('/billing')
  ) {
    return 'settings';
  }
  if (normalized.startsWith('/media-library')) {
    return 'media';
  }
  if (normalized.startsWith('/plus')) {
    return 'plus';
  }
  if (normalized.startsWith('/notifications')) {
    return 'notifications';
  }
  if (normalized.startsWith('/analytics')) {
    return 'analytics';
  }
  if (
    normalized === '/login' ||
    normalized.startsWith('/login/') ||
    normalized === '/register' ||
    normalized.startsWith('/register/') ||
    normalized === '/signup' ||
    normalized.startsWith('/signup/') ||
    normalized.startsWith('/forgot-password') ||
    normalized.startsWith('/reset-password')
  ) {
    return 'auth';
  }
  if (normalized.startsWith('/profiles/') || normalized === '/profiles') {
    return 'profile';
  }
  if (
    normalized.startsWith('/characters/') &&
    normalized.length > '/characters/'.length
  ) {
    return 'character';
  }
  if (
    normalized === '/' ||
    normalized === '/characters' ||
    normalized.startsWith('/search') ||
    normalized.startsWith('/discover') ||
    normalized.startsWith('/for-you') ||
    normalized.startsWith('/foru')
  ) {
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
