import { beforeEach, describe, expect, it } from 'vitest';
import { IntentController } from '../../src/controller/IntentController';
import {
  PauseController,
  PAUSE_CHANGE_EVENT,
  type PauseChangeDetail
} from '../../src/controller/PauseController';
import { GameState, buildDemoMap } from '../../src/model/gamestate/GameState';
import type { TileMapRenderer } from '../../src/renderer/tilemap/TileMapRenderer';
import { InputController, INPUT_INTENT_EVENT, type InputIntentDetail } from '../../src/controller/InputController';
import { EventHub } from '../../src/events/EventHub';
import {
  FakeRenderer,
  addPortal,
  createInputControllerForTest,
  createIntentControllerConfig,
  createTestGameState,
  extractMovePositions
} from './testHelpers';
import { getGrid } from '../../src/grid';

function invokeKeydown(controller: InputController, key: string, code?: string): void {
  const event = new KeyboardEvent('keydown');
  Object.defineProperty(event, 'key', { get: () => key });
  if (code) {
    Object.defineProperty(event, 'code', { get: () => code });
  }
  controller.handleInput(event);
}

type StreamedSceneFixture = {
  sceneId: string;
  role: 'current' | 'adjacent';
  mapId: string;
  instanceId: string;
  originX: number;
  originY: number;
  width: number;
  height: number;
  map: ReturnType<typeof buildDemoMap>;
};

function applyChunkWindowFromScenes(
  gameState: GameState,
  scenes: readonly StreamedSceneFixture[],
  bounds: { minX: number; minY: number; maxX: number; maxY: number } | null,
): void {
  const chunksByKey = new Map<string, any>();
  for (const scene of scenes) {
    for (let localY = 0; localY < scene.height; localY += 1) {
      for (let localX = 0; localX < scene.width; localX += 1) {
        const sourceTile = scene.map.tiles[localY]?.[localX];
        if (!sourceTile) {
          continue;
        }
        const worldX = scene.originX + localX;
        const worldY = scene.originY + localY;
        const chunkX = Math.floor(worldX / 32);
        const chunkY = Math.floor(worldY / 32);
        const chunkOriginX = chunkX * 32;
        const chunkOriginY = chunkY * 32;
        const chunkKey = `${scene.instanceId}:${scene.mapId}:${chunkX},${chunkY}`;
        let chunk = chunksByKey.get(chunkKey);
        if (!chunk) {
          chunk = {
            chunkId: `${scene.sceneId}:${chunkX},${chunkY}`,
            role: scene.role,
            mapId: scene.mapId,
            instanceId: scene.instanceId,
            chunkX,
            chunkY,
            originX: chunkOriginX,
            originY: chunkOriginY,
            width: 32,
            height: 32,
            tiles: [],
            runtimeObjects: [],
            runtimeEntities: [],
          };
          chunksByKey.set(chunkKey, chunk);
        }
        chunk.tiles.push({
          worldX,
          worldY,
          localX: worldX - chunkOriginX,
          localY: worldY - chunkOriginY,
          chunkX,
          chunkY,
          terrain: sourceTile.terrain,
          walkable: sourceTile.walkable,
          biome: sourceTile.biome,
          pathValue: sourceTile.pathValue,
        });
      }
    }
  }
  gameState.setChunkWindowSnapshot({ chunks: [...chunksByKey.values()], bounds });
}

describe('interaction flow', () => {
  beforeEach(() => {
    document.body.innerHTML = '<div id="root"></div>';
  });

  it('queues movement intents on tile click and resolves next tick', () => {
    const map = buildDemoMap();
    const gameState = createTestGameState({ map, initialPosition: { x: 2, y: 2 } });
    const renderer = new FakeRenderer();
    const hud = document.createElement('span');

    const events = new EventHub();
    const inputController = createInputControllerForTest(
      renderer as unknown as TileMapRenderer,
      gameState,
      events
    );

    const config = createIntentControllerConfig();
    new IntentController(
      inputController,
      renderer as unknown as TileMapRenderer,
      gameState,
      events,
      config,
      hud
    );

    renderer.emitTileSelection({ x: 3, y: 3 });

    expect(gameState.getQueueCursor()).toEqual({ x: 3, y: 3 });
    expect(config.client.intents.enqueueIntent).toHaveBeenCalledWith(expect.objectContaining({
      payload: { type: 'moveToTile', position: { x: 3, y: 3 } }
    }));
  });

  it('queues continuous overworld boundary clicks as movement instead of portal interaction', () => {
    const map = buildDemoMap(5, 5);
    (map as any).gridType = 'square';
    addPortal(map, {
      x: 2,
      y: 0,
      destMapId: 'north-map',
      destX: 2,
      destY: 4,
      destMapKind: 'overworld',
    });
    const north = buildDemoMap(5, 5);
    (north as any).mapKind = 'overworld';
    const gameState = createTestGameState({ map, initialPosition: { x: 2, y: 0 } });
    const currentMapId = gameState.getCurrentMapId();
    applyChunkWindowFromScenes(gameState, [
      {
        sceneId: 'current-scene',
        role: 'current',
        mapId: currentMapId,
        instanceId: 'test',
        originX: 0,
        originY: 0,
        entryX: 2,
        entryY: 0,
        width: map.width,
        height: map.height,
        map,
      },
      {
        sceneId: 'north-scene',
        role: 'adjacent',
        mapId: 'north-map',
        instanceId: 'test',
        direction: 'north',
        sourceMapId: currentMapId,
        sourcePortalX: 2,
        sourcePortalY: 0,
        originX: 0,
        originY: -north.height,
        entryX: 2,
        entryY: north.height - 1,
        width: north.width,
        height: north.height,
        map: north,
      },
    ], { minX: 0, minY: -north.height, maxX: 4, maxY: 4 });
    gameState.applyAuthoritativeState({ x: 2, y: 0 }, 90);
    const renderer = new FakeRenderer();
    const hud = document.createElement('span');

    const events = new EventHub();
    const inputController = createInputControllerForTest(
      renderer as unknown as TileMapRenderer,
      gameState,
      events
    );

    const config = createIntentControllerConfig({ getTickTarget: () => 77 });
    new IntentController(
      inputController,
      renderer as unknown as TileMapRenderer,
      gameState,
      events,
      config,
      hud
    );

    renderer.emitTileSelection({ x: 2, y: -1 });

    expect(gameState.getQueueFrontPosition()).toEqual({ x: 2, y: -1, rotation: 0 });
    expect(config.client.intents.enqueueIntent).toHaveBeenCalledTimes(1);
    expect(config.client.intents.enqueueIntent).toHaveBeenCalledWith(expect.objectContaining({
      payload: { type: 'moveToTile', position: { x: 2, y: -1 } },
      tickTarget: 77,
    }));
  });

  it('accepts farther streamed-overworld clicks and projects them to a boundary crossing step', () => {
    const map = buildDemoMap(5, 5);
    (map as any).gridType = 'square';
    addPortal(map, {
      x: 2,
      y: 0,
      destMapId: 'north-map',
      destX: 2,
      destY: 4,
      destMapKind: 'overworld',
    });
    const north = buildDemoMap(5, 5);
    (north as any).mapKind = 'overworld';
    const gameState = createTestGameState({ map, initialPosition: { x: 2, y: 2 } });
    const currentMapId = gameState.getCurrentMapId();
    applyChunkWindowFromScenes(gameState, [
      {
        sceneId: 'current-scene',
        role: 'current',
        mapId: currentMapId,
        instanceId: 'test',
        originX: 0,
        originY: 0,
        entryX: 2,
        entryY: 2,
        width: map.width,
        height: map.height,
        map,
      },
      {
        sceneId: 'north-scene',
        role: 'adjacent',
        mapId: 'north-map',
        instanceId: 'test',
        direction: 'north',
        sourceMapId: currentMapId,
        sourcePortalX: 2,
        sourcePortalY: 0,
        originX: 0,
        originY: -north.height,
        entryX: 2,
        entryY: north.height - 1,
        width: north.width,
        height: north.height,
        map: north,
      },
    ], { minX: 0, minY: -north.height, maxX: 4, maxY: 4 });
    const renderer = new FakeRenderer();
    const hud = document.createElement('span');

    const events = new EventHub();
    const inputController = createInputControllerForTest(
      renderer as unknown as TileMapRenderer,
      gameState,
      events,
    );

    const config = createIntentControllerConfig({ getTickTarget: () => 88 });
    new IntentController(
      inputController,
      renderer as unknown as TileMapRenderer,
      gameState,
      events,
      config,
      hud
    );

    renderer.emitTileSelection({ x: 2, y: -3 });

    const payloads = (config.client.intents.enqueueIntent as any).mock.calls.map(
      (call: any[]) => call[0].payload
    );
    expect(payloads.some((payload: { type: string; position?: { x: number; y: number } }) => (
      payload.type === 'moveToTile'
      && payload.position?.y === -1
    ))).toBe(true);
    expect(gameState.getQueueFrontPosition().y).toBe(-3);
  });

  it('walks north from crossroads into north map and then back south via step-by-step tile clicks', () => {
    const crossroads = buildDemoMap(9, 9);
    (crossroads as any).gridType = 'square';
    (crossroads as any).mapKind = 'overworld';
    addPortal(crossroads, {
      x: 4,
      y: 0,
      destMapId: 'overworld_north',
      destX: 4,
      destY: 19,
      destMapKind: 'overworld',
    });

    const north = buildDemoMap(20, 20);
    (north as any).gridType = 'square';
    (north as any).mapKind = 'overworld';
    addPortal(north, {
      x: 4,
      y: 19,
      destMapId: 'starter_crossroads',
      destX: 4,
      destY: 0,
      destMapKind: 'overworld',
    });

    const gameState = createTestGameState({
      map: crossroads,
      mapId: 'starter_crossroads',
      initialPosition: { x: 4, y: 2 },
    });
    applyChunkWindowFromScenes(gameState, [
      {
        sceneId: 'crossroads-scene',
        role: 'current',
        mapId: 'starter_crossroads',
        instanceId: 'test-instance',
        originX: 0,
        originY: 0,
        entryX: 4,
        entryY: 2,
        width: crossroads.width,
        height: crossroads.height,
        map: crossroads,
      },
      {
        sceneId: 'north-scene',
        role: 'adjacent',
        mapId: 'overworld_north',
        instanceId: 'test-instance',
        direction: 'north',
        sourceMapId: 'starter_crossroads',
        sourcePortalX: 4,
        sourcePortalY: 0,
        originX: 0,
        originY: -north.height,
        entryX: 4,
        entryY: north.height - 1,
        width: north.width,
        height: north.height,
        map: north,
      },
    ], {
      minX: 0,
      minY: -north.height,
      maxX: Math.max(crossroads.width - 1, north.width - 1),
      maxY: crossroads.height - 1,
    });
    gameState.applyAuthoritativeState({ x: 4, y: 2 }, 0);

    const renderer = new FakeRenderer();
    const hud = document.createElement('span');
    const events = new EventHub();
    const inputController = createInputControllerForTest(
      renderer as unknown as TileMapRenderer,
      gameState,
      events,
    );
    const config = createIntentControllerConfig({ getTickTarget: () => 101 });
    new IntentController(
      inputController,
      renderer as unknown as TileMapRenderer,
      gameState,
      events,
      config,
      hud,
    );

    // Step north to boundary in crossroads.
    renderer.emitTileSelection({ x: 4, y: 1 });
    gameState.applyAuthoritativeState({ x: 4, y: 1 }, 0);
    renderer.emitTileSelection({ x: 4, y: 0 });
    gameState.applyAuthoritativeState({ x: 4, y: 0 }, 0);

    // Step onto north boundary ghost tile (world y = -1) before scene adoption.
    renderer.emitTileSelection({ x: 4, y: -1 });
    const northCrossPayload = (config.client.intents.enqueueIntent as any).mock.calls.at(-1)?.[0]?.payload;
    expect(northCrossPayload).toEqual({ type: 'moveToTile', position: { x: 4, y: -1 } });
    gameState.applyAuthoritativeState({ x: 4, y: -1 }, 0);

    // Simulate authoritative map adoption into north map scene while keeping world coords continuous.
    gameState.setMap(north, 'overworld_north');
    applyChunkWindowFromScenes(gameState, [
      {
        sceneId: 'north-scene',
        role: 'current',
        mapId: 'overworld_north',
        instanceId: 'test-instance',
        originX: 0,
        originY: -north.height,
        entryX: 4,
        entryY: north.height - 1,
        width: north.width,
        height: north.height,
        map: north,
      },
      {
        sceneId: 'crossroads-scene',
        role: 'adjacent',
        mapId: 'starter_crossroads',
        instanceId: 'test-instance',
        direction: 'south',
        sourceMapId: 'overworld_north',
        sourcePortalX: 4,
        sourcePortalY: north.height - 1,
        originX: 0,
        originY: 0,
        entryX: 4,
        entryY: 0,
        width: crossroads.width,
        height: crossroads.height,
        map: crossroads,
      },
    ], {
      minX: 0,
      minY: -north.height,
      maxX: Math.max(crossroads.width - 1, north.width - 1),
      maxY: crossroads.height - 1,
    });
    gameState.applyAuthoritativeState({ x: 4, y: -1 }, 180);

    // Step back south into crossroads space.
    renderer.emitTileSelection({ x: 4, y: 0 });
    const southCrossPayload = (config.client.intents.enqueueIntent as any).mock.calls.at(-1)?.[0]?.payload;
    expect(southCrossPayload).toEqual({ type: 'moveToTile', position: { x: 4, y: 0 } });
  });

  it('routes boundary transition through the continuous-overworld portal tile when clicked edge tile is blocked', () => {
    const map = buildDemoMap(5, 5);
    (map as any).gridType = 'square';
    map.tiles[0] = map.tiles[0].map((tile, index) => ({
      ...tile,
      walkable: index === 2,
      terrain: index === 2 ? 'portal' : 'wall',
    }));
    addPortal(map, {
      x: 2,
      y: 0,
      destMapId: 'north-map',
      destX: 2,
      destY: 4,
      destMapKind: 'overworld',
    });
    const north = buildDemoMap(5, 5);
    (north as any).mapKind = 'overworld';

    const gameState = createTestGameState({ map, initialPosition: { x: 2, y: 2 } });
    const currentMapId = gameState.getCurrentMapId();
    applyChunkWindowFromScenes(gameState, [
      {
        sceneId: 'current-scene',
        role: 'current',
        mapId: currentMapId,
        instanceId: 'test',
        originX: 0,
        originY: 0,
        entryX: 2,
        entryY: 2,
        width: map.width,
        height: map.height,
        map,
      },
      {
        sceneId: 'north-scene',
        role: 'adjacent',
        mapId: 'north-map',
        instanceId: 'test',
        direction: 'north',
        sourceMapId: currentMapId,
        sourcePortalX: 2,
        sourcePortalY: 0,
        originX: 0,
        originY: -north.height,
        entryX: 2,
        entryY: north.height - 1,
        width: north.width,
        height: north.height,
        map: north,
      },
    ], { minX: 0, minY: -north.height, maxX: 4, maxY: 4 });
    const renderer = new FakeRenderer();
    const hud = document.createElement('span');

    const events = new EventHub();
    const inputController = createInputControllerForTest(
      renderer as unknown as TileMapRenderer,
      gameState,
      events,
    );

    const config = createIntentControllerConfig({ getTickTarget: () => 91 });
    new IntentController(
      inputController,
      renderer as unknown as TileMapRenderer,
      gameState,
      events,
      config,
      hud
    );

    renderer.emitTileSelection({ x: 4, y: -1 });

    const movePayloads = (config.client.intents.enqueueIntent as any).mock.calls
      .map((call: any[]) => call[0].payload)
      .filter((payload: { type: string }) => payload.type === 'moveToTile');
    expect(movePayloads).toContainEqual({ type: 'moveToTile', position: { x: 2, y: 1 } });
    expect(movePayloads).toContainEqual({ type: 'moveToTile', position: { x: 2, y: 0 } });
    expect(movePayloads).toContainEqual({ type: 'moveToTile', position: { x: 2, y: -1 } });
    expect(movePayloads).toContainEqual({ type: 'moveToTile', position: { x: 4, y: -1 } });
    expect(gameState.getQueueFrontPosition()).toEqual({ x: 4, y: -1, rotation: 90 });
  });

  it('treats destMapKind-missing boundary portal as continuous when linked adjacent scene is overworld', () => {
    const map = buildDemoMap(5, 5);
    (map as any).mapKind = 'overworld';
    addPortal(map, {
      x: 2,
      y: 0,
      destMapId: 'north-map',
      destX: 2,
      destY: 4,
    });
    const adjacent = buildDemoMap(5, 5);
    (adjacent as any).mapKind = 'overworld';

    const gameState = createTestGameState({ map, initialPosition: { x: 2, y: 2 } });
    const currentMapId = gameState.getCurrentMapId();
    applyChunkWindowFromScenes(gameState, [
      {
        sceneId: 'current-scene',
        role: 'current',
        mapId: currentMapId,
        instanceId: 'test',
        originX: 0,
        originY: 0,
        entryX: 2,
        entryY: 2,
        width: map.width,
        height: map.height,
        map,
      },
      {
        sceneId: 'north-scene',
        role: 'adjacent',
        mapId: 'overworld_north',
        instanceId: 'test',
        direction: 'north',
        sourceMapId: currentMapId,
        sourcePortalX: 2,
        sourcePortalY: 0,
        originX: 0,
        originY: -adjacent.height,
        entryX: 2,
        entryY: adjacent.height - 1,
        width: adjacent.width,
        height: adjacent.height,
        map: adjacent,
      },
    ], { minX: 0, minY: -adjacent.height, maxX: 4, maxY: 4 });

    const renderer = new FakeRenderer();
    const hud = document.createElement('span');
    const events = new EventHub();
    const inputController = createInputControllerForTest(
      renderer as unknown as TileMapRenderer,
      gameState,
      events,
    );

    const config = createIntentControllerConfig();
    new IntentController(
      inputController,
      renderer as unknown as TileMapRenderer,
      gameState,
      events,
      config,
      hud
    );

    renderer.emitTileSelection({ x: 2, y: -2 });

    const payloads = (config.client.intents.enqueueIntent as any).mock.calls.map(
      (call: any[]) => call[0].payload
    );
    expect(payloads.some((payload: { type: string; position?: { x: number; y: number } }) => (
      payload.type === 'moveToTile'
      && payload.position?.x === 2
      && payload.position?.y === -1
    ))).toBe(true);
  });

  it('falls back to position-based scene context when strict instance match is stale', () => {
    const map = buildDemoMap(5, 5);
    (map as any).mapKind = 'overworld';
    const north = buildDemoMap(5, 5);
    (north as any).mapKind = 'overworld';
    addPortal(map, {
      x: 2,
      y: 0,
      destMapId: 'north-map',
      destX: 2,
      destY: 4,
      destMapKind: 'overworld',
    });

    const gameState = createTestGameState({ map, initialPosition: { x: 2, y: 0 } });
    applyChunkWindowFromScenes(gameState, [
      {
        sceneId: 'current-scene',
        role: 'current',
        mapId: gameState.getCurrentMapId(),
        instanceId: 'authoritative-instance',
        originX: 0,
        originY: 0,
        entryX: 2,
        entryY: 0,
        width: map.width,
        height: map.height,
        map,
      },
      {
        sceneId: 'north-scene',
        role: 'adjacent',
        mapId: 'north-map',
        instanceId: 'authoritative-instance',
        direction: 'north',
        sourceMapId: gameState.getCurrentMapId(),
        sourcePortalX: 2,
        sourcePortalY: 0,
        originX: 0,
        originY: -north.height,
        entryX: 2,
        entryY: north.height - 1,
        width: north.width,
        height: north.height,
        map: north,
      },
    ], { minX: 0, minY: -north.height, maxX: 4, maxY: 4 });

    const renderer = new FakeRenderer();
    const hud = document.createElement('span');
    const events = new EventHub();
    const inputController = createInputControllerForTest(
      renderer as unknown as TileMapRenderer,
      gameState,
      events,
    );
    const config = createIntentControllerConfig({
      instanceId: 'stale-instance',
      getTickTarget: () => 123,
    });

    new IntentController(
      inputController,
      renderer as unknown as TileMapRenderer,
      gameState,
      events,
      config,
      hud,
    );

    renderer.emitTileSelection({ x: 2, y: -1 });

    expect(gameState.getQueueFrontPosition()).toEqual({ x: 2, y: -1, rotation: 0 });
    expect(config.client.intents.enqueueIntent).toHaveBeenCalledWith(expect.objectContaining({
      payload: { type: 'moveToTile', position: { x: 2, y: -1 } },
      tickTarget: 123,
    }));
  });

  it('hex downward chain enqueues direct southward moves without turn intents', () => {
    const map = buildDemoMap();
    const gameState = createTestGameState({ map, initialPosition: { x: 3, y: 2 } });
    gameState.applyAuthoritativeState({ x: 3, y: 2 }, 0);

    const renderer = new FakeRenderer();
    const hud = document.createElement('span');
    const events = new EventHub();
    const inputController = createInputControllerForTest(
      renderer as unknown as TileMapRenderer,
      gameState,
      events
    );

    const config = createIntentControllerConfig();
    new IntentController(
      inputController,
      renderer as unknown as TileMapRenderer,
      gameState,
      events,
      config,
      hud
    );

    renderer.emitTileSelection({ x: 3, y: 3 });
    renderer.emitTileSelection({ x: 3, y: 4 });
    renderer.emitTileSelection({ x: 3, y: 5 });

    const payloads = (config.client.intents.enqueueIntent as any).mock.calls.map(
      (call: any[]) => call[0].payload
    );
    const types = payloads.map((payload: { type: string }) => payload.type);

    expect(types).toEqual(['moveToTile', 'moveToTile', 'moveToTile']);
    expect(gameState.getQueueCursor()).toEqual({ x: 3, y: 5 });
  });

  it('processes queued tiles sequentially and right-click only enqueues a turn', () => {
    const map = buildDemoMap();
    const gameState = createTestGameState({ map, initialPosition: { x: 2, y: 2 } });
    const renderer = new FakeRenderer();
    const hud = document.createElement('span');

    const events = new EventHub();
    const inputController = createInputControllerForTest(
      renderer as unknown as TileMapRenderer,
      gameState,
      events
    );
    const config = createIntentControllerConfig();
    new IntentController(
      inputController,
      renderer as unknown as TileMapRenderer,
      gameState,
      events,
      config,
      hud
    );

    renderer.emitTileSelection({ x: 3, y: 2 });
    renderer.emitTileSelection({ x: 4, y: 2 });

    expect(gameState.getQueueCursor()).toEqual({ x: 4, y: 2 });
    expect(config.client.intents.enqueueIntent).toHaveBeenCalledTimes(2);

    renderer.emitTileSelection({ x: 2, y: 2 }, { button: 2 });

    expect(gameState.getQueueCursor()).toEqual({ x: 4, y: 2 });
    expect(config.client.intents.clearIntentQueue).not.toHaveBeenCalled();
    expect(config.client.intents.enqueueIntent).toHaveBeenCalledTimes(3);
    expect(config.client.intents.enqueueIntent).toHaveBeenLastCalledWith(
      expect.objectContaining({
        payload: expect.objectContaining({ type: 'turn' }),
      })
    );
  });

  it('advances queued tile movement as authoritative positions arrive', () => {
    const map = buildDemoMap();
    const gameState = createTestGameState({ map, initialPosition: { x: 2, y: 2 } });
    const renderer = new FakeRenderer();
    const hud = document.createElement('span');

    const events = new EventHub();
    const inputController = createInputControllerForTest(
      renderer as unknown as TileMapRenderer,
      gameState,
      events
    );
    const config = createIntentControllerConfig();
    new IntentController(
      inputController,
      renderer as unknown as TileMapRenderer,
      gameState,
      events,
      config,
      hud
    );

    renderer.emitTileSelection({ x: 3, y: 3 });
    renderer.emitTileSelection({ x: 3, y: 4 });

    const initialMoveQueue = extractMovePositions(gameState.getPendingQueue());
    expect(initialMoveQueue.length).toBeGreaterThan(1);
    expect(initialMoveQueue[0]).not.toEqual({ x: 2, y: 2 });
    expect(gameState.getQueueCursor()).toEqual({ x: 3, y: 4 });
    expect(gameState.getCharacterPosition()).toEqual({ x: 2, y: 2 });

    let pendingMoveQueue = initialMoveQueue;
    while (pendingMoveQueue.length > 0) {
      const nextPosition = pendingMoveQueue[0];
      expect(nextPosition).toBeDefined();
      if (!nextPosition) {
        break;
      }

      gameState.applyAuthoritativeState(nextPosition, 0);
      expect(gameState.getCharacterPosition()).toEqual(nextPosition);

      const nextQueue = extractMovePositions(gameState.getPendingQueue());
      expect(nextQueue.length).toBeLessThan(pendingMoveQueue.length);
      pendingMoveQueue = nextQueue;
    }

    expect(extractMovePositions(gameState.getPendingQueue())).toHaveLength(0);
  });

  it('rejects blocked tiles when queueing intents', () => {
    const map = buildDemoMap();
    (map.tiles[0][0] as any).walkable = false;
    const gameState = createTestGameState({ map, initialPosition: { x: 2, y: 2 } });
    const renderer = new FakeRenderer();
    const hud = document.createElement('span');

    const events = new EventHub();
    const inputController = createInputControllerForTest(
      renderer as unknown as TileMapRenderer,
      gameState,
      events
    );

    const config = createIntentControllerConfig();
    new IntentController(
      inputController,
      renderer as unknown as TileMapRenderer,
      gameState,
      events,
      config,
      hud
    );

    renderer.emitTileSelection({ x: 0, y: 0 });

    expect(gameState.getQueueCursor()).toEqual({ x: 2, y: 2 });
    expect(config.client.intents.enqueueIntent).not.toHaveBeenCalled();
    expect(hud.textContent).toContain('Cannot move');
  });

  it('queues relative movement when clicking directional controls', () => {
    const map = buildDemoMap();
    const gameState = createTestGameState({ map, initialPosition: { x: 2, y: 2 } });
    const renderer = new FakeRenderer();
    const hud = document.createElement('span');

    const upButton = document.createElement('button');
    upButton.dataset.direction = 'up';

    const events = new EventHub();
    const inputController = createInputControllerForTest(
      renderer as unknown as TileMapRenderer,
      gameState,
      events,
      { directionalButtons: [upButton] }
    );

    const config = createIntentControllerConfig();
    new IntentController(
      inputController,
      renderer as unknown as TileMapRenderer,
      gameState,
      events,
      config,
      hud
    );

    upButton.click();

    expect(gameState.getQueueCursor()).toEqual({ x: 2, y: 1 });
    expect(config.client.intents.enqueueIntent).toHaveBeenCalledWith(expect.objectContaining({
      payload: { type: 'moveToTile', position: { x: 2, y: 1 } }
    }));

    expect(gameState.getCharacterPosition()).toEqual({ x: 2, y: 2 });
  });

  it('queues movement when pressing WASD keys', () => {
    const map = buildDemoMap();
    const gameState = createTestGameState({ map, initialPosition: { x: 3, y: 3 } });
    const renderer = new FakeRenderer();
    const hud = document.createElement('span');

    const events = new EventHub();
    const inputController = createInputControllerForTest(
      renderer as unknown as TileMapRenderer,
      gameState,
      events
    );

    const config = createIntentControllerConfig();
    new IntentController(
      inputController,
      renderer as unknown as TileMapRenderer,
      gameState,
      events,
      config,
      hud
    );

    const received: InputIntentDetail[] = [];
    const handler = (detail: InputIntentDetail): void => {
      received.push(detail);
    };

    events.on(INPUT_INTENT_EVENT, handler);

    invokeKeydown(inputController, 'w');
    invokeKeydown(inputController, 'w');

    expect(received[received.length - 1]).toEqual({ type: 'moveToTile', position: { x: 3, y: 1 } });

    invokeKeydown(inputController, 's');
    invokeKeydown(inputController, 's');

    expect(received[received.length - 1]).toEqual({ type: 'moveToTile', position: { x: 3, y: 3 } });

    events.off(INPUT_INTENT_EVENT, handler);
  });

  it('uses absolute map-space movement when pressing WASD on hex', () => {
    const map = buildDemoMap();
    const gameState = createTestGameState({ map, initialPosition: { x: 3, y: 3 } });
    const renderer = new FakeRenderer();
    const hud = document.createElement('span');

    const events = new EventHub();
    const inputController = createInputControllerForTest(
      renderer as unknown as TileMapRenderer,
      gameState,
      events
    );

    const config = createIntentControllerConfig();
    new IntentController(
      inputController,
      renderer as unknown as TileMapRenderer,
      gameState,
      events,
      config,
      hud
    );

    renderer.emitTileSelection({ x: 3, y: 2 });
    invokeKeydown(inputController, 'w');

    expect(gameState.getQueueFrontPosition()).toEqual({ x: 3, y: 1, rotation: 0 });
    expect(config.client.intents.enqueueIntent).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({
        payload: { type: 'moveToTile', position: { x: 3, y: 2 } }
      })
    );
    expect(config.client.intents.enqueueIntent).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({
        payload: { type: 'moveToTile', position: { x: 3, y: 1 } }
      })
    );
  });

  it('maps Q/E/A/D to absolute hex diagonals based on column parity', () => {
    const map = buildDemoMap();
    const gameState = createTestGameState({ map, initialPosition: { x: 2, y: 3 } });
    const renderer = new FakeRenderer();
    const events = new EventHub();
    const inputController = createInputControllerForTest(
      renderer as unknown as TileMapRenderer,
      gameState,
      events
    );
    inputController.setGrid(getGrid('hex'));

    const received: InputIntentDetail[] = [];
    const handler = (detail: InputIntentDetail): void => {
      received.push(detail);
    };

    events.on(INPUT_INTENT_EVENT, handler);

    invokeKeydown(inputController, 'q');
    invokeKeydown(inputController, 'e');
    invokeKeydown(inputController, 'a');
    invokeKeydown(inputController, 'd');

    expect(received).toEqual([
      { type: 'moveToTile', position: { x: 1, y: 2 } },
      { type: 'moveToTile', position: { x: 3, y: 2 } },
      { type: 'moveToTile', position: { x: 1, y: 3 } },
      { type: 'moveToTile', position: { x: 3, y: 3 } },
    ]);

    events.off(INPUT_INTENT_EVENT, handler);
  });

  it('restricts triangle vertical movement by triangle orientation and ignores Q/E', () => {
    const map = { ...buildDemoMap(), gridType: 'triangle' as const };
    const gameState = createTestGameState({ map, initialPosition: { x: 3, y: 3 } });
    const renderer = new FakeRenderer();
    const events = new EventHub();
    const inputController = createInputControllerForTest(
      renderer as unknown as TileMapRenderer,
      gameState,
      events
    );
    inputController.setGrid(getGrid('triangle'));

    const received: InputIntentDetail[] = [];
    const handler = (detail: InputIntentDetail): void => {
      received.push(detail);
    };

    events.on(INPUT_INTENT_EVENT, handler);

    expect(inputController.handleInput(new KeyboardEvent('keydown', { key: 'q' }))).toBe(false);
    expect(inputController.handleInput(new KeyboardEvent('keydown', { key: 'e' }))).toBe(false);

    expect(inputController.handleInput(new KeyboardEvent('keydown', { key: 'w' }))).toBe(false);
    invokeKeydown(inputController, 'a');
    invokeKeydown(inputController, 's');
    invokeKeydown(inputController, 'd');

    expect(received).toEqual([
      { type: 'moveToTile', position: { x: 2, y: 3 } },
      { type: 'moveToTile', position: { x: 3, y: 4 } },
      { type: 'moveToTile', position: { x: 4, y: 3 } },
    ]);

    received.length = 0;
    gameState.applyAuthoritativeState({ x: 2, y: 3 }, 0);

    invokeKeydown(inputController, 'w');
    expect(inputController.handleInput(new KeyboardEvent('keydown', { key: 's' }))).toBe(false);
    invokeKeydown(inputController, 'a');
    invokeKeydown(inputController, 'd');

    expect(received).toEqual([
      { type: 'moveToTile', position: { x: 2, y: 2 } },
      { type: 'moveToTile', position: { x: 1, y: 3 } },
      { type: 'moveToTile', position: { x: 3, y: 3 } },
    ]);

    events.off(INPUT_INTENT_EVENT, handler);
  });

  it('pauses on escape and resumes on button click', () => {
    const overlay = document.createElement('div');
    overlay.id = 'pause-overlay';
    overlay.hidden = true;
    const button = document.createElement('button');
    button.id = 'pause-unpause';
    document.body.append(overlay, button);

    const events = new EventHub();
    const controller = new PauseController({ overlay, toggleButton: button, eventHub: events });

    let lastPauseState: boolean | null = null;
    events.on(PAUSE_CHANGE_EVENT, (payload: PauseChangeDetail) => {
      lastPauseState = payload.paused;
    });

    controller.handleInput(new KeyboardEvent('keydown', { key: 'Escape' }));

    expect(controller.isPaused).toBe(true);
    expect(lastPauseState).toBe(true);
    expect(overlay.hidden).toBe(false);

    button.click();

    expect(controller.isPaused).toBe(false);
    expect(lastPauseState).toBe(false);
    expect(overlay.hidden).toBe(true);
  });
});
