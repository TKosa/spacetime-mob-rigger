export const FIXED_PATH_TILE_INDEX_BASE = 1000;

export function encodeFixedPathTileIndex(tileIndex: number): number {
  return FIXED_PATH_TILE_INDEX_BASE + tileIndex;
}

export function decodeFixedPathTileIndex(tileIndex: number): number | null {
  if (!Number.isFinite(tileIndex) || tileIndex < FIXED_PATH_TILE_INDEX_BASE) {
    return null;
  }
  return Math.trunc(tileIndex - FIXED_PATH_TILE_INDEX_BASE);
}

export function isFixedPathTileIndex(tileIndex: number): boolean {
  return decodeFixedPathTileIndex(tileIndex) !== null;
}
