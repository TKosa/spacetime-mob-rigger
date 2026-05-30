import type {
  DebugExerciseHexPathAtlasEvent,
  MapBiomeRegionAttemptEvent,
  MapTileAttemptEvent,
  PathTileAttemptEvent,
  PortalAttemptEvent,
} from '../../../controller/InputController';
import type { EventHub } from '../../../events/EventHub';
import type { GameState } from '../../../model/gamestate/GameState';
import type { AuthoredTileMapCell, BiomeType, MapDefinition } from '../../../model/gamestate/types';
import type { SpaceTimeClient } from '../../../spacetime/SpaceTimeClient';
import type { TileMapRenderer } from '../../../renderer/tilemap/TileMapRenderer';
import { ActionLogger } from '../../../utils/ActionLogger';
import {
  recommendPathTileAt,
} from '../../../terrain/pathAutotiler2/recommendPathTile';
import { applySinglePathBorderContinuationEdit, applySinglePathTileEdit } from '../../../terrain/pathAutotiler2/applySinglePathTileEdit';
import { encodeFixedPathVariantId } from '../../../terrain/pathAutotiler2/pathManualVariant';
import { getPathTileBrushCount, getPathTileLayerDefinition } from '../../../terrain/pathTileRegistry';
import type { AdminMapEditController } from '../mapEditController';

interface RegisterAdminMapHandlersParams {
  eventHub: EventHub;
  client: SpaceTimeClient;
  gameState: GameState;
  renderer: TileMapRenderer;
  controller: AdminMapEditController;
}

const HEX_MASK_EXERCISE_COLUMNS = 8;
const HEX_MASK_EXERCISE_SPACING = 3;
const HEX_MASK_EXERCISE_ORIGIN = 1;

const AUTHORED_GRASS_GID = 4;
const AUTHORED_PATH_GID = 278;
const AUTHORED_WATER_GID = 3758096595;

export function registerAdminMapHandlers(params: RegisterAdminMapHandlersParams): () => void {
  const { eventHub, client, gameState, renderer, controller } = params;

  const getHexNeighborOffsets = (x: number): readonly { readonly x: number; readonly y: number }[] => (
    (x & 1) === 1
      ? [
        { x: 0, y: -1 },
        { x: 1, y: 0 },
        { x: 1, y: 1 },
        { x: 0, y: 1 },
        { x: -1, y: 1 },
        { x: -1, y: 0 },
      ]
      : [
        { x: 0, y: -1 },
        { x: 1, y: -1 },
        { x: 1, y: 0 },
        { x: 0, y: 1 },
        { x: -1, y: 0 },
        { x: -1, y: -1 },
      ]
  );

  const handleMapTileAttempt = (event: MapTileAttemptEvent): void => {
    const { layer, value, x, y } = event;
    const mapId = gameState.getCurrentMapId();
    if (layer === 'biome' && applyFrontendAuthoredTerrainEdit(gameState, renderer, x, y, value)) {
      ActionLogger.success('Edit map terrain');
      return;
    }
    const terrainValue =
      layer === 'terrain'
        ? value === '__erase__' || value === 'walkable'
          ? 'floor'
          : value === 'path'
            ? 'path'
            : 'wall'
        : '';
    const biomeValue =
      layer === 'biome'
        ? value === '__erase__'
          ? 'default'
          : value
        : '';
    ActionLogger.attempt('Edit map tile', { details: { mapId, layer, value, x, y } });
    void controller.runMutation(async () => {
      await client.admin.setMapTile(mapId, x, y, terrainValue, biomeValue);
      await controller.refreshCurrentMap({ refreshRenderer: true });
      ActionLogger.success('Edit map tile');
    }).catch((error) => ActionLogger.failure('Edit map tile', error));
  };

  const handlePortalAttempt = (event: PortalAttemptEvent): void => {
    const { action, x, y, destMapId, destX, destY, autoPortal, hidden } = event;
    const mapId = gameState.getCurrentMapId();
    if (action === 'remove') {
      ActionLogger.attempt('Remove portal', { details: { mapId, x, y, autoPortal: autoPortal === true } });
      void controller.runMutation(async () => {
        const currentPortal = gameState.getPortalAt(x, y);
        await client.admin.removePortal(mapId, x, y, autoPortal === true);
        await controller.refreshCurrentMap({ refreshRenderer: true });
        if (autoPortal && currentPortal && currentPortal.destMapId !== mapId) {
          controller.invalidateMapCache(currentPortal.destMapId);
        }
        ActionLogger.success('Remove portal');
      }).catch((error) => ActionLogger.failure('Remove portal', error));
      return;
    }

    if (!destMapId) {
      ActionLogger.failure('Add portal', new Error('Portal destination map is required.'));
      return;
    }

    if (autoPortal) {
      ActionLogger.attempt('Add auto portal', { details: { mapId, x, y, destMapId, hidden: hidden === true } });
      void controller.runMutation(async () => {
        await client.admin.addPortalAuto(mapId, x, y, destMapId, hidden === true);
        await controller.refreshCurrentMap({ refreshRenderer: true });
        if (destMapId !== mapId) {
          controller.invalidateMapCache(destMapId);
        }
        ActionLogger.success('Add auto portal');
      }).catch((error) => ActionLogger.failure('Add auto portal', error));
      return;
    }

    if (!Number.isFinite(destX) || !Number.isFinite(destY)) {
      ActionLogger.failure('Add portal', new Error('Portal destination map and coordinates are required.'));
      return;
    }

    ActionLogger.attempt('Add portal', { details: { mapId, x, y, destMapId, destX, destY, hidden: hidden === true } });
    void controller.runMutation(async () => {
      await client.admin.addPortal(mapId, x, y, destMapId, destX!, destY!, hidden === true);
      await controller.refreshCurrentMap({ refreshRenderer: true });
      ActionLogger.success('Add portal');
    }).catch((error) => ActionLogger.failure('Add portal', error));
  };

  const handleMapBiomeRegionAttempt = (event: MapBiomeRegionAttemptEvent): void => {
    const mapId = gameState.getCurrentMapId();
    const minX = Math.min(event.startX, event.endX);
    const maxX = Math.max(event.startX, event.endX);
    const minY = Math.min(event.startY, event.endY);
    const maxY = Math.max(event.startY, event.endY);
    ActionLogger.attempt('Edit biome region', {
      details: {
        mapId,
        biome: event.biome,
        startX: minX,
        startY: minY,
        endX: maxX,
        endY: maxY,
      },
    });
    void controller.runMutation(async () => {
      await client.admin.setMapBiomeRegion(
        mapId,
        minX,
        minY,
        maxX - minX + 1,
        maxY - minY + 1,
        event.biome,
      );
      await controller.refreshCurrentMap({ refreshRenderer: true });
      ActionLogger.success('Edit biome region');
    }).catch((error) => ActionLogger.failure('Edit biome region', error));
  };

  const handlePathTileAttempt = (event: PathTileAttemptEvent): void => {
    const mapId = gameState.getCurrentMapId();
    const currentMap = gameState.getMap();
    const inBounds = event.x >= 0 && event.x < currentMap.width && event.y >= 0 && event.y < currentMap.height;
    const autotile = event.autotile === true;
    const placeTile = autotile || typeof event.tileIndex === 'number';
    const recommendation = autotile && inBounds
      ? recommendPathTileAt(currentMap, event.atlasId, event.x, event.y)
      : null;
    const selectedManualTileIndex = typeof event.tileIndex === 'number' ? event.tileIndex : -1;
    const resolvedTileIndex = placeTile
      ? (autotile ? recommendation?.tileIndex : selectedManualTileIndex) ?? -1
      : -1;
    const resolvedFlipHorizontal = placeTile
      ? autotile
        ? recommendation?.flipHorizontal === true
        : event.flipHorizontal === true
      : false;
    const resolvedFlipVertical = placeTile
      ? autotile
        ? recommendation?.flipVertical === true
        : event.flipVertical === true
      : false;
    const resolvedRotationSteps = placeTile
      ? autotile
        ? recommendation?.rotationSteps ?? 0
        : typeof event.rotationSteps === 'number' ? event.rotationSteps : 0
      : 0;
    const pathTileDetails = {
      mapId,
      atlasId: event.atlasId,
      x: event.x,
      y: event.y,
      action: autotile ? 'autotile-place' : typeof event.tileIndex === 'number' ? 'place' : 'erase',
      tileIndex: resolvedTileIndex,
      flipHorizontal: resolvedFlipHorizontal,
      flipVertical: resolvedFlipVertical,
      rotationSteps: resolvedRotationSteps,
    };
    if (!getPathTileLayerDefinition(event.atlasId) || (autotile && inBounds && !recommendation)) {
      ActionLogger.failure(
        'Edit map path tile',
        new Error(`Path tile editing is not available for atlas '${event.atlasId}' on ${currentMap.gridType} maps.`),
        { details: pathTileDetails },
      );
      return;
    }
    ActionLogger.attempt('Edit map path tile', { details: pathTileDetails });
    void controller.runMutation(async () => {
      if (!inBounds) {
        const ghostActive = placeTile;
        await client.admin.setMapPathBorderContinuation(
          mapId,
          event.atlasId,
          event.x,
          event.y,
          ghostActive,
        );
        applySinglePathBorderContinuationEdit(gameState, renderer, {
          atlasId: event.atlasId,
          x: event.x,
          y: event.y,
          active: ghostActive,
        });
        controller.invalidateMapCache(mapId);
        client.maps.clearMapDefinitionCache(mapId);
        ActionLogger.success('Edit map path tile');
        return;
      }

      const centerCell = placeTile
        ? autotile
          ? {
              mode: 'autotile' as const,
            }
          : (() => {
              const variantId = encodeFixedPathVariantId(
                currentMap.gridType,
                resolvedTileIndex,
                getPathTileBrushCount(event.atlasId, currentMap.gridType),
              );
              if (!variantId) {
                throw new Error(`Tile index ${resolvedTileIndex} is not a valid fixed path brush for ${currentMap.gridType} maps.`);
              }
              return {
                mode: 'fixed' as const,
                variantId,
                flipHorizontal: resolvedFlipHorizontal,
                flipVertical: resolvedFlipVertical,
                rotationSteps: resolvedRotationSteps,
              };
            })()
        : null;

      await client.admin.setMapPathCell(
        mapId,
        event.atlasId,
        event.x,
        event.y,
        centerCell,
      );
      applySinglePathTileEdit(gameState, renderer, {
        atlasId: event.atlasId,
        x: event.x,
        y: event.y,
        cell: centerCell,
      });
      controller.invalidateMapCache(mapId);
      client.maps.clearMapDefinitionCache(mapId);
      ActionLogger.success('Edit map path tile');
    }).catch((error) => {
      console.error('[Admin path tile edit rejected]', {
        ...pathTileDetails,
        serverError: error instanceof Error ? error.message : String(error),
      });
      ActionLogger.failure('Edit map path tile', error, { details: pathTileDetails });
    });
  };

  const handleDebugExerciseHexPathAtlas = (event: DebugExerciseHexPathAtlasEvent): void => {
    const currentMap = gameState.getMap();
    const mapId = gameState.getCurrentMapId();
    if (currentMap.gridType !== 'hex') {
      ActionLogger.failure('Exercise hex path atlas', new Error('Hex atlas exercise only works on hex maps.'));
      return;
    }
    if (currentMap.width !== 24 || currentMap.height !== 24) {
      ActionLogger.failure(
        'Exercise hex path atlas',
        new Error(`Hex atlas exercise expects a 24x24 map. Current map is ${currentMap.width}x${currentMap.height}.`),
      );
      return;
    }

    ActionLogger.attempt('Exercise hex path atlas', { details: { atlasId: event.atlasId, mapId } });
    void controller.runMutation(async () => {
      for (const layer of currentMap.pathLayers ?? []) {
        for (let y = 0; y < layer.height; y += 1) {
          for (let x = 0; x < layer.width; x += 1) {
            const cell = layer.data[(y * layer.width) + x];
            if (!cell) {
              continue;
            }
            await client.admin.setMapPathCell(mapId, layer.atlasId, x, y, null);
          }
        }
      }

      for (const continuation of currentMap.pathBorderContinuations ?? []) {
        await client.admin.setMapPathBorderContinuation(
          mapId,
          continuation.atlasId,
          continuation.x,
          continuation.y,
          false,
        );
      }

      for (let mask = 0; mask < 64; mask += 1) {
        const column = mask % HEX_MASK_EXERCISE_COLUMNS;
        const row = Math.floor(mask / HEX_MASK_EXERCISE_COLUMNS);
        const centerX = HEX_MASK_EXERCISE_ORIGIN + (column * HEX_MASK_EXERCISE_SPACING);
        const centerY = HEX_MASK_EXERCISE_ORIGIN + (row * HEX_MASK_EXERCISE_SPACING);
        await client.admin.setMapPathCell(mapId, event.atlasId, centerX, centerY, { mode: 'autotile' });
        const offsets = getHexNeighborOffsets(centerX);
        for (let bit = 0; bit < offsets.length; bit += 1) {
          if ((mask & (1 << bit)) === 0) {
            continue;
          }
          const offset = offsets[bit]!;
          await client.admin.setMapPathCell(mapId, event.atlasId, centerX + offset.x, centerY + offset.y, { mode: 'autotile' });
        }
      }

      client.maps.clearMapDefinitionCache(mapId);
      await controller.refreshCurrentMap({ refreshRenderer: true });
      ActionLogger.success('Exercise hex path atlas');
    }).catch((error) => ActionLogger.failure('Exercise hex path atlas', error));
  };

  eventHub.on('admin:mapTileAttempt', handleMapTileAttempt);
  eventHub.on('admin:mapBiomeRegionAttempt', handleMapBiomeRegionAttempt);
  eventHub.on('admin:pathTileAttempt', handlePathTileAttempt);
  eventHub.on('admin:debugExerciseHexPathAtlas', handleDebugExerciseHexPathAtlas);
  eventHub.on('admin:portalAttempt', handlePortalAttempt);
  return () => {
    eventHub.off('admin:mapTileAttempt', handleMapTileAttempt);
    eventHub.off('admin:mapBiomeRegionAttempt', handleMapBiomeRegionAttempt);
    eventHub.off('admin:pathTileAttempt', handlePathTileAttempt);
    eventHub.off('admin:debugExerciseHexPathAtlas', handleDebugExerciseHexPathAtlas);
    eventHub.off('admin:portalAttempt', handlePortalAttempt);
  };
}

function applyFrontendAuthoredTerrainEdit(
  gameState: GameState,
  renderer: TileMapRenderer,
  x: number,
  y: number,
  value: string,
): boolean {
  const map = gameState.getMap();
  const authoredTileMap = map.authoredTileMap;
  if (map.gridType !== 'square' || !authoredTileMap) {
    return false;
  }

  const grassLayerIndex = authoredTileMap.layers.findIndex((layer) => layer.name === 'grass');
  const riverPathLayerIndex = authoredTileMap.layers.findIndex((layer) => layer.name === 'river+path');
  if (grassLayerIndex < 0 || riverPathLayerIndex < 0) {
    return false;
  }

  const cellIndex = (y * map.width) + x;
  const inheritedBiome = resolveInheritedBiome(map, x, y);
  const isErase = value === '__erase__';
  const placement = isErase
    ? resolveAuthoredTerrainPlacement(inheritedBiome)
    : resolveAuthoredTerrainPlacement(value);
  const resolvedBiome = isErase ? inheritedBiome : placement.biome;
  const nextLayers = authoredTileMap.layers.map((layer, index) => {
    if (index !== grassLayerIndex && index !== riverPathLayerIndex) {
      return layer;
    }
    const nextTiles = [...layer.tiles];
    nextTiles[cellIndex] = index === grassLayerIndex ? placement.grass : placement.riverPath;
    return {
      ...layer,
      tiles: nextTiles,
    };
  });

  const nextTiles = map.tiles.map((row) => row.map((tile) => ({ ...tile })));
  const currentTile = nextTiles[y]?.[x];
  if (!currentTile) {
    return false;
  }
  nextTiles[y][x] = {
    ...currentTile,
    biome: resolvedBiome,
  };

  const nextMap: MapDefinition = {
    ...map,
    tiles: nextTiles,
    authoredTileMap: {
      ...authoredTileMap,
      layers: nextLayers,
    },
  };
  gameState.setMap(nextMap, gameState.getCurrentMapId());
  renderer.refreshCurrentMap(nextMap);
  return true;
}

function resolveAuthoredTerrainPlacement(value: string): {
  grass: AuthoredTileMapCell;
  riverPath: AuthoredTileMapCell;
  biome: BiomeType;
} {
  if (value === '__erase__' || value === 'default') {
    return {
      grass: emptyAuthoredTile(),
      riverPath: emptyAuthoredTile(),
      biome: 'default',
    };
  }
  if (value === 'grass') {
    return {
      grass: authoredTileFromRawGid(AUTHORED_GRASS_GID),
      riverPath: emptyAuthoredTile(),
      biome: 'grass',
    };
  }
  if (value === 'water') {
    return {
      grass: emptyAuthoredTile(),
      riverPath: authoredTileFromRawGid(AUTHORED_WATER_GID),
      biome: 'water',
    };
  }
  return {
    grass: emptyAuthoredTile(),
    riverPath: authoredTileFromRawGid(AUTHORED_PATH_GID),
    biome: normalizeBiomeValue(value),
  };
}

function resolveInheritedBiome(map: MapDefinition, x: number, y: number): BiomeType {
  let resolved = map.defaultBiome ?? 'default';
  for (const region of map.biomeRegions ?? []) {
    if (x >= region.x && x < region.x + region.width && y >= region.y && y < region.y + region.height) {
      resolved = region.biome;
    }
  }
  return resolved;
}

function normalizeBiomeValue(value: string): BiomeType {
  const biome = value.trim().toLowerCase();
  return biome.length > 0 ? biome : 'default';
}

function emptyAuthoredTile(): AuthoredTileMapCell {
  return {
    gid: 0,
    flipHorizontal: false,
    flipVertical: false,
    flipDiagonal: false,
  };
}

function authoredTileFromRawGid(rawGid: number): AuthoredTileMapCell {
  return {
    gid: rawGid & 0x1fffffff,
    flipHorizontal: (rawGid & 0x80000000) !== 0,
    flipVertical: (rawGid & 0x40000000) !== 0,
    flipDiagonal: (rawGid & 0x20000000) !== 0,
  };
}
