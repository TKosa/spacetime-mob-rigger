export interface DebugHoverTooltipSettings {
  readonly showAssetInfo: boolean;
  readonly showTileInfo: boolean;
  readonly showEntityInfo: boolean;
  readonly showPortalInfo: boolean;
  readonly showActorHoverHitboxes: boolean;
}

const STORAGE_KEY = 'mmo.debug_hover_tooltips';
const DEFAULT_SETTINGS: DebugHoverTooltipSettings = {
  showAssetInfo: false,
  showTileInfo: false,
  showEntityInfo: false,
  showPortalInfo: false,
  showActorHoverHitboxes: false,
};

const listeners = new Set<(settings: DebugHoverTooltipSettings) => void>();

function normalizeSettings(value: Partial<DebugHoverTooltipSettings> | null | undefined): DebugHoverTooltipSettings {
  return {
    showAssetInfo: value?.showAssetInfo === true,
    showTileInfo: value?.showTileInfo === true,
    showEntityInfo: value?.showEntityInfo === true,
    showPortalInfo: value?.showPortalInfo === true,
    showActorHoverHitboxes: value?.showActorHoverHitboxes === true,
  };
}

function loadSettings(): DebugHoverTooltipSettings {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_SETTINGS };
    return normalizeSettings(JSON.parse(raw) as Partial<DebugHoverTooltipSettings>);
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

function saveSettings(settings: DebugHoverTooltipSettings): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // localStorage unavailable, e.g. private mode or tests.
  }
}

let cachedSettings: DebugHoverTooltipSettings | null = null;

export function getDebugHoverTooltipSettings(): DebugHoverTooltipSettings {
  if (!cachedSettings) {
    cachedSettings = loadSettings();
  }
  return { ...cachedSettings };
}

export function updateDebugHoverTooltipSettings(patch: Partial<DebugHoverTooltipSettings>): DebugHoverTooltipSettings {
  const next = normalizeSettings({ ...getDebugHoverTooltipSettings(), ...patch });
  cachedSettings = next;
  saveSettings(next);
  for (const listener of listeners) {
    listener({ ...next });
  }
  return { ...next };
}

export function subscribeDebugHoverTooltipSettings(
  listener: (settings: DebugHoverTooltipSettings) => void,
): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
