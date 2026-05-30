import type { Infer } from 'spacetimedb';
import {
  type ErrorContext,
  reducers
} from '../generated';
import CurrentMapRuntimeEntitiesRow from '../generated/current_map_runtime_entities_table';
import CurrentMapSceneRuntimeEntitiesRow from '../generated/current_map_scene_runtime_entities_table';
import MyPlayerRow from '../generated/my_player_table';
import MyStatusEffectsRow from '../generated/my_status_effects_table';
import VisiblePlayerIdentityRow from '../generated/visible_player_identity_table';
import VisiblePlayersRow from '../generated/visible_players_table';
import type { ConnectionManager } from '../core/ConnectionManager';
import type { ReducerClient } from '../core/ReducerClient';
import type { SubscriptionFactory, TableLike } from '../core/SubscriptionFactory';
import type { QueuedIntent } from '../../model/gamestate/GameState';
import type {
  PlayerAppearanceUpdatePayload,
  PlayerSnapshot,
  PlayerPositionUpdatePayload,
  VisiblePlayerIdentitySnapshot,
  RuntimeEntitySnapshot,
  CurrentChunkWindowRuntimeEntityRecord,
  CurrentMapSceneRuntimeEntityRecord,
  StatusEffectSnapshot,
  PlayerRosterSubscription,
  PlayerSubscriptionOptions,
  Logger
} from '../types';

type VisiblePlayersTableRow = Infer<typeof VisiblePlayersRow>;
type VisiblePlayerIdentityTableRow = Infer<typeof VisiblePlayerIdentityRow>;
type MyPlayerTableRow = Infer<typeof MyPlayerRow>;
type CurrentMapRuntimeEntitiesTableRow = Infer<typeof CurrentMapRuntimeEntitiesRow>;
type CurrentMapSceneRuntimeEntitiesTableRow = Infer<typeof CurrentMapSceneRuntimeEntitiesRow>;
type StatusEffectsTableRow = Infer<typeof MyStatusEffectsRow>;
const DEFAULT_RESOURCE_VALUE = 10_000;

export class PlayerModule {
  constructor(
    private readonly connectionManager: ConnectionManager,
    private readonly reducerClient: ReducerClient,
    private readonly subscriptionFactory: SubscriptionFactory,
    private readonly logger: Logger = () => undefined
  ) { }

  public async fetchPlayerSnapshot(playerId: string): Promise<PlayerSnapshot | null> {
    const connection = await this.connectionManager.ensureConnection();

    const myPlayerTable = this.getMyPlayerTable(connection.db as unknown as Record<string, unknown>);
    const myPlayerMatch = Array.from(myPlayerTable.iter()).find((row) => row.playerId === playerId);
    if (myPlayerMatch) {
      return this.mapMyPlayerRow(myPlayerMatch as unknown as MyPlayerTableRow);
    }

    const visiblePlayersTable = this.getVisiblePlayersTable(connection.db as unknown as Record<string, unknown>);
    const visibleMatch = Array.from(visiblePlayersTable.iter()).find((row) => row.playerId === playerId);
    if (visibleMatch) {
      return this.mapVisiblePlayerRow(visibleMatch as unknown as VisiblePlayersTableRow);
    }

    return null;
  }

  public async waitForMyPlayerSnapshot(timeoutMs = 3000, pollIntervalMs = 50): Promise<PlayerSnapshot | null> {
    const connection = await this.connectionManager.ensureConnection();
    const deadline = Date.now() + timeoutMs;

    while (Date.now() <= deadline) {
      const myPlayerRows = Array.from(
        this.getMyPlayerTable(connection.db as unknown as Record<string, unknown>).iter()
      );
      if (myPlayerRows.length > 0) {
        return this.mapMyPlayerRow(myPlayerRows[0] as unknown as MyPlayerTableRow);
      }
      await new Promise<void>((resolve) => {
        setTimeout(resolve, pollIntervalMs);
      });
    }

    return null;
  }

  public async fetchPlayersOnMap(mapId: string): Promise<PlayerSnapshot[]> {
    if (!mapId) {
      return [];
    }

    const connection = await this.connectionManager.ensureConnection();
    const rows = this.getVisiblePlayersTable(
      connection.db as unknown as Record<string, unknown>
    ).iter();
    return Array.from(rows)
      .filter((row) => row.currentMapId === mapId)
      .map((row) => this.mapVisiblePlayerRow(row as unknown as VisiblePlayersTableRow));
  }

  public async updatePlayerPosition(payload: PlayerPositionUpdatePayload): Promise<void> {
    const statusJson =
      typeof payload.statusJson === 'string'
        ? payload.statusJson
        : JSON.stringify(payload.statusJson ?? {});

    await this.reducerClient.callFireAndForget(
      'update_player_position',
      reducers.updatePlayerPosition.paramsType,
      {
        playerId: payload.playerId,
        currentInstanceId: payload.currentInstanceId,
        currentMapId: payload.currentMapId,
        mapX: payload.mapX,
        mapY: payload.mapY,
        rotation: payload.rotation,
        statusJson
      }
    );
  }

  public async setMyAppearance(payload: PlayerAppearanceUpdatePayload): Promise<void> {
    await this.reducerClient.callFireAndForget(
      'set_my_appearance',
      reducers.setMyAppearance.paramsType,
      {
        colorHex: payload.colorHex,
        accessoriesJson: payload.accessoriesJson ?? '{}',
      }
    );
  }

  public async subscribeToAllPlayers(options: PlayerSubscriptionOptions & { currentPlayerId?: string }): Promise<PlayerRosterSubscription> {
    return this.subscriptionFactory.createArraySubscription(
      {
        sql: 'SELECT * FROM visible_players',
        getTable: (db) => this.getVisiblePlayersTable(db as unknown as Record<string, unknown>),
        mapRow: (row) => this.mapVisiblePlayerRow(row as unknown as VisiblePlayersTableRow),
        sortFn: (a, b) => {
          const left = a.playerId ?? '';
          const right = b.playerId ?? '';
          return left.localeCompare(right);
        }
      },
      (rows) => {
        const payload = rows.filter((player) => Boolean(player.playerId));
        options.onUpdate(payload);
      }
    );
  }

  public async subscribeToMyPlayer(options: { onUpdate: (player: PlayerSnapshot | null) => void }): Promise<PlayerRosterSubscription> {
    return this.subscriptionFactory.createSingleRowSubscription(
      {
        sql: 'SELECT * FROM my_player',
        getTable: (db) => this.getMyPlayerTable(db as unknown as Record<string, unknown>),
        mapRow: (row) => this.mapMyPlayerRow(row as unknown as MyPlayerTableRow)
      },
      options.onUpdate
    );
  }

  public async subscribeToVisiblePlayerIdentity(
    options: { onUpdate: (players: VisiblePlayerIdentitySnapshot[]) => void }
  ): Promise<PlayerRosterSubscription> {
    return this.subscriptionFactory.createArraySubscription(
      {
        sql: 'SELECT * FROM visible_player_identity',
        getTable: (db) => this.getVisiblePlayerIdentityTable(db as unknown as Record<string, unknown>),
        mapRow: (row) => this.mapVisiblePlayerIdentityRow(row as unknown as VisiblePlayerIdentityTableRow),
        sortFn: (a, b) => a.playerId.localeCompare(b.playerId),
      },
      options.onUpdate
    );
  }

  public async subscribeToMyStatusEffects(options: { onUpdate: (effects: StatusEffectSnapshot[]) => void }): Promise<PlayerRosterSubscription> {
    return this.subscriptionFactory.createArraySubscription(
      {
        sql: 'SELECT * FROM my_status_effects',
        getTable: (db) => this.getMyStatusEffectsTable(db as unknown as Record<string, unknown>),
        mapRow: (row) => this.mapStatusEffectRow(row as unknown as StatusEffectsTableRow),
        sortFn: (a, b) => a.effectId.localeCompare(b.effectId)
      },
      options.onUpdate
    );
  }

  public async subscribeToRuntimeEntitiesForInstance(
    options: { onUpdate: (entities: RuntimeEntitySnapshot[]) => void }
  ): Promise<PlayerRosterSubscription> {
    const connection = await this.connectionManager.ensureConnection();
    const table = this.getCurrentMapRuntimeEntitiesTable(
      connection.db as unknown as Record<string, unknown>
    );
    const runtimeEntities = new Map<string, RuntimeEntitySnapshot>();
    const orderedEntityIds: string[] = [];
    let emitScheduled = false;

    const insertEntityId = (entityId: string): void => {
      let low = 0;
      let high = orderedEntityIds.length;
      while (low < high) {
        const mid = Math.floor((low + high) / 2);
        if (orderedEntityIds[mid].localeCompare(entityId) < 0) {
          low = mid + 1;
        } else {
          high = mid;
        }
      }
      if (orderedEntityIds[low] !== entityId) {
        orderedEntityIds.splice(low, 0, entityId);
      }
    };

    const flushRuntimeEntities = (): void => {
      emitScheduled = false;
      options.onUpdate(
        orderedEntityIds
          .map((entityId) => runtimeEntities.get(entityId))
          .filter((entity): entity is RuntimeEntitySnapshot => Boolean(entity))
      );
    };

    const emitRuntimeEntities = (): void => {
      if (emitScheduled) {
        return;
      }
      emitScheduled = true;
      queueMicrotask(flushRuntimeEntities);
    };

    const rebuildFromTable = (): void => {
      runtimeEntities.clear();
      orderedEntityIds.length = 0;
      for (const row of table.iter()) {
        const entity = this.mapRuntimeEntityRow(
          row as unknown as CurrentMapRuntimeEntitiesTableRow
        );
        runtimeEntities.set(entity.entityId, entity);
        insertEntityId(entity.entityId);
      }
      emitRuntimeEntities();
    };

    const handleInsert = (): void => {
      rebuildFromTable();
    };

    const handleDelete = (): void => {
      rebuildFromTable();
    };

    const handleUpdate = (): void => {
      rebuildFromTable();
    };

    table.onInsert(handleInsert);
    table.onDelete(handleDelete);
    table.onUpdate(handleUpdate);

    rebuildFromTable();

    const builder = connection.subscriptionBuilder();
    return new Promise((resolve, reject) => {
      let handle: ReturnType<typeof builder.subscribe> | null = null;
      let listenersRemoved = false;

      const cleanup = (): void => {
        if (listenersRemoved) {
          return;
        }
        listenersRemoved = true;
        table.removeOnInsert(handleInsert);
        table.removeOnDelete(handleDelete);
        table.removeOnUpdate(handleUpdate);
      };

      builder
        .onApplied(() => {
          try {
            rebuildFromTable();
            resolve({
              unsubscribe: () => {
                cleanup();
                handle?.unsubscribe();
              }
            });
          } catch (error) {
            cleanup();
            handle?.unsubscribe();
            reject(error as Error);
          }
        })
        .onError((ctx: ErrorContext) => {
          const error = ctx.event ?? new Error('Runtime entities subscription failed');
          cleanup();
          handle?.unsubscribe();
          reject(error);
        });

      handle = builder.subscribe('SELECT * FROM current_map_runtime_entities');
    });
  }

  public async subscribeToMapSceneRuntimeEntities(
    options: { onUpdate: (entities: CurrentMapSceneRuntimeEntityRecord[]) => void }
  ): Promise<PlayerRosterSubscription> {
    const connection = await this.connectionManager.ensureConnection();
    const table = this.getCurrentMapSceneRuntimeEntitiesTable(
      connection.db as unknown as Record<string, unknown>
    );

    const emitRows = (): void => {
      const rows = Array.from(table.iter())
        .map((row) => this.mapSceneRuntimeEntityRow(
          row as unknown as CurrentMapSceneRuntimeEntitiesTableRow
        ))
        .sort((left, right) => {
          const sceneOrder = left.sceneId.localeCompare(right.sceneId);
          return sceneOrder === 0 ? left.entityId.localeCompare(right.entityId) : sceneOrder;
        });
      options.onUpdate(rows);
    };

    const handleChange = (): void => {
      emitRows();
    };

    table.onInsert(handleChange);
    table.onDelete(handleChange);
    table.onUpdate(handleChange);
    emitRows();

    const builder = connection.subscriptionBuilder();
    return new Promise((resolve, reject) => {
      let handle: ReturnType<typeof builder.subscribe> | null = null;
      let listenersRemoved = false;

      const cleanup = (): void => {
        if (listenersRemoved) {
          return;
        }
        listenersRemoved = true;
        table.removeOnInsert(handleChange);
        table.removeOnDelete(handleChange);
        table.removeOnUpdate(handleChange);
      };

      builder
        .onApplied(() => {
          try {
            emitRows();
            resolve({
              unsubscribe: () => {
                cleanup();
                handle?.unsubscribe();
              }
            });
          } catch (error) {
            cleanup();
            handle?.unsubscribe();
            reject(error as Error);
          }
        })
        .onError((ctx: ErrorContext) => {
          const error = ctx.event ?? new Error('Map scene runtime entities subscription failed');
          cleanup();
          handle?.unsubscribe();
          reject(error);
        });

      handle = builder.subscribe('SELECT * FROM current_map_scene_runtime_entities');
    });
  }

  public async subscribeToChunkWindowRuntimeEntities(
    options: { onUpdate: (entities: CurrentChunkWindowRuntimeEntityRecord[]) => void }
  ): Promise<PlayerRosterSubscription> {
    const connection = await this.connectionManager.ensureConnection();
    const table = this.getCurrentChunkWindowRuntimeEntitiesTable(
      connection.db as unknown as Record<string, unknown>
    );

    const emitRows = (): void => {
      const rows = Array.from(table.iter())
        .map((row) => this.mapChunkWindowRuntimeEntityRow(
          row as unknown as Record<string, unknown>
        ))
        .sort((left, right) => {
          const yOrder = left.worldY - right.worldY;
          if (yOrder !== 0) return yOrder;
          const xOrder = left.worldX - right.worldX;
          if (xOrder !== 0) return xOrder;
          return left.entityId.localeCompare(right.entityId);
        });
      options.onUpdate(rows);
    };

    const handleChange = (): void => {
      emitRows();
    };

    table.onInsert(handleChange);
    table.onDelete(handleChange);
    table.onUpdate(handleChange);
    emitRows();

    const builder = connection.subscriptionBuilder();
    return new Promise((resolve, reject) => {
      let handle: ReturnType<typeof builder.subscribe> | null = null;
      let listenersRemoved = false;

      const cleanup = (): void => {
        if (listenersRemoved) {
          return;
        }
        listenersRemoved = true;
        table.removeOnInsert(handleChange);
        table.removeOnDelete(handleChange);
        table.removeOnUpdate(handleChange);
      };

      builder
        .onApplied(() => {
          try {
            emitRows();
            resolve({
              unsubscribe: () => {
                cleanup();
                handle?.unsubscribe();
              }
            });
          } catch (error) {
            cleanup();
            handle?.unsubscribe();
            reject(error as Error);
          }
        })
        .onError((ctx: ErrorContext) => {
          const error = ctx.event ?? new Error('Chunk window runtime entities subscription failed');
          cleanup();
          handle?.unsubscribe();
          reject(error);
        });

      handle = builder.subscribe('SELECT * FROM current_chunk_window_runtime_entities');
    });
  }

  private mapMyPlayerRow(row: MyPlayerTableRow): PlayerSnapshot {
    let status: unknown = null;
    const source = (row as any).statusJson ?? '{}';
    try {
      status = JSON.parse(source);
    } catch (error) {
      this.logger('player_status_parse_failed', {
        error: (error as Error).message,
        playerId: row.playerId
      });
      status = source;
    }

    const updatedAt = typeof row.updatedAt?.toDate === 'function' ? row.updatedAt.toDate() : new Date(0);

    let queue: QueuedIntent[] = [];
    const queueSource = (row as { queueJson?: string }).queueJson;
    if (queueSource) {
      try {
        queue = JSON.parse(queueSource) as QueuedIntent[];
      } catch (error) {
        this.logger('player_queue_parse_failed', {
          error: (error as Error).message,
          playerId: row.playerId
        });
      }
    }

    return {
      playerId: row.playerId,
      accountId: row.accountId,
      displayName: row.displayName,
      color: '#3b82f6',
      currentInstanceId: row.currentInstanceId,
      currentMapId: row.currentMapId,
      channelId: row.channelId,
      mapX: row.mapX,
      mapY: row.mapY,
      prevMapX: row.prevMapX,
      prevMapY: row.prevMapY,
      worldX: typeof (row as any).worldX === 'number' ? (row as any).worldX : row.mapX,
      worldY: typeof (row as any).worldY === 'number' ? (row as any).worldY : row.mapY,
      prevWorldX: typeof (row as any).prevWorldX === 'number' ? (row as any).prevWorldX : row.prevMapX,
      prevWorldY: typeof (row as any).prevWorldY === 'number' ? (row as any).prevWorldY : row.prevMapY,
      rotation: row.rotation,
      hp: (row as any).hp ?? DEFAULT_RESOURCE_VALUE,
      maxHp: (row as any).maxHp ?? DEFAULT_RESOURCE_VALUE,
      mana: (row as any).mana ?? DEFAULT_RESOURCE_VALUE,
      maxMana: (row as any).maxMana ?? DEFAULT_RESOURCE_VALUE,
      stamina: (row as any).stamina ?? DEFAULT_RESOURCE_VALUE,
      maxStamina: (row as any).maxStamina ?? DEFAULT_RESOURCE_VALUE,
      status,
      updatedAt,
      queue,
      inventoryCapacity: row.inventoryCapacity,
      storageCapacity: Number((row as { storageCapacity?: number }).storageCapacity ?? 100),
      moveDistance: Number((row as { moveDistance?: number }).moveDistance ?? 1),
      viewRadius: Number((row as { viewRadius?: number }).viewRadius ?? 5),
      isOnline: row.isOnline,
      isEntering: (row as any).isEntering,
      isExiting: (row as any).isExiting
    };
  }

  private mapVisiblePlayerRow(row: VisiblePlayersTableRow): PlayerSnapshot {
    let status: unknown = null;
    const source = row.statusJson ?? '{}';
    try {
      status = JSON.parse(source);
    } catch (error) {
      this.logger('player_status_parse_failed', {
        error: (error as Error).message,
        playerId: row.playerId
      });
      status = source;
    }

    const updatedAt = typeof row.updatedAt?.toDate === 'function' ? row.updatedAt.toDate() : new Date(0);

    return {
      playerId: row.playerId,
      accountId: '',
      displayName: row.displayName,
      color: '#f59e0b',
      currentInstanceId: row.currentInstanceId,
      currentMapId: row.currentMapId,
      channelId: '',
      mapX: row.mapX,
      mapY: row.mapY,
      prevMapX: row.prevMapX,
      prevMapY: row.prevMapY,
      rotation: row.rotation,
      hp: typeof (row as any).hp === 'number' ? (row as any).hp : undefined,
      maxHp: typeof (row as any).maxHp === 'number' ? (row as any).maxHp : undefined,
      mana: (row as any).mana ?? DEFAULT_RESOURCE_VALUE,
      maxMana: (row as any).maxMana ?? DEFAULT_RESOURCE_VALUE,
      stamina: typeof (row as any).stamina === 'number' ? (row as any).stamina : undefined,
      maxStamina: typeof (row as any).maxStamina === 'number' ? (row as any).maxStamina : undefined,
      status,
      updatedAt,
      queue: [],
      inventoryCapacity: 0,
      storageCapacity: 100,
      moveDistance: 1,
      viewRadius: 5,
      isOnline: row.isOnline,
      isEntering: (row as any).isEntering,
      isExiting: (row as any).isExiting
    };
  }

  private mapVisiblePlayerIdentityRow(
    row: VisiblePlayerIdentityTableRow
  ): VisiblePlayerIdentitySnapshot {
    const rowAny = row as unknown as { guildName?: string | null };
    return {
      playerId: row.playerId,
      displayName: row.displayName,
      guildName:
        typeof rowAny.guildName === 'string' && rowAny.guildName.length > 0
          ? rowAny.guildName
          : undefined,
    };
  }

  private mapRuntimeEntityRow(row: CurrentMapRuntimeEntitiesTableRow): RuntimeEntitySnapshot {
    const rowAny = row as any;
    const fallbackPosition = {
      x: typeof rowAny.mapX === 'number' ? rowAny.mapX : 0,
      y: typeof rowAny.mapY === 'number' ? rowAny.mapY : 0
    };
    let position = fallbackPosition;

    const rawPositionTile = (row as any).positionTile;
    if (typeof rawPositionTile === 'string' && rawPositionTile.length > 0) {
      try {
        const parsed = JSON.parse(rawPositionTile) as { x?: unknown; y?: unknown };
        const x = typeof parsed.x === 'number' ? parsed.x : fallbackPosition.x;
        const y = typeof parsed.y === 'number' ? parsed.y : fallbackPosition.y;
        position = { x, y };
      } catch (error) {
        this.logger('runtime_entity_position_parse_failed', {
          error: (error as Error).message,
          entityId: row.entityId
        });
      }
    }

    return {
      entityId: row.entityId,
      entityClass: rowAny.entityClass,
      entityType: row.entityType,
      displayName:
        typeof rowAny.displayName === 'string' && rowAny.displayName.length > 0
          ? rowAny.displayName
          : undefined,
      appearanceColorHex:
        typeof rowAny.appearanceColorHex === 'string' ? rowAny.appearanceColorHex : undefined,
      appearanceAccessoriesJson:
        typeof rowAny.appearanceAccessoriesJson === 'string'
          ? rowAny.appearanceAccessoriesJson
          : undefined,
      playerId:
        typeof rowAny.playerId === 'string'
          ? rowAny.playerId
          : rowAny.entityClass === 'player' || row.entityType === 'player'
            ? row.entityId
            : null,
      mapX: typeof rowAny.mapX === 'number' ? rowAny.mapX : position.x,
      mapY: typeof rowAny.mapY === 'number' ? rowAny.mapY : position.y,
      prevMapX: typeof rowAny.prevMapX === 'number' ? rowAny.prevMapX : undefined,
      prevMapY: typeof rowAny.prevMapY === 'number' ? rowAny.prevMapY : undefined,
      worldX: typeof rowAny.worldX === 'number' ? rowAny.worldX : undefined,
      worldY: typeof rowAny.worldY === 'number' ? rowAny.worldY : undefined,
      prevWorldX: typeof rowAny.prevWorldX === 'number' ? rowAny.prevWorldX : undefined,
      prevWorldY: typeof rowAny.prevWorldY === 'number' ? rowAny.prevWorldY : undefined,
      rotation: typeof rowAny.rotation === 'number' ? rowAny.rotation : 180,
      hp: typeof rowAny.hp === 'number' ? rowAny.hp : undefined,
      maxHp: typeof rowAny.maxHp === 'number' ? rowAny.maxHp : undefined,
      mana: typeof rowAny.mana === 'number' ? rowAny.mana : undefined,
      maxMana: typeof rowAny.maxMana === 'number' ? rowAny.maxMana : undefined,
      stamina: typeof rowAny.stamina === 'number' ? rowAny.stamina : undefined,
      maxStamina: typeof rowAny.maxStamina === 'number' ? rowAny.maxStamina : undefined,
      mobInventoryValue: typeof rowAny.mobInventoryValue === 'number' ? rowAny.mobInventoryValue : null,
      mobInventoryItemsJson:
        typeof rowAny.mobInventoryItemsJson === 'string' ? rowAny.mobInventoryItemsJson : null,
      isEntering: rowAny.isEntering,
      isExiting: rowAny.isExiting,
      position
    };
  }

  private mapSceneRuntimeEntityRow(
    row: CurrentMapSceneRuntimeEntitiesTableRow
  ): CurrentMapSceneRuntimeEntityRecord {
    const entity = this.mapRuntimeEntityRow(row as unknown as CurrentMapRuntimeEntitiesTableRow);
    const rowAny = row as any;
    return {
      ...entity,
      sceneId: String(rowAny.sceneId ?? ''),
      role: String(rowAny.role ?? ''),
      portalId: rowAny.portalId == null ? null : String(rowAny.portalId),
      sourceMapId: rowAny.sourceMapId == null ? null : String(rowAny.sourceMapId),
      sourcePortalX: rowAny.sourcePortalX == null ? null : Number(rowAny.sourcePortalX),
      sourcePortalY: rowAny.sourcePortalY == null ? null : Number(rowAny.sourcePortalY),
      direction: rowAny.direction == null ? null : String(rowAny.direction),
      mapId: String(rowAny.mapId ?? ''),
      instanceId: String(rowAny.instanceId ?? ''),
      originX: Number(rowAny.originX ?? 0),
      originY: Number(rowAny.originY ?? 0),
      worldX: Number(rowAny.worldX ?? entity.mapX ?? entity.position.x),
      worldY: Number(rowAny.worldY ?? entity.mapY ?? entity.position.y),
      prevWorldX: typeof rowAny.prevWorldX === 'number' ? rowAny.prevWorldX : entity.prevMapX,
      prevWorldY: typeof rowAny.prevWorldY === 'number' ? rowAny.prevWorldY : entity.prevMapY,
    };
  }

  private mapChunkWindowRuntimeEntityRow(
    rowAny: Record<string, unknown>
  ): CurrentChunkWindowRuntimeEntityRecord {
    const chunkX = Number(rowAny.chunkX ?? rowAny.chunk_x ?? 0);
    const chunkY = Number(rowAny.chunkY ?? rowAny.chunk_y ?? 0);
    const localX = Number(rowAny.localX ?? rowAny.local_x ?? 0);
    const localY = Number(rowAny.localY ?? rowAny.local_y ?? 0);
    const worldX = (chunkX * 32) + localX;
    const worldY = (chunkY * 32) + localY;
    const prevChunkXRaw = rowAny.prevChunkX ?? rowAny.prev_chunk_x;
    const prevChunkYRaw = rowAny.prevChunkY ?? rowAny.prev_chunk_y;
    const prevLocalXRaw = rowAny.prevLocalX ?? rowAny.prev_local_x;
    const prevLocalYRaw = rowAny.prevLocalY ?? rowAny.prev_local_y;
    const prevWorldX = (
      typeof prevChunkXRaw === 'number'
      && typeof prevLocalXRaw === 'number'
    ) ? (prevChunkXRaw * 32) + prevLocalXRaw : undefined;
    const prevWorldY = (
      typeof prevChunkYRaw === 'number'
      && typeof prevLocalYRaw === 'number'
    ) ? (prevChunkYRaw * 32) + prevLocalYRaw : undefined;
    const entityType = String(rowAny.entityType ?? rowAny.entity_type ?? 'mob');
    const entityClass = String(rowAny.entityClass ?? rowAny.entity_class ?? entityType);
    return {
      entityId: String(rowAny.entityId ?? rowAny.entity_id ?? ''),
      entityClass,
      entityType,
      displayName: String(rowAny.displayName ?? rowAny.display_name ?? ''),
      appearanceColorHex:
        typeof (rowAny.appearanceColorHex ?? rowAny.appearance_color_hex) === 'string'
          ? String(rowAny.appearanceColorHex ?? rowAny.appearance_color_hex)
          : undefined,
      appearanceAccessoriesJson:
        typeof (rowAny.appearanceAccessoriesJson ?? rowAny.appearance_accessories_json) === 'string'
          ? String(rowAny.appearanceAccessoriesJson ?? rowAny.appearance_accessories_json)
          : undefined,
      playerId:
        typeof (rowAny.playerId ?? rowAny.player_id) === 'string'
          ? String(rowAny.playerId ?? rowAny.player_id)
          : null,
      mapX: localX,
      mapY: localY,
      prevMapX: typeof prevLocalXRaw === 'number' ? prevLocalXRaw : undefined,
      prevMapY: typeof prevLocalYRaw === 'number' ? prevLocalYRaw : undefined,
      position: { x: localX, y: localY },
      rotation: Number(rowAny.rotation ?? 180),
      hp: typeof rowAny.hp === 'number' ? rowAny.hp : undefined,
      maxHp: typeof (rowAny.maxHp ?? rowAny.max_hp) === 'number' ? Number(rowAny.maxHp ?? rowAny.max_hp) : undefined,
      mana: typeof rowAny.mana === 'number' ? rowAny.mana : undefined,
      maxMana: typeof (rowAny.maxMana ?? rowAny.max_mana) === 'number' ? Number(rowAny.maxMana ?? rowAny.max_mana) : undefined,
      stamina: typeof rowAny.stamina === 'number' ? rowAny.stamina : undefined,
      maxStamina: typeof (rowAny.maxStamina ?? rowAny.max_stamina) === 'number' ? Number(rowAny.maxStamina ?? rowAny.max_stamina) : undefined,
      mobInventoryValue:
        typeof (rowAny.mobInventoryValue ?? rowAny.mob_inventory_value) === 'number'
          ? Number(rowAny.mobInventoryValue ?? rowAny.mob_inventory_value)
          : null,
      mobInventoryItemsJson:
        typeof (rowAny.mobInventoryItemsJson ?? rowAny.mob_inventory_items_json) === 'string'
          ? String(rowAny.mobInventoryItemsJson ?? rowAny.mob_inventory_items_json)
          : null,
      isExiting: (rowAny.isExiting ?? rowAny.is_exiting) === true,
      mapId: String(rowAny.mapId ?? rowAny.map_id ?? ''),
      instanceId: String(rowAny.instanceId ?? rowAny.instance_id ?? ''),
      role: String(rowAny.role ?? 'adjacent'),
      chunkX,
      chunkY,
      localX,
      localY,
      worldX,
      worldY,
      prevWorldX,
      prevWorldY,
    };
  }

  private mapStatusEffectRow(row: StatusEffectsTableRow): StatusEffectSnapshot {
    const rowAny = row as any;
    const expiresRaw = rowAny.expiresAtTick ?? rowAny.expires_at_tick ?? null;
    return {
      effectId: row.effectId,
      effectType: row.effectType,
      sourceId: row.sourceId,
      targetId: row.targetId,
      skillId: row.skillId,
      damage: row.damage,
      expiresAtTick: expiresRaw == null ? null : Number(expiresRaw)
    };
  }

  private getCurrentMapRuntimeEntitiesTable(db: Record<string, unknown>): TableLike<CurrentMapRuntimeEntitiesTableRow> {
    return this.getGeneratedTable(
      db,
      'currentMapRuntimeEntities',
      'current_map_runtime_entities',
      'current_map_runtime_entities'
    );
  }

  private getCurrentMapSceneRuntimeEntitiesTable(
    db: Record<string, unknown>
  ): TableLike<CurrentMapSceneRuntimeEntitiesTableRow> {
    return this.getGeneratedTable(
      db,
      'currentMapSceneRuntimeEntities',
      'current_map_scene_runtime_entities',
      'current_map_scene_runtime_entities'
    );
  }

  private getCurrentChunkWindowRuntimeEntitiesTable(
    db: Record<string, unknown>
  ): TableLike<Record<string, unknown>> {
    return this.getGeneratedTable(
      db,
      'currentChunkWindowRuntimeEntities',
      'current_chunk_window_runtime_entities',
      'current_chunk_window_runtime_entities'
    );
  }

  private getVisiblePlayerIdentityTable(
    db: Record<string, unknown>
  ): TableLike<VisiblePlayerIdentityTableRow> {
    return this.getGeneratedTable(
      db,
      'visiblePlayerIdentity',
      'visible_player_identity',
      'visible_player_identity'
    );
  }

  private getMyPlayerTable(db: Record<string, unknown>): TableLike<MyPlayerTableRow> {
    return this.getGeneratedTable(db, 'myPlayer', 'my_player', 'my_player');
  }

  private getVisiblePlayersTable(db: Record<string, unknown>): TableLike<VisiblePlayersTableRow> {
    return this.getGeneratedTable(db, 'visiblePlayers', 'visible_players', 'visible_players');
  }

  private getMyStatusEffectsTable(db: Record<string, unknown>): TableLike<StatusEffectsTableRow> {
    return this.getGeneratedTable(db, 'myStatusEffects', 'my_status_effects', 'my_status_effects');
  }

  private getGeneratedTable<TRow>(
    db: Record<string, unknown>,
    camelCaseName: string,
    snakeCaseName: string,
    viewName: string
  ): TableLike<TRow> {
    const table = (db[camelCaseName] ?? db[snakeCaseName]) as TableLike<TRow> | undefined;
    if (!table) {
      throw new Error(`${viewName} view accessor is unavailable in generated bindings`);
    }
    return table;
  }
}
