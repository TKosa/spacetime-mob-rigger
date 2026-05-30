import { resolveSquareVectorTile } from '../../terrain/pathAutotiler2/squareVectorTile';
import type { SquareCornerMasks } from '../../terrain/pathAutotiler2/renderTypes';

const DIRT_PATH_TYPE = 1;
const WATER_PATH_TYPE = 2;

function getPathValue(pathLayer: readonly number[] | undefined, width: number, height: number, x: number, y: number): number {
  if (!pathLayer || x < 0 || y < 0 || x >= width || y >= height) {
    return 0;
  }
  const value = pathLayer[(y * width) + x];
  return typeof value === 'number' && Number.isFinite(value) ? Math.max(0, Math.floor(value)) : 0;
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

function buildCornerMasks(
  pathLayer: readonly number[] | undefined,
  width: number,
  height: number,
  x: number,
  y: number,
  pathType: number,
): SquareCornerMasks {
  const occupied = (sampleX: number, sampleY: number): boolean =>
    getPathValue(pathLayer, width, height, sampleX, sampleY) === pathType;

  return {
    northWest: encodeCornerMask(
      occupied(x - 1, y - 1),
      occupied(x, y - 1),
      occupied(x - 1, y),
      occupied(x, y),
    ),
    northEast: encodeCornerMask(
      occupied(x, y - 1),
      occupied(x + 1, y - 1),
      occupied(x, y),
      occupied(x + 1, y),
    ),
    southWest: encodeCornerMask(
      occupied(x - 1, y),
      occupied(x, y),
      occupied(x - 1, y + 1),
      occupied(x, y + 1),
    ),
    southEast: encodeCornerMask(
      occupied(x, y),
      occupied(x + 1, y),
      occupied(x, y + 1),
      occupied(x + 1, y + 1),
    ),
  };
}

function collectIntersectionPathTypes(
  pathLayer: readonly number[] | undefined,
  width: number,
  height: number,
  x: number,
  y: number,
): number[] {
  const values = new Set<number>();
  for (const [dx, dy] of [[0, 0], [1, 0], [0, 1], [1, 1]] as const) {
    const value = getPathValue(pathLayer, width, height, x + dx, y + dy);
    if (value > 0) {
      values.add(value);
    }
  }
  return Array.from(values.values()).sort((left, right) => left - right);
}

function drawSvgPathTile(
  context: CanvasRenderingContext2D,
  dx: number,
  dy: number,
  drawSize: number,
  atlasId: 'dirt' | 'water',
  masks: SquareCornerMasks,
): void {
  const transform = context.getTransform();
  const scaleX = Math.abs(transform.a) || 1;
  const scaleY = Math.abs(transform.d) || 1;
  const snappedX = Math.round(dx * scaleX) / scaleX;
  const snappedY = Math.round(dy * scaleY) / scaleY;
  const snappedSizeX = Math.round(drawSize * scaleX) / scaleX;
  const snappedSizeY = Math.round(drawSize * scaleY) / scaleY;
  const snappedSize = Math.min(snappedSizeX, snappedSizeY);

  context.save();
  context.translate(snappedX, snappedY);
  resolveSquareVectorTile(atlasId, masks).draw(context, snappedSize, snappedSize);
  context.restore();
}

export function prepareSquarePathAtlas(_onUpdate: () => void): void {}

export function drawSquarePathOverlay(
  context: CanvasRenderingContext2D,
  params: {
    pathLayer?: readonly number[];
    mapWidth: number;
    mapHeight: number;
    tileX: number;
    tileY: number;
    drawX: number;
    drawY: number;
    drawSize: number;
  }
): void {
  const pathTypes = collectIntersectionPathTypes(
    params.pathLayer,
    params.mapWidth,
    params.mapHeight,
    params.tileX,
    params.tileY,
  );
  if (pathTypes.length === 0) {
    return;
  }

  for (const pathType of pathTypes) {
    if (pathType !== DIRT_PATH_TYPE && pathType !== WATER_PATH_TYPE) {
      continue;
    }
    drawSvgPathTile(
      context,
      params.drawX,
      params.drawY,
      params.drawSize,
      pathType === DIRT_PATH_TYPE ? 'dirt' : 'water',
      buildCornerMasks(params.pathLayer, params.mapWidth, params.mapHeight, params.tileX, params.tileY, pathType),
    );
  }
}
