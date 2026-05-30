import type { MapDefinition, PathCell } from '../../model/gamestate/GameState';
import type { PathTileAtlasDefinition, PathTileAtlasId } from '../pathTileRegistry';
import {
  CLIFF_EDGE_EXTENSION_TILE_OFFSET,
  CLIFF_INNER_CORNER_TILE_OFFSET,
  CLIFF_T_JUNCTION_TILE_OFFSET,
  getPathTileTextureSync,
} from '../pathTileRegistry';
import { resolveHexPathBrushMask } from './hexPathBrushCatalog';
import type {
  NeighborRetilePatchEntry,
  PathAutotiler,
  PathTileNeighborStatus,
  PathTileRecommendation,
  PathTileRenderTile,
} from './pathAutotilerTypes';
import { hasPathBorderContinuation } from './pathBorderContinuations';
import { decodeFixedPathVariantId } from './pathManualVariant';
import { findAtlasLayer, getPathAutotileProfile, isWithinMap } from './pathTileState';
import { legacyPathAutotiler } from './legacyPathAutotiler';
import { resolveSquarePathBrushShape } from './squarePathProcedural';
import {
  resolveTrianglePathBrush,
  resolveTrianglePathBrushMask,
  resolveTriangleVariantMask,
  type TrianglePathFillCorner,
} from './trianglePathProcedural';
import { renderPathTileSpec } from './canvasPathRenderer';
import { resolveHexSvgVectorTile } from './hexSvgVectorTile';
import { resolveSquareVectorTile } from './squareVectorTile';
import type { PathTileRenderSpec, PathTileTransform, SquareCornerMasks } from './renderTypes';

type PathLayer = ReturnType<typeof findAtlasLayer>;
type PathAutotileProfileId = 'square-path-v1' | 'hex-path-v1' | 'triangle-path-v1' | 'square-cliff-3x3-v1' | 'manual-image-v1';
type SquareCliffEdgeMask = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 | 13 | 14 | 15;
type SquareCliffInnerCornerMask = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 | 13 | 14 | 15;

const HEX_NEIGHBOR_OFFSETS_EVEN = [
  { x: 0, y: -1 },
  { x: 1, y: -1 },
  { x: 1, y: 0 },
  { x: 0, y: 1 },
  { x: -1, y: 0 },
  { x: -1, y: -1 },
] as const;

const HEX_NEIGHBOR_OFFSETS_ODD = [
  { x: 0, y: -1 },
  { x: 1, y: 0 },
  { x: 1, y: 1 },
  { x: 0, y: 1 },
  { x: -1, y: 1 },
  { x: -1, y: 0 },
] as const;

type Quadrant = keyof SquareCornerMasks;

interface PathAutotileProfile {
  readonly id: PathAutotileProfileId;
  recommendAt(
    map: MapDefinition,
    atlasId: PathTileAtlasId,
    x: number,
    y: number,
    overrides?: ReadonlyMap<string, boolean>,
  ): PathTileRecommendation | null;
  resolveRenderSpec(
    map: MapDefinition,
    atlasId: PathTileAtlasId,
    x: number,
    y: number,
    cell: PathCell | null,
  ): PathTileRenderSpec | null;
}

function pathTileCellsEqual(left: PathCell | null, right: PathCell | null): boolean {
  if (!left || !right) {
    return left === right;
  }
  if (left.mode !== right.mode) {
    return false;
  }
  if ((left.surfaceTerrain ?? 'floor') !== (right.surfaceTerrain ?? 'floor')) {
    return false;
  }
  if (left.mode === 'autotile' || right.mode === 'autotile') {
    return true;
  }
  return left.variantId === right.variantId
    && (left.flipHorizontal === true) === (right.flipHorizontal === true)
    && (left.flipVertical === true) === (right.flipVertical === true)
    && (left.rotationSteps ?? 0) === (right.rotationSteps ?? 0);
}

function hasPathTileCell(cell: PathCell | null | undefined): boolean {
  return cell !== null && cell !== undefined;
}

function isOccupied(
  map: MapDefinition,
  atlasId: PathTileAtlasId,
  layer: PathLayer,
  selfX: number,
  selfY: number,
  targetX: number,
  targetY: number,
  overrides?: ReadonlyMap<string, boolean>,
): boolean {
  const override = overrides?.get(`${targetX},${targetY}`);
  if (typeof override === 'boolean') {
    return override;
  }
  if (targetX === selfX && targetY === selfY) {
    return true;
  }
  if (!isWithinMap(map, targetX, targetY)) {
    return hasPathBorderContinuation(map.pathBorderContinuations, atlasId, targetX, targetY);
  }
  return hasPathTileCell(layer?.data[(targetY * map.width) + targetX] ?? null);
}

function encodeCornerMask(
  topLeft: boolean,
  topRight: boolean,
  bottomLeft: boolean,
  bottomRight: boolean,
): number {
  return Number(topLeft)
    | (Number(topRight) << 1)
    | (Number(bottomLeft) << 2)
    | (Number(bottomRight) << 3);
}

function squareNeighborStatus(
  map: MapDefinition,
  atlasId: PathTileAtlasId,
  x: number,
  y: number,
  overrides?: ReadonlyMap<string, boolean>,
): PathTileNeighborStatus | null {
  if (getPathAutotileProfile(map, atlasId) !== 'square-path-v1' || !isWithinMap(map, x, y)) {
    return null;
  }
  const layer = findAtlasLayer(map, atlasId);
  return {
    north: isOccupied(map, atlasId, layer, x, y, x, y - 1, overrides),
    east: isOccupied(map, atlasId, layer, x, y, x + 1, y, overrides),
    south: isOccupied(map, atlasId, layer, x, y, x, y + 1, overrides),
    west: isOccupied(map, atlasId, layer, x, y, x - 1, y, overrides),
    northWest: isOccupied(map, atlasId, layer, x, y, x - 1, y - 1, overrides),
    northEast: isOccupied(map, atlasId, layer, x, y, x + 1, y - 1, overrides),
    southEast: isOccupied(map, atlasId, layer, x, y, x + 1, y + 1, overrides),
    southWest: isOccupied(map, atlasId, layer, x, y, x - 1, y + 1, overrides),
  };
}

function squareCornerMasks(
  map: MapDefinition,
  atlasId: PathTileAtlasId,
  x: number,
  y: number,
): SquareCornerMasks | null {
  if (getPathAutotileProfile(map, atlasId) !== 'square-path-v1' || !isWithinMap(map, x, y)) {
    return null;
  }
  const layer = findAtlasLayer(map, atlasId);
  return {
    northWest: encodeCornerMask(
      isOccupied(map, atlasId, layer, x, y, x - 1, y - 1),
      isOccupied(map, atlasId, layer, x, y, x, y - 1),
      isOccupied(map, atlasId, layer, x, y, x - 1, y),
      true,
    ),
    northEast: encodeCornerMask(
      isOccupied(map, atlasId, layer, x, y, x, y - 1),
      isOccupied(map, atlasId, layer, x, y, x + 1, y - 1),
      true,
      isOccupied(map, atlasId, layer, x, y, x + 1, y),
    ),
    southWest: encodeCornerMask(
      isOccupied(map, atlasId, layer, x, y, x - 1, y),
      true,
      isOccupied(map, atlasId, layer, x, y, x - 1, y + 1),
      isOccupied(map, atlasId, layer, x, y, x, y + 1),
    ),
    southEast: encodeCornerMask(
      true,
      isOccupied(map, atlasId, layer, x, y, x + 1, y),
      isOccupied(map, atlasId, layer, x, y, x, y + 1),
      isOccupied(map, atlasId, layer, x, y, x + 1, y + 1),
    ),
  };
}

function squareMasksFromBrushIndex(tileIndex: number): SquareCornerMasks | null {
  const brushShape = resolveSquarePathBrushShape(tileIndex);
  if (!brushShape) {
    return null;
  }
  return {
    northWest: encodeCornerMask(brushShape.northWest, brushShape.north, brushShape.west, true),
    northEast: encodeCornerMask(brushShape.north, brushShape.northEast, true, brushShape.east),
    southWest: encodeCornerMask(brushShape.west, true, brushShape.southWest, brushShape.south),
    southEast: encodeCornerMask(true, brushShape.east, brushShape.south, brushShape.southEast),
  };
}

function hexNeighborOffsets(x: number): readonly { readonly x: number; readonly y: number }[] {
  return (x & 1) === 1 ? HEX_NEIGHBOR_OFFSETS_ODD : HEX_NEIGHBOR_OFFSETS_EVEN;
}

function buildHexNeighborMask(
  map: MapDefinition,
  atlasId: PathTileAtlasId,
  x: number,
  y: number,
  overrides?: ReadonlyMap<string, boolean>,
): number | null {
  if (getPathAutotileProfile(map, atlasId) !== 'hex-path-v1' || !isWithinMap(map, x, y)) {
    return null;
  }
  const layer = findAtlasLayer(map, atlasId);
  let mask = 0;
  const offsets = hexNeighborOffsets(x);
  for (let bit = 0; bit < offsets.length; bit += 1) {
    const offset = offsets[bit];
    if (isOccupied(map, atlasId, layer, x, y, x + offset.x, y + offset.y, overrides)) {
      mask |= (1 << bit);
    }
  }
  return mask;
}

function buildTriangleNeighborMask(
  map: MapDefinition,
  atlasId: PathTileAtlasId,
  x: number,
  y: number,
  overrides?: ReadonlyMap<string, boolean>,
): number | null {
  if (getPathAutotileProfile(map, atlasId) !== 'triangle-path-v1' || !isWithinMap(map, x, y)) {
    return null;
  }
  const layer = findAtlasLayer(map, atlasId);
  let mask = 0;
  const up = ((x + y) & 1) === 0;
  if (!up && isOccupied(map, atlasId, layer, x, y, x, y - 1, overrides)) {
    mask |= 1;
  }
  if (isOccupied(map, atlasId, layer, x, y, x + 1, y, overrides)) {
    mask |= 2;
  }
  if (up && isOccupied(map, atlasId, layer, x, y, x, y + 1, overrides)) {
    mask |= 4;
  }
  if (isOccupied(map, atlasId, layer, x, y, x - 1, y, overrides)) {
    mask |= 8;
  }
  return mask;
}

function resolveSquareCliff3x3TileIndex(
  map: MapDefinition,
  atlasId: PathTileAtlasId,
  x: number,
  y: number,
  overrides?: ReadonlyMap<string, boolean>,
): number | null {
  const exposedMask = resolveSquareCliff3x3ExposedMask(map, atlasId, x, y, overrides);
  if (exposedMask === null) {
    return null;
  }
  if (exposedMask === 0) {
    const innerCornerMask = resolveSquareCliff3x3InnerCornerMask(map, atlasId, x, y, overrides);
    if (innerCornerMask === 5) {
      return CLIFF_T_JUNCTION_TILE_OFFSET;
    }
    if (innerCornerMask === 10) {
      return CLIFF_T_JUNCTION_TILE_OFFSET + 1;
    }
    if (innerCornerMask !== null && innerCornerMask !== 0) {
      return CLIFF_INNER_CORNER_TILE_OFFSET + innerCornerMask;
    }
  }
  if (exposedMask === 11) {
    return CLIFF_EDGE_EXTENSION_TILE_OFFSET;
  }
  if (exposedMask === 14) {
    return CLIFF_EDGE_EXTENSION_TILE_OFFSET + 1;
  }
  if (exposedMask === 15) {
    return CLIFF_EDGE_EXTENSION_TILE_OFFSET + 2;
  }
  if (exposedMask === 10) {
    return CLIFF_EDGE_EXTENSION_TILE_OFFSET + 3;
  }
  return resolveSquareCliff3x3TileIndexForExposedMask(exposedMask);
}

function resolveSquareCliff3x3ExposedMask(
  map: MapDefinition,
  atlasId: PathTileAtlasId,
  x: number,
  y: number,
  overrides?: ReadonlyMap<string, boolean>,
): SquareCliffEdgeMask | null {
  if (!isWithinMap(map, x, y)) {
    return null;
  }
  const layer = findAtlasLayer(map, atlasId);
  const north = isOccupied(map, atlasId, layer, x, y, x, y - 1, overrides);
  const east = isOccupied(map, atlasId, layer, x, y, x + 1, y, overrides);
  const south = isOccupied(map, atlasId, layer, x, y, x, y + 1, overrides);
  const west = isOccupied(map, atlasId, layer, x, y, x - 1, y, overrides);
  const exposedMask = (
    (north ? 0 : 1)
    | (east ? 0 : 2)
    | (south ? 0 : 4)
    | (west ? 0 : 8)
  ) as SquareCliffEdgeMask;
  return exposedMask;
}

function resolveSquareCliff3x3InnerCornerMask(
  map: MapDefinition,
  atlasId: PathTileAtlasId,
  x: number,
  y: number,
  overrides?: ReadonlyMap<string, boolean>,
): SquareCliffInnerCornerMask | null {
  if (!isWithinMap(map, x, y)) {
    return null;
  }
  const layer = findAtlasLayer(map, atlasId);
  const north = isOccupied(map, atlasId, layer, x, y, x, y - 1, overrides);
  const east = isOccupied(map, atlasId, layer, x, y, x + 1, y, overrides);
  const south = isOccupied(map, atlasId, layer, x, y, x, y + 1, overrides);
  const west = isOccupied(map, atlasId, layer, x, y, x - 1, y, overrides);
  if (!north || !east || !south || !west) {
    return 0;
  }
  const northWest = isOccupied(map, atlasId, layer, x, y, x - 1, y - 1, overrides);
  const northEast = isOccupied(map, atlasId, layer, x, y, x + 1, y - 1, overrides);
  const southWest = isOccupied(map, atlasId, layer, x, y, x - 1, y + 1, overrides);
  const southEast = isOccupied(map, atlasId, layer, x, y, x + 1, y + 1, overrides);
  return (
    (northWest ? 0 : 1)
    | (northEast ? 0 : 2)
    | (southWest ? 0 : 4)
    | (southEast ? 0 : 8)
  ) as SquareCliffInnerCornerMask;
}

function resolveSquareCliff3x3TileIndexForExposedMask(mask: SquareCliffEdgeMask): number {
  // Atlas layout:
  // 0 top-left, 1 top-center, 2 top-right,
  // 3 middle-left, 4 middle-center, 5 middle-right,
  // 6 bottom-left, 7 bottom-center, 8 bottom-right.
  switch (mask) {
    case 0:
      return 4;
    case 1:
      return 1;
    case 2:
      return 5;
    case 3:
      return 2;
    case 4:
      return 7;
    case 6:
      return 8;
    case 8:
      return 3;
    case 9:
      return 0;
    case 12:
      return 6;
    case 15:
      return 4;
    default:
      return resolveSquareCliff3x3FallbackTileIndex(mask);
  }
}

function resolveSquareCliff3x3FallbackTileIndex(mask: SquareCliffEdgeMask): number {
  if ((mask & 4) !== 0) {
    if ((mask & 8) !== 0) {
      return 6;
    }
    if ((mask & 2) !== 0) {
      return 8;
    }
    return 7;
  }
  if ((mask & 1) !== 0) {
    if ((mask & 8) !== 0) {
      return 0;
    }
    if ((mask & 2) !== 0) {
      return 2;
    }
    return 1;
  }
  if ((mask & 8) !== 0) {
    return 3;
  }
  if ((mask & 2) !== 0) {
    return 5;
  }
  return 4;
}

function buildTriangleRightHexagonCoords(x: number, y: number): readonly { readonly x: number; readonly y: number }[] {
  const up = ((x + y) & 1) === 0;
  const topRowY = up ? y : (y - 1);
  const bottomRowY = topRowY + 1;
  return [
    { x, y: topRowY },
    { x: x + 1, y: topRowY },
    { x: x + 2, y: topRowY },
    { x, y: bottomRowY },
    { x: x + 1, y: bottomRowY },
    { x: x + 2, y: bottomRowY },
  ];
}

function buildTriangleLeftHexagonCoords(x: number, y: number): readonly { readonly x: number; readonly y: number }[] {
  const up = ((x + y) & 1) === 0;
  const topRowY = up ? y : (y - 1);
  const bottomRowY = topRowY + 1;
  return [
    { x: x - 2, y: topRowY },
    { x: x - 1, y: topRowY },
    { x, y: topRowY },
    { x: x - 2, y: bottomRowY },
    { x: x - 1, y: bottomRowY },
    { x, y: bottomRowY },
  ];
}

function buildTriangleApexHexagonCoords(x: number, y: number): readonly { readonly x: number; readonly y: number }[] {
  const up = ((x + y) & 1) === 0;
  const topRowY = up ? (y - 1) : y;
  const bottomRowY = topRowY + 1;
  return [
    { x: x - 1, y: topRowY },
    { x, y: topRowY },
    { x: x + 1, y: topRowY },
    { x: x - 1, y: bottomRowY },
    { x, y: bottomRowY },
    { x: x + 1, y: bottomRowY },
  ];
}

function areTriangleCellsOccupied(
  map: MapDefinition,
  atlasId: PathTileAtlasId,
  coords: readonly { readonly x: number; readonly y: number }[],
): boolean {
  const layer = findAtlasLayer(map, atlasId);
  return coords.every(({ x, y }) =>
    isWithinMap(map, x, y)
    && layer?.data[(y * map.width) + x] !== null
  );
}

function resolveTriangleHexagonFillCorners(
  map: MapDefinition,
  atlasId: PathTileAtlasId,
  x: number,
  y: number,
  mask: number,
): readonly TrianglePathFillCorner[] {
  const up = ((x + y) & 1) === 0;
  const corners: TrianglePathFillCorner[] = [];
  const rightPairPresent = up ? ((mask & 2) !== 0 && (mask & 4) !== 0) : ((mask & 1) !== 0 && (mask & 2) !== 0);
  const leftPairPresent = up ? ((mask & 4) !== 0 && (mask & 8) !== 0) : ((mask & 8) !== 0 && (mask & 1) !== 0);
  const apexPairPresent = (mask & 2) !== 0 && (mask & 8) !== 0;
  if (rightPairPresent && areTriangleCellsOccupied(map, atlasId, buildTriangleRightHexagonCoords(x, y))) {
    corners.push('right');
  }
  if (leftPairPresent && areTriangleCellsOccupied(map, atlasId, buildTriangleLeftHexagonCoords(x, y))) {
    corners.push('left');
  }
  if (apexPairPresent && areTriangleCellsOccupied(map, atlasId, buildTriangleApexHexagonCoords(x, y))) {
    corners.push('apex');
  }
  return corners;
}

function buildTransform(cell: Extract<PathCell, { readonly mode: 'fixed' }> | null, applyCellTransform: boolean): PathTileTransform {
  return {
    rotationSteps: cell?.rotationSteps ?? 0,
    flipHorizontal: cell?.flipHorizontal === true,
    flipVertical: cell?.flipVertical === true,
    applyCellTransform,
  };
}

const squarePathProfile: PathAutotileProfile = {
  id: 'square-path-v1',
  recommendAt(map, atlasId, x, y, overrides) {
    const signature = squareNeighborStatus(map, atlasId, x, y, overrides);
    return signature ? legacyPathAutotiler.recommendForNeighborStatus(signature) : null;
  },
  resolveRenderSpec(map, atlasId, x, y, cell) {
    if (!cell || !isWithinMap(map, x, y)) {
      return null;
    }
    if (cell.mode === 'fixed') {
      const fixedVariant = decodeFixedPathVariantId(map.gridType, cell.variantId);
      if (!fixedVariant) {
        return null;
      }
      const masks = squareMasksFromBrushIndex(fixedVariant.brushIndex);
      return masks ? {
        kind: 'square-mask',
        atlasId,
        masks,
        transform: buildTransform(cell, true),
      } : null;
    }
    const masks = squareCornerMasks(map, atlasId, x, y);
    return masks ? {
      kind: 'square-mask',
      atlasId,
      masks,
      transform: buildTransform(null, false),
    } : null;
  },
};

const hexPathProfile: PathAutotileProfile = {
  id: 'hex-path-v1',
  recommendAt(map, atlasId, x, y, overrides) {
    const mask = buildHexNeighborMask(map, atlasId, x, y, overrides);
    return mask === null ? null : {
      tileIndex: mask,
      flipHorizontal: false,
      flipVertical: false,
      rotationSteps: 0,
    };
  },
  resolveRenderSpec(map, atlasId, x, y, cell) {
    if (!cell || !isWithinMap(map, x, y)) {
      return null;
    }
    if (cell.mode === 'fixed') {
      const fixedVariant = decodeFixedPathVariantId(map.gridType, cell.variantId);
      if (!fixedVariant) {
        return null;
      }
      const mask = resolveHexPathBrushMask(fixedVariant.brushIndex);
      return mask === null ? null : {
        kind: 'hex-mask',
        atlasId,
        mask,
        transform: buildTransform(cell, true),
      };
    }
    const mask = buildHexNeighborMask(map, atlasId, x, y);
    return mask === null ? null : {
      kind: 'hex-mask',
      atlasId,
      mask,
      transform: buildTransform(null, false),
    };
  },
};

const trianglePathProfile: PathAutotileProfile = {
  id: 'triangle-path-v1',
  recommendAt(map, atlasId, x, y, overrides) {
    const mask = buildTriangleNeighborMask(map, atlasId, x, y, overrides);
    return mask === null ? null : {
      tileIndex: mask,
      flipHorizontal: false,
      flipVertical: false,
      rotationSteps: 0,
    };
  },
  resolveRenderSpec(map, atlasId, x, y, cell) {
    if (!cell || !isWithinMap(map, x, y)) {
      return null;
    }
    const up = ((x + y) & 1) === 0;
    if (cell.mode === 'fixed') {
      const fixedVariant = decodeFixedPathVariantId(map.gridType, cell.variantId);
      if (!fixedVariant) {
        return null;
      }
      const brush = resolveTrianglePathBrush(fixedVariant.brushIndex);
      if (!brush) {
        return null;
      }
      if (brush.kind === 'variant') {
        return {
          kind: 'triangle-mask',
          atlasId,
          mask: resolveTriangleVariantMask(brush.variant, up),
          up,
          variant: brush.variant,
          fillCorners: [],
          transform: buildTransform(cell, true),
        };
      }
      const mask = resolveTrianglePathBrushMask(brush.mask);
      return mask === null ? null : {
        kind: 'triangle-mask',
        atlasId,
        mask,
        up,
        variant: null,
        fillCorners: [],
        transform: buildTransform(cell, true),
      };
    }
    const mask = buildTriangleNeighborMask(map, atlasId, x, y);
    return mask === null ? null : {
      kind: 'triangle-mask',
      atlasId,
      mask,
      up,
      variant: null,
      fillCorners: resolveTriangleHexagonFillCorners(map, atlasId, x, y, mask),
      transform: buildTransform(null, false),
    };
  },
};

const squareCliffProfile: PathAutotileProfile = {
  id: 'square-cliff-3x3-v1',
  recommendAt(map, atlasId, x, y, overrides) {
    if (map.gridType !== 'square') {
      return null;
    }
    const tileIndex = resolveSquareCliff3x3TileIndex(map, atlasId, x, y, overrides);
    return tileIndex === null ? null : {
      tileIndex,
      flipHorizontal: false,
      flipVertical: false,
      rotationSteps: 0,
    };
  },
  resolveRenderSpec() {
    return null;
  },
};

function resolveProfile(map: MapDefinition, atlasId: PathTileAtlasId): PathAutotileProfile | null {
  const profile = getPathAutotileProfile(map, atlasId);
  if (profile === squarePathProfile.id) {
    return squarePathProfile;
  }
  if (profile === hexPathProfile.id) {
    return hexPathProfile;
  }
  if (profile === trianglePathProfile.id) {
    return trianglePathProfile;
  }
  if (profile === squareCliffProfile.id) {
    return squareCliffProfile;
  }
  return null;
}

function toLegacyRenderTile(spec: PathTileRenderSpec, atlas: PathTileAtlasDefinition): PathTileRenderTile {
  if (spec.kind === 'square-mask') {
    return resolveSquareVectorTile(spec.atlasId, spec.masks);
  }
  if (spec.kind === 'hex-mask' && (spec.atlasId === 'dirt' || spec.atlasId === 'water')) {
    return resolveHexSvgVectorTile(spec.atlasId, spec.mask);
  }
  const image = renderPathTileSpec(spec, atlas);
  return {
    kind: 'image',
    image,
    applyCellTransform: spec.transform.applyCellTransform,
  };
}

export const pathAutotiler2: PathAutotiler = {
  id: 'profile-aware-v3',

  recommendAt(map, atlasId, x, y): PathTileRecommendation | null {
    return resolveProfile(map, atlasId)?.recommendAt(map, atlasId, x, y) ?? null;
  },

  recommendForNeighborStatus(signature: PathTileNeighborStatus): PathTileRecommendation {
    return legacyPathAutotiler.recommendForNeighborStatus(signature);
  },

  buildNeighborRetilePatch(
    map: MapDefinition,
    _atlasId: PathTileAtlasId,
    centerX: number,
    centerY: number,
    centerCell: PathCell | null,
  ): NeighborRetilePatchEntry[] {
    if (!isWithinMap(map, centerX, centerY)) {
      return [];
    }
    return [{ x: centerX, y: centerY, cell: centerCell }];
  },

  buildNeighborFreezePatch(): NeighborRetilePatchEntry[] {
    return [];
  },

  buildGhostBorderRetilePatch(): NeighborRetilePatchEntry[] {
    return [];
  },

  resolveRenderTile(
    map: MapDefinition,
    atlasId: PathTileAtlasId,
    x: number,
    y: number,
    cell: PathCell | null,
    atlas: PathTileAtlasDefinition,
  ): PathTileRenderTile | null {
    if (atlas.autotileProfile === 'manual-image-v1') {
      const brushCount = atlas.columns * atlas.rows;
      const tileIndex = cell?.mode === 'fixed'
        ? decodeFixedPathVariantId(map.gridType, cell.variantId, brushCount)?.brushIndex ?? null
        : null;
      return tileIndex === null ? null : {
        kind: 'atlas-cell',
        tileIndex,
        flipHorizontal: cell?.flipHorizontal === true,
        flipVertical: cell?.flipVertical === true,
        rotationSteps: cell?.rotationSteps ?? 0,
      };
    }
    if (atlas.autotileProfile === 'square-cliff-3x3-v1') {
      if (map.gridType !== 'square') {
        return null;
      }
      const brushCount = atlas.columns * atlas.rows;
      const exposedMask = cell?.mode === 'fixed'
        ? null
        : resolveSquareCliff3x3ExposedMask(map, atlasId, x, y);
      const fixedTileIndex = cell?.mode === 'fixed'
        ? decodeFixedPathVariantId(map.gridType, cell.variantId, brushCount)?.brushIndex ?? null
        : null;
      const tileIndex = cell?.mode === 'fixed'
        ? fixedTileIndex !== null && fixedTileIndex >= 0 && fixedTileIndex < brushCount
          ? fixedTileIndex
          : null
        : resolveSquareCliff3x3TileIndex(map, atlasId, x, y);
      if (cell?.mode !== 'fixed' && tileIndex !== null && tileIndex >= brushCount) {
        return null;
      }
      if (
        cell?.mode !== 'fixed'
        && exposedMask === 0
        && tileIndex === 4
      ) {
        return null;
      }
      return tileIndex === null ? null : {
        kind: 'atlas-cell',
        tileIndex,
        flipHorizontal: cell?.mode === 'fixed'
          ? cell.flipHorizontal === true
          : false,
        flipVertical: cell?.mode === 'fixed'
          ? cell.flipVertical === true
          : false,
        rotationSteps: cell?.mode === 'fixed'
          ? cell.rotationSteps ?? 0
          : 0,
      };
    }
    const profile = resolveProfile(map, atlasId);
    const spec = profile?.resolveRenderSpec(map, atlasId, x, y, cell) ?? null;
    return spec ? toLegacyRenderTile(spec, atlas) : null;
  },
};
