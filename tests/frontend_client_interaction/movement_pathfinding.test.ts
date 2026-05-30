import { describe, expect, it } from 'vitest';
import { getGrid } from '../../src/grid';
import { findMovePath, getEffectiveMoveDistance } from '../../src/controller/movementPathfinding';
import type { MapDefinition } from '../../src/model/gamestate/GameState';

function buildSquareMap(width = 8, height = 8): MapDefinition {
  return {
    width,
    height,
    mapKind: 'overworld',
    requireFacingForMove: false,
    tiles: Array.from({ length: height }, (_, y) =>
      Array.from({ length: width }, (_, x) => ({
        x,
        y,
        terrain: 'floor' as const,
        walkable: true,
      }))
    ),
    portals: [],
    spawnPoints: { default: { x: 0, y: 0 } },
    gridType: 'square',
  };
}

describe('findMovePath', () => {
  function expectLegalSegments(
    map: MapDefinition,
    path: Array<{ x: number; y: number }> | null,
    start: { x: number; y: number },
    moveDistance: number,
  ): void {
    expect(path).not.toBeNull();
    if (!path) {
      return;
    }
    const grid = getGrid(map.gridType);
    let cursor = start;
    for (const step of path) {
      expect(grid.distance(cursor.x, cursor.y, step.x, step.y)).toBeLessThanOrEqual(
        getEffectiveMoveDistance(map, cursor, moveDistance)
      );
      cursor = step;
    }
  }

  it('uses the largest legal steps toward the target', () => {
    const map = buildSquareMap();
    const grid = getGrid(map.gridType);

    const path = findMovePath(map, grid, { x: 1, y: 1 }, { x: 1, y: 5 }, 2);

    expect(path).toEqual([{ x: 1, y: 3 }, { x: 1, y: 5 }]);
  });

  it('routes around blocked tiles', () => {
    const map = buildSquareMap();
    const grid = getGrid(map.gridType);
    map.tiles[2][1] = { ...map.tiles[2][1], walkable: false };
    map.tiles[3][1] = { ...map.tiles[3][1], walkable: false };

    const path = findMovePath(map, grid, { x: 1, y: 1 }, { x: 1, y: 4 }, 1);

    expect(path).toEqual([
      { x: 0, y: 1 },
      { x: 0, y: 2 },
      { x: 0, y: 3 },
      { x: 0, y: 4 },
      { x: 1, y: 4 },
    ]);
  });

  it('returns null when the target is unreachable', () => {
    const map = buildSquareMap(5, 5);
    const grid = getGrid(map.gridType);
    map.tiles[1][2] = { ...map.tiles[1][2], walkable: false };
    map.tiles[2][1] = { ...map.tiles[2][1], walkable: false };
    map.tiles[2][3] = { ...map.tiles[2][3], walkable: false };
    map.tiles[3][2] = { ...map.tiles[3][2], walkable: false };

    const path = findMovePath(map, grid, { x: 2, y: 2 }, { x: 4, y: 4 }, 1);

    expect(path).toBeNull();
  });

  it('recomputes move distance when a planned turn starts on a path tile', () => {
    const map = buildSquareMap(8, 3);
    const grid = getGrid(map.gridType);
    map.tiles[1][2] = { ...map.tiles[1][2], terrain: 'path', walkable: true };

    const path = findMovePath(map, grid, { x: 1, y: 1 }, { x: 6, y: 1 }, 2);

    expect(path).toEqual([
      { x: 3, y: 1 },
      { x: 5, y: 1 },
      { x: 6, y: 1 },
    ]);
  });

  it('prefers a same-turn route that lands on a path tile', () => {
    const map = buildSquareMap(6, 5);
    const grid = getGrid(map.gridType);
    map.tiles[1][2] = { ...map.tiles[1][2], terrain: 'path', walkable: true };

    const path = findMovePath(map, grid, { x: 0, y: 2 }, { x: 5, y: 2 }, 2);

    expect(path).toEqual([
      { x: 2, y: 1 },
      { x: 5, y: 2 },
    ]);
  });

  it('does not use authored path-layer art as a movement boost', () => {
    const map = buildSquareMap(6, 3);
    const grid = getGrid(map.gridType);
    map.tiles[1][0] = { ...map.tiles[1][0], pathValue: 1, walkable: true };

    const start = { x: 0, y: 1 };
    const path = findMovePath(map, grid, start, { x: 2, y: 1 }, 1);

    expect(path).toEqual([
      { x: 1, y: 1 },
      { x: 2, y: 1 },
    ]);
    expectLegalSegments(map, path, start, 1);
  });
});
