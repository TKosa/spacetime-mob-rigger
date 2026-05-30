import { describe, expect, it } from 'vitest';

import { buildFrontendMapAssetDocument } from '../../src/app/admin/mapAsset';
import { canonicalizeMapDocument } from '../../src/mapFormat/canonicalMapFormat.js';
import { buildCanonicalMapObjectRecords, coerceAuthoritativeMapObjectRecord, parsePersistedMapObjects } from '../../src/maps/mapObjectPersistence';
import type { MapDefinition } from '../../src/model/gamestate/GameState';
import type { AuthoritativeMapDefinition, MapObjectPlacementRecord } from '../../src/spacetime/SpaceTimeClient';

function createMap(objects: MapDefinition['objects']): MapDefinition {
  return {
    name: 'Grass Starter',
    width: 20,
    height: 20,
    mapKind: 'overworld',
    visibilityMode: 'radius',
    requireFacingForMove: false,
    gridType: 'hex',
    tiles: Array.from({ length: 20 }, (_, y) =>
      Array.from({ length: 20 }, (_, x) => ({
        x,
        y,
        terrain: 'floor' as const,
        walkable: true,
        biome: 'default' as const,
        pathValue: 0,
      })),
    ),
    portals: [],
    objects,
    spawnPoints: { default: { x: 1, y: 1 } },
    pathLayer: new Array(20 * 20).fill(0),
    pathLayers: [],
    pathBorderContinuations: [],
    authoredTileMap: null,
  };
}

function createAuthoritativeDefinition(objects: readonly MapObjectPlacementRecord[]): AuthoritativeMapDefinition {
  return {
    mapId: 'grass_starter',
    name: 'Grass Starter',
    mapKind: 'overworld',
    width: 20,
    height: 20,
    payload: {
      type: 'blob',
      tiles: new Uint8Array(20 * 20),
      biomes: new Uint8Array(20 * 20),
    },
    spawnPoints: { default: { x: 1, y: 1 } },
    rules: {},
    objects,
    render: null,
    backend: null,
    portals: [],
    gridType: 'hex',
  };
}

describe('map object persistence', () => {
  it('coerces authoritative map object numeric fields before persistence/export', () => {
    const coerced = coerceAuthoritativeMapObjectRecord({
      id: 'bridge_shifted',
      asset: 'object_73_bridge_wood_1',
      x: '15' as unknown as number,
      y: '3' as unknown as number,
      offsetX: '0' as unknown as number,
      offsetY: '0.34375' as unknown as number,
      sizeMultiplier: '1' as unknown as number,
      flipHorizontal: false,
      flipVertical: true,
      rotationSteps: '2' as unknown as number,
      layer: 'objects',
      sortOrder: '23' as unknown as number,
    });

    expect(coerced).toMatchObject({
      x: 15,
      y: 3,
      offsetX: 0,
      offsetY: 0.34375,
      flipVertical: true,
      rotationSteps: 2,
      sortOrder: 23,
    });
  });

  it('preserves transformed object state through export and canonical re-import even if in-memory map objects are stale', async () => {
    const baselineObjects: MapDefinition['objects'] = [
      {
        id: 'object_73_bridge_wood_1_14_2_objects_19',
        asset: 'object_73_bridge_wood_1',
        x: 14,
        y: 2,
        offsetX: 0,
        offsetY: 0,
        sizeMultiplier: 1,
        flipHorizontal: false,
        flipVertical: false,
        rotationSteps: 0,
        layer: 'objects',
      },
      {
        id: 'object_73_bridge_wood_1_15_3_objects_shifted',
        asset: 'object_73_bridge_wood_1',
        x: 15,
        y: 3,
        offsetX: 0,
        offsetY: 0,
        sizeMultiplier: 1,
        flipHorizontal: false,
        flipVertical: false,
        rotationSteps: 0,
        layer: 'objects',
      },
    ];

    const authoritativeObjects = buildCanonicalMapObjectRecords([
      {
        ...baselineObjects[0],
        sortOrder: 18,
      },
      {
        ...baselineObjects[1],
        offsetY: 0.34375,
        flipHorizontal: true,
        rotationSteps: 4,
        sortOrder: 23,
      },
    ]);

    const exportedDocument = await buildFrontendMapAssetDocument(
      createAuthoritativeDefinition(authoritativeObjects),
      createMap(baselineObjects),
    );

    const exportedBridge = exportedDocument.objects.find((object) => object.id === 'object_73_bridge_wood_1_15_3_objects_shifted');
    expect(exportedBridge).toMatchObject({
      offsetX: 0,
      offsetY: 0.34375,
      flipHorizontal: true,
      flipVertical: false,
      rotationSteps: 4,
      sortOrder: 23,
    });

    const canonicalUploadDocument = canonicalizeMapDocument(exportedDocument);
    const uploadedObjects = parsePersistedMapObjects(
      canonicalUploadDocument.objects,
      canonicalUploadDocument.width,
      canonicalUploadDocument.height,
    );
    const uploadedBridge = uploadedObjects.find((object) => object.id === 'object_73_bridge_wood_1_15_3_objects_shifted');

    expect(uploadedBridge).toMatchObject({
      x: 15,
      y: 3,
      offsetX: 0,
      offsetY: 0.34375,
      flipHorizontal: true,
      flipVertical: false,
      rotationSteps: 4,
      sortOrder: 23,
    });
  });
});
