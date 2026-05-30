/**
 * Coordinate system utilities for infinite world
 *
 * Coordinate Systems:
 * - World coordinates: Absolute position in infinite world (number, number)
 * - Chunk coordinates: Which chunk a position belongs to (number, number)
 * - Local coordinates: Position within a chunk (0..CHUNK_SIZE, 0..CHUNK_SIZE)
 */

// Constants
export const CHUNK_SIZE = 32;
export const CHUNK_HALF = CHUNK_SIZE / 2;
export const WORLD_SEED = 12345;

/**
 * Quadrant within a chunk (for smart chunk loading)
 */
export enum Quadrant {
  TopLeft,
  TopRight,
  BottomLeft,
  BottomRight,
}

/**
 * Convert world coordinates to chunk coordinates
 */
export function worldToChunk(x: number, y: number): [number, number] {
  return [Math.floor(x / CHUNK_SIZE), Math.floor(y / CHUNK_SIZE)];
}

/**
 * Convert world coordinates to local coordinates within chunk
 */
export function worldToLocal(x: number, y: number): [number, number] {
  // JavaScript modulo with negative numbers needs adjustment
  const localX = ((x % CHUNK_SIZE) + CHUNK_SIZE) % CHUNK_SIZE;
  const localY = ((y % CHUNK_SIZE) + CHUNK_SIZE) % CHUNK_SIZE;
  return [localX, localY];
}

/**
 * Convert chunk + local coordinates back to world coordinates
 */
export function chunkLocalToWorld(
  chunkX: number,
  chunkY: number,
  localX: number,
  localY: number
): [number, number] {
  return [chunkX * CHUNK_SIZE + localX, chunkY * CHUNK_SIZE + localY];
}

/**
 * Determine which quadrant of a chunk the local coordinates fall into
 */
export function getQuadrant(localX: number, localY: number): Quadrant {
  const inRightHalf = localX >= CHUNK_HALF;
  const inBottomHalf = localY >= CHUNK_HALF;

  if (!inRightHalf && !inBottomHalf) return Quadrant.TopLeft;
  if (inRightHalf && !inBottomHalf) return Quadrant.TopRight;
  if (!inRightHalf && inBottomHalf) return Quadrant.BottomLeft;
  return Quadrant.BottomRight;
}

/**
 * Get list of chunks that should be loaded based on player world position
 *
 * Uses quadrant-based loading: loads 4 chunks based on which quadrant
 * the player is in within their current chunk.
 */
export function getChunksToLoad(
  playerWorldX: number,
  playerWorldY: number
): Array<[number, number]> {
  const [chunkX, chunkY] = worldToChunk(playerWorldX, playerWorldY);
  const [localX, localY] = worldToLocal(playerWorldX, playerWorldY);
  const quadrant = getQuadrant(localX, localY);

  const chunks: Array<[number, number]> = [[chunkX, chunkY]]; // Current chunk

  switch (quadrant) {
    case Quadrant.TopLeft:
      chunks.push([chunkX - 1, chunkY]);
      chunks.push([chunkX, chunkY - 1]);
      chunks.push([chunkX - 1, chunkY - 1]);
      break;
    case Quadrant.TopRight:
      chunks.push([chunkX + 1, chunkY]);
      chunks.push([chunkX, chunkY - 1]);
      chunks.push([chunkX + 1, chunkY - 1]);
      break;
    case Quadrant.BottomLeft:
      chunks.push([chunkX - 1, chunkY]);
      chunks.push([chunkX, chunkY + 1]);
      chunks.push([chunkX - 1, chunkY + 1]);
      break;
    case Quadrant.BottomRight:
      chunks.push([chunkX + 1, chunkY]);
      chunks.push([chunkX, chunkY + 1]);
      chunks.push([chunkX + 1, chunkY + 1]);
      break;
  }

  return chunks;
}
