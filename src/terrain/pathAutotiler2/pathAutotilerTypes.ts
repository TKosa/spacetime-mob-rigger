import type { MapDefinition, PathTileCell } from '../../model/gamestate/GameState';
import type { PathTileAtlasDefinition, PathTileAtlasId } from '../pathTileRegistry';

export interface PathTileNeighborStatus {
  readonly north: boolean;
  readonly east: boolean;
  readonly south: boolean;
  readonly west: boolean;
  readonly northWest: boolean;
  readonly northEast: boolean;
  readonly southEast: boolean;
  readonly southWest: boolean;
}

export interface PathTileRecommendation {
  readonly tileIndex: number;
  readonly flipHorizontal: boolean;
  readonly flipVertical: boolean;
  readonly rotationSteps: number;
}

export interface NeighborRetilePatchEntry {
  readonly x: number;
  readonly y: number;
  readonly cell: PathTileCell | null;
}

export type PathTileRenderTile =
  | {
    readonly kind: 'atlas-cell';
    readonly tileIndex: number;
    readonly flipHorizontal: boolean;
    readonly flipVertical: boolean;
    readonly rotationSteps: number;
  }
  | {
    readonly kind: 'image';
    readonly image: CanvasImageSource;
    readonly applyCellTransform?: boolean;
  }
  | {
    readonly kind: 'vector';
    readonly draw: (context: CanvasRenderingContext2D, drawWidth: number, drawHeight: number) => void;
    readonly applyCellTransform?: boolean;
  };

export interface PathAutotiler {
  readonly id: string;
  recommendAt(
    map: MapDefinition,
    atlasId: PathTileAtlasId,
    x: number,
    y: number,
  ): PathTileRecommendation | null;
  recommendForNeighborStatus(signature: PathTileNeighborStatus): PathTileRecommendation;
  buildNeighborRetilePatch(
    map: MapDefinition,
    atlasId: PathTileAtlasId,
    centerX: number,
    centerY: number,
    centerCell: PathTileCell | null,
  ): NeighborRetilePatchEntry[];
  buildNeighborFreezePatch(
    map: MapDefinition,
    atlasId: PathTileAtlasId,
    centerX: number,
    centerY: number,
  ): NeighborRetilePatchEntry[];
  buildGhostBorderRetilePatch(
    map: MapDefinition,
    atlasId: PathTileAtlasId,
    ghostX: number,
    ghostY: number,
    ghostActive: boolean,
  ): NeighborRetilePatchEntry[];
  resolveRenderTile(
    map: MapDefinition,
    atlasId: PathTileAtlasId,
    x: number,
    y: number,
    cell: PathTileCell | null,
    atlas: PathTileAtlasDefinition,
    atlasImage: HTMLImageElement | null,
  ): PathTileRenderTile | null;
}
