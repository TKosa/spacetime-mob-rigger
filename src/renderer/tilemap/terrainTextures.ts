import type { BiomeType } from '../../model/gamestate/GameState';
import { getTerrainTextureDefinition, type TerrainTextureDefinition, type TerrainTextureKey } from '../../terrain/registry';
import {
  getAssetImageUrl,
  subscribeDevelopmentModeSettings,
} from '../../settings/developmentMode';

interface TextureRecord {
  image: HTMLImageElement;
  definition: TerrainTextureDefinition;
  loaded: boolean;
  failed: boolean;
}

const textureRecords = new Map<TerrainTextureKey, TextureRecord>();
type TerrainTextureUpdateListener = (key: TerrainTextureKey) => void;

const listeners = new Set<TerrainTextureUpdateListener>();

function notifyListeners(key: TerrainTextureKey): void {
  for (const listener of listeners) {
    listener(key);
  }
}

function ensureTextureRecord(key: TerrainTextureKey): TextureRecord | null {
  const definition = getTerrainTextureDefinition(key);
  if (!definition) {
    return null;
  }
  const existing = textureRecords.get(key);
  if (existing) {
    return existing;
  }

  const image = new Image();
  const record: TextureRecord = {
    image,
    definition,
    loaded: false,
    failed: false,
  };

  image.onload = () => {
    record.loaded = true;
    notifyListeners(key);
  };
  image.onerror = () => {
    record.failed = true;
  };
  image.src = getAssetImageUrl(definition.imagePath);

  textureRecords.set(key, record);
  return record;
}

export function getTerrainTexture(key: TerrainTextureKey): { image: HTMLImageElement; definition: TerrainTextureDefinition } | null {
  const record = ensureTextureRecord(key);
  if (!record || !record.loaded || record.failed) {
    return null;
  }
  return {
    image: record.image,
    definition: record.definition,
  };
}

export function getTileTextureKey(tile: {
  terrain: 'floor' | 'wall' | 'portal' | 'path';
  biome?: BiomeType;
  walkable: boolean;
}): TerrainTextureKey | null {
  if (tile.biome && tile.biome !== 'default') {
    return tile.biome;
  }
  return null;
}

export function subscribeToTerrainTextureUpdates(listener: TerrainTextureUpdateListener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function invalidateTerrainTextures(): void {
  const keys = [...textureRecords.keys()];
  textureRecords.clear();
  for (const key of keys) {
    notifyListeners(key);
  }
}

subscribeDevelopmentModeSettings(() => invalidateTerrainTextures());
