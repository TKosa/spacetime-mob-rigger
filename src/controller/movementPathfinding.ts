import type { GridGeometry } from '../grid';
import type { MapDefinition, TilePosition } from '../model/gamestate/GameState';

interface ReachableDestination {
  position: TilePosition;
  distance: number;
  pathValue: number;
  distanceToTarget: number;
  distanceToTargetEuclideanSq: number;
}

function makeKey(position: TilePosition): string {
  return `${position.x},${position.y}`;
}

function isWithinBounds(map: MapDefinition, position: TilePosition): boolean {
  return position.x >= 0 && position.y >= 0 && position.x < map.width && position.y < map.height;
}

function isWalkable(map: MapDefinition, position: TilePosition): boolean {
  return Boolean(map.tiles[position.y]?.[position.x]?.walkable);
}

function getPathValue(map: MapDefinition, position: TilePosition): number {
  const tile = map.tiles[position.y]?.[position.x];
  if (!tile) {
    return 0;
  }
  const pathLayerValue =
    typeof tile.pathValue === 'number' && Number.isFinite(tile.pathValue)
      ? Math.max(0, Math.floor(tile.pathValue))
      : 0;
  if (pathLayerValue > 0) {
    return pathLayerValue;
  }
  return tile.terrain === 'path' ? 1 : 0;
}

function isPathTile(map: MapDefinition, position: TilePosition): boolean {
  return map.tiles[position.y]?.[position.x]?.terrain === 'path';
}

function movementNeighbors(
  map: MapDefinition,
  grid: GridGeometry,
  position: TilePosition,
): TilePosition[] {
  if (map.gridType !== 'square') {
    return grid.neighbors(position.x, position.y);
  }
  return [
    { x: position.x, y: position.y - 1 },
    { x: position.x + 1, y: position.y - 1 },
    { x: position.x + 1, y: position.y },
    { x: position.x + 1, y: position.y + 1 },
    { x: position.x, y: position.y + 1 },
    { x: position.x - 1, y: position.y + 1 },
    { x: position.x - 1, y: position.y },
    { x: position.x - 1, y: position.y - 1 },
  ];
}

function canTraverseStep(
  map: MapDefinition,
  from: TilePosition,
  to: TilePosition,
): boolean {
  if (map.gridType !== 'square') {
    return true;
  }
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  if (Math.abs(dx) !== 1 || Math.abs(dy) !== 1) {
    return true;
  }
  const sideA = { x: from.x + dx, y: from.y };
  const sideB = { x: from.x, y: from.y + dy };
  return isWithinBounds(map, sideA)
    && isWithinBounds(map, sideB)
    && isWalkable(map, sideA)
    && isWalkable(map, sideB);
}

export function getEffectiveMoveDistance(
  map: MapDefinition,
  position: TilePosition,
  baseMoveDistance: number,
): number {
  const normalizedBase = Math.max(1, Math.floor(baseMoveDistance));
  return isPathTile(map, position) ? normalizedBase + 1 : normalizedBase;
}

function reachableDestinations(
  map: MapDefinition,
  grid: GridGeometry,
  start: TilePosition,
  moveDistance: number,
  target: TilePosition,
): ReachableDestination[] {
  const effectiveMoveDistance = getEffectiveMoveDistance(map, start, moveDistance);
  const queue: Array<{ position: TilePosition; distance: number }> = [{ position: start, distance: 0 }];
  const visited = new Set<string>([makeKey(start)]);
  const reachable: ReachableDestination[] = [];

  while (queue.length > 0) {
    const current = queue.shift()!;
    if (current.distance >= effectiveMoveDistance) {
      continue;
    }

    for (const neighbor of movementNeighbors(map, grid, current.position)) {
      const key = makeKey(neighbor);
      if (
        visited.has(key)
        || !isWithinBounds(map, neighbor)
        || !isWalkable(map, neighbor)
        || !canTraverseStep(map, current.position, neighbor)
      ) {
        continue;
      }

      visited.add(key);
      const nextDistance = current.distance + 1;
      const targetDx = neighbor.x - target.x;
      const targetDy = neighbor.y - target.y;
      queue.push({ position: neighbor, distance: nextDistance });
      reachable.push({
        position: neighbor,
        distance: nextDistance,
        pathValue: getPathValue(map, neighbor),
        distanceToTarget: grid.distance(neighbor.x, neighbor.y, target.x, target.y),
        distanceToTargetEuclideanSq: targetDx * targetDx + targetDy * targetDy,
      });
    }
  }

  reachable.sort((a, b) => (
    a.distanceToTarget - b.distanceToTarget
    || a.distanceToTargetEuclideanSq - b.distanceToTargetEuclideanSq
    || b.pathValue - a.pathValue
    || b.distance - a.distance
    || a.position.y - b.position.y
    || a.position.x - b.position.x
  ));
  return reachable;
}

export function findMovePath(
  map: MapDefinition,
  grid: GridGeometry,
  start: TilePosition,
  target: TilePosition,
  moveDistance: number,
  _startFacing?: number,
): TilePosition[] | null {
  if (!isWithinBounds(map, target) || !isWalkable(map, target)) {
    return null;
  }
  if (start.x === target.x && start.y === target.y) {
    return [];
  }

  const startKey = makeKey(start);
  const targetKey = makeKey(target);
  const frontier: TilePosition[] = [start];
  const cameFrom = new Map<string, string | null>([[startKey, null]]);
  const positions = new Map<string, TilePosition>([[startKey, start]]);

  while (frontier.length > 0) {
    const current = frontier.shift()!;
    const currentKey = makeKey(current);
    if (currentKey === targetKey) {
      break;
    }

    for (const next of reachableDestinations(map, grid, current, moveDistance, target)) {
      const nextKey = makeKey(next.position);
      if (cameFrom.has(nextKey)) {
        continue;
      }
      cameFrom.set(nextKey, currentKey);
      positions.set(nextKey, next.position);
      if (nextKey === targetKey) {
        frontier.length = 0;
        break;
      }
      frontier.push(next.position);
    }
  }

  if (!cameFrom.has(targetKey)) {
    return null;
  }

  const path: TilePosition[] = [];
  let cursor: string | null = targetKey;
  while (cursor && cursor !== startKey) {
    const position = positions.get(cursor);
    if (!position) {
      return null;
    }
    path.push(position);
    cursor = cameFrom.get(cursor) ?? null;
  }
  path.reverse();
  return path;
}

interface WorldPathContext {
  readonly gridType: MapDefinition['gridType'];
  readonly grid: GridGeometry;
  readonly isWithinBounds: (position: TilePosition) => boolean;
  readonly isWalkable: (position: TilePosition) => boolean;
  readonly isPathTile: (position: TilePosition) => boolean;
}

function movementNeighborsForGridType(
  gridType: MapDefinition['gridType'],
  grid: GridGeometry,
  position: TilePosition,
): TilePosition[] {
  if (gridType !== 'square') {
    return grid.neighbors(position.x, position.y);
  }
  return [
    { x: position.x, y: position.y - 1 },
    { x: position.x + 1, y: position.y - 1 },
    { x: position.x + 1, y: position.y },
    { x: position.x + 1, y: position.y + 1 },
    { x: position.x, y: position.y + 1 },
    { x: position.x - 1, y: position.y + 1 },
    { x: position.x - 1, y: position.y },
    { x: position.x - 1, y: position.y - 1 },
  ];
}

function canTraverseWorldStep(
  context: WorldPathContext,
  from: TilePosition,
  to: TilePosition,
): boolean {
  if (context.gridType !== 'square') {
    return true;
  }
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  if (Math.abs(dx) !== 1 || Math.abs(dy) !== 1) {
    return true;
  }
  const sideA = { x: from.x + dx, y: from.y };
  const sideB = { x: from.x, y: from.y + dy };
  return context.isWithinBounds(sideA)
    && context.isWithinBounds(sideB)
    && context.isWalkable(sideA)
    && context.isWalkable(sideB);
}

export function getEffectiveMoveDistanceOnWorld(
  context: Pick<WorldPathContext, 'isPathTile'>,
  position: TilePosition,
  baseMoveDistance: number,
): number {
  const normalizedBase = Math.max(1, Math.floor(baseMoveDistance));
  return context.isPathTile(position) ? normalizedBase + 1 : normalizedBase;
}

export function findMovePathOnWorld(
  context: WorldPathContext,
  start: TilePosition,
  target: TilePosition,
  moveDistance: number,
): TilePosition[] | null {
  if (!context.isWithinBounds(target) || !context.isWalkable(target)) {
    return null;
  }
  if (start.x === target.x && start.y === target.y) {
    return [];
  }

  const startKey = makeKey(start);
  const targetKey = makeKey(target);
  const frontier: TilePosition[] = [start];
  const cameFrom = new Map<string, string | null>([[startKey, null]]);
  const positions = new Map<string, TilePosition>([[startKey, start]]);

  const reachableDestinationsOnWorld = (
    node: TilePosition,
  ): ReachableDestination[] => {
    const effectiveMoveDistance = getEffectiveMoveDistanceOnWorld(context, node, moveDistance);
    const queue: Array<{ position: TilePosition; distance: number }> = [{ position: node, distance: 0 }];
    const visited = new Set<string>([makeKey(node)]);
    const reachable: ReachableDestination[] = [];
    while (queue.length > 0) {
      const current = queue.shift()!;
      if (current.distance >= effectiveMoveDistance) {
        continue;
      }
      for (const neighbor of movementNeighborsForGridType(context.gridType, context.grid, current.position)) {
        const key = makeKey(neighbor);
        if (
          visited.has(key)
          || !context.isWithinBounds(neighbor)
          || !context.isWalkable(neighbor)
          || !canTraverseWorldStep(context, current.position, neighbor)
        ) {
          continue;
        }
        visited.add(key);
        const nextDistance = current.distance + 1;
        const targetDx = neighbor.x - target.x;
        const targetDy = neighbor.y - target.y;
        queue.push({ position: neighbor, distance: nextDistance });
        reachable.push({
          position: neighbor,
          distance: nextDistance,
          pathValue: context.isPathTile(neighbor) ? 1 : 0,
          distanceToTarget: context.grid.distance(neighbor.x, neighbor.y, target.x, target.y),
          distanceToTargetEuclideanSq: targetDx * targetDx + targetDy * targetDy,
        });
      }
    }
    reachable.sort((a, b) => (
      a.distanceToTarget - b.distanceToTarget
      || a.distanceToTargetEuclideanSq - b.distanceToTargetEuclideanSq
      || b.pathValue - a.pathValue
      || b.distance - a.distance
      || a.position.y - b.position.y
      || a.position.x - b.position.x
    ));
    return reachable;
  };

  while (frontier.length > 0) {
    const current = frontier.shift()!;
    const currentKey = makeKey(current);
    if (currentKey === targetKey) {
      break;
    }
    for (const next of reachableDestinationsOnWorld(current)) {
      const nextKey = makeKey(next.position);
      if (cameFrom.has(nextKey)) {
        continue;
      }
      cameFrom.set(nextKey, currentKey);
      positions.set(nextKey, next.position);
      if (nextKey === targetKey) {
        frontier.length = 0;
        break;
      }
      frontier.push(next.position);
    }
  }

  if (!cameFrom.has(targetKey)) {
    return null;
  }
  const path: TilePosition[] = [];
  let cursor: string | null = targetKey;
  while (cursor && cursor !== startKey) {
    const position = positions.get(cursor);
    if (!position) {
      return null;
    }
    path.push(position);
    cursor = cameFrom.get(cursor) ?? null;
  }
  path.reverse();
  return path;
}
