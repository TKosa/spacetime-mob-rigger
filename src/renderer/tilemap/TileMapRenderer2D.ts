import type {
    GameState,
    MapDefinition,
    TilePosition,
} from '../../model/gamestate/GameState';
import { WorldSurface } from '../../model/world/WorldSurface';
import { PortalTransitionAnimator } from '../skillVisualEffects/PortalTransitionAnimator';
import { ExplosionEffect } from '../skillVisualEffects/ExplosionEffect';
import { SmiteEffect } from '../skillVisualEffects/SmiteEffect';
import { CastTargetEffect } from '../skillVisualEffects/CastTargetEffect';
import type { ActiveZoneData } from '../../spacetime/modules/SkillModule';
import { playSharedMapAnimation } from '../mapEvents/effectPlayback';

import { COLORS, DEFAULT_FRAME_DELTA_MS, FOG_OVERLAY_CACHE_SCALE, IDLE_FRAME_INTERVAL_MS, MAX_FRAME_DELTA_MS } from './constants';
import { Viewport } from './viewport';
import { MapLayerRenderer } from './MapLayerRenderer';
import { compareObjectDrawEntries, StaticObjectLayerRenderer, type ObjectDrawEntry } from './StaticObjectLayerRenderer';
import { drawResolvedMapObjectSprite } from './mapObjectSprites';
import { EntityManager } from './EntityManager';
import { InteractionManager } from './InteractionManager';
import { UIRenderer } from './UIRenderer';
import type { TileMapRendererOptions, VisualEffect, TileSelectedDetail, EntityProfileDetail, EntityContextActionDetail, ActorTargetDetail, HoveredActorInfo, PixelPosition, InterpolatedActorData } from './types';
import type { ActorDrawEntry } from './ui/ActorRenderer';
import { subscribeToSpeechBubbleUpdates } from '../../chat/speechBubbles';
import { resolveRemainingTicks, withParsedPayload } from '../mapEvents/animationHandlers';
import { mobAppearanceNeedsContinuousIdleAnimation } from '../mobVisuals/appearanceRegistry';
import type { AdminSpawnZoneRecord } from '../../spacetime/types';
import { subscribeDebugHoverTooltipSettings } from '../../settings/debugHoverTooltips';

type StackRenderEntry =
    | { kind: 'actor'; id: string; actor: ActorDrawEntry }
    | { kind: 'groundItem'; id: string; object: ObjectDrawEntry };

function positiveModulo(value: number, modulus: number): number {
    return ((value % modulus) + modulus) % modulus;
}

function hashStringToUnit(id: string, salt: number): number {
    let hash = 2166136261 ^ salt;
    for (let i = 0; i < id.length; i += 1) {
        hash ^= id.charCodeAt(i);
        hash = Math.imul(hash, 16777619);
    }
    return (hash >>> 0) / 0xffffffff;
}

function resolveStackOffset(id: string, maxRadius: number): PixelPosition {
    const angle = hashStringToUnit(id, 17) * Math.PI * 2;
    const radius = (0.35 + hashStringToUnit(id, 53) * 0.65) * maxRadius;
    return {
        x: Math.cos(angle) * radius,
        y: Math.sin(angle) * radius,
    };
}

export class TileMapRenderer extends EventTarget {
    public static async create(options: TileMapRendererOptions): Promise<TileMapRenderer> {
        const renderer = new TileMapRenderer(options);
        await renderer.initialize();
        return renderer;
    }

    private readonly container: HTMLElement;
    private readonly tileSize: number;
    private gameState: GameState;
    private currentMapId: string;
    private destroyed = false;

    private readonly backgroundCanvas: HTMLCanvasElement;
    private readonly lowerOverlayCanvas: HTMLCanvasElement;
    private readonly animatedObjectOverlay: HTMLDivElement;
    private readonly canvas: HTMLCanvasElement;
    private lowerOverlayCtx: CanvasRenderingContext2D | null = null;
    private ctx: CanvasRenderingContext2D | null = null;

    public viewport: Viewport;
    public mapLayer: MapLayerRenderer;
    private staticObjectLayer: StaticObjectLayerRenderer;
    private entityManager: EntityManager;
    private interactionManager: InteractionManager;
    private uiRenderer: UIRenderer;

    private portalTransition: PortalTransitionAnimator | null = null;
    private deferredPortalMapSwap: { map: MapDefinition; mapId: string } | null = null;
    private revealMapObjectsAfterPortalTransition = false;
    private resizeObserver: ResizeObserver | null = null;

    private cameraFocus: TilePosition | null = null;
    private cameraFocusWorldCenter: PixelPosition | null = null;
    private cameraFollowSelf = false;
    private lastCharacterPosition: TilePosition | null = null;
    private selfSnapTarget: TilePosition | null = null;
    private localCharacterRotation: number = 180;
    private playerDisplayName: string = '';

    private animationFrameId: number | null = null;
    private renderTimeoutId: number | null = null;
    private lastFrameTimestamp: number | null = null;
    private lastIdleFrameTimestamp: number | null = null;
    private pendingRender = false;
    private isRenderingFrame = false;
    private lowerOverlayDirty = true;
    private lastLowerOverlayCameraOffset: { x: number; y: number } | null = null;
    private frameTileWorldCenterCache = new Map<string, PixelPosition>();
    private activeRangeMask: Uint8Array | null = null;
    private activeRangeMaskMapWidth = 0;
    private activeRangeMaskMapHeight = 0;
    private activeRangeMaskCenterX = Number.NaN;
    private activeRangeMaskCenterY = Number.NaN;
    private activeRangeMaskRadius = Number.NaN;
    private activeZones: ActiveZoneData[] = [];
    private adminSpawnZones: AdminSpawnZoneRecord[] = [];
    private adminSpawnZoneOverlayEnabled = false;
    private lastPoisonFogLogTick = -1;
    private canvasLogicalWidth = 0;
    private canvasLogicalHeight = 0;
    private canvasDevicePixelRatio = 1;
    private readonly unsubscribeSpeechBubbleUpdates: () => void;
    private readonly stackOrderByTile = new Map<string, number>();
    private stackIdentityIndexCache: Map<string, Array<{ kind: 'actor'; id: string; actorId: string } | { kind: 'groundItem'; id: string }>> | null = null;
    private stackIdentityIndexCacheTick = Number.NaN;
    private stackIdentityIndexCacheMapId: string | null = null;
    private fogOverlayCanvas: HTMLCanvasElement | null = null;
    private fogOverlayCtx: CanvasRenderingContext2D | null = null;
    private fogOverlayOriginX = 0;
    private fogOverlayOriginY = 0;
    private fogOverlayWorldWidth = 0;
    private fogOverlayWorldHeight = 0;
    private fogOverlayKey: string | null = null;
    private readonly unsubscribeDebugHoverTooltipSettings: () => void;
    private readonly worldSurface: WorldSurface;

    private constructor(options: TileMapRendererOptions) {
        super();
        this.container = options.container;
        this.tileSize = options.tileSize ?? 48;
        this.gameState = options.gameState;
        this.worldSurface = new WorldSurface(options.gameState);
        this.currentMapId = options.gameState.getCurrentMapId();

        this.backgroundCanvas = document.createElement('canvas');
        this.backgroundCanvas.style.position = 'absolute';
        this.backgroundCanvas.style.top = '0';
        this.backgroundCanvas.style.left = '0';
        this.backgroundCanvas.style.pointerEvents = 'none';

        this.lowerOverlayCanvas = document.createElement('canvas');
        this.lowerOverlayCanvas.style.position = 'absolute';
        this.lowerOverlayCanvas.style.top = '0';
        this.lowerOverlayCanvas.style.left = '0';
        this.lowerOverlayCanvas.style.pointerEvents = 'none';

        this.animatedObjectOverlay = document.createElement('div');
        this.animatedObjectOverlay.style.position = 'absolute';
        this.animatedObjectOverlay.style.top = '0';
        this.animatedObjectOverlay.style.left = '0';
        this.animatedObjectOverlay.style.pointerEvents = 'none';
        this.animatedObjectOverlay.style.overflow = 'hidden';

        this.canvas = document.createElement('canvas');
        this.canvas.style.position = 'absolute';
        this.canvas.style.top = '0';
        this.canvas.style.left = '0';
        this.canvas.style.touchAction = 'none';
        this.canvas.style.userSelect = 'none';
        this.canvas.style.cursor = '';

        if (getComputedStyle(this.container).position === 'static') {
            this.container.style.position = 'relative';
        }
        this.container.style.overflow = 'hidden';
        this.container.style.backgroundColor = COLORS.background;

        this.viewport = new Viewport(this.tileSize);
        this.mapLayer = new MapLayerRenderer(
            this.tileSize,
            options.map,
            this.backgroundCanvas,
            () => this.scheduleRender()
        );
        this.staticObjectLayer = new StaticObjectLayerRenderer(
            this.tileSize,
            options.map,
            options.gameState.getObjects(),
            this.animatedObjectOverlay,
            () => this.scheduleRender()
        );
        this.entityManager = new EntityManager();
        this.uiRenderer = new UIRenderer(
            this.container,
            this.canvas,
            this.tileSize,
            this,
            () => this.activeRadius,
            (tile) => this.isWithinActiveRadius(tile),
            (actorId, tile) => this.getActorStackOffset(actorId, tile),
            () => this.markLowerOverlayDirty(),
        );

        this.interactionManager = new InteractionManager(
            this.canvas,
            this.viewport,
            this.mapLayer,
            this.entityManager,
            this,
            this.tileSize,
            {
                isPortalTransitioning: () => this.isPortalTransitioning(),
                getLastCharacterPosition: () => this.lastCharacterPosition,
                showEntityContextMenu: (pointer, actor) => this.uiRenderer.showEntityContextMenu(pointer, actor),
                hideEntityContextMenu: () => this.uiRenderer.hideEntityContextMenu(),
                requestRender: () => this.markLowerOverlayDirty(),
                isWithinActiveRadius: (tile) => this.isWithinActiveRadius(tile),
                isPlayerHostingOpenBarricade: (playerId) =>
                    this.gameState.isPlayerHostingOpenBarricade(playerId),
                getActorStackOffset: (actorId, tile) => this.getActorStackOffset(actorId, tile),
                getStackableCountAtTile: (tile) => this.countStackablesAtTile(tile),
                getTopStackActorIdAtTile: (tile) => this.getTopStackActorIdAtTile(tile),
                getVisibleObjectEntries: () => this.staticObjectLayer.getVisibleObjectEntries(this.viewport),
                pickTileFromScreen: (screenX, screenY, margin = 0) => this.pickTileFromScreen(screenX, screenY, margin),
                getTileDataAt: (tile) => this.worldSurface.getTile(tile),
            }
        );
        this.unsubscribeSpeechBubbleUpdates = subscribeToSpeechBubbleUpdates(() => this.scheduleRender());
        this.unsubscribeDebugHoverTooltipSettings = subscribeDebugHoverTooltipSettings(() => this.scheduleRender());
    }

    public get view(): HTMLElement | null {
        return this.destroyed ? null : this.canvas;
    }

    public get activeRadius(): number {
        return this.gameState.getViewRadius();
    }

    public getCameraFocus(): TilePosition | null {
        if (this.cameraFollowSelf) {
            return this.getVisualCharacterPosition();
        }
        return this.cameraFocus;
    }

    public getCurrentMap(): MapDefinition {
        return this.mapLayer.getMap();
    }

    public getCurrentGrid() {
        return this.mapLayer.getGrid();
    }

    public getViewSize(): { width: number; height: number } {
        return {
            width: this.canvasLogicalWidth,
            height: this.canvasLogicalHeight,
        };
    }

    public worldToScreenCenter(x: number, y: number): PixelPosition {
        const worldCenter = this.getCachedWorldCenter(x, y);
        if (worldCenter) {
            return this.viewport.worldCenterToScreen(worldCenter);
        }
        return this.viewport.worldToScreenCenter(x, y, this.mapLayer.getGrid());
    }

    public worldCenterToScreen(center: PixelPosition): PixelPosition {
        return this.viewport.worldCenterToScreen(center);
    }

    public mapPositionToScreen(mapX: number, mapY: number): PixelPosition {
        return this.viewport.worldCenterToScreen({
            x: mapX * this.tileSize,
            y: mapY * this.tileSize,
        });
    }

    public isWithinActiveRadius(tile: TilePosition): boolean {
        const center = this.lastCharacterPosition ?? this.gameState.getCharacterPosition() ?? null;
        if (!center) {
            return true;
        }
        this.refreshActiveRangeMask(center);
        const tileX = Math.floor(tile.x);
        const tileY = Math.floor(tile.y);
        if (
            tileX < 0
            || tileY < 0
            || tileX >= this.activeRangeMaskMapWidth
            || tileY >= this.activeRangeMaskMapHeight
            || !this.activeRangeMask
        ) {
            return false;
        }
        return this.activeRangeMask[(tileY * this.activeRangeMaskMapWidth) + tileX] === 1;
    }

    public screenToTile(screenX: number, screenY: number): TilePosition | null {
        const grid = this.mapLayer.getGrid();
        const bounds = this.getInteractionTileBounds();
        return this.viewport.screenToTileInBounds(screenX, screenY, grid, bounds, 0);
    }

    public screenToMapPosition(event: MouseEvent | DragEvent): PixelPosition | null {
        const canvas = this.view;
        if (!(canvas instanceof HTMLCanvasElement)) {
            return null;
        }
        const rect = canvas.getBoundingClientRect();
        if (!rect.width || !rect.height) {
            return null;
        }
        const screenX = event.clientX - rect.left;
        const screenY = event.clientY - rect.top;
        if (!this.screenToTile(screenX, screenY)) {
            return null;
        }
        const world = this.viewport.screenToWorld(screenX, screenY);
        return {
            x: world.x / this.tileSize,
            y: world.y / this.tileSize,
        };
    }

    private pickTileFromScreen(screenX: number, screenY: number, margin = 0): TilePosition | null {
        const grid = this.mapLayer.getGrid();
        const bounds = this.getInteractionTileBounds();
        return this.viewport.screenToTileInBounds(screenX, screenY, grid, bounds, margin);
    }

    private getInteractionTileBounds(): { minX: number; minY: number; maxX: number; maxY: number } {
        return this.worldSurface.getBounds();
    }

    public setCameraFocus(position: TilePosition): void {
        this.cameraFocus = { ...position };
        this.cameraFocusWorldCenter = this.resolveWorldCenter(position);
        const visualPosition = this.getVisualCharacterPosition();
        this.cameraFollowSelf =
            visualPosition !== null
            && visualPosition.x === position.x
            && visualPosition.y === position.y;
        this.markLowerOverlayDirty();
    }

    public panCameraByScreen(deltaX: number, deltaY: number): void {
        this.cameraFollowSelf = false;
        const baseCenter = this.cameraFocusWorldCenter
            ?? (this.cameraFocus ? this.resolveWorldCenter(this.cameraFocus) : null)
            ?? (this.lastCharacterPosition ? this.resolveWorldCenter(this.lastCharacterPosition) : null);
        if (!baseCenter) {
            return;
        }
        this.cameraFocusWorldCenter = {
            x: baseCenter.x + deltaX,
            y: baseCenter.y + deltaY,
        };
        this.markLowerOverlayDirty();
    }

    public rotateCameraOrbit(_direction: 'left' | 'right'): void {
        // 2D view has no perspective orbit; keep Q/E harmless when 2D is selected.
    }

    public getVisualCharacterPosition(): TilePosition | null {
        const selfState = this.entityManager.getSelfActorState(this.gameState);
        return selfState?.current ?? this.lastCharacterPosition;
    }

    public markActorSnap(entityId: string, target: TilePosition): void {
        this.entityManager.markActorSnap(entityId, target);
    }

    public setCharacterPosition(position: TilePosition, options?: { immediate?: boolean; rotation?: number }): void {
        const previousTarget = this.lastCharacterPosition;
        this.lastCharacterPosition = { ...position };
        this.refreshActiveRangeMask(this.lastCharacterPosition);
        const authoritativeRotation =
            options?.rotation !== undefined
                ? options.rotation
                : this.gameState.getCharacterRotation();
        this.localCharacterRotation = authoritativeRotation;

        const shouldSnap = options?.immediate || !previousTarget;
        if (shouldSnap) {
            this.selfSnapTarget = { ...position };
            this.uiRenderer.setActiveRangeCenter({ ...position });
            if (!this.cameraFocus) {
                this.setCameraFocus(position);
            }
        } else {
            const activeCenter = this.uiRenderer.getActiveRangeCenter();
            if (!activeCenter || activeCenter.x !== position.x || activeCenter.y !== position.y) {
                this.uiRenderer.setActiveRangeCenter({ ...position });
            }
        }

        this.markLowerOverlayDirty();
    }

    public setQueuePreview(queue: (TilePosition | null)[]): void {
        this.uiRenderer.setQueuePreview(queue);
        this.markLowerOverlayDirty();
    }

    public setActiveZones(zones: ActiveZoneData[]): void {
        this.activeZones = zones;
        this.scheduleRender();
    }

    public setAdminSpawnZoneOverlayEnabled(enabled: boolean): void {
        if (this.adminSpawnZoneOverlayEnabled === enabled) {
            return;
        }
        this.adminSpawnZoneOverlayEnabled = enabled;
        this.markLowerOverlayDirty();
    }

    public setAdminPortalOverlayEnabled(enabled: boolean): void {
        this.mapLayer.setAdminPortalOverlayEnabled(enabled);
        this.markLowerOverlayDirty();
    }

    public setAdminSpawnZones(zones: AdminSpawnZoneRecord[]): void {
        this.adminSpawnZones = zones.map((zone) => ({ ...zone }));
        this.markLowerOverlayDirty();
    }

    public requestRender(): void {
        const currentMap = this.gameState.getMap();
        if (currentMap !== this.mapLayer.getMap()) {
            const nextMapId = this.gameState.getCurrentMapId();
            if (nextMapId !== this.currentMapId) {
                if (this.shouldDeferPortalMapSwap()) {
                    this.deferredPortalMapSwap = { map: currentMap, mapId: nextMapId };
                    this.scheduleRender();
                    return;
                }
                this.swapToNewMap(currentMap, nextMapId);
                this.markLowerOverlayDirty();
                return;
            }
            this.mapLayer.setMap(currentMap);
            this.staticObjectLayer.setMap(currentMap);
            this.staticObjectLayer.setObjects(this.gameState.getObjects());
            this.syncCanvasDimensions();
            this.markLowerOverlayDirty();
        }
        this.scheduleRender();
    }

    public setPlayerDisplayName(displayName: string): void {
        this.playerDisplayName = displayName;
        const selfState = this.entityManager.getSelfActorState(this.gameState);
        if (selfState) {
            selfState.data = { ...selfState.data, displayName: displayName || undefined };
        }
        this.scheduleRender();
    }

    public setSkillTargetingActive(active: boolean): void {
        this.interactionManager.setSkillTargetingActive(active);
    }

    public addEffect(effect: VisualEffect): void {
        if (this.isPortalTransitioning()) {
            effect.disposeScene?.();
            return;
        }
        this.entityManager.addEffect(effect);
        this.scheduleRender();
    }

    public isPortalTransitioning(): boolean {
        return !!this.portalTransition?.isActive();
    }

    public startPortalTransition(onFadeOutComplete: () => void | Promise<void>, onComplete: () => void): void {
        if (this.portalTransition?.isActive()) {
            console.warn('[Renderer] Portal transition already in progress');
            return;
        }

        this.entityManager.clearEffects();
        this.portalTransition = new PortalTransitionAnimator();
        this.portalTransition.startTransition({
            onFadeOutComplete,
            onComplete: () => {
                this.portalTransition = null;
                this.deferredPortalMapSwap = null;
                this.revealMapObjectsAfterPortalTransition = false;
                this.animatedObjectOverlay.style.visibility = 'visible';
                onComplete();
                this.scheduleRender();
            }
        });
        this.scheduleRender();
    }

    public cancelPortalTransition(): void {
        if (!this.portalTransition) {
            return;
        }
        this.portalTransition.cancelAnimation();
        this.portalTransition = null;
        this.deferredPortalMapSwap = null;
        this.revealMapObjectsAfterPortalTransition = false;
        this.animatedObjectOverlay.style.visibility = 'visible';
        this.scheduleRender();
    }

    public playAnimation(animationName: string, payloadJson: string): void {
        if (playSharedMapAnimation({
            animationName,
            payloadJson,
            tileSize: this.tileSize,
            tileToScreenCenter: (x, y) => this.worldToScreenCenter(x, y),
            clipTilePath: (ctx, tileX, tileY) => {
                const center = this.worldToScreenCenter(tileX, tileY);
                this.mapLayer.getGrid().drawTilePath(ctx, center.x, center.y, this.tileSize, tileX, tileY);
            },
            resolveEntityPosition: (entityId) => this.resolveRenderableEntityPosition(entityId),
            addEffect: (effect) => this.addEffect(effect),
        })) {
            return;
        }

        if (animationName === 'skill_cast_start') {
            withParsedPayload<{ skillId?: string; targetX?: number; targetY?: number; resolveTick?: number }>('skill_cast_start', payloadJson, (payload) => {
                const { skillId, targetX, targetY, resolveTick } = payload;
                if (typeof targetX !== 'number' || typeof targetY !== 'number') {
                    return;
                }
                const isMeteor = skillId === 'summon_meteor';
                this.addEffect(new CastTargetEffect({
                    x: targetX,
                    y: targetY,
                    radiusTiles: isMeteor ? 2 : 0.75,
                    durationSeconds: resolveRemainingTicks(this.gameState.getTick(), { skillId, targetX, targetY, resolveTick }),
                    tileToScreenCenter: (tx: number, ty: number) => this.worldToScreenCenter(tx, ty),
                    tileSize: this.tileSize,
                    strokeColor: isMeteor ? 'rgba(255, 145, 77, 0.95)' : 'rgba(250, 204, 21, 0.9)',
                    fillColor: isMeteor ? 'rgba(153, 27, 27, 0.55)' : 'rgba(180, 83, 9, 0.3)',
                }));
            });
        } else if (animationName === 'summon_meteor') {
            try {
                const payload = JSON.parse(payloadJson);
                const { x, y, radius } = payload;
                if (typeof x === 'number' && typeof y === 'number') {
                    const safeRadius = typeof radius === 'number' && Number.isFinite(radius) && radius >= 0 ? radius : 2;
                    this.addEffect(new SmiteEffect({
                        target: { x, y },
                        tileToScreenCenter: (tx: number, ty: number) => this.worldToScreenCenter(tx, ty),
                        tileSize: this.tileSize,
                    }));
                    this.addEffect(new ExplosionEffect({
                        x,
                        y,
                        radius: safeRadius,
                        tileToScreenCenter: (tx: number, ty: number) => this.worldToScreenCenter(tx, ty),
                        tileSize: this.tileSize,
                    }));
                }
            } catch (e) {
                console.error('Failed to parse summon_meteor payload', e);
            }
        }
    }

    private resolveRenderableEntityPosition(entityId: string): { x: number; y: number } | null {
        const visuals = this.entityManager.getActorVisuals();
        const selfPlayerId = this.gameState.getSelfPlayerId();
        const selfIdMatched =
            entityId === selfPlayerId
            || (entityId.startsWith('player-') && selfPlayerId != null && entityId.slice('player-'.length) === selfPlayerId);
        const entityNode = visuals.get(entityId)
            || (entityId === this.gameState.getSelfEntityId()
                || selfIdMatched
                ? this.entityManager.getSelfActorState(this.gameState)
                : null)
            || (() => {
                for (const actor of visuals.values()) {
                    if (actor.data.playerId === entityId) {
                        return actor;
                    }
                    if (entityId.startsWith('player-') && actor.data.playerId === entityId.slice('player-'.length)) {
                        return actor;
                    }
                }
                return null;
            })();
        return entityNode ? { x: entityNode.current.x, y: entityNode.current.y } : null;
    }

    public startPortalFadeIn(): void {
        if (!this.portalTransition) {
            console.warn('[Renderer] No portal transition to fade in from');
            return;
        }
        this.applyDeferredPortalMapSwap();
        this.portalTransition.startFadeIn();
        this.scheduleRender();
    }

    public swapToNewMap(map: MapDefinition, mapId: string): void {
        if (map.width <= 0 || map.height <= 0) {
            console.error('[RENDERER] Invalid map dimensions caught in swapToNewMap', map);
        }
        const preserveEntityVisuals = this.shouldPreserveOverworldVisualState(map);

        this.currentMapId = mapId;
        this.mapLayer.setMap(map);
        this.staticObjectLayer.setMap(map);
        this.staticObjectLayer.setObjects(this.gameState.getObjects());
        this.deferredPortalMapSwap = null;
        if (this.portalTransition?.isActive()) {
            this.revealMapObjectsAfterPortalTransition = true;
            this.animatedObjectOverlay.style.visibility = 'hidden';
        }
        if (preserveEntityVisuals) {
            // Keep existing actor world centers untouched across streamed overworld
            // map swaps. Reprojecting local coords against the new current scene
            // introduces artificial long-distance interpolation.
        } else {
            this.entityManager.clear();
            this.activeZones = [];
            this.lastPoisonFogLogTick = -1;
        }
        this.invalidateFogOverlayCache();

        this.syncCanvasDimensions();

        this.scheduleRender();
    }

    public refreshCurrentMap(map: MapDefinition): void {
        if (map.width <= 0 || map.height <= 0) {
            console.error('[RENDERER] Invalid map dimensions caught in refreshCurrentMap', map);
        }
        const nextMapId = this.gameState.getCurrentMapId();
        if (nextMapId !== this.currentMapId && this.shouldDeferPortalMapSwap()) {
            this.deferredPortalMapSwap = { map, mapId: nextMapId };
            this.scheduleRender();
            return;
        }
        this.currentMapId = nextMapId;
        this.mapLayer.setMap(map);
        this.staticObjectLayer.setMap(map);
        this.staticObjectLayer.setObjects(this.gameState.getObjects());
        if (this.portalTransition?.isActive() && this.portalTransition.getPhase() !== 'fadeOut') {
            this.revealMapObjectsAfterPortalTransition = true;
            this.animatedObjectOverlay.style.visibility = 'hidden';
        }
        this.invalidateFogOverlayCache();
        this.syncCanvasDimensions();
        this.markLowerOverlayDirty();
    }

    public destroy(): void {
        this.destroyed = true;
        this.unsubscribeSpeechBubbleUpdates();
        this.unsubscribeDebugHoverTooltipSettings();
        this.activeZones = [];
        this.lastPoisonFogLogTick = -1;
        this.resizeObserver?.disconnect();
        this.resizeObserver = null;
        this.mapLayer.destroy();
        this.staticObjectLayer.destroy();
        this.uiRenderer.destroy();
        this.interactionManager.detachPointerEvents();
        this.canvas.removeEventListener('wheel', this.handleStackOrderWheel);
        this.stopRenderLoop();
        this.lowerOverlayCtx = null;
        this.ctx = null;
        this.container.innerHTML = '';
    }

    private shouldDeferPortalMapSwap(): boolean {
        return this.portalTransition?.getPhase() === 'fadeOut';
    }

    private applyDeferredPortalMapSwap(): void {
        const pending = this.deferredPortalMapSwap;
        if (!pending) {
            return;
        }
        this.swapToNewMap(pending.map, pending.mapId);
        this.deferredPortalMapSwap = null;
    }

    private shouldRenderMapObjects(): boolean {
        return !(this.revealMapObjectsAfterPortalTransition && this.portalTransition?.isActive());
    }

    private shouldPreserveOverworldVisualState(nextMap: MapDefinition): boolean {
        void nextMap;
        return false;
    }

    // Initialization

    private async initialize(): Promise<void> {
        this.container.innerHTML = '';
        this.container.appendChild(this.backgroundCanvas);
        this.container.appendChild(this.lowerOverlayCanvas);
        this.container.appendChild(this.animatedObjectOverlay);
        this.container.appendChild(this.canvas);
        this.syncCanvasDimensions();
        this.setupResizeObserver();

        this.lowerOverlayCtx = this.lowerOverlayCanvas.getContext('2d');
        if (!this.lowerOverlayCtx) {
            console.error('[TileMapRenderer2D] Failed to initialize lower overlay context');
            return;
        }
        this.ctx = this.canvas.getContext('2d');
        if (!this.ctx) {
            console.error('[TileMapRenderer2D] Failed to initialize rendering context');
            return;
        }
        this.syncCanvasDimensions();
        this.lowerOverlayCtx.imageSmoothingEnabled = true;
        this.ctx.imageSmoothingEnabled = true;

        this.interactionManager.attachPointerEvents();
        this.canvas.addEventListener('wheel', this.handleStackOrderWheel, { passive: false });
        this.scheduleRender();
    }

    private setupResizeObserver(): void {
        if (typeof ResizeObserver === 'undefined') {
            return;
        }

        this.resizeObserver?.disconnect();
        this.resizeObserver = new ResizeObserver(() => {
            this.syncCanvasDimensions();
            this.scheduleRender();
        });
        this.resizeObserver.observe(this.container);
    }

    private syncCanvasDimensions(): void {
        const containerRect = this.container.getBoundingClientRect();
        this.viewport.setContainerRect(containerRect);

        // Background map layer knows its own pixel sizes perfectly from MapDef
        this.mapLayer.syncCanvasDimensions(containerRect.width, containerRect.height);
        this.staticObjectLayer.syncCanvasDimensions(containerRect.width, containerRect.height);

        const viewportWidth = Math.max(1, Math.round(containerRect.width));
        const viewportHeight = Math.max(1, Math.round(containerRect.height));
        const devicePixelRatio = window.devicePixelRatio || 1;
        const backingWidth = Math.max(1, Math.round(viewportWidth * devicePixelRatio));
        const backingHeight = Math.max(1, Math.round(viewportHeight * devicePixelRatio));

        this.canvasLogicalWidth = viewportWidth;
        this.canvasLogicalHeight = viewportHeight;
        this.canvasDevicePixelRatio = devicePixelRatio;

        this.lowerOverlayCanvas.style.width = `${viewportWidth}px`;
        this.lowerOverlayCanvas.style.height = `${viewportHeight}px`;
        this.lowerOverlayCanvas.width = backingWidth;
        this.lowerOverlayCanvas.height = backingHeight;
        this.canvas.style.width = `${viewportWidth}px`;
        this.canvas.style.height = `${viewportHeight}px`;
        this.canvas.width = backingWidth;
        this.canvas.height = backingHeight;
        this.lowerOverlayDirty = true;
        this.lastLowerOverlayCameraOffset = null;
        if (this.lowerOverlayCtx) {
            this.lowerOverlayCtx.setTransform(devicePixelRatio, 0, 0, devicePixelRatio, 0, 0);
            this.lowerOverlayCtx.imageSmoothingEnabled = true;
        }
        if (this.ctx) {
            this.ctx.setTransform(devicePixelRatio, 0, 0, devicePixelRatio, 0, 0);
            this.ctx.imageSmoothingEnabled = true;
        }
    }

    private beginFrameGeometryCache(): void {
        this.frameTileWorldCenterCache.clear();
        this.mapLayer.beginFrame();
    }

    private getActiveRangeCenter(): TilePosition | null {
        return this.lastCharacterPosition ?? this.gameState.getCharacterPosition() ?? null;
    }

    private refreshActiveRangeMask(center = this.getActiveRangeCenter()): void {
        const map = this.mapLayer.getMap();
        if (!center || map.width <= 0 || map.height <= 0) {
            this.activeRangeMask = null;
            this.activeRangeMaskMapWidth = 0;
            this.activeRangeMaskMapHeight = 0;
            this.activeRangeMaskCenterX = Number.NaN;
            this.activeRangeMaskCenterY = Number.NaN;
            this.activeRangeMaskRadius = Number.NaN;
            return;
        }

        const mapWidth = map.width;
        const mapHeight = map.height;
        const radius = this.activeRadius;
        const centerX = Math.floor(center.x);
        const centerY = Math.floor(center.y);
        if (
            this.activeRangeMask
            && this.activeRangeMaskMapWidth === mapWidth
            && this.activeRangeMaskMapHeight === mapHeight
            && this.activeRangeMaskCenterX === centerX
            && this.activeRangeMaskCenterY === centerY
            && this.activeRangeMaskRadius === radius
        ) {
            return;
        }

        const grid = this.mapLayer.getGrid();
        const mask = new Uint8Array(mapWidth * mapHeight);
        const minX = Math.max(0, Math.floor(centerX - radius));
        const maxX = Math.min(mapWidth - 1, Math.ceil(centerX + radius));
        const minY = Math.max(0, Math.floor(centerY - radius));
        const maxY = Math.min(mapHeight - 1, Math.ceil(centerY + radius));

        for (let y = minY; y <= maxY; y += 1) {
            for (let x = minX; x <= maxX; x += 1) {
                if (grid.distance(centerX, centerY, x, y) > radius) {
                    continue;
                }
                mask[(y * mapWidth) + x] = 1;
            }
        }

        this.activeRangeMask = mask;
        this.activeRangeMaskMapWidth = mapWidth;
        this.activeRangeMaskMapHeight = mapHeight;
        this.activeRangeMaskCenterX = centerX;
        this.activeRangeMaskCenterY = centerY;
        this.activeRangeMaskRadius = radius;
    }

    private stopRenderLoop(): void {
        if (this.animationFrameId !== null) {
            cancelAnimationFrame(this.animationFrameId);
            this.animationFrameId = null;
        }
        if (this.renderTimeoutId !== null) {
            clearTimeout(this.renderTimeoutId);
            this.renderTimeoutId = null;
        }
        this.pendingRender = false;
    }

    private markLowerOverlayDirty(): void {
        this.lowerOverlayDirty = true;
        this.scheduleRender();
    }

    private scheduleRender(): void {
        if (this.destroyed) return;
        this.pendingRender = true;
        if (this.renderTimeoutId !== null) {
            clearTimeout(this.renderTimeoutId);
            this.renderTimeoutId = null;
        }
        if (this.isRenderingFrame) return;
        if (this.animationFrameId === null) {
            this.animationFrameId = requestAnimationFrame(this.handleAnimationFrame);
        }
    }

    private readonly handleAnimationFrame = (time: number): void => {
        this.runRenderFrame(time);
    };

    private readonly handleIdleTimeout = (): void => {
        this.renderTimeoutId = null;
        const now = performance.now();
        if (this.lastIdleFrameTimestamp !== null) {
            const elapsedSinceIdleFrame = now - this.lastIdleFrameTimestamp;
            if (elapsedSinceIdleFrame < IDLE_FRAME_INTERVAL_MS) {
                this.renderTimeoutId = window.setTimeout(
                    this.handleIdleTimeout,
                    IDLE_FRAME_INTERVAL_MS - elapsedSinceIdleFrame,
                );
                return;
            }
        }
        this.runRenderFrame(now);
    };

    private runRenderFrame(time: number): void {
        this.animationFrameId = null;
        this.pendingRender = false;
        this.isRenderingFrame = true;
        const renderState = this.renderScene(time);
        const speechBubbleNextChangeAtMs = renderState.speechBubbleNextChangeAtMs ?? null;
        this.isRenderingFrame = false;
        if (renderState.hasActualActivity || this.pendingRender) {
            this.animationFrameId = requestAnimationFrame(this.handleAnimationFrame);
            this.lastIdleFrameTimestamp = null;
            return;
        }

        if (renderState.hasIdleAnimation) {
            this.lastIdleFrameTimestamp = time;
            this.renderTimeoutId = window.setTimeout(this.handleIdleTimeout, IDLE_FRAME_INTERVAL_MS);
            return;
        }

        if (speechBubbleNextChangeAtMs !== null) {
            const delayMs = Math.max(0, speechBubbleNextChangeAtMs - time);
            this.renderTimeoutId = window.setTimeout(this.handleIdleTimeout, delayMs);
            this.lastIdleFrameTimestamp = null;
            return;
        }

        if (this.renderTimeoutId !== null) {
            clearTimeout(this.renderTimeoutId);
            this.renderTimeoutId = null;
        }
        if (!renderState.hasActualActivity) {
            this.lastFrameTimestamp = null;
            this.lastIdleFrameTimestamp = null;
        }
    }

    private updateCamera(position: TilePosition): void {
        const worldCenter = this.cameraFocusWorldCenter ?? this.resolveWorldCenter(position);
        this.viewport.updateCameraFromWorldCenter(worldCenter, this.container);
    }

    private resolveWorldCenter(position: TilePosition): PixelPosition {
        const renderPosition = this.resolveRenderTilePosition(position);
        const worldCenter = this.getCachedWorldCenter(renderPosition.x, renderPosition.y);
        if (worldCenter) {
            return worldCenter;
        }
        return this.viewport.worldTileCenter(renderPosition.x, renderPosition.y, this.mapLayer.getGrid());
    }

    private resolveRenderTilePosition(position: TilePosition): TilePosition {
        return position;
    }

    private getCachedWorldCenter(tileX: number, tileY: number): PixelPosition | null {
        if (!Number.isInteger(tileX) || !Number.isInteger(tileY)) {
            return null;
        }
        const key = `${tileX},${tileY}`;
        const cached = this.frameTileWorldCenterCache.get(key);
        if (cached) {
            return cached;
        }
        const center = this.viewport.worldTileCenter(tileX, tileY, this.mapLayer.getGrid());
        this.frameTileWorldCenterCache.set(key, center);
        return center;
    }

    private renderScene(timestamp?: number): { hasActualActivity: boolean; hasIdleAnimation: boolean; hasSpeechBubbles: boolean; speechBubbleNextChangeAtMs: number | null } {
        if (!this.ctx || !this.lowerOverlayCtx) {
            return {
                hasActualActivity: false,
                hasIdleAnimation: false,
                hasSpeechBubbles: false,
                speechBubbleNextChangeAtMs: null,
            };
        }
        const ctx = this.ctx;
        const lowerOverlayCtx = this.lowerOverlayCtx;

        this.beginFrameGeometryCache();
        this.refreshActiveRangeMask();

        const deltaMsRaw = timestamp !== undefined && this.lastFrameTimestamp !== null
            ? timestamp - this.lastFrameTimestamp
            : DEFAULT_FRAME_DELTA_MS;
        const deltaMs = Math.min(Math.max(deltaMsRaw, 0), MAX_FRAME_DELTA_MS);
        const deltaSeconds = deltaMs / 1000;
        this.lastFrameTimestamp = timestamp ?? this.lastFrameTimestamp ?? performance.now();

        const map = this.mapLayer.getMap();

        if (!map || map.width <= 0 || map.height <= 0) {
            if (!this.destroyed) console.warn('[RENDERER] renderScene called with invalid map', map);
            return {
                hasActualActivity: false,
                hasIdleAnimation: false,
                hasSpeechBubbles: false,
                speechBubbleNextChangeAtMs: null,
            };
        }

        let isAnimatingActors = false;
        const { hasActiveAnimation, clearedSnapTarget } = this.entityManager.updateActorVisuals(
            deltaSeconds,
            this.gameState,
            this.lastCharacterPosition,
            this.selfSnapTarget,
            this.localCharacterRotation,
            this.playerDisplayName,
            (position) => this.resolveWorldCenter(position)
        );
        isAnimatingActors = hasActiveAnimation;
        if (clearedSnapTarget) this.selfSnapTarget = null;
        this.interactionManager.checkHoveredActorExists();
        this.interactionManager.checkHoveredObjectExists();

        const selfState = this.entityManager.getSelfActorState(this.gameState);

        // Camera positioning
        if (this.cameraFollowSelf && selfState) {
            this.cameraFocus = { ...selfState.current };
            this.cameraFocusWorldCenter = { ...selfState.currentCenter };
            this.viewport.updateCameraFromWorldCenter(
                selfState.currentCenter,
                this.container,
            );
        } else if (this.cameraFocus) {
            this.updateCamera(this.cameraFocus);
        } else if (selfState) {
            this.viewport.updateCameraFromWorldCenter(
                selfState.currentCenter,
                this.container,
            );
        } else {
            if (this.lastCharacterPosition) {
                this.updateCamera(this.lastCharacterPosition);
            }
        }

        const currentCameraOffset = this.viewport.getCameraOffset();
        if (
            !this.lastLowerOverlayCameraOffset
            || this.lastLowerOverlayCameraOffset.x !== currentCameraOffset.x
            || this.lastLowerOverlayCameraOffset.y !== currentCameraOffset.y
        ) {
            this.lowerOverlayDirty = true;
        }

        // Drawing sequence

        // 1. Draw static background
        const worldWindowBounds = this.getEffectiveWorldWindowBounds();
        this.mapLayer.drawBackground(this.viewport);

        if (this.lowerOverlayDirty) {
            // 2. Clear lower overlay
            lowerOverlayCtx.setTransform(1, 0, 0, 1, 0, 0);
            lowerOverlayCtx.clearRect(0, 0, this.lowerOverlayCanvas.width, this.lowerOverlayCanvas.height);
            lowerOverlayCtx.setTransform(
                this.canvasDevicePixelRatio,
                0,
                0,
                this.canvasDevicePixelRatio,
                0,
                0,
            );

            // 3. Draw under-object overlays
            this.uiRenderer.drawActiveTiles(lowerOverlayCtx, this.mapLayer, this.viewport, worldWindowBounds);
            this.drawAdminSpawnZoneOverlays(lowerOverlayCtx);
            this.uiRenderer.drawHoverHighlight(lowerOverlayCtx, this.interactionManager.getHoveredTile(), this.mapLayer, this.viewport);
            this.uiRenderer.drawPathTilePlacementPreview(lowerOverlayCtx, this.interactionManager.getHoveredTile(), this.viewport, this.mapLayer);
            this.uiRenderer.drawBiomeRegionPlacementPreview(lowerOverlayCtx, this.viewport, this.mapLayer);
            this.uiRenderer.drawPathLines(lowerOverlayCtx, selfState, this.lastCharacterPosition, this.viewport, this.mapLayer);
            this.lastLowerOverlayCameraOffset = { ...currentCameraOffset };
            this.lowerOverlayDirty = false;
        }

        const shouldRenderMapObjects = this.shouldRenderMapObjects();
        this.animatedObjectOverlay.style.visibility = shouldRenderMapObjects ? 'visible' : 'hidden';

        // 4. Draw animated object overlays (HTML-based, above low overlays)
        if (shouldRenderMapObjects) {
            this.staticObjectLayer.drawAnimatedOverlays(this.viewport);
        }

        // 5. Clear upper dynamic foreground
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
        ctx.setTransform(
            this.canvasDevicePixelRatio,
            0,
            0,
            this.canvasDevicePixelRatio,
            0,
            0,
        );

        // 6. Draw runtime world actors.
        this.uiRenderer.drawNpcs(ctx, this.gameState.getNpcs(), this.viewport, this.mapLayer);

        this.uiRenderer.beginFrame();
        // 7. Y-sorted draw: interleave map objects and actors by ground-contact world Y
        //    so that entities further south (higher Y) correctly occlude northern ones.
        const { hasSpeechBubbles, speechBubbleNextChangeAtMs, hasGroundItemAnimation } = this.drawYSorted(
            ctx,
            shouldRenderMapObjects,
            'all',
            false,
        );

        // 8. Portal overlay
        const hasPortalTransition = Boolean(this.portalTransition?.isActive());
        if (hasPortalTransition && this.portalTransition) {
            this.portalTransition.drawOverlay(ctx, this.canvasLogicalWidth, this.canvasLogicalHeight);
        }

        // 9. Draw active zone overlays (poison fog rendered from active_zones table data)
        this.drawActiveZones(ctx);

        // 10. Process visual effects
        const effectsActive = this.entityManager.updateEffects(deltaSeconds);
        this.entityManager.renderEffectsOverlay(ctx);

        // 11. Dim out-of-range world content exactly once across all stacked world layers.
        this.applyWorldFogOverlay(ctx, worldWindowBounds);

        // 12. Draw action queue markers above map objects and world effects.
        this.uiRenderer.drawQueueMarkers(ctx, selfState, this.lastCharacterPosition, this.viewport, this.mapLayer);

        // 13. Draw screen-space overlays
        this.uiRenderer.drawHoveredActorTooltip(ctx, this.interactionManager);

        const hasIdleAnimation = Array.from(this.entityManager.getActorVisuals().values()).some((state) => {
            const actor = state.data as InterpolatedActorData;
            const entityType = actor.entityType ?? '';
            if (!entityType || !mobAppearanceNeedsContinuousIdleAnimation(entityType)) {
                return false;
            }
            return Math.abs(state.current.x - state.target.x) <= 0.01 && Math.abs(state.current.y - state.target.y) <= 0.01;
        });

        return {
            hasActualActivity: isAnimatingActors
                || hasPortalTransition
                || effectsActive,
            hasIdleAnimation: hasIdleAnimation || hasGroundItemAnimation,
            hasSpeechBubbles,
            speechBubbleNextChangeAtMs,
        };
    }

    /**
     * Collect all visible map objects and actors, sort by ground-contact world Y,
     * and draw them back-to-front on the actor canvas. This implements the
     * painter's algorithm so tall objects (trees, etc.) correctly occlude actors
     * standing north of them, and actors south of an object render in front.
     *
     * Sort key: the world-space Y of each entity's ground-contact point —
     * anchor Y for objects, interpolated tile-center Y for actors.
     */
    private drawYSorted(
        ctx: CanvasRenderingContext2D,
        includeMapObjects: boolean,
        legacyActorMode: 'all' | 'selfOnly' = 'all',
        drawAnimatedObjectSprites = false,
    ): { hasSpeechBubbles: boolean; speechBubbleNextChangeAtMs: number | null; hasGroundItemAnimation: boolean } {
        const offset = this.viewport.getCameraOffset();
        const nowMs = performance.now();

        // Objects arrive pre-sorted by sortY from the cached list.
        let objectEntries = includeMapObjects
            ? this.staticObjectLayer.getVisibleObjectEntries(this.viewport)
            : [];
        const previewEntry = this.uiRenderer.getMapObjectPlacementPreviewEntry(
            this.interactionManager.getHoveredTile(),
            this.mapLayer,
        );
        if (previewEntry) {
            objectEntries = [...objectEntries, previewEntry];
        }
        // Actors need a per-frame sort since their sortY changes as they interpolate.
        const { actors, hasSpeechBubbles, speechBubbleNextChangeAtMs } = this.uiRenderer.collectVisibleActors(
            this.entityManager, this.lastCharacterPosition, this.viewport, this.mapLayer,
        );
        if (legacyActorMode === 'selfOnly') {
            const selfEntityId = this.gameState.getSelfEntityId();
            const selfPlayerId = this.gameState.getSelfPlayerId();
            for (let i = actors.length - 1; i >= 0; i -= 1) {
                const actor = actors[i];
                const isSelf = (
                    (selfEntityId !== null && actor.id === selfEntityId)
                    || (selfPlayerId !== null && actor.playerId === selfPlayerId)
                );
                if (!isSelf) {
                    actors.splice(i, 1);
                }
            }
        }
        objectEntries.sort(compareObjectDrawEntries);
        objectEntries = this.applyStackPresentation(objectEntries, actors);
        actors.sort((a, b) => a.sortY - b.sortY);

        // Merge-walk two ascending-sortY lists into one pass (painter's order).
        const prevSmoothing = ctx.imageSmoothingEnabled;
        let oi = 0;
        let ai = 0;
        while (oi < objectEntries.length || ai < actors.length) {
            const takeObject =
                ai >= actors.length
                || (oi < objectEntries.length && this.compareObjectToActorDrawOrder(objectEntries[oi], actors[ai]) <= 0);
            if (takeObject) {
                const entry = objectEntries[oi++];
                if (entry.isAnimated && !drawAnimatedObjectSprites) continue;
                const groundItemBobY = entry.kind === 'object' && entry.item.objectType === 'ground_item'
                    ? Math.sin((nowMs / 1000) * Math.PI * 2 / 2.8) * this.tileSize * 0.06
                    : 0;
                ctx.imageSmoothingEnabled = false;
                drawResolvedMapObjectSprite(
                    ctx,
                    entry.metrics,
                    entry.anchorX + offset.x,
                    entry.anchorY + offset.y + groundItemBobY,
                    entry.alpha ?? 1,
                );
            } else {
                ctx.imageSmoothingEnabled = true;
                this.uiRenderer.drawSingleActor(ctx, actors[ai++], nowMs);
            }
        }
        ctx.imageSmoothingEnabled = prevSmoothing;
        this.uiRenderer.flushResourceBars(ctx);

        return {
            hasSpeechBubbles,
            speechBubbleNextChangeAtMs,
            hasGroundItemAnimation: objectEntries.some((entry) => (
                entry.kind === 'object'
                && 'objectType' in entry.item
                && entry.item.objectType === 'ground_item'
            )),
        };
    }

    private getEffectiveWorldWindowBounds(): { minX: number; minY: number; maxX: number; maxY: number } | null {
        const bounds = this.worldSurface.getWorldWindowBounds();
        if (!bounds) {
            return null;
        }
        return bounds;
    }

    private compareObjectToActorDrawOrder(object: ObjectDrawEntry, actor: ActorDrawEntry): number {
        if (object.renderDepth !== 0) return object.renderDepth;
        if (object.sortY !== actor.sortY) return object.sortY - actor.sortY;
        return object.anchorX - actor.center.x;
    }

    private readonly handleStackOrderWheel = (event: WheelEvent): void => {
        if (this.destroyed || event.deltaY === 0) {
            return;
        }
        const rect = this.canvas.getBoundingClientRect();
        const tile = this.screenToTile(event.clientX - rect.left, event.clientY - rect.top);
        if (!tile || this.countStackablesAtTile(tile) < 2) {
            return;
        }

        event.preventDefault();
        event.stopImmediatePropagation();

        const key = this.getStackTileKey(tile.x, tile.y);
        const direction = event.deltaY < 0 ? 1 : -1;
        this.stackOrderByTile.set(key, (this.stackOrderByTile.get(key) ?? 0) + direction);
        this.scheduleRender();
    };

    private countStackablesAtTile(tile: TilePosition): number {
        return this.getStackIdentityEntriesAtTile(tile).length;
    }

    private getActorStackOffset(actorId: string, tile: TilePosition): PixelPosition {
        if (this.getStackIdentityEntriesAtTile(tile).length < 2) {
            return { x: 0, y: 0 };
        }
        return resolveStackOffset(`actor:${actorId}`, this.tileSize * 0.25);
    }

    private getTopStackActorIdAtTile(tile: TilePosition): string | null {
        const entries = this.getStackIdentityEntriesAtTile(tile);
        if (entries.length < 2) {
            return null;
        }
        entries.sort((left, right) => left.id.localeCompare(right.id));
        const topIndex = positiveModulo(this.stackOrderByTile.get(this.getStackTileKey(tile.x, tile.y)) ?? 0, entries.length);
        const top = entries[topIndex];
        return top.kind === 'actor' ? top.actorId : null;
    }

    private getStackIdentityEntriesAtTile(tile: TilePosition): Array<{ kind: 'actor'; id: string; actorId: string } | { kind: 'groundItem'; id: string }> {
        const key = this.getStackTileKey(tile.x, tile.y);
        const index = this.getStackIdentityIndex();
        return index.get(key) ?? [];
    }

    private getStackIdentityIndex(): Map<string, Array<{ kind: 'actor'; id: string; actorId: string } | { kind: 'groundItem'; id: string }>> {
        const tick = this.gameState.getTick();
        if (
            this.stackIdentityIndexCache
            && this.stackIdentityIndexCacheTick === tick
            && this.stackIdentityIndexCacheMapId === this.currentMapId
        ) {
            return this.stackIdentityIndexCache;
        }

        const index = new Map<string, Array<{ kind: 'actor'; id: string; actorId: string } | { kind: 'groundItem'; id: string }>>();

        for (const mob of this.gameState.getRuntimeMobs()) {
            const key = this.getStackTileKey(mob.position.x, mob.position.y);
            const entries = index.get(key) ?? [];
            entries.push({ kind: 'actor', id: `actor:${mob.entityId}`, actorId: mob.entityId });
            index.set(key, entries);
        }

        for (const object of this.gameState.getObjects()) {
            if (object.objectType !== 'ground_item') {
                continue;
            }
            const key = this.getStackTileKey(object.x, object.y);
            const entries = index.get(key) ?? [];
            entries.push({ kind: 'groundItem', id: `groundItem:${object.id}` });
            index.set(key, entries);
        }

        this.stackIdentityIndexCache = index;
        this.stackIdentityIndexCacheTick = tick;
        this.stackIdentityIndexCacheMapId = this.currentMapId;
        return index;
    }

    private applyStackPresentation(
        sourceObjects: ObjectDrawEntry[],
        actors: ActorDrawEntry[],
    ): ObjectDrawEntry[] {
        const groups = new Map<string, StackRenderEntry[]>();
        const objectCopies = new Map<string, ObjectDrawEntry>();

        for (const actor of actors) {
            if (actor.kind !== 'mob' || !actor.tile) continue;
            const key = this.getStackTileKey(actor.tile.x, actor.tile.y);
            const list = groups.get(key) ?? [];
            list.push({ kind: 'actor', id: `actor:${actor.id}`, actor });
            groups.set(key, list);
        }

        for (const object of sourceObjects) {
            if (object.kind !== 'object' || object.item.objectType !== 'ground_item') continue;
            const key = this.getStackTileKey(object.item.x, object.item.y);
            const list = groups.get(key) ?? [];
            const copy = { ...object };
            objectCopies.set(object.item.id, copy);
            list.push({ kind: 'groundItem', id: `groundItem:${object.item.id}`, object: copy });
            groups.set(key, list);
        }

        if (groups.size === 0) {
            return sourceObjects;
        }

        for (const [key, entries] of groups) {
            if (entries.length < 2) {
                continue;
            }
            entries.sort((left, right) => left.id.localeCompare(right.id));
            const topIndex = positiveModulo(this.stackOrderByTile.get(key) ?? 0, entries.length);
            const drawOrder = entries.slice(topIndex + 1).concat(entries.slice(0, topIndex + 1));
            const maxRadius = this.tileSize * 0.25;
            const tile = this.getStackEntryTile(drawOrder[0]);
            const groupBaseSortY = this.resolveWorldCenter(tile).y;
            drawOrder.forEach((entry, index) => {
                const offset = resolveStackOffset(entry.id, maxRadius);
                const sortOffset = (index + 1) * 0.001;
                if (entry.kind === 'actor') {
                    entry.actor.center.x += offset.x;
                    entry.actor.center.y += offset.y;
                    entry.actor.sortY = groupBaseSortY + sortOffset;
                    return;
                }
                entry.object.anchorX += offset.x;
                entry.object.anchorY += offset.y;
                entry.object.sortY = groupBaseSortY + sortOffset;
            });
        }

        if (objectCopies.size === 0) {
            return sourceObjects;
        }

        const entries = sourceObjects.map((entry) => objectCopies.get(entry.item.id) ?? entry);
        entries.sort(compareObjectDrawEntries);
        return entries;
    }

    private getStackTileKey(x: number, y: number): string {
        return `${this.currentMapId}:${Math.floor(x)},${Math.floor(y)}`;
    }

    private getStackEntryTile(entry: StackRenderEntry): TilePosition {
        if (entry.kind === 'actor' && entry.actor.tile) {
            return entry.actor.tile;
        }
        return entry.kind === 'groundItem'
            ? { x: entry.object.item.x, y: entry.object.item.y }
            : { x: 0, y: 0 };
    }

    private drawActiveZones(ctx: CanvasRenderingContext2D): void {
        if (this.activeZones.length === 0) return;
        const tick = this.gameState.getTick();
        let renderedPoisonFog = 0;

        for (const zone of this.activeZones) {
            if (zone.zoneType !== 'poison_fog' && zone.zoneType !== 'poison_cloud') continue;
            const center = this.worldToScreenCenter(zone.centerX, zone.centerY);
            const drawRadius = (zone.radius + 0.75) * this.tileSize;
            const gradient = ctx.createRadialGradient(
                center.x, center.y, drawRadius * 0.25, center.x, center.y, drawRadius
            );
            if (zone.zoneType === 'poison_cloud') {
                gradient.addColorStop(0, 'rgba(160, 215, 90, 0.23)');
                gradient.addColorStop(0.55, 'rgba(130, 185, 70, 0.16)');
                gradient.addColorStop(1, 'rgba(90, 145, 45, 0)');
            } else {
                gradient.addColorStop(0, 'rgba(120, 200, 70, 0.20)');
                gradient.addColorStop(0.55, 'rgba(90, 170, 55, 0.14)');
                gradient.addColorStop(1, 'rgba(70, 130, 40, 0)');
            }
            ctx.save();
            ctx.fillStyle = gradient;
            ctx.beginPath();
            ctx.arc(center.x, center.y, drawRadius, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
            renderedPoisonFog += 1;
        }

        if (renderedPoisonFog > 0 && tick !== this.lastPoisonFogLogTick) {
            this.lastPoisonFogLogTick = tick;
            console.log(`[ZoneRender] Rendering poison fog at tick ${tick} (zones=${renderedPoisonFog})`);
        }
    }

    private drawAdminSpawnZoneOverlays(ctx: CanvasRenderingContext2D): void {
        if (!this.adminSpawnZoneOverlayEnabled || this.adminSpawnZones.length === 0) {
            return;
        }

        const currentMapId = this.gameState.getCurrentMapId();
        const map = this.mapLayer.getMap();
        const maxMapX = Math.max(0, map.width - 1);
        const maxMapY = Math.max(0, map.height - 1);
        const grid = this.mapLayer.getGrid();

        ctx.save();
        for (const zone of this.adminSpawnZones) {
            if (zone.mapId !== currentMapId) {
                continue;
            }

            const minX = Math.max(0, Math.min(zone.minX, zone.maxX));
            const minY = Math.max(0, Math.min(zone.minY, zone.maxY));
            const maxX = Math.min(maxMapX, Math.max(zone.minX, zone.maxX));
            const maxY = Math.min(maxMapY, Math.max(zone.minY, zone.maxY));
            if (minX > maxX || minY > maxY) {
                continue;
            }

            ctx.fillStyle = 'rgba(34, 197, 94, 0.28)';
            for (let y = minY; y <= maxY; y += 1) {
                for (let x = minX; x <= maxX; x += 1) {
                    const center = this.mapLayer.getTileWorldCenter(x, y);
                    const screen = this.viewport.worldCenterToScreen(center);
                    grid.fillTile(ctx, screen.x, screen.y, this.tileSize / 2, x, y);
                }
            }

            ctx.strokeStyle = 'rgba(22, 163, 74, 0.98)';
            ctx.lineWidth = 3;
            for (let x = minX; x <= maxX; x += 1) {
                const topCenter = this.mapLayer.getTileWorldCenter(x, minY);
                const topScreen = this.viewport.worldCenterToScreen(topCenter);
                grid.drawTilePath(ctx, topScreen.x, topScreen.y, this.tileSize, x, minY);

                const bottomCenter = this.mapLayer.getTileWorldCenter(x, maxY);
                const bottomScreen = this.viewport.worldCenterToScreen(bottomCenter);
                grid.drawTilePath(ctx, bottomScreen.x, bottomScreen.y, this.tileSize, x, maxY);
            }
            for (let y = minY + 1; y <= maxY - 1; y += 1) {
                const leftCenter = this.mapLayer.getTileWorldCenter(minX, y);
                const leftScreen = this.viewport.worldCenterToScreen(leftCenter);
                grid.drawTilePath(ctx, leftScreen.x, leftScreen.y, this.tileSize, minX, y);

                const rightCenter = this.mapLayer.getTileWorldCenter(maxX, y);
                const rightScreen = this.viewport.worldCenterToScreen(rightCenter);
                grid.drawTilePath(ctx, rightScreen.x, rightScreen.y, this.tileSize, maxX, y);
            }

            const labelCenter = this.mapLayer.getTileWorldCenter(minX, minY);
            const labelScreen = this.viewport.worldCenterToScreen(labelCenter);
            const width = maxX - minX + 1;
            const height = maxY - minY + 1;
            const label = `${zone.name} (${width}x${height})`;
            ctx.save();
            ctx.font = 'bold 12px monospace';
            const textWidth = ctx.measureText(label).width;
            const padX = 6;
            const padY = 4;
            const boxX = Math.round(labelScreen.x - textWidth / 2 - padX);
            const boxY = Math.round(labelScreen.y - this.tileSize * 0.9);
            const boxW = Math.round(textWidth + padX * 2);
            const boxH = 18;
            ctx.fillStyle = 'rgba(6, 95, 70, 0.92)';
            ctx.fillRect(boxX, boxY, boxW, boxH);
            ctx.strokeStyle = 'rgba(34, 197, 94, 0.95)';
            ctx.lineWidth = 1;
            ctx.strokeRect(boxX, boxY, boxW, boxH);
            ctx.fillStyle = 'rgba(220, 252, 231, 0.98)';
            ctx.textBaseline = 'middle';
            ctx.fillText(label, boxX + padX, boxY + boxH / 2);
            ctx.restore();
        }
        ctx.restore();
    }

    private applyWorldFogOverlay(
        ctx: CanvasRenderingContext2D,
        bounds?: { minX: number; minY: number; maxX: number; maxY: number } | null,
    ): void {
        const center = this.gameState.getCharacterPosition() ?? this.lastCharacterPosition;
        const map = this.mapLayer.getMap();
        if (!center || map.visibilityMode === 'full_map') {
            return;
        }

        const cache = this.ensureFogOverlayCache(center.x, center.y, bounds);
        if (!cache) return;

        const offset = this.viewport.getCameraOffset();
        ctx.save();
        ctx.globalAlpha = 0.16;
        ctx.imageSmoothingEnabled = true;
        ctx.drawImage(
            cache,
            0,
            0,
            cache.width,
            cache.height,
            offset.x + this.fogOverlayOriginX,
            offset.y + this.fogOverlayOriginY,
            this.fogOverlayWorldWidth,
            this.fogOverlayWorldHeight,
        );
        ctx.restore();
    }

    private invalidateFogOverlayCache(): void {
        this.fogOverlayKey = null;
    }

    private ensureFogOverlayCache(
        centerX: number,
        centerY: number,
        bounds?: { minX: number; minY: number; maxX: number; maxY: number } | null,
    ): HTMLCanvasElement | null {
        const map = this.mapLayer.getMap();
        const radius = this.activeRadius;
        const minXBound = bounds?.minX ?? 0;
        const minYBound = bounds?.minY ?? 0;
        const maxXBound = bounds?.maxX ?? (map.width - 1);
        const maxYBound = bounds?.maxY ?? (map.height - 1);
        const key = `${this.currentMapId ?? ''}|${minXBound},${minYBound}:${maxXBound},${maxYBound}|${centerX},${centerY}|${radius}|${this.tileSize}`;
        if (key === this.fogOverlayKey && this.fogOverlayCanvas) {
            return this.fogOverlayCanvas;
        }
        if (typeof document === 'undefined') return null;

        const grid = this.mapLayer.getGrid();
        const tileHalf = this.tileSize * 0.5;

        let minX = Infinity;
        let minY = Infinity;
        let maxX = -Infinity;
        let maxY = -Infinity;
        for (let y = minYBound; y <= maxYBound; y += 1) {
            for (let x = minXBound; x <= maxXBound; x += 1) {
                const pixel = this.viewport.worldTileCenter(x, y, grid);
                if (pixel.x < minX) minX = pixel.x;
                if (pixel.y < minY) minY = pixel.y;
                if (pixel.x > maxX) maxX = pixel.x;
                if (pixel.y > maxY) maxY = pixel.y;
            }
        }
        if (!Number.isFinite(minX)) return null;

        const pad = this.tileSize;
        const originX = -minX + pad;
        const originY = -minY + pad;
        const worldWidth = Math.ceil(maxX - minX + pad * 2);
        const worldHeight = Math.ceil(maxY - minY + pad * 2);
        if (worldWidth <= 0 || worldHeight <= 0) return null;

        const canvasWidth = Math.max(1, Math.ceil(worldWidth * FOG_OVERLAY_CACHE_SCALE));
        const canvasHeight = Math.max(1, Math.ceil(worldHeight * FOG_OVERLAY_CACHE_SCALE));
        const canvas = this.fogOverlayCanvas ?? document.createElement('canvas');
        const cacheCtx = this.fogOverlayCtx ?? canvas.getContext('2d');
        if (!cacheCtx) return null;
        if (canvas.width !== canvasWidth) canvas.width = canvasWidth;
        if (canvas.height !== canvasHeight) canvas.height = canvasHeight;
        cacheCtx.setTransform(FOG_OVERLAY_CACHE_SCALE, 0, 0, FOG_OVERLAY_CACHE_SCALE, 0, 0);
        cacheCtx.clearRect(0, 0, worldWidth, worldHeight);
        cacheCtx.fillStyle = COLORS.tileWall;

        for (let y = minYBound; y <= maxYBound; y += 1) {
            for (let x = minXBound; x <= maxXBound; x += 1) {
                if (grid.distance(centerX, centerY, x, y) <= radius) continue;
                const pixel = this.mapLayer.getTileWorldCenter(x, y);
                grid.fillTile(cacheCtx, pixel.x + originX, pixel.y + originY, tileHalf, x, y);
            }
        }

        this.fogOverlayCanvas = canvas;
        this.fogOverlayCtx = cacheCtx;
        this.fogOverlayOriginX = -originX;
        this.fogOverlayOriginY = -originY;
        this.fogOverlayWorldWidth = worldWidth;
        this.fogOverlayWorldHeight = worldHeight;
        this.fogOverlayKey = key;
        return canvas;
    }
}

export * from './types';
export * from './constants';
