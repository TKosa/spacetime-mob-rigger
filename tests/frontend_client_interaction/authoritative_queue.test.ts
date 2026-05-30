import { describe, expect, it, vi } from 'vitest';
import { getGrid } from '../../src/grid';
import { AuthoritativeQueue } from '../../src/model/gamestate/AuthoritativeQueue';
import { buildDemoMap } from '../../src/model/gamestate/GameState';
import { calculateTargetAngleFromTileCenters } from '../../src/utils/rotation';

describe('AuthoritativeQueue', () => {
  it('simulates queue front from server queue intents', () => {
    const queue = new AuthoritativeQueue({ x: 2, y: 2 });
    queue.updateServerQueue([
      { type: 'moveToTile', position: { x: 3, y: 2 } },
      { type: 'turn', direction: 90, position: { x: 3, y: 2 } },
      { type: 'MoveToTile', position: { x: 4, y: 3 } },
    ]);

    expect(queue.getQueueFrontPosition()).toEqual({ x: 4, y: 3, rotation: 90 });
  });

  it('validates destination enqueue with rejection reasons', () => {
    const map = buildDemoMap(5, 5);
    const grid = getGrid(map.gridType);
    (map.tiles[1][1] as any).walkable = false;
    const queue = new AuthoritativeQueue({ x: 2, y: 2 });
    queue.setMoveDistance(1);

    const rejected = vi.fn<(reason: 'out-of-bounds' | 'not-walkable' | 'too-far') => void>();
    const distance = (x0: number, y0: number, x1: number, y1: number): number =>
      Math.abs(x0 - x1) + Math.abs(y0 - y1);
    const directionTo = (from: { x: number; y: number }, to: { x: number; y: number }): number =>
      grid.snapFacing(calculateTargetAngleFromTileCenters(grid, from, to));

    expect(
      queue.enqueueDestination(
        { x: -1, y: 2 },
        { map, direction: directionTo({ x: 2, y: 2 }, { x: -1, y: 2 }), distance, onRejected: rejected }
      )
    ).toBe(false);
    expect(rejected).toHaveBeenLastCalledWith('out-of-bounds');

    expect(
      queue.enqueueDestination(
        { x: 1, y: 1 },
        { map, direction: directionTo({ x: 2, y: 2 }, { x: 1, y: 1 }), distance, onRejected: rejected }
      )
    ).toBe(false);
    expect(rejected).toHaveBeenLastCalledWith('not-walkable');

    expect(
      queue.enqueueDestination(
        { x: 4, y: 2 },
        { map, direction: directionTo({ x: 2, y: 2 }, { x: 4, y: 2 }), distance, onRejected: rejected }
      )
    ).toBe(false);
    expect(rejected).toHaveBeenLastCalledWith('too-far');

    expect(
      queue.enqueueDestination(
        { x: 3, y: 2 },
        { map, direction: directionTo({ x: 2, y: 2 }, { x: 3, y: 2 }), distance, onRejected: rejected }
      )
    ).toBe(true);
    expect(queue.getQueueCursor()).toEqual({ x: 3, y: 2 });
    expect(queue.getQueueFrontPosition()).toEqual({ x: 3, y: 2, rotation: directionTo({ x: 2, y: 2 }, { x: 3, y: 2 }) });
  });

  it('ignores enqueueing a move to the current queue cursor tile', () => {
    const map = buildDemoMap(5, 5);
    const grid = getGrid(map.gridType);
    const queue = new AuthoritativeQueue({ x: 2, y: 2 });
    queue.setMoveDistance(1);

    const rejected = vi.fn<(reason: 'out-of-bounds' | 'not-walkable' | 'too-far') => void>();
    const distance = (x0: number, y0: number, x1: number, y1: number): number =>
      Math.abs(x0 - x1) + Math.abs(y0 - y1);

    expect(
      queue.enqueueDestination(
        { x: 3, y: 2 },
        { map, direction: grid.snapFacing(calculateTargetAngleFromTileCenters(grid, { x: 2, y: 2 }, { x: 3, y: 2 })), distance, onRejected: rejected }
      )
    ).toBe(true);

    expect(
      queue.enqueueDestination(
        { x: 3, y: 2 },
        { map, direction: grid.snapFacing(calculateTargetAngleFromTileCenters(grid, { x: 3, y: 2 }, { x: 3, y: 2 })), distance, onRejected: rejected }
      )
    ).toBe(false);

    expect(rejected).not.toHaveBeenCalled();
    expect(queue.getPendingQueue()).toEqual([{
      type: 'moveToTile',
      position: { x: 3, y: 2 },
      direction: grid.snapFacing(calculateTargetAngleFromTileCenters(grid, { x: 2, y: 2 }, { x: 3, y: 2 }))
    }]);
  });

  it('stores post-move facing for enqueued movement intents', () => {
    const map = buildDemoMap(5, 5);
    const grid = getGrid(map.gridType);
    const queue = new AuthoritativeQueue({ x: 2, y: 2 });
    queue.setMoveDistance(1);

    const rejected = vi.fn<(reason: 'out-of-bounds' | 'not-walkable' | 'too-far') => void>();
    const distance = (x0: number, y0: number, x1: number, y1: number): number =>
      grid.distance(x0, y0, x1, y1);

    expect(
      queue.enqueueDestination(
        { x: 2, y: 1 },
        {
          map,
          direction: grid.snapFacing(calculateTargetAngleFromTileCenters(grid, { x: 2, y: 2 }, { x: 2, y: 1 })),
          distance,
          onRejected: rejected
        }
      )
    ).toBe(true);
    expect(queue.getQueueFrontPosition()).toEqual({ x: 2, y: 1, rotation: 0 });

    expect(
      queue.enqueueDestination(
        { x: 3, y: 1 },
        {
          map,
          direction: grid.snapFacing(calculateTargetAngleFromTileCenters(grid, { x: 2, y: 1 }, { x: 3, y: 1 })),
          distance,
          onRejected: rejected
        }
      )
    ).toBe(true);
    expect(queue.getQueueFrontPosition()).toEqual({
      x: 3,
      y: 1,
      rotation: grid.snapFacing(calculateTargetAngleFromTileCenters(grid, { x: 2, y: 1 }, { x: 3, y: 1 }))
    });
  });

  it('accepts diagonal destination within move distance 1 on square maps', () => {
    const map = buildDemoMap(5, 5);
    map.gridType = 'square';
    const grid = getGrid(map.gridType);
    const queue = new AuthoritativeQueue({ x: 2, y: 2 });
    queue.setMoveDistance(1);

    const rejected = vi.fn<(reason: 'out-of-bounds' | 'not-walkable' | 'too-far') => void>();
    const accepted = queue.enqueueDestination(
      { x: 3, y: 1 },
      {
        map,
        direction: grid.snapFacing(calculateTargetAngleFromTileCenters(grid, { x: 2, y: 2 }, { x: 3, y: 1 })),
        distance: (x0, y0, x1, y1) => grid.distance(x0, y0, x1, y1),
        onRejected: rejected
      }
    );

    expect(accepted).toBe(true);
    expect(rejected).not.toHaveBeenCalled();
    expect(queue.getQueueCursor()).toEqual({ x: 3, y: 1 });
  });

  it('does not treat visual path layer values as movement distance boosts', () => {
    const map = buildDemoMap(5, 5);
    map.gridType = 'square';
    map.tiles[2][2] = { ...map.tiles[2][2], pathValue: 1 };
    const grid = getGrid(map.gridType);
    const queue = new AuthoritativeQueue({ x: 2, y: 2 });
    queue.setMoveDistance(1);

    const rejected = vi.fn<(reason: 'out-of-bounds' | 'not-walkable' | 'too-far') => void>();
    const accepted = queue.enqueueDestination(
      { x: 3, y: 4 },
      {
        map,
        direction: grid.snapFacing(calculateTargetAngleFromTileCenters(grid, { x: 2, y: 2 }, { x: 3, y: 4 })),
        distance: (x0, y0, x1, y1) => grid.distance(x0, y0, x1, y1),
        onRejected: rejected,
      },
    );

    expect(accepted).toBe(false);
    expect(rejected).toHaveBeenLastCalledWith('too-far');
  });

  it('recalculates queue front after authoritative commit', () => {
    const map = buildDemoMap(10, 8);
    const queue = new AuthoritativeQueue({ x: 1, y: 1 });
    queue.setGrid(getGrid(map.gridType));
    queue.updateServerQueue([{ type: 'moveToTile', position: { x: 3, y: 1 } }]);

    expect(queue.getQueueFrontPosition()).toEqual({ x: 3, y: 1, rotation: 120 });

    const result = queue.commitAuthoritativeState({ x: 4, y: 4 }, 270, map);
    expect(result.changed).toBe(true);
    expect(result.position).toEqual({ x: 4, y: 4 });
    expect(result.rotation).toBe(270);
    expect(queue.getQueueFrontPosition()).toEqual({ x: 3, y: 1, rotation: 0 });

    queue.clearPendingQueue();
    expect(queue.getQueueFrontPosition()).toEqual({ x: 4, y: 4, rotation: 270 });
  });

  it('derives facing from queued move source tiles even without stored direction', () => {
    const map = buildDemoMap(10, 8);
    const grid = getGrid(map.gridType);
    const queue = new AuthoritativeQueue({ x: 3, y: 3 });
    queue.setGrid(grid);

    queue.updateServerQueue([
      { type: 'moveToTile', position: { x: 2, y: 4 } },
      { type: 'moveToTile', position: { x: 1, y: 3 } },
    ]);

    expect(queue.getQueueFrontPosition()).toEqual({
      x: 1,
      y: 3,
      rotation: grid.snapFacing(calculateTargetAngleFromTileCenters(grid, { x: 2, y: 4 }, { x: 1, y: 3 })),
    });
  });

  it('converges optimistic local queue to authoritative queue by intentId while preserving prior order', () => {
    const queue = new AuthoritativeQueue({ x: 2, y: 2 });
    queue.enqueueDestination(
      { x: 3, y: 2 },
      {
        map: buildDemoMap(8, 8),
        direction: 90,
        distance: (x0, y0, x1, y1) => Math.abs(x0 - x1) + Math.abs(y0 - y1),
        onRejected: vi.fn(),
      },
      'intent-move',
      10,
    );
    queue.enqueueTurn(180, 'intent-turn', 11);

    queue.updateServerQueue([
      {
        intentId: 'intent-turn',
        type: 'turn',
        direction: 180,
        position: { x: 3, y: 2 },
        tickTarget: 11,
      },
      {
        intentId: 'intent-move',
        type: 'moveToTile',
        position: { x: 3, y: 2 },
        direction: 90,
        tickTarget: 10,
      },
    ]);

    expect(queue.getPendingQueue().map((intent) => intent.intentId)).toEqual(['intent-move', 'intent-turn']);
    expect(queue.getQueueFrontPosition()).toEqual({ x: 3, y: 2, rotation: 180 });
  });
});
