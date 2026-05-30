/**
 * Chunk - represents a 32x32 region of the infinite world
 */

import { CHUNK_SIZE } from './coords.js';
import { generateTerrain, type TerrainType } from './generation.js';

export interface ChunkModification {
  tileX: number;
  tileY: number;
  terrainOverride: TerrainType;
}

export class Chunk {
  public readonly chunkX: number;
  public readonly chunkY: number;
  private tiles: TerrainType[][];
  private modifications: Map<string, TerrainType> = new Map();

  constructor(chunkX: number, chunkY: number) {
    this.chunkX = chunkX;
    this.chunkY = chunkY;
    this.tiles = this.generateBaseTerrain();
  }

  /**
   * Generate base terrain for this chunk using procedural generation
   */
  private generateBaseTerrain(): TerrainType[][] {
    const tiles: TerrainType[][] = [];

    for (let localY = 0; localY < CHUNK_SIZE; localY++) {
      const row: TerrainType[] = [];
      for (let localX = 0; localX < CHUNK_SIZE; localX++) {
        // Convert local to world coordinates
        const worldX = this.chunkX * CHUNK_SIZE + localX;
        const worldY = this.chunkY * CHUNK_SIZE + localY;

        // Generate terrain from noise
        const terrain = generateTerrain(worldX, worldY);
        row.push(terrain);
      }
      tiles.push(row);
    }

    return tiles;
  }

  /**
   * Get terrain at local coordinates within chunk
   */
  public getTile(localX: number, localY: number): TerrainType {
    // Check for modification first
    const key = `${localX},${localY}`;
    const modification = this.modifications.get(key);
    if (modification) {
      return modification;
    }

    // Return base terrain
    if (localY >= 0 && localY < CHUNK_SIZE && localX >= 0 && localX < CHUNK_SIZE) {
      return this.tiles[localY][localX];
    }

    // Out of bounds - shouldn't happen, but return wall as safe default
    return 'wall';
  }

  /**
   * Set terrain at local coordinates (for modifications)
   */
  public setTile(localX: number, localY: number, terrain: TerrainType): void {
    const key = `${localX},${localY}`;
    this.modifications.set(key, terrain);
  }

  /**
   * Apply server-sent modifications to this chunk
   */
  public applyModifications(mods: ChunkModification[]): void {
    for (const mod of mods) {
      this.setTile(mod.tileX, mod.tileY, mod.terrainOverride);
    }
  }

  /**
   * Get unique key for this chunk
   */
  public getKey(): string {
    return `${this.chunkX},${this.chunkY}`;
  }
}
