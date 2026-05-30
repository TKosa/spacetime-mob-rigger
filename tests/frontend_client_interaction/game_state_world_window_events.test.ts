import { describe, expect, it } from 'vitest';
import {
  GameState,
  buildDemoMap,
  type ChunkWindowChunk,
  type StateChangeDetail,
} from '../../src/model/gamestate/GameState';

function makeChunk(chunkId: string, role: 'current' | 'adjacent', chunkX: number, chunkY: number): ChunkWindowChunk {
  const worldX = chunkX * 32;
  const worldY = chunkY * 32;
  return {
    chunkId,
    role,
    mapId: `${chunkId}_map`,
    instanceId: 'instance_a',
    chunkX,
    chunkY,
    originX: worldX,
    originY: worldY,
    width: 32,
    height: 32,
    tiles: [
      {
        worldX,
        worldY,
        localX: 0,
        localY: 0,
        chunkX,
        chunkY,
        terrain: 'floor',
        walkable: true,
      },
    ],
    runtimeObjects: [],
    runtimeEntities: [],
  };
}

describe('GameState chunk window events', () => {
  it('emits chunkWindowUpdated immediately from setChunkWindowChunks', () => {
    const state = new GameState(buildDemoMap(), { x: 1, y: 1 }, 'map_local');
    const events: StateChangeDetail[] = [];
    state.addEventListener('stateChanged', (event) => {
      events.push((event as CustomEvent<StateChangeDetail>).detail);
    });

    const chunks = [makeChunk('current', 'current', 0, 0)];
    state.setChunkWindowChunks(chunks);

    const chunkEvents = events.filter((detail) => detail.type === 'chunkWindowUpdated');
    expect(chunkEvents).toHaveLength(1);
    expect(chunkEvents[0]).toEqual({ type: 'chunkWindowUpdated', chunks });
  });

  it('keeps atomic snapshot path emitting coherent chunks and bounds', () => {
    const state = new GameState(buildDemoMap(), { x: 1, y: 1 }, 'map_local');
    const events: StateChangeDetail[] = [];
    state.addEventListener('stateChanged', (event) => {
      events.push((event as CustomEvent<StateChangeDetail>).detail);
    });

    const chunks = [
      makeChunk('current', 'current', 0, 0),
      makeChunk('east', 'adjacent', 1, 0),
    ];
    const bounds = { minX: 0, minY: 0, maxX: 63, maxY: 31 };
    state.setChunkWindowSnapshot({ chunks, bounds });

    expect(events).toHaveLength(2);
    expect(events[0]).toEqual({ type: 'chunkWindowUpdated', chunks });
    expect(events[1]).toEqual({ type: 'chunkWindowBoundsUpdated', bounds });
    expect(state.getChunkWindowChunks()).toEqual(chunks);
    expect(state.getChunkWindowBounds()).toEqual(bounds);
  });

  it('does not let pending snapshot chunks override later chunk updates', () => {
    const state = new GameState(buildDemoMap(), { x: 1, y: 1 }, 'map_local');
    const staleChunks = [makeChunk('stale', 'current', 0, 0)];
    const freshChunks = [makeChunk('fresh', 'current', 1, 0)];

    state.setChunkWindowSnapshot({ chunks: staleChunks, bounds: null }, 'chunks');
    state.setChunkWindowChunks(freshChunks);
    state.setChunkWindowBounds({ minX: 32, minY: 0, maxX: 63, maxY: 31 });

    expect(state.getChunkWindowChunks()).toEqual(freshChunks);
  });
});
