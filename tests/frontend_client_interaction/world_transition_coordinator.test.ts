import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { WorldTransitionCoordinator } from '../../src/app/lifecycle/WorldTransitionCoordinator';
import type { GameState } from '../../src/model/gamestate/GameState';
import { buildDemoMap } from '../../src/model/gamestate/GameState';
import type { PlayerSnapshot } from '../../src/spacetime/SpaceTimeClient';

type MockGameStateConfig = {
  mapKind?: string;
  currentMapId?: string;
  isTransitioning?: boolean;
};

function makePlayerSnapshot(overrides?: Partial<PlayerSnapshot>): PlayerSnapshot {
  return {
    playerId: 'p1',
    currentMapId: 'map_a',
    currentInstanceId: 'instance_a',
    mapX: 1,
    mapY: 1,
    rotation: 0,
    hp: 100,
    maxHp: 100,
    mana: 100,
    maxMana: 100,
    stamina: 100,
    maxStamina: 100,
    moveDistance: 1,
    viewRadius: 5,
    inventoryCapacity: 10,
    storageCapacity: 10,
    queue: [],
    displayName: 'player',
    ...overrides,
  } as PlayerSnapshot;
}

function makeMockGameState(config: MockGameStateConfig = {}): GameState {
  const mapKind = config.mapKind ?? 'overworld';
  const currentMapId = config.currentMapId ?? 'map_a';
  const map = { ...buildDemoMap(10, 10), mapKind };
  const isTransitioning = config.isTransitioning ?? false;
  return {
    getMap: () => map,
    getCurrentMapId: () => currentMapId,
    getIsTransitioning: () => isTransitioning,
  } as unknown as GameState;
}

describe('WorldTransitionCoordinator', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('runs map fade transition immediately outside overworld', async () => {
    const gameState = makeMockGameState({ mapKind: 'town' });
    const performMapFadeTransition = vi.fn(async () => undefined);
    const coordinator = new WorldTransitionCoordinator({
      gameState,
      runtimeConfig: { instanceId: 'instance_a' },
      getLatestSnapshot: () => null,
      tryAdoptStreamedOverworldMap: () => false,
      performMapFadeTransition,
    });

    await coordinator.syncToAuthoritativeMap(makePlayerSnapshot({ currentMapId: 'dungeon_1' }));
    expect(performMapFadeTransition).toHaveBeenCalledOnce();
    expect(coordinator.getState()).toBe('steady');
  });

  it('short-circuits sync when streamed overworld adoption succeeds', async () => {
    const gameState = makeMockGameState({ mapKind: 'overworld' });
    const performInstanceMapResync = vi.fn(async () => undefined);
    const tryAdoptStreamedOverworldMap = vi.fn(() => true);
    const coordinator = new WorldTransitionCoordinator({
      gameState,
      runtimeConfig: { instanceId: 'instance_a' },
      getLatestSnapshot: () => makePlayerSnapshot(),
      tryAdoptStreamedOverworldMap,
      performMapFadeTransition: performInstanceMapResync,
    });

    await coordinator.syncToAuthoritativeMap(makePlayerSnapshot());
    expect(tryAdoptStreamedOverworldMap).toHaveBeenCalledOnce();
    expect(performInstanceMapResync).not.toHaveBeenCalled();
    expect(coordinator.getState()).toBe('steady');
  });

  it('runs map fade transition when adoption fails outside overworld', async () => {
    const gameState = makeMockGameState({ mapKind: 'dungeon' });
    const performMapFadeTransition = vi.fn(async () => undefined);
    const coordinator = new WorldTransitionCoordinator({
      gameState,
      runtimeConfig: { instanceId: 'instance_a' },
      getLatestSnapshot: () => makePlayerSnapshot(),
      tryAdoptStreamedOverworldMap: () => false,
      performMapFadeTransition,
    });

    await coordinator.syncToAuthoritativeMap(makePlayerSnapshot());
    expect(performMapFadeTransition).toHaveBeenCalledOnce();
    expect(coordinator.getState()).toBe('steady');
  });

  it('defers overworld sync once and remains steady without map fade fallback', async () => {
    const gameState = makeMockGameState({ mapKind: 'overworld', currentMapId: 'map_b' });
    const tryAdoptStreamedOverworldMap = vi.fn().mockReturnValue(false);
    const performMapFadeTransition = vi.fn(async () => undefined);
    const coordinator = new WorldTransitionCoordinator({
      gameState,
      runtimeConfig: { instanceId: 'instance_a' },
      getLatestSnapshot: () => makePlayerSnapshot(),
      tryAdoptStreamedOverworldMap,
      performMapFadeTransition,
    });

    await coordinator.syncToAuthoritativeMap(makePlayerSnapshot());
    expect(tryAdoptStreamedOverworldMap).toHaveBeenCalledTimes(1);
    expect(performMapFadeTransition).not.toHaveBeenCalled();

    await vi.advanceTimersByTimeAsync(260);
    expect(tryAdoptStreamedOverworldMap).toHaveBeenCalledTimes(1);
    expect(performMapFadeTransition).not.toHaveBeenCalled();
    expect(coordinator.getState()).toBe('steady');
  });

  it('attempts streamed adoption on map scene updates while out of sync', () => {
    const gameState = makeMockGameState({ mapKind: 'overworld', currentMapId: 'map_local' });
    const tryAdoptStreamedOverworldMap = vi.fn(() => true);
    const coordinator = new WorldTransitionCoordinator({
      gameState,
      runtimeConfig: { instanceId: 'instance_a' },
      getLatestSnapshot: () => makePlayerSnapshot({ currentMapId: 'map_remote' }),
      tryAdoptStreamedOverworldMap,
      performMapFadeTransition: vi.fn(async () => undefined),
    });

    coordinator.onChunkWindowUpdated();
    expect(tryAdoptStreamedOverworldMap).toHaveBeenCalledOnce();
    expect(coordinator.getState()).toBe('steady');
  });

  it('keeps steady state when scene update adoption fails', () => {
    const gameState = makeMockGameState({ mapKind: 'overworld', currentMapId: 'map_local' });
    const tryAdoptStreamedOverworldMap = vi.fn(() => false);
    const coordinator = new WorldTransitionCoordinator({
      gameState,
      runtimeConfig: { instanceId: 'instance_a' },
      getLatestSnapshot: () => makePlayerSnapshot({ currentMapId: 'map_remote' }),
      tryAdoptStreamedOverworldMap,
      performMapFadeTransition: vi.fn(async () => undefined),
    });

    coordinator.onChunkWindowUpdated();
    expect(tryAdoptStreamedOverworldMap).toHaveBeenCalledOnce();
    expect(coordinator.getState()).toBe('steady');
  });

  it('ignores map scene updates while map fade resync is in flight', async () => {
    let resolveFade: (() => void) | null = null;
    const fadeGate = new Promise<void>((resolve) => {
      resolveFade = resolve;
    });
    const gameState = makeMockGameState({ mapKind: 'dungeon', currentMapId: 'map_local' });
    const tryAdoptStreamedOverworldMap = vi.fn(() => false);
    const coordinator = new WorldTransitionCoordinator({
      gameState,
      runtimeConfig: { instanceId: 'instance_a' },
      getLatestSnapshot: () => makePlayerSnapshot({ currentMapId: 'map_remote' }),
      tryAdoptStreamedOverworldMap,
      performMapFadeTransition: vi.fn(async () => fadeGate),
    });

    const syncPromise = coordinator.syncToAuthoritativeMap(makePlayerSnapshot({ currentMapId: 'map_remote' }));
    coordinator.onChunkWindowUpdated();
    expect(tryAdoptStreamedOverworldMap).toHaveBeenCalledTimes(1);

    resolveFade?.();
    await syncPromise;
    expect(coordinator.getState()).toBe('steady');
  });
});
