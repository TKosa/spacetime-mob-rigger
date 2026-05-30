import { describe, expect, it } from 'vitest';
import { buildDemoMap, type PlacedMapScene } from '../../src/model/gamestate/GameState';
import {
  WorldWindowStore,
  adoptWorldWindowAnchorScene,
  computeWorldWindowBounds,
} from '../../src/model/worldWindow/WorldWindowStore';

function scene(sceneId: string, role: 'current' | 'adjacent', originX: number, originY: number): PlacedMapScene {
  const map = buildDemoMap(8, 8);
  return {
    sceneId,
    role,
    mapId: sceneId,
    instanceId: 'channel_1',
    originX,
    originY,
    entryX: 0,
    entryY: 0,
    width: map.width,
    height: map.height,
    map,
  };
}

describe('WorldWindowStore', () => {
  it('keeps scene world origins stable and computes global bounds', () => {
    const store = new WorldWindowStore();
    const snapshot = store.ingest([
      scene('north', 'adjacent', 0, -8),
      scene('current', 'current', 0, 0),
      scene('west', 'adjacent', -8, 0),
    ]);

    expect(snapshot.scenes.find((entry) => entry.sceneId === 'current')?.originX).toBe(0);
    expect(snapshot.scenes.find((entry) => entry.sceneId === 'current')?.originY).toBe(0);
    expect(snapshot.bounds).toEqual({
      minX: -8,
      minY: -8,
      maxX: 7,
      maxY: 7,
    });
  });

  it('returns empty snapshot bounds when there are no scenes', () => {
    const store = new WorldWindowStore();
    const snapshot = store.ingest([]);
    expect(snapshot.scenes).toEqual([]);
    expect(snapshot.bounds).toBeNull();
  });

  it('adopts explicit anchor scene id without changing world origins', () => {
    const scenes = [
      scene('center', 'current', 0, 0),
      scene('east', 'adjacent', 8, 0),
    ];
    const adopted = adoptWorldWindowAnchorScene(scenes, 'east', { preferAnchorSceneId: true }).scenes;
    expect(adopted.map((entry) => ({
      sceneId: entry.sceneId,
      role: entry.role,
      originX: entry.originX,
      originY: entry.originY,
    }))).toEqual([
      { sceneId: 'center', role: 'adjacent', originX: 0, originY: 0 },
      { sceneId: 'east', role: 'current', originX: 8, originY: 0 },
    ]);
    expect(computeWorldWindowBounds(adopted)).toEqual({
      minX: 0,
      minY: 0,
      maxX: 15,
      maxY: 7,
    });
  });
});
