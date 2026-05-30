import type { Infer } from 'spacetimedb';
import { GameStateRow, GameTickConfigRow, type EventContext } from '../generated';
import type { ConnectionManager } from '../core/ConnectionManager';
import { DEFAULT_SERVER_TICK_INTERVAL_MS } from '../../utils/tickTiming';
import type {
  GameTickSubscription,
  GameTickSubscriptionOptions,
  Logger
} from '../types';

type GameStateTableRow = Infer<typeof GameStateRow>;
type GameTickConfigTableRow = Infer<typeof GameTickConfigRow>;

export class GameTickModule {
  constructor(
    private readonly connectionManager: ConnectionManager,
    private readonly logger: Logger = () => undefined
  ) {}

  public async subscribeToGameTick(options: GameTickSubscriptionOptions): Promise<GameTickSubscription> {
    const connection = await this.connectionManager.ensureConnection();
    const gameStateTable = connection.db.gameState;
    const gameTickConfigTable = connection.db.gameTickConfig;

    const emitTick = (rows: Iterable<GameStateTableRow>): void => {
      const gameStateRow = Array.from(rows)[0];
      if (gameStateRow) {
        const currentTick = Number(gameStateRow.currentTick);
        if (!Number.isSafeInteger(currentTick)) {
          this.logger('tick_value_unsafe', { currentTick: gameStateRow.currentTick });
          return;
        }
        options.onTickUpdate(currentTick);
      }
    };
    const emitTickInterval = (rows: Iterable<GameTickConfigTableRow>): void => {
      if (!options.onTickIntervalUpdate) {
        return;
      }
      const configRows = Array.from(rows);
      const singletonRow = configRows.find((row) => Number(row.singletonId) === 0) ?? null;
      const configRow = singletonRow ?? configRows[0];
      if (configRows.length > 1 || (configRow && Number(configRow.singletonId) !== 0)) {
        this.logger('tick_config_singleton_unexpected', {
          rowCount: configRows.length,
          selectedSingletonId: configRow ? Number(configRow.singletonId) : null,
        });
      }
      const intervalMsRaw = configRow
        ? Number(configRow.intervalMs)
        : DEFAULT_SERVER_TICK_INTERVAL_MS;
      if (!Number.isFinite(intervalMsRaw) || intervalMsRaw <= 0) {
        this.logger('tick_interval_value_invalid', { intervalMs: configRow?.intervalMs });
        return;
      }
      options.onTickIntervalUpdate(Math.floor(intervalMsRaw));
    };

    const handleTableChange = (ctx: EventContext): void => {
      emitTick(ctx.db.gameState.iter());
    };
    const handleTickConfigChange = (ctx: EventContext): void => {
      emitTickInterval(ctx.db.gameTickConfig.iter());
    };

    gameStateTable.onInsert(handleTableChange);
    gameStateTable.onDelete(handleTableChange);
    gameStateTable.onUpdate(handleTableChange);
    gameTickConfigTable.onInsert(handleTickConfigChange);
    gameTickConfigTable.onDelete(handleTickConfigChange);
    gameTickConfigTable.onUpdate(handleTickConfigChange);

    let listenersRemoved = false;
    const cleanupTableListeners = (): void => {
      if (listenersRemoved) {
        return;
      }
      listenersRemoved = true;
      gameStateTable.removeOnInsert(handleTableChange);
      gameStateTable.removeOnDelete(handleTableChange);
      gameStateTable.removeOnUpdate(handleTableChange);
      gameTickConfigTable.removeOnInsert(handleTickConfigChange);
      gameTickConfigTable.removeOnDelete(handleTickConfigChange);
      gameTickConfigTable.removeOnUpdate(handleTickConfigChange);
    };

    // Emit initial tick value
    const currentState = Array.from(connection.db.gameState.iter());
    emitTick(currentState);
    const currentTickConfig = Array.from(connection.db.gameTickConfig.iter());
    emitTickInterval(currentTickConfig);

    return {
      unsubscribe: () => {
        cleanupTableListeners();
      }
    };
  }

  public async subscribeToMyInstanceTick(options: {
    onUpdate: (snapshot: { instanceTick: number; instanceId: string; mapId: string } | null) => void;
  }): Promise<GameTickSubscription> {
    const connection = await this.connectionManager.ensureConnection();
    const db = connection.db as unknown as Record<string, unknown>;
    const table = (db as any).myInstanceTick ?? (db as any).my_instance_tick;
    if (!table) {
      this.logger('my_instance_tick_view_missing');
      options.onUpdate(null);
      return { unsubscribe: () => undefined };
    }

    const emit = (): void => {
      const rows = Array.from(table.iter()) as Array<Record<string, unknown>>;
      const row = rows[0];
      if (!row) {
        options.onUpdate(null);
        return;
      }
      const instanceTickRaw = Number(row.instanceTick ?? row.instance_tick ?? 0);
      const instanceId = String(row.instanceId ?? row.instance_id ?? '');
      const mapId = String(row.mapId ?? row.map_id ?? '');
      if (!Number.isSafeInteger(instanceTickRaw)) {
        this.logger('instance_tick_value_unsafe', {
          instanceTick: row.instanceTick ?? row.instance_tick ?? null,
          instanceId,
          mapId,
        });
      }
      options.onUpdate({
        instanceTick: Number.isSafeInteger(instanceTickRaw) ? instanceTickRaw : 0,
        instanceId,
        mapId,
      });
    };

    const handleChange = (): void => emit();
    table.onInsert(handleChange);
    table.onDelete(handleChange);
    table.onUpdate(handleChange);
    emit();

    return {
      unsubscribe: () => {
        table.removeOnInsert(handleChange);
        table.removeOnDelete(handleChange);
        table.removeOnUpdate(handleChange);
      },
    };
  }
}
