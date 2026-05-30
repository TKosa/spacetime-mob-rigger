import { describe, expect, it } from 'vitest';

import { mapMyMapEventRow } from '../../src/spacetime/modules/MapEventModule';

function makeMapEventRow(overrides: Record<string, unknown> = {}): any {
  return {
    eventId: 'evt-1',
    eventType: 'damage',
    instanceId: 'inst-1',
    mapId: 'map-1',
    sourceId: 'source-public-id',
    targetId: 'target-public-id',
    skillId: 'fireball',
    amount: 10,
    targetHp: 25,
    targetMaxHp: 100,
    sourceX: 1,
    sourceY: 2,
    targetX: 3,
    targetY: 4,
    snap: false,
    payloadJson: '',
    tick: 12,
    createdAt: { toDate: () => new Date(0) },
    ...overrides,
  };
}

describe('map event privacy mapping', () => {
  it('preserves redacted target HP as undefined', () => {
    const event = mapMyMapEventRow(makeMapEventRow({
      targetHp: null,
      targetMaxHp: null,
    }));

    expect(event.targetHp).toBeUndefined();
    expect(event.targetMaxHp).toBeUndefined();
  });
});
