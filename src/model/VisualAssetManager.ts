import type { VisualAssetPlacement } from './gamestate/GameState';

interface VisualAssetMap {
  [mapId: string]: VisualAssetPlacement[];
}

const REMOVE_DISTANCE_TILES = 0.85;

export class VisualAssetManager {
  private readonly storageKey = 'mmo:visualAssets';
  private assetsPerMap: VisualAssetMap = {};
  private currentMapId: string | null = null;

  constructor() {
    this.loadFromStorage();
  }

  public setCurrentMap(mapId: string): void {
    this.currentMapId = mapId;
    if (!this.assetsPerMap[mapId]) {
      this.assetsPerMap[mapId] = [];
    }
  }

  public getCurrentMapAssets(): VisualAssetPlacement[] {
    if (!this.currentMapId) {
      return [];
    }
    return [...(this.assetsPerMap[this.currentMapId] ?? [])];
  }

  public placeAsset(assetId: string, mapX: number, mapY: number): VisualAssetPlacement {
    if (!this.currentMapId) {
      throw new Error('Cannot place visual asset: no map is active.');
    }

    const items = this.assetsPerMap[this.currentMapId] ?? [];
    const placed: VisualAssetPlacement = {
      id: crypto.randomUUID(),
      assetId,
      mapX,
      mapY,
    };
    const next = [...items, placed];
    this.assetsPerMap[this.currentMapId] = next;
    this.saveToStorage();
    return placed;
  }

  public removeAsset(id: string): boolean {
    if (!this.currentMapId) {
      return false;
    }

    const items = this.assetsPerMap[this.currentMapId] ?? [];
    const next = items.filter((item) => item.id !== id);
    if (next.length === items.length) {
      return false;
    }

    this.assetsPerMap[this.currentMapId] = next;
    this.saveToStorage();
    return true;
  }

  public findNearestAsset(mapX: number, mapY: number, maxDistance = REMOVE_DISTANCE_TILES): VisualAssetPlacement | null {
    if (!this.currentMapId) {
      return null;
    }

    const items = this.assetsPerMap[this.currentMapId] ?? [];
    let best: VisualAssetPlacement | null = null;
    let bestDistanceSquared = maxDistance * maxDistance;
    for (const item of items) {
      const dx = item.mapX - mapX;
      const dy = item.mapY - mapY;
      const distanceSquared = dx * dx + dy * dy;
      if (distanceSquared > bestDistanceSquared) {
        continue;
      }
      best = item;
      bestDistanceSquared = distanceSquared;
    }
    return best;
  }

  private saveToStorage(): void {
    try {
      localStorage.setItem(this.storageKey, JSON.stringify(this.assetsPerMap));
    } catch (error) {
      console.error('[VisualAssetManager] Failed to save visual assets', error);
    }
  }

  private loadFromStorage(): void {
    try {
      const raw = localStorage.getItem(this.storageKey);
      if (!raw) {
        return;
      }
      this.assetsPerMap = JSON.parse(raw) as VisualAssetMap;
    } catch (error) {
      console.error('[VisualAssetManager] Failed to load visual assets', error);
      this.assetsPerMap = {};
    }
  }
}
