/**
 * ChunkManager - handles loading/unloading chunks for infinite world
 */

import { Chunk } from './Chunk.js';
import { getChunksToLoad, worldToChunk, worldToLocal } from './coords.js';
import { generateTerrain, type TerrainType } from './generation.js';

export class ChunkManager {
  private loadedChunks: Map<string, Chunk> = new Map();
  private currentPlayerPos: { x: number; y: number } = { x: 0, y: 0 };

  /**
   * Update loaded chunks based on player position
   * Loads new chunks, unloads far chunks
   */
  public updatePlayerPosition(worldX: number, worldY: number): void {
    this.currentPlayerPos = { x: worldX, y: worldY };

    const requiredChunks = getChunksToLoad(worldX, worldY);
    const requiredKeys = new Set(requiredChunks.map(([cx, cy]) => `${cx},${cy}`));

    // Unload chunks not in required set
    for (const [key, chunk] of this.loadedChunks) {
      if (!requiredKeys.has(key)) {
        this.unloadChunk(chunk.chunkX, chunk.chunkY);
      }
    }

    // Load new chunks
    for (const [chunkX, chunkY] of requiredChunks) {
      const key = `${chunkX},${chunkY}`;
      if (!this.loadedChunks.has(key)) {
        this.loadChunk(chunkX, chunkY);
      }
    }
  }

  /**
   * Load a chunk (generates base terrain, will fetch modifications later)
   */
  private loadChunk(chunkX: number, chunkY: number): void {
    const chunk = new Chunk(chunkX, chunkY);
    this.loadedChunks.set(chunk.getKey(), chunk);

    // TODO: Request modifications from server
    // For now, chunk has only procedurally generated terrain
  }

  /**
   * Unload a chunk from memory
   */
  private unloadChunk(chunkX: number, chunkY: number): void {
    const key = `${chunkX},${chunkY}`;
    this.loadedChunks.delete(key);
  }

  /**
   * Get chunk at chunk coordinates
   */
  public getChunk(chunkX: number, chunkY: number): Chunk | null {
    const key = `${chunkX},${chunkY}`;
    return this.loadedChunks.get(key) || null;
  }

  /**
   * Get terrain at world coordinates
   */
  public getTerrain(worldX: number, worldY: number): TerrainType {
    const [chunkX, chunkY] = worldToChunk(worldX, worldY);
    const [localX, localY] = worldToLocal(worldX, worldY);

    const chunk = this.getChunk(chunkX, chunkY);
    if (chunk) {
      return chunk.getTile(localX, localY);
    }

    // Chunk not loaded - generate terrain on-the-fly for rendering
    return generateTerrain(worldX, worldY);
  }

  /**
   * Get all currently loaded chunks
   */
  public getLoadedChunks(): Chunk[] {
    return Array.from(this.loadedChunks.values());
  }

  /**
   * Get count of loaded chunks
   */
  public getLoadedChunkCount(): number {
    return this.loadedChunks.size;
  }
}
