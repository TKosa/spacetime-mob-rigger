import { reducers, type ErrorContext } from '../generated';
import type { ConnectionManager } from '../core/ConnectionManager';
import type { ReducerClient } from '../core/ReducerClient';
import type { Logger } from '../types';

export interface BarricadeRoomSnapshot {
  readonly roomId: string;
  readonly instanceId: string;
  readonly mapId: string;
  readonly status: string;
  readonly hostPlayerId: string;
  readonly hostEntityId: string;
  readonly hostDisplayName: string;
  readonly hostX: number;
  readonly hostY: number;
  readonly joinerPlayerId: string | null;
  readonly joinerEntityId: string | null;
  readonly joinerDisplayName: string | null;
  readonly rematchRequestByPlayerId: string | null;
  readonly rematchRequestSentAt: Date | null;
  readonly startRequestByPlayerId: string | null;
  readonly startRequestSentAt: Date | null;
  readonly clockBaseSeconds: number;
  readonly clockIncrementSeconds: number;
  readonly redTimeRemainingMs: number;
  readonly blueTimeRemainingMs: number;
  readonly turnStartedAt: Date | null;
  readonly currentTurnColor: string;
  readonly winnerColor: string | null;
  readonly positionsJson: string;
  readonly remainingWallsJson: string;
  readonly blockedEdgesJson: string;
  readonly placedWallsJson: string;
  readonly moveLogJson: string;
  readonly updatedAt: Date;
}

export interface BarricadeRoomMessageSnapshot {
  readonly messageId: string;
  readonly roomId: string;
  readonly senderPlayerId: string;
  readonly senderDisplayName: string;
  readonly messageText: string;
  readonly createdAt: Date;
}

export class BarricadeModule {
  constructor(
    private readonly connectionManager: ConnectionManager,
    private readonly reducerClient: ReducerClient,
    private readonly logger: Logger = () => undefined
  ) {}

  public async joinRoomByHostEntity(hostEntityId: string): Promise<void> {
    await this.reducerClient.callAndConfirm({
      reducerName: 'join_barricade_room_by_host',
      paramsType: reducers.joinBarricadeRoomByHost.paramsType,
      args: { hostEntityId },
      failureMessage: 'Failed to join Barricade room',
    });
  }

  public async movePawn(roomId: string, row: number, col: number): Promise<void> {
    await this.reducerClient.callAndConfirm({
      reducerName: 'barricade_move_pawn',
      paramsType: reducers.barricadeMovePawn.paramsType,
      args: { roomId, row, col },
      failureMessage: 'Failed to submit Barricade move',
    });
  }

  public async requestMatchStart(
    roomId: string,
    baseSeconds: number,
    incrementSeconds: number
  ): Promise<void> {
    await this.reducerClient.callAndConfirm({
      reducerName: 'request_barricade_match_start',
      paramsType: reducers.requestBarricadeMatchStart.paramsType,
      args: { roomId, baseSeconds, incrementSeconds },
      failureMessage: 'Failed to request Barricade match start',
    });
  }

  public async requestRematch(roomId: string): Promise<void> {
    await this.reducerClient.callAndConfirm({
      reducerName: 'request_barricade_rematch',
      paramsType: reducers.requestBarricadeRematch.paramsType,
      args: { roomId },
      failureMessage: 'Failed to request Barricade rematch',
    });
  }

  public async respondToRematchRequest(roomId: string, accept: boolean): Promise<void> {
    await this.reducerClient.callAndConfirm({
      reducerName: 'respond_barricade_rematch_request',
      paramsType: reducers.respondBarricadeRematchRequest.paramsType,
      args: { roomId, accept },
      failureMessage: 'Failed to respond to Barricade rematch request',
    });
  }

  public async kickParticipant(roomId: string, playerId: string): Promise<void> {
    await this.reducerClient.callAndConfirm({
      reducerName: 'kick_barricade_room_participant',
      paramsType: reducers.kickBarricadeRoomParticipant.paramsType,
      args: { roomId, playerId },
      failureMessage: 'Failed to kick Barricade room participant',
    });
  }

  public async respondToMatchStartRequest(roomId: string, accept: boolean): Promise<void> {
    await this.reducerClient.callAndConfirm({
      reducerName: 'respond_barricade_match_start_request',
      paramsType: reducers.respondBarricadeMatchStartRequest.paramsType,
      args: { roomId, accept },
      failureMessage: 'Failed to respond to Barricade match start request',
    });
  }

  public async placeWall(
    roomId: string,
    orientation: 'h' | 'v',
    row: number,
    col: number
  ): Promise<void> {
    await this.reducerClient.callAndConfirm({
      reducerName: 'barricade_place_wall',
      paramsType: reducers.barricadePlaceWall.paramsType,
      args: { roomId, orientation, row, col },
      failureMessage: 'Failed to place Barricade wall',
    });
  }

  public async closeRoom(roomId: string): Promise<void> {
    await this.reducerClient.callAndConfirm({
      reducerName: 'close_barricade_room',
      paramsType: reducers.closeBarricadeRoom.paramsType,
      args: { roomId },
      failureMessage: 'Failed to close Barricade room',
    });
  }

  public async forfeitRoom(roomId: string): Promise<void> {
    await this.reducerClient.callAndConfirm({
      reducerName: 'forfeit_barricade_room',
      paramsType: reducers.forfeitBarricadeRoom.paramsType,
      args: { roomId },
      failureMessage: 'Failed to forfeit Barricade room',
    });
  }

  public async sendRoomMessage(roomId: string, message: string): Promise<void> {
    await this.reducerClient.callAndConfirm({
      reducerName: 'send_barricade_room_message',
      paramsType: reducers.sendBarricadeRoomMessage.paramsType,
      args: { roomId, message },
      failureMessage: 'Failed to send Barricade chat message',
    });
  }

  public async subscribeToVisibleRooms(
    onUpdate: (rooms: BarricadeRoomSnapshot[]) => void
  ): Promise<{ unsubscribe: () => void }> {
    const connection = await this.connectionManager.ensureConnection();
    type SubscribableTable = {
      iter(): Iterable<unknown>;
      onInsert(handler: (...args: unknown[]) => void): void;
      onDelete(handler: (...args: unknown[]) => void): void;
      onUpdate(handler: (...args: unknown[]) => void): void;
      removeOnInsert(handler: (...args: unknown[]) => void): void;
      removeOnDelete(handler: (...args: unknown[]) => void): void;
      removeOnUpdate(handler: (...args: unknown[]) => void): void;
    };
    const table =
      (connection.db as unknown as Record<string, SubscribableTable | undefined>)
        .myVisibleBarricadeRooms
      ?? (connection.db as unknown as Record<string, SubscribableTable | undefined>)
        .my_visible_barricade_rooms;
    if (!table) {
      this.logger('my_visible_barricade_rooms view not available yet - bindings need regeneration');
      return { unsubscribe: () => {} };
    }

    const mapRow = (rowRaw: unknown): BarricadeRoomSnapshot => {
      const row = rowRaw as Record<string, unknown>;
      return {
        roomId: String(row.roomId ?? row.room_id ?? ''),
        instanceId: String(row.instanceId ?? row.instance_id ?? ''),
        mapId: String(row.mapId ?? row.map_id ?? ''),
        status: String(row.status ?? ''),
        hostPlayerId: String(row.hostPlayerId ?? row.host_player_id ?? ''),
        hostEntityId: String(row.hostEntityId ?? row.host_entity_id ?? ''),
        hostDisplayName: String(row.hostDisplayName ?? row.host_display_name ?? ''),
        hostX: Number(row.hostX ?? row.host_x ?? 0),
        hostY: Number(row.hostY ?? row.host_y ?? 0),
        joinerPlayerId: (row.joinerPlayerId ?? row.joiner_player_id ?? null) as string | null,
        joinerEntityId: (row.joinerEntityId ?? row.joiner_entity_id ?? null) as string | null,
        joinerDisplayName: (row.joinerDisplayName ?? row.joiner_display_name ?? null) as string | null,
        rematchRequestByPlayerId:
          (row.rematchRequestByPlayerId ?? row.rematch_request_by_player_id ?? null) as string | null,
        rematchRequestSentAt:
          typeof (row.rematchRequestSentAt as { toDate?: () => Date } | undefined)?.toDate === 'function'
            ? (row.rematchRequestSentAt as { toDate: () => Date }).toDate()
            : typeof (row.rematch_request_sent_at as { toDate?: () => Date } | undefined)?.toDate
                === 'function'
              ? (row.rematch_request_sent_at as { toDate: () => Date }).toDate()
              : null,
        startRequestByPlayerId:
          (row.startRequestByPlayerId ?? row.start_request_by_player_id ?? null) as string | null,
        startRequestSentAt:
          typeof (row.startRequestSentAt as { toDate?: () => Date } | undefined)?.toDate === 'function'
            ? (row.startRequestSentAt as { toDate: () => Date }).toDate()
            : typeof (row.start_request_sent_at as { toDate?: () => Date } | undefined)?.toDate
                === 'function'
              ? (row.start_request_sent_at as { toDate: () => Date }).toDate()
              : null,
        clockBaseSeconds: Number(row.clockBaseSeconds ?? row.clock_base_seconds ?? 300),
        clockIncrementSeconds: Number(row.clockIncrementSeconds ?? row.clock_increment_seconds ?? 2),
        redTimeRemainingMs: Number(row.redTimeRemainingMs ?? row.red_time_remaining_ms ?? 0),
        blueTimeRemainingMs: Number(row.blueTimeRemainingMs ?? row.blue_time_remaining_ms ?? 0),
        turnStartedAt:
          typeof (row.turnStartedAt as { toDate?: () => Date } | undefined)?.toDate === 'function'
            ? (row.turnStartedAt as { toDate: () => Date }).toDate()
            : typeof (row.turn_started_at as { toDate?: () => Date } | undefined)?.toDate === 'function'
              ? (row.turn_started_at as { toDate: () => Date }).toDate()
              : null,
        currentTurnColor: String(row.currentTurnColor ?? row.current_turn_color ?? ''),
        winnerColor: (row.winnerColor ?? row.winner_color ?? null) as string | null,
        positionsJson: String(row.positionsJson ?? row.positions_json ?? '{}'),
        remainingWallsJson: String(row.remainingWallsJson ?? row.remaining_walls_json ?? '{}'),
        blockedEdgesJson: String(row.blockedEdgesJson ?? row.blocked_edges_json ?? '[]'),
        placedWallsJson: String(row.placedWallsJson ?? row.placed_walls_json ?? '[]'),
        moveLogJson: String(row.moveLogJson ?? row.move_log_json ?? '[]'),
        updatedAt:
          typeof (row.updatedAt as { toDate?: () => Date } | undefined)?.toDate === 'function'
            ? (row.updatedAt as { toDate: () => Date }).toDate()
            : typeof (row.updated_at as { toDate?: () => Date } | undefined)?.toDate === 'function'
              ? (row.updated_at as { toDate: () => Date }).toDate()
              : new Date(0),
      };
    };

    const emit = (): void => {
      const rows = Array.from(table.iter()).map(mapRow);
      rows.sort((a, b) => a.roomId.localeCompare(b.roomId));
      onUpdate(rows);
    };

    const handleInsert = (): void => emit();
    const handleDelete = (): void => emit();
    const handleUpdate = (): void => emit();

    table.onInsert(handleInsert);
    table.onDelete(handleDelete);
    table.onUpdate(handleUpdate);

    const builder = connection.subscriptionBuilder();
    return new Promise((resolve, reject) => {
      let handle: ReturnType<typeof builder.subscribe> | null = null;
      let listenersRemoved = false;

      const cleanup = (): void => {
        if (listenersRemoved) return;
        listenersRemoved = true;
        table.removeOnInsert(handleInsert);
        table.removeOnDelete(handleDelete);
        table.removeOnUpdate(handleUpdate);
      };

      builder
        .onApplied(() => {
          try {
            emit();
            resolve({
              unsubscribe: () => {
                cleanup();
                handle?.unsubscribe();
              },
            });
          } catch (error) {
            cleanup();
            handle?.unsubscribe();
            reject(error as Error);
          }
        })
        .onError((ctx: ErrorContext) => {
          cleanup();
          handle?.unsubscribe();
          reject(ctx.event ?? new Error('Barricade subscription failed'));
        });

      handle = builder.subscribe('SELECT * FROM my_visible_barricade_rooms');
    });
  }

  public async subscribeToVisibleRoomMessages(
    onUpdate: (messages: BarricadeRoomMessageSnapshot[]) => void
  ): Promise<{ unsubscribe: () => void }> {
    const connection = await this.connectionManager.ensureConnection();
    type SubscribableTable = {
      iter(): Iterable<unknown>;
      onInsert(handler: (...args: unknown[]) => void): void;
      onDelete(handler: (...args: unknown[]) => void): void;
      onUpdate(handler: (...args: unknown[]) => void): void;
      removeOnInsert(handler: (...args: unknown[]) => void): void;
      removeOnDelete(handler: (...args: unknown[]) => void): void;
      removeOnUpdate(handler: (...args: unknown[]) => void): void;
    };
    const table =
      (connection.db as unknown as Record<string, SubscribableTable | undefined>)
        .myVisibleBarricadeRoomMessages
      ?? (connection.db as unknown as Record<string, SubscribableTable | undefined>)
        .my_visible_barricade_room_messages;
    if (!table) {
      this.logger(
        'my_visible_barricade_room_messages view not available yet - bindings need regeneration'
      );
      return { unsubscribe: () => {} };
    }

    const mapRow = (rowRaw: unknown): BarricadeRoomMessageSnapshot => {
      const row = rowRaw as Record<string, unknown>;
      return {
        messageId: String(row.messageId ?? row.message_id ?? ''),
        roomId: String(row.roomId ?? row.room_id ?? ''),
        senderPlayerId: String(row.senderPlayerId ?? row.sender_player_id ?? ''),
        senderDisplayName: String(row.senderDisplayName ?? row.sender_display_name ?? ''),
        messageText: String(row.messageText ?? row.message_text ?? ''),
        createdAt:
          typeof (row.createdAt as { toDate?: () => Date } | undefined)?.toDate === 'function'
            ? (row.createdAt as { toDate: () => Date }).toDate()
            : typeof (row.created_at as { toDate?: () => Date } | undefined)?.toDate === 'function'
              ? (row.created_at as { toDate: () => Date }).toDate()
              : new Date(0),
      };
    };

    const emit = (): void => {
      const rows = Array.from(table.iter()).map(mapRow);
      rows.sort(
        (a, b) => a.createdAt.getTime() - b.createdAt.getTime() || a.messageId.localeCompare(b.messageId)
      );
      onUpdate(rows);
    };

    const handleInsert = (): void => emit();
    const handleDelete = (): void => emit();
    const handleUpdate = (): void => emit();

    table.onInsert(handleInsert);
    table.onDelete(handleDelete);
    table.onUpdate(handleUpdate);

    const builder = connection.subscriptionBuilder();
    return new Promise((resolve, reject) => {
      let handle: ReturnType<typeof builder.subscribe> | null = null;
      let listenersRemoved = false;

      const cleanup = (): void => {
        if (listenersRemoved) return;
        listenersRemoved = true;
        table.removeOnInsert(handleInsert);
        table.removeOnDelete(handleDelete);
        table.removeOnUpdate(handleUpdate);
      };

      builder
        .onApplied(() => {
          try {
            emit();
            resolve({
              unsubscribe: () => {
                cleanup();
                handle?.unsubscribe();
              },
            });
          } catch (error) {
            cleanup();
            handle?.unsubscribe();
            reject(error as Error);
          }
        })
        .onError((ctx: ErrorContext) => {
          cleanup();
          handle?.unsubscribe();
          reject(ctx.event ?? new Error('Barricade room messages subscription failed'));
        });

      handle = builder.subscribe('SELECT * FROM my_visible_barricade_room_messages');
    });
  }
}
