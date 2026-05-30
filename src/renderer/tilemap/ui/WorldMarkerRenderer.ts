import { getVisualAssetDefinition } from '../../../visualAssets/catalog';
import { getVisualAssetImage } from '../visualAssetImages';
import { isRectVisible, type ScreenBounds } from '../culling';
import { getChestMarkerSprite, getNpcMarkerSprite } from '../runtimeSpriteCache';
import type { MapLayerRenderer } from '../MapLayerRenderer';
import type { Viewport } from '../viewport';

const LOOT_POUCH_ASSET_ID = 'object.chest';

export class WorldMarkerRenderer {
    constructor(private readonly tileSize: number) {}

    public drawVisualAssets(
        ctx: CanvasRenderingContext2D,
        assets: Array<{ assetId: string; mapX: number; mapY: number }>,
        viewport: Viewport,
        mapLayer: MapLayerRenderer,
        viewportBounds: ScreenBounds
    ): void {
        const visualTileSize = mapLayer.getGrid().visualTileSize(this.tileSize);
        for (const asset of assets) {
            const definition = getVisualAssetDefinition(asset.assetId);
            const image = getVisualAssetImage(asset.assetId);
            if (!definition || !image) {
                continue;
            }

            const center = viewport.worldCenterToScreen({
                x: asset.mapX * this.tileSize,
                y: asset.mapY * this.tileSize,
            });
            const sourceX = Math.max(0, definition.sourceX ?? 0);
            const sourceY = Math.max(0, definition.sourceY ?? 0);
            const sourceWidth = Math.max(1, definition.sourceWidth ?? definition.width ?? image.naturalWidth ?? image.width ?? 1);
            const sourceHeight = Math.max(1, definition.sourceHeight ?? definition.height ?? image.naturalHeight ?? image.height ?? 1);
            const basisWidth = definition.targetSizeBasis === 'paintedTile' ? visualTileSize.width : this.tileSize;
            const basisHeight = definition.targetSizeBasis === 'paintedTile' ? visualTileSize.height : this.tileSize;
            const drawWidth = Math.max(0.01, basisWidth * definition.targetWidthTiles);
            const drawHeight = Math.max(0.01, basisHeight * definition.targetHeightTiles);
            const drawX = center.x - drawWidth / 2;
            const drawY = center.y - drawHeight / 2;
            if (!isRectVisible(viewportBounds, drawX, drawY, drawWidth, drawHeight)) {
                continue;
            }

            ctx.save();
            ctx.imageSmoothingEnabled = false;
            ctx.drawImage(
                image,
                sourceX,
                sourceY,
                sourceWidth,
                sourceHeight,
                Math.round(drawX),
                Math.round(drawY),
                Math.round(drawWidth),
                Math.round(drawHeight),
            );
            ctx.restore();
        }
    }

    public drawNpcs(ctx: CanvasRenderingContext2D, npcs: any[], viewport: Viewport, mapLayer: MapLayerRenderer, viewportBounds: ScreenBounds): void {
        const grid = mapLayer.getGrid();
        const emojis: Record<string, string> = {
            merchant: '🏪',
            guard: '🛡️',
            innkeeper: '🍺',
            villager: '👨',
            quest_giver: '❓',
            town_wall_h: '🧱',
            town_wall_v: '🧱',
            town_gate: '🚪',
            shrine: '⛩️',
            fountain: '⛲',
            market_stall: '🏪',
        };

        for (const npc of npcs) {
            const screen = viewport.worldToScreen(npc.x, npc.y, grid);
            const widthPx = npc.width * this.tileSize;
            const heightPx = npc.height * this.tileSize;
            if (!isRectVisible(viewportBounds, screen.x, screen.y, widthPx, heightPx)) {
                continue;
            }

            const marker = getNpcMarkerSprite(emojis[npc.npcType] || '👤', widthPx, heightPx);
            ctx.drawImage(marker.canvas, screen.x, screen.y, marker.logicalWidth, marker.logicalHeight);
        }
    }

    public drawLootChests(
        ctx: CanvasRenderingContext2D,
        chests: { x: number; y: number }[],
        viewport: Viewport,
        mapLayer: MapLayerRenderer,
        viewportBounds: ScreenBounds
    ): void {
        const grid = mapLayer.getGrid();
        const pouchDefinition = getVisualAssetDefinition(LOOT_POUCH_ASSET_ID);
        const pouchImage = getVisualAssetImage(LOOT_POUCH_ASSET_ID);
        for (const chest of chests) {
            const center = viewport.worldToScreenCenter(chest.x, chest.y, grid);
            const drawSize = this.tileSize * 0.42;
            if (!isRectVisible(viewportBounds, center.x - drawSize / 2, center.y - drawSize / 2, drawSize, drawSize)) {
                continue;
            }
            if (pouchImage && pouchDefinition) {
                const sourceX = Math.max(0, pouchDefinition.sourceX ?? 0);
                const sourceY = Math.max(0, pouchDefinition.sourceY ?? 0);
                const sourceWidth = Math.max(1, pouchDefinition.sourceWidth ?? pouchDefinition.width ?? pouchImage.naturalWidth ?? pouchImage.width ?? 1);
                const sourceHeight = Math.max(1, pouchDefinition.sourceHeight ?? pouchDefinition.height ?? pouchImage.naturalHeight ?? pouchImage.height ?? 1);
                ctx.save();
                ctx.imageSmoothingEnabled = false;
                ctx.drawImage(
                    pouchImage,
                    sourceX,
                    sourceY,
                    sourceWidth,
                    sourceHeight,
                    Math.round(center.x - drawSize / 2),
                    Math.round(center.y - drawSize / 2),
                    Math.round(drawSize),
                    Math.round(drawSize),
                );
                ctx.restore();
                continue;
            }
            const marker = getChestMarkerSprite();
            ctx.drawImage(
                marker.canvas,
                center.x - marker.logicalWidth / 2,
                center.y - marker.logicalHeight / 2,
                marker.logicalWidth,
                marker.logicalHeight,
            );
        }
    }
}
