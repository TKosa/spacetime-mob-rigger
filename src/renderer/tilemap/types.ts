import type { MapDefinition, TileData, TilePosition, GameState } from '../../model/gamestate/GameState';
import type { ProjectionMode } from '../3d/camera';
import type { EventHub } from '../../events/EventHub';

export interface TileMapRendererOptions {
    container: HTMLElement;
    map: MapDefinition;
    tileSize?: number;
    gameState: GameState;
    eventHub?: EventHub;
    projectionMode?: ProjectionMode;
}

export interface TileSelectedDetail {
    tile?: TileData | null;
    tilePosition?: TilePosition;
    mapPosition?: PixelPosition;
    screenPosition?: PixelPosition;
    shiftKey?: boolean;
    button?: number;
    buttons?: number;
}

export type TileSelectedEvent = CustomEvent<TileSelectedDetail>;

export interface EntityContextActionDetail {
    action: 'trade' | 'id' | 'inventory' | 'join_barricade';
    targetName?: string;
    targetEntityId?: string;
    targetPlayerId?: string;
    profile?: EntityProfileDetail;
}

export type EntityContextActionEvent = CustomEvent<EntityContextActionDetail>;

export interface EntityProfileDetail {
    actorId: string;
    playerId?: string;
    kind: 'remotePlayer' | 'mob' | 'self';
    entityType?: string;
    name: string;
    guildName?: string;
    hp?: number;
    maxHp?: number;
    stamina?: number;
    maxStamina?: number;
    rotation: number;
    mobInventoryValue?: number | null;
    mobInventoryItemsJson?: string | null;
}

export interface ActorTargetDetail {
    actorId: string;
    kind: 'remotePlayer' | 'mob' | 'self';
    displayName: string;
    position: TilePosition;
}

export interface ActorHoverChangedDetail {
    actor: ActorTargetDetail | null;
}

export type ActorHoverChangedEvent = CustomEvent<ActorHoverChangedDetail>;
export type ActorSelectedEvent = CustomEvent<ActorTargetDetail>;

export interface ObjectTargetDetail {
    objectId: string;
    objectTypeId: string;
    assetId: string;
    displayName: string;
    placementKind: 'object' | 'visualObject';
    position: TilePosition;
    layer: string;
    sortOrder: number;
    sortY: number;
    offsetX: number;
    offsetY: number;
    stretchX: number;
    stretchY: number;
    flipHorizontal: boolean;
    flipVertical: boolean;
    rotationSteps: number;
}

export interface ObjectHoverChangedDetail {
    object: ObjectTargetDetail | null;
}

export type ObjectHoverChangedEvent = CustomEvent<ObjectHoverChangedDetail>;
export type ObjectSelectedEvent = CustomEvent<ObjectTargetDetail>;

export interface TileHoverChangedDetail {
    tile: TilePosition | null;
    inFog: boolean;
}

export type TileHoverChangedEvent = CustomEvent<TileHoverChangedDetail>;

export interface RemotePlayerMarker {
    playerId: string;
    displayName: string;
    position: TilePosition;
    rotation: number;
    color?: string;
}

export interface VisualEffect {
    update(deltaSeconds: number): void;
    renderOverlay?(ctx: CanvasRenderingContext2D): void;
    attachToScene?(scene: unknown): void;
    updateScene?(deltaSeconds: number): void;
    disposeScene?(): void;
    isComplete(): boolean;
}

export interface PixelPosition {
    x: number;
    y: number;
}

export interface InterpolatedEntityState<T = any> {
    current: TilePosition;
    target: TilePosition;
    currentCenter: PixelPosition;
    targetCenter: PixelPosition;
    worldMoveSpeedPerSecond: number;
    hopStartCenter: PixelPosition;
    hopStartPosition: TilePosition;
    hopStartMs: number;
    hopDurationMs: number;
    opacity: number;
    fadeState: 'visible' | 'fadingIn' | 'fadingOut';
    fadeFromOpacity: number;
    fadeToOpacity: number;
    fadeStartedAtMs: number;
    fadeDurationMs: number;
    lastServerSeenAtMs: number;
    isInServerSet: boolean;
    data: T;
}

export interface ActorVisual {
    id: string;
    playerId?: string;
    kind: 'self' | 'remotePlayer' | 'mob';
    entityType?: string;
    center: PixelPosition;
    tile?: TilePosition;
    rotation: number;
    color: string;
    accessoriesJson?: string;
    label?: string;
    hp?: number;
    maxHp?: number;
    stamina?: number;
    maxStamina?: number;
    alpha: number;
}

export interface InterpolatedActorData {
    id: string;
    playerId?: string;
    kind: 'self' | 'remotePlayer' | 'mob';
    entityType?: string;
    color?: string;
    accessoriesJson?: string;
    position: TilePosition;
    prevMapX?: number;
    prevMapY?: number;
    rotation?: number;
    displayName?: string;
    hp?: number;
    maxHp?: number;
    stamina?: number;
    maxStamina?: number;
    mobInventoryValue?: number | null;
    mobInventoryItemsJson?: string | null;
    isEntering?: boolean;
    isExiting?: boolean;
    forceSnap?: boolean;
}

export interface HoveredActorInfo {
    id: string;
    playerId?: string;
    hasOpenBarricadeRoom?: boolean;
    kind: 'self' | 'remotePlayer' | 'mob';
    entityType?: string;
    color?: string;
    accessoriesJson?: string;
    center: PixelPosition;
    position: TilePosition;
    displayName?: string;
    tradeTargetName?: string;
    hp?: number;
    maxHp?: number;
    stamina?: number;
    maxStamina?: number;
    rotation: number;
    mobInventoryValue?: number | null;
    mobInventoryItemsJson?: string | null;
}
