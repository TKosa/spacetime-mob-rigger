import type { SkillData } from '../../spacetime/modules/SkillModule';
import { AuthoritativeQueue } from './AuthoritativeQueue';
import { EntityStore } from './EntityStore';
import { WorldState } from './WorldState';
import type { GridGeometry } from '../../grid';
import { calculateTargetAngleFromTileCenters } from '../../utils/rotation';
import { DEFAULT_SERVER_TICK_INTERVAL_MS } from '../../utils/tickTiming';
import type { StatusEffectSnapshot } from '../../spacetime/types';
import type {
  ChunkWindowChunk,
  ChunkWindowObjectPlacement,
  ChunkWindowRuntimeEntity,
  ChunkWindowSnapshot,
  MapDefinition,
  MapObjectPlacement,
  MapSceneRole,
  MapSceneRuntimeEntity,
  PortalData,
  PlacedMapScene,
  QueueFrontState,
  QueuedIntent,
  RemotePlayer,
  RuntimeMob,
  StateChangeDetail,
  StateChangeEvent,
  Npc,
  ChestInventoryRow,
  TileData,
  TilePosition,
  TerrainType,
  BiomeType,
  ChunkWindowTile,
  VisualAssetPlacement,
  VisualObjectPlacement,
  WorldWindowBounds,
  WorldWindowSnapshot,
} from './types';

export type {
  ChunkWindowChunk,
  ChunkWindowObjectPlacement,
  ChunkWindowRuntimeEntity,
  ChunkWindowSnapshot,
  MapDefinition,
  MapObjectPlacement,
  MapSceneRole,
  MapSceneRuntimeEntity,
  PortalData,
  PlacedMapScene,
  QueueFrontState,
  QueuedIntent,
  RemotePlayer,
  RuntimeMob,
  StateChangeDetail,
  StateChangeEvent,
  Npc,
  ChestInventoryRow,
  TerrainType,
  BiomeType,
  ChunkWindowTile,
  TileData,
  TilePosition,
  VisualAssetPlacement,
  VisualObjectPlacement,
  WorldWindowBounds,
  WorldWindowSnapshot,
} from './types';
export type { StatusEffectSnapshot } from '../../spacetime/types';

export class GameState extends EventTarget {
  private readonly worldState: WorldState;
  private readonly entities: EntityStore;
  private readonly inputQueue: AuthoritativeQueue;

  private tickCounter = 0;
  private serverTickIntervalMs = DEFAULT_SERVER_TICK_INTERVAL_MS;
  private nextTickTarget = 1;
  private selfEntityId: string | null = null;
  private selfPlayerId: string | null = null;
  private isTransitioning = false;
  private pendingAuthoritativePosition: TilePosition | null = null;
  private pendingAuthoritativeRotation: number | null = null;
  private knownSkills: SkillData[] = [];
  private activeStatusEffects: StatusEffectSnapshot[] = [];
  private viewRadius = 5;
  private selfAppearanceEntityType = 'player';
  private selfAppearanceColor = '#3b82f6';
  private selfAppearanceAccessoriesJson = '{}';
  private realMapObjects = new Map<string, import('./types').MapObjectPlacement>();
  private hiddenMapObjects = new Map<string, import('./types').MapObjectPlacement>();
  private lastSeenReal = new Map<string, import('./types').MapObjectPlacement>();
  private openBarricadeHostPlayerIds = new Set<string>();
  private chunkWindowChunks: ChunkWindowChunk[] = [];
  private chunkWindowTileIndex = new Map<string, ChunkWindowTile>();
  private chunkWindowBounds: WorldWindowBounds | null = null;
  private pendingChunkWindowChunks: ChunkWindowChunk[] | null = null;

  constructor(map: MapDefinition, initialPosition: TilePosition = { x: 1, y: 1 }, mapId: string = 'default') {
    super();
    this.worldState = new WorldState(map, mapId);
    this.entities = new EntityStore();
    this.inputQueue = new AuthoritativeQueue(initialPosition);
    this.inputQueue.setGrid(this.worldState.getGrid());
  }

  private tileKey(x: number, y: number): string {
    return `${x},${y}`;
  }

  public getCurrentMapId(): string {
    return this.worldState.getCurrentMapId();
  }

  public getGrid(): GridGeometry {
    return this.worldState.getGrid();
  }

  public getIsTransitioning(): boolean {
    return this.isTransitioning;
  }

  public setMap(map: MapDefinition, mapId: string): void {
    this.worldState.setMap(map, mapId);
    this.inputQueue.setGrid(this.worldState.getGrid());
  }

  public getMap(): MapDefinition {
    return this.worldState.getMap();
  }

  public getWorldTile(position: TilePosition): TileData | null {
    const chunkTile = this.chunkWindowTileIndex.get(this.tileKey(position.x, position.y));
    if (chunkTile) {
      return {
        x: chunkTile.worldX,
        y: chunkTile.worldY,
        terrain: chunkTile.terrain,
        walkable: chunkTile.walkable,
        biome: chunkTile.biome,
        pathValue: chunkTile.pathValue,
      };
    }

    const currentMap = this.worldState.getMap();
    if (
      position.x >= 0
      && position.y >= 0
      && position.x < currentMap.width
      && position.y < currentMap.height
    ) {
      return currentMap.tiles[position.y]?.[position.x] ?? null;
    }

    return null;
  }

  public isWorldTileWalkable(position: TilePosition): boolean {
    return this.getWorldTile(position)?.walkable === true;
  }

  public isTileInCurrentMapBounds(position: TilePosition | null | undefined): boolean {
    if (!position) {
      return false;
    }
    const map = this.worldState.getMap();
    return (
      position.x >= 0
      && position.y >= 0
      && position.x < map.width
      && position.y < map.height
    );
  }

  public isWorldTilePath(position: TilePosition): boolean {
    const tile = this.getWorldTile(position);
    if (!tile) {
      return false;
    }
    const pathLayerValue =
      typeof tile.pathValue === 'number' && Number.isFinite(tile.pathValue)
        ? Math.max(0, Math.floor(tile.pathValue))
        : 0;
    return pathLayerValue > 0 || tile.terrain === 'path';
  }

  public getWorldTileBounds(): { minX: number; minY: number; maxX: number; maxY: number } {
    const bounds = this.chunkWindowBounds;
    if (bounds) {
      return { ...bounds };
    }
    const map = this.worldState.getMap();
    return {
      minX: 0,
      minY: 0,
      maxX: map.width - 1,
      maxY: map.height - 1,
    };
  }

  public getWorldTilesInRect(rect: { minX: number; minY: number; maxX: number; maxY: number }): TileData[] {
    const tiles: TileData[] = [];
    for (let y = rect.minY; y <= rect.maxY; y += 1) {
      for (let x = rect.minX; x <= rect.maxX; x += 1) {
        const tile = this.getWorldTile({ x, y });
        if (tile) {
          tiles.push(tile);
        }
      }
    }
    return tiles;
  }

  public getObjects(): readonly import('./types').MapObjectPlacement[] {
    return this.worldState.getObjects();
  }

  public getCharacterPosition(): TilePosition {
    return this.inputQueue.getCharacterPosition();
  }

  public getCharacterRotation(): number {
    return this.inputQueue.getCharacterRotation();
  }

  public setSelfEntityId(entityId: string): void {
    this.selfEntityId = entityId || null;
  }

  public getSelfEntityId(): string | null {
    return this.selfEntityId;
  }

  public setSelfPlayerId(playerId: string): void {
    this.selfPlayerId = playerId || null;
  }

  public getSelfPlayerId(): string | null {
    return this.selfPlayerId;
  }

  public setOpenBarricadeHostPlayerIds(playerIds: string[]): void {
    this.openBarricadeHostPlayerIds = new Set(
      playerIds
        .map((id) => id.trim())
        .filter((id) => id.length > 0)
    );
  }

  public isPlayerHostingOpenBarricade(playerId?: string | null): boolean {
    if (!playerId) return false;
    return this.openBarricadeHostPlayerIds.has(playerId);
  }

  public setSelfAppearance(entityType: string, color: string, accessoriesJson: string): void {
    this.selfAppearanceEntityType = entityType || 'player';
    this.selfAppearanceColor = color || '#3b82f6';
    this.selfAppearanceAccessoriesJson = accessoriesJson || '{}';
  }

  public getSelfAppearance(): { entityType: string; color: string; accessoriesJson: string } {
    return {
      entityType: this.selfAppearanceEntityType,
      color: this.selfAppearanceColor,
      accessoriesJson: this.selfAppearanceAccessoriesJson,
    };
  }

  public setKnownSkills(skills: SkillData[]): void {
    this.knownSkills = skills;
  }

  public getKnownSkills(): SkillData[] {
    return this.knownSkills;
  }

  public setStatusEffects(effects: StatusEffectSnapshot[]): void {
    this.activeStatusEffects = effects;
    this.dispatchEvent(
      new CustomEvent<StateChangeDetail>('stateChanged', {
        detail: { type: 'statusEffectsUpdated', effects },
      })
    );
  }

  public getActiveStatusEffects(): StatusEffectSnapshot[] {
    return this.activeStatusEffects;
  }

  public setMoveDistance(distance: number): void {
    this.inputQueue.setMoveDistance(distance);
  }

  public getMoveDistance(): number {
    return this.inputQueue.getMoveDistance();
  }

  public setViewRadius(radius: number): void {
    if (!Number.isFinite(radius)) {
      return;
    }
    this.viewRadius = Math.max(0, Math.floor(radius));
  }

  public getViewRadius(): number {
    if (this.worldState.getMap().visibilityMode === 'full_map') {
      const map = this.worldState.getMap();
      return Math.max(0, map.width + map.height);
    }
    return this.viewRadius;
  }

  public getQueueFrontRotation(): number {
    return this.inputQueue.getQueueFrontRotation();
  }

  public getQueueFrontPosition(): QueueFrontState {
    return this.inputQueue.getQueueFrontPosition();
  }

  public enqueueTurn(direction: number, intentId?: string, tickTarget?: number): void {
    this.inputQueue.enqueueTurn(direction, intentId, tickTarget);
    this.emitQueueUpdate();
  }

  public getPortals(): ReadonlyArray<PortalData> {
    return this.worldState.getPortals();
  }

  public getPortalAt(x: number, y: number): PortalData | null {
    return this.worldState.getPortalAt(x, y);
  }

  public startPortalTransition(destMapId: string): void {
    this.isTransitioning = true;
    this.inputQueue.clearServerQueue();
    this.dispatchEvent(
      new CustomEvent<StateChangeDetail>('stateChanged', {
        detail: { type: 'portalTransitionStart', destMapId },
      })
    );
  }

  public completePortalTransition(newMap: MapDefinition, newMapId: string, newPosition: TilePosition): void {
    this.worldState.setMap(newMap, newMapId);
    this.inputQueue.setCharacterPosition(newPosition);
    this.isTransitioning = false;
    this.dispatchEvent(
      new CustomEvent<StateChangeDetail>('stateChanged', {
        detail: { type: 'portalTransitionComplete', mapId: newMapId, position: newPosition },
      })
    );
  }

  public setTransitioning(value: boolean): void {
    if (this.isTransitioning && !value) {
      this.dispatchEvent(
        new CustomEvent<StateChangeDetail>('stateChanged', {
          detail: { type: 'portalTransitionCancelled' },
        })
      );
    }
    this.isTransitioning = value;
  }

  public getPendingQueue(): ReadonlyArray<QueuedIntent> {
    return this.inputQueue.getPendingQueue();
  }

  public getServerQueue(): ReadonlyArray<QueuedIntent> {
    return this.inputQueue.getServerQueue();
  }

  public getQueueCursor(): TilePosition {
    return this.inputQueue.getQueueCursor();
  }

  public getTick(): number {
    return this.tickCounter;
  }

  public getServerTickIntervalMs(): number {
    return this.serverTickIntervalMs;
  }

  public setServerTickIntervalMs(intervalMs: number): void {
    if (!Number.isFinite(intervalMs) || intervalMs <= 0) {
      return;
    }
    this.serverTickIntervalMs = Math.max(1, Math.floor(intervalMs));
  }

  public claimNextTickTarget(): number {
    const pendingQueueLength = this.getPendingQueue().length;
    const minimumTarget = this.getMinimumClaimableTickTarget();
    const tickTarget = pendingQueueLength > 0
      ? minimumTarget
      : Math.max(this.nextTickTarget, minimumTarget);
    this.nextTickTarget = tickTarget + 1;
    return tickTarget;
  }

  public setServerTick(tick: number): void {
    if (tick < 0) {
      throw new Error(`[GameState] Server tick cannot be negative: ${tick}`);
    }
    const currentTick = this.tickCounter;
    if (tick < currentTick && currentTick > 0) {
      console.warn(`[GameState] Server tick went backwards: ${currentTick} -> ${tick} (possible reconnect)`);
    }
    this.tickCounter = tick;
    this.rebaseNextTickTarget();
    this.dispatchEvent(
      new CustomEvent<StateChangeDetail>('stateChanged', {
        detail: { type: 'tickUpdated', tick },
      })
    );
  }

  public enqueueDestination(tile: TilePosition, intentId?: string, tickTarget?: number): boolean {
    const queueFront = this.inputQueue.getQueueFrontPosition();
    const grid = this.worldState.getGrid();
    const angle = calculateTargetAngleFromTileCenters(
      grid,
      { x: queueFront.x, y: queueFront.y },
      tile
    );
    const direction = this.worldState.getMap().gridType === 'square'
      ? angle
      : grid.snapFacing(angle);
    const map = this.worldState.getMap();
    const accepted = this.inputQueue.enqueueDestination(tile, {
      map,
      direction,
      allowOutOfBounds: false,
      isWithinBounds: (position) => this.isWithinWorldWindow(position),
      isWalkable: (position) => this.isWorldTileWalkable(position),
      effectiveMoveDistanceAt: (position) => this.isWorldTilePath(position)
        ? Math.max(1, Math.floor(this.getMoveDistance())) + 1
        : Math.max(1, Math.floor(this.getMoveDistance())),
      distance: (x0, y0, x1, y1) => grid.distance(x0, y0, x1, y1),
      onRejected: (reason) => {
        this.dispatchEvent(
          new CustomEvent<StateChangeDetail>('stateChanged', {
            detail: { type: 'pendingMoveRejected', position: tile, reason },
          })
        );
      },
    }, intentId, tickTarget);
    if (accepted) {
      this.emitQueueUpdate();
    }
    return accepted;
  }

  public clearPendingQueue(): void {
    this.inputQueue.clearPendingQueue();
    this.rebaseNextTickTarget();
    this.emitQueueUpdate();
  }

  public removeOneLocalPendingIntent(intent: QueuedIntent): boolean {
    const removed = this.inputQueue.removeOneLocalIntent(intent);
    if (removed) {
      this.emitQueueUpdate();
    }
    return removed;
  }

  public advanceTick(): void {
    this.tickCounter += 1;
  }

  public peekNextIntent(): QueuedIntent | null {
    const queue = this.getPendingQueue();
    return queue.length > 0 ? queue[0] : null;
  }

  public updateServerQueue(queue: QueuedIntent[]): void {
    this.inputQueue.updateServerQueue(queue);
    this.rebaseNextTickTarget();
    this.emitQueueUpdate();
  }

  public applyAuthoritativeState(position: TilePosition, rotation: number): void {
    if (typeof position.x !== 'number' || typeof position.y !== 'number') {
      throw new Error('[GameState] Position must have numeric x,y coordinates');
    }

    if (this.isTransitioning) {
      this.pendingAuthoritativePosition = position;
      this.pendingAuthoritativeRotation = rotation;
      return;
    }

    this.commitAuthoritativeState(position, rotation);
  }

  public completeMapTransition(): void {
    this.isTransitioning = false;
    this.dispatchEvent(
      new CustomEvent<StateChangeDetail>('stateChanged', {
        detail: { type: 'mapTransitionComplete', mapId: this.getCurrentMapId() },
      })
    );

    if (this.pendingAuthoritativePosition !== null && this.pendingAuthoritativeRotation !== null) {
      const pendingPos = this.pendingAuthoritativePosition;
      const pendingRotation = this.pendingAuthoritativeRotation;
      this.pendingAuthoritativePosition = null;
      this.pendingAuthoritativeRotation = null;
      this.applyAuthoritativeState(pendingPos, pendingRotation);
    }
  }

  public updateRemotePlayers(players: RemotePlayer[]): void {
    this.entities.updateRemotePlayers(players);
    this.dispatchEvent(
      new CustomEvent<StateChangeDetail>('stateChanged', {
        detail: { type: 'remotePlayersUpdated', players },
      })
    );
  }

  public getRemotePlayers(): RemotePlayer[] {
    return this.entities.getRemotePlayers();
  }

  public setObjects(objects: readonly import('./types').MapObjectPlacement[]): void {
    this.realMapObjects = new Map(objects.map((o) => [o.id, o]));
    for (const o of objects) {
      this.lastSeenReal.set(o.id, o);
    }
    this.commitMergedObjects();
  }

  public setMapObjects(objects: readonly import('./types').MapObjectPlacement[]): void {
    this.setObjects(objects);
  }

  public setRealMapObjects(objects: readonly import('./types').MapObjectPlacement[]): void {
    this.setObjects(objects);
  }

  public setHiddenMapObjects(objects: readonly import('./types').MapObjectPlacement[]): void {
    this.hiddenMapObjects = new Map(objects.map((o) => [o.id, o]));
    this.commitMergedObjects();
  }

  private commitMergedObjects(): void {
    const merged: import('./types').MapObjectPlacement[] = [];
    const seen = new Set<string>();
    for (const [id, obj] of this.realMapObjects) {
      merged.push(obj);
      seen.add(id);
    }
    for (const [id, obj] of this.hiddenMapObjects) {
      if (seen.has(id)) continue;
      const sticky = this.lastSeenReal.get(id);
      if (sticky) {
        // Intentional behavior: once a client has seen the real object payload,
        // retain that richer local snapshot while the server only sends hidden proxies.
        merged.push({ ...sticky, isHiddenProxy: true });
      } else {
        merged.push({ ...obj, isHiddenProxy: true });
      }
      seen.add(id);
    }
    this.worldState.setMapObjects(merged);
    this.dispatchEvent(
      new CustomEvent<StateChangeDetail>('stateChanged', {
        detail: { type: 'mapObjectsUpdated', objects: merged },
      })
    );
  }

  public addMapObject(
    assetId: string,
    x: number,
    y: number,
    layer = 'objects',
    sortOrder = 0,
    offsetX = 0,
    offsetY = 0,
    stretchX = 1,
    stretchY = 1,
    flipHorizontal = false,
    flipVertical = false,
    rotationSteps = 0,
  ): import('./types').MapObjectPlacement {
    const placed = {
      id: crypto.randomUUID(),
      asset: assetId,
      x,
      y,
      sortOrder,
      offsetX,
      offsetY,
      stretchX,
      stretchY,
      flipHorizontal,
      flipVertical,
      rotationSteps,
      layer,
    };
    this.setObjects([...this.getObjects(), placed]);
    return placed;
  }

  public removeMapObject(objectId: string): boolean {
    const current = this.getObjects();
    const next = current.filter((object) => object.id !== objectId);
    if (next.length === current.length) {
      return false;
    }
    this.setObjects(next);
    return true;
  }

  public updateVisualAssets(assets: VisualAssetPlacement[]): void {
    this.entities.updateVisualAssets(assets);
    this.dispatchEvent(
      new CustomEvent<StateChangeDetail>('stateChanged', {
        detail: { type: 'visualAssetsUpdated', assets },
      })
    );
  }

  public getVisualAssets(): VisualAssetPlacement[] {
    return this.entities.getVisualAssets();
  }

  public updateRuntimeMobs(mobs: RuntimeMob[]): void {
    this.entities.updateRuntimeMobs(mobs);
    this.dispatchEvent(
      new CustomEvent<StateChangeDetail>('stateChanged', {
        detail: { type: 'runtimeMobsUpdated', mobs },
      })
    );
  }

  public getRuntimeMobs(): RuntimeMob[] {
    return this.entities.getRuntimeMobs();
  }

  public updateNpcs(_npcs: Npc[]): void {
    // Static authored objects now come from the map definition itself.
  }

  public getNpcs(): Npc[] {
    return [];
  }

  public updateChestInventory(rows: ChestInventoryRow[]): void {
    this.entities.updateChestInventory(rows);
    this.dispatchEvent(
      new CustomEvent<StateChangeDetail>('stateChanged', {
        detail: { type: 'chestInventoryUpdated', rows },
      })
    );
  }

  public getChestInventory(): ChestInventoryRow[] {
    return this.entities.getChestInventory();
  }

  public markEntityMoveSnap(entityId: string, position: TilePosition): void {
    this.entities.markEntityMoveSnap(entityId, position);
  }

  public consumeEntityMoveSnap(entityId: string): TilePosition | null {
    return this.entities.consumeEntityMoveSnap(entityId);
  }

  public clearMapState(): void {
    this.updateRemotePlayers([]);
    this.updateVisualAssets([]);
    this.updateRuntimeMobs([]);
    this.updateChestInventory([]);
    this.updateServerQueue([]);
    this.clearPendingQueue();
  }

  public setChunkWindowChunks(chunks: readonly ChunkWindowChunk[]): void {
    this.chunkWindowChunks = [...chunks];
    this.pendingChunkWindowChunks = null;
    this.rebuildChunkWindowTileIndex();
    this.dispatchEvent(
      new CustomEvent<StateChangeDetail>('stateChanged', {
        detail: { type: 'chunkWindowUpdated', chunks: [...this.chunkWindowChunks] },
      })
    );
  }

  public getChunkWindowChunks(): ReadonlyArray<ChunkWindowChunk> {
    return this.chunkWindowChunks;
  }

  public setChunkWindowBounds(bounds: WorldWindowBounds | null): void {
    const nextBounds = bounds ? { ...bounds } : null;
    const chunks = this.pendingChunkWindowChunks ?? this.chunkWindowChunks;
    this.setChunkWindowSnapshot({ chunks, bounds: nextBounds }, 'bounds');
  }

  public setChunkWindowSnapshot(
    snapshot: ChunkWindowSnapshot,
    source: 'snapshot' | 'chunks' | 'bounds' = 'snapshot'
  ): void {
    this.chunkWindowChunks = [...snapshot.chunks];
    this.chunkWindowBounds = snapshot.bounds ? { ...snapshot.bounds } : null;
    this.rebuildChunkWindowTileIndex();

    if (source === 'chunks') {
      this.pendingChunkWindowChunks = [...snapshot.chunks];
      return;
    }

    if (source === 'bounds') {
      const chunksToEmit = this.pendingChunkWindowChunks ?? this.chunkWindowChunks;
      this.chunkWindowChunks = [...chunksToEmit];
      this.pendingChunkWindowChunks = null;
    } else {
      this.pendingChunkWindowChunks = null;
    }

    this.dispatchEvent(
      new CustomEvent<StateChangeDetail>('stateChanged', {
        detail: { type: 'chunkWindowUpdated', chunks: [...this.chunkWindowChunks] },
      })
    );
    this.dispatchEvent(
      new CustomEvent<StateChangeDetail>('stateChanged', {
        detail: {
          type: 'chunkWindowBoundsUpdated',
          bounds: this.chunkWindowBounds ? { ...this.chunkWindowBounds } : null,
        },
      })
    );
  }

  public getChunkWindowBounds(): WorldWindowBounds | null {
    return this.chunkWindowBounds ? { ...this.chunkWindowBounds } : null;
  }

  private rebuildChunkWindowTileIndex(): void {
    this.chunkWindowTileIndex.clear();
    for (const chunk of this.chunkWindowChunks) {
      for (const tile of chunk.tiles) {
        this.chunkWindowTileIndex.set(this.tileKey(tile.worldX, tile.worldY), tile);
      }
    }
  }

  public getWorldWindowBounds(): WorldWindowBounds | null {
    return this.chunkWindowBounds ? { ...this.chunkWindowBounds } : null;
  }

  public isWithinWorldWindow(position: TilePosition): boolean {
    const bounds = this.chunkWindowBounds;
    if (bounds) {
      return (
        position.x >= bounds.minX
        && position.y >= bounds.minY
        && position.x <= bounds.maxX
        && position.y <= bounds.maxY
      );
    }
    const map = this.worldState.getMap();
    return position.x >= 0 && position.y >= 0 && position.x < map.width && position.y < map.height;
  }

  private emitQueueUpdate(): void {
    this.resetNextTickTargetIfQueueEmpty();
    this.dispatchEvent(
      new CustomEvent<StateChangeDetail>('stateChanged', {
        detail: { type: 'pendingQueueUpdated', queue: [...this.getPendingQueue()] },
      })
    );
  }

  private commitAuthoritativeState(position: TilePosition, rotation: number): void {
    const map = this.worldState.getMap();
    const useWorldWindowBounds = this.chunkWindowChunks.length > 0 || this.chunkWindowBounds !== null;
    const commit = this.inputQueue.commitAuthoritativeState(
      position,
      rotation,
      map,
      useWorldWindowBounds
        ? {
          isWithinBounds: (tile) => this.isWithinWorldWindow(tile),
          allowOutOfBounds: true,
        }
        : undefined,
    );
    this.emitQueueUpdate();
    if (commit.changed) {
      this.dispatchEvent(
        new CustomEvent<StateChangeDetail>('stateChanged', {
          detail: {
            type: 'characterMoved',
            position: commit.position,
            rotation: commit.rotation,
            tick: this.tickCounter,
          },
        })
      );
    }
  }

  private positionsEqual(a: TilePosition, b: TilePosition): boolean {
    return a.x === b.x && a.y === b.y;
  }

  private rebaseNextTickTarget(): void {
    const minimumTarget = this.getMinimumClaimableTickTarget();
    if (this.nextTickTarget < minimumTarget) {
      this.nextTickTarget = minimumTarget;
    }
  }

  private getMinimumClaimableTickTarget(): number {
    const pendingQueue = this.getPendingQueue();
    if (pendingQueue.length === 0) {
      return this.tickCounter + 1;
    }

    const tailTickTarget = pendingQueue[pendingQueue.length - 1]?.tickTarget;
    if (typeof tailTickTarget !== 'number' || !Number.isFinite(tailTickTarget)) {
      throw new Error('[GameState] Pending queue tail is missing a valid tickTarget');
    }
    return Math.floor(tailTickTarget) + 1;
  }

  private resetNextTickTargetIfQueueEmpty(): void {
    if (this.getPendingQueue().length === 0) {
      this.nextTickTarget = this.tickCounter + 1;
    }
  }
}

export function buildDemoMap(width = 10, height = 8): MapDefinition {
  const tiles: TileData[][] = [];
  for (let y = 0; y < height; y += 1) {
    const row: TileData[] = [];
    for (let x = 0; x < width; x += 1) {
      row.push({ x, y, terrain: 'floor', walkable: true });
    }
    tiles.push(row);
  }

  return {
    width,
    height,
    mapKind: 'overworld',
    requireFacingForMove: false,
    tiles,
    portals: [],
    objects: [],
    visualObjects: [],
    spawnPoints: { default: { x: Math.floor(width / 2), y: Math.floor(height / 2) } },
    gridType: 'hex',
    pathLayers: [],
    pathBorderContinuations: [],
  };
}
