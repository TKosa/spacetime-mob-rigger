import { describe, expect, it, vi } from 'vitest';
import { GameTickModule } from '../../src/spacetime/modules/GameTickModule';

class MockTable<TRow> {
  public rows: TRow[];
  public insertHandlers = new Set<() => void>();
  public deleteHandlers = new Set<() => void>();
  public updateHandlers = new Set<() => void>();

  constructor(rows: TRow[]) {
    this.rows = rows;
  }

  public iter(): Iterable<TRow> {
    return this.rows;
  }

  public onInsert(handler: () => void): void {
    this.insertHandlers.add(handler);
  }

  public onDelete(handler: () => void): void {
    this.deleteHandlers.add(handler);
  }

  public onUpdate(handler: () => void): void {
    this.updateHandlers.add(handler);
  }

  public removeOnInsert(handler: () => void): void {
    this.insertHandlers.delete(handler);
  }

  public removeOnDelete(handler: () => void): void {
    this.deleteHandlers.delete(handler);
  }

  public removeOnUpdate(handler: () => void): void {
    this.updateHandlers.delete(handler);
  }

  public emitUpdate(): void {
    for (const handler of this.updateHandlers) {
      handler();
    }
  }
}

describe('GameTickModule subscribeToMyInstanceTick', () => {
  it('coerces unsafe instance ticks to 0 and logs unsafe values', async () => {
    const table = new MockTable<any>([
      {
        instanceTick: Number.MAX_SAFE_INTEGER + 1,
        instanceId: 'instance-1',
        mapId: 'starter_town',
      },
    ]);
    const connectionManager = {
      ensureConnection: vi.fn(async () => ({
        db: { myInstanceTick: table },
      })),
    };
    const logger = vi.fn();
    const module = new GameTickModule(connectionManager as any, logger);

    const snapshots: Array<{ instanceTick: number; instanceId: string; mapId: string } | null> = [];
    const subscription = await module.subscribeToMyInstanceTick({
      onUpdate: (snapshot) => snapshots.push(snapshot),
    });

    expect(snapshots[0]).toEqual({
      instanceTick: 0,
      instanceId: 'instance-1',
      mapId: 'starter_town',
    });
    expect(logger).toHaveBeenCalledWith(
      'instance_tick_value_unsafe',
      expect.objectContaining({
        instanceId: 'instance-1',
        mapId: 'starter_town',
      }),
    );

    subscription.unsubscribe();
  });

  it('removes listeners on unsubscribe', async () => {
    const table = new MockTable<any>([
      {
        instance_tick: 42,
        instance_id: 'instance-2',
        map_id: 'overworld',
      },
    ]);
    const connectionManager = {
      ensureConnection: vi.fn(async () => ({
        db: { my_instance_tick: table },
      })),
    };
    const module = new GameTickModule(connectionManager as any);
    const onUpdate = vi.fn();

    const subscription = await module.subscribeToMyInstanceTick({ onUpdate });
    expect(table.insertHandlers.size).toBe(1);
    expect(table.deleteHandlers.size).toBe(1);
    expect(table.updateHandlers.size).toBe(1);

    table.rows = [{ instance_tick: 43, instance_id: 'instance-2', map_id: 'overworld' }];
    table.emitUpdate();
    expect(onUpdate).toHaveBeenCalledWith({
      instanceTick: 43,
      instanceId: 'instance-2',
      mapId: 'overworld',
    });

    subscription.unsubscribe();
    expect(table.insertHandlers.size).toBe(0);
    expect(table.deleteHandlers.size).toBe(0);
    expect(table.updateHandlers.size).toBe(0);
  });
});

