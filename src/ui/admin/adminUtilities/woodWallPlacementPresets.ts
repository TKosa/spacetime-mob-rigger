import type { VisualAssetDefinition } from '../../../visualAssets/catalog';
import type { AdminToolSelection } from '../types';

export interface WoodWallPlacementPreset {
  readonly id: string;
  readonly label: string;
  readonly assetId: string;
  readonly offsetX: number;
  readonly offsetY: number;
  readonly stretchX: number;
  readonly stretchY: number;
  readonly sortOrder: number;
}

export const WOOD_WALL_PLACEMENT_PRESETS: readonly WoodWallPlacementPreset[] = [
  {
    id: 'wood-wall-horizontal',
    label: 'Wood Wall Horizontal',
    assetId: 'decal.wood_wall.source_horizontal_wall',
    offsetX: 0,
    offsetY: 0,
    stretchX: 1,
    stretchY: 1,
    sortOrder: 0,
  },
  {
    id: 'wood-wall-vertical',
    label: 'Wood Wall Vertical',
    assetId: 'decal.wood_wall.source_vertical_wall',
    offsetX: 0,
    offsetY: 0,
    stretchX: 1,
    stretchY: 1,
    sortOrder: 1,
  },
  {
    id: 'wood-wall-pillar',
    label: 'Wood Wall Pillar',
    assetId: 'decal.wood_wall.source_pillar',
    offsetX: 0,
    offsetY: 0,
    stretchX: 1,
    stretchY: 1,
    sortOrder: 1,
  },
  {
    id: 'wood-wall-pillar-top',
    label: 'Wood Wall Pillar Top',
    assetId: 'decal.wood_wall.source_pillar_top',
    offsetX: 0,
    offsetY: 0,
    stretchX: 1,
    stretchY: 1,
    sortOrder: 2,
  },
];

export function getWoodWallPlacementPresetsForAsset(assetId: string): readonly WoodWallPlacementPreset[] {
  return WOOD_WALL_PLACEMENT_PRESETS.filter((preset) => preset.assetId === assetId);
}

export function getWoodWallPresetPreviewAssetIds(): Set<string> {
  return new Set(WOOD_WALL_PLACEMENT_PRESETS.map((preset) => preset.assetId));
}

export function applyWoodWallPresetToVisualSelection(
  selection: Extract<AdminToolSelection, { kind: 'map-visual-object-place' }>,
  preset: WoodWallPlacementPreset | null,
): Extract<AdminToolSelection, { kind: 'map-visual-object-place' }> {
  if (!preset) {
    return selection;
  }
  return {
    ...selection,
    assetId: preset.assetId,
    sortOrder: preset.sortOrder,
    offsetX: preset.offsetX,
    offsetY: preset.offsetY,
    stretchX: preset.stretchX,
    stretchY: preset.stretchY,
    flipHorizontal: false,
    flipVertical: false,
  };
}

export function isWoodWallPresetAsset(asset: VisualAssetDefinition): boolean {
  return WOOD_WALL_PLACEMENT_PRESETS.some((preset) => preset.assetId === asset.id);
}
