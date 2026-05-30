import { TERRAIN_BIOME_DEFINITIONS, getTerrainBiomeDefinition } from '../../../terrain/registry';
import type { AdminBiomeBrush, AdminToolSelection } from '../types';
import { createSectionLabel } from './common';
import { createBrushTileGrid } from './brushTileGrid';
import { appendNoResultsMessage, createEditorActionRow, matchesTileEditorSearch } from './tileEditorCommon';

export function biomeBrushLabel(brush: AdminBiomeBrush): string {
  return getTerrainBiomeDefinition(brush)?.label ?? brush;
}

export interface TerrainEditorState {
  selectedTool: AdminToolSelection | null;
  isSettingDefaultBiome: boolean;
  tileEditorSearchQuery: string;
}

export interface TerrainEditorActions {
  setSelectedTool: (tool: AdminToolSelection | null) => void;
  setIsSettingDefaultBiome: (value: boolean) => void;
  setTileEditorStatus: (value: string) => void;
  render: () => void;
  getIsSuperAdmin: () => boolean;
  getCurrentMapId: () => string;
  onSetMapDefaultBiome: (input: { mapId: string; biome: AdminBiomeBrush }) => Promise<void>;
}

export function renderTerrainEditor(
  content: HTMLElement,
  state: TerrainEditorState,
  actions: TerrainEditorActions,
): void {
  const { selectedTool, isSettingDefaultBiome, tileEditorSearchQuery } = state;
  const {
    setSelectedTool,
    setIsSettingDefaultBiome,
    setTileEditorStatus,
    render,
    getIsSuperAdmin,
    getCurrentMapId,
    onSetMapDefaultBiome,
  } = actions;

  const isSuperAdmin = getIsSuperAdmin();
  const section = createSectionLabel('Terrain Brushes');
  const activeBiomeBrush =
    selectedTool?.kind === 'tile-biome' || selectedTool?.kind === 'tile-biome-region'
      ? selectedTool.biome
      : null;
  const canSetDefaultBiome = isSuperAdmin && activeBiomeBrush !== null;

  section.appendChild(createEditorActionRow({
    onClear: () => setSelectedTool(null),
    onErase: () => setSelectedTool({ kind: 'tile-biome-erase' }),
    eraseActive: selectedTool?.kind === 'tile-biome-erase',
    extraActions: [
      {
        label: selectedTool?.kind === 'tile-biome-region' ? 'Region Active' : 'Biome Region',
        active: selectedTool?.kind === 'tile-biome-region',
        onClick: () => {
          const firstBiome = (TERRAIN_BIOME_DEFINITIONS[0]?.id ?? 'grass') as AdminBiomeBrush;
          setSelectedTool({
            kind: 'tile-biome-region',
            biome:
              selectedTool?.kind === 'tile-biome-region'
                ? selectedTool.biome
                : selectedTool?.kind === 'tile-biome'
                  ? selectedTool.biome
                  : firstBiome,
          });
        },
      },
      ...(isSuperAdmin ? [{
        label: isSettingDefaultBiome
          ? 'Setting Default...'
          : canSetDefaultBiome
            ? `Set ${biomeBrushLabel(activeBiomeBrush)} Default`
            : 'Set Brush As Default',
        active: false,
        disabled: !canSetDefaultBiome || isSettingDefaultBiome,
        onClick: () => {
          if (!activeBiomeBrush || isSettingDefaultBiome) {
            return;
          }
          const mapId = getCurrentMapId();
          setIsSettingDefaultBiome(true);
          setTileEditorStatus(`Setting default terrain for ${mapId} to ${biomeBrushLabel(activeBiomeBrush)}...`);
          render();
          void onSetMapDefaultBiome({ mapId, biome: activeBiomeBrush }).then(() => {
            setTileEditorStatus(`Set default terrain for ${mapId} to ${biomeBrushLabel(activeBiomeBrush)}.`);
          }).catch((error) => {
            setTileEditorStatus(error instanceof Error ? error.message : 'Failed to set default terrain.');
          }).finally(() => {
            setIsSettingDefaultBiome(false);
            render();
          });
        },
      }] : []),
    ],
  }));

  const terrainBrushes = [
    {
      label: 'Empty',
      description: 'No Terrain Art',
      previewStyle: {
        background: 'linear-gradient(135deg, rgba(15, 23, 42, 0.9) 0%, rgba(51, 65, 85, 0.72) 100%)',
        boxShadow: 'inset 0 0 0 1px rgba(255, 255, 255, 0.08)',
      },
      active: selectedTool?.kind === 'tile-biome-erase',
      onClick: () => setSelectedTool({ kind: 'tile-biome-erase' }),
    },
    ...TERRAIN_BIOME_DEFINITIONS.map((biome) => ({
      label: biome.label,
      previewImage: biome.previewPath,
      active:
        (selectedTool?.kind === 'tile-biome' || selectedTool?.kind === 'tile-biome-region')
        && selectedTool.biome === biome.id,
      onClick: () => setSelectedTool({
        kind: selectedTool?.kind === 'tile-biome-region' ? 'tile-biome-region' : 'tile-biome',
        biome: biome.id as AdminBiomeBrush,
      }),
    })),
  ].filter((brush) => matchesTileEditorSearch(brush.label, tileEditorSearchQuery));

  section.appendChild(createBrushTileGrid(terrainBrushes));
  appendNoResultsMessage(section, terrainBrushes.length === 0);
  content.appendChild(section);
}
