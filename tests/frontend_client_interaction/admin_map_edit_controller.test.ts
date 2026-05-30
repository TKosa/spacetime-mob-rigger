import { describe, expect, it, vi } from 'vitest';

import { createAdminMapEditController } from '../../src/app/admin/mapEditController';
import type { MapDefinition } from '../../src/model/gamestate/GameState';
import type { AuthoritativeMapDefinition } from '../../src/spacetime/SpaceTimeClient';

function createMapDefinition(name: string): MapDefinition {
  return {
    name,
    width: 20,
    height: 20,
    mapKind: 'overworld',
    visibilityMode: 'radius',
    requireFacingForMove: false,
    gridType: 'hex',
    tiles: Array.from({ length: 20 }, (_, y) =>
      Array.from({ length: 20 }, (_, x) => ({
        x,
        y,
        terrain: 'floor' as const,
        walkable: true,
        biome: 'default' as const,
        pathValue: 0,
      })),
    ),
    portals: [],
    objects: [],
    spawnPoints: { default: { x: 1, y: 1 } },
    pathLayer: new Array(20 * 20).fill(0),
    pathLayers: [],
    pathBorderContinuations: [],
    authoredTileMap: null,
  };
}

function createAuthoritativeMapDefinition(): AuthoritativeMapDefinition {
  return {
    mapId: 'grass_starter',
    name: 'Grass Starter',
    mapKind: 'overworld',
    width: 20,
    height: 20,
    payload: {
      type: 'blob',
      tiles: new Uint8Array(20 * 20),
      biomes: new Uint8Array(20 * 20),
    },
    spawnPoints: { default: { x: 1, y: 1 } },
    rules: {},
    objects: [],
    render: null,
    backend: null,
    portals: [],
    gridType: 'hex',
  };
}

describe('admin map edit controller', () => {
  it('waits for queued mutations before exporting refreshed authoritative state', async () => {
    const currentMapId = 'grass_starter';
    const refreshedMap = createMapDefinition('Refreshed Grass Starter');
    const authoritativeDefinition = createAuthoritativeMapDefinition();
    const exportDocument = {
      schema: 'mmo-map-v1',
      mapId: currentMapId,
      name: 'Grass Starter',
      mapKind: 'overworld',
      gridType: 'hex',
      width: 20,
      height: 20,
      tiles: { legend: {}, data: [] },
      biomes: { legend: {}, data: [] },
      spawnPoints: {},
      rules: {},
      portals: [],
      objects: [],
      render: null,
      backend: null,
    };

    const order: string[] = [];
    let resolveMutation: (() => void) | null = null;
    const blockedMutation = new Promise<void>((resolve) => {
      resolveMutation = resolve;
    });

    const client = {
      admin: {
        wipeAndReloadMaps: vi.fn(),
        importMapJson: vi.fn(),
        listSpawnZones: vi.fn(async () => []),
        listSpawnRules: vi.fn(async () => []),
        listSpawnRuleBindings: vi.fn(async () => []),
      },
      maps: {
        clearMapDefinitionCache: vi.fn(),
        getCurrentMapDefinition: vi.fn(async () => authoritativeDefinition),
        getMapDefinition: vi.fn(async () => {
          order.push('fetch-authoritative');
          return authoritativeDefinition;
        }),
      },
    };
    const gameState = {
      getCurrentMapId: vi.fn(() => currentMapId),
      setMap: vi.fn(() => {
        order.push('set-map');
      }),
    };
    const renderer = {
      refreshCurrentMap: vi.fn(() => {
        order.push('refresh-renderer');
      }),
    };
    const loadMapDefinition = vi.fn(async () => refreshedMap);
    const buildMapAssetDocument = vi.fn(async (definition: AuthoritativeMapDefinition, map: MapDefinition) => {
      order.push('build-export');
      expect(definition).toBe(authoritativeDefinition);
      expect(map.name).toBe('Grass Starter');
      return exportDocument;
    });
    const saveMapAssetDocument = vi.fn(async () => {
      order.push('save-export');
      return '/visual-assets/maps/grass_starter.json';
    });

    const controller = createAdminMapEditController({
      client: client as never,
      gameState: gameState as never,
      renderer: renderer as never,
      mapCache: new Map(),
      refreshNpcs: vi.fn(async () => undefined),
      waitForMyPlayerSnapshot: vi.fn(async () => null),
      chooseJsonFile: vi.fn(async () => null),
      loadMapDefinition,
      buildMapAssetDocument,
      saveMapAssetDocument,
    });

    const mutationPromise = controller.runMutation(async () => {
      order.push('mutation-start');
      await blockedMutation;
      order.push('mutation-end');
    });
    const exportPromise = controller.saveFrontendMapAsset();

    await Promise.resolve();
    expect(client.maps.getMapDefinition).not.toHaveBeenCalled();

    resolveMutation?.();
    await mutationPromise;
    const savedPath = await exportPromise;

    expect(savedPath).toBe('/visual-assets/maps/grass_starter.json');
    expect(order).toEqual([
      'mutation-start',
      'mutation-end',
      'fetch-authoritative',
      'set-map',
      'refresh-renderer',
      'build-export',
      'save-export',
    ]);
    expect(gameState.setMap).toHaveBeenCalledWith(expect.objectContaining({ name: 'Grass Starter' }), currentMapId);
    expect(renderer.refreshCurrentMap).toHaveBeenCalledWith(expect.objectContaining({ name: 'Grass Starter' }));
  });

  it('serializes queued mutations behind an in-flight export operation', async () => {
    const currentMapId = 'grass_starter';
    const refreshedMap = createMapDefinition('Refreshed Grass Starter');
    const authoritativeDefinition = createAuthoritativeMapDefinition();

    const order: string[] = [];
    let resolveSave: (() => void) | null = null;
    const blockedSave = new Promise<void>((resolve) => {
      resolveSave = resolve;
    });
    let resolveSaveStarted: (() => void) | null = null;
    const saveStarted = new Promise<void>((resolve) => {
      resolveSaveStarted = resolve;
    });

    const client = {
      admin: {
        wipeAndReloadMaps: vi.fn(),
        importMapJson: vi.fn(),
        listSpawnZones: vi.fn(async () => []),
        listSpawnRules: vi.fn(async () => []),
        listSpawnRuleBindings: vi.fn(async () => []),
      },
      maps: {
        clearMapDefinitionCache: vi.fn(),
        getCurrentMapDefinition: vi.fn(async () => authoritativeDefinition),
        getMapDefinition: vi.fn(async () => {
          order.push('fetch-authoritative');
          return authoritativeDefinition;
        }),
      },
    };
    const gameState = {
      getCurrentMapId: vi.fn(() => currentMapId),
      setMap: vi.fn(() => {
        order.push('set-map');
      }),
    };
    const renderer = {
      refreshCurrentMap: vi.fn(() => {
        order.push('refresh-renderer');
      }),
    };
    const loadMapDefinition = vi.fn(async () => refreshedMap);
    const buildMapAssetDocument = vi.fn(async () => {
      order.push('build-export');
      return {
        schema: 'mmo-map-v1',
        mapId: currentMapId,
        name: 'Grass Starter',
        mapKind: 'overworld',
        gridType: 'hex',
        width: 20,
        height: 20,
        tiles: { legend: {}, data: [] },
        biomes: { legend: {}, data: [] },
        spawnPoints: {},
        rules: {},
        portals: [],
        objects: [],
        render: null,
        backend: null,
      };
    });
    const saveMapAssetDocument = vi.fn(async () => {
      order.push('save-export-start');
      resolveSaveStarted?.();
      await blockedSave;
      order.push('save-export-end');
      return '/visual-assets/maps/grass_starter.json';
    });

    const controller = createAdminMapEditController({
      client: client as never,
      gameState: gameState as never,
      renderer: renderer as never,
      mapCache: new Map(),
      refreshNpcs: vi.fn(async () => undefined),
      waitForMyPlayerSnapshot: vi.fn(async () => null),
      chooseJsonFile: vi.fn(async () => null),
      loadMapDefinition,
      buildMapAssetDocument,
      saveMapAssetDocument,
    });

    const exportPromise = controller.saveFrontendMapAsset();
    await saveStarted;

    const mutationPromise = controller.runMutation(async () => {
      order.push('mutation');
    });
    await Promise.resolve();

    expect(order).toEqual([
      'fetch-authoritative',
      'set-map',
      'refresh-renderer',
      'build-export',
      'save-export-start',
    ]);

    resolveSave?.();
    await exportPromise;
    await mutationPromise;

    expect(order).toEqual([
      'fetch-authoritative',
      'set-map',
      'refresh-renderer',
      'build-export',
      'save-export-start',
      'save-export-end',
      'mutation',
    ]);
  });

  it('refreshes the authoritative fallback map after wipe and reload', async () => {
    const currentMapId = 'deleted_map';
    const fallbackMapId = 'overworld_east';
    const fallbackMap = createMapDefinition('Overworld East');
    const order: string[] = [];

    const client = {
      admin: {
        wipeAndReloadMaps: vi.fn(async () => {
          order.push('wipe');
        }),
        importMapJson: vi.fn(),
      },
      maps: {
        clearMapDefinitionCache: vi.fn(),
        getCurrentMapDefinition: vi.fn(async () => ({
          ...createAuthoritativeMapDefinition(),
          mapId: fallbackMapId,
          name: 'Overworld East',
        })),
        getMapDefinition: vi.fn(),
      },
    };
    const gameState = {
      getCurrentMapId: vi.fn(() => currentMapId),
      setMap: vi.fn((_map: MapDefinition, mapId: string) => {
        order.push(`set-map:${mapId}`);
      }),
    };
    const renderer = {
      refreshCurrentMap: vi.fn(() => {
        order.push('refresh-renderer');
      }),
    };
    const refreshNpcs = vi.fn(async (mapId: string) => {
      order.push(`refresh-npcs:${mapId}`);
    });
    const waitForMyPlayerSnapshot = vi.fn(async () => ({
      currentMapId: fallbackMapId,
    }));
    const loadMapDefinition = vi.fn(async (_client: unknown, _cache: unknown, mapId: string) => {
      order.push(`load-map:${mapId}`);
      return fallbackMap;
    });

    const controller = createAdminMapEditController({
      client: client as never,
      gameState: gameState as never,
      renderer: renderer as never,
      mapCache: new Map(),
      refreshNpcs,
      waitForMyPlayerSnapshot: waitForMyPlayerSnapshot as never,
      chooseJsonFile: vi.fn(async () => null),
      loadMapDefinition,
      buildMapAssetDocument: vi.fn(),
      saveMapAssetDocument: vi.fn(),
    });

    await controller.wipeAndReloadMaps();

    expect(waitForMyPlayerSnapshot).toHaveBeenCalled();
    expect(gameState.setMap).toHaveBeenCalledWith(expect.objectContaining({ name: 'Overworld East' }), fallbackMapId);
    expect(refreshNpcs).toHaveBeenCalledWith(fallbackMapId, true);
    expect(order).toEqual([
      'wipe',
      `set-map:${fallbackMapId}`,
      'refresh-renderer',
      `refresh-npcs:${fallbackMapId}`,
    ]);
  });
});
