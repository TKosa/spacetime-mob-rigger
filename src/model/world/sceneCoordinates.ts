import type {
  ChunkWindowChunk,
  TilePosition,
} from '../gamestate/GameState';

export const CHUNK_SIZE = 32;

export interface ChunkLocalPosition {
  readonly x: number;
  readonly y: number;
}

export interface ChunkCoordinate {
  readonly chunkX: number;
  readonly chunkY: number;
}

export function worldToChunk(worldX: number, worldY: number): ChunkCoordinate {
  return {
    chunkX: Math.floor(worldX / CHUNK_SIZE),
    chunkY: Math.floor(worldY / CHUNK_SIZE),
  };
}

export function worldToChunkLocal(worldX: number, worldY: number): ChunkLocalPosition {
  const { chunkX, chunkY } = worldToChunk(worldX, worldY);
  return {
    x: worldX - (chunkX * CHUNK_SIZE),
    y: worldY - (chunkY * CHUNK_SIZE),
  };
}

export function chunkLocalToWorld(
  chunkX: number,
  chunkY: number,
  localX: number,
  localY: number,
): TilePosition {
  return {
    x: (chunkX * CHUNK_SIZE) + localX,
    y: (chunkY * CHUNK_SIZE) + localY,
  };
}

export function chunkKey(chunkX: number, chunkY: number): string {
  return `${chunkX},${chunkY}`;
}

export function findCurrentChunk(
  chunks: readonly ChunkWindowChunk[],
  currentMapId: string,
  currentInstanceId: string,
): ChunkWindowChunk | null {
  const matches = chunks.filter((chunk) => (
    chunk.mapId === currentMapId
    && chunk.instanceId === currentInstanceId
  ));
  if (matches.length === 0) {
    return null;
  }
  return matches.find((chunk) => chunk.role === 'current') ?? matches[0] ?? null;
}

export function findChunkContainingWorldPosition(
  chunks: readonly ChunkWindowChunk[],
  world: Pick<TilePosition, 'x' | 'y'>,
  options?: { instanceId?: string | null; includeBoundaryGhost?: boolean },
): ChunkWindowChunk | null {
  const includeBoundaryGhost = options?.includeBoundaryGhost === true;
  const instanceId = options?.instanceId ?? null;
  for (const chunk of chunks) {
    if (instanceId && chunk.instanceId !== instanceId) {
      continue;
    }
    const minX = chunk.originX + (includeBoundaryGhost ? -1 : 0);
    const minY = chunk.originY + (includeBoundaryGhost ? -1 : 0);
    const maxX = chunk.originX + chunk.width + (includeBoundaryGhost ? 0 : -1);
    const maxY = chunk.originY + chunk.height + (includeBoundaryGhost ? 0 : -1);
    if (world.x >= minX && world.x <= maxX && world.y >= minY && world.y <= maxY) {
      return chunk;
    }
  }
  return null;
}

export function resolveSnapshotPositionToWorld(snapshot: {
  readonly mapX: number;
  readonly mapY: number;
  readonly worldX?: number;
  readonly worldY?: number;
}): TilePosition {
  if (typeof snapshot.worldX === 'number' && typeof snapshot.worldY === 'number') {
    return { x: snapshot.worldX, y: snapshot.worldY };
  }
  return { x: snapshot.mapX, y: snapshot.mapY };
}
