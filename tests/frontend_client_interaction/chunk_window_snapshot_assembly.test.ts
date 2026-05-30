import { describe, expect, it } from 'vitest';
import { buildChunkWindowSnapshot } from '../../src/app/subscriptions/mapSceneAssembler';
import type {
  CurrentChunkWindowCellRecord,
  CurrentChunkWindowObjectRecord,
  CurrentChunkWindowRuntimeEntityRecord,
  CurrentChunkWindowTerrainRecord,
} from '../../src/spacetime/types';

describe('buildChunkWindowSnapshot', () => {
  it('computes chunk bounds and projects tiles/objects/entities into chunk coordinates', () => {
    const terrain: CurrentChunkWindowTerrainRecord[] = [
      {
        mapId: 'map_a',
        instanceId: 'instance_a',
        chunkX: 0,
        chunkY: 0,
        role: 'adjacent',
        worldX: 1,
        worldY: 2,
        localX: 1,
        localY: 2,
        terrain: 'path',
        biome: 'plains',
        pathValue: 4,
        walkable: true,
      },
      {
        mapId: 'map_a',
        instanceId: 'instance_a',
        chunkX: 1,
        chunkY: 0,
        role: 'adjacent',
        worldX: 33,
        worldY: 4,
        localX: 1,
        localY: 4,
        terrain: 'wall',
        biome: 'dungeon',
        pathValue: 0,
        walkable: false,
      },
    ];

    const cells: CurrentChunkWindowCellRecord[] = [
      {
        mapId: 'map_a',
        instanceId: 'instance_a',
        chunkX: 0,
        chunkY: 0,
        role: 'adjacent',
        worldX: 1,
        worldY: 2,
        localX: 1,
        localY: 2,
        walkable: false,
      },
      {
        mapId: 'map_a',
        instanceId: 'instance_a',
        chunkX: 1,
        chunkY: 0,
        role: 'adjacent',
        worldX: 33,
        worldY: 4,
        localX: 1,
        localY: 4,
        walkable: true,
      },
    ];

    const objects: CurrentChunkWindowObjectRecord[] = [
      {
        mapId: 'map_a',
        instanceId: 'instance_a',
        chunkX: 1,
        chunkY: 0,
        role: 'adjacent',
        objectId: 'object_1',
        objectType: 'chest',
        assetId: 'chest_asset',
        appearance: 'default',
        x: 3,
        y: 4,
        offsetX: 0,
        offsetY: 0,
        stretchX: 1,
        stretchY: 1,
        flipHorizontal: false,
        flipVertical: false,
        rotationSteps: 0,
        layer: 'objects',
        isHidden: false,
        metadataJson: '{"locked":true}',
        sortOrder: 12,
        worldX: 35,
        worldY: 2,
      },
    ];

    const runtimeEntities: CurrentChunkWindowRuntimeEntityRecord[] = [
      {
        mapId: 'map_a',
        instanceId: 'instance_a',
        chunkX: 1,
        chunkY: 0,
        role: 'adjacent',
        entityId: 'entity_1',
        entityType: 'player',
        entityClass: 'player',
        displayName: 'Hero',
        playerId: 'player_1',
        worldX: 34,
        worldY: 1,
        prevWorldX: 33,
        prevWorldY: 1,
        mapX: 34,
        mapY: 1,
        prevMapX: 33,
        prevMapY: 1,
        rotation: 180,
        hp: 10,
        maxHp: 12,
        mana: 3,
        maxMana: 5,
        stamina: 7,
        maxStamina: 9,
        appearanceColorHex: '#fff',
        appearanceAccessoriesJson: '{}',
        position: { x: 34, y: 1 },
      },
    ];

    const snapshot = buildChunkWindowSnapshot({
      cells,
      terrain,
      objects,
      runtimeEntities,
      activeZones: [
        {
          zoneId: 'zone_1',
          skillId: 'fire_blast',
          casterEntityId: 'entity_1',
          mapId: 'map_a',
          instanceId: 'instance_a',
          centerX: 34,
          centerY: 1,
          radius: 2,
          expiresAtTick: null,
          createdTick: 1,
        },
      ],
      anchorWorldPosition: { x: 34, y: 1 },
    });

    expect(snapshot.bounds).toEqual({ minX: 0, minY: 0, maxX: 63, maxY: 31 });
    expect(snapshot.chunks).toHaveLength(2);

    const currentChunk = snapshot.chunks.find((chunk) => chunk.chunkX === 1 && chunk.chunkY === 0);
    const adjacentChunk = snapshot.chunks.find((chunk) => chunk.chunkX === 0 && chunk.chunkY === 0);

    expect(currentChunk?.role).toBe('current');
    expect(adjacentChunk?.role).toBe('adjacent');

    expect(adjacentChunk?.tiles[0]).toMatchObject({
      worldX: 1,
      worldY: 2,
      localX: 1,
      localY: 2,
      terrain: 'path',
      walkable: true,
      biome: 'plains',
      pathValue: 4,
    });

    expect(currentChunk?.tiles[0]).toMatchObject({
      worldX: 33,
      worldY: 4,
      localX: 1,
      localY: 4,
      terrain: 'wall',
      walkable: false,
      biome: 'dungeon',
      pathValue: 0,
    });

    expect(currentChunk?.runtimeObjects[0]).toMatchObject({
      id: 'object_1',
      worldX: 35,
      worldY: 2,
      localX: 3,
      localY: 2,
      chunkX: 1,
      chunkY: 0,
      metadata: { locked: true },
    });

    expect(currentChunk?.runtimeEntities[0]).toMatchObject({
      entityId: 'entity_1',
      worldX: 34,
      worldY: 1,
      localX: 2,
      localY: 1,
      chunkX: 1,
      chunkY: 0,
      prevX: 33,
      prevY: 1,
    });

    expect(currentChunk?.activeZones).toHaveLength(1);
    expect(currentChunk?.activeZones[0]?.zoneId).toBe('zone_1');
  });
});
