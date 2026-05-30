export interface DevelopmentModeSettings {
  readonly devMode: boolean;
}

const STORAGE_KEY = 'mmo.development_mode';
const DEFAULT_SETTINGS: DevelopmentModeSettings = {
  devMode: import.meta.env.DEV === true,
};

const listeners = new Set<(settings: DevelopmentModeSettings) => void>();
let cachedSettings: DevelopmentModeSettings | null = null;
let assetCacheBustToken = String(Date.now());

function normalizeSettings(value: Partial<DevelopmentModeSettings> | null | undefined): DevelopmentModeSettings {
  return {
    devMode: typeof value?.devMode === 'boolean' ? value.devMode : DEFAULT_SETTINGS.devMode,
  };
}

function loadSettings(): DevelopmentModeSettings {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_SETTINGS };
    return normalizeSettings(JSON.parse(raw) as Partial<DevelopmentModeSettings>);
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

function saveSettings(settings: DevelopmentModeSettings): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // localStorage unavailable, e.g. private mode or tests.
  }
}

export function getDevelopmentModeSettings(): DevelopmentModeSettings {
  if (!cachedSettings) {
    cachedSettings = loadSettings();
  }
  return { ...cachedSettings };
}

export function isDevelopmentModeEnabled(): boolean {
  return getDevelopmentModeSettings().devMode;
}

export function updateDevelopmentModeSettings(
  patch: Partial<DevelopmentModeSettings>,
): DevelopmentModeSettings {
  const previous = getDevelopmentModeSettings();
  const next = normalizeSettings({ ...previous, ...patch });
  cachedSettings = next;
  saveSettings(next);

  if (previous.devMode !== next.devMode) {
    assetCacheBustToken = String(Date.now());
  }

  for (const listener of listeners) {
    listener({ ...next });
  }
  return { ...next };
}

export function subscribeDevelopmentModeSettings(
  listener: (settings: DevelopmentModeSettings) => void,
): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getAssetImageUrl(imagePath: string): string {
  if (!isDevelopmentModeEnabled()) {
    return imagePath;
  }
  const separator = imagePath.includes('?') ? '&' : '?';
  return `${imagePath}${separator}devNoCache=${assetCacheBustToken}`;
}
