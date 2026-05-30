import type { AdminMapSummary } from '../../../spacetime/SpaceTimeClient';
import type { AdminToolSelection } from '../types';
import { createAdminInput, createMapSelect, createSectionLabel, buttonStyle } from './common';
import { createEditorActionRow } from './tileEditorCommon';

export interface PortalEditorState {
  selectedTool: AdminToolSelection | null;
  mapCatalog: AdminMapSummary[];
  isLoadingMapCatalog: boolean;
  portalDestMapId: string;
  portalDestX: string;
  portalDestY: string;
  portalAutoMode: boolean;
  portalHiddenMode: boolean;
}

export interface PortalEditorActions {
  setSelectedTool: (tool: AdminToolSelection | null) => void;
  setPortalDestMapId: (value: string) => void;
  setPortalDestX: (value: string) => void;
  setPortalDestY: (value: string) => void;
  setPortalAutoMode: (value: boolean) => void;
  setPortalHiddenMode: (value: boolean) => void;
  setTileEditorStatus: (value: string) => void;
  render: () => void;
  refreshMapCatalog: () => void;
}

export function renderPortalEditor(
  content: HTMLElement,
  state: PortalEditorState,
  actions: PortalEditorActions,
): void {
  const {
    selectedTool,
    mapCatalog,
    isLoadingMapCatalog,
    portalDestMapId,
    portalDestX,
    portalDestY,
    portalAutoMode,
    portalHiddenMode,
  } = state;
  const {
    setSelectedTool,
    setPortalDestMapId,
    setPortalDestX,
    setPortalDestY,
    setPortalAutoMode,
    setPortalHiddenMode,
    setTileEditorStatus,
    render,
    refreshMapCatalog,
  } = actions;

  const section = createSectionLabel('Portal Brushes');

  const portalBrushStatus = document.createElement('div');
  portalBrushStatus.textContent =
    selectedTool?.kind === 'portal-place'
      ? selectedTool.autoPortal === true
        ? `Current brush: auto ${selectedTool.hidden === true ? 'hidden ' : ''}portal -> ${selectedTool.destMapId}`
        : `Current brush: ${selectedTool.hidden === true ? 'hidden ' : ''}${selectedTool.destMapId} -> (${selectedTool.destX}, ${selectedTool.destY})`
      : selectedTool?.kind === 'portal-remove'
        ? 'Current brush: portal eraser'
        : 'Current brush: inactive';
  Object.assign(portalBrushStatus.style, {
    color: '#f8fafc',
    fontSize: '12px',
    padding: '8px',
    borderRadius: '6px',
    background: 'rgba(15, 23, 42, 0.75)',
  });

  if (mapCatalog.length === 0 && !isLoadingMapCatalog) {
    refreshMapCatalog();
  }

  section.appendChild(portalBrushStatus);
  section.appendChild(createEditorActionRow({
    onClear: () => setSelectedTool(null),
    onErase: () => setSelectedTool({ kind: 'portal-remove', autoPortal: portalAutoMode }),
    eraseActive: selectedTool?.kind === 'portal-remove',
  }));
  section.appendChild(createMapSelect(portalDestMapId, setPortalDestMapId, mapCatalog));

  const autoPortalLabel = document.createElement('label');
  Object.assign(autoPortalLabel.style, {
    display: 'flex',
    alignItems: 'center',
    gap: '8px',
    color: '#e2e8f0',
    fontSize: '12px',
    marginTop: '8px',
  });
  const autoPortalInput = document.createElement('input');
  autoPortalInput.type = 'checkbox';
  autoPortalInput.checked = portalAutoMode;
  autoPortalInput.addEventListener('change', () => {
    setPortalAutoMode(autoPortalInput.checked);
    render();
  });
  autoPortalLabel.appendChild(autoPortalInput);
  autoPortalLabel.appendChild(document.createTextNode('Auto-portal'));
  section.appendChild(autoPortalLabel);

  const hiddenPortalLabel = document.createElement('label');
  Object.assign(hiddenPortalLabel.style, {
    display: 'flex',
    alignItems: 'center',
    gap: '8px',
    color: '#e2e8f0',
    fontSize: '12px',
    marginTop: '8px',
  });
  const hiddenPortalInput = document.createElement('input');
  hiddenPortalInput.type = 'checkbox';
  hiddenPortalInput.checked = portalHiddenMode;
  hiddenPortalInput.addEventListener('change', () => {
    setPortalHiddenMode(hiddenPortalInput.checked);
  });
  hiddenPortalLabel.appendChild(hiddenPortalInput);
  hiddenPortalLabel.appendChild(document.createTextNode('Hidden portal'));
  section.appendChild(hiddenPortalLabel);

  const portalCoordsRow = document.createElement('div');
  Object.assign(portalCoordsRow.style, { display: 'flex', gap: '8px' });
  portalCoordsRow.appendChild(createAdminInput('Dest X', portalDestX, setPortalDestX, 'number'));
  portalCoordsRow.appendChild(createAdminInput('Dest Y', portalDestY, setPortalDestY, 'number'));
  portalCoordsRow.style.opacity = portalAutoMode ? '0.55' : '1';
  portalCoordsRow.style.pointerEvents = portalAutoMode ? 'none' : 'auto';
  section.appendChild(portalCoordsRow);

  const armPortalBtn = document.createElement('button');
  armPortalBtn.type = 'button';
  armPortalBtn.textContent = selectedTool?.kind === 'portal-place' ? 'Portal Brush Armed' : 'Arm Portal Brush';
  Object.assign(armPortalBtn.style, buttonStyle('#7c3aed'));
  armPortalBtn.addEventListener('click', () => {
    if (portalAutoMode) {
      if (!portalDestMapId) {
        setTileEditorStatus('Portal destination map is required.');
        render();
        return;
      }
      setSelectedTool({ kind: 'portal-place', destMapId: portalDestMapId, destX: 0, destY: 0, autoPortal: true, hidden: portalHiddenMode });
      return;
    }

    const destX = Number(portalDestX);
    const destY = Number(portalDestY);
    if (!portalDestMapId || !Number.isFinite(destX) || !Number.isFinite(destY)) {
      setTileEditorStatus('Portal destination map and coordinates are required.');
      render();
      return;
    }
    setSelectedTool({ kind: 'portal-place', destMapId: portalDestMapId, destX, destY, autoPortal: false, hidden: portalHiddenMode });
  });
  section.appendChild(armPortalBtn);
  content.appendChild(section);
}
