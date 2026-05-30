import type { AuthoritativeMapDefinition } from '../../spacetime/SpaceTimeClient';
import type { AdminSpawnRuleBindingRecord, AdminSpawnRuleRecord, AdminSpawnZoneRecord } from '../../spacetime/types';
import {
  buildCanonicalMapDocumentFromAuthoritative,
  BIOME_LEGEND,
  TILE_LEGEND,
} from '../../mapFormat/canonicalMapFormat.js';
import { getMapAssetRegistryEntry } from '../../maps/registry';
import { buildCanonicalMapObjectRecords } from '../../maps/mapObjectPersistence';
import type { BiomeType, MapDefinition } from '../../model/gamestate/GameState';
import { canonicalizePathTileLayers } from '../../terrain/pathAutotiler2/pathTileLayers';

type CanonicalBuilder = (source: AuthoritativeMapDefinition, render?: unknown) => {
  mapId: string;
  backend?: unknown;
  defaultBiome?: BiomeType;
  biomeRegions?: NonNullable<MapDefinition['biomeRegions']>;
  biomeOverrides?: Record<string, BiomeType>;
  biomes?: unknown;
  [key: string]: unknown;
};

export type MapAssetDocument = ReturnType<CanonicalBuilder>;
type BackendSection = {
  spawnZones: unknown[];
  metadata: Record<string, unknown>;
};

export type SpawnRulesAssetDocument = {
  schema: 'mmo-spawn-rules-v1';
  exportedAt: string;
  rules: ReturnType<typeof mapSpawnRuleRecord>[];
};

interface FilePickerWritable {
  write(data: string): Promise<void>;
  close(): Promise<void>;
}

interface FilePickerHandle {
  createWritable(): Promise<FilePickerWritable>;
}

type WindowWithFilePicker = Window & {
  showSaveFilePicker?: (options?: {
    id?: string;
    suggestedName?: string;
    startIn?: 'desktop' | 'documents' | 'downloads' | 'music' | 'pictures' | 'videos';
    types?: Array<{ description?: string; accept: Record<string, string[]> }>;
  }) => Promise<FilePickerHandle>;
};

export async function buildFrontendMapAssetDocument(
  source: AuthoritativeMapDefinition,
  map: MapDefinition,
  spawnData?: {
    spawnZones: readonly AdminSpawnZoneRecord[];
    spawnRules: readonly AdminSpawnRuleRecord[];
    spawnRuleBindings?: readonly AdminSpawnRuleBindingRecord[];
  },
): Promise<MapAssetDocument> {
  const exportedObjects = buildCanonicalMapObjectRecords(source.objects);
  const biomeStorage = buildBiomeStorageForSave(map);
  const document = (buildCanonicalMapDocumentFromAuthoritative as CanonicalBuilder)(
    {
      ...source,
      payload: source.payload.type === 'blob'
        ? {
            type: 'blob',
            tiles: Uint8Array.from(map.tiles.flatMap((row) => row.map((tile) => terrainToTileValue(tile.terrain)))),
            biomes: Uint8Array.from(map.tiles.flatMap((row) => row.map((tile) => biomeToValue(tile.biome)))),
          }
        : source.payload,
      objects: exportedObjects,
    },
    buildFrontendRenderSection(source.render, map),
  );
  return {
    ...document,
    defaultBiome: biomeStorage.defaultBiome,
    biomeRegions: biomeStorage.biomeRegions,
    biomeOverrides: biomeStorage.biomeOverrides,
    backend: buildBackendSectionWithSpawnRules(document.backend, source, spawnData),
  };
}

function buildBackendSectionWithSpawnRules(
  backend: unknown,
  source: AuthoritativeMapDefinition,
  spawnData?: {
    spawnZones: readonly AdminSpawnZoneRecord[];
    spawnRules: readonly AdminSpawnRuleRecord[];
    spawnRuleBindings?: readonly AdminSpawnRuleBindingRecord[];
  },
): BackendSection {
  const backendRecord = backend && typeof backend === 'object' ? (backend as Partial<BackendSection>) : {};
  const base: BackendSection = {
    spawnZones: Array.isArray(backendRecord.spawnZones) ? backendRecord.spawnZones : [],
    metadata: backendRecord.metadata && typeof backendRecord.metadata === 'object' ? backendRecord.metadata : {},
  };
  if (!spawnData) {
    return base;
  }

  const mapZones = spawnData.spawnZones.filter((zone) => zone.mapId === source.mapId);
  const mapRuleById = new Map(
    spawnData.spawnRules
      .filter((rule) => rule.ownerKind === 'catalog')
      .map((rule) => [rule.ruleId, rule] as const),
  );
  const bindingsByZoneId = new Map<string, string[]>();
  for (const binding of spawnData.spawnRuleBindings ?? []) {
    const zoneBindings = bindingsByZoneId.get(binding.zoneId) ?? [];
    zoneBindings.push(binding.ruleId);
    bindingsByZoneId.set(binding.zoneId, zoneBindings);
  }

  return {
    ...base,
    spawnZones: mapZones.map((zone) => mapSpawnZoneRecord(
      zone,
      (bindingsByZoneId.get(zone.zoneId) ?? [])
        .map((ruleId) => mapRuleById.get(ruleId))
        .filter((rule): rule is AdminSpawnRuleRecord => Boolean(rule)),
    )),
  };
}

function mapSpawnZoneRecord(zone: AdminSpawnZoneRecord, rules: readonly AdminSpawnRuleRecord[]): Record<string, unknown> {
  return {
    zoneId: zone.zoneId,
    name: zone.name,
    minX: zone.minX,
    minY: zone.minY,
    maxX: zone.maxX,
    maxY: zone.maxY,
    ...(zone.spawnMinX == null ? {} : { spawnMinX: zone.spawnMinX }),
    ...(zone.spawnMinY == null ? {} : { spawnMinY: zone.spawnMinY }),
    ...(zone.spawnMaxX == null ? {} : { spawnMaxX: zone.spawnMaxX }),
    ...(zone.spawnMaxY == null ? {} : { spawnMaxY: zone.spawnMaxY }),
    ...(zone.allowBlockedSpawnTiles ? { allowBlockedSpawnTiles: true } : {}),
    rules: rules.map((rule) => mapSpawnRuleRecord(rule)),
  };
}

function mapSpawnRuleRecord(rule: AdminSpawnRuleRecord): Record<string, unknown> {
  return {
    ruleId: rule.ruleId,
    name: rule.name,
    ownerKind: rule.ownerKind,
    ownerId: rule.ownerId,
    spawnKind: rule.spawnKind,
    enabled: rule.enabled,
    intervalTicks: rule.intervalTicks,
    chancePerMille: rule.chancePerMille,
    maxAlivePerInstance: rule.maxAlivePerInstance,
    rulesJson: parseRuleJson(rule.rulesJson),
  };
}

export function buildSpawnRulesAssetDocument(rules: readonly AdminSpawnRuleRecord[]): SpawnRulesAssetDocument {
  return {
    schema: 'mmo-spawn-rules-v1',
    exportedAt: new Date().toISOString(),
    rules: rules.map((rule) => mapSpawnRuleRecord(rule)),
  };
}

function parseRuleJson(raw: string): unknown {
  try {
    return JSON.parse(raw);
  } catch {
    return {};
  }
}

function terrainToTileValue(terrain: MapDefinition['tiles'][number][number]['terrain']): number {
  switch (terrain) {
    case 'wall':
      return TILE_LEGEND.wall;
    case 'portal':
      return TILE_LEGEND.portal;
    case 'path':
      return TILE_LEGEND.path;
    case 'floor':
    default:
      return TILE_LEGEND.floor;
  }
}

function biomeToValue(biome: BiomeType | undefined): number {
  if (!biome) {
    return BIOME_LEGEND.default;
  }
  return (BIOME_LEGEND as Record<string, number>)[biome] ?? BIOME_LEGEND.default;
}

function buildFrontendRenderSection(render: unknown, map: MapDefinition): unknown {
  const canonicalPathLayers = canonicalizePathTileLayers(map.width, map.height, map.pathLayers, map.gridType);
  const visualObjects = (map.visualObjects ?? []).map((visualObject) => ({
    id: visualObject.id,
    assetId: visualObject.assetId,
    x: visualObject.x,
    y: visualObject.y,
    offsetX: visualObject.offsetX ?? 0,
    offsetY: visualObject.offsetY ?? 0,
    stretchX: visualObject.stretchX ?? 1,
    stretchY: visualObject.stretchY ?? 1,
    flipHorizontal: visualObject.flipHorizontal === true,
    flipVertical: visualObject.flipVertical === true,
    rotationSteps: visualObject.rotationSteps ?? 0,
    layer: visualObject.layer ?? 'visualObjects',
    sortOrder: visualObject.sortOrder ?? 0,
  }));
  const pathBorderContinuations = Array.isArray(map.pathBorderContinuations)
    ? map.pathBorderContinuations.map((tile) => ({
        atlasId: tile.atlasId,
        x: tile.x,
        y: tile.y,
      }))
    : [];
  if (!render || typeof render !== 'object') {
    return canonicalPathLayers.length > 0 || pathBorderContinuations.length > 0 || visualObjects.length > 0
      ? {
          tileWidth: 32,
          tileHeight: 32,
          layers: [],
          ...(visualObjects.length > 0 ? { visualObjects } : {}),
          pathLayers: canonicalPathLayers.map((layer) => ({
            layerId: layer.layerId,
            atlasId: layer.atlasId,
            width: layer.width,
            height: layer.height,
            data: layer.data.map((cell: NonNullable<typeof layer.data[number]> | null) => cell ? {
              mode: cell.mode,
              ...(cell.surfaceTerrain ? { surfaceTerrain: cell.surfaceTerrain } : {}),
              ...(cell.mode === 'fixed'
                ? {
                    variantId: cell.variantId,
                    flipHorizontal: cell.flipHorizontal === true,
                    flipVertical: cell.flipVertical === true,
                    rotationSteps: cell.rotationSteps ?? 0,
                  }
                : {}),
            } : null),
          })),
          ...(pathBorderContinuations.length > 0 ? { pathBorderContinuations } : {}),
        }
      : render;
  }
  const renderRecord = render as Record<string, unknown>;
  const layers = Array.isArray(renderRecord.layers) ? renderRecord.layers : [];
  const authoredLayerByName = new Map((map.authoredTileMap?.layers ?? []).map((layer) => [layer.name, layer] as const));
  return {
    ...renderRecord,
    pathLayers: canonicalPathLayers.map((layer) => ({
      layerId: layer.layerId,
      atlasId: layer.atlasId,
      width: layer.width,
      height: layer.height,
      data: layer.data.map((cell: NonNullable<typeof layer.data[number]> | null) => cell ? {
        mode: cell.mode,
        ...(cell.surfaceTerrain ? { surfaceTerrain: cell.surfaceTerrain } : {}),
        ...(cell.mode === 'fixed'
          ? {
              variantId: cell.variantId,
              flipHorizontal: cell.flipHorizontal === true,
              flipVertical: cell.flipVertical === true,
              rotationSteps: cell.rotationSteps ?? 0,
            }
          : {}),
      } : null),
    })),
    ...(pathBorderContinuations.length > 0 ? { pathBorderContinuations } : {}),
    ...(visualObjects.length > 0 ? { visualObjects } : {}),
    layers: layers.map((layer) => {
      if (!map.authoredTileMap) {
        return layer;
      }
      if (!layer || typeof layer !== 'object' || (layer as Record<string, unknown>).kind !== 'tile') {
        return layer;
      }
      const layerRecord = layer as Record<string, unknown>;
      const authoredLayer = authoredLayerByName.get(String(layerRecord.name ?? ''));
      if (!authoredLayer) {
        return layer;
      }
      return {
        ...layerRecord,
        data: authoredLayer.tiles.map((tile) => encodeTiledGid(tile)),
      };
    }),
  };
}

function encodeTiledGid(tile: NonNullable<MapDefinition['authoredTileMap']>['layers'][number]['tiles'][number]): number {
  let raw = tile.gid;
  if (tile.flipHorizontal) {
    raw |= 0x80000000;
  }
  if (tile.flipVertical) {
    raw |= 0x40000000;
  }
  if (tile.flipDiagonal) {
    raw |= 0x20000000;
  }
  return raw >>> 0;
}

export async function saveMapAssetDocument(mapDocument: MapAssetDocument): Promise<string> {
  const registryEntry = getMapAssetRegistryEntry(mapDocument.mapId);
  const assetPath = registryEntry?.assetPath ?? `frontend/public/maps/${mapDocument.mapId}.json`;
  const filename = assetPath.split('/').pop() ?? `${mapDocument.mapId}.json`;
  await saveJsonDocument(compactBiomeStorageForSave(mapDocument), {
    pickerId: registryEntry?.pickerId ?? mapDocument.mapId,
    filename,
    description: 'Map asset JSON',
  });
  return assetPath;
}

export async function saveSpawnRulesAssetDocument(document: SpawnRulesAssetDocument): Promise<string> {
  const filename = 'spawn-rules.json';
  await saveJsonDocument(document, {
    pickerId: 'spawn-rules',
    filename,
    description: 'Spawn rules JSON',
  });
  return filename;
}

export async function saveJsonDocument(
  document: unknown,
  options: { pickerId: string; filename: string; description: string },
): Promise<void> {
  const json = `${JSON.stringify(document, null, 2)}\n`;
  const picker = (window as WindowWithFilePicker).showSaveFilePicker;
  if (picker) {
    const handle = await picker({
      id: options.pickerId,
      suggestedName: options.filename,
      startIn: 'downloads',
      types: [{ description: options.description, accept: { 'application/json': ['.json'] } }],
    });
    const writable = await handle.createWritable();
    await writable.write(json);
    await writable.close();
    return;
  }

  const blob = new Blob([json], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const anchor = window.document.createElement('a');
  anchor.href = url;
  anchor.download = options.filename;
  anchor.click();
  URL.revokeObjectURL(url);
}

function compactBiomeStorageForSave(document: MapAssetDocument): Record<string, unknown> {
  const serialized: Record<string, unknown> = {
    ...document,
    defaultBiome: document.defaultBiome ?? 'default',
    biomeRegions: document.biomeRegions ?? [],
    biomeOverrides: document.biomeOverrides ?? {},
  };
  delete serialized.biomes;
  return serialized;
}

function buildBiomeStorageForSave(map: MapDefinition): {
  defaultBiome: BiomeType;
  biomeRegions: NonNullable<MapAssetDocument['biomeRegions']>;
  biomeOverrides: NonNullable<MapAssetDocument['biomeOverrides']>;
} {
  const defaultBiome = map.defaultBiome ?? inferMostCommonBiome(map);
  const biomeRegions = [...(map.biomeRegions ?? [])];
  const biomeOverrides: Record<string, BiomeType> = {};

  for (const row of map.tiles) {
    for (const tile of row) {
      const actualBiome = tile.biome ?? 'default';
      const expectedBiome = resolveBiomeFromSparseStorage(defaultBiome, biomeRegions, tile.x, tile.y);
      if (actualBiome !== expectedBiome) {
        biomeOverrides[`${tile.x},${tile.y}`] = actualBiome;
      }
    }
  }

  return {
    defaultBiome,
    biomeRegions,
    biomeOverrides,
  };
}

function inferMostCommonBiome(map: MapDefinition): BiomeType {
  const counts = new Map<BiomeType, number>();
  for (const row of map.tiles) {
    for (const tile of row) {
      const biome = tile.biome ?? 'default';
      counts.set(biome, (counts.get(biome) ?? 0) + 1);
    }
  }

  let best: BiomeType = 'default';
  let bestCount = -1;
  for (const [biome, count] of counts) {
    if (count > bestCount) {
      best = biome;
      bestCount = count;
    }
  }
  return best;
}

function resolveBiomeFromSparseStorage(
  defaultBiome: BiomeType,
  biomeRegions: readonly { x: number; y: number; width: number; height: number; biome: BiomeType }[],
  x: number,
  y: number,
): BiomeType {
  let resolved = defaultBiome;
  for (const region of biomeRegions) {
    if (x >= region.x && x < region.x + region.width && y >= region.y && y < region.y + region.height) {
      resolved = region.biome;
    }
  }
  return resolved;
}
