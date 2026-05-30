import type { ActiveZoneData } from '../../spacetime/modules/SkillModule';
import type {
  CurrentChunkWindowCellRecord,
  CurrentChunkWindowObjectRecord,
  CurrentChunkWindowRuntimeEntityRecord,
  CurrentChunkWindowTerrainRecord,
} from '../../spacetime/types';
import type {
  ChunkWindowChunk,
  ChunkWindowObjectPlacement,
  ChunkWindowRuntimeEntity,
  ChunkWindowSnapshot,
  ChunkWindowTile,
  MapSceneRole,
  TerrainType,
} from '../../model/gamestate/GameState';
import { CHUNK_SIZE, chunkLocalToWorld } from '../../model/world/sceneCoordinates';

interface BuildChunkWindowSnapshotParams {
  cells: readonly CurrentChunkWindowCellRecord[];
  terrain: readonly CurrentChunkWindowTerrainRecord[];
  runtimeEntities: readonly CurrentChunkWindowRuntimeEntityRecord[];
  objects: readonly CurrentChunkWindowObjectRecord[];
  activeZones: readonly ActiveZoneData[];
  anchorWorldPosition?: { x: number; y: number } | null;
}

interface MutableChunkWindowChunk {
  readonly chunkId: string;
  readonly role: MapSceneRole;
  readonly mapId: string;
  readonly instanceId: string;
  readonly chunkX: number;
  readonly chunkY: number;
  readonly originX: number;
  readonly originY: number;
  readonly width: number;
  readonly height: number;
  readonly tiles: ChunkWindowTile[];
  readonly runtimeObjects: ChunkWindowObjectPlacement[];
  readonly runtimeEntities: ChunkWindowRuntimeEntity[];
  activeZones: ActiveZoneData[];
}

function tileKey(x: number, y: number): string {
  return `${x},${y}`;
}

function sanitizeRole(role: string | undefined): MapSceneRole {
  return role === 'current' ? 'current' : 'adjacent';
}

function clampLocal(value: number): number {
  if (!Number.isFinite(value)) {
    return 0;
  }
  return Math.max(0, Math.min(CHUNK_SIZE - 1, Math.trunc(value)));
}

function terrainFromString(value: string | undefined): TerrainType {
  if (value === 'floor' || value === 'wall' || value === 'portal' || value === 'path') {
    return value;
  }
  return 'floor';
}

function ensureChunk(
  chunksById: Map<string, MutableChunkWindowChunk>,
  chunkX: number,
  chunkY: number,
  mapId: string,
  instanceId: string,
  role: MapSceneRole,
): MutableChunkWindowChunk {
  const id = `${instanceId}:${mapId}:${chunkX},${chunkY}`;
  const existing = chunksById.get(id);
  if (existing) {
    return existing;
  }
  const chunk: MutableChunkWindowChunk = {
    chunkId: id,
    role,
    mapId,
    instanceId,
    chunkX,
    chunkY,
    originX: chunkX * CHUNK_SIZE,
    originY: chunkY * CHUNK_SIZE,
    width: CHUNK_SIZE,
    height: CHUNK_SIZE,
    tiles: [],
    runtimeObjects: [],
    runtimeEntities: [],
    activeZones: [],
  };
  chunksById.set(id, chunk);
  return chunk;
}

function localFromWorld(world: number, chunk: number): number {
  return clampLocal(world - (chunk * CHUNK_SIZE));
}

function computeBounds(chunks: readonly ChunkWindowChunk[]): ChunkWindowSnapshot['bounds'] {
  if (chunks.length === 0) {
    return null;
  }
  let minX = Number.POSITIVE_INFINITY;
  let minY = Number.POSITIVE_INFINITY;
  let maxX = Number.NEGATIVE_INFINITY;
  let maxY = Number.NEGATIVE_INFINITY;
  for (const chunk of chunks) {
    minX = Math.min(minX, chunk.originX);
    minY = Math.min(minY, chunk.originY);
    maxX = Math.max(maxX, chunk.originX + Math.max(0, chunk.width - 1));
    maxY = Math.max(maxY, chunk.originY + Math.max(0, chunk.height - 1));
  }
  if (!Number.isFinite(minX) || !Number.isFinite(minY) || !Number.isFinite(maxX) || !Number.isFinite(maxY)) {
    return null;
  }
  return { minX, minY, maxX, maxY };
}

export function buildChunkWindowSnapshot(
  params: BuildChunkWindowSnapshotParams,
): ChunkWindowSnapshot {
  const chunksById = new Map<string, MutableChunkWindowChunk>();
  const terrainByWorld = new Map<string, CurrentChunkWindowTerrainRecord>();

  for (const row of params.terrain) {
    terrainByWorld.set(tileKey(row.worldX, row.worldY), row);
    ensureChunk(
      chunksById,
      row.chunkX,
      row.chunkY,
      row.mapId,
      row.instanceId,
      sanitizeRole(row.role),
    );
  }

  for (const row of params.cells) {
    const chunk = ensureChunk(
      chunksById,
      row.chunkX,
      row.chunkY,
      row.mapId,
      row.instanceId,
      sanitizeRole(row.role),
    );
    const terrainRow = terrainByWorld.get(tileKey(row.worldX, row.worldY));
    const localX = clampLocal(row.localX);
    const localY = clampLocal(row.localY);
    const world = chunkLocalToWorld(chunk.chunkX, chunk.chunkY, localX, localY);
    chunk.tiles.push({
      worldX: world.x,
      worldY: world.y,
      localX,
      localY,
      chunkX: chunk.chunkX,
      chunkY: chunk.chunkY,
      terrain: terrainFromString(terrainRow?.terrain),
      walkable: terrainRow?.walkable ?? row.walkable,
      biome: terrainRow?.biome,
      pathValue: terrainRow?.pathValue,
    });
  }

  for (const row of params.objects) {
    const localX = typeof row.localX === 'number'
      ? clampLocal(row.localX)
      : localFromWorld(row.worldX, row.chunkX);
    const localY = typeof row.localY === 'number'
      ? clampLocal(row.localY)
      : localFromWorld(row.worldY, row.chunkY);
    const chunk = ensureChunk(
      chunksById,
      row.chunkX,
      row.chunkY,
      row.mapId,
      row.instanceId,
      sanitizeRole(row.role),
    );
    chunk.runtimeObjects.push({
      id: row.objectId,
      objectType: row.objectType,
      asset: row.assetId,
      appearance: row.appearance,
      x: row.x,
      y: row.y,
      offsetX: row.offsetX,
      offsetY: row.offsetY,
      stretchX: row.stretchX,
      stretchY: row.stretchY,
      flipHorizontal: row.flipHorizontal,
      flipVertical: row.flipVertical,
      rotationSteps: row.rotationSteps,
      sortOrder: row.sortOrder,
      layer: row.layer,
      isHidden: row.isHidden,
      metadata: (() => {
        try {
          return JSON.parse(row.metadataJson || '{}');
        } catch {
          return {};
        }
      })(),
      worldX: row.worldX,
      worldY: row.worldY,
      localX,
      localY,
      chunkX: row.chunkX,
      chunkY: row.chunkY,
    });
  }

  for (const row of params.runtimeEntities) {
    const localX = typeof row.localX === 'number'
      ? clampLocal(row.localX)
      : localFromWorld(row.worldX, row.chunkX);
    const localY = typeof row.localY === 'number'
      ? clampLocal(row.localY)
      : localFromWorld(row.worldY, row.chunkY);
    const chunk = ensureChunk(
      chunksById,
      row.chunkX,
      row.chunkY,
      row.mapId,
      row.instanceId,
      sanitizeRole(row.role),
    );
    chunk.runtimeEntities.push({
      entityId: row.entityId,
      entityClass: row.entityClass,
      entityType: row.entityType,
      displayName: row.displayName,
      appearanceColorHex: row.appearanceColorHex,
      appearanceAccessoriesJson: row.appearanceAccessoriesJson,
      playerId: row.playerId,
      x: row.worldX,
      y: row.worldY,
      worldX: row.worldX,
      worldY: row.worldY,
      localX,
      localY,
      chunkX: row.chunkX,
      chunkY: row.chunkY,
      prevX: row.prevWorldX ?? row.prevMapX,
      prevY: row.prevWorldY ?? row.prevMapY,
      rotation: row.rotation,
      hp: row.hp,
      maxHp: row.maxHp,
      mana: row.mana,
      maxMana: row.maxMana,
      stamina: row.stamina,
      maxStamina: row.maxStamina,
      mobInventoryValue: row.mobInventoryValue,
      mobInventoryItemsJson: row.mobInventoryItemsJson,
      isEntering: row.isEntering,
      isExiting: row.isExiting,
    });
  }

  const mutableChunks = [...chunksById.values()];
  const anchor = params.anchorWorldPosition ?? null;
  if (mutableChunks.length > 0) {
    let currentChunkId: string | null = null;
    if (anchor) {
      const match = mutableChunks.find((chunk) => (
        anchor.x >= chunk.originX
        && anchor.x < chunk.originX + chunk.width
        && anchor.y >= chunk.originY
        && anchor.y < chunk.originY + chunk.height
      ));
      if (match) {
        currentChunkId = match.chunkId;
      }
    }
    if (!currentChunkId) {
      currentChunkId = mutableChunks
        .slice()
        .sort((left, right) => (
          left.chunkY - right.chunkY
          || left.chunkX - right.chunkX
        ))[0]?.chunkId ?? null;
    }
    if (currentChunkId) {
      for (const chunk of mutableChunks) {
        (chunk as { role: MapSceneRole }).role = chunk.chunkId === currentChunkId ? 'current' : 'adjacent';
      }
    }
  }

  const chunks = mutableChunks
    .map((chunk): ChunkWindowChunk => ({
      ...chunk,
      tiles: [...chunk.tiles].sort((left, right) => {
        if (left.worldY !== right.worldY) {
          return left.worldY - right.worldY;
        }
        return left.worldX - right.worldX;
      }),
      runtimeObjects: [...chunk.runtimeObjects],
      runtimeEntities: [...chunk.runtimeEntities],
      activeZones: params.activeZones.filter((zone) => (
        zone.mapId === chunk.mapId
        && zone.instanceId === chunk.instanceId
        && zone.centerX >= chunk.originX
        && zone.centerX < chunk.originX + chunk.width
        && zone.centerY >= chunk.originY
        && zone.centerY < chunk.originY + chunk.height
      )),
    }))
    .sort((left, right) => {
      if (left.role !== right.role) {
        return left.role === 'current' ? -1 : 1;
      }
      if (left.chunkY !== right.chunkY) {
        return left.chunkY - right.chunkY;
      }
      return left.chunkX - right.chunkX;
    });

  return {
    chunks,
    bounds: computeBounds(chunks),
  };
}
