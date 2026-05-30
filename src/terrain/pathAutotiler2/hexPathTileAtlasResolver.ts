// Auto-generated Hex Path Atlas Resolver table
export const HEX_ATLAS_CELL_SIZE = 120;

export interface HexPathTileRecipe {
  readonly archetype: number;
  readonly rotationSextants: number;
  readonly flipHorizontal: boolean;
  readonly flipVertical?: boolean;
}

const BASE_HEX_PATH_TILE_RECIPES: readonly HexPathTileRecipe[] = [
  /* mask  0 */ { archetype: 0, rotationSextants: 0, flipHorizontal: false },
  /* mask  1 */ { archetype: 1, rotationSextants: 0, flipHorizontal: false },
  /* mask  2 */ { archetype: 1, rotationSextants: 1, flipHorizontal: false },
  /* mask  3 */ { archetype: 2, rotationSextants: 0, flipHorizontal: false },
  /* mask  4 */ { archetype: 1, rotationSextants: 2, flipHorizontal: false },
  /* mask  5 */ { archetype: 3, rotationSextants: 0, flipHorizontal: false },
  /* mask  6 */ { archetype: 2, rotationSextants: 1, flipHorizontal: false },
  /* mask  7 */ { archetype: 4, rotationSextants: 0, flipHorizontal: false },
  /* mask  8 */ { archetype: 1, rotationSextants: 3, flipHorizontal: true },
  /* mask  9 */ { archetype: 5, rotationSextants: 0, flipHorizontal: false },
  /* mask 10 */ { archetype: 3, rotationSextants: 3, flipHorizontal: true },
  /* mask 11 */ { archetype: 6, rotationSextants: 0, flipHorizontal: false },
  /* mask 12 */ { archetype: 2, rotationSextants: 3, flipHorizontal: true },
  /* mask 13 */ { archetype: 6, rotationSextants: 3, flipHorizontal: true },
  /* mask 14 */ { archetype: 4, rotationSextants: 3, flipHorizontal: true },
  /* mask 15 */ { archetype: 7, rotationSextants: 0, flipHorizontal: false },
  /* mask 16 */ { archetype: 1, rotationSextants: 4, flipHorizontal: true },
  /* mask 17 */ { archetype: 3, rotationSextants: 0, flipHorizontal: true },
  /* mask 18 */ { archetype: 5, rotationSextants: 1, flipHorizontal: false },
  /* mask 19 */ { archetype: 6, rotationSextants: 1, flipHorizontal: true },
  /* mask 20 */ { archetype: 3, rotationSextants: 2, flipHorizontal: false },
  /* mask 21 */ { archetype: 8, rotationSextants: 0, flipHorizontal: false },
  /* mask 22 */ { archetype: 6, rotationSextants: 1, flipHorizontal: false },
  /* mask 23 */ { archetype: 9, rotationSextants: 0, flipHorizontal: false },
  /* mask 24 */ { archetype: 2, rotationSextants: 4, flipHorizontal: true },
  /* mask 25 */ { archetype: 6, rotationSextants: 3, flipHorizontal: false },
  /* mask 26 */ { archetype: 6, rotationSextants: 4, flipHorizontal: true },
  /* mask 27 */ { archetype: 10, rotationSextants: 0, flipHorizontal: false },
  /* mask 28 */ { archetype: 4, rotationSextants: 4, flipHorizontal: true },
  /* mask 29 */ { archetype: 9, rotationSextants: 4, flipHorizontal: true },
  /* mask 30 */ { archetype: 7, rotationSextants: 1, flipHorizontal: false },
  /* mask 31 */ { archetype: 11, rotationSextants: 0, flipHorizontal: false },
  /* mask 32 */ { archetype: 1, rotationSextants: 5, flipHorizontal: true },
  /* mask 33 */ { archetype: 2, rotationSextants: 0, flipHorizontal: true },
  /* mask 34 */ { archetype: 3, rotationSextants: 5, flipHorizontal: false },
  /* mask 35 */ { archetype: 4, rotationSextants: 1, flipHorizontal: true },
  /* mask 36 */ { archetype: 5, rotationSextants: 2, flipHorizontal: false },
  /* mask 37 */ { archetype: 6, rotationSextants: 5, flipHorizontal: false },
  /* mask 38 */ { archetype: 6, rotationSextants: 2, flipHorizontal: true },
  /* mask 39 */ { archetype: 7, rotationSextants: 5, flipHorizontal: false },
  /* mask 40 */ { archetype: 3, rotationSextants: 5, flipHorizontal: true },
  /* mask 41 */ { archetype: 6, rotationSextants: 0, flipHorizontal: true },
  /* mask 42 */ { archetype: 8, rotationSextants: 3, flipHorizontal: true },
  /* mask 43 */ { archetype: 9, rotationSextants: 1, flipHorizontal: true },
  /* mask 44 */ { archetype: 6, rotationSextants: 2, flipHorizontal: false },
  /* mask 45 */ { archetype: 10, rotationSextants: 3, flipHorizontal: true },
  /* mask 46 */ { archetype: 9, rotationSextants: 3, flipHorizontal: true },
  /* mask 47 */ { archetype: 11, rotationSextants: 3, flipHorizontal: true },
  /* mask 48 */ { archetype: 2, rotationSextants: 5, flipHorizontal: true },
  /* mask 49 */ { archetype: 4, rotationSextants: 0, flipHorizontal: true },
  /* mask 50 */ { archetype: 6, rotationSextants: 4, flipHorizontal: false },
  /* mask 51 */ { archetype: 7, rotationSextants: 4, flipHorizontal: false },
  /* mask 52 */ { archetype: 6, rotationSextants: 5, flipHorizontal: true },
  /* mask 53 */ { archetype: 9, rotationSextants: 0, flipHorizontal: true },
  /* mask 54 */ { archetype: 10, rotationSextants: 1, flipHorizontal: false },
  /* mask 55 */ { archetype: 11, rotationSextants: 4, flipHorizontal: false },
  /* mask 56 */ { archetype: 4, rotationSextants: 5, flipHorizontal: true },
  /* mask 57 */ { archetype: 7, rotationSextants: 3, flipHorizontal: false },
  /* mask 58 */ { archetype: 9, rotationSextants: 5, flipHorizontal: true },
  /* mask 59 */ { archetype: 11, rotationSextants: 3, flipHorizontal: false },
  /* mask 60 */ { archetype: 7, rotationSextants: 2, flipHorizontal: false },
  /* mask 61 */ { archetype: 11, rotationSextants: 2, flipHorizontal: false },
  /* mask 62 */ { archetype: 11, rotationSextants: 1, flipHorizontal: false },
  /* mask 63 */ { archetype: 12, rotationSextants: 0, flipHorizontal: false },
];

export const HEX_PATH_TILE_RECIPES: HexPathTileRecipe[] = BASE_HEX_PATH_TILE_RECIPES.map((recipe) => ({ ...recipe }));

export function getHexPathTileRecipe(mask: number): HexPathTileRecipe | null {
  if (!Number.isFinite(mask)) {
    return null;
  }
  return HEX_PATH_TILE_RECIPES[Math.trunc(mask)] ?? null;
}

export function rotateHexPathTileRecipe(mask: number, deltaSextants: number): HexPathTileRecipe | null {
  const current = getHexPathTileRecipe(mask);
  if (!current || !Number.isFinite(deltaSextants)) {
    return null;
  }
  const normalizedDelta = ((Math.trunc(deltaSextants) % 6) + 6) % 6;
  const next = {
    ...current,
    rotationSextants: (current.rotationSextants + normalizedDelta) % 6,
  };
  HEX_PATH_TILE_RECIPES[Math.trunc(mask)] = next;
  return next;
}

export function toggleHexPathTileRecipeHorizontalFlip(mask: number): HexPathTileRecipe | null {
  const current = getHexPathTileRecipe(mask);
  if (!current) {
    return null;
  }
  const next = {
    ...current,
    flipHorizontal: !current.flipHorizontal,
  };
  HEX_PATH_TILE_RECIPES[Math.trunc(mask)] = next;
  return next;
}
