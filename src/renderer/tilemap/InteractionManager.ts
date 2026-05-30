import type { TileData, TilePosition } from '../../model/gamestate/GameState';
import { getDebugHoverTooltipSettings } from '../../settings/debugHoverTooltips';
import { getCachedActorSpriteDrawSize } from '../ActorSpriteCache';
import { getMobVisualHitbox } from '../mobVisuals';
import type { EntityManager } from './EntityManager';
import type { MapLayerRenderer } from './MapLayerRenderer';
import type {
    ActorHoverChangedDetail,
    ActorTargetDetail,
    ObjectHoverChangedDetail,
    ObjectDrawEntry,
    ObjectTargetDetail,
    HoveredActorInfo,
    PixelPosition,
    TileSelectedDetail,
} from './types';
import type { PointerEventName } from './constants';
import type { Viewport } from './viewport';

export class InteractionManager {
    private readonly pointerHandlers = new Map<PointerEventName, (event: PointerEvent) => void>();
    private contextMenuHandler: ((event: MouseEvent) => void) | null = null;

    private hoveredTile: TilePosition | null = null;
    private hoveredTileInFog = false;
    private hoveredActor: HoveredActorInfo | null = null;
    private hoveredObject: ObjectTargetDetail | null = null;
    private hoverPointer: PixelPosition | null = null;
    private skillTargetingActive = false;

    private readonly canvas: HTMLCanvasElement;
    private readonly viewport: Viewport;
    private readonly mapLayer: MapLayerRenderer;
    private readonly entityManager: EntityManager;
    private readonly eventTarget: EventTarget;
    private readonly tileSize: number;

    private isPortalTransitioningFn: () => boolean;
    private getLastCharacterPositionFn: () => TilePosition | null;
    private showEntityContextMenuFn: (pointer: PixelPosition, actor: HoveredActorInfo) => void;
    private hideEntityContextMenuFn: () => void;
    private requestRenderFn: () => void;
    private isWithinActiveRadiusFn: (tile: TilePosition) => boolean;
    private isPlayerHostingOpenBarricadeFn: (playerId?: string) => boolean;
    private getActorStackOffsetFn: (actorId: string, tile: TilePosition) => PixelPosition;
    private getStackableCountAtTileFn: (tile: TilePosition) => number;
    private getTopStackActorIdAtTileFn: (tile: TilePosition) => string | null;
    private readonly getVisibleObjectEntriesFn: () => ObjectDrawEntry[];
    private pickTileFromScreenFn: (screenX: number, screenY: number, margin?: number) => TilePosition | null;
    private getTileDataAtFn: (tile: TilePosition) => TileData | null;

    constructor(
        canvas: HTMLCanvasElement,
        viewport: Viewport,
        mapLayer: MapLayerRenderer,
        entityManager: EntityManager,
        eventTarget: EventTarget,
        tileSize: number,
        callbacks: {
            isPortalTransitioning: () => boolean;
            getLastCharacterPosition: () => TilePosition | null;
            showEntityContextMenu: (pointer: PixelPosition, actor: HoveredActorInfo) => void;
            hideEntityContextMenu: () => void;
            requestRender: () => void;
            isWithinActiveRadius: (tile: TilePosition) => boolean;
            isPlayerHostingOpenBarricade: (playerId?: string) => boolean;
            getActorStackOffset: (actorId: string, tile: TilePosition) => PixelPosition;
            getStackableCountAtTile: (tile: TilePosition) => number;
            getTopStackActorIdAtTile: (tile: TilePosition) => string | null;
            getVisibleObjectEntries: () => ObjectDrawEntry[];
            pickTileFromScreen: (screenX: number, screenY: number, margin?: number) => TilePosition | null;
            getTileDataAt: (tile: TilePosition) => TileData | null;
        }
    ) {
        this.canvas = canvas;
        this.viewport = viewport;
        this.mapLayer = mapLayer;
        this.entityManager = entityManager;
        this.eventTarget = eventTarget;
        this.tileSize = tileSize;

        this.isPortalTransitioningFn = callbacks.isPortalTransitioning;
        this.getLastCharacterPositionFn = callbacks.getLastCharacterPosition;
        this.showEntityContextMenuFn = callbacks.showEntityContextMenu;
        this.hideEntityContextMenuFn = callbacks.hideEntityContextMenu;
        this.requestRenderFn = callbacks.requestRender;
        this.isWithinActiveRadiusFn = callbacks.isWithinActiveRadius;
        this.isPlayerHostingOpenBarricadeFn = callbacks.isPlayerHostingOpenBarricade;
        this.getActorStackOffsetFn = callbacks.getActorStackOffset;
        this.getStackableCountAtTileFn = callbacks.getStackableCountAtTile;
        this.getTopStackActorIdAtTileFn = callbacks.getTopStackActorIdAtTile;
        this.getVisibleObjectEntriesFn = callbacks.getVisibleObjectEntries;
        this.pickTileFromScreenFn = callbacks.pickTileFromScreen;
        this.getTileDataAtFn = callbacks.getTileDataAt;
    }

    public setSkillTargetingActive(active: boolean): void {
        this.skillTargetingActive = active;
    }

    public getHoveredTile(): { tile: TilePosition | null; inFog: boolean } {
        return { tile: this.hoveredTile, inFog: this.hoveredTileInFog };
    }

    public getHoveredPortal(): { destMapId: string; destX: number; destY: number } | null {
        if (!this.hoveredTile) {
            return null;
        }
        if (!this.mapLayer.isAdminPortalOverlayEnabled()) {
            return null;
        }
        const portal = this.mapLayer.getPortalAt(this.hoveredTile.x, this.hoveredTile.y);
        if (!portal) {
            return null;
        }
        return {
            destMapId: portal.destMapId,
            destX: portal.destX,
            destY: portal.destY,
        };
    }

    public getHoveredActor(): HoveredActorInfo | null {
        return this.hoveredActor;
    }

    public getHoveredObject(): ObjectTargetDetail | null {
        return this.hoveredObject;
    }

    public getHoverPointer(): PixelPosition | null {
        return this.hoverPointer;
    }

    public attachPointerEvents(): void {
        const target = this.canvas;

        const moveHandler = (event: PointerEvent): void => {
            const pointer = this.getPointerCoordinates(event);
            this.hoverPointer = pointer ? { ...pointer } : null;
            const actor = pointer ? this.getActorAtScreen(pointer) : null;
            this.setHoveredActor(actor);
            const object = pointer ? this.getObjectAtScreen(pointer) : null;
            this.setHoveredObject(object);
            const hasHoverTarget = Boolean(actor || object);

            const tile = this.getTileFromPointerEvent(event);
            if (!tile) {
                this.clearHover();
                if (hasHoverTarget) {
                    this.canvas.style.cursor = 'pointer';
                    this.requestRenderFn();
                } else {
                    this.canvas.style.cursor = '';
                }
                return;
            }
            const lastCharPos = this.getLastCharacterPositionFn();
            const isFogged = Boolean(lastCharPos && !this.isWithinActiveRadiusFn(tile));
            this.updateHover(tile, isFogged);
            if (hasHoverTarget) {
                this.canvas.style.cursor = 'pointer';
                this.requestRenderFn();
            }
            if (this.shouldRenderPointerTooltip(actor, object, tile)) {
                this.requestRenderFn();
            }

            if ((event.buttons & 0b11) !== 0) {
                this.handleTileClick(tile, this.resolveTileData(tile), event);
            }
        };

        const leaveHandler = (): void => {
            this.hoverPointer = null;
            this.setHoveredActor(null);
            this.setHoveredObject(null);
            this.clearHover();
        };

        const clickHandler = (event: PointerEvent): void => {
            this.hideEntityContextMenuFn();
            // Allow standard click (button 0)
            if (event.button !== 0) {
                return;
            }
            const pointer = this.getPointerCoordinates(event);
            const actor = pointer ? this.getActorAtScreen(pointer) : null;
            const actorDetail = actor ? this.toActorTargetDetail(actor) : null;
            if (actorDetail) {
                const actorSelectedEvent = new CustomEvent<ActorTargetDetail>('actorSelected', {
                    detail: actorDetail,
                    cancelable: true,
                });
                this.eventTarget.dispatchEvent(actorSelectedEvent);
                if (actorSelectedEvent.defaultPrevented) {
                    return;
                }
            }
            const object = pointer ? this.getObjectAtScreen(pointer) : null;
            const objectDetail = object ? this.toObjectTargetDetail(object) : null;
            if (objectDetail) {
                const objectSelectedEvent = new CustomEvent<ObjectTargetDetail>('objectSelected', {
                    detail: objectDetail,
                    cancelable: true,
                });
                this.eventTarget.dispatchEvent(objectSelectedEvent);
                if (objectSelectedEvent.defaultPrevented) {
                    return;
                }
            }
            const tile = this.getTileFromPointerEvent(event);
            if (tile) {
                this.handleTileClick(tile, this.resolveTileData(tile), event);
            }
        };

        this.pointerHandlers.set('pointermove', moveHandler);
        this.pointerHandlers.set('pointerleave', leaveHandler);
        this.pointerHandlers.set('click', clickHandler);

        target.addEventListener('pointermove', moveHandler);
        target.addEventListener('pointerleave', leaveHandler);
        target.addEventListener('click', clickHandler);

        this.contextMenuHandler = (event: MouseEvent): void => {
            if (this.skillTargetingActive) {
                event.preventDefault();
                this.hideEntityContextMenuFn();
                this.eventTarget.dispatchEvent(new Event('skillTargetingCancelled'));
                return;
            }
            const pointer = this.getPointerCoordinates(event);
            const actor = pointer ? this.getContextTargetAtScreen(pointer) : null;
            if (!pointer) {
                this.hideEntityContextMenuFn();
                return;
            }

            if (actor) {
                event.preventDefault();
                event.stopImmediatePropagation();
                this.showEntityContextMenuFn(pointer, actor);
                return;
            }

            // No actor, check for tile
            const tile = this.getTileFromPointerEvent(event as PointerEvent);
            if (tile) {
                event.preventDefault();
                this.hideEntityContextMenuFn();
                this.handleTileClick(tile, this.resolveTileData(tile), event);
            }
        };
        target.addEventListener('contextmenu', this.contextMenuHandler);
    }

    public detachPointerEvents(): void {
        const target = this.canvas;
        for (const [eventName, handler] of this.pointerHandlers) {
            target.removeEventListener(eventName, handler);
        }
        this.pointerHandlers.clear();
        if (this.contextMenuHandler) {
            target.removeEventListener('contextmenu', this.contextMenuHandler);
            this.contextMenuHandler = null;
        }
    }

    public checkHoveredActorExists(): void {
        if (this.hoveredActor && !this.entityManager.getActorVisuals().has(this.hoveredActor.id)) {
            this.setHoveredActor(null);
            this.hideEntityContextMenuFn();
        }
    }

    public checkHoveredObjectExists(): void {
        if (!this.hoveredObject) {
            return;
        }
        const exists = this.getVisibleObjectEntriesFn().some((entry) => entry.item.id === this.hoveredObject?.objectId);
        if (!exists) {
            this.setHoveredObject(null);
        }
    }

    private handleTileClick(tilePosition: TilePosition, tile: TileData | null, pointerEvent?: PointerEvent | MouseEvent): void {
        const pointer = pointerEvent ? this.getPointerCoordinates(pointerEvent) : null;
        const worldPoint = pointer ? this.viewport.screenToWorld(pointer.x, pointer.y) : null;
        const event = new CustomEvent<TileSelectedDetail>('tileSelected', {
            detail: {
                tile,
                tilePosition: { x: tilePosition.x, y: tilePosition.y },
                mapPosition: worldPoint ? { x: worldPoint.x / this.tileSize, y: worldPoint.y / this.tileSize } : undefined,
                screenPosition: pointer ? { x: pointer.x, y: pointer.y } : undefined,
                shiftKey: pointerEvent?.shiftKey,
                button: pointerEvent?.button,
                buttons: 'buttons' in (pointerEvent ?? {}) ? pointerEvent.buttons : undefined,
            }
        });
        this.eventTarget.dispatchEvent(event);
    }

    private getTileFromPointerEvent(event: PointerEvent): TilePosition | null {
        const coords = this.getPointerCoordinates(event);
        if (!coords || this.isPortalTransitioningFn()) {
            return null;
        }
        return this.pickTileFromScreenFn(coords.x, coords.y, 1);
    }

    private resolveTileData(tilePos: TilePosition): TileData | null {
        return this.getTileDataAtFn(tilePos);
    }

    private getPointerCoordinates(event: PointerEvent | MouseEvent): { x: number; y: number } | null {
        const rect = this.canvas.getBoundingClientRect();
        if (!rect.width || !rect.height) {
            return null;
        }
        return {
            x: event.clientX - rect.left,
            y: event.clientY - rect.top
        };
    }

    private updateHover(tile: TilePosition, isFogged: boolean): void {
        if (this.hoveredTile && this.hoveredTile.x === tile.x && this.hoveredTile.y === tile.y) {
            this.hoveredTileInFog = isFogged;
            return;
        }
        this.hoveredTile = { ...tile };
        this.hoveredTileInFog = isFogged;
        this.eventTarget.dispatchEvent(new CustomEvent('tileHoverChanged', {
            detail: {
                tile: { ...tile },
                inFog: isFogged,
            }
        }));
        this.canvas.style.cursor = 'pointer';
        this.requestRenderFn();
    }

    private clearHover(): void {
        if (!this.hoveredTile) {
            if (!this.hoveredActor) {
                this.canvas.style.cursor = '';
            }
            return;
        }
        this.hoveredTile = null;
        this.hoveredTileInFog = false;
        this.eventTarget.dispatchEvent(new CustomEvent('tileHoverChanged', {
            detail: {
                tile: null,
                inFog: false,
            }
        }));
        this.canvas.style.cursor = this.hoveredActor ? 'pointer' : '';
        this.requestRenderFn();
    }

    public setHoveredActor(actor: HoveredActorInfo | null): void {
        const previousId = this.hoveredActor?.id ?? null;
        const nextId = actor?.id ?? null;
        if (previousId === nextId && previousId !== null) {
            this.hoveredActor = actor;
            return;
        }
        this.hoveredActor = actor;
        this.eventTarget.dispatchEvent(new CustomEvent<ActorHoverChangedDetail>('actorHoverChanged', {
            detail: {
                actor: actor ? this.toActorTargetDetail(actor) : null,
            }
        }));
        this.requestRenderFn();
    }

    public setHoveredObject(object: ObjectTargetDetail | null): void {
        const previousId = this.hoveredObject?.objectId ?? null;
        const nextId = object?.objectId ?? null;
        if (previousId === nextId && previousId !== null) {
            // Keep the current object preview stable when the pointer remains on the same object.
            this.hoveredObject = object;
            return;
        }
        this.hoveredObject = object;
        this.eventTarget.dispatchEvent(new CustomEvent<ObjectHoverChangedDetail>('objectHoverChanged', {
            detail: {
                object: object ? this.toObjectTargetDetail(object) : null,
            }
        }));
        this.requestRenderFn();
    }

    private toActorTargetDetail(actor: HoveredActorInfo): ActorTargetDetail | null {
        return {
            actorId: actor.id,
            kind: actor.kind,
            displayName: actor.displayName?.trim() || actor.id,
            position: { x: actor.position.x, y: actor.position.y },
        };
    }

    private toObjectTargetDetail(object: ObjectTargetDetail): ObjectTargetDetail {
        return {
            ...object,
            position: { ...object.position },
        };
    }

    private getActorAtScreen(pointer: PixelPosition): HoveredActorInfo | null {
        let best: HoveredActorInfo | null = null;
        let bestDistanceSq = Number.POSITIVE_INFINITY;

        const actorVisuals = this.entityManager.getActorVisuals();
        const lastCharPos = this.getLastCharacterPositionFn();

        for (const state of actorVisuals.values()) {
            const alphaMultiplier = lastCharPos && !this.isWithinActiveRadiusFn(state.current) ? 0.35 : 1;
            const alpha = state.opacity * alphaMultiplier;

            if (alpha <= 0) continue;
            const actor = state.data;

            const center = this.viewport.worldCenterToScreen(state.currentCenter);
            const stackOffset = this.getActorStackOffsetFn(actor.id, actor.position);
            center.x += stackOffset.x;
            center.y += stackOffset.y;
            if (!this.isPointerInsideActorSprite(pointer, center, actor.entityType)) {
                continue;
            }
            const dx = pointer.x - center.x;
            const dy = pointer.y - center.y;
            const distanceSq = dx * dx + dy * dy;
            if (distanceSq >= bestDistanceSq) {
                continue;
            }

            best = {
                id: actor.id,
                playerId: actor.playerId,
                hasOpenBarricadeRoom: actor.kind === 'remotePlayer'
                    ? this.isPlayerHostingOpenBarricadeFn(actor.playerId)
                    : false,
                kind: actor.kind,
                entityType: actor.entityType,
                center,
                position: { x: actor.position.x, y: actor.position.y },
                displayName: actor.displayName,
                tradeTargetName: actor.kind === 'remotePlayer'
                    ? (actor.displayName?.trim() || actor.id)
                    : undefined,
                hp: actor.hp,
                maxHp: actor.maxHp,
                stamina: actor.stamina,
                maxStamina: actor.maxStamina,
                rotation: actor.rotation ?? 180,
                mobInventoryValue: actor.mobInventoryValue ?? null,
                mobInventoryItemsJson: actor.mobInventoryItemsJson ?? null,
            };
            bestDistanceSq = distanceSq;
        }

        return best;
    }

    private isPointerInsideActorSprite(
        pointer: PixelPosition,
        center: PixelPosition,
        entityType: string | undefined,
    ): boolean {
        if (entityType && entityType !== 'player') {
            const hitbox = getMobVisualHitbox(entityType, this.tileSize);
            const halfWidth = hitbox.width / 2;
            const halfHeight = hitbox.height / 2;
            const hitboxCenterY = center.y + hitbox.offsetY;
            return pointer.x >= center.x - halfWidth
                && pointer.x <= center.x + halfWidth
                && pointer.y >= hitboxCenterY - halfHeight
                && pointer.y <= hitboxCenterY + halfHeight;
        }
        const spriteSize = getCachedActorSpriteDrawSize(this.tileSize);
        const halfSize = spriteSize / 2;
        return pointer.x >= center.x - halfSize
            && pointer.x <= center.x + halfSize
            && pointer.y >= center.y - halfSize
            && pointer.y <= center.y + halfSize;
    }

    private getContextTargetAtScreen(pointer: PixelPosition): HoveredActorInfo | null {
        const actor = this.getActorAtScreen(pointer);
        return actor;
    }

    private shouldRenderPointerTooltip(
        actor: HoveredActorInfo | null,
        object: ObjectTargetDetail | null,
        tile: TilePosition | null,
    ): boolean {
        const settings = getDebugHoverTooltipSettings();
        return Boolean(
            (actor && (typeof actor.hp === 'number' || settings.showEntityInfo))
            || (object && settings.showAssetInfo)
            || (tile && settings.showTileInfo),
        );
    }

    private getObjectAtScreen(pointer: PixelPosition): ObjectTargetDetail | null {
        const objectEntries = this.getVisibleObjectEntriesFn();
        for (let index = objectEntries.length - 1; index >= 0; index -= 1) {
            const entry = objectEntries[index];
            const screen = this.viewport.worldCenterToScreen({ x: entry.anchorX, y: entry.anchorY }, this.mapLayer.getGrid());
            const centerX = screen.x + entry.metrics.spriteCenterX;
            const centerY = screen.y + entry.metrics.spriteCenterY;
            const halfWidth = entry.metrics.drawWidth / 2;
            const halfHeight = entry.metrics.drawHeight / 2;
            const left = centerX - halfWidth;
            const top = centerY - halfHeight;
            const right = centerX + halfWidth;
            const bottom = centerY + halfHeight;
            if (pointer.x < left || pointer.x > right || pointer.y < top || pointer.y > bottom) {
                continue;
            }
            if (entry.kind === 'visualObject') {
                const item = entry.item;
                return {
                    objectId: item.id,
                    objectTypeId: '',
                    assetId: item.assetId,
                    displayName: item.assetId || item.id,
                    placementKind: entry.kind,
                    position: { x: item.x, y: item.y },
                    layer: item.layer ?? 'visualObjects',
                    sortOrder: Number.isFinite(item.sortOrder) ? Math.trunc(Number(item.sortOrder)) : 0,
                    sortY: entry.sortY,
                    offsetX: item.offsetX,
                    offsetY: item.offsetY,
                    stretchX: item.stretchX,
                    stretchY: item.stretchY,
                    flipHorizontal: item.flipHorizontal,
                    flipVertical: item.flipVertical,
                    rotationSteps: item.rotationSteps,
                };
            }

            const item = entry.item;
            const assetId = item.appearance ?? item.asset ?? '';
            return {
                objectId: item.id,
                objectTypeId: item.objectType ?? '',
                assetId,
                displayName: item.objectType || assetId || item.id,
                placementKind: entry.kind,
                position: { x: item.x, y: item.y },
                layer: item.layer ?? 'objects',
                sortOrder: Number.isFinite(item.sortOrder) ? Math.trunc(Number(item.sortOrder)) : 0,
                sortY: entry.sortY,
                offsetX: item.offsetX,
                offsetY: item.offsetY,
                stretchX: item.stretchX,
                stretchY: item.stretchY,
                flipHorizontal: item.flipHorizontal,
                flipVertical: item.flipVertical,
                rotationSteps: item.rotationSteps,
            };
        }
        return null;
    }

}
