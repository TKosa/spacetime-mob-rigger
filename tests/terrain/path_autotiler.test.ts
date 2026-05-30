import { describe, expect, it } from 'vitest';

import { pathAutotiler } from '../../src/terrain/pathAutotiler/activePathAutotiler';
import { pathAutotiler as pathAutotiler2 } from '../../src/terrain/pathAutotiler2/activePathAutotiler';
import { decodeFixedPathVariantId, encodeFixedPathVariantId } from '../../src/terrain/pathAutotiler/pathManualVariant';
import {
  canonicalizePathTileLayers,
} from '../../src/terrain/pathAutotiler2/pathTileLayers';
import {
  decodeFixedPathVariantId as decodeFixedPathVariantId2,
  encodeFixedPathVariantId as encodeFixedPathVariantId2,
} from '../../src/terrain/pathAutotiler2/pathManualVariant';
import { recommendPathTileForNeighborStatus } from '../../src/terrain/pathAutotiler/recommendPathTile';
import {
  CLIFF_ATLAS_COLUMNS,
  CLIFF_ATLAS_ROWS,
  CLIFF_EDGE_EXTENSION_TILE_OFFSET,
  CLIFF_INNER_CORNER_TILE_OFFSET,
  CLIFF_T_JUNCTION_TILE_OFFSET,
  getPathTileAtlasDefinition,
  getPathTileBrushCount,
  getPathTileQuarterAtlasDefinition,
} from '../../src/terrain/pathTileRegistry';
import type { MapDefinition } from '../../src/model/gamestate/types';

function createHexMap(): MapDefinition {
  return {
    width: 4,
    height: 4,
    gridType: 'hex',
    tiles: Array.from({ length: 4 }, (_, y) => (
      Array.from({ length: 4 }, (_, x) => ({
        x,
        y,
        terrain: 'floor' as const,
        walkable: true,
        pathValue: 0,
      }))
    )),
    portals: [],
    objects: [],
    spawnPoints: {},
    pathLayer: new Array(16).fill(0),
    pathLayers: [
      {
        layerId: 'path-dirt',
        atlasId: 'dirt',
        width: 4,
        height: 4,
        data: [
          null, null, null, null,
          null, null, { mode: 'autotile' }, null,
          null, { mode: 'autotile' }, null, null,
          null, null, null, null,
        ],
      },
    ],
  };
}

function createTriangleMap(): MapDefinition {
  return {
    width: 5,
    height: 3,
    gridType: 'triangle',
    tiles: Array.from({ length: 3 }, (_, y) => (
      Array.from({ length: 5 }, (_, x) => ({
        x,
        y,
        terrain: 'floor' as const,
        walkable: true,
        pathValue: 0,
      }))
    )),
    portals: [],
    objects: [],
    spawnPoints: {},
    pathLayer: new Array(15).fill(0),
    pathLayers: [
      {
        layerId: 'path-dirt',
        atlasId: 'dirt',
        width: 5,
        height: 3,
        data: [
          null, null, null, null, null,
          { mode: 'autotile' }, null, { mode: 'autotile' }, null, null,
          null, null, null, null, null,
        ],
      },
    ],
  };
}

function createSquareLineMap(intermediateCell: { mode: 'autotile' } | { mode: 'fixed'; variantId: string } | null = { mode: 'autotile' }): MapDefinition {
  return {
    width: 4,
    height: 1,
    gridType: 'square',
    tiles: Array.from({ length: 1 }, (_, y) => (
      Array.from({ length: 4 }, (_, x) => ({
        x,
        y,
        terrain: 'floor' as const,
        walkable: true,
        pathValue: 0,
      }))
    )),
    portals: [],
    objects: [],
    spawnPoints: {},
    pathLayer: new Array(4).fill(0),
    pathLayers: [
      {
        layerId: 'path-dirt',
        atlasId: 'dirt',
        width: 4,
        height: 1,
        data: [
          { mode: 'autotile' },
          intermediateCell === null
            ? null
            : intermediateCell,
          { mode: 'autotile' },
          null,
        ],
      },
    ],
  };
}

function createSquareCliffMap(width = 3, height = 3): MapDefinition {
  return {
    width,
    height,
    gridType: 'square',
    tiles: Array.from({ length: height }, (_, y) => (
      Array.from({ length: width }, (_, x) => ({
        x,
        y,
        terrain: 'grass' as const,
        walkable: true,
        pathValue: 0,
      }))
    )),
    portals: [],
    objects: [],
    spawnPoints: {},
    pathLayer: new Array(width * height).fill(0),
    pathLayers: [
      {
        layerId: 'path-cliff',
        atlasId: 'cliff',
        width,
        height,
        data: new Array(width * height).fill(null).map(() => ({ mode: 'autotile' as const })),
      },
    ],
  };
}

function createIsolatedSquareCliffMap(): MapDefinition {
  const map = createSquareCliffMap();
  map.pathLayers![0]!.data = [
    null, null, null,
    null, { mode: 'autotile' }, null,
    null, null, null,
  ];
  return map;
}

function createVerticalPairSquareCliffMap(): MapDefinition {
  const map = createSquareCliffMap();
  map.pathLayers![0]!.data = [
    null, null, null,
    null, { mode: 'autotile' }, null,
    null, { mode: 'autotile' }, null,
  ];
  return map;
}

function createVerticalTripleSquareCliffMap(): MapDefinition {
  const map = createSquareCliffMap(3, 5);
  map.pathLayers![0]!.data = [
    null, null, null,
    null, { mode: 'autotile' }, null,
    null, { mode: 'autotile' }, null,
    null, { mode: 'autotile' }, null,
    null, null, null,
  ];
  return map;
}

function createCrossSquareCliffMap(): MapDefinition {
  const map = createSquareCliffMap();
  map.pathLayers![0]!.data = [
    null, { mode: 'autotile' }, null,
    { mode: 'autotile' }, { mode: 'autotile' }, { mode: 'autotile' },
    null, { mode: 'autotile' }, null,
  ];
  return map;
}

function createLeftTJunctionSquareCliffMap(): MapDefinition {
  const map = createSquareCliffMap(4, 3);
  map.pathLayers![0]!.data = [
    null, { mode: 'autotile' }, { mode: 'autotile' }, { mode: 'autotile' },
    { mode: 'autotile' }, { mode: 'autotile' }, { mode: 'autotile' }, { mode: 'autotile' },
    null, { mode: 'autotile' }, { mode: 'autotile' }, { mode: 'autotile' },
  ];
  return map;
}

function createCrossSquareIndoorWallMap(): MapDefinition {
  const map = createCrossSquareCliffMap();
  map.pathLayers![0] = {
    layerId: 'path-indoor-wall',
    atlasId: 'indoor_wall',
    width: 3,
    height: 3,
    data: map.pathLayers![0]!.data,
  };
  return map;
}

describe('path autotiler dense corner handling', () => {
  it('activates the intersection autotiler strategy', () => {
    expect(pathAutotiler.id).toBe('profile-aware-v2');
  });

  it('uses the left-side dense corner cutout for 011-111-011', () => {
    const recommendation = recommendPathTileForNeighborStatus({
      north: true,
      east: true,
      south: true,
      west: true,
      northWest: false,
      northEast: true,
      southEast: true,
      southWest: false,
    });

    expect(recommendation).toEqual({
      tileIndex: 9,
      flipHorizontal: false,
      flipVertical: false,
      rotationSteps: 9,
    });
  });

  it('keeps the mirrored dense corner recommendation in sync', () => {
    const recommendation = recommendPathTileForNeighborStatus({
      north: true,
      east: true,
      south: true,
      west: true,
      northWest: true,
      northEast: false,
      southEast: false,
      southWest: true,
    });

    expect(recommendation).toEqual({
      tileIndex: 9,
      flipHorizontal: false,
      flipVertical: false,
      rotationSteps: 3,
    });
  });

  it('uses the dirt preview atlas for brush selection', () => {
    expect(getPathTileAtlasDefinition('dirt')).toEqual({
      id: 'dirt',
      label: 'Dirt Paths',
      source: 'image',
      imagePath: '/visual-assets/paths/dirt_paths_preview.png',
      tileSize: 64,
      columns: 4,
      rows: 4,
      autotileProfile: 'square-path-v1',
    });
  });

  it('uses the dirt quarter atlas for rendering', () => {
    expect(getPathTileQuarterAtlasDefinition('dirt')).toEqual({
      id: 'dirt',
      label: 'Dirt Paths',
      source: 'image',
      imagePath: '/visual-assets/paths/dirt_paths_2.png',
      tileSize: 64,
      columns: 5,
      rows: 1,
      autotileProfile: 'square-path-v1',
    });
  });

  it('uses the water quarter atlas for rendering', () => {
    expect(getPathTileQuarterAtlasDefinition('water')).toEqual({
      id: 'water',
      label: 'Water',
      source: 'image',
      imagePath: '/visual-assets/paths/water_paths_2.png',
      tileSize: 64,
      columns: 5,
      rows: 1,
      autotileProfile: 'square-path-v1',
    });
  });

  it('uses the water preview atlas for brush selection', () => {
    expect(getPathTileAtlasDefinition('water')).toEqual({
      id: 'water',
      label: 'Water',
      source: 'image',
      imagePath: '/visual-assets/paths/water_paths_preview.png',
      tileSize: 64,
      columns: 4,
      rows: 4,
      autotileProfile: 'square-path-v1',
    });
  });

  it('uses a 3x3 image atlas for square cliff brush selection and rendering', () => {
    const expectedAtlas = {
      id: 'cliff',
      label: 'Cliffs',
      source: 'image',
      imagePath: '/visual-assets/paths/cliff_autotile.png',
      tileSize: 256,
      columns: CLIFF_ATLAS_COLUMNS,
      rows: CLIFF_ATLAS_ROWS,
      autotileProfile: 'square-cliff-3x3-v1',
    };

    expect(getPathTileAtlasDefinition('cliff')).toEqual(expectedAtlas);
    expect(getPathTileQuarterAtlasDefinition('cliff')).toEqual(expectedAtlas);
    expect(getPathTileBrushCount('cliff')).toBe(CLIFF_ATLAS_COLUMNS * CLIFF_ATLAS_ROWS);
  });

  it('uses a square-only manual image atlas for indoor walls', () => {
    const expectedAtlas = {
      id: 'indoor_wall',
      label: 'Indoor Walls',
      source: 'image',
      imagePath: '/visual-assets/paths/indoor_wall_autotile.png',
      tileSize: 256,
      columns: 3,
      rows: 2,
      autotileProfile: 'manual-image-v1',
    };

    expect(getPathTileAtlasDefinition('indoor_wall')).toEqual(expectedAtlas);
    expect(getPathTileQuarterAtlasDefinition('indoor_wall')).toEqual(expectedAtlas);
    expect(getPathTileAtlasDefinition('indoor_wall', 'hex')).toBeNull();
    expect(getPathTileQuarterAtlasDefinition('indoor_wall', 'triangle')).toBeNull();
    expect(getPathTileBrushCount('indoor_wall', 'hex')).toBe(0);
  });

  it('resolves hex atlases separately from square atlases', () => {
    expect(getPathTileAtlasDefinition('dirt', 'hex')).toEqual({
      id: 'dirt',
      label: 'Dirt Paths',
      source: 'procedural',
      tileSize: 64,
      columns: 8,
      rows: 8,
      drawScale: 2,
      autotileProfile: 'hex-path-v1',
    });
    expect(getPathTileQuarterAtlasDefinition('water', 'hex')).toEqual({
      id: 'water',
      label: 'Water',
      source: 'procedural',
      tileSize: 128,
      columns: 8,
      rows: 8,
      drawScale: 2,
      autotileProfile: 'hex-path-v1',
    });
  });

  it('builds a six-direction mask for hex autotiling', () => {
    const recommendation = pathAutotiler.recommendAt(createHexMap(), 'dirt', 1, 1);
    expect(recommendation).toEqual({
      tileIndex: 10,
      flipHorizontal: false,
      flipVertical: false,
      rotationSteps: 0,
    });
  });

  it('encodes fixed path variants as stable profile-specific ids', () => {
    expect(encodeFixedPathVariantId('square', 9)).toBe('square-brush-9');
    expect(decodeFixedPathVariantId('square', 'square-brush-9')).toEqual({
      profile: 'square',
      brushIndex: 9,
      variantId: 'square-brush-9',
    });
    expect(decodeFixedPathVariantId('square', 'hex-brush-9')).toBeNull();
  });

  it('keeps image-atlas cliff fixed variants across canonicalization', () => {
    const generatedCrossIndex = CLIFF_INNER_CORNER_TILE_OFFSET + 15;
    const cliffBrushCount = getPathTileBrushCount('cliff', 'square');
    expect(encodeFixedPathVariantId2('square', generatedCrossIndex)).toBeNull();
    expect(encodeFixedPathVariantId2('square', generatedCrossIndex, cliffBrushCount)).toBe(`square-brush-${generatedCrossIndex}`);
    expect(decodeFixedPathVariantId2('square', `square-brush-${generatedCrossIndex}`, cliffBrushCount)).toEqual({
      profile: 'square',
      brushIndex: generatedCrossIndex,
      variantId: `square-brush-${generatedCrossIndex}`,
    });

    const layers = canonicalizePathTileLayers(1, 1, [{
      layerId: 'path-cliff',
      atlasId: 'cliff',
      data: [{
        mode: 'fixed',
        variantId: `square-brush-${generatedCrossIndex}`,
        flipHorizontal: true,
        flipVertical: true,
        rotationSteps: 3,
      }],
    }], 'square');

    expect(layers).toEqual([{
      layerId: 'path-cliff',
      atlasId: 'cliff',
      width: 1,
      height: 1,
      data: [{
        mode: 'fixed',
        variantId: `square-brush-${generatedCrossIndex}`,
        surfaceTerrain: undefined,
        flipHorizontal: true,
        flipVertical: true,
        rotationSteps: 3,
      }],
    }]);
  });

  it('does not include triangle cells two columns away in neighbor patches', () => {
    const retilePatch = pathAutotiler.buildNeighborRetilePatch(
      createTriangleMap(),
      'dirt',
      2,
      1,
      { mode: 'autotile' },
    );

    expect(retilePatch.some((entry) => Math.abs(entry.x - 2) > 1)).toBe(false);
  });

  it('treats frozen manual tiles as occupied when recommending square autotile neighbors', () => {
    const isolatedRecommendation = pathAutotiler.recommendAt(createSquareLineMap(null), 'dirt', 0, 0);
    const frozenRecommendation = pathAutotiler.recommendAt(
      createSquareLineMap({ mode: 'fixed', variantId: 'square-brush-0' }),
      'dirt',
      0,
      0,
    );

    expect(frozenRecommendation).not.toEqual(isolatedRecommendation);
    expect(frozenRecommendation).toEqual(pathAutotiler.recommendAt(createSquareLineMap({ mode: 'autotile' }), 'dirt', 0, 0));
  });

  it('maps square cliff neighbors to the 3x3 atlas without transforms', () => {
    const map = createSquareCliffMap();
    const atlas = getPathTileQuarterAtlasDefinition('cliff', 'square');
    expect(atlas).not.toBeNull();

    expect(pathAutotiler2.recommendAt(map, 'cliff', 1, 1)).toEqual({
      tileIndex: 4,
      flipHorizontal: false,
      flipVertical: false,
      rotationSteps: 0,
    });
    expect(pathAutotiler2.resolveRenderTile(map, 'cliff', 1, 1, { mode: 'autotile' }, atlas!)).toBeNull();
    expect(pathAutotiler2.resolveRenderTile(map, 'cliff', 1, 2, { mode: 'autotile' }, atlas!)).toEqual({
      kind: 'atlas-cell',
      tileIndex: 7,
      flipHorizontal: false,
      flipVertical: false,
      rotationSteps: 0,
    });
    expect(pathAutotiler2.resolveRenderTile(map, 'cliff', 1, 1, { mode: 'fixed', variantId: 'square-brush-7' }, atlas!)).toEqual({
      kind: 'atlas-cell',
      tileIndex: 7,
      flipHorizontal: false,
      flipVertical: false,
      rotationSteps: 0,
    });
    expect(pathAutotiler2.resolveRenderTile(map, 'cliff', 1, 1, {
      mode: 'fixed',
      variantId: 'square-brush-7',
      flipHorizontal: true,
      flipVertical: true,
      rotationSteps: 3,
    }, atlas!)).toEqual({
      kind: 'atlas-cell',
      tileIndex: 7,
      flipHorizontal: true,
      flipVertical: true,
      rotationSteps: 3,
    });
  });

  it('maps a filled 3x3 square cliff block to the matching 3x3 atlas cells', () => {
    const map = createSquareCliffMap();
    const atlas = getPathTileQuarterAtlasDefinition('cliff', 'square');
    expect(atlas).not.toBeNull();
    const expectedTileIndices = [
      [0, 1, 2],
      [3, 4, 5],
      [6, 7, 8],
    ];

    for (let y = 0; y < 3; y += 1) {
      for (let x = 0; x < 3; x += 1) {
        const expectedTileIndex = expectedTileIndices[y][x];
        const expected = {
          tileIndex: expectedTileIndex,
          flipHorizontal: false,
          flipVertical: false,
          rotationSteps: 0,
        };
        expect(pathAutotiler2.recommendAt(map, 'cliff', x, y)).toEqual(expected);
        const renderTile = pathAutotiler2.resolveRenderTile(map, 'cliff', x, y, { mode: 'autotile' }, atlas!);
        if (expectedTileIndex === 4) {
          expect(renderTile).toBeNull();
        } else {
          expect(renderTile).toEqual({
            kind: 'atlas-cell',
            ...expected,
          });
        }
      }
    }
  });

  it('maps an isolated square cliff cell to the standalone extension tile', () => {
    const map = createIsolatedSquareCliffMap();
    const atlas = getPathTileQuarterAtlasDefinition('cliff', 'square');
    expect(atlas).not.toBeNull();
    const expected = {
      tileIndex: CLIFF_EDGE_EXTENSION_TILE_OFFSET + 2,
      flipHorizontal: false,
      flipVertical: false,
      rotationSteps: 0,
    };

    expect(pathAutotiler2.recommendAt(map, 'cliff', 1, 1)).toEqual(expected);
    expect(pathAutotiler2.resolveRenderTile(map, 'cliff', 1, 1, { mode: 'autotile' }, atlas!)).toEqual({
      kind: 'atlas-cell',
      ...expected,
    });
  });

  it('maps a vertical two-tile cliff stack to top and bottom extension tiles', () => {
    const map = createVerticalPairSquareCliffMap();
    const atlas = getPathTileQuarterAtlasDefinition('cliff', 'square');
    expect(atlas).not.toBeNull();

    expect(pathAutotiler2.recommendAt(map, 'cliff', 1, 1)).toEqual({
      tileIndex: CLIFF_EDGE_EXTENSION_TILE_OFFSET,
      flipHorizontal: false,
      flipVertical: false,
      rotationSteps: 0,
    });
    expect(pathAutotiler2.resolveRenderTile(map, 'cliff', 1, 1, { mode: 'autotile' }, atlas!)).toEqual({
      kind: 'atlas-cell',
      tileIndex: CLIFF_EDGE_EXTENSION_TILE_OFFSET,
      flipHorizontal: false,
      flipVertical: false,
      rotationSteps: 0,
    });
    expect(pathAutotiler2.recommendAt(map, 'cliff', 1, 2)).toEqual({
      tileIndex: CLIFF_EDGE_EXTENSION_TILE_OFFSET + 1,
      flipHorizontal: false,
      flipVertical: false,
      rotationSteps: 0,
    });
  });

  it('maps a vertical three-tile cliff stack middle to the east-west extension tile', () => {
    const map = createVerticalTripleSquareCliffMap();
    const atlas = getPathTileQuarterAtlasDefinition('cliff', 'square');
    expect(atlas).not.toBeNull();
    const expected = {
      tileIndex: CLIFF_EDGE_EXTENSION_TILE_OFFSET + 3,
      flipHorizontal: false,
      flipVertical: false,
      rotationSteps: 0,
    };

    expect(pathAutotiler2.recommendAt(map, 'cliff', 1, 2)).toEqual(expected);
    expect(pathAutotiler2.resolveRenderTile(map, 'cliff', 1, 2, { mode: 'autotile' }, atlas!)).toEqual({
      kind: 'atlas-cell',
      ...expected,
    });
  });

  it('maps square cliff cross centers to the generated inner-corner atlas cells', () => {
    const map = createCrossSquareCliffMap();
    const atlas = getPathTileQuarterAtlasDefinition('cliff', 'square');
    expect(atlas).not.toBeNull();
    const expected = {
      tileIndex: CLIFF_INNER_CORNER_TILE_OFFSET + 15,
      flipHorizontal: false,
      flipVertical: false,
      rotationSteps: 0,
    };

    expect(pathAutotiler2.recommendAt(map, 'cliff', 1, 1)).toEqual(expected);
    expect(pathAutotiler2.resolveRenderTile(map, 'cliff', 1, 1, { mode: 'autotile' }, atlas!)).toEqual({
      kind: 'atlas-cell',
      ...expected,
    });
  });

  it('maps square cliff side protrusions to T-junction atlas cells', () => {
    const map = createLeftTJunctionSquareCliffMap();
    const atlas = getPathTileQuarterAtlasDefinition('cliff', 'square');
    expect(atlas).not.toBeNull();
    const expected = {
      tileIndex: CLIFF_T_JUNCTION_TILE_OFFSET,
      flipHorizontal: false,
      flipVertical: false,
      rotationSteps: 0,
    };

    expect(pathAutotiler2.recommendAt(map, 'cliff', 1, 1)).toEqual(expected);
    expect(pathAutotiler2.resolveRenderTile(map, 'cliff', 1, 1, { mode: 'autotile' }, atlas!)).toEqual({
      kind: 'atlas-cell',
      ...expected,
    });
  });

  it('keeps indoor wall autotile recommendations inside the 3x3 atlas', () => {
    const map = createCrossSquareIndoorWallMap();
    const atlas = getPathTileQuarterAtlasDefinition('indoor_wall', 'square');
    expect(atlas).not.toBeNull();

    expect(pathAutotiler2.recommendAt(map, 'indoor_wall', 1, 1)).toEqual({
      tileIndex: 4,
      flipHorizontal: false,
      flipVertical: false,
      rotationSteps: 0,
    });
    expect(pathAutotiler2.resolveRenderTile(map, 'indoor_wall', 1, 1, { mode: 'autotile' }, atlas!)).toBeNull();
    expect(pathAutotiler2.resolveRenderTile(map, 'indoor_wall', 1, 1, {
      mode: 'fixed',
      variantId: `square-brush-${CLIFF_INNER_CORNER_TILE_OFFSET + 15}`,
    }, atlas!)).toBeNull();
  });

});
