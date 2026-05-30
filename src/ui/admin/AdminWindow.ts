import { t } from '../../i18n';
import { createWindowFrame, windowId } from '../windowing';
import { getAllVisualAssetDefinitions, getVisualAssetDefinition, replaceRuntimeVisualAssets } from '../../visualAssets/catalog';
import { createAdminInput, createSectionLabel, stopEditingEventPropagation } from './adminUtilities/common';
import { renderAdminConsoleTab } from './adminUtilities/renderAdminConsoleTab';
import { renderCollisionEditor } from './adminUtilities/renderCollisionEditor';
import { renderPathEditor } from './adminUtilities/renderPathEditor';
import { renderAssetEditor, loadAssetEditorSplitRatio } from './adminUtilities/renderObjectEditor';
import { renderPortalEditor } from './adminUtilities/renderPortalEditor';
import { renderSpawningAdmin } from './adminUtilities/renderSpawningAdmin';
import { biomeBrushLabel, renderTerrainEditor } from './adminUtilities/renderTerrainEditor';
import { appendNoResultsMessage, createEditorActionRow, createTileEditorSubtabBar, matchesTileEditorSearch, terrainBrushLabel } from './adminUtilities/tileEditorCommon';
import { fileToLocalVisualAsset, findExistingObjectForUpload, isLocalVisualAssetId, loadLocalVisualAssets, saveLocalVisualAssets, summarizeObjectUpload } from './localVisualAssets';
import type {
  AdminTab,
  AdminSpawningSubTab,
  AdminTileEditorTab,
  AdminToolSelection,
  AdminWindowHandle,
  AdminWindowOptions,
} from './types';
import { ADMIN_TOOL_SELECTED_EXTERNALLY_EVENT } from './types';

const TABS: AdminTab[] = ['map-editor', 'spawning', 'console'];
const TAB_LABELS: Record<AdminTab, string> = {
  'map-editor': 'Map Editor',
  spawning: 'Spawning',
  console: 'Admin Console',
};
const ADMIN_UI_STATE_KEY = 'mmo.admin_ui_state';

interface AdminUiState {
  topTab?: AdminTab;
  mapEditorTab?: AdminTileEditorTab;
  spawningTab?: AdminSpawningSubTab;
}

function loadAdminUiState(): AdminUiState {
  try {
    const raw = window.localStorage.getItem(ADMIN_UI_STATE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as AdminUiState;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function saveAdminUiState(patch: Partial<AdminUiState>): void {
  try {
    const next = { ...loadAdminUiState(), ...patch };
    window.localStorage.setItem(ADMIN_UI_STATE_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage failures.
  }
}

export function createAdminWindow(options: AdminWindowOptions): AdminWindowHandle {
  const {
    player,
    getIsSuperAdmin,
    onToolSelect,
    eventHub,
    onWipeAndReloadMaps,
    onUploadMapJson,
    onSaveFrontendMapAsset,
    onSetMapDefaultBiome,
    loadSpawnZones,
    loadSpawnRules,
    loadSpawnRuleBindings,
    loadMapGroups,
    loadMobCatalog,
    createNamedSpawnZone,
    updateSpawnZone,
    deleteSpawnZone,
    createSpawnRule,
    createNamedSpawnRule,
    updateSpawnRule,
    deleteSpawnRule,
    createSpawnRuleBinding,
    deleteSpawnRuleBinding,
    createMapGroup,
    deleteMapGroup,
    addMapToGroup,
    removeMapFromGroup,
    exportMapGroupsJson,
    loadMapCatalog,
    createMap,
    deleteMap,
    setMapPvpEnabled,
    moveToMap,
    getCurrentMapId,
    getCurrentMapGridShape,
    getCurrentMapSize,
    scanPlayersOnMap,
    disconnectPlayerSession,
    bringPlayerHere,
    loadEventListeners,
    loadEventListenerAudit,
    cleanupEventListeners,
    rebuildObjectEventListeners,
    setEventListenerEnabled,
  } = options;

  let isOpen = false;
  let activeTab: AdminTab = 'map-editor';
  let activeTileEditorTab: AdminTileEditorTab = 'collision';
  let activeSpawningTab: AdminSpawningSubTab = 'zones';
  let activeConsoleTab: 'maps' | 'players' | 'listeners' = 'maps';
  let selectedTool: AdminToolSelection | null = null;
  let playerQuery = '';
  let searchStatus: string | null = null;
  let isSearching = false;
  let isDisconnecting = false;
  let isBringing = false;
  let isReloadingMaps = false;
  let isSavingFrontendMapAsset = false;
  let isUploadingMapJson = false;
  let isSettingDefaultBiome = false;
  let tileEditorStatus = 'No admin brush selected.';
  let mapCatalog: import('../../spacetime/SpaceTimeClient').AdminMapSummary[] = [];
  let isLoadingMapCatalog = false;
  let mapCatalogStatus = '';
  let isLoadingEventListeners = false;
  let eventListenerStatus = '';
  let eventListeners: import('./types').AdminEventListenerRecord[] = [];
  let eventListenerAudit: import('./types').AdminEventListenerAuditRecord[] = [];
  let createMapId = '';
  let createMapName = '';
  let createMapWidth = '8';
  let createMapHeight = '8';
  let createMapGridType: import('./types').AdminGridShape = 'hex';
  let selectedMapId = '';
  let pvpEnabled = false;
  let isSettingMapPvp = false;
  let portalDestMapId = '';
  let portalDestX = '0';
  let portalDestY = '0';
  let portalAutoMode = false;
  let portalHiddenMode = false;
  let spawnZones: import('../../spacetime/SpaceTimeClient').AdminSpawnZoneRecord[] = [];
  let spawnRules: import('../../spacetime/SpaceTimeClient').AdminSpawnRuleRecord[] = [];
  let spawnRuleBindings: import('../../spacetime/SpaceTimeClient').AdminSpawnRuleBindingRecord[] = [];
  let spawnMobCatalog: import('../../spacetime/SpaceTimeClient').MobCatalogEntry[] = [];
  let isLoadingSpawnConfig = false;
  let isLoadingSpawnMobCatalog = false;
  let spawnZoneStatus = '';
  let spawnZoneCreateType: import('./types').AdminSpawnZoneCreateType = 'rect';
  let spawnZoneCreateName = '';
  let spawnZoneCreateMinX = '';
  let spawnZoneCreateMinY = '';
  let spawnZoneCreateMaxX = '';
  let spawnZoneCreateMaxY = '';
  let spawnKind: import('./types').AdminSpawnKind = 'mob';
  let spawnZoneId = '';
  let spawnZoneName = '';
  let spawnZoneMinX = '0';
  let spawnZoneMinY = '0';
  let spawnZoneMaxX = '0';
  let spawnZoneMaxY = '0';
  let spawnRuleId = '';
  let spawnRuleName = '';
  let spawnRuleZoneId: string | null = null;
  let spawnRuleEnabled = true;
  let spawnIntervalTicks = '60';
  let spawnChancePerMille = '1000';
  let spawnMaxAlive = '6';
  let spawnMobEntityType = 'goblin';
  let spawnMobCount = '1';
  let spawnMobLeashMode = 'return_when_outside';
  let spawnForageAssetId = 'object.bush';
  let spawnForageDespawnTicks = '600';
  let spawnForageDropTable = '[\n  { "itemId": "gold_coin", "weight": 100, "minQuantity": 1, "maxQuantity": 3 }\n]';
  let spawnMapGroups: import('../../spacetime/SpaceTimeClient').AdminMapGroupRecord[] = [];
  let selectedMapGroupId = '';
  let mapGroupCreateId = '';
  let mapGroupCreateName = '';
  let mapGroupAddMapId = '';
  let activePathAtlasId: import('../../terrain/pathArtStyles').PathTileAtlasId = 'dirt';
  let tileEditorSearchInput = '';
  let tileEditorSearchQuery = '';
  let tileEditorSearchTimeoutId: number | null = null;
  let tileEditorSearchField: HTMLInputElement | null = null;
  let assetEditorSplitRatio = loadAssetEditorSplitRatio();
  const assetEditorDragCleanupRef: { current: (() => void) | null } = { current: null };
  let localVisualAssets = loadLocalVisualAssets();
  replaceRuntimeVisualAssets(localVisualAssets);

  const applyExternalToolSelection = (tool: AdminToolSelection | null): void => {
    selectedTool = tool;
    if (
      tool
      && (tool.kind === 'path-tile-autotile' || tool.kind === 'path-tile-place' || tool.kind === 'path-tile-erase')
    ) {
      activePathAtlasId = tool.atlasId;
    }
    updateTileEditorStatusForTool(tool);
    if (isOpen) {
      render();
    }
  };

  const handleExternalToolSelection = (tool: AdminToolSelection | null): void => {
    applyExternalToolSelection(tool);
  };

  const handleSpawnZonesChanged = (): void => {
    if (selectedTool?.kind === 'spawn-zone-place') {
      setSelectedTool(null);
    }
    if (activeTab === 'spawning') {
      void refreshSpawnConfig();
    }
  };

  const handleSpawnZoneBoundsSelected = (event: {
    startX: number;
    startY: number;
    endX: number;
    endY: number;
  }): void => {
    const size = getCurrentMapSize();
    const minX = Math.min(event.startX, event.endX);
    const minY = Math.min(event.startY, event.endY);
    const maxX = Math.max(event.startX, event.endX);
    const maxY = Math.max(event.startY, event.endY);
    if (minX < 0 || minY < 0 || maxX >= size.width || maxY >= size.height) {
      tileEditorStatus = 'Spawn zone bounds must stay inside the current map.';
    } else {
      spawnZoneCreateMinX = String(minX);
      spawnZoneCreateMinY = String(minY);
      spawnZoneCreateMaxX = String(maxX);
      spawnZoneCreateMaxY = String(maxY);
      tileEditorStatus = `Selected spawn zone: anchor (${minX}, ${minY}), width ${maxX - minX + 1}, height ${maxY - minY + 1}.`;
    }
    setSelectedTool(null);
    if (isOpen) {
      render();
    }
  };

  eventHub?.on(ADMIN_TOOL_SELECTED_EXTERNALLY_EVENT, handleExternalToolSelection);
  eventHub?.on('admin:spawnZonesChanged', handleSpawnZonesChanged);
  eventHub?.on('admin:spawnZoneBoundsSelected', handleSpawnZoneBoundsSelected);

  const initialSize = {
    width: Math.max(360, Math.round(window.innerWidth * 0.32)),
    height: Math.max(420, Math.round(window.innerHeight * 0.58)),
  };
  const initialPosition = {
    x: Math.max(24, Math.round(window.innerWidth - initialSize.width - 32)),
    y: 72,
  };

  const container = document.createElement('div');
  container.className = 'window-container admin-window';
  Object.assign(container.style, {
    position: 'fixed',
    flexDirection: 'column',
    left: `${initialPosition.x}px`,
    top: `${initialPosition.y}px`,
    width: `${initialSize.width}px`,
    height: `${initialSize.height}px`,
    minHeight: '0',
    overflow: 'hidden',
    display: 'none',
  });

  const header = document.createElement('div');
  header.className = 'window-header';

  const headerTitle = document.createElement('div');
  headerTitle.className = 'window-header-title';
  headerTitle.textContent = t('admin.headerTitle');

  const resizeHandle = document.createElement('div');
  resizeHandle.className = 'window-resize-handle';
  resizeHandle.innerHTML = '<svg width="10" height="10" viewBox="0 0 10 10" style="pointer-events: none;"><path d="M0 0 L10 0 L10 10 Z" fill="#9ca3af" /></svg>';

  const closeBtn = document.createElement('button');
  closeBtn.type = 'button';
  closeBtn.textContent = '×';
  Object.assign(closeBtn.style, {
    marginLeft: 'auto',
    backgroundColor: 'transparent',
    border: 'none',
    color: '#9ca3af',
    fontSize: '1.5rem',
    cursor: 'pointer',
    lineHeight: '1',
    zIndex: '20',
  });
  closeBtn.addEventListener('click', (event) => {
    event.stopPropagation();
    hide();
  });

  header.appendChild(headerTitle);
  header.appendChild(resizeHandle);
  header.appendChild(closeBtn);

  const topTabBar = document.createElement('div');
  topTabBar.className = 'chat-box-tabs';
  Object.assign(topTabBar.style, {
    display: 'flex',
    flex: '0 0 auto',
    background: 'rgba(0, 0, 0, 0.2)',
    borderBottom: '1px solid #2a3142',
  });

  const tabButtons = new Map<AdminTab, HTMLButtonElement>();
  TABS.forEach((tab) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = TAB_LABELS[tab];
    Object.assign(button.style, {
      flex: '1',
      padding: '10px 12px',
      border: 'none',
      borderBottom: '2px solid transparent',
      background: 'transparent',
      color: '#cbd5e1',
      cursor: 'pointer',
      fontWeight: '600',
    });
    button.addEventListener('click', () => setActiveTab(tab));
    tabButtons.set(tab, button);
    topTabBar.appendChild(button);
  });

  const content = document.createElement('div');
  content.className = 'window-content';
  Object.assign(content.style, {
    display: 'flex',
    flexDirection: 'column',
    gap: '14px',
    flex: '1 1 auto',
    minHeight: '0',
    overflowY: 'auto',
  });

  container.appendChild(header);
  container.appendChild(topTabBar);
  container.appendChild(content);
  stopEditingEventPropagation(container);
  document.body.appendChild(container);

  const windowFrame = createWindowFrame({
    windowId: windowId('admin-window', 'main'),
    container,
    header,
    resizeHandle,
    closeButton: closeBtn,
    minWidth: 320,
    minHeight: 300,
    initialPosition,
    initialSize,
  });

  const restoredTab = windowFrame.getActiveTab();
  const persistedUi = loadAdminUiState();
  if (TABS.includes(restoredTab as AdminTab)) {
    activeTab = restoredTab as AdminTab;
  } else if (persistedUi.topTab && TABS.includes(persistedUi.topTab)) {
    activeTab = persistedUi.topTab;
    windowFrame.setActiveTab(activeTab);
  } else {
    windowFrame.setActiveTab(activeTab);
  }
  if (persistedUi.mapEditorTab) {
    activeTileEditorTab = persistedUi.mapEditorTab;
  }
  if (persistedUi.spawningTab) {
    activeSpawningTab = persistedUi.spawningTab;
  }
  if (activeTab === 'spawning') {
    void ensureSpawnConfigLoaded();
    void ensureSpawnMobCatalogLoaded();
  }

  if (windowFrame.getWindowState() === 'open') {
    isOpen = true;
    container.style.display = 'flex';
  }

  updateTabStyles();
  render();
  if (activeTab === 'console') {
    void ensureConsoleMapCatalogLoaded();
  }

  function show(): void {
    if (isOpen) return;
    isOpen = true;
    container.style.display = 'flex';
    windowFrame.setWindowState('open');
    render();
    if (activeTab === 'console') {
      void ensureConsoleMapCatalogLoaded();
    }
  }

  function hide(): void {
    if (!isOpen) return;
    isOpen = false;
    container.style.display = 'none';
    windowFrame.setWindowState('closed');
  }

  function setTileEditorSearchInput(value: string): void {
    tileEditorSearchInput = value;
    if (tileEditorSearchTimeoutId !== null) {
      window.clearTimeout(tileEditorSearchTimeoutId);
    }
    tileEditorSearchTimeoutId = window.setTimeout(() => {
      tileEditorSearchQuery = tileEditorSearchInput;
      tileEditorSearchTimeoutId = null;
      if (isOpen && activeTab === 'map-editor') {
        render();
      }
    }, 300);
  }

  function setActiveTab(tab: AdminTab): void {
    activeTab = tab;
    windowFrame.setActiveTab(tab);
    saveAdminUiState({ topTab: tab });
    updateTabStyles();
    if (tab === 'console') {
      void ensureConsoleMapCatalogLoaded();
    }
    if (tab === 'spawning') {
      void ensureSpawnConfigLoaded();
      void ensureSpawnMobCatalogLoaded();
    }
    if (isOpen) {
      render();
    }
  }

  function setActiveTileEditorTab(tab: AdminTileEditorTab): void {
    activeTileEditorTab = tab;
    saveAdminUiState({ mapEditorTab: tab });
    if (tab === 'portals' && mapCatalog.length === 0 && !isLoadingMapCatalog) {
      void refreshMapCatalog();
    }
    if (isOpen) {
      render();
    }
  }

  function setActiveSpawningTab(tab: AdminSpawningSubTab): void {
    activeSpawningTab = tab;
    saveAdminUiState({ spawningTab: tab });
    if (isOpen) {
      render();
    }
  }

  function setSelectedTool(tool: AdminToolSelection | null): void {
    applyExternalToolSelection(tool);
    onToolSelect(tool);
  }

  function updateTabStyles(): void {
    tabButtons.forEach((button, tab) => {
      const selected = tab === activeTab;
      button.style.color = selected ? '#f8fafc' : '#cbd5e1';
      button.style.borderBottomColor = selected ? '#38bdf8' : 'transparent';
      button.style.background = selected ? 'rgba(56, 189, 248, 0.12)' : 'transparent';
    });
  }

  function render(): void {
    const restoreScrollTop = content.scrollTop;
    const restoreSearchFocus = document.activeElement === tileEditorSearchField;
    const restoreSearchSelectionStart = restoreSearchFocus ? tileEditorSearchField?.selectionStart ?? null : null;
    const restoreSearchSelectionEnd = restoreSearchFocus ? tileEditorSearchField?.selectionEnd ?? null : null;

    tileEditorSearchField = null;
    content.innerHTML = '';
    if (activeTab === 'map-editor') {
      renderTileEditorTab();
      const lastSection = content.lastElementChild;
      if (lastSection instanceof HTMLElement) {
        lastSection.style.flex = '1';
      }
      if (restoreSearchFocus && tileEditorSearchField) {
        tileEditorSearchField.focus();
        if (restoreSearchSelectionStart !== null || restoreSearchSelectionEnd !== null) {
          tileEditorSearchField.setSelectionRange(
            restoreSearchSelectionStart ?? tileEditorSearchField.value.length,
            restoreSearchSelectionEnd ?? restoreSearchSelectionStart ?? tileEditorSearchField.value.length,
          );
        }
      }
      content.scrollTop = restoreScrollTop;
      return;
    }
    if (activeTab === 'spawning') {
      renderSpawningAdmin(
        content,
        {
          currentMapId: getCurrentMapId(),
          selectedTool,
          subTab: activeSpawningTab,
          spawnZones,
          spawnRules,
          spawnRuleBindings,
          isLoadingSpawnConfig,
          spawnZoneStatus,
          spawnZoneCreateType,
          spawnZoneCreateName,
          spawnZoneCreateMinX,
          spawnZoneCreateMinY,
          spawnZoneCreateMaxX,
          spawnZoneCreateMaxY,
          spawnZoneId,
          spawnZoneName,
          spawnZoneMinX,
          spawnZoneMinY,
          spawnZoneMaxX,
          spawnZoneMaxY,
          spawnRuleId,
          spawnRuleName,
          spawnRuleZoneId,
          spawnKind,
          spawnRuleEnabled,
          spawnIntervalTicks,
          spawnChancePerMille,
          spawnMaxAlive,
          spawnMobEntityType,
          spawnMobCatalog,
          spawnMobCount,
          spawnMobLeashMode,
          spawnForageAssetId,
          spawnForageDespawnTicks,
          spawnForageDropTable,
          spawnMapGroups,
          mapCatalog,
          selectedMapGroupId,
          mapGroupCreateId,
          mapGroupCreateName,
          mapGroupAddMapId,
        },
        {
          setSubTab: setActiveSpawningTab,
          setSelectedTool,
          setTileEditorStatus: (value) => { tileEditorStatus = value; },
          setSpawnZoneCreateType: (value) => { spawnZoneCreateType = value; },
          setSpawnZoneCreateName: (value) => { spawnZoneCreateName = value; },
          setSpawnZoneId: (value) => { spawnZoneId = value; },
          setSpawnZoneName: (value) => { spawnZoneName = value; },
          setSpawnZoneMinX: (value) => { spawnZoneMinX = value; },
          setSpawnZoneMinY: (value) => { spawnZoneMinY = value; },
          setSpawnZoneMaxX: (value) => { spawnZoneMaxX = value; },
          setSpawnZoneMaxY: (value) => { spawnZoneMaxY = value; },
          setSpawnRuleId: (value) => { spawnRuleId = value; },
          setSpawnRuleName: (value) => { spawnRuleName = value; },
          setSpawnRuleZoneId: (value) => { spawnRuleZoneId = value; },
          setSpawnKind: (value) => { spawnKind = value; },
          setSpawnRuleEnabled: (value) => { spawnRuleEnabled = value; },
          setSpawnIntervalTicks: (value) => { spawnIntervalTicks = value; },
          setSpawnChancePerMille: (value) => { spawnChancePerMille = value; },
          setSpawnMaxAlive: (value) => { spawnMaxAlive = value; },
          setSpawnMobEntityType: (value) => { spawnMobEntityType = value; },
          setSpawnMobCount: (value) => { spawnMobCount = value; },
          setSpawnMobLeashMode: (value) => { spawnMobLeashMode = value; },
          setSpawnForageAssetId: (value) => { spawnForageAssetId = value; },
          setSpawnForageDespawnTicks: (value) => { spawnForageDespawnTicks = value; },
          setSpawnForageDropTable: (value) => { spawnForageDropTable = value; },
          refreshSpawnConfig: () => { void refreshSpawnConfig(); },
          createNamedSpawnZone,
          updateSpawnZone,
          deleteSpawnZone,
          createNamedSpawnRule,
          createSpawnRule,
          updateSpawnRule,
          deleteSpawnRule,
          createSpawnRuleBinding,
          deleteSpawnRuleBinding,
          setSelectedMapGroupId: (value) => { selectedMapGroupId = value; },
          setMapGroupCreateId: (value) => { mapGroupCreateId = value; },
          setMapGroupCreateName: (value) => { mapGroupCreateName = value; },
          setMapGroupAddMapId: (value) => { mapGroupAddMapId = value; },
          createMapGroup,
          deleteMapGroup,
          addMapToGroup,
          removeMapFromGroup,
          exportMapGroupsJson,
          getCurrentMapSize,
          render: () => { if (isOpen) render(); },
        },
      );
      content.scrollTop = restoreScrollTop;
      return;
    }
    renderAdminConsoleTab(content, {
      isLoadingMapCatalog,
      mapCatalogStatus,
      isSavingFrontendMapAsset,
      isUploadingMapJson,
      isReloadingMaps,
      mapCatalog,
      createMapId,
      createMapName,
      createMapWidth,
      createMapHeight,
      createMapGridType,
      selectedMapId,
      pvpEnabled,
      isSettingMapPvp,
      selectedTool,
      currentMapId: getCurrentMapId(),
      playerQuery,
      searchStatus,
      isSearching,
      isDisconnecting,
      isBringing,
      isLoadingEventListeners,
      eventListenerStatus,
      eventListeners,
      eventListenerAudit,
    }, {
      render,
      activeConsoleTab,
      setActiveConsoleTab: (value) => { activeConsoleTab = value; },
      setMapCatalogStatus: (value) => { mapCatalogStatus = value; },
      setSavingFrontendMapAsset: (value) => { isSavingFrontendMapAsset = value; },
      setUploadingMapJson: (value) => { isUploadingMapJson = value; },
      setReloadingMaps: (value) => { isReloadingMaps = value; },
      setCreateMapId: (value) => { createMapId = value; },
      setCreateMapName: (value) => { createMapName = value; },
      setCreateMapWidth: (value) => { createMapWidth = value; },
      setCreateMapHeight: (value) => { createMapHeight = value; },
      setCreateMapGridType: (value) => { createMapGridType = value; },
      setSelectedMapId: (value) => {
        selectedMapId = value;
        const selectedMap = mapCatalog.find((map) => map.mapId === value);
        if (selectedMap) {
          pvpEnabled = selectedMap.pvpEnabled;
        }
      },
      setPvpEnabled: (value) => { pvpEnabled = value; },
      setSettingMapPvp: (value) => { isSettingMapPvp = value; },
      setSelectedTool,
      setPlayerQuery: (value) => { playerQuery = value; },
      setSearchStatus: (value) => { searchStatus = value; },
      setSearching: (value) => { isSearching = value; },
      setDisconnecting: (value) => { isDisconnecting = value; },
      setBringing: (value) => { isBringing = value; },
      setLoadingEventListeners: (value) => { isLoadingEventListeners = value; },
      setEventListenerStatus: (value) => { eventListenerStatus = value; },
      setEventListeners: (value) => { eventListeners = value; },
      setEventListenerAudit: (value) => { eventListenerAudit = value; },
      onSaveFrontendMapAsset,
      onWipeAndReloadMaps,
      onUploadMapJson,
      createMap,
      deleteMap,
      setMapPvpEnabled,
      moveToMap,
      refreshMapCatalog,
      scanPlayersOnMap,
      disconnectPlayerSession,
      bringPlayerHere,
      refreshEventListeners,
      cleanupEventListeners,
      rebuildObjectEventListeners,
      setEventListenerEnabled,
    });
    content.scrollTop = restoreScrollTop;
  }

  async function ensureConsoleMapCatalogLoaded(): Promise<void> {
    if (isLoadingMapCatalog || mapCatalog.length > 0) {
      return;
    }
    await refreshMapCatalog();
  }

  async function addLocalVisualAssets(files: File[]): Promise<void> {
    try {
      const currentDefinitions = getAllVisualAssetDefinitions();
      const uploaded = await Promise.all(files.map(async (file) => {
        const existing = findExistingObjectForUpload(file.name, currentDefinitions);
        return fileToLocalVisualAsset(file, existing);
      }));
      const uploadedById = new Map(uploaded.map((asset) => [asset.id, asset] as const));
      localVisualAssets = [
        ...localVisualAssets.filter((asset) => !uploadedById.has(asset.id)),
        ...uploaded,
      ];
      replaceRuntimeVisualAssets(localVisualAssets);
      saveLocalVisualAssets(localVisualAssets);
      const replacedCount = uploaded.filter((asset) => !isLocalVisualAssetId(asset.id)).length;
      const createdCount = uploaded.length - replacedCount;
      tileEditorStatus = summarizeObjectUpload(createdCount, replacedCount);
      render();
    } catch (error) {
      tileEditorStatus = error instanceof Error ? error.message : 'Failed to upload local assets.';
      render();
    }
  }

  function removeLocalVisualAsset(assetId: string): void {
    const removed = getVisualAssetDefinition(assetId);
    localVisualAssets = localVisualAssets.filter((asset) => asset.id !== assetId);
    replaceRuntimeVisualAssets(localVisualAssets);
    saveLocalVisualAssets(localVisualAssets);
    if (selectedTool?.kind === 'map-reactive-object-place' && selectedTool.assetId === assetId) {
      setSelectedTool(null);
      return;
    }
    tileEditorStatus = `${isLocalVisualAssetId(assetId) ? 'Removed' : 'Reset'} asset '${removed?.label ?? assetId}'.`;
    render();
  }

  function renderTileEditorTab(): void {
    const info = createSectionLabel('Tile Editing');

    const mapLine = document.createElement('div');
    mapLine.textContent = `Editing map: ${getCurrentMapId()}`;
    Object.assign(mapLine.style, { color: '#cbd5e1', fontSize: '13px' });

    const helpLine = document.createElement('div');
    helpLine.textContent = 'Pick a layer tab, choose a brush, then click the world to apply it. Reactive object brushes can also be dragged onto the map.';
    Object.assign(helpLine.style, { color: '#94a3b8', fontSize: '12px' });

    const statusLine = document.createElement('div');
    statusLine.textContent = tileEditorStatus;
    Object.assign(statusLine.style, {
      color: '#f8fafc',
      fontSize: '12px',
      padding: '8px',
      borderRadius: '6px',
      background: 'rgba(15, 23, 42, 0.75)',
    });

    info.appendChild(mapLine);
    info.appendChild(helpLine);
    info.appendChild(statusLine);
    content.appendChild(info);

    content.appendChild(createTileEditorSubtabBar(activeTileEditorTab, setActiveTileEditorTab));
    const searchGroup = document.createElement('div');
    Object.assign(searchGroup.style, {
      display: 'flex',
      flexDirection: 'column',
    });
    const searchInput = createAdminInput('Search Brushes', tileEditorSearchInput, (value) => {
      setTileEditorSearchInput(value);
    }, 'text', { commitMode: 'input' });
    tileEditorSearchField = searchInput.querySelector('input');
    if (tileEditorSearchField) {
      tileEditorSearchField.placeholder = 'search bar';
    }
    const searchLabel = searchInput.querySelector('label');
    if (searchLabel instanceof HTMLElement) {
      searchLabel.remove();
    }
    searchGroup.appendChild(searchInput);
    content.appendChild(searchGroup);

    if (activeTileEditorTab === 'collision') {
      renderCollisionEditor(content, { selectedTool, tileEditorSearchQuery }, { setSelectedTool });
      return;
    }
    if (activeTileEditorTab === 'terrain') {
      renderTerrainEditor(
        content,
        { selectedTool, isSettingDefaultBiome, tileEditorSearchQuery },
        {
          setSelectedTool,
          setIsSettingDefaultBiome: (value) => { isSettingDefaultBiome = value; },
          setTileEditorStatus: (value) => { tileEditorStatus = value; },
          render: () => { if (isOpen) render(); },
          getIsSuperAdmin,
          getCurrentMapId,
          onSetMapDefaultBiome,
        },
      );
      return;
    }
    if (activeTileEditorTab === 'paths') {
      renderPathEditor(
        content,
        { activePathAtlasId, selectedTool, tileEditorSearchQuery },
        {
          setSelectedTool,
          setActivePathAtlasId: (id) => { activePathAtlasId = id; },
          render: () => { if (isOpen) render(); },
        },
        getCurrentMapGridShape,
      );
      return;
    }
    if (activeTileEditorTab === 'portals') {
      renderPortalEditor(
        content,
        { selectedTool, mapCatalog, isLoadingMapCatalog, portalDestMapId, portalDestX, portalDestY, portalAutoMode, portalHiddenMode },
        {
          setSelectedTool,
          setPortalDestMapId: (value) => { portalDestMapId = value; },
          setPortalDestX: (value) => { portalDestX = value; },
          setPortalDestY: (value) => { portalDestY = value; },
          setPortalAutoMode: (value) => { portalAutoMode = value; },
          setPortalHiddenMode: (value) => { portalHiddenMode = value; },
          setTileEditorStatus: (value) => { tileEditorStatus = value; },
          render: () => { if (isOpen) render(); },
          refreshMapCatalog,
        },
      );
      return;
    }
    renderAssetEditor(
      content,
      { selectedTool, tileEditorSearchQuery, assetEditorSplitRatio, localVisualAssets },
      {
        setSelectedTool,
        setAssetEditorSplitRatio: (ratio) => { assetEditorSplitRatio = ratio; },
        addLocalVisualAssets,
        removeLocalVisualAsset,
        render: () => { if (isOpen) render(); },
        getContainerWidth: () => container.clientWidth || initialSize.width,
        dragCleanupRef: assetEditorDragCleanupRef,
      },
    );
  }

  function updateTileEditorStatusForTool(tool: AdminToolSelection | null): void {
    if (!tool) {
      tileEditorStatus = 'No admin brush selected.';
      return;
    }
    if (tool.kind === 'tile-terrain') {
      tileEditorStatus = `Active collision brush: ${terrainBrushLabel(tool.terrain)}`;
      return;
    }
    if (tool.kind === 'tile-terrain-erase') {
      tileEditorStatus = 'Collision eraser active.';
      return;
    }
    if (tool.kind === 'tile-biome') {
      tileEditorStatus = `Active terrain brush: ${biomeBrushLabel(tool.biome)}`;
      return;
    }
    if (tool.kind === 'tile-biome-region') {
      tileEditorStatus = `Active biome region brush: ${biomeBrushLabel(tool.biome)}. Click and drag to paint a rectangle.`;
      return;
    }
    if (tool.kind === 'tile-biome-erase') {
      tileEditorStatus = 'Terrain eraser active.';
      return;
    }
    if (tool.kind === 'path-tile-autotile') {
      const gridShape = getCurrentMapGridShape() === 'hex' ? 'hex' : 'square';
      tileEditorStatus = `Active path brush: ${tool.atlasId} ${gridShape} autotile`;
      return;
    }
    if (tool.kind === 'path-tile-place') {
      const rotationSteps = Number.isFinite(tool.rotationSteps) ? ((Number(tool.rotationSteps) % 12) + 12) % 12 : 0;
      const transforms = [
        rotationSteps ? `${rotationSteps * 30}deg` : null,
        tool.flipHorizontal === true ? 'flip H' : null,
        tool.flipVertical === true ? 'flip V' : null,
      ].filter(Boolean);
      tileEditorStatus = `Active fixed path brush: ${tool.atlasId} tile ${tool.tileIndex}${transforms.length > 0 ? ` (${transforms.join(', ')})` : ''}`;
      return;
    }
    if (tool.kind === 'path-tile-erase') {
      tileEditorStatus = `Path eraser active: ${tool.atlasId}`;
      return;
    }
    if (tool.kind === 'map-reactive-object-place') {
      tileEditorStatus = `Active reactive object brush: ${tool.objectKind}`;
      return;
    }
    if (tool.kind === 'map-reactive-object-remove') {
      tileEditorStatus = 'Reactive object eraser active.';
      return;
    }
    if (tool.kind === 'map-visual-object-place') {
      tileEditorStatus = `Active visual object brush: ${tool.assetId}`;
      return;
    }
    if (tool.kind === 'map-visual-object-remove') {
      tileEditorStatus = 'Visual object eraser active.';
      return;
    }
    if (tool.kind === 'portal-remove') {
      tileEditorStatus = tool.autoPortal === true
        ? 'Auto-portal eraser active.'
        : 'Portal eraser active.';
      return;
    }
    if (tool.kind === 'spawn-zone-place') {
      tileEditorStatus = `Active spawn zone bounds brush: ${tool.zoneName}. Drag once to choose bounds.`;
      return;
    }
    tileEditorStatus = tool.autoPortal === true
      ? `Active ${tool.hidden === true ? 'hidden ' : ''}auto portal brush: ${tool.destMapId}`
      : `Active ${tool.hidden === true ? 'hidden ' : ''}portal brush: ${tool.destMapId} -> (${tool.destX}, ${tool.destY})`;
  }

  async function refreshMapCatalog(): Promise<void> {
    if (isLoadingMapCatalog) return;
    try {
      isLoadingMapCatalog = true;
      const maps = await loadMapCatalog();
      mapCatalog = maps;
      if (!selectedMapId && maps.length > 0) {
        selectedMapId = maps[0].mapId;
      }
      if (selectedMapId) {
        const selectedMap = maps.find((map) => map.mapId === selectedMapId);
        if (selectedMap) {
          pvpEnabled = selectedMap.pvpEnabled;
        }
      }
      if (!portalDestMapId && maps.length > 0) {
        portalDestMapId = maps[0].mapId;
      }
      mapCatalogStatus = maps.length > 0 ? `Loaded ${maps.length} map definition(s).` : 'No maps available.';
    } catch (error) {
      mapCatalogStatus = error instanceof Error ? error.message : 'Failed to load map catalog.';
    } finally {
      isLoadingMapCatalog = false;
      if (isOpen) {
        render();
      }
    }
  }

  async function refreshEventListeners(): Promise<void> {
    if (isLoadingEventListeners) return;
    try {
      isLoadingEventListeners = true;
      eventListenerStatus = 'Loading listeners...';
      if (isOpen) {
        render();
      }
      const [listeners, audit] = await Promise.all([
        loadEventListeners(),
        loadEventListenerAudit(),
      ]);
      eventListeners = listeners;
      eventListenerAudit = audit;
      eventListenerStatus = audit.length > 0
        ? `Loaded ${listeners.length} listener(s), ${audit.length} audit issue(s).`
        : `Loaded ${listeners.length} listener(s).`;
    } catch (error) {
      eventListenerStatus = error instanceof Error ? error.message : 'Failed to load event listeners.';
    } finally {
      isLoadingEventListeners = false;
      if (isOpen) {
        render();
      }
    }
  }

  async function ensureSpawnConfigLoaded(): Promise<void> {
    if (isLoadingSpawnConfig || spawnZones.length > 0 || spawnRules.length > 0) {
      return;
    }
    await refreshSpawnConfig();
  }

  async function ensureSpawnMobCatalogLoaded(): Promise<void> {
    if (isLoadingSpawnMobCatalog || spawnMobCatalog.length > 0) {
      return;
    }
    await refreshSpawnMobCatalog();
  }

  async function refreshSpawnMobCatalog(): Promise<void> {
    if (isLoadingSpawnMobCatalog) return;
    try {
      isLoadingSpawnMobCatalog = true;
      if (isOpen) {
        render();
      }
      spawnMobCatalog = await loadMobCatalog();
      if (!spawnMobEntityType && spawnMobCatalog.length > 0) {
        spawnMobEntityType = spawnMobCatalog[0]?.entityType ?? '';
      }
    } catch (error) {
      spawnZoneStatus = error instanceof Error ? error.message : 'Failed to load mob catalog.';
    } finally {
      isLoadingSpawnMobCatalog = false;
      if (isOpen) {
        render();
      }
    }
  }

  async function refreshSpawnConfig(): Promise<void> {
    if (isLoadingSpawnConfig) return;
    try {
      isLoadingSpawnConfig = true;
      spawnZoneStatus = 'Loading spawn zones...';
      if (isOpen) {
        render();
      }
      const [zones, rules, bindings, groups] = await Promise.all([
        loadSpawnZones(),
        loadSpawnRules(),
        loadSpawnRuleBindings(),
        loadMapGroups(),
      ]);
      spawnZones = zones;
      spawnRules = rules;
      spawnRuleBindings = bindings;
      spawnMapGroups = groups;
      const currentMapId = getCurrentMapId();
      const currentMapZoneCount = zones.filter((zone) => zone.mapId === currentMapId).length;
      spawnZoneStatus = `Loaded ${currentMapZoneCount} zone(s) for ${currentMapId}.`;
    } catch (error) {
      spawnZoneStatus = error instanceof Error ? error.message : 'Failed to load spawn zones.';
    } finally {
      isLoadingSpawnConfig = false;
      if (isOpen) {
        render();
      }
    }
  }

  return {
    show,
    hide,
    isOpen(): boolean {
      return isOpen;
    },
    openTab(tab: AdminTab): void {
      setActiveTab(tab);
      show();
    },
    isOpenOnTab(tab: AdminTab): boolean {
      return isOpen && activeTab === tab;
    },
    refresh(): void {
      if (isOpen) {
        render();
      }
    },
    destroy(): void {
      eventHub?.off(ADMIN_TOOL_SELECTED_EXTERNALLY_EVENT, handleExternalToolSelection);
      eventHub?.off('admin:spawnZonesChanged', handleSpawnZonesChanged);
      eventHub?.off('admin:spawnZoneBoundsSelected', handleSpawnZoneBoundsSelected);
      if (tileEditorSearchTimeoutId !== null) {
        window.clearTimeout(tileEditorSearchTimeoutId);
        tileEditorSearchTimeoutId = null;
      }
      if (assetEditorDragCleanupRef.current) {
        assetEditorDragCleanupRef.current();
      }
      windowFrame.destroy();
      container.remove();
    },
  };
}
