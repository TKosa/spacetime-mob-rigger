import type { GridGeometry } from '../../grid';
import { getMapObjectVisualDefinition } from '../../content/objectVisualRegistry';
import { normalizeMapObjectPlacement } from '../../maps/mapObjectPlacement';
import { resolveTileDrawMetrics } from './board';
import type { MapLayerRenderer } from './MapLayerRenderer';
import { getMapObjectImage } from './objectImages';
import type { MapObjectVisualDefinition } from '../../content/objectVisualRegistry';

export interface MapObjectSpriteInput {
    id: string;
    asset?: string;
    appearance?: string;
    x: number;
    y: number;
    sortOrder?: number;
    offsetX?: number;
    offsetY?: number;
    stretchX?: number;
    stretchY?: number;
    flipHorizontal?: boolean;
    flipVertical?: boolean;
    rotationSteps?: number;
}

export interface ResolvedMapObjectSpriteMetrics {
    image: HTMLImageElement;
    sourceX: number;
    sourceY: number;
    sourceWidth: number;
    sourceHeight: number;
    drawWidth: number;
    drawHeight: number;
    spriteCenterX: number;
    spriteCenterY: number;
    flipHorizontal: boolean;
    flipVertical: boolean;
    rotationSteps: number;
}

export interface MapObjectDrawSize {
    drawWidth: number;
    drawHeight: number;
    spriteCenterX: number;
    spriteCenterY: number;
}

export function resolveMapObjectWorldAnchor(
    object: MapObjectSpriteInput,
    tileSize: number,
    grid: GridGeometry,
    mapLayer?: MapLayerRenderer
): { x: number; y: number } {
    const normalized = normalizeMapObjectPlacement(object);
    // Route integer tiles through the MapLayerRenderer cache to skip grid.tileCentroid;
    // fractional-tile fallbacks (rare here) or callers without a mapLayer use the raw path.
    const worldCenter = mapLayer && Number.isInteger(normalized.x) && Number.isInteger(normalized.y)
        ? mapLayer.getTileWorldCenter(normalized.x, normalized.y)
        : undefined;
    const tileMetrics = resolveTileDrawMetrics(grid, tileSize, normalized.x, normalized.y, worldCenter);
    return {
        x: tileMetrics.centerX + normalized.offsetX * tileMetrics.spanWidth,
        y: tileMetrics.centerY + normalized.offsetY * tileMetrics.spanHeight,
    };
}

export function resolveMapObjectSpriteMetrics(
    object: MapObjectSpriteInput,
    tileSize: number,
    grid?: GridGeometry,
): ResolvedMapObjectSpriteMetrics | null {
    const visualId = object.appearance ?? object.asset ?? object.id;
    const definition = getMapObjectVisualDefinition(visualId);
    const image = getMapObjectImage(visualId);
    if (!definition || !image) {
        return null;
    }

    const sourceWidth = Math.max(1, definition.sourceWidth ?? definition.width ?? image.naturalWidth ?? image.width ?? 1);
    const sourceHeight = Math.max(1, definition.sourceHeight ?? definition.height ?? image.naturalHeight ?? image.height ?? 1);
    const size = resolveMapObjectDrawSize(definition, tileSize, object, grid);

    return {
        image,
        sourceX: Math.max(0, definition.sourceX ?? 0),
        sourceY: Math.max(0, definition.sourceY ?? 0),
        sourceWidth,
        sourceHeight,
        drawWidth: size.drawWidth,
        drawHeight: size.drawHeight,
        spriteCenterX: size.spriteCenterX,
        spriteCenterY: size.spriteCenterY,
        flipHorizontal: Boolean(object.flipHorizontal),
        flipVertical: Boolean(object.flipVertical),
        rotationSteps: (((object.rotationSteps ?? 0) % 12) + 12) % 12,
    };
}

export function resolveMapObjectDrawSize(
    definition: Pick<MapObjectVisualDefinition, 'targetWidthTiles' | 'targetHeightTiles' | 'targetSizeBasis' | 'anchorMode' | 'xOffsetTiles' | 'yOffsetTiles'>,
    tileSize: number,
    object: Pick<MapObjectSpriteInput, 'stretchX' | 'stretchY'>,
    grid?: GridGeometry,
): MapObjectDrawSize {
    const stretchX = Number.isFinite(object.stretchX) && Number(object.stretchX) > 0 ? Number(object.stretchX) : 1;
    const stretchY = Number.isFinite(object.stretchY) && Number(object.stretchY) > 0 ? Number(object.stretchY) : 1;
    const basisSize = definition.targetSizeBasis === 'paintedTile' && grid
        ? grid.visualTileSize(tileSize)
        : { width: tileSize, height: tileSize };
    const drawWidth = Math.max(0.01, basisSize.width * definition.targetWidthTiles * stretchX);
    const drawHeight = Math.max(0.01, basisSize.height * definition.targetHeightTiles * stretchY);
    const xOffset = definition.xOffsetTiles * tileSize;
    const yOffset = definition.yOffsetTiles * tileSize;
    return {
        drawWidth,
        drawHeight,
        spriteCenterX: xOffset,
        spriteCenterY: definition.anchorMode === 'center'
            ? -yOffset
            : -((drawHeight / 2) + yOffset),
    };
}

export function drawResolvedMapObjectSprite(
    ctx: CanvasRenderingContext2D,
    metrics: ResolvedMapObjectSpriteMetrics,
    anchorX: number,
    anchorY: number,
    alpha = 1
): void {
    ctx.save();
    ctx.globalAlpha *= alpha;
    ctx.imageSmoothingEnabled = false;
    ctx.translate(anchorX + metrics.spriteCenterX, anchorY + metrics.spriteCenterY);
    if (metrics.rotationSteps !== 0) {
        ctx.rotate(metrics.rotationSteps * (Math.PI / 6));
    }
    ctx.scale(metrics.flipHorizontal ? -1 : 1, metrics.flipVertical ? -1 : 1);
    ctx.drawImage(
        metrics.image,
        metrics.sourceX,
        metrics.sourceY,
        metrics.sourceWidth,
        metrics.sourceHeight,
        Math.round(-metrics.drawWidth / 2),
        Math.round(-metrics.drawHeight / 2),
        Math.round(metrics.drawWidth),
        Math.round(metrics.drawHeight),
    );
    ctx.restore();
}
