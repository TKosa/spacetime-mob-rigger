import type { PathTileRenderTile } from './pathAutotilerTypes';
import { getPathTileArtStyle, type PathTileAtlasId } from '../pathArtStyles';
import { getPathTileTextureSync } from '../pathTileRegistry';
import type { SquareCornerMasks } from './renderTypes';
import rawSquarePathQuarterAtlasSvg from '../../visual-assets/paths/square_path_quarters.svg?raw';
import {
  CANONICAL_QUARTER_SIZE,
  INNER_CORNER_ARCHETYPE,
  INVERSE_INNER_CORNER_ARCHETYPE,
  OUTER_CORNER_ARCHETYPE,
  SOLID_ARCHETYPE,
  STRAIGHT_ARCHETYPE,
  getSquareQuarterRecipe,
} from './squarePathSvgGeometry';

type Quadrant = keyof SquareCornerMasks;
type QuarterLayer = 'outer' | 'inner';

interface ParsedQuarterArchetype {
  readonly outerPath: Path2D;
  readonly innerPathsByBorderWidth: ReadonlyMap<number, Path2D>;
}

let parsedQuarterArchetypes: ReadonlyMap<number, ParsedQuarterArchetype> | null = null;

export function resolveSquareVectorTile(
  atlasId: PathTileAtlasId,
  masks: SquareCornerMasks,
): PathTileRenderTile {
  return {
    kind: 'vector',
    applyCellTransform: false,
    draw(context, drawWidth, drawHeight) {
      const style = getPathTileArtStyle(atlasId);
      const textureImage = getPathTileTextureSync(atlasId, 'square');
      const tileSize = Math.min(drawWidth, drawHeight);

      if (style.borderColor) {
        drawQuarterLayer(context, atlasId, style.borderColor, style.borderWidthPx, tileSize, masks, 'outer');
      }
      drawQuarterLayer(context, atlasId, style.fillColor, style.borderWidthPx, tileSize, masks, 'inner', textureImage);
      if (style.decoration?.kind === 'flowers') {
        drawFlowerDecoration(
          context,
          drawWidth,
          drawHeight,
          `${atlasId}:${masks.northWest}:${masks.northEast}:${masks.southWest}:${masks.southEast}`,
          style.decoration.count,
          style.decoration.bloomColors,
          style.decoration.centerColor,
          style.decoration.stemColor,
        );
      }
    },
  };
}

function buildCombinedQuarterLayerPath(
  tileSize: number,
  borderWidthPx: number,
  masks: SquareCornerMasks,
  layer: QuarterLayer,
): Path2D | null {
  if (typeof Path2D === 'undefined' || typeof DOMMatrix === 'undefined' || typeof Path2D.prototype.addPath !== 'function') {
    return null;
  }
  const quarterSize = tileSize / 2;
  const combinedPath = new Path2D();

  addQuarterPathToCombinedPath(combinedPath, borderWidthPx, quarterSize, 'northWest', masks.northWest, layer);
  addQuarterPathToCombinedPath(combinedPath, borderWidthPx, quarterSize, 'northEast', masks.northEast, layer);
  addQuarterPathToCombinedPath(combinedPath, borderWidthPx, quarterSize, 'southWest', masks.southWest, layer);
  addQuarterPathToCombinedPath(combinedPath, borderWidthPx, quarterSize, 'southEast', masks.southEast, layer);

  return combinedPath;
}

function addQuarterPathToCombinedPath(
  combinedPath: Path2D,
  borderWidthPx: number,
  quarterSize: number,
  quadrant: Quadrant,
  mask: number,
  layer: QuarterLayer,
): void {
  const recipe = getSquareQuarterRecipe(quadrant, mask);
  const archetype = getParsedQuarterArchetypes()?.get(recipe.archetype);
  const path = resolveQuarterPath(recipe.archetype, archetype, layer, borderWidthPx, quarterSize);
  if (!path) {
    return;
  }

  const offsetX = quadrant === 'northEast' || quadrant === 'southEast' ? quarterSize : 0;
  const offsetY = quadrant === 'southWest' || quadrant === 'southEast' ? quarterSize : 0;
  const matrix = new DOMMatrix()
    .translateSelf(offsetX + (quarterSize / 2), offsetY + (quarterSize / 2));
  if (recipe.rotationQuarterTurns !== 0) {
    matrix.rotateSelf(recipe.rotationQuarterTurns * 90);
  }
  if (recipe.flipHorizontal) {
    matrix.scaleSelf(-1, 1);
  }
  matrix.translateSelf(-(quarterSize / 2), -(quarterSize / 2));
  combinedPath.addPath(path, matrix);
}

function resolveQuarterPath(
  archetypeId: number,
  archetype: ParsedQuarterArchetype | undefined,
  layer: QuarterLayer,
  borderWidthPx: number,
  quarterSize: number,
): Path2D | null {
  if (archetype) {
    const sourcePath = layer === 'outer'
      ? archetype.outerPath
      : archetype.innerPathsByBorderWidth.get(borderWidthPx);
    if (!sourcePath) {
      return buildProceduralQuarterPath(archetypeId, layer, borderWidthPx, quarterSize);
    }
    if (quarterSize === CANONICAL_QUARTER_SIZE) {
      return sourcePath;
    }

    const scaledPath = new Path2D();
    scaledPath.addPath(sourcePath, new DOMMatrix().scaleSelf(quarterSize / CANONICAL_QUARTER_SIZE, quarterSize / CANONICAL_QUARTER_SIZE));
    return scaledPath;
  }
  return buildProceduralQuarterPath(archetypeId, layer, borderWidthPx, quarterSize);
}

function drawQuarterLayer(
  context: CanvasRenderingContext2D,
  atlasId: PathTileAtlasId,
  color: string,
  borderWidthPx: number,
  tileSize: number,
  masks: SquareCornerMasks,
  layer: QuarterLayer,
  textureImage?: HTMLImageElement,
): void {
  const combinedPath = buildCombinedQuarterLayerPath(tileSize, borderWidthPx, masks, layer);
  if (!combinedPath) {
    return;
  }

  if (layer === 'inner' && textureImage?.complete) {
    context.save();
    context.clip(combinedPath);
    fillWithTexture(context, atlasId, tileSize, textureImage);
    context.restore();
    return;
  }

  context.fillStyle = color;
  context.fill(combinedPath);
}

function fillWithTexture(
  context: CanvasRenderingContext2D,
  atlasId: PathTileAtlasId,
  tileSize: number,
  textureImage: HTMLImageElement,
): void {
  const pattern = context.createPattern(textureImage, 'repeat');
  if (!pattern) {
    context.fillStyle = getPathTileArtStyle(atlasId).fillColor;
    context.fillRect(0, 0, tileSize, tileSize);
    return;
  }
  const textureTileScale = getPathTileArtStyle(atlasId).textureTileScale ?? 1;
  context.save();
  context.scale(1 / textureTileScale, 1 / textureTileScale);
  context.fillStyle = pattern;
  context.fillRect(0, 0, tileSize * textureTileScale, tileSize * textureTileScale);
  context.restore();
}

function drawFlowerDecoration(
  context: CanvasRenderingContext2D,
  width: number,
  height: number,
  seed: string,
  count: number,
  bloomColors: readonly string[],
  centerColor: string,
  stemColor: string,
): void {
  for (let index = 0; index < count; index += 1) {
    const x = width * (0.16 + (seededFloat(`${seed}:x:${index}`) * 0.68));
    const y = height * (0.18 + (seededFloat(`${seed}:y:${index}`) * 0.62));
    const scale = 0.55 + (seededFloat(`${seed}:s:${index}`) * 0.5);
    const petalRadius = Math.max(1.4, width * 0.03 * scale);
    const bloomColor = bloomColors[index % bloomColors.length] ?? bloomColors[0] ?? '#fff';
    context.strokeStyle = stemColor;
    context.lineWidth = Math.max(1, width * 0.012 * scale);
    context.lineCap = 'round';
    context.beginPath();
    context.moveTo(x, y + petalRadius * 3.2);
    context.lineTo(x + width * 0.01, y + petalRadius * 1.4);
    context.stroke();
    context.fillStyle = bloomColor;
    for (let petal = 0; petal < 4; petal += 1) {
      const angle = (petal * Math.PI) / 2;
      context.beginPath();
      context.arc(
        x + Math.cos(angle) * petalRadius * 1.35,
        y + Math.sin(angle) * petalRadius * 1.35,
        petalRadius,
        0,
        Math.PI * 2,
      );
      context.fill();
    }
    context.fillStyle = centerColor;
    context.beginPath();
    context.arc(x, y, petalRadius * 0.7, 0, Math.PI * 2);
    context.fill();
  }
}

function seededFloat(seed: string): number {
  let hash = 2166136261;
  for (let index = 0; index < seed.length; index += 1) {
    hash ^= seed.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0) / 0xffffffff;
}

function parseSquareQuarterAtlasSvg(svgText: string): ReadonlyMap<number, ParsedQuarterArchetype> {
  const parser = new DOMParser();
  const document = parser.parseFromString(svgText, 'image/svg+xml');
  const groups = Array.from(document.querySelectorAll('svg > g[data-archetype]'));
  const parsed = new Map<number, ParsedQuarterArchetype>();

  for (const group of groups) {
    const archetype = Number(group.getAttribute('data-archetype'));
    if (!Number.isFinite(archetype)) {
      continue;
    }
    let outerPath: Path2D | null = null;
    const innerPathsByBorderWidth = new Map<number, Path2D>();
    for (const path of Array.from(group.querySelectorAll('path'))) {
      const pathData = path.getAttribute('d');
      const layer = path.getAttribute('data-layer');
      if (!pathData || !layer) {
        continue;
      }
      if (layer === 'outer') {
        outerPath = new Path2D(pathData);
        continue;
      }
      const borderWidth = Number(path.getAttribute('data-border-width') ?? '0');
      if (Number.isFinite(borderWidth)) {
        innerPathsByBorderWidth.set(borderWidth, new Path2D(pathData));
      }
    }
    if (outerPath) {
      parsed.set(archetype, { outerPath, innerPathsByBorderWidth });
    }
  }

  return parsed;
}

function getParsedQuarterArchetypes(): ReadonlyMap<number, ParsedQuarterArchetype> | null {
  if (!supportsSvgQuarterParsing()) {
    return null;
  }
  if (!parsedQuarterArchetypes) {
    parsedQuarterArchetypes = parseSquareQuarterAtlasSvg(rawSquarePathQuarterAtlasSvg);
  }
  return parsedQuarterArchetypes;
}

function supportsSvgQuarterParsing(): boolean {
  return typeof DOMParser !== 'undefined'
    && typeof Path2D !== 'undefined'
    && typeof Path2D.prototype.addPath === 'function'
    && typeof DOMMatrix !== 'undefined';
}

function buildProceduralQuarterPath(
  archetype: number,
  layer: QuarterLayer,
  borderWidthPx: number,
  size: number,
): Path2D | null {
  if (typeof Path2D === 'undefined') {
    return null;
  }
  const border = layer === 'inner' && borderWidthPx > 0
    ? Math.max(1, Math.round((size / CANONICAL_QUARTER_SIZE) * borderWidthPx))
    : 0;
  const half = size / 2;
  const diagonalInset = border * 1.5;
  const path = new Path2D();

  switch (archetype) {
    case OUTER_CORNER_ARCHETYPE: {
      const radius = Math.max(0, half - border);
      path.moveTo(size, size - radius);
      path.arc(size, size, radius, -Math.PI / 2, Math.PI, true);
      path.lineTo(size, size);
      path.closePath();
      return path;
    }
    case STRAIGHT_ARCHETYPE:
      path.rect(half + border, 0, half - border, size);
      return path;
    case INNER_CORNER_ARCHETYPE: {
      const curveY = half + diagonalInset;
      path.moveTo(0, curveY);
      path.lineTo(0, size);
      path.lineTo(size, size);
      path.lineTo(size, curveY);
      path.arc(half, curveY, half, 0, Math.PI, true);
      path.closePath();
      return path;
    }
    case INVERSE_INNER_CORNER_ARCHETYPE: {
      const cutRadius = border > 0 ? half + border : half + diagonalInset;
      path.moveTo(cutRadius, 0);
      path.lineTo(size, 0);
      path.lineTo(size, size);
      path.lineTo(0, size);
      path.lineTo(0, cutRadius);
      path.arc(0, 0, cutRadius, Math.PI / 2, 0, true);
      path.closePath();
      return path;
    }
    case SOLID_ARCHETYPE:
      path.rect(0, 0, size, size);
      return path;
    default:
      return null;
  }
}
