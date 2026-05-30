import type { PathTileAtlasDefinition } from '../pathTileRegistry';
import { getPathTileTextureSync } from '../pathTileRegistry';
import { composeHexPathTile } from './hexPathProcedural';
import { composeSquarePathTileFromCornerMasks } from './squarePathProcedural';
import { composeTrianglePathTile } from './trianglePathProcedural';
import type { PathTileRenderSpec } from './renderTypes';

export function renderPathTileSpec(
  spec: PathTileRenderSpec,
  atlas: PathTileAtlasDefinition,
): CanvasImageSource {
  switch (spec.kind) {
    case 'square-mask':
      return composeSquarePathTileFromCornerMasks(
        spec.atlasId,
        atlas.tileSize * 2,
        spec.masks,
        getPathTileTextureSync(spec.atlasId, 'square'),
      );
    case 'hex-mask':
      return composeHexPathTile(
        spec.atlasId,
        atlas.tileSize,
        spec.mask,
        getPathTileTextureSync(spec.atlasId, 'hex'),
      );
    case 'triangle-mask':
      return composeTrianglePathTile(
        spec.atlasId,
        atlas.tileSize,
        spec.mask,
        spec.up,
        spec.variant,
        spec.fillCorners,
      );
  }
}
