import type { AdminMapSummary } from '../../../spacetime/SpaceTimeClient';
import type {
  AdminEventListenerAuditRecord,
  AdminEventListenerRecord,
  AdminGridShape,
  AdminToolSelection,
  PlayerLookupHandler,
} from '../types';
import { buttonStyle, createSectionLabel } from './common';
import {
  renderCreateMapSection,
  renderMapManagementSection,
  renderMapToolActionsSection,
} from './mapUtilitiesSections';
import { renderPlayerUtilitiesSection } from './playerUtilitiesSection';

type AdminConsoleTab = 'maps' | 'players' | 'listeners';

interface AdminConsoleState {
  isLoadingMapCatalog: boolean;
  mapCatalogStatus: string;
  isSavingFrontendMapAsset: boolean;
  isUploadingMapJson: boolean;
  isReloadingMaps: boolean;
  mapCatalog: AdminMapSummary[];
  createMapId: string;
  createMapName: string;
  createMapWidth: string;
  createMapHeight: string;
  createMapGridType: AdminGridShape;
  selectedMapId: string;
  pvpEnabled: boolean;
  isSettingMapPvp: boolean;
  selectedTool: AdminToolSelection | null;
  currentMapId: string;
  playerQuery: string;
  searchStatus: string | null;
  isSearching: boolean;
  isDisconnecting: boolean;
  isBringing: boolean;
  isLoadingEventListeners: boolean;
  eventListenerStatus: string;
  eventListeners: AdminEventListenerRecord[];
  eventListenerAudit: AdminEventListenerAuditRecord[];
}

interface AdminConsoleActions {
  render: () => void;
  activeConsoleTab: AdminConsoleTab;
  setActiveConsoleTab: (value: AdminConsoleTab) => void;
  setMapCatalogStatus: (value: string) => void;
  setSavingFrontendMapAsset: (value: boolean) => void;
  setUploadingMapJson: (value: boolean) => void;
  setReloadingMaps: (value: boolean) => void;
  setCreateMapId: (value: string) => void;
  setCreateMapName: (value: string) => void;
  setCreateMapWidth: (value: string) => void;
  setCreateMapHeight: (value: string) => void;
  setCreateMapGridType: (value: AdminGridShape) => void;
  setSelectedMapId: (value: string) => void;
  setPvpEnabled: (value: boolean) => void;
  setSettingMapPvp: (value: boolean) => void;
  setSelectedTool: (tool: AdminToolSelection | null) => void;
  setPlayerQuery: (value: string) => void;
  setSearchStatus: (value: string | null) => void;
  setSearching: (value: boolean) => void;
  setDisconnecting: (value: boolean) => void;
  setBringing: (value: boolean) => void;
  setLoadingEventListeners: (value: boolean) => void;
  setEventListenerStatus: (value: string) => void;
  setEventListeners: (value: AdminEventListenerRecord[]) => void;
  setEventListenerAudit: (value: AdminEventListenerAuditRecord[]) => void;
  onSaveFrontendMapAsset: () => Promise<string>;
  onUploadMapJson: () => Promise<boolean>;
  onWipeAndReloadMaps: () => Promise<void>;
  createMap: (input: { mapId: string; name: string; width: number; height: number; gridType: AdminGridShape }) => Promise<void>;
  deleteMap: (mapId: string) => Promise<void>;
  setMapPvpEnabled: (input: { mapId: string; pvpEnabled: boolean }) => Promise<void>;
  moveToMap: (input: { mapId: string; mapX: number; mapY: number; rotation: number }) => Promise<void>;
  refreshMapCatalog: () => Promise<void>;
  scanPlayersOnMap: PlayerLookupHandler;
  disconnectPlayerSession: PlayerLookupHandler;
  bringPlayerHere: PlayerLookupHandler;
  refreshEventListeners: () => Promise<void>;
  cleanupEventListeners: () => Promise<void>;
  rebuildObjectEventListeners: () => Promise<void>;
  setEventListenerEnabled: (listenerId: string, enabled: boolean) => Promise<void>;
}

const ADMIN_CONSOLE_TABS: Array<{ key: AdminConsoleTab; label: string }> = [
  { key: 'maps', label: 'Maps' },
  { key: 'players', label: 'Players' },
  { key: 'listeners', label: 'Listeners' },
];

export function renderAdminConsoleTab(
  content: HTMLElement,
  state: AdminConsoleState,
  actions: AdminConsoleActions
): void {
  const scrollArea = document.createElement('div');
  Object.assign(scrollArea.style, {
    display: 'flex',
    flexDirection: 'column',
    gap: '14px',
    flex: '1',
    minHeight: '0',
    overflowY: 'auto',
    paddingRight: '4px',
  });

  const info = createSectionLabel('Admin Console');

  const helpLine = document.createElement('div');
  helpLine.textContent = 'Manage maps and run player admin actions from one panel.';
  Object.assign(helpLine.style, { color: '#94a3b8', fontSize: '12px' });

  const statusLine = document.createElement('div');
  statusLine.textContent = state.isLoadingMapCatalog ? 'Loading maps...' : state.mapCatalogStatus || 'Admin tools ready.';
  Object.assign(statusLine.style, {
    color: '#f8fafc',
    fontSize: '12px',
    padding: '8px',
    borderRadius: '6px',
    background: 'rgba(15, 23, 42, 0.75)',
  });

  info.appendChild(helpLine);
  info.appendChild(statusLine);
  scrollArea.appendChild(info);

  const sectionTabs = createSectionLabel('Sections');
  const sectionHint = document.createElement('div');
  sectionHint.textContent = 'Switch between map tools and player tools here.';
  Object.assign(sectionHint.style, {
    color: '#94a3b8',
    fontSize: '12px',
  });
  sectionTabs.appendChild(sectionHint);

  const tabBar = document.createElement('div');
  Object.assign(tabBar.style, {
    display: 'flex',
    gap: '8px',
    flexWrap: 'wrap',
  });
  for (const tab of ADMIN_CONSOLE_TABS) {
    const button = document.createElement('div');
    button.textContent = tab.label;
    const selected = actions.activeConsoleTab === tab.key;
    Object.assign(button.style, {
      flex: '1 1 120px',
      minWidth: '120px',
      padding: '10px 12px',
      borderRadius: '8px',
      border: selected ? '1px solid #38bdf8' : '1px solid rgba(148, 163, 184, 0.24)',
      background: selected ? 'rgba(56, 189, 248, 0.18)' : 'rgba(15, 23, 42, 0.45)',
      color: selected ? '#f8fafc' : '#cbd5e1',
      cursor: 'pointer',
      fontWeight: '600',
      textAlign: 'center',
      userSelect: 'none',
    });
    button.addEventListener('click', () => {
      actions.setActiveConsoleTab(tab.key);
      if (tab.key === 'listeners') {
        void actions.refreshEventListeners();
      }
      actions.render();
    });
    tabBar.appendChild(button);
  }
  sectionTabs.appendChild(tabBar);
  scrollArea.appendChild(sectionTabs);

  if (actions.activeConsoleTab === 'maps') {
    scrollArea.appendChild(renderMapToolActionsSection(state, actions));
    scrollArea.appendChild(renderCreateMapSection(state, actions));
    scrollArea.appendChild(renderMapManagementSection(state, actions));
  } else if (actions.activeConsoleTab === 'players') {
    scrollArea.appendChild(renderPlayerUtilitiesSection(state, actions));
  } else {
    scrollArea.appendChild(renderEventListenerSection(state, actions));
  }
  content.appendChild(scrollArea);
}

function renderEventListenerSection(
  state: AdminConsoleState,
  actions: AdminConsoleActions
): HTMLElement {
  const section = createSectionLabel('Event Listeners');

  const hint = document.createElement('div');
  hint.textContent = 'Inspect and repair table-backed gameplay listeners.';
  Object.assign(hint.style, { color: '#94a3b8', fontSize: '12px' });
  section.appendChild(hint);

  const status = document.createElement('div');
  status.textContent = state.isLoadingEventListeners
    ? 'Loading listeners...'
    : state.eventListenerStatus || `${state.eventListeners.length} listeners loaded.`;
  Object.assign(status.style, {
    color: '#f8fafc',
    fontSize: '12px',
    padding: '8px',
    borderRadius: '6px',
    background: 'rgba(15, 23, 42, 0.75)',
  });
  section.appendChild(status);

  const actionsRow = document.createElement('div');
  Object.assign(actionsRow.style, {
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))',
    gap: '8px',
  });
  actionsRow.appendChild(createListenerActionButton('Refresh', async () => {
    await actions.refreshEventListeners();
  }));
  actionsRow.appendChild(createListenerActionButton('Cleanup Invalid', async () => {
    actions.setLoadingEventListeners(true);
    actions.setEventListenerStatus('Cleaning up listeners...');
    actions.render();
    try {
      await actions.cleanupEventListeners();
      actions.setLoadingEventListeners(false);
      await actions.refreshEventListeners();
    } catch (error) {
      actions.setEventListenerStatus(error instanceof Error ? error.message : 'Cleanup failed.');
    } finally {
      actions.setLoadingEventListeners(false);
      actions.render();
    }
  }));
  actionsRow.appendChild(createListenerActionButton('Rebuild Objects', async () => {
    actions.setLoadingEventListeners(true);
    actions.setEventListenerStatus('Rebuilding object listeners...');
    actions.render();
    try {
      await actions.rebuildObjectEventListeners();
      actions.setLoadingEventListeners(false);
      await actions.refreshEventListeners();
    } catch (error) {
      actions.setEventListenerStatus(error instanceof Error ? error.message : 'Rebuild failed.');
    } finally {
      actions.setLoadingEventListeners(false);
      actions.render();
    }
  }));
  section.appendChild(actionsRow);

  if (state.eventListenerAudit.length > 0) {
    const auditTitle = document.createElement('div');
    auditTitle.textContent = `Audit issues (${state.eventListenerAudit.length})`;
    Object.assign(auditTitle.style, { color: '#fca5a5', fontSize: '12px', fontWeight: '700' });
    section.appendChild(auditTitle);

    const auditList = document.createElement('div');
    Object.assign(auditList.style, { display: 'flex', flexDirection: 'column', gap: '6px' });
    for (const row of state.eventListenerAudit.slice(0, 12)) {
      const item = document.createElement('div');
      item.textContent = `${row.severity}: ${row.listenerId} - ${row.issue}`;
      Object.assign(item.style, {
        color: row.severity === 'error' ? '#fecaca' : '#fde68a',
        fontSize: '11px',
        padding: '6px',
        borderRadius: '6px',
        background: 'rgba(127, 29, 29, 0.24)',
        overflowWrap: 'anywhere',
      });
      auditList.appendChild(item);
    }
    section.appendChild(auditList);
  }

  const listenerList = document.createElement('div');
  Object.assign(listenerList.style, { display: 'flex', flexDirection: 'column', gap: '8px' });
  const visibleListeners = state.eventListeners.slice(0, 60);
  for (const listener of visibleListeners) {
    listenerList.appendChild(renderListenerRow(listener, actions));
  }
  if (state.eventListeners.length > visibleListeners.length) {
    const more = document.createElement('div');
    more.textContent = `${state.eventListeners.length - visibleListeners.length} more listeners not shown.`;
    Object.assign(more.style, { color: '#94a3b8', fontSize: '12px' });
    listenerList.appendChild(more);
  }
  if (state.eventListeners.length === 0 && !state.isLoadingEventListeners) {
    const empty = document.createElement('div');
    empty.textContent = 'No listeners found.';
    Object.assign(empty.style, { color: '#94a3b8', fontSize: '12px' });
    listenerList.appendChild(empty);
  }
  section.appendChild(listenerList);

  return section;
}

function createListenerActionButton(label: string, action: () => Promise<void>): HTMLButtonElement {
  const button = document.createElement('button');
  button.type = 'button';
  button.textContent = label;
  Object.assign(button.style, buttonStyle('#2563eb'));
  button.addEventListener('click', () => {
    void action();
  });
  return button;
}

function renderListenerRow(
  listener: AdminEventListenerRecord,
  actions: AdminConsoleActions
): HTMLElement {
  const row = document.createElement('div');
  Object.assign(row.style, {
    display: 'grid',
    gridTemplateColumns: '1fr auto',
    gap: '8px',
    padding: '8px',
    borderRadius: '8px',
    border: '1px solid rgba(148, 163, 184, 0.18)',
    background: listener.enabled ? 'rgba(15, 23, 42, 0.55)' : 'rgba(71, 85, 105, 0.28)',
  });

  const text = document.createElement('div');
  text.textContent = [
    listener.listenerId,
    `${listener.eventType}/${listener.phase}`,
    `${listener.ownerKind}:${listener.ownerId}`,
    listener.mapId ? `map=${listener.mapId}` : null,
    listener.instanceId ? `instance=${listener.instanceId}` : null,
    listener.x != null && listener.y != null ? `at=(${listener.x},${listener.y})` : null,
    listener.radius != null ? `r=${listener.radius}` : null,
  ].filter(Boolean).join(' | ');
  Object.assign(text.style, {
    color: '#e2e8f0',
    fontSize: '11px',
    lineHeight: '1.35',
    overflowWrap: 'anywhere',
  });
  row.appendChild(text);

  const toggle = document.createElement('button');
  toggle.type = 'button';
  toggle.textContent = listener.enabled ? 'Disable' : 'Enable';
  Object.assign(toggle.style, buttonStyle(listener.enabled ? '#b91c1c' : '#047857'), {
    width: '86px',
    alignSelf: 'start',
  });
  toggle.addEventListener('click', async () => {
    actions.setLoadingEventListeners(true);
    actions.setEventListenerStatus(`${listener.enabled ? 'Disabling' : 'Enabling'} listener...`);
    actions.render();
    try {
      await actions.setEventListenerEnabled(listener.listenerId, !listener.enabled);
      actions.setLoadingEventListeners(false);
      await actions.refreshEventListeners();
    } catch (error) {
      actions.setEventListenerStatus(error instanceof Error ? error.message : 'Listener update failed.');
    } finally {
      actions.setLoadingEventListeners(false);
      actions.render();
    }
  });
  row.appendChild(toggle);

  return row;
}
