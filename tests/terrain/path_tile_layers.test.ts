import { describe, expect, it } from 'vitest';

import { applyCanonicalPathTileEdit, canonicalizePathTileLayers } from '../../src/terrain/pathAutotiler/pathTileLayers';

describe('path tile layers', () => {
  it('keeps dirt and water cells at the same coordinate in separate layers', () => {
    const dirtCell = { mode: 'autotile' as const, surfaceTerrain: 'floor' as const };
    const waterCell = { mode: 'fixed' as const, variantId: 'square-brush-2', surfaceTerrain: 'floor' as const, flipHorizontal: false, flipVertical: false, rotationSteps: 0 };

    const layers = applyCanonicalPathTileEdit(
      3,
      3,
      applyCanonicalPathTileEdit(3, 3, [], {
        atlasId: 'dirt',
        tileOffset: 4,
        cell: dirtCell,
      }),
      {
        atlasId: 'water',
        tileOffset: 4,
        cell: waterCell,
      },
    );

    expect(layers).toHaveLength(2);
    expect(layers.find((layer) => layer.atlasId === 'dirt')?.data[4]).toEqual(dirtCell);
    expect(layers.find((layer) => layer.atlasId === 'water')?.data[4]).toEqual(waterCell);
  });

  it('erases only the targeted atlas layer at a coordinate', () => {
    const layersWithOverlap = applyCanonicalPathTileEdit(
      2,
      2,
      applyCanonicalPathTileEdit(2, 2, [], {
        atlasId: 'dirt',
        tileOffset: 0,
        cell: { mode: 'autotile', surfaceTerrain: 'floor' },
      }),
      {
        atlasId: 'water',
        tileOffset: 0,
        cell: { mode: 'fixed', variantId: 'square-brush-4', surfaceTerrain: 'floor', flipHorizontal: false, flipVertical: false, rotationSteps: 0 },
      },
    );

    const erased = applyCanonicalPathTileEdit(2, 2, layersWithOverlap, {
      atlasId: 'dirt',
      tileOffset: 0,
      cell: null,
    });

    expect(erased.find((layer) => layer.atlasId === 'dirt')).toBeUndefined();
    expect(erased.find((layer) => layer.atlasId === 'water')?.data[0]).toEqual({
      mode: 'fixed',
      variantId: 'square-brush-4',
      surfaceTerrain: 'floor',
      flipHorizontal: false,
      flipVertical: false,
      rotationSteps: 0,
    });
  });

  it('canonicalizes overlapping legacy layers without dropping either atlas', () => {
    const layers = canonicalizePathTileLayers(2, 1, [
      {
        layerId: 'path-dirt',
        atlasId: 'dirt',
        width: 2,
        height: 1,
        data: [{ mode: 'autotile' }, null],
      },
      {
        layerId: 'path-water',
        atlasId: 'water',
        width: 2,
        height: 1,
        data: [{ mode: 'fixed', variantId: 'square-brush-2' }, null],
      },
    ]);

    expect(layers).toHaveLength(2);
    expect(layers.find((layer) => layer.atlasId === 'dirt')?.data[0]).toEqual({
      mode: 'autotile',
    });
    expect(layers.find((layer) => layer.atlasId === 'water')?.data[0]).toEqual({
      mode: 'fixed',
      variantId: 'square-brush-2',
      flipHorizontal: false,
      flipVertical: false,
      rotationSteps: 0,
    });
  });

  it('drops fixed variants that are invalid for the current grid type', () => {
    const layers = canonicalizePathTileLayers(1, 1, [
      {
        layerId: 'path-dirt',
        atlasId: 'dirt',
        width: 1,
        height: 1,
        data: [{ mode: 'fixed', variantId: 'square-brush-2' }],
      },
    ], 'hex');

    expect(layers).toEqual([]);
  });
});
