import { getAvailableLanguages, setLanguage, t } from '../../i18n';

const SETTINGS_STORAGE_KEY = 'mmo.settings';
export type RendererMode = '2d' | '3d-perspective' | '3d-orthographic';

interface BootstrapSettings {
  language: string;
  renderer: RendererMode;
  cacheAnimationFrames: boolean;
}

const DEFAULT_BOOTSTRAP_SETTINGS: BootstrapSettings = {
  language: 'en',
  renderer: '2d',
  cacheAnimationFrames: true,
};

let bootstrapSettings: BootstrapSettings | null = null;
let bootstrapSettingsScope: string | null = null;

export interface BootstrapDomRefs {
  stage: HTMLDivElement;
  hud: HTMLSpanElement | null;
  overlay: HTMLDivElement;
  unpauseButton: HTMLButtonElement;
  logoffButton: HTMLButtonElement;
  keyBindingsButton: HTMLButtonElement | null;
  inventoryOverlay: HTMLDivElement;
  inventoryGrid: HTMLDivElement;
  inventoryClose: HTMLButtonElement;
  codexOverlay: HTMLDivElement;
  codexClose: HTMLButtonElement;
  debugOverlay: HTMLDivElement;
  debugClose: HTMLButtonElement;
  itemBarSlots: HTMLDivElement;
  skillBarSlots: HTMLDivElement;
  statusBarRoot: HTMLDivElement | null;
  statusEffectsRoot: HTMLDivElement | null;
  languageSelect: HTMLSelectElement | null;
  rendererSelect: HTMLSelectElement | null;
  rendererRow: HTMLDivElement | null;
  cacheFramesCheckbox: HTMLInputElement | null;
}

function getSettingsStorageKey(): string {
  return bootstrapSettingsScope
    ? `${SETTINGS_STORAGE_KEY}.${bootstrapSettingsScope}`
    : SETTINGS_STORAGE_KEY;
}

function loadSettings(): BootstrapSettings {
  try {
    const raw = localStorage.getItem(getSettingsStorageKey());
    if (!raw) return { ...DEFAULT_BOOTSTRAP_SETTINGS };
    const parsed = JSON.parse(raw) as {
      language?: string;
      renderer?: string;
      cacheAnimationFrames?: boolean;
    };
    return {
      language: parsed.language ?? DEFAULT_BOOTSTRAP_SETTINGS.language,
      renderer: '2d',
      cacheAnimationFrames: parsed.cacheAnimationFrames ?? DEFAULT_BOOTSTRAP_SETTINGS.cacheAnimationFrames,
    };
  } catch {
    return { ...DEFAULT_BOOTSTRAP_SETTINGS };
  }
}

function saveSettings(settings: BootstrapSettings): void {
  localStorage.setItem(getSettingsStorageKey(), JSON.stringify(settings));
}

function getCachedSettings(): BootstrapSettings {
  if (!bootstrapSettings) {
    bootstrapSettings = loadSettings();
  }
  return bootstrapSettings;
}

function updateCachedSettings(patch: Partial<BootstrapSettings>): BootstrapSettings {
  const next = { ...getCachedSettings(), ...patch };
  bootstrapSettings = next;
  saveSettings(next);
  return next;
}

function applyStaticI18n(): void {
  document.title = t('app.title');

  document.querySelectorAll<HTMLElement>('[data-i18n]').forEach((el) => {
    const key = el.dataset.i18n;
    if (!key) return;
    el.textContent = t(key);
  });

  document.querySelectorAll<HTMLElement>('[data-i18n-attr]').forEach((el) => {
    const spec = el.dataset.i18nAttr;
    if (!spec) return;
    const pairs = spec.split(';').map((entry) => entry.trim()).filter(Boolean);
    for (const pair of pairs) {
      const [attr, key] = pair.split(':').map((part) => part.trim());
      if (!attr || !key) continue;
      el.setAttribute(attr, t(key));
    }
  });
}

export function setupLocalization(languageSelect: HTMLSelectElement | null): void {
  const settings = getCachedSettings();
  setLanguage(settings.language);
  applyStaticI18n();

  if (!languageSelect) {
    return;
  }

  const languages = getAvailableLanguages();
  languageSelect.innerHTML = '';
  languages.forEach(({ code, label }) => {
    const option = document.createElement('option');
    option.value = code;
    option.textContent = label;
    languageSelect.appendChild(option);
  });
  languageSelect.value = settings.language;
  languageSelect.addEventListener('change', () => {
    updateCachedSettings({ language: languageSelect.value });
  });
}

export function setBootstrapSettingsScope(scope: string | null): void {
  const normalizedScope = scope && scope.trim().length > 0 ? scope.trim() : null;
  if (bootstrapSettingsScope === normalizedScope) {
    return;
  }
  bootstrapSettingsScope = normalizedScope;
  bootstrapSettings = null;
}

export function setupRendererSelection(rendererSelect: HTMLSelectElement | null): void {
  const settings = getCachedSettings();
  if (!rendererSelect) {
    return;
  }

  rendererSelect.innerHTML = '';
  const options: Array<{ value: RendererMode; label: string }> = [
    { value: '2d', label: t('settings.renderers.2d') },
  ];
  for (const entry of options) {
    const option = document.createElement('option');
    option.value = entry.value;
    option.textContent = entry.label;
    rendererSelect.appendChild(option);
  }
  rendererSelect.value = '2d';
  updateCachedSettings({ renderer: '2d' });
}

export function setupCacheAnimationFramesToggle(
  checkbox: HTMLInputElement | null,
  onChange: (enabled: boolean) => void,
): void {
  const settings = getCachedSettings();
  onChange(settings.cacheAnimationFrames);
  if (!checkbox) return;
  checkbox.checked = settings.cacheAnimationFrames;
  checkbox.addEventListener('change', () => {
    const enabled = checkbox.checked;
    updateCachedSettings({ cacheAnimationFrames: enabled });
    onChange(enabled);
  });
}

export function setRendererSelectionVisibility(
  rendererRow: HTMLDivElement | null,
  rendererSelect: HTMLSelectElement | null,
  visible: boolean,
): void {
  if (rendererRow) {
    rendererRow.hidden = !visible;
  }
  if (rendererSelect) {
    rendererSelect.disabled = !visible;
  }
}

export function getBootstrapSettings(): BootstrapSettings {
  return { ...getCachedSettings() };
}

export function persistRendererSetting(renderer: RendererMode): void {
  if (renderer !== '2d') return;
  updateCachedSettings({ renderer: '2d' });
}

export function queryBootstrapDom(): BootstrapDomRefs {
  const stage = document.querySelector<HTMLDivElement>('#pixi-stage');
  const hud = document.querySelector<HTMLSpanElement>('#tick-status');
  const overlay = document.querySelector<HTMLDivElement>('#pause-overlay');
  const unpauseButton = document.querySelector<HTMLButtonElement>('#pause-unpause');
  const logoffButton = document.querySelector<HTMLButtonElement>('#pause-logoff');
  const keyBindingsButton = document.querySelector<HTMLButtonElement>('#pause-keybindings');
  const inventoryOverlay = document.querySelector<HTMLDivElement>('#inventory-overlay');
  const inventoryGrid = document.querySelector<HTMLDivElement>('#inventory-grid');
  const inventoryClose = document.querySelector<HTMLButtonElement>('#inventory-close');
  const codexOverlay = document.querySelector<HTMLDivElement>('#codex-overlay');
  const codexClose = document.querySelector<HTMLButtonElement>('#codex-close');
  const debugOverlay = document.querySelector<HTMLDivElement>('#debug-overlay');
  const debugClose = document.querySelector<HTMLButtonElement>('#debug-close');
  const itemBarSlots = document.querySelector<HTMLDivElement>('#item-bar-slots');
  const skillBarSlots = document.querySelector<HTMLDivElement>('#skill-bar-slots');
  const statusBarRoot = document.querySelector<HTMLDivElement>('#status-bar-container');
  const statusEffectsRoot = document.querySelector<HTMLDivElement>('#status-effects-container');
  const languageSelect = document.querySelector<HTMLSelectElement>('#settings-language');
  const rendererSelect = document.querySelector<HTMLSelectElement>('#settings-renderer');
  const rendererRow = document.querySelector<HTMLDivElement>('#settings-renderer-row');
  const cacheFramesCheckbox = document.querySelector<HTMLInputElement>('#settings-cache-frames');

  if (
    !stage
    || !overlay
    || !unpauseButton
    || !logoffButton
    || !inventoryOverlay
    || !inventoryGrid
    || !inventoryClose
    || !codexOverlay
    || !codexClose
    || !debugOverlay
    || !debugClose
    || !itemBarSlots
  ) {
    throw new Error('Missing required DOM elements');
  }

  if (!skillBarSlots) {
    throw new Error('Missing bar slots');
  }

  document.getElementById('game-root')?.addEventListener('contextmenu', (event) => {
    event.preventDefault();
  });

  return {
    stage,
    hud,
    overlay,
    unpauseButton,
    logoffButton,
    keyBindingsButton,
    inventoryOverlay,
    inventoryGrid,
    inventoryClose,
    codexOverlay,
    codexClose,
    debugOverlay,
    debugClose,
    itemBarSlots,
    skillBarSlots,
    statusBarRoot,
    statusEffectsRoot,
    languageSelect,
    rendererSelect,
    rendererRow,
    cacheFramesCheckbox,
  };
}
