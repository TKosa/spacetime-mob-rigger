import type { TilePosition } from '../gamestate/GameState';

type Brand<T, B extends string> = T & { readonly __brand: B };

export type WorldTilePosition = Brand<TilePosition, 'WorldTilePosition'>;
export type SceneLocalTilePosition = Brand<TilePosition, 'SceneLocalTilePosition'>;

export function asWorldTilePosition(position: TilePosition): WorldTilePosition {
  return position as WorldTilePosition;
}

export function asSceneLocalTilePosition(position: TilePosition): SceneLocalTilePosition {
  return position as SceneLocalTilePosition;
}

export function toTilePosition(position: WorldTilePosition | SceneLocalTilePosition | TilePosition): TilePosition {
  return { x: position.x, y: position.y };
}
