import { describe, expect, it, vi } from 'vitest';
import { createMapSubscriptionManager } from '../../src/app/subscriptions/map';
import { EventHub } from '../../src/events/EventHub';
import { GameState, buildDemoMap } from '../../src/model/gamestate/GameState';
import type {
  CurrentChunkWindowCellRecord,
  CurrentChunkWindowObjectRecord,
  CurrentChunkWindowRuntimeEntityRecord,
  CurrentChunkWindowTerrainRecord,
} from '../../src/spacetime/types';

async function flushMicrotask(): Promise<void> {
  await Promise.resolve();
}

describe('MapSubscriptionManager chunk-window integration', () => {
  it('applies chunk-window subscription rows into GameState chunk snapshot contract', async () => {
    const gameState = new GameState(buildDemoMap(), { x: 1, y: 1 }, 'map_local');

    let onChunkCellsUpdate: ((rows: CurrentChunkWindowCellRecord[]) => void) | null = null;
    let onChunkTerrainUpdate: ((rows: CurrentChunkWindowTerrainRecord[]) => void) | null = null;
    let onChunkRuntimeUpdate: ((rows: CurrentChunkWindowRuntimeEntityRecord[]) => void) | null = null;
    let onChunkObjectsUpdate: ((rows: CurrentChunkWindowObjectRecord[]) => void) | null = null;

    const client = {
      maps: {
        clearMapDefinitionCache: vi.fn(),
        getCurrentMapDefinition: vi.fn(async () => null),
        subscribeToCurrentMapMetadata: vi.fn(async () => ({ unsubscribe: vi.fn() })),
        subscribeToMapRenderRevision: vi.fn(async () => ({ unsubscribe: vi.fn() })),
        subscribeToCurrentChunkWindowCells: vi.fn(async ({ onUpdate }) => {
          onChunkCellsUpdate = onUpdate;
          return { unsubscribe: vi.fn() };
        }),
        subscribeToCurrentChunkWindowTerrain: vi.fn(async ({ onUpdate }) => {
          onChunkTerrainUpdate = onUpdate;
          return { unsubscribe: vi.fn() };
        }),
        prewarmAdjacentChunks: vi.fn(async () => undefined),
      },
      players: {
        subscribeToMyPlayer: vi.fn(async () => ({ unsubscribe: vi.fn() })),
        subscribeToChunkWindowRuntimeEntities: vi.fn(async ({ onUpdate }) => {
          onChunkRuntimeUpdate = onUpdate;
          return { unsubscribe: vi.fn() };
        }),
        subscribeToVisiblePlayerIdentity: vi.fn(async () => ({ unsubscribe: vi.fn() })),
        subscribeToRuntimeEntitiesForInstance: vi.fn(async () => ({ unsubscribe: vi.fn() })),
      },
      inventory: {
        subscribeToChunkWindowObjects: vi.fn(async (onUpdate) => {
          onChunkObjectsUpdate = onUpdate;
          return { unsubscribe: vi.fn() };
        }),
        subscribeToMapObjects: vi.fn(async () => ({ unsubscribe: vi.fn() })),
        subscribeToHiddenMapObjects: vi.fn(async () => ({ unsubscribe: vi.fn() })),
        subscribeToChestInventory: vi.fn(async () => ({ unsubscribe: vi.fn() })),
      },
      mapEvents: {
        subscribeToMapEvents: vi.fn(async () => ({ unsubscribe: vi.fn() })),
      },
      skills: {
        subscribeToActiveZones: vi.fn(async () => ({ unsubscribe: vi.fn() })),
      },
    };

    const manager = createMapSubscriptionManager({
      client: client as any,
      config: { instanceId: 'instance_a', playerId: 'player_self' },
      gameState,
      renderer: {
        requestRender: vi.fn(),
        refreshCurrentMap: vi.fn(),
        setActiveZones: vi.fn(),
      } as any,
      mapCache: new Map(),
      debugWindow: { updateMapEvents: vi.fn() } as any,
      statusBar: null,
      entityIdCard: { getCurrentProfile: vi.fn(() => null), open: vi.fn() } as any,
      selfCharacterWindow: { refresh: vi.fn() } as any,
      eventHub: new EventHub(),
      onMyPlayerUpdate: vi.fn(),
    });

    await manager.start();

    expect(client.maps.subscribeToCurrentChunkWindowCells).toHaveBeenCalledTimes(1);
    expect(client.maps.subscribeToCurrentChunkWindowTerrain).toHaveBeenCalledTimes(1);
    expect(client.players.subscribeToChunkWindowRuntimeEntities).toHaveBeenCalledTimes(1);
    expect(client.inventory.subscribeToChunkWindowObjects).toHaveBeenCalledTimes(1);

    onChunkTerrainUpdate?.([
      {
        mapId: 'map_local',
        instanceId: 'instance_a',
        chunkX: 0,
        chunkY: 0,
        role: 'current',
        worldX: 2,
        worldY: 3,
        localX: 2,
        localY: 3,
        terrain: 'path',
        biome: 'plains',
        pathValue: 2,
        walkable: true,
      },
    ]);
    onChunkObjectsUpdate?.([
      {
        mapId: 'map_local',
        instanceId: 'instance_a',
        chunkX: 0,
        chunkY: 0,
        role: 'current',
        objectId: 'object_1',
        objectType: 'tree',
        assetId: 'tree_asset',
        appearance: 'default',
        x: 2,
        y: 3,
        offsetX: 0,
        offsetY: 0,
        stretchX: 1,
        stretchY: 1,
        flipHorizontal: false,
        flipVertical: false,
        rotationSteps: 0,
        layer: 'objects',
        isHidden: false,
        metadataJson: '{"fruit":"apple"}',
        sortOrder: 4,
        worldX: 2,
        worldY: 3,
        localX: 2,
        localY: 3,
      },
    ]);
    onChunkRuntimeUpdate?.([
      {
        mapId: 'map_local',
        instanceId: 'instance_a',
        chunkX: 0,
        chunkY: 0,
        role: 'current',
        entityId: 'mob_1',
        entityClass: 'mob',
        entityType: 'slime',
        displayName: 'Slime',
        worldX: 2,
        worldY: 3,
        prevWorldX: 1,
        prevWorldY: 3,
        mapX: 2,
        mapY: 3,
        prevMapX: 1,
        prevMapY: 3,
        rotation: 90,
        hp: 8,
        maxHp: 8,
        mana: 0,
        maxMana: 0,
        stamina: 0,
        maxStamina: 0,
        position: { x: 2, y: 3 },
      },
    ]);
    onChunkCellsUpdate?.([
      {
        mapId: 'map_local',
        instanceId: 'instance_a',
        chunkX: 0,
        chunkY: 0,
        role: 'current',
        worldX: 2,
        worldY: 3,
        localX: 2,
        localY: 3,
        walkable: false,
      },
    ]);

    await flushMicrotask();

    const chunks = gameState.getChunkWindowChunks();
    expect(chunks).toHaveLength(1);
    expect(chunks[0]?.chunkX).toBe(0);
    expect(chunks[0]?.chunkY).toBe(0);
    expect(chunks[0]?.role).toBe('current');
    expect(chunks[0]?.tiles[0]).toMatchObject({
      worldX: 2,
      worldY: 3,
      localX: 2,
      localY: 3,
      terrain: 'path',
      walkable: true,
      biome: 'plains',
      pathValue: 2,
    });
    expect(chunks[0]?.runtimeObjects[0]).toMatchObject({
      id: 'object_1',
      worldX: 2,
      worldY: 3,
      metadata: { fruit: 'apple' },
    });
    expect(chunks[0]?.runtimeEntities[0]).toMatchObject({
      entityId: 'mob_1',
      worldX: 2,
      worldY: 3,
      prevX: 1,
      prevY: 3,
    });

    expect(gameState.getChunkWindowBounds()).toEqual({ minX: 0, minY: 0, maxX: 31, maxY: 31 });

    manager.stop();
  });

  it('uses prewarm call path and dedupes repeated chunk-window keys', async () => {
    const gameState = new GameState(buildDemoMap(), { x: 1, y: 1 }, 'map_local');

    let onChunkCellsUpdate: ((rows: CurrentChunkWindowCellRecord[]) => void) | null = null;
    let onChunkTerrainUpdate: ((rows: CurrentChunkWindowTerrainRecord[]) => void) | null = null;

    const prewarmAdjacentChunks = vi.fn(async () => undefined);

    const client = {
      maps: {
        clearMapDefinitionCache: vi.fn(),
        getCurrentMapDefinition: vi.fn(async () => null),
        subscribeToCurrentMapMetadata: vi.fn(async () => ({ unsubscribe: vi.fn() })),
        subscribeToMapRenderRevision: vi.fn(async () => ({ unsubscribe: vi.fn() })),
        subscribeToCurrentChunkWindowCells: vi.fn(async ({ onUpdate }) => {
          onChunkCellsUpdate = onUpdate;
          return { unsubscribe: vi.fn() };
        }),
        subscribeToCurrentChunkWindowTerrain: vi.fn(async ({ onUpdate }) => {
          onChunkTerrainUpdate = onUpdate;
          return { unsubscribe: vi.fn() };
        }),
        prewarmAdjacentChunks,
      },
      players: {
        subscribeToMyPlayer: vi.fn(async () => ({ unsubscribe: vi.fn() })),
        subscribeToChunkWindowRuntimeEntities: vi.fn(async () => ({ unsubscribe: vi.fn() })),
        subscribeToVisiblePlayerIdentity: vi.fn(async () => ({ unsubscribe: vi.fn() })),
        subscribeToRuntimeEntitiesForInstance: vi.fn(async () => ({ unsubscribe: vi.fn() })),
      },
      inventory: {
        subscribeToChunkWindowObjects: vi.fn(async () => ({ unsubscribe: vi.fn() })),
        subscribeToMapObjects: vi.fn(async () => ({ unsubscribe: vi.fn() })),
        subscribeToHiddenMapObjects: vi.fn(async () => ({ unsubscribe: vi.fn() })),
        subscribeToChestInventory: vi.fn(async () => ({ unsubscribe: vi.fn() })),
      },
      mapEvents: {
        subscribeToMapEvents: vi.fn(async () => ({ unsubscribe: vi.fn() })),
      },
      skills: {
        subscribeToActiveZones: vi.fn(async () => ({ unsubscribe: vi.fn() })),
      },
    };

    const manager = createMapSubscriptionManager({
      client: client as any,
      config: { instanceId: 'instance_a', playerId: 'player_self' },
      gameState,
      renderer: {
        requestRender: vi.fn(),
        refreshCurrentMap: vi.fn(),
        setActiveZones: vi.fn(),
      } as any,
      mapCache: new Map(),
      debugWindow: { updateMapEvents: vi.fn() } as any,
      statusBar: null,
      entityIdCard: { getCurrentProfile: vi.fn(() => null), open: vi.fn() } as any,
      selfCharacterWindow: { refresh: vi.fn() } as any,
      eventHub: new EventHub(),
      onMyPlayerUpdate: vi.fn(),
    });

    await manager.start();

    const sharedTerrain: CurrentChunkWindowTerrainRecord[] = [
      {
        mapId: 'map_local',
        instanceId: 'instance_a',
        chunkX: 0,
        chunkY: 0,
        role: 'current',
        worldX: 1,
        worldY: 1,
        localX: 1,
        localY: 1,
        terrain: 'floor',
      },
    ];

    const sharedCells: CurrentChunkWindowCellRecord[] = [
      {
        mapId: 'map_local',
        instanceId: 'instance_a',
        chunkX: 0,
        chunkY: 0,
        role: 'current',
        worldX: 1,
        worldY: 1,
        localX: 1,
        localY: 1,
        walkable: true,
      },
    ];

    onChunkTerrainUpdate?.(sharedTerrain);
    onChunkCellsUpdate?.(sharedCells);
    expect(prewarmAdjacentChunks).toHaveBeenCalledTimes(1);

    onChunkCellsUpdate?.(sharedCells);
    expect(prewarmAdjacentChunks).toHaveBeenCalledTimes(1);

    await flushMicrotask();
    await flushMicrotask();

    onChunkCellsUpdate?.([
      ...sharedCells,
      {
        mapId: 'map_local',
        instanceId: 'instance_a',
        chunkX: 1,
        chunkY: 0,
        role: 'adjacent',
        worldX: 32,
        worldY: 1,
        localX: 0,
        localY: 1,
        walkable: true,
      },
    ]);

    expect(prewarmAdjacentChunks).toHaveBeenCalledTimes(2);

    manager.stop();
  });
});
