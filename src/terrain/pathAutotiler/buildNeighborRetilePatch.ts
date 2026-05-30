import type { MapDefinition, PathTileCell } from '../../model/gamestate/GameState';
import type { PathTileAtlasId } from '../pathTileRegistry';
import { pathAutotiler } from './activePathAutotiler';
import type { NeighborRetilePatchEntry } from './PathAutotiler';

export function buildNeighborRetilePatch(
  map: MapDefinition,
  atlasId: PathTileAtlasId,
  centerX: number,
  centerY: number,
  centerCell: PathTileCell | null,
): NeighborRetilePatchEntry[] {
  return pathAutotiler.buildNeighborRetilePatch(map, atlasId, centerX, centerY, centerCell);
}
