import type { PathTileAtlasId } from '../pathTileRegistry';
import type { TrianglePathFillCorner } from './trianglePathProcedural';

export interface PathTileTransform {
  readonly rotationSteps: number;
  readonly flipHorizontal: boolean;
  readonly flipVertical: boolean;
  readonly applyCellTransform: boolean;
}

export interface SquareCornerMasks {
  readonly northWest: number;
  readonly northEast: number;
  readonly southWest: number;
  readonly southEast: number;
}

export type PathTileRenderSpec =
  | {
    readonly kind: 'square-mask';
    readonly atlasId: PathTileAtlasId;
    readonly masks: SquareCornerMasks;
    readonly transform: PathTileTransform;
  }
  | {
    readonly kind: 'hex-mask';
    readonly atlasId: PathTileAtlasId;
    readonly mask: number;
    readonly transform: PathTileTransform;
  }
  | {
    readonly kind: 'triangle-mask';
    readonly atlasId: PathTileAtlasId;
    readonly mask: number;
    readonly up: boolean;
    readonly variant: 'two-arm-trapeze' | 'three-arm-trapeze' | null;
    readonly fillCorners: readonly TrianglePathFillCorner[];
    readonly transform: PathTileTransform;
  };
