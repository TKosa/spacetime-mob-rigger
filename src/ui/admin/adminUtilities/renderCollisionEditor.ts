import type { AdminToolSelection } from '../types';
import { createSectionLabel } from './common';
import { createBrushTileGrid } from './brushTileGrid';
import { appendNoResultsMessage, createEditorActionRow, matchesTileEditorSearch } from './tileEditorCommon';
import { getTerrainTexturePath } from '../../../terrain/registry';

export function renderCollisionEditor(
  content: HTMLElement,
  state: { selectedTool: AdminToolSelection | null; tileEditorSearchQuery: string },
  actions: { setSelectedTool: (tool: AdminToolSelection | null) => void },
): void {
  const { selectedTool, tileEditorSearchQuery } = state;
  const { setSelectedTool } = actions;

  const section = createSectionLabel('Collision Brushes');
  section.appendChild(createEditorActionRow({
    onClear: () => setSelectedTool(null),
    onErase: () => setSelectedTool({ kind: 'tile-terrain-erase' }),
    eraseActive: selectedTool?.kind === 'tile-terrain-erase',
  }));
  const collisionBrushes = [
    {
      label: 'normal',
      previewImage: getTerrainTexturePath('floor'),
      active: selectedTool?.kind === 'tile-terrain' && selectedTool.terrain === 'walkable',
      onClick: () => setSelectedTool({ kind: 'tile-terrain', terrain: 'walkable' as const }),
    },
    {
      label: 'path',
      previewImage: getTerrainTexturePath('cobblestone_path'),
      active: selectedTool?.kind === 'tile-terrain' && selectedTool.terrain === 'path',
      onClick: () => setSelectedTool({ kind: 'tile-terrain', terrain: 'path' as const }),
    },
    {
      label: 'blocked',
      previewStyle: {
        background: 'linear-gradient(135deg, #1f2937 0%, #334155 100%)',
        boxShadow: 'inset 0 0 0 1px rgba(255, 255, 255, 0.08)',
      },
      active: selectedTool?.kind === 'tile-terrain' && selectedTool.terrain === 'not_walkable',
      onClick: () => setSelectedTool({ kind: 'tile-terrain', terrain: 'not_walkable' as const }),
    },
  ].filter((brush) => matchesTileEditorSearch(brush.label, tileEditorSearchQuery));
  section.appendChild(createBrushTileGrid(collisionBrushes));
  appendNoResultsMessage(section, collisionBrushes.length === 0);
  content.appendChild(section);
}
