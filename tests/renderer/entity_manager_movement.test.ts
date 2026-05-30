import { afterEach, describe, expect, it, vi } from 'vitest';

import { buildDemoMap, GameState } from '../../src/model/gamestate/GameState';
import { ENTITY_TURN_DURATION_MS } from '../../src/renderer/tilemap/constants';
import { EntityManager } from '../../src/renderer/tilemap/EntityManager';

describe('EntityManager movement timing', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('uses the hardcoded turn length for tile travel', () => {
    const gameState = new GameState(buildDemoMap(), { x: 0, y: 0 }, 'test-map');
    const nowSpy = vi.spyOn(performance, 'now');

    gameState.updateRemotePlayers([
      {
        entityId: 'mob-1',
        playerId: 'p1',
        position: { x: 1, y: 0 },
        prevMapX: 0,
        prevMapY: 0,
        rotation: 0,
        displayName: 'Hero',
        entityType: 'player',
        color: '#3b82f6',
        accessoriesJson: '{}',
      } as any,
    ]);

    const manager = new EntityManager();
    const resolveWorldCenter = (position: { x: number; y: number }) => ({
      x: position.x * 10,
      y: position.y * 10,
    });

    nowSpy.mockReturnValue(1000);
    manager.updateActorVisuals(0.016, gameState, null, null, 0, 'Hero', resolveWorldCenter);

    const state = manager.getActorVisuals().get('mob-1');
    expect(state).toBeDefined();
    expect(state?.hopDurationMs).toBe(ENTITY_TURN_DURATION_MS);

    nowSpy.mockReturnValue(1000 + (ENTITY_TURN_DURATION_MS / 2));
    manager.updateActorVisuals(0.016, gameState, null, null, 0, 'Hero', resolveWorldCenter);

    const midState = manager.getActorVisuals().get('mob-1');
    expect(midState?.current.x).toBeCloseTo(0.5, 5);
    expect(midState?.currentCenter.x).toBeCloseTo(5, 5);
  });
});
