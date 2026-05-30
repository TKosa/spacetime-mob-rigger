import type { InteractionManager } from '../InteractionManager';
import { getDebugHoverTooltipSettings } from '../../../settings/debugHoverTooltips';
import { getVisualAssetDefinition } from '../../../visualAssets/catalog';
import { getCanvasLogicalSize } from './canvasLogicalSize';

export class HoverTooltipRenderer {
    constructor(private readonly canvas: HTMLCanvasElement) {}

    public drawHoveredActorTooltip(ctx: CanvasRenderingContext2D, interactionManager: InteractionManager): void {
        const hoveredActor = interactionManager.getHoveredActor();
        const hoveredObject = interactionManager.getHoveredObject();
        const hoveredTile = interactionManager.getHoveredTile().tile;
        const hoverPointer = interactionManager.getHoverPointer();
        const settings = getDebugHoverTooltipSettings();
        const lines: string[] = [];

        if (!hoverPointer) {
            return;
        }

        if (hoveredActor && typeof hoveredActor.hp === 'number') {
            const hpText = Math.round(hoveredActor.hp);
            const maxHpText = typeof hoveredActor.maxHp === 'number' ? ` / ${Math.round(hoveredActor.maxHp)}` : '';
            const staminaText =
                typeof hoveredActor.stamina === 'number'
                    ? `  ST: ${Math.round(hoveredActor.stamina)}${typeof hoveredActor.maxStamina === 'number' ? ` / ${Math.round(hoveredActor.maxStamina)}` : ''}`
                    : '';
            lines.push(`HP: ${hpText}${maxHpText}${staminaText}`);
        }

        if (settings.showEntityInfo && hoveredActor) {
            const name = hoveredActor.displayName?.trim() || hoveredActor.entityType || hoveredActor.kind;
            const typeText = hoveredActor.entityType && hoveredActor.entityType !== name ? ` (${hoveredActor.entityType})` : '';
            lines.push(`Entity: ${name}${typeText}`);
            lines.push(`Entity ID: ${hoveredActor.id}`);
        }

        if (settings.showAssetInfo && hoveredObject) {
            const assetDefinition = hoveredObject.assetId ? getVisualAssetDefinition(hoveredObject.assetId) : null;
            const label = assetDefinition?.label || hoveredObject.displayName || hoveredObject.assetId || hoveredObject.objectTypeId || hoveredObject.objectId;
            lines.push(`Asset: ${label}`);
            if (hoveredObject.assetId) lines.push(`Asset ID: ${hoveredObject.assetId}`);
            lines.push(`Object ID: ${hoveredObject.objectId}`);
            lines.push(`Kind: ${hoveredObject.placementKind === 'visualObject' ? 'visual object' : 'reactive object'}`);
            lines.push(`Layer: ${hoveredObject.layer}`);
            lines.push(`Z Order: ${hoveredObject.sortOrder}`);
            lines.push(`Sort Y: ${formatTooltipNumber(hoveredObject.sortY)}`);
            lines.push(`Offset: (${formatTooltipNumber(hoveredObject.offsetX)}, ${formatTooltipNumber(hoveredObject.offsetY)})`);
            lines.push(`Stretch: (${formatTooltipNumber(hoveredObject.stretchX)}, ${formatTooltipNumber(hoveredObject.stretchY)})`);
        }

        if (settings.showTileInfo && hoveredTile) {
            lines.push(`Tile: (${hoveredTile.x}, ${hoveredTile.y})`);
        }
        if (settings.showPortalInfo) {
            const portal = interactionManager.getHoveredPortal();
            if (portal) {
                lines.push(`Portal -> ${portal.destMapId} (${portal.destX}, ${portal.destY})`);
            }
        }

        if (lines.length === 0) {
            return;
        }

        this.drawTooltip(ctx, hoverPointer.x + 12, hoverPointer.y - 28, lines);
    }

    private drawTooltip(ctx: CanvasRenderingContext2D, x: number, y: number, lines: readonly string[]): void {
        ctx.save();
        ctx.font = '12px Arial, sans-serif';
        const lineHeight = 16;
        const textWidth = lines.reduce((max, line) => Math.max(max, ctx.measureText(line).width), 0);
        const width = textWidth + 16;
        const height = lines.length * lineHeight + 10;
        const canvasSize = getCanvasLogicalSize(this.canvas);
        const drawX = Math.max(8, Math.min(x, canvasSize.width - width - 8));
        const drawY = Math.max(8, Math.min(y, canvasSize.height - height - 8));

        ctx.fillStyle = 'rgba(10, 14, 20, 0.92)';
        ctx.strokeStyle = 'rgba(148, 163, 184, 0.7)';
        ctx.lineWidth = 1;
        ctx.fillRect(drawX, drawY, width, height);
        ctx.strokeRect(drawX, drawY, width, height);

        ctx.fillStyle = '#e5e7eb';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'top';
        lines.forEach((line, index) => {
            ctx.fillText(line, drawX + 8, drawY + 6 + index * lineHeight);
        });
        ctx.restore();
    }
}

function formatTooltipNumber(value: number): string {
    if (!Number.isFinite(value)) {
        return '0';
    }
    return Number.isInteger(value) ? String(value) : value.toFixed(2);
}
