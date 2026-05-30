import type { GameState, TilePosition } from '../model/gamestate/GameState';
import { WorldSurface } from '../model/world/WorldSurface';
import {
  findMovePathOnWorld,
  getEffectiveMoveDistanceOnWorld,
} from './movementPathfinding';

export class WorldMovementPlanner {
  private readonly worldSurface: WorldSurface;

  public constructor(private readonly gameState: GameState) {
    this.worldSurface = new WorldSurface(gameState);
  }

  public normalizeMoveTarget(target: TilePosition): TilePosition {
    return target;
  }

  public resolveMoveSteps(target: TilePosition): TilePosition[] | null {
    const map = this.worldSurface.getCurrentMap();
    const grid = this.gameState.getGrid();
    const start = this.gameState.getQueueCursor();
    const moveDistance = this.gameState.getMoveDistance();

    if (!this.worldSurface.isWithinWorldWindow(target)) {
      return null;
    }
    const targetTile = this.worldSurface.getTile(target);
    if (!targetTile || !targetTile.walkable) {
      return null;
    }
    const effectiveMoveDistance = getEffectiveMoveDistanceOnWorld(
      {
        isPathTile: (position) => this.worldSurface.getTile(position)?.terrain === 'path',
      },
      start,
      moveDistance,
    );
    return findMovePathOnWorld(
      {
        gridType: map.gridType,
        grid,
        isWithinBounds: (position) => this.worldSurface.isWithinWorldWindow(position),
        isWalkable: (position) => this.worldSurface.isWorldTileWalkable(position),
        isPathTile: (position) => this.worldSurface.getTile(position)?.terrain === 'path',
      },
      start,
      target,
      moveDistance,
    );
  }
}
