import { TileMapRenderer as TileMapRenderer2D } from './TileMapRenderer2D';
import { TileMapRenderer as TileMapRenderer3D } from '../3d/TileMapRenderer3D';
import type { TileMapRendererOptions } from './types';

export type TileMapRenderer = TileMapRenderer2D | TileMapRenderer3D;

export async function createTileMapRenderer(
  mode: '2d' | '3d',
  options: TileMapRendererOptions,
): Promise<TileMapRenderer> {
  if (mode === '2d') {
    return TileMapRenderer2D.create(options);
  }
  return TileMapRenderer3D.create(options);
}

export * from './types';
export * from './constants';
