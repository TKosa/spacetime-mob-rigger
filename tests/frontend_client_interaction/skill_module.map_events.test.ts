import { describe, expect, it, vi } from 'vitest';
import { MAP_EVENT_TYPE } from '../../src/spacetime/mapEvents';
import { MapEventModule } from '../../src/spacetime/modules/MapEventModule';

async function flushMicrotask(): Promise<void> {
  await Promise.resolve();
}

class MockTable<TRow extends { eventId?: string }> {
  public rows: TRow[];
  private insertHandlers = new Set<(ctx: unknown, row: TRow) => void>();
  private deleteHandlers = new Set<(ctx: unknown, row: TRow) => void>();

  constructor(rows: TRow[]) {
    this.rows = rows;
  }

  public iter(): Iterable<TRow> {
    return this.rows;
  }

  public onInsert(handler: (ctx: unknown, row: TRow) => void): void {
    this.insertHandlers.add(handler);
  }

  public onDelete(handler: (ctx: unknown, row: TRow) => void): void {
    this.deleteHandlers.add(handler);
  }

  public onUpdate(_handler: (ctx: unknown, oldRow: TRow, newRow: TRow) => void): void {}

  public removeOnInsert(handler: (ctx: unknown, row: TRow) => void): void {
    this.insertHandlers.delete(handler);
  }

  public removeOnDelete(handler: (ctx: unknown, row: TRow) => void): void {
    this.deleteHandlers.delete(handler);
  }

  public removeOnUpdate(_handler: (ctx: unknown, oldRow: TRow, newRow: TRow) => void): void {}

  public emitInsert(row: TRow): void {
    this.rows.push(row);
    for (const handler of this.insertHandlers) {
      handler({}, row);
    }
  }

  public emitDelete(row: TRow): void {
    this.rows = this.rows.filter((candidate) => candidate.eventId !== row.eventId);
    for (const handler of this.deleteHandlers) {
      handler({}, row);
    }
  }
}

function createBuilder() {
  let onAppliedCb: (() => void) | null = null;
  let onErrorCb: ((ctx: { event?: Error }) => void) | null = null;
  const unsubscribe = vi.fn();

  const builder = {
    onApplied(cb: () => void) {
      onAppliedCb = cb;
      return builder;
    },
    onError(cb: (ctx: { event?: Error }) => void) {
      onErrorCb = cb;
      return builder;
    },
    subscribe(_sql: string) {
      return { unsubscribe };
    },
  };

  return {
    builder,
    triggerApplied: () => onAppliedCb?.(),
    triggerError: (error: Error) => onErrorCb?.({ event: error }),
    unsubscribe,
  };
}

describe('MapEventModule.subscribeToMapEvents', () => {
  it('emits only incremental inserts after applied and resets first', async () => {
    const table = new MockTable<any>([
      {
        eventId: 'existing',
        eventType: MAP_EVENT_TYPE.damage,
        instanceId: 'i',
        mapId: 'm',
        sourceId: 's',
        targetId: 't',
        skillId: 'fireball',
        amount: 5,
        targetHp: 10,
        targetMaxHp: 20,
        sourceX: 1,
        sourceY: 2,
        targetX: 3,
        targetY: 4,
        tick: 12,
        createdAt: { toDate: () => new Date('2020-01-01T00:00:00.000Z') },
      },
    ]);

    const mockBuilder = createBuilder();
    const connectionManager = {
      ensureConnection: vi.fn(async () => ({
        db: { myMapEvents: table },
        subscriptionBuilder: () => mockBuilder.builder,
      })),
    };

    const updates: any[] = [];
    const module = new MapEventModule(connectionManager as any, {} as any);
    const subPromise = module.subscribeToMapEvents((events) => {
      updates.push(events);
    });
    await flushMicrotask();

    table.emitInsert({ ...table.rows[0] });
    expect(updates).toEqual([]);

    mockBuilder.triggerApplied();
    const subscription = await subPromise;

    expect(updates).toEqual([[]]);

    table.emitInsert({ ...table.rows[0] });
    expect(updates).toEqual([[]]);

    table.emitInsert({
      eventId: 'new-1',
      eventType: 'unexpected',
      instanceId: 'i',
      mapId: 'm',
      sourceId: 's2',
      targetId: 't2',
      skillId: 'ice',
      amount: 3,
      targetHp: 7,
      targetMaxHp: 9,
      sourceX: 8,
      sourceY: 6,
      targetX: 4,
      targetY: 2,
      tick: 99,
      createdAt: { toDate: () => new Date('2020-01-02T00:00:00.000Z') },
    });

    expect(updates).toHaveLength(2);
    expect(updates[1][0]).toMatchObject({
      eventId: 'new-1',
      eventType: MAP_EVENT_TYPE.skillUse,
      amount: 3,
      tick: 99,
    });

    subscription.unsubscribe();
    expect(mockBuilder.unsubscribe).toHaveBeenCalledTimes(1);

    table.emitInsert({
      eventId: 'new-2',
      eventType: MAP_EVENT_TYPE.move,
      instanceId: 'i',
      mapId: 'm',
      sourceId: 's2',
      targetId: 't2',
      skillId: '',
      amount: 0,
      targetHp: 0,
      targetMaxHp: 0,
      sourceX: 0,
      sourceY: 0,
      targetX: 1,
      targetY: 1,
      tick: 100,
      createdAt: { toDate: () => new Date('2020-01-03T00:00:00.000Z') },
    });
    expect(updates).toHaveLength(2);
  });

  it('allows re-insert after delete by dropping the seen id', async () => {
    const row = {
      eventId: 'event-a',
      eventType: MAP_EVENT_TYPE.skillUse,
      instanceId: 'i',
      mapId: 'm',
      sourceId: 's',
      targetId: 't',
      skillId: 'fireball',
      amount: 0,
      targetHp: 0,
      targetMaxHp: 0,
      sourceX: 0,
      sourceY: 0,
      targetX: 1,
      targetY: 1,
      tick: 1,
      createdAt: { toDate: () => new Date('2020-01-01T00:00:00.000Z') },
    };

    const table = new MockTable<any>([row]);
    const mockBuilder = createBuilder();
    const connectionManager = {
      ensureConnection: vi.fn(async () => ({
        db: { myMapEvents: table },
        subscriptionBuilder: () => mockBuilder.builder,
      })),
    };

    const updates: any[] = [];
    const module = new MapEventModule(connectionManager as any, {} as any);
    const subPromise = module.subscribeToMapEvents((events) => updates.push(events));
    await flushMicrotask();
    mockBuilder.triggerApplied();
    await subPromise;

    table.emitInsert({ ...row });
    expect(updates).toEqual([[]]);

    table.emitDelete(row);
    table.emitInsert({ ...row });

    expect(updates).toHaveLength(2);
    expect(updates[1][0].eventId).toBe('event-a');
  });

  it('rejects when subscription builder emits an error', async () => {
    const table = new MockTable<any>([]);
    const mockBuilder = createBuilder();
    const connectionManager = {
      ensureConnection: vi.fn(async () => ({
        db: { myMapEvents: table },
        subscriptionBuilder: () => mockBuilder.builder,
      })),
    };

    const module = new MapEventModule(connectionManager as any, {} as any);
    const subPromise = module.subscribeToMapEvents(() => undefined);
    await flushMicrotask();
    const expected = new Error('subscription failed');
    mockBuilder.triggerError(expected);

    await expect(subPromise).rejects.toThrow('subscription failed');
  });
});
