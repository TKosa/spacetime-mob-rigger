import { describe, expect, it, vi } from 'vitest';
import { PlayerModule } from '../../src/spacetime/modules/PlayerModule';

async function flushMicrotask(): Promise<void> {
  await Promise.resolve();
}

class MockTable<TRow> {
  public rows: TRow[];
  public insertHandlers = new Set<(ctx: unknown, row: TRow) => void>();
  public deleteHandlers = new Set<(ctx: unknown, row: TRow) => void>();
  public updateHandlers = new Set<(ctx: unknown, oldRow: TRow, newRow: TRow) => void>();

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

  public onUpdate(handler: (ctx: unknown, oldRow: TRow, newRow: TRow) => void): void {
    this.updateHandlers.add(handler);
  }

  public removeOnInsert(handler: (ctx: unknown, row: TRow) => void): void {
    this.insertHandlers.delete(handler);
  }

  public removeOnDelete(handler: (ctx: unknown, row: TRow) => void): void {
    this.deleteHandlers.delete(handler);
  }

  public removeOnUpdate(handler: (ctx: unknown, oldRow: TRow, newRow: TRow) => void): void {
    this.updateHandlers.delete(handler);
  }

  public emitInsert(row: TRow): void {
    this.rows.push(row);
    for (const handler of this.insertHandlers) {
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

describe('PlayerModule runtime entity mapping', () => {
  it('maps runtime entity row with positionTile fallback behavior', () => {
    const logger = vi.fn();
    const module = new PlayerModule({} as any, {} as any, {} as any, logger);

    const mapped = (module as any).mapRuntimeEntityRow({
      entityId: 'entity-1',
      entityType: 'mob',
      entityClass: 'monster',
      displayName: 'Wolf',
      appearanceColorHex: '#fff',
      mapX: 12,
      mapY: 8,
      rotation: 45,
      hp: 25,
      maxHp: 30,
      stamina: 8,
      maxStamina: 10,
      positionTile: '{"x":9,"y":6}',
    });
    expect(mapped.position).toEqual({ x: 9, y: 6 });
    expect(mapped.mapX).toBe(12);
    expect(mapped.mapY).toBe(8);

    const broken = (module as any).mapRuntimeEntityRow({
      entityId: 'entity-2',
      entityType: 'player',
      entityClass: 'player',
      mapX: 3,
      mapY: 4,
      rotation: 0,
      hp: 100,
      maxHp: 100,
      stamina: 100,
      maxStamina: 100,
      positionTile: '{bad',
    });
    expect(broken.position).toEqual({ x: 3, y: 4 });
    expect(logger).toHaveBeenCalledWith(
      'runtime_entity_position_parse_failed',
      expect.objectContaining({ entityId: 'entity-2' }),
    );
  });

  it('subscribes to runtime entities with stable entityId ordering and snake_case table fallback', async () => {
    const table = new MockTable<any>([
      {
        entityId: 'z-entity',
        entityClass: 'mob',
        entityType: 'mob',
        mapX: 9,
        mapY: 1,
        rotation: 0,
        hp: 10,
        maxHp: 10,
        stamina: 10,
        maxStamina: 10,
      },
      {
        entityId: 'a-entity',
        entityClass: 'player',
        entityType: 'player',
        mapX: 2,
        mapY: 2,
        rotation: 90,
        hp: 50,
        maxHp: 50,
        stamina: 30,
        maxStamina: 30,
      },
    ]);
    const builder = createBuilder();
    const connectionManager = {
      ensureConnection: vi.fn(async () => ({
        db: { current_map_runtime_entities: table },
        subscriptionBuilder: () => builder.builder,
      })),
    };

    const module = new PlayerModule(connectionManager as any, {} as any, {} as any);
    const updates: string[][] = [];

    const subscriptionPromise = module.subscribeToRuntimeEntitiesForInstance({
      onUpdate: (entities) => {
        updates.push(entities.map((entity) => entity.entityId));
      },
    });
    await flushMicrotask();
    expect(updates[0]).toEqual(['a-entity', 'z-entity']);

    table.emitInsert({
      entityId: 'm-entity',
      entityClass: 'mob',
      entityType: 'mob',
      mapX: 5,
      mapY: 5,
      rotation: 180,
      hp: 22,
      maxHp: 22,
      stamina: 12,
      maxStamina: 12,
    });
    await flushMicrotask();
    expect(updates[updates.length - 1]).toEqual(['a-entity', 'm-entity', 'z-entity']);

    builder.triggerApplied();
    const subscription = await subscriptionPromise;
    subscription.unsubscribe();
    expect(builder.unsubscribe).toHaveBeenCalledTimes(1);
    expect(table.insertHandlers.size).toBe(0);
    expect(table.deleteHandlers.size).toBe(0);
    expect(table.updateHandlers.size).toBe(0);
  });

  it('throws a descriptive error when runtime entity table accessor is unavailable', () => {
    const module = new PlayerModule({} as any, {} as any, {} as any);
    expect(() => (module as any).getCurrentMapRuntimeEntitiesTable({})).toThrow(
      'current_map_runtime_entities view accessor is unavailable in generated bindings',
    );
  });
});
