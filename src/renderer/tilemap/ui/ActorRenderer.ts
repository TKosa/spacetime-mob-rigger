import type { TilePosition } from '../../../model/gamestate/GameState';
import { drawCachedActorSprite, getCachedActorSpriteDrawSize } from '../../ActorSpriteCache';
import { drawMobVisual, getMobVisualAnchorYOffset, getMobVisualDrawSize, getMobVisualHitbox } from '../../mobVisuals/index';
import { drawCachedLabel, drawCachedSpeechBubble, getCachedLabelSize, getCachedSpeechBubbleSize } from '../../textSpriteCache';
import { COLORS } from '../constants';
import { isRectVisible, type ScreenBounds } from '../culling';
import type { EntityManager } from '../EntityManager';
import type { MapLayerRenderer } from '../MapLayerRenderer';
import type { ActorVisual } from '../types';
import type { Viewport } from '../viewport';
import { getNextSpeechBubbleVisualChangeAtMs, getSpeechBubble } from '../../../chat/speechBubbles';
import { getDebugHoverTooltipSettings } from '../../../settings/debugHoverTooltips';

export interface ActorDrawEntry extends ActorVisual {
    isMoving: boolean;
    /** World-space Y of the actor's ground-contact point (tile center), used for painter's algorithm sorting. */
    sortY: number;
}

interface ResourceBarRect {
    x: number;
    y: number;
    width: number;
    height: number;
    fillWidth: number;
    fillStyle: string;
}

interface ActorVisualBounds {
    left: number;
    top: number;
    right: number;
    bottom: number;
}

export class ActorRenderer {
    private readonly actorsPool: ActorDrawEntry[] = [];
    private readonly resourceBars: ResourceBarRect[] = [];

    constructor(
        private readonly tileSize: number,
        private readonly isWithinActiveRadius: (tile: TilePosition) => boolean,
        private readonly getActorStackOffset: (actorId: string, tile: TilePosition) => { x: number; y: number },
    ) { }

    public beginFrame(): void {
        this.resourceBars.length = 0;
    }

    /**
     * Collect visible actors with their screen positions and a world-space sortY.
     * Returns the list plus a flag for active speech bubbles.
     */
    public collectVisibleActors(
        entityManager: EntityManager,
        lastCharacterPosition: TilePosition | null,
        viewport: Viewport,
        mapLayer: MapLayerRenderer,
        viewportBounds: ScreenBounds,
    ): { actors: ActorDrawEntry[]; hasSpeechBubbles: boolean; speechBubbleNextChangeAtMs: number | null } {
        this.beginFrame();
        const actors = this.actorsPool;
        let actorCount = 0;
        const nowMs = performance.now();

        for (const state of entityManager.getActorVisuals().values()) {
            const alphaMultiplier = lastCharacterPosition && !this.isWithinActiveRadius(state.current) ? 0.35 : 1;
            const alpha = state.opacity * alphaMultiplier;
            if (alpha <= 0) continue;
            const actor = state.data;
            const center = viewport.worldCenterToScreen(state.currentCenter);
            const stackOffset = this.getActorStackOffset(actor.id, actor.position);
            center.x += stackOffset.x;
            center.y += stackOffset.y;
            const isMoving = Math.abs(state.currentCenter.x - state.targetCenter.x) > 0.01 || Math.abs(state.currentCenter.y - state.targetCenter.y) > 0.01;
            const rotation = actor.rotation ?? 180;
            const fallbackColor = actor.kind === 'mob'
                ? (actor.entityType === 'zombie' ? COLORS.zombie : COLORS.enemy)
                : COLORS.player;

            const entry = actors[actorCount] ?? (actors[actorCount] = {
                id: actor.id,
                kind: actor.kind,
                entityType: actor.entityType,
                center: { x: 0, y: 0 },
                rotation: 180,
                color: fallbackColor,
                alpha: 0,
                isMoving: false,
                sortY: 0,
            } as ActorDrawEntry);

            entry.id = actor.id;
            entry.playerId = actor.playerId;
            entry.kind = actor.kind;
            entry.entityType = actor.entityType;
            entry.center.x = center.x;
            entry.center.y = center.y;
            entry.tile = actor.position;
            entry.rotation = rotation;
            entry.color = actor.color ?? fallbackColor;
            entry.accessoriesJson = actor.accessoriesJson;
            entry.label = actor.kind === 'mob' ? undefined : actor.displayName;
            entry.hp = actor.hp;
            entry.maxHp = actor.maxHp;
            entry.stamina = actor.stamina;
            entry.maxStamina = actor.maxStamina;
            entry.alpha = alpha;
            entry.isMoving = isMoving;
            entry.sortY = state.currentCenter.y + stackOffset.y;

            if (this.isActorVisible(entry, viewportBounds, nowMs)) {
                actorCount += 1;
            }
        }

        actors.length = actorCount;
        const speechBubbleNextChangeAtMs = getNextSpeechBubbleVisualChangeAtMs(nowMs);
        return {
            actors,
            hasSpeechBubbles: speechBubbleNextChangeAtMs !== null,
            speechBubbleNextChangeAtMs,
        };
    }

    /**
     * Draw all actors without external sorting. Convenience wrapper used when
     * Y-sorting with objects is not needed (e.g. 3D renderers).
     */
    public drawActors(
        ctx: CanvasRenderingContext2D,
        entityManager: EntityManager,
        lastCharacterPosition: TilePosition | null,
        viewport: Viewport,
        mapLayer: MapLayerRenderer,
        viewportBounds: ScreenBounds,
    ): boolean {
        const { actors, hasSpeechBubbles } = this.collectVisibleActors(
            entityManager, lastCharacterPosition, viewport, mapLayer, viewportBounds,
        );
        const nowMs = performance.now();
        for (const actor of actors) {
            this.drawSingleActor(ctx, actor, nowMs);
        }
        this.flushResourceBars(ctx);
        return hasSpeechBubbles;
    }

    public drawSingleActor(ctx: CanvasRenderingContext2D, actor: ActorDrawEntry, nowMs: number): void {
        const cx = actor.center.x;
        const cy = actor.center.y;
        const alignToTileCenter = true;
        const spriteSize = actor.entityType && actor.entityType !== 'player'
            ? getMobVisualDrawSize(actor.entityType, this.tileSize)
            : getCachedActorSpriteDrawSize(this.tileSize);

        ctx.save();
        if (actor.entityType && actor.entityType !== 'player') {
            drawMobVisual(ctx, {
                cacheKey: actor.id,
                entityType: actor.entityType,
                centerX: cx,
                centerY: cy,
                size: this.tileSize,
                rotation: actor.rotation,
                color: actor.color,
                alpha: actor.alpha,
                isMoving: actor.isMoving,
                alignToTileCenter,
            });
        } else {
            drawCachedActorSprite(ctx, {
                centerX: cx,
                centerY: cy,
                size: this.tileSize,
                rotation: actor.rotation,
                color: actor.color,
                accessoriesJson: actor.accessoriesJson,
                alpha: actor.alpha,
            });
        }

        if (actor.label) {
            const mobAnchorYOffset = getMobVisualAnchorYOffset(actor.entityType, this.tileSize, alignToTileCenter);
            drawCachedLabel(ctx, {
                text: actor.label,
                centerX: cx,
                centerY: cy - mobAnchorYOffset - this.tileSize * 0.65,
                fontPx: Math.max(12, this.tileSize * 0.26),
                alpha: actor.alpha,
            });
        }

        const speechKey = actor.kind === 'self' ? '__self__' : actor.playerId;
        if (speechKey) {
            const speech = getSpeechBubble(speechKey, nowMs);
            if (speech) {
                drawCachedSpeechBubble(ctx, {
                    text: speech.text,
                    centerX: cx,
                    baselineY: cy - this.tileSize * 1.2,
                    fontPx: Math.max(12, this.tileSize * 0.24),
                    maxWidth: this.tileSize * 3.8,
                    alpha: actor.alpha,
                });
            }
        }

        const visualBounds = this.getActorVisualBounds(actor, spriteSize);
        const resourceBarTop = visualBounds.bottom + 1;
        if (typeof actor.hp === 'number' && typeof actor.maxHp === 'number') {
            this.queueResourceBar(cx, resourceBarTop, actor.hp, actor.maxHp, 0, (ratio) => {
                const r = Math.floor(255 * (1 - ratio));
                const g = Math.floor(255 * ratio);
                return `rgb(${r}, ${g}, 60)`;
            });
        }
        if (typeof actor.stamina === 'number' && typeof actor.maxStamina === 'number') {
            this.queueResourceBar(cx, resourceBarTop, actor.stamina, actor.maxStamina, 5, () => '#22c55e');
        }
        if (getDebugHoverTooltipSettings().showActorHoverHitboxes) {
            ctx.strokeStyle = 'rgba(255, 64, 64, 0.95)';
            ctx.lineWidth = 1;
            if (actor.entityType && actor.entityType !== 'player') {
                const hitbox = getMobVisualHitbox(actor.entityType, this.tileSize);
                ctx.strokeRect(
                    cx - hitbox.width / 2,
                    (cy + hitbox.offsetY) - hitbox.height / 2,
                    hitbox.width,
                    hitbox.height,
                );
            } else {
                const halfSize = spriteSize / 2;
                ctx.strokeRect(cx - halfSize, cy - halfSize, spriteSize, spriteSize);
            }
        }
        ctx.restore();
    }

    public flushResourceBars(ctx: CanvasRenderingContext2D): void {
        if (this.resourceBars.length === 0) {
            return;
        }

        ctx.save();
        for (const bar of this.resourceBars) {
            ctx.fillStyle = 'rgba(0, 0, 0, 0.5)';
            ctx.fillRect(bar.x, bar.y, bar.width, bar.height);
            ctx.fillStyle = bar.fillStyle;
            ctx.fillRect(bar.x, bar.y, bar.fillWidth, bar.height);
        }
        ctx.restore();

        this.resourceBars.length = 0;
    }

    private queueResourceBar(
        cx: number,
        topY: number,
        current: number,
        max: number,
        offsetY: number,
        colorForRatio: (ratio: number) => string
    ): void {
        if (max <= 0) return;
        const barWidth = this.tileSize * 0.7;
        const barHeight = 4;
        const barX = cx - barWidth / 2;
        const barY = topY + offsetY;
        const ratio = Math.max(0, Math.min(1, current / max));
        this.resourceBars.push({
            x: barX,
            y: barY,
            width: barWidth,
            height: barHeight,
            fillWidth: barWidth * ratio,
            fillStyle: colorForRatio(ratio),
        });
    }

    private getActorVisualBounds(actor: ActorVisual, spriteSize: number): ActorVisualBounds {
        if (actor.entityType && actor.entityType !== 'player') {
            const hitbox = getMobVisualHitbox(actor.entityType, this.tileSize);
            return {
                left: actor.center.x - hitbox.width / 2,
                top: (actor.center.y + hitbox.offsetY) - hitbox.height / 2,
                right: actor.center.x + hitbox.width / 2,
                bottom: (actor.center.y + hitbox.offsetY) + hitbox.height / 2,
            };
        }
        const halfSize = spriteSize / 2;
        return {
            left: actor.center.x - halfSize,
            top: actor.center.y - halfSize,
            right: actor.center.x + halfSize,
            bottom: actor.center.y + halfSize,
        };
    }

    private isActorVisible(actor: ActorVisual, viewportBounds: ScreenBounds, nowMs: number): boolean {
        const spriteSize = actor.entityType && actor.entityType !== 'player'
            ? getMobVisualDrawSize(actor.entityType, this.tileSize)
            : getCachedActorSpriteDrawSize(this.tileSize);
        const visualBounds = this.getActorVisualBounds(actor, spriteSize);
        let boundsLeft = visualBounds.left;
        let boundsTop = visualBounds.top;
        let boundsRight = visualBounds.right;
        let boundsBottom = visualBounds.bottom;

        if (actor.label) {
            const labelSize = getCachedLabelSize(actor.label, Math.max(12, this.tileSize * 0.26));
            boundsLeft = Math.min(boundsLeft, actor.center.x - labelSize.width / 2);
            boundsTop = Math.min(boundsTop, (actor.center.y - this.tileSize * 0.65) - labelSize.height / 2);
            boundsRight = Math.max(boundsRight, actor.center.x + labelSize.width / 2);
        }

        const speechKey = actor.kind === 'self' ? '__self__' : actor.playerId;
        const speech = speechKey ? getSpeechBubble(speechKey, nowMs) : null;
        if (speech) {
            const bubbleSize = getCachedSpeechBubbleSize(
                speech.text,
                Math.max(12, this.tileSize * 0.24),
                this.tileSize * 3.8,
            );
            const bubbleLeft = actor.center.x - bubbleSize.width / 2;
            const bubbleTop = (actor.center.y - this.tileSize * 1.2) - bubbleSize.bubbleHeight;
            boundsLeft = Math.min(boundsLeft, bubbleLeft);
            boundsTop = Math.min(boundsTop, bubbleTop);
            boundsRight = Math.max(boundsRight, bubbleLeft + bubbleSize.width);
        }

        boundsBottom = Math.max(boundsBottom, visualBounds.bottom + 10);
        return isRectVisible(viewportBounds, boundsLeft, boundsTop, boundsRight - boundsLeft, boundsBottom - boundsTop);
    }

}
