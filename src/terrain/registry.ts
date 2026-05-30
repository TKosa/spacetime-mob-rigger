import type { BiomeType } from '../model/gamestate/types';

export type TerrainTextureKey = string;

export interface TerrainTextureDefinition {
  readonly key: TerrainTextureKey;
  readonly imagePath: string;
  readonly sourceX: number;
  readonly sourceY: number;
  readonly sourceWidth: number;
  readonly sourceHeight: number;
  readonly atlasWidth: number;
  readonly atlasHeight: number;
}

export interface TerrainBiomeDefinition {
  readonly id: BiomeType;
  readonly label: string;
  readonly previewPath: string;
}

interface TerrainAtlasAssetRecord {
  readonly id?: unknown;
  readonly publicPath?: unknown;
  readonly sourceX?: unknown;
  readonly sourceY?: unknown;
  readonly sourceWidth?: unknown;
  readonly sourceHeight?: unknown;
  readonly atlasWidth?: unknown;
  readonly atlasHeight?: unknown;
}

interface TerrainAtlasRecord {
  readonly publicPath?: unknown;
  readonly width?: unknown;
  readonly height?: unknown;
  readonly assets?: readonly TerrainAtlasAssetRecord[];
}

const TERRAIN_ATLAS_URL = `${import.meta.env.BASE_URL}visual-assets/atlases/terrain.core.v1.json`;

const terrainTextureDefinitionsByKey = await loadTerrainTextureDefinitions();

export const TERRAIN_TEXTURE_PATHS: Readonly<Record<string, string>> = Object.freeze(
  Object.fromEntries([...terrainTextureDefinitionsByKey].map(([key, definition]) => [key, definition.imagePath]))
);

export const TERRAIN_BIOME_DEFINITIONS: readonly TerrainBiomeDefinition[] = [
  { id: 'grass', label: 'Grass', previewPath: TERRAIN_TEXTURE_PATHS.grass ?? '' },
  { id: 'sand', label: 'Sand', previewPath: TERRAIN_TEXTURE_PATHS.sand ?? '' },
  { id: 'water', label: 'Water', previewPath: TERRAIN_TEXTURE_PATHS.water ?? '' },
  { id: 'floor', label: 'Stone', previewPath: TERRAIN_TEXTURE_PATHS.floor ?? '' },
  { id: 'paved_road', label: 'Paved Road', previewPath: TERRAIN_TEXTURE_PATHS.paved_road ?? '' },
  { id: 'dry_rock', label: 'Dry Rock', previewPath: TERRAIN_TEXTURE_PATHS.dry_rock ?? '' },
  { id: 'swamp', label: 'Swamp', previewPath: TERRAIN_TEXTURE_PATHS.swamp ?? '' },
  { id: 'autumn_grass', label: 'Autumn Grass', previewPath: TERRAIN_TEXTURE_PATHS.autumn_grass ?? '' },
  { id: 'mossy_stone', label: 'Mossy Stone', previewPath: TERRAIN_TEXTURE_PATHS.mossy_stone ?? '' },
  { id: 'volcanic_ash', label: 'Volcanic Ash', previewPath: TERRAIN_TEXTURE_PATHS.volcanic_ash ?? '' },
  { id: 'stormy_water', label: 'Stormy Water', previewPath: TERRAIN_TEXTURE_PATHS.stormy_water ?? '' },
];

const terrainBiomeDefinitionsById = new Map(
  TERRAIN_BIOME_DEFINITIONS.map((definition) => [definition.id, definition] as const)
);

export function getTerrainBiomeDefinition(biome: BiomeType): TerrainBiomeDefinition | null {
  return terrainBiomeDefinitionsById.get(biome) ?? null;
}

export function getTerrainTextureDefinition(key: TerrainTextureKey): TerrainTextureDefinition | null {
  return terrainTextureDefinitionsByKey.get(key) ?? null;
}

export function getTerrainTexturePath(key: TerrainTextureKey): string | null {
  return TERRAIN_TEXTURE_PATHS[key] ?? null;
}

async function loadTerrainTextureDefinitions(): Promise<Map<TerrainTextureKey, TerrainTextureDefinition>> {
  const resolved = new Map<TerrainTextureKey, TerrainTextureDefinition>();
  try {
    const response = await fetch(TERRAIN_ATLAS_URL, { cache: 'no-cache' });
    if (!response.ok) return resolved;
    const atlas = (await response.json()) as TerrainAtlasRecord;
    const fallbackImagePath = typeof atlas.publicPath === 'string' ? atlas.publicPath.trim() : '';
    const fallbackAtlasWidth = typeof atlas.width === 'number' ? atlas.width : 1;
    const fallbackAtlasHeight = typeof atlas.height === 'number' ? atlas.height : 1;
    const assets = Array.isArray(atlas.assets) ? atlas.assets : [];
    for (const asset of assets) {
      const rawId = typeof asset.id === 'string' ? asset.id.trim() : '';
      if (!rawId.startsWith('terrain.')) continue;
      const key = rawId.slice('terrain.'.length);
      const imagePath = typeof asset.publicPath === 'string' && asset.publicPath.trim().length > 0
        ? asset.publicPath.trim()
        : fallbackImagePath;
      const sourceX = readNumber(asset.sourceX);
      const sourceY = readNumber(asset.sourceY);
      const sourceWidth = readNumber(asset.sourceWidth);
      const sourceHeight = readNumber(asset.sourceHeight);
      if (!key || !imagePath || sourceX === null || sourceY === null || sourceWidth === null || sourceHeight === null) {
        continue;
      }
      resolved.set(key, {
        key,
        imagePath,
        sourceX,
        sourceY,
        sourceWidth,
        sourceHeight,
        atlasWidth: readNumber(asset.atlasWidth) ?? fallbackAtlasWidth,
        atlasHeight: readNumber(asset.atlasHeight) ?? fallbackAtlasHeight,
      });
    }
  } catch {
    return resolved;
  }
  return resolved;
}

function readNumber(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}
