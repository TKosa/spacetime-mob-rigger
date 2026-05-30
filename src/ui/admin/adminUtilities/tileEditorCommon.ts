import { t } from '../../../i18n';
import { buttonStyle } from './common';
import type { AdminTerrainBrush, AdminTileEditorTab } from '../types';

const TILE_EDITOR_TABS: AdminTileEditorTab[] = ['collision', 'terrain', 'paths', 'objects', 'portals'];
const TILE_EDITOR_TAB_LABELS: Record<AdminTileEditorTab, string> = {
  collision: 'Collision',
  terrain: 'Terrain',
  paths: 'Paths',
  objects: 'Visuals',
  portals: 'Portals',
};

export function matchesTileEditorSearch(label: string, query: string): boolean {
  const normalizedQuery = query.trim().toLowerCase();
  if (!normalizedQuery) {
    return true;
  }
  return label.toLowerCase().includes(normalizedQuery);
}

export function appendNoResultsMessage(section: HTMLElement, isEmpty: boolean): void {
  if (!isEmpty) {
    return;
  }
  const message = document.createElement('div');
  message.textContent = 'No brushes match the current search.';
  Object.assign(message.style, {
    color: '#94a3b8',
    fontSize: '12px',
    padding: '8px 0 0',
  });
  section.appendChild(message);
}

export function createEditorActionRow(options: {
  onClear: () => void;
  onErase: () => void;
  eraseActive: boolean;
  extraAction?: {
    label: string;
    active: boolean;
    onClick: () => void;
  };
  extraActions?: Array<{
    label: string;
    active: boolean;
    disabled?: boolean;
    onClick: () => void;
  }>;
}): HTMLDivElement {
  const row = document.createElement('div');
  Object.assign(row.style, {
    display: 'flex',
    gap: '8px',
  });

  const clearBtn = document.createElement('button');
  clearBtn.type = 'button';
  clearBtn.textContent = t('admin.clearTool');
  Object.assign(clearBtn.style, buttonStyle('#475569'));
  Object.assign(clearBtn.style, { flex: '1' });
  clearBtn.addEventListener('click', options.onClear);

  const eraseBtn = document.createElement('button');
  eraseBtn.type = 'button';
  eraseBtn.textContent = options.eraseActive ? 'Eraser Active' : 'Eraser';
  Object.assign(eraseBtn.style, buttonStyle(options.eraseActive ? '#b91c1c' : '#7f1d1d'));
  Object.assign(eraseBtn.style, { flex: '1' });
  eraseBtn.addEventListener('click', options.onErase);

  row.appendChild(clearBtn);
  row.appendChild(eraseBtn);

  const extraActions = options.extraActions ?? (options.extraAction ? [options.extraAction] : []);
  for (const action of extraActions) {
    const extraBtn = document.createElement('button');
    extraBtn.type = 'button';
    extraBtn.textContent = action.label;
    extraBtn.disabled = action.disabled === true;
    Object.assign(extraBtn.style, buttonStyle(action.active ? '#0f766e' : '#1d4ed8'));
    Object.assign(extraBtn.style, { flex: '1' });
    if (action.disabled === true) {
      Object.assign(extraBtn.style, {
        opacity: '0.55',
        cursor: 'not-allowed',
      });
    } else {
      extraBtn.addEventListener('click', action.onClick);
    }
    row.appendChild(extraBtn);
  }

  return row;
}

export function createTileEditorSubtabBar(
  activeTab: AdminTileEditorTab,
  onChange: (tab: AdminTileEditorTab) => void,
): HTMLDivElement {
  const bar = document.createElement('div');
  Object.assign(bar.style, {
    display: 'grid',
    gridTemplateColumns: `repeat(${TILE_EDITOR_TABS.length}, minmax(0, 1fr))`,
    gap: '8px',
  });

  for (const tab of TILE_EDITOR_TABS) {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = TILE_EDITOR_TAB_LABELS[tab];
    const selected = tab === activeTab;
    Object.assign(button.style, {
      padding: '10px 12px',
      borderRadius: '8px',
      border: selected ? '1px solid rgba(56, 189, 248, 0.75)' : '1px solid rgba(148, 163, 184, 0.2)',
      background: selected ? 'rgba(56, 189, 248, 0.14)' : 'rgba(15, 23, 42, 0.75)',
      color: selected ? '#f8fafc' : '#cbd5e1',
      cursor: 'pointer',
      fontWeight: '600',
    });
    button.addEventListener('click', () => onChange(tab));
    bar.appendChild(button);
  }

  return bar;
}

export function terrainBrushLabel(brush: AdminTerrainBrush): string {
  switch (brush) {
    case 'walkable':
      return 'Walkable';
    case 'path':
      return 'Path';
    case 'not_walkable':
      return 'Not Walkable';
  }
}
