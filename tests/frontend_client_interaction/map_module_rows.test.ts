import { describe, expect, it, vi } from 'vitest';
import { MapModule } from '../../src/spacetime/modules/MapModule';

describe('MapModule row transforms', () => {
  it('maps procedural payload from rulesJson and falls back generatorKey to mapId', () => {
    const module = new MapModule({} as any, {} as any, {} as any);

    const mapped = (module as any).mapDefinitionFromRow(
      {
        mapId: 'dungeon_alpha',
        name: 'Dungeon Alpha',
        mapKind: 'dungeon',
        width: 4,
        height: 3,
        gridType: 'hex',
        spawnPointsJson: '{"default":{"x":1,"y":1}}',
        rulesJson: '{"tileSource":"procedural"}',
        renderJson: null,
        biomeJson: null,
        backendJson: null,
        tilesBlob: new Uint8Array([1, 2]),
        terrainBlob: new Uint8Array([3, 4]),
      },
      [],
      [],
    );

    expect(mapped.payload).toEqual({ type: 'procedural', generatorKey: 'dungeon_alpha' });
    expect(mapped.gridType).toBe('hex');
  });

  it('pads blob payload rows to expected map size', () => {
    const module = new MapModule({} as any, {} as any, {} as any);

    const mapped = (module as any).mapDefinitionFromRow(
      {
        mapId: 'grass_starter',
        name: 'Grass Starter',
        mapKind: 'overworld',
        width: 3,
        height: 2,
        gridType: 'hex',
        spawnPointsJson: '{}',
        rulesJson: '{}',
        renderJson: null,
        biomeJson: null,
        backendJson: null,
        tilesBlob: new Uint8Array([9, 8]),
        terrainBlob: new Uint8Array([7]),
      },
      [],
      [],
    );

    expect(mapped.payload.type).toBe('blob');
    if (mapped.payload.type !== 'blob') {
      return;
    }
    expect(mapped.payload.tiles.length).toBe(6);
    expect(mapped.payload.biomes.length).toBe(6);
    expect(Array.from(mapped.payload.tiles.slice(0, 2))).toEqual([9, 8]);
    expect(Array.from(mapped.payload.biomes.slice(0, 1))).toEqual([7]);
  });

  it('coerces object row numeric fields and JSON metadata', () => {
    const module = new MapModule({} as any, {} as any, {} as any, vi.fn());

    const mapped = (module as any).mapObjectRow({
      objectId: 'obj_1',
      objectTypeId: 'chest',
      assetId: 'chest_01',
      objectAppearanceId: 'default',
      x: '11',
      y: '7',
      offsetX: '0.25',
      offsetY: '-0.5',
      stretchX: '1.2',
      stretchY: '0.8',
      flipHorizontal: true,
      flipVertical: false,
      rotationSteps: '3',
      layer: 'objects',
      isHidden: false,
      metadataJson: '{"locked":true}',
      sortOrder: '42',
    });

    expect(mapped).toMatchObject({
      id: 'obj_1',
      x: 11,
      y: 7,
      offsetX: 0.25,
      offsetY: -0.5,
      stretchX: 1.2,
      stretchY: 0.8,
      rotationSteps: 3,
      sortOrder: 42,
      metadata: { locked: true },
    });
  });
});
