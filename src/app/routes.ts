export type AppRoute = 'play' | 'community';

export type AppRoots = {
  gameRoot: HTMLElement;
  communityRoot: HTMLElement;
};

export type CommunityPageMode = 'thread-list' | 'thread-detail' | 'new-thread';

export type CommunityRoute = {
  page: CommunityPageMode;
  threadId?: number;
};

const normalizePath = (path: string): string => path.replace(/\/+$/, '').toLowerCase();

const appBasePath = (): string => {
  const rawBase = import.meta.env.BASE_URL || '/';
  const normalized = `/${rawBase.replace(/^\/+|\/+$/g, '')}`.replace(/\/+$/, '');
  return normalized === '/' ? '' : normalized;
};

const stripAppBasePath = (pathname: string): string => {
  const base = appBasePath();
  if (!base) {
    return pathname;
  }
  return pathname === base ? '/' : pathname.startsWith(`${base}/`) ? pathname.slice(base.length) : pathname;
};

export const appPath = (path: string): string => {
  const normalized = path.startsWith('/') ? path : `/${path}`;
  return `${appBasePath()}${normalized}` || '/';
};

export const communityPath = (suffix = ''): string => {
  const normalizedSuffix = suffix.length === 0 ? '' : suffix.startsWith('/') ? suffix : `/${suffix}`;
  return appPath(`/community${normalizedSuffix}`);
};

export function isCommunityPath(pathname = window.location.pathname): boolean {
  const path = normalizePath(stripAppBasePath(pathname));
  return (
    path === '/community' ||
    path === '/community/new-thread' ||
    /^\/community\/thread\/\d+$/.test(path)
  );
}

export function getAppRoute(pathname = window.location.pathname): AppRoute {
  return isCommunityPath(pathname) ? 'community' : 'play';
}

export function parseCommunityRoute(pathname = window.location.pathname): CommunityRoute {
  const path = normalizePath(stripAppBasePath(pathname));
  const threadMatch = path.match(/\/community\/thread\/(\d+)$/);

  if (path === '/community/new-thread') {
    return { page: 'new-thread' };
  }

  if (threadMatch) {
    return { page: 'thread-detail', threadId: Number(threadMatch[1]) };
  }

  return { page: 'thread-list' };
}

export function normalizeCommunityLocation(): void {
  if (!isCommunityPath()) {
    window.history.replaceState({}, '', communityPath());
  }
}

export function ensureAppRoots(route: AppRoute): AppRoots {
  const gameRoot = document.querySelector<HTMLElement>('#game-root');
  const communityRoot = document.querySelector<HTMLElement>('#community-root');
  const siteNav = document.querySelector<HTMLElement>('#site-nav');
  if (!gameRoot || !communityRoot) {
    throw new Error('Missing app root containers');
  }

  if (route === 'play') {
    if (siteNav) {
      siteNav.hidden = true;
    }
    gameRoot.hidden = false;
    communityRoot.hidden = true;
    communityRoot.innerHTML = '';
    return { gameRoot, communityRoot };
  }

  if (siteNav) {
    siteNav.hidden = false;
  }
  document.querySelector<HTMLAnchorElement>('#site-nav-links a[href="/"]')?.setAttribute('href', appPath('/'));
  document
    .querySelector<HTMLAnchorElement>('#site-nav-links a[href="/community"]')
    ?.setAttribute('href', communityPath());
  gameRoot.hidden = true;
  communityRoot.hidden = false;
  return { gameRoot, communityRoot };
}

export function getSiteAuthButton(): HTMLButtonElement | null {
  return document.querySelector<HTMLButtonElement>('#site-auth-button');
}

function getSiteAuthLabel(): HTMLSpanElement | null {
  return document.querySelector<HTMLSpanElement>('#site-auth-label');
}

export function setSiteAuthButtonState(isAuthenticated: boolean, displayName?: string): void {
  const button = getSiteAuthButton();
  if (!button) {
    return;
  }
  const label = getSiteAuthLabel();
  button.textContent = isAuthenticated ? 'Logout' : 'Login';
  if (label) {
    label.hidden = !isAuthenticated;
    label.textContent = isAuthenticated ? `Signed in as ${displayName || 'player'}` : '';
  }
}
