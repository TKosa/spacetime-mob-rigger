import { beforeEach, describe, expect, it, vi } from 'vitest';

const visualDefinitions = [
  {
    id: 'object.boulder',
    label: 'Boulder',
    imagePath: '/visual-assets/atlases/objects.overworld.v1.png',
    drawScale: 1,
    yOffsetTiles: 0,
    animated: false,
  },
  {
    id: 'item.large_mana_potion',
    label: 'Large Mana Potion',
    imagePath: '/visual-assets/atlases/items.core.v1.png',
    drawScale: 1,
    yOffsetTiles: 0,
    animated: false,
  },
  {
    id: 'local:uploaded-rock',
    label: 'Uploaded Rock',
    imagePath: 'data:image/png;base64,',
    drawScale: 1,
    yOffsetTiles: 0,
    animated: false,
  },
];

vi.mock('../../src/visualAssets/catalog', () => ({
  getAllVisualAssetDefinitions: () => visualDefinitions,
  getVisualAssetDefinition: (assetId: string) => visualDefinitions.find((asset) => asset.id === assetId) ?? null,
}));

vi.mock('../../src/content/objectEditorRegistry', () => ({
  getAllObjectEditorDefinitions: () => [],
  getObjectEditorDefinition: () => null,
}));

describe('object editor registry', () => {
  beforeEach(async () => {
    const { invalidateObjectDefinitions } = await import('../../src/content/objectRegistry');
    invalidateObjectDefinitions();
  });

  it('does not expose item visual assets as placeable object fixtures', async () => {
    const { getAllObjectDefinitions, getObjectDefinition } = await import('../../src/content/objectRegistry');

    expect(getAllObjectDefinitions().map((definition) => definition.assetId)).toEqual([
      'object.boulder',
      'local:uploaded-rock',
    ]);
    expect(getObjectDefinition('fixture:item.large_mana_potion')).toBeNull();
    expect(getObjectDefinition('fixture:object.boulder')?.assetId).toBe('object.boulder');
  });
});
