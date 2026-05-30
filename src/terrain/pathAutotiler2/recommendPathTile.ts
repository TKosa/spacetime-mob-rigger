import type { MapDefinition } from '../../model/gamestate/GameState';
import type { PathTileAtlasId } from '../pathTileRegistry';
import type { PathTileNeighborStatus, PathTileRecommendation } from './pathAutotilerTypes';
import { pathAutotiler } from './activePathAutotiler';

export function recommendPathTileAt(
  map: MapDefinition,
  atlasId: PathTileAtlasId,
  x: number,
  y: number,
): PathTileRecommendation | null {
  return pathAutotiler.recommendAt(map, atlasId, x, y);
}

export function recommendPathTileForNeighborStatus(signature: PathTileNeighborStatus): PathTileRecommendation {
  return pathAutotiler.recommendForNeighborStatus(signature);
}
