import { getGrid, type GridGeometry } from '../../grid';
import type { MapDefinition } from '../../model/gamestate/GameState';
import { pathAutotiler } from '../../terrain/pathAutotiler2/activePathAutotiler';
import {
    getPathTileQuarterAtlasDefinition,
    loadPathTileAtlasImage,
} from '../../terrain/pathTileRegistry';
import type { TerrainTextureKey } from '../../terrain/registry';
import { RenderBoard, type BoardChunk, type TileDrawMetrics } from './board';
import { COLORS } from './constants';
import {
    drawGridClippedPathTileContent,
    drawGridClippedPathTileImage,
    resolvePathTileDrawGeometry,
    resolvePathTileTransformCenter,
} from './pathTileRenderGeometry';
import { drawSquarePathOverlay, prepareSquarePathAtlas } from './squarePathOverlay';
import { getTerrainTexture, getTileTextureKey, subscribeToTerrainTextureUpdates } from './terrainTextures';
import type { Viewport } from './viewport';

const TERRAIN_CHUNK_TILE_SIZE = 16;
const TERRAIN_CHUNK_PRELOAD = 1;
const TERRAIN_CHUNK_GUTTER_TILES = 1;

export class MapLayerRenderer {
    private static readonly ADMIN_PORTAL_MARKER_SRC = 'data:image/svg+xml;utf8,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20viewBox%3D%220%200%20128%20128%22%20fill%3D%22none%22%3E%20%20%3Cdefs%3E%20%20%20%20%3CradialGradient%20id%3D%22portalCore%22%20cx%3D%220%22%20cy%3D%220%22%20r%3D%221%22%20gradientUnits%3D%22userSpaceOnUse%22%20gradientTransform%3D%22translate(64%2064)%20rotate(90)%20scale(42)%22%3E%20%20%20%20%20%20%3Cstop%20offset%3D%220%22%20stop-color%3D%22%23dffbff%22%2F%3E%20%20%20%20%20%20%3Cstop%20offset%3D%220.55%22%20stop-color%3D%22%235be7ff%22%2F%3E%20%20%20%20%20%20%3Cstop%20offset%3D%221%22%20stop-color%3D%22%230d4bb0%22%2F%3E%20%20%20%20%3C%2FradialGradient%3E%20%20%3C%2Fdefs%3E%20%20%3Ccircle%20cx%3D%2264%22%20cy%3D%2264%22%20r%3D%2239%22%20fill%3D%22url(%23portalCore)%22%2F%3E%20%20%3Ccircle%20cx%3D%2264%22%20cy%3D%2264%22%20r%3D%2245%22%20stroke%3D%22%23f7d149%22%20stroke-width%3D%226%22%2F%3E%20%20%3Ccircle%20cx%3D%2264%22%20cy%3D%2264%22%20r%3D%2232%22%20stroke%3D%22%238ceaff%22%20stroke-width%3D%224%22%20stroke-dasharray%3D%228%207%22%2F%3E%20%20%3Cpath%20d%3D%22M64%2018l8%2012%2014%202-10%2010%202%2014-14-7-14%207%202-14-10-10%2014-2%208-12z%22%20fill%3D%22%23f7d149%22%20opacity%3D%220.9%22%2F%3E%3C%2Fsvg%3E';
    private readonly tileSize: number;
    private readonly requestRender: () => void;
    private grid: GridGeometry;
    private map: MapDefinition;
    private board: RenderBoard;
    private readonly backgroundCanvas: HTMLCanvasElement;
    private readonly backgroundCtx: CanvasRenderingContext2D | null;
    private devicePixelRatio = 1;
    private viewportWidth = 1;
    private viewportHeight = 1;
    private readonly chunkTextures = new Map<string, HTMLCanvasElement>();
    private readonly dirtyChunkKeys = new Set<string>();
    private readonly textureChunkKeys = new Map<TerrainTextureKey, Set<string>>();
    private readonly unsubscribeTerrainTextureUpdates: () => void;
    private readonly pathTileAtlasImages = new Map<string, HTMLImageElement>();
    private readonly frameTileDrawMetricsCache = new Map<string, TileDrawMetrics>();
    private readonly frameTileWorldCenterCache = new Map<string, { x: number; y: number }>();
    private tileWorldCenterCache: Float64Array = new Float64Array(0);
    private lastBackgroundDrawSignature: string | null = null;
    private adminPortalOverlayEnabled = false;
    private adminPortalMarkerImage: HTMLImageElement | null = null;
    private adminPortalMarkerImageLoaded = false;
    constructor(
        tileSize: number,
        map: MapDefinition,
        backgroundCanvas: HTMLCanvasElement,
        requestRender: () => void
    ) {
        this.tileSize = tileSize;
        this.requestRender = requestRender;
        this.map = map;
        this.grid = getGrid(map.gridType);
        this.board = new RenderBoard(map, this.grid, this.tileSize, TERRAIN_CHUNK_TILE_SIZE);
        this.rebuildTileWorldCenterCache();
        this.backgroundCanvas = backgroundCanvas;
        this.backgroundCtx = backgroundCanvas.getContext('2d');
        if (this.backgroundCtx) {
            this.backgroundCtx.imageSmoothingEnabled = false;
        }
        this.unsubscribeTerrainTextureUpdates = subscribeToTerrainTextureUpdates((key) => {
            this.invalidateTextureChunks(key);
        });
        prepareSquarePathAtlas(() => this.invalidateMapTexture());
        this.loadAdminPortalMarkerImage();
        void this.preloadPathTileAtlases();
        this.rebuildTextureChunkIndex();
        this.invalidateAllChunks();
    }

    public setMap(map: MapDefinition): void {
        this.map = map;
        this.grid = getGrid(map.gridType);
        this.board = new RenderBoard(map, this.grid, this.tileSize, TERRAIN_CHUNK_TILE_SIZE);
        this.chunkTextures.clear();
        this.textureChunkKeys.clear();
        this.rebuildTileWorldCenterCache();
        void this.preloadPathTileAtlases();
        this.rebuildTextureChunkIndex();
        this.invalidateAllChunks();
    }

    public getMap(): MapDefinition {
        return this.map;
    }

    public getGrid(): GridGeometry {
        return this.grid;
    }

    public beginFrame(): void {
        this.frameTileDrawMetricsCache.clear();
        this.frameTileWorldCenterCache.clear();
    }

    public getPortalAt(x: number, y: number): MapDefinition['portals'][number] | null {
        return this.map.portals.find((portal) => portal.x === x && portal.y === y) ?? null;
    }

    public setAdminPortalOverlayEnabled(enabled: boolean): void {
        if (this.adminPortalOverlayEnabled === enabled) {
            return;
        }
        this.adminPortalOverlayEnabled = enabled;
        this.invalidateMapTexture();
    }

    public isAdminPortalOverlayEnabled(): boolean {
        return this.adminPortalOverlayEnabled;
    }

    public invalidateMapTexture(): void {
        this.invalidateAllChunks();
    }

    public destroy(): void {
        this.unsubscribeTerrainTextureUpdates();
    }

    public syncCanvasDimensions(viewportWidth: number, viewportHeight: number): void {
        this.viewportWidth = Math.max(1, Math.round(viewportWidth));
        this.viewportHeight = Math.max(1, Math.round(viewportHeight));
        this.devicePixelRatio =
            typeof window !== 'undefined' && Number.isFinite(window.devicePixelRatio)
                ? Math.max(1, window.devicePixelRatio)
                : 1;

        this.backgroundCanvas.style.width = `${this.viewportWidth}px`;
        this.backgroundCanvas.style.height = `${this.viewportHeight}px`;
        this.backgroundCanvas.width = Math.max(1, Math.round(this.viewportWidth * this.devicePixelRatio));
        this.backgroundCanvas.height = Math.max(1, Math.round(this.viewportHeight * this.devicePixelRatio));
        this.backgroundCanvas.style.transform = 'translate3d(0, 0, 0)';
        if (this.backgroundCtx) {
            this.backgroundCtx.setTransform(this.devicePixelRatio, 0, 0, this.devicePixelRatio, 0, 0);
            this.backgroundCtx.imageSmoothingEnabled = false;
        }

        this.requestRender();
    }

    public drawBackground(viewport: Viewport): void {
        if (!this.backgroundCtx) {
            return;
        }

        const visibleChunks = this.board.getVisibleChunks(viewport, TERRAIN_CHUNK_PRELOAD, TERRAIN_CHUNK_GUTTER_TILES);
        const offset = viewport.getCameraOffset();
        const visibleChunkSignature = visibleChunks.map((chunk) => chunk.key).join('|');
        const backgroundSignature = [
            this.backgroundCanvas.width,
            this.backgroundCanvas.height,
            offset.x,
            offset.y,
            visibleChunkSignature,
        ].join(':');
        if (this.dirtyChunkKeys.size === 0 && this.lastBackgroundDrawSignature === backgroundSignature) {
            return;
        }

        this.rebuildVisibleDirtyChunks(visibleChunks);

        this.backgroundCtx.clearRect(0, 0, this.viewportWidth, this.viewportHeight);
        for (const chunk of visibleChunks) {
            const texture = this.chunkTextures.get(chunk.key);
            if (!texture) {
                continue;
            }
            this.backgroundCtx.drawImage(
                texture,
                chunk.worldBounds.left + offset.x,
                chunk.worldBounds.top + offset.y,
                chunk.worldBounds.width,
                chunk.worldBounds.height,
            );
        }
        this.lastBackgroundDrawSignature = backgroundSignature;
    }

    public clearBackground(): void {
        if (!this.backgroundCtx) {
            return;
        }
        const clearSignature = [
            'clear',
            this.backgroundCanvas.width,
            this.backgroundCanvas.height,
        ].join(':');
        if (this.lastBackgroundDrawSignature === clearSignature) {
            return;
        }
        this.backgroundCtx.clearRect(0, 0, this.viewportWidth, this.viewportHeight);
        this.lastBackgroundDrawSignature = clearSignature;
    }

    private rebuildVisibleDirtyChunks(visibleChunks: readonly BoardChunk[]): void {
        for (const chunk of visibleChunks) {
            if (!this.dirtyChunkKeys.has(chunk.key)) {
                continue;
            }
            this.renderChunk(chunk);
            this.dirtyChunkKeys.delete(chunk.key);
        }
    }

    private renderChunk(chunk: BoardChunk): void {
        const texture = this.getOrCreateChunkTexture(chunk);
        const context = texture.getContext('2d');
        if (!context) {
            console.error('[MapLayerRenderer] Failed to create chunk texture context');
            return;
        }

        context.setTransform(this.devicePixelRatio, 0, 0, this.devicePixelRatio, 0, 0);
        context.imageSmoothingEnabled = false;
        context.clearRect(0, 0, chunk.worldBounds.width, chunk.worldBounds.height);

        const hasAuthoredTileMap = Boolean(this.map.authoredTileMap);
        if (hasAuthoredTileMap) {
            this.drawAuthoredTileMapChunk(context, chunk, this.map.authoredTileMap!);
        }

        for (let y = chunk.tileBounds.startY; y < chunk.tileBounds.endY; y += 1) {
            for (let x = chunk.tileBounds.startX; x < chunk.tileBounds.endX; x += 1) {
                const tile = this.map.tiles[y]?.[x];
                if (!tile) {
                    continue;
                }
                const tileMetrics = this.getTileDrawMetrics(x, y);
                const localX = tileMetrics.originX - chunk.worldBounds.left;
                const localY = tileMetrics.originY - chunk.worldBounds.top;
                const cx = localX + this.tileSize / 2;
                const cy = localY + this.tileSize / 2;

                const portal = this.getPortalAt(x, y);
                if (!hasAuthoredTileMap) {
                    this.fillTerrainTile(context, tile, cx, cy, x, y);
                }

                context.strokeStyle = COLORS.gridLine;
                context.lineWidth = 1;
                this.grid.drawTilePath(context, cx, cy, this.tileSize * 0.5, x, y);
                context.stroke();

                if (this.map.gridType === 'square' && !hasAuthoredTileMap) {
                    drawSquarePathOverlay(context, {
                        pathLayer: this.map.pathLayer,
                        mapWidth: this.map.width,
                        mapHeight: this.map.height,
                        tileX: x,
                        tileY: y,
                        drawX: localX,
                        drawY: localY,
                        drawSize: this.tileSize,
                    });
                }

            }
        }

        this.drawPathTileLayersChunk(context, chunk);
        this.drawAdminPortalOverlayChunk(context, chunk);
    }

    private drawPathTileLayersChunk(context: CanvasRenderingContext2D, chunk: BoardChunk): void {
        for (const layer of this.map.pathLayers ?? []) {
            const atlas = getPathTileQuarterAtlasDefinition(layer.atlasId as never, this.map.gridType);
            const image = this.pathTileAtlasImages.get(this.getPathAtlasCacheKey(layer.atlasId));
            if (!atlas) {
                continue;
            }
            for (let y = chunk.tileBounds.startY; y < Math.min(chunk.tileBounds.endY, layer.height); y += 1) {
                for (let x = chunk.tileBounds.startX; x < Math.min(chunk.tileBounds.endX, layer.width); x += 1) {
                    const cell = layer.data[(y * layer.width) + x];
                    if (!cell) {
                        continue;
                    }
                    const tileMetrics = this.getTileDrawMetrics(x, y);
                    const { drawWidth, drawHeight, drawX, drawY } = this.getPathTileDrawBox(
                        tileMetrics,
                        chunk,
                        atlas.drawScale ?? 1,
                    );
                    const renderTile = pathAutotiler.resolveRenderTile(
                        this.map,
                        layer.atlasId as never,
                        x,
                        y,
                        cell,
                        atlas,
                        image ?? null,
                    );
                    if (!renderTile) {
                        continue;
                    }
                    if (renderTile.kind === 'image') {
                        const cellRotationSteps = cell.mode === 'fixed' ? (cell.rotationSteps ?? 0) : 0;
                        const cellFlipHorizontal = cell.mode === 'fixed' && cell.flipHorizontal === true;
                        const cellFlipVertical = cell.mode === 'fixed' && cell.flipVertical === true;
                        const transformCenter = resolvePathTileTransformCenter(this.map.gridType, tileMetrics);
                        if (this.map.gridType === 'hex' || this.map.gridType === 'triangle') {
                            drawGridClippedPathTileImage({
                                context,
                                grid: this.grid,
                                gridType: this.map.gridType,
                                tileSize: this.tileSize,
                                tileX: x,
                                tileY: y,
                                boxCenterX: drawX + drawWidth / 2,
                                boxCenterY: drawY + drawHeight / 2,
                                transformCenterX: renderTile.applyCellTransform && transformCenter
                                    ? (transformCenter.x - chunk.worldBounds.left)
                                    : undefined,
                                transformCenterY: renderTile.applyCellTransform && transformCenter
                                    ? (transformCenter.y - chunk.worldBounds.top)
                                    : undefined,
                                drawWidth,
                                drawHeight,
                                image: renderTile.image,
                                rotationSteps: this.map.gridType === 'triangle' && renderTile.applyCellTransform
                                    ? cellRotationSteps
                                    : 0,
                                flipHorizontal: renderTile.applyCellTransform ? cellFlipHorizontal : false,
                                flipVertical: renderTile.applyCellTransform ? cellFlipVertical : false,
                            });
                        } else if (renderTile.applyCellTransform) {
                            context.save();
                            context.translate(drawX + drawWidth / 2, drawY + drawHeight / 2);
                            if (cellRotationSteps !== 0) {
                                context.rotate((((cellRotationSteps % 12) + 12) % 12) * (Math.PI / 6));
                            }
                            context.scale(cellFlipHorizontal ? -1 : 1, cellFlipVertical ? -1 : 1);
                            context.drawImage(renderTile.image, -drawWidth / 2, -drawHeight / 2, drawWidth, drawHeight);
                            context.restore();
                        } else {
                            context.drawImage(renderTile.image, drawX, drawY, drawWidth, drawHeight);
                        }
                        continue;
                    }
                    if (renderTile.kind === 'vector') {
                        const cellRotationSteps = cell.mode === 'fixed' ? (cell.rotationSteps ?? 0) : 0;
                        const cellFlipHorizontal = cell.mode === 'fixed' && cell.flipHorizontal === true;
                        const cellFlipVertical = cell.mode === 'fixed' && cell.flipVertical === true;
                        const transformCenter = resolvePathTileTransformCenter(this.map.gridType, tileMetrics);
                        if (this.map.gridType === 'hex' || this.map.gridType === 'triangle') {
                            drawGridClippedPathTileContent({
                                context,
                                grid: this.grid,
                                gridType: this.map.gridType,
                                tileSize: this.tileSize,
                                tileX: x,
                                tileY: y,
                                boxCenterX: drawX + drawWidth / 2,
                                boxCenterY: drawY + drawHeight / 2,
                                transformCenterX: renderTile.applyCellTransform && transformCenter
                                    ? (transformCenter.x - chunk.worldBounds.left)
                                    : undefined,
                                transformCenterY: renderTile.applyCellTransform && transformCenter
                                    ? (transformCenter.y - chunk.worldBounds.top)
                                    : undefined,
                                drawWidth,
                                drawHeight,
                                rotationSteps: this.map.gridType === 'triangle' && renderTile.applyCellTransform
                                    ? cellRotationSteps
                                    : 0,
                                flipHorizontal: renderTile.applyCellTransform ? cellFlipHorizontal : false,
                                flipVertical: renderTile.applyCellTransform ? cellFlipVertical : false,
                                draw(vectorContext, _offsetX, _offsetY, vectorWidth, vectorHeight) {
                                    renderTile.draw(vectorContext, vectorWidth, vectorHeight);
                                },
                            });
                        } else {
                            context.save();
                            if (renderTile.applyCellTransform) {
                                context.translate(drawX + drawWidth / 2, drawY + drawHeight / 2);
                            } else {
                                context.translate(drawX, drawY);
                            }
                            if (renderTile.applyCellTransform && cellRotationSteps !== 0) {
                                context.rotate((((cellRotationSteps % 12) + 12) % 12) * (Math.PI / 6));
                            }
                            if (renderTile.applyCellTransform) {
                                context.scale(cellFlipHorizontal ? -1 : 1, cellFlipVertical ? -1 : 1);
                                renderTile.draw(context, drawWidth, drawHeight);
                            } else {
                                renderTile.draw(context, drawWidth, drawHeight);
                            }
                            context.restore();
                        }
                        continue;
                    }
                    if (!image) {
                        void this.ensurePathTileAtlasLoaded(layer.atlasId as never);
                        continue;
                    }
                    const atlasTransform = this.resolveAtlasCellTransform(renderTile.rotationSteps, renderTile.flipHorizontal, renderTile.flipVertical);
                    const rotationSteps = atlasTransform.rotationSteps;
                    const sourceX = (renderTile.tileIndex % atlas.columns) * atlas.tileSize;
                    const sourceY = Math.floor(renderTile.tileIndex / atlas.columns) * atlas.tileSize;
                    if (this.map.gridType === 'hex' || this.map.gridType === 'triangle') {
                        drawGridClippedPathTileImage({
                            context,
                            grid: this.grid,
                            gridType: this.map.gridType,
                            tileSize: this.tileSize,
                            tileX: x,
                            tileY: y,
                            boxCenterX: drawX + drawWidth / 2,
                            boxCenterY: drawY + drawHeight / 2,
                            drawWidth,
                            drawHeight,
                            image,
                            sourceX,
                            sourceY,
                            sourceWidth: atlas.tileSize,
                            sourceHeight: atlas.tileSize,
                            rotationSteps,
                            flipHorizontal: atlasTransform.flipHorizontal,
                            flipVertical: atlasTransform.flipVertical,
                        });
                        continue;
                    }
                    context.save();
                    context.translate(drawX + drawWidth / 2, drawY + drawHeight / 2);
                    if (rotationSteps !== 0) {
                        context.rotate(((((rotationSteps % 12) + 12) % 12) * Math.PI) / 6);
                    }
                    context.scale(atlasTransform.flipHorizontal ? -1 : 1, atlasTransform.flipVertical ? -1 : 1);
                    context.drawImage(
                        image,
                        sourceX,
                        sourceY,
                        atlas.tileSize,
                        atlas.tileSize,
                        -drawWidth / 2,
                        -drawHeight / 2,
                        drawWidth,
                        drawHeight,
                    );
                    context.restore();
                }
            }
        }
    }

    private drawAdminPortalOverlayChunk(context: CanvasRenderingContext2D, chunk: BoardChunk): void {
        if (!this.adminPortalOverlayEnabled) {
            return;
        }
        for (let y = chunk.tileBounds.startY; y < chunk.tileBounds.endY; y += 1) {
            for (let x = chunk.tileBounds.startX; x < chunk.tileBounds.endX; x += 1) {
                const portal = this.getPortalAt(x, y);
                if (!portal) {
                    continue;
                }
                const tileMetrics = this.getTileDrawMetrics(x, y);
                const localX = tileMetrics.originX - chunk.worldBounds.left;
                const localY = tileMetrics.originY - chunk.worldBounds.top;
                this.drawAdminPortalMarker(context, localX, localY, tileMetrics.centroidX, tileMetrics.centroidY);
            }
        }
    }

    // Normalize equivalent transforms so atlas-backed fixed cells keep consistent orientation.
    // Two flips equal a 180° rotation; canonicalize to rotation-only to avoid subtle composition drift.
    private resolveAtlasCellTransform(
        rotationSteps: number,
        flipHorizontal: boolean,
        flipVertical: boolean,
    ): { rotationSteps: number; flipHorizontal: boolean; flipVertical: boolean } {
        if (flipHorizontal && flipVertical) {
            return {
                rotationSteps: rotationSteps + 6,
                flipHorizontal: false,
                flipVertical: false,
            };
        }
        return {
            rotationSteps,
            flipHorizontal,
            flipVertical,
        };
    }

    private getPathAtlasCacheKey(atlasId: string): string {
        return `${this.map.gridType}:${atlasId}`;
    }

    private async ensurePathTileAtlasLoaded(atlasId: import('../../terrain/pathArtStyles').PathTileAtlasId): Promise<void> {
        const cacheKey = this.getPathAtlasCacheKey(atlasId);
        if (this.pathTileAtlasImages.has(cacheKey)) {
            return;
        }
        const image = await loadPathTileAtlasImage(atlasId, this.map.gridType);
        this.pathTileAtlasImages.set(cacheKey, image);
        this.invalidateMapTexture();
    }

    private async preloadPathTileAtlases(): Promise<void> {
        const atlasIds = new Set((this.map.pathLayers ?? []).map((layer) => layer.atlasId as import('../../terrain/pathArtStyles').PathTileAtlasId));
        await Promise.all(Array.from(atlasIds, (atlasId) => this.ensurePathTileAtlasLoaded(atlasId)));
    }

    private getPathTileDrawBox(
        tileMetrics: { centerX: number; centerY: number; spanWidth: number; spanHeight: number; originX: number; originY: number },
        chunk: BoardChunk,
        drawScale = 1,
    ): { drawWidth: number; drawHeight: number; drawX: number; drawY: number } {
        const { drawWidth, drawHeight, boxCenterX, boxCenterY } = resolvePathTileDrawGeometry(
            this.map.gridType,
            this.tileSize,
            tileMetrics,
            drawScale,
        );

        return {
            drawWidth,
            drawHeight,
            drawX: boxCenterX - drawWidth / 2 - chunk.worldBounds.left,
            drawY: boxCenterY - drawHeight / 2 - chunk.worldBounds.top,
        };
    }

    private drawAuthoredTileMapChunk(
        context: CanvasRenderingContext2D,
        chunk: BoardChunk,
        authoredTileMap: NonNullable<MapDefinition['authoredTileMap']>
    ): void {
        for (const layer of authoredTileMap.layers) {
            for (let y = chunk.tileBounds.startY; y < Math.min(chunk.tileBounds.endY, layer.height); y += 1) {
                for (let x = chunk.tileBounds.startX; x < Math.min(chunk.tileBounds.endX, layer.width); x += 1) {
                    const tile = layer.tiles[y * layer.width + x];
                    if (!tile || tile.gid <= 0) {
                        continue;
                    }
                    this.drawAuthoredTileMapTile(context, chunk, authoredTileMap, layer.name, tile, x, y);
                }
            }
        }
    }

    private drawAuthoredTileMapTile(
        context: CanvasRenderingContext2D,
        chunk: BoardChunk,
        authoredTileMap: NonNullable<MapDefinition['authoredTileMap']>,
        layerName: string,
        tile: NonNullable<MapDefinition['authoredTileMap']>['layers'][number]['tiles'][number],
        tileX: number,
        tileY: number
    ): void {
        const tileMetrics = this.getTileDrawMetrics(tileX, tileY);
        const drawWidth =
            typeof authoredTileMap.displayTileWidth === 'number'
                ? tileMetrics.spanWidth * (authoredTileMap.displayTileWidth / 32)
                : tileMetrics.spanWidth;
        const drawHeight =
            typeof authoredTileMap.displayTileHeight === 'number'
                ? tileMetrics.spanHeight * (authoredTileMap.displayTileHeight / 32)
                : tileMetrics.spanHeight;
        const drawX = tileMetrics.centerX - drawWidth / 2 - chunk.worldBounds.left;
        const drawY = tileMetrics.centerY - drawHeight / 2 - chunk.worldBounds.top;
        const directImage = this.resolveDirectAuthoredTileImage(authoredTileMap, layerName, tile.gid, tileX, tileY);

        context.save();
        context.imageSmoothingEnabled = false;
        context.translate(drawX + drawWidth / 2, drawY + drawHeight / 2);
        const matrix = this.buildTiledTransformMatrix(tile.flipHorizontal, tile.flipVertical, tile.flipDiagonal);
        context.transform(matrix.a, matrix.b, matrix.c, matrix.d, 0, 0);
        if (directImage) {
            context.drawImage(
                directImage,
                -drawWidth / 2,
                -drawHeight / 2,
                drawWidth,
                drawHeight
            );
        } else if (authoredTileMap.image && typeof authoredTileMap.columns === 'number') {
            const sourceIndex = tile.gid - 1;
            if (sourceIndex >= 0) {
                const sourceX = (sourceIndex % authoredTileMap.columns) * authoredTileMap.tileWidth;
                const sourceY = Math.floor(sourceIndex / authoredTileMap.columns) * authoredTileMap.tileHeight;
                context.drawImage(
                    authoredTileMap.image,
                    sourceX,
                    sourceY,
                    authoredTileMap.tileWidth,
                    authoredTileMap.tileHeight,
                    -drawWidth / 2,
                    -drawHeight / 2,
                    drawWidth,
                    drawHeight
                );
            }
        }
        context.restore();
    }

    private resolveDirectAuthoredTileImage(
        authoredTileMap: NonNullable<MapDefinition['authoredTileMap']>,
        layerName: string,
        gid: number,
        tileX: number,
        tileY: number,
    ): HTMLImageElement | null {
        const layerMappings = authoredTileMap.directTileImages?.[layerName];
        if (!layerMappings) {
            return null;
        }
        const gidKey = String(gid);
        if (layerMappings[gidKey]) {
            return layerMappings[gidKey];
        }
        const mapTile = this.map.tiles[tileY]?.[tileX];
        if (layerMappings.walkable && mapTile && mapTile.terrain !== 'wall') {
            return layerMappings.walkable;
        }
        if (layerMappings.blocked && mapTile?.terrain === 'wall') {
            return layerMappings.blocked;
        }
        return layerMappings.default ?? null;
    }

    private buildTiledTransformMatrix(
        flipHorizontal: boolean,
        flipVertical: boolean,
        flipDiagonal: boolean
    ): { a: number; b: number; c: number; d: number } {
        let matrix = { a: 1, b: 0, c: 0, d: 1 };
        if (flipDiagonal) {
            matrix = multiplyTransformMatrices({ a: 0, b: 1, c: 1, d: 0 }, matrix);
        }
        if (flipHorizontal) {
            matrix = multiplyTransformMatrices({ a: -1, b: 0, c: 0, d: 1 }, matrix);
        }
        if (flipVertical) {
            matrix = multiplyTransformMatrices({ a: 1, b: 0, c: 0, d: -1 }, matrix);
        }
        return matrix;
    }

    private fillTerrainTile(
        context: CanvasRenderingContext2D,
        tile: MapDefinition['tiles'][number][number],
        cx: number,
        cy: number,
        gridX: number,
        gridY: number
    ): void {
        context.fillStyle = this.getFallbackTileColor(tile);
        this.grid.fillTile(context, cx, cy, this.tileSize * 0.5, gridX, gridY);

        const textureKey = getTileTextureKey(tile);
        const texture = textureKey ? getTerrainTexture(textureKey) : null;
        if (!texture) {
            return;
        }

        context.save();
        this.grid.drawTilePath(context, cx, cy, this.tileSize * 0.5, gridX, gridY);
        context.clip();
        const textureExtent = this.tileSize * 1.5;
        context.drawImage(
            texture.image,
            texture.definition.sourceX,
            texture.definition.sourceY,
            texture.definition.sourceWidth,
            texture.definition.sourceHeight,
            cx - textureExtent / 2,
            cy - textureExtent / 2,
            textureExtent,
            textureExtent
        );
        context.restore();
    }

    private loadAdminPortalMarkerImage(): void {
        const image = new Image();
        image.onload = () => {
            this.adminPortalMarkerImageLoaded = true;
            this.requestRender();
        };
        image.onerror = () => {
            this.adminPortalMarkerImageLoaded = false;
        };
        image.src = MapLayerRenderer.ADMIN_PORTAL_MARKER_SRC;
        this.adminPortalMarkerImage = image;
    }

    private drawAdminPortalMarker(
        context: CanvasRenderingContext2D,
        localX: number,
        localY: number,
        centroidX: number,
        centroidY: number,
    ): void {
        if (!this.adminPortalMarkerImageLoaded || !this.adminPortalMarkerImage) {
            return;
        }
        const size = Math.max(14, this.tileSize * 0.6);
        context.drawImage(
            this.adminPortalMarkerImage,
            localX + centroidX - (size / 2),
            localY + centroidY - (size / 2),
            size,
            size,
        );
    }

    private getFallbackTileColor(tile: MapDefinition['tiles'][number][number]): string {
        switch (tile.biome) {
            case 'grass':
            case 'soft_grass':
                return COLORS.tileGrass;
            case 'sand':
                return COLORS.tileSand;
            case 'water':
                return COLORS.tileWater;
            case 'dirt':
                return COLORS.tileDirt;
            case 'grassy_dirt':
                return '#c7a56a';
            case 'brick':
                return '#b45309';
            case 'brick2':
                return '#92400e';
            case 'cobblestone_path':
                return '#94a3b8';
            case 'realistic_grass':
            case 'realistic_grass2':
                return COLORS.tileGrass;
            case 'realistic_floor':
                return COLORS.tileFloor;
            case 'realistic_water':
                return COLORS.tileWater;
            case 'realistic_dirt':
                return COLORS.tileDirt;
            case 'default':
            default:
                return tile.walkable ? COLORS.tileFloor : COLORS.tileWall;
        }
    }

    private getOrCreateChunkTexture(chunk: BoardChunk): HTMLCanvasElement {
        const existing = this.chunkTextures.get(chunk.key);
        const backingWidth = Math.max(1, Math.round(chunk.worldBounds.width * this.devicePixelRatio));
        const backingHeight = Math.max(1, Math.round(chunk.worldBounds.height * this.devicePixelRatio));
        if (existing && existing.width === backingWidth && existing.height === backingHeight) {
            return existing;
        }

        const canvas = document.createElement('canvas');
        canvas.width = backingWidth;
        canvas.height = backingHeight;
        this.chunkTextures.set(chunk.key, canvas);
        return canvas;
    }

    private invalidateAllChunks(): void {
        const { cols, rows } = this.board.getChunkCount();
        for (let chunkY = 0; chunkY < rows; chunkY += 1) {
            for (let chunkX = 0; chunkX < cols; chunkX += 1) {
                this.dirtyChunkKeys.add(this.board.getChunkKey(chunkX, chunkY));
            }
        }
        this.requestRender();
    }

    private rebuildTextureChunkIndex(): void {
        this.textureChunkKeys.clear();
        for (let y = 0; y < this.map.height; y += 1) {
            for (let x = 0; x < this.map.width; x += 1) {
                const tile = this.map.tiles[y]?.[x];
                const textureKey = tile ? getTileTextureKey(tile) : null;
                if (!textureKey) {
                    continue;
                }
                const chunkKey = this.board.getChunkKey(
                    Math.floor(x / TERRAIN_CHUNK_TILE_SIZE),
                    Math.floor(y / TERRAIN_CHUNK_TILE_SIZE),
                );
                const chunkKeys = this.textureChunkKeys.get(textureKey);
                if (chunkKeys) {
                    chunkKeys.add(chunkKey);
                } else {
                    this.textureChunkKeys.set(textureKey, new Set([chunkKey]));
                }
            }
        }
    }

    private invalidateTextureChunks(textureKey: TerrainTextureKey): void {
        const chunkKeys = this.textureChunkKeys.get(textureKey);
        if (!chunkKeys || chunkKeys.size === 0) {
            return;
        }

        let changed = false;
        for (const chunkKey of chunkKeys) {
            if (!this.dirtyChunkKeys.has(chunkKey)) {
                this.dirtyChunkKeys.add(chunkKey);
                changed = true;
            }
        }

        if (changed) {
            this.requestRender();
        }
    }

    public getTileDrawMetrics(tileX: number, tileY: number): TileDrawMetrics {
        const key = this.getFrameTileCacheKey(tileX, tileY);
        if (key) {
            const cached = this.frameTileDrawMetricsCache.get(key);
            if (cached) {
                return cached;
            }
        }
        const center = this.getCachedTileWorldCenter(tileX, tileY);
        const metrics = this.board.getTileDrawMetrics(tileX, tileY, center ?? undefined);
        if (key) {
            this.frameTileDrawMetricsCache.set(key, metrics);
        }
        return metrics;
    }

    public getTileWorldCenter(tileX: number, tileY: number): { x: number; y: number } {
        const key = this.getFrameTileCacheKey(tileX, tileY);
        if (key) {
            const cached = this.frameTileWorldCenterCache.get(key);
            if (cached) {
                return cached;
            }
        }
        const center = this.getCachedTileWorldCenter(tileX, tileY) ?? this.board.getTileWorldCenter(tileX, tileY);
        if (key) {
            this.frameTileWorldCenterCache.set(key, center);
        }
        return center;
    }

    private rebuildTileWorldCenterCache(): void {
        const width = Math.max(0, Math.floor(this.map.width));
        const height = Math.max(0, Math.floor(this.map.height));
        this.tileWorldCenterCache = new Float64Array(width * height * 2);
        for (let y = 0; y < height; y += 1) {
            for (let x = 0; x < width; x += 1) {
                const center = this.board.getTileWorldCenter(x, y);
                const index = ((y * width) + x) * 2;
                this.tileWorldCenterCache[index] = center.x;
                this.tileWorldCenterCache[index + 1] = center.y;
            }
        }
    }

    private getCachedTileWorldCenter(tileX: number, tileY: number): { x: number; y: number } | null {
        if (!Number.isInteger(tileX) || !Number.isInteger(tileY)) {
            return null;
        }
        if (tileX < 0 || tileY < 0 || tileX >= this.map.width || tileY >= this.map.height) {
            return null;
        }
        const width = this.map.width;
        const index = ((tileY * width) + tileX) * 2;
        return {
            x: this.tileWorldCenterCache[index],
            y: this.tileWorldCenterCache[index + 1],
        };
    }

    private getFrameTileCacheKey(tileX: number, tileY: number): string | null {
        if (!Number.isInteger(tileX) || !Number.isInteger(tileY)) {
            return null;
        }
        return `${tileX},${tileY}`;
    }
}

function multiplyTransformMatrices(
    left: { a: number; b: number; c: number; d: number },
    right: { a: number; b: number; c: number; d: number }
): { a: number; b: number; c: number; d: number } {
    return {
        a: left.a * right.a + left.c * right.b,
        b: left.b * right.a + left.d * right.b,
        c: left.a * right.c + left.c * right.d,
        d: left.b * right.c + left.d * right.d,
    };
}
