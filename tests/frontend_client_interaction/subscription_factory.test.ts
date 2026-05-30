import { describe, expect, it, vi } from 'vitest';
import { SubscriptionFactory } from '../../src/spacetime/core/SubscriptionFactory';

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
      handler({ source: 'insert' }, row);
    }
  }

  public emitDelete(index: number): void {
    const [removed] = this.rows.splice(index, 1);
    if (!removed) {
      return;
    }
    for (const handler of this.deleteHandlers) {
      handler({ source: 'delete' }, removed);
    }
  }

  public emitUpdate(index: number, newRow: TRow): void {
    const oldRow = this.rows[index];
    if (!oldRow) {
      return;
    }
    this.rows[index] = newRow;
    for (const handler of this.updateHandlers) {
      handler({ source: 'update' }, oldRow, newRow);
    }
  }
}

function createBuilder() {
  let onAppliedCb: ((ctx: any) => void) | null = null;
  let onErrorCb: ((ctx: { event?: Error }) => void) | null = null;
  const unsubscribe = vi.fn();
  const unsubscribeThen = vi.fn((cb?: () => void) => cb?.());

  const builder = {
    onApplied(cb: (ctx: any) => void) {
      onAppliedCb = cb;
      return builder;
    },
    onError(cb: (ctx: { event?: Error }) => void) {
      onErrorCb = cb;
      return builder;
    },
    subscribe(_sql: string) {
      return { unsubscribe, unsubscribeThen };
    },
  };

  return {
    builder,
    triggerApplied: (ctx?: any) => onAppliedCb?.(ctx),
    triggerError: (error?: Error) => onErrorCb?.({ event: error }),
    unsubscribe,
    unsubscribeThen,
  };
}

describe('SubscriptionFactory', () => {
  it('createArraySubscription emits sorted changes and unsubscribes cleanly', async () => {
    const table = new MockTable<number>([3, 1]);
    const builder = createBuilder();
    const connectionManager = {
      ensureConnection: vi.fn(async () => ({
        db: { numbers: table },
        subscriptionBuilder: () => builder.builder,
      })),
    };

    const factory = new SubscriptionFactory(connectionManager as any);
    const updates: number[][] = [];

    const subPromise = factory.createArraySubscription(
      {
        sql: 'SELECT * FROM numbers',
        getTable: (db: any) => db.numbers,
        mapRow: (row: any) => row as number,
        sortFn: (a: number, b: number) => a - b,
      },
      (rows: number[]) => updates.push(rows),
    );
    await flushMicrotask();
    expect(updates).toEqual([[1, 3]]);

    table.emitInsert(2);
    expect(updates[updates.length - 1]).toEqual([1, 2, 3]);

    table.emitUpdate(1, 4);
    expect(updates[updates.length - 1]).toEqual([2, 3, 4]);

    table.emitDelete(0);
    expect(updates[updates.length - 1]).toEqual([2, 4]);

    builder.triggerApplied();
    const sub = await subPromise;
    expect(updates[updates.length - 1]).toEqual([2, 4]);

    sub.unsubscribe();
    expect(builder.unsubscribe).toHaveBeenCalledTimes(1);
    expect(table.insertHandlers.size).toBe(0);
    expect(table.deleteHandlers.size).toBe(0);
    expect(table.updateHandlers.size).toBe(0);
  });

  it('createSingleRowSubscription emits first-row changes and null after delete', async () => {
    const table = new MockTable<Array<{ id: number }>[number]>([{ id: 10 }]);
    const builder = createBuilder();
    const connectionManager = {
      ensureConnection: vi.fn(async () => ({
        db: { rows: table },
        subscriptionBuilder: () => builder.builder,
      })),
    };

    const factory = new SubscriptionFactory(connectionManager as any);
    const updates: Array<{ id: number } | null> = [];

    const subPromise = factory.createSingleRowSubscription(
      {
        sql: 'SELECT * FROM rows',
        getTable: (db: any) => db.rows,
        mapRow: (row) => row,
      },
      (row: any) => updates.push(row ?? null),
    );
    await flushMicrotask();
    expect(updates).toEqual([{ id: 10 }]);

    table.emitUpdate(0, { id: 11 });
    expect(updates[updates.length - 1]).toEqual({ id: 11 });

    table.emitDelete(0);
    expect(updates[updates.length - 1]).toBeNull();

    builder.triggerApplied();
    const sub = await subPromise;
    sub.unsubscribe();
    expect(builder.unsubscribe).toHaveBeenCalledTimes(1);
  });

  it('runOneTimeQuery maps rows, sorts, and uses unsubscribeThen when available', async () => {
    const table = new MockTable<number>([9, 2, 4]);
    const builder = createBuilder();
    const connection = {
      db: { rows: table },
      subscriptionBuilder: () => builder.builder,
    };
    const connectionManager = {
      ensureConnection: vi.fn(async () => connection),
    };
    const factory = new SubscriptionFactory(connectionManager as any);

    const queryPromise = factory.runOneTimeQuery(
      {
        sql: 'SELECT * FROM rows',
        getTable: (db: any) => db.rows,
        mapRow: (row: number) => row,
        sortFn: (a: number, b: number) => a - b,
      },
    );

    await flushMicrotask();
    builder.triggerApplied({ db: connection.db });
    await expect(queryPromise).resolves.toEqual([2, 4, 9]);
    expect(builder.unsubscribeThen).toHaveBeenCalledTimes(1);
    expect(builder.unsubscribe).not.toHaveBeenCalled();
  });

  it('propagates subscription errors with fallback message when event error is missing', async () => {
    const table = new MockTable<number>([]);
    const builder = createBuilder();
    const connectionManager = {
      ensureConnection: vi.fn(async () => ({
        db: { rows: table },
        subscriptionBuilder: () => builder.builder,
      })),
    };

    const factory = new SubscriptionFactory(connectionManager as any);
    const promise = factory.createArraySubscription(
      {
        sql: 'SELECT * FROM rows',
        getTable: (db: any) => db.rows,
        mapRow: (row) => row,
      },
      () => undefined,
    );
    await flushMicrotask();
    builder.triggerError(undefined);

    await expect(promise).rejects.toThrow('Subscription failed');
  });
});
