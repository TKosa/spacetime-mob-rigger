/**
 * Terrain generation for infinite procedural world
 */

import { noise2D } from './noise.js';
import { WORLD_SEED } from './coords.js';

export type TerrainType = 'floor' | 'wall';

/**
 * Generate terrain type for world coordinates using noise
 *
 * Uses procedural noise with a threshold to determine terrain:
 * - Noise > 0.2 → Floor (walkable)
 * - Noise ≤ 0.2 → Wall (blocked)
 *
 * MUST match Rust implementation in spacetime/src/terrain.rs
 */
export function generateTerrain(worldX: number, worldY: number): TerrainType {
  const noiseValue = noise2D(worldX, worldY, WORLD_SEED);

  // Threshold-based terrain generation (matches Rust)
  if (noiseValue > 0.2) {
    return 'floor';
  } else {
    return 'wall';
  }
}

/**
 * Check if a terrain type is walkable
 */
export function isWalkable(terrain: TerrainType): boolean {
  return terrain === 'floor';
}
