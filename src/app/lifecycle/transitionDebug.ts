declare global {
  interface Window {
    __MMO_DEBUG_TRANSITIONS__?: boolean;
  }
}

export function isTransitionDebugEnabled(): boolean {
  try {
    if (typeof window === 'undefined') {
      return false;
    }
    if (window.__MMO_DEBUG_TRANSITIONS__ === true) {
      return true;
    }
    return window.localStorage?.getItem('mmo.debug.transitions') === '1';
  } catch {
    return false;
  }
}

export function logTransitionDebug(scope: string, message: string, payload?: unknown): void {
  if (!isTransitionDebugEnabled()) {
    return;
  }
  if (payload === undefined) {
    console.debug(`[transition:${scope}] ${message}`);
    return;
  }
  console.debug(`[transition:${scope}] ${message}`, payload);
}
