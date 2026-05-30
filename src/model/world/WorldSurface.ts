import type {
  ChunkWindowChunk,
  GameState,
  MapDefinition,
  TileData,
  TilePosition,
  WorldWindowBounds,
} from '../gamestate/GameState';
import {
  asSceneLocalTilePosition,
  asWorldTilePosition,
  toTilePosition,
  type SceneLocalTilePosition,
  type WorldTilePosition,
} from './coordinates';

export interface WorldSurfaceBounds {
  readonly minX: number;
  readonly minY: number;
  readonly maxX: number;
  readonly maxY: number;
}

export class WorldSurface {
  public constructor(private readonly gameState: GameState) {}

  public getCurrentMap(): MapDefinition {
    return this.gameState.getMap();
  }

  public getCurrentMapId(): string {
    return this.gameState.getCurrentMapId();
  }

  public getChunkWindowChunks(): ReadonlyArray<ChunkWindowChunk> {
    return this.gameState.getChunkWindowChunks();
  }

  public getWorldWindowBounds(): WorldWindowBounds | null {
    return this.gameState.getWorldWindowBounds();
  }

  public getTile(position: WorldTilePosition | SceneLocalTilePosition | TilePosition): TileData | null {
    return this.gameState.getWorldTile(toTilePosition(position));
  }

  public getBounds(): WorldSurfaceBounds {
    return this.gameState.getWorldTileBounds();
  }

  public isWithinWorldWindow(position: WorldTilePosition | SceneLocalTilePosition | TilePosition): boolean {
    return this.gameState.isWithinWorldWindow(toTilePosition(position));
  }

  public isWorldTileWalkable(position: WorldTilePosition | SceneLocalTilePosition | TilePosition): boolean {
    return this.gameState.isWorldTileWalkable(toTilePosition(position));
  }

  public isSelectableMovementTile(position: TilePosition | null | undefined): boolean {
    if (!position) {
      return false;
    }
    if (this.isWithinWorldWindow(position)) {
      return true;
    }
    return this.isTileInCurrentMapBounds(position);
  }

  public toWorldPosition(position: TilePosition): WorldTilePosition {
    return asWorldTilePosition(position);
  }

  public toSceneLocalPosition(position: TilePosition): SceneLocalTilePosition {
    return asSceneLocalTilePosition(position);
  }

  public isTileInCurrentMapBounds(tile: TilePosition | null | undefined): boolean {
    if (!tile) {
      return false;
    }
    const map = this.getCurrentMap();
    return tile.x >= 0 && tile.y >= 0 && tile.x < map.width && tile.y < map.height;
  }
}
