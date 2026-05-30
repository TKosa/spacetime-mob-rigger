import type { Infer } from 'spacetimedb';
import { MyInteractionResponseRow, type ErrorContext } from '../generated';
import type { ConnectionManager } from '../core/ConnectionManager';
import type { ReducerClient } from '../core/ReducerClient';
import { reducers } from '../generated';
import type { InteractionResponseRecord, Logger } from '../types';

type MyInteractionResponseTableRow = Infer<typeof MyInteractionResponseRow>;

export class InteractionModule {
  constructor(
    private readonly connectionManager: ConnectionManager,
    private readonly reducerClient: ReducerClient,
    private readonly logger: Logger = () => undefined
  ) {}

  public async buyMarketStallItem(itemId: string, quantity: number): Promise<void> {
    await this.reducerClient.callAndConfirm({
      reducerName: 'buy_market_stall_item',
      paramsType: reducers.buyMarketStallItem.paramsType,
      args: { itemId, quantity },
      failureMessage: 'Failed to buy market stall item'
    });
  }

  public async executeCraft(
    objectId: string,
    inputs: Array<{ itemId: string; instanceId: string; quantity: number }>
  ): Promise<void> {
    await this.reducerClient.callAndConfirm({
      reducerName: 'execute_craft',
      paramsType: reducers.executeCraft.paramsType,
      args: {
        objectId,
        inputs: inputs.map(i => ({ itemId: i.itemId, instanceId: i.instanceId, quantity: i.quantity })),
      },
      failureMessage: 'Craft failed',
    });
  }

  public async subscribeToInteractionResponses(
    onResponse: (response: InteractionResponseRecord) => void
  ): Promise<{ unsubscribe: () => void }> {
    const connection = await this.connectionManager.ensureConnection();
    const responseView = connection.db.myInteractionResponse;

    if (!responseView) {
      this.logger('my_interaction_response view not available yet - bindings need regeneration');
      return { unsubscribe: () => {} };
    }

    let latestSeenResponseId = 0;

    const toRecord = (row: MyInteractionResponseTableRow): InteractionResponseRecord => ({
      responseId: Number(row.responseId ?? 0),
      kind: row.kind,
      payloadJson: String((row as MyInteractionResponseTableRow & { payloadJson?: string | null }).payloadJson ?? ''),
      createdAt: typeof row.createdAt?.toDate === 'function' ? row.createdAt.toDate() : new Date(0),
    });

    const handleRow = (row: MyInteractionResponseTableRow): void => {
      const record = toRecord(row);
      if (!Number.isFinite(record.responseId) || record.responseId <= latestSeenResponseId) {
        return;
      }
      latestSeenResponseId = record.responseId;
      onResponse(record);
    };

    const handleInsert = (_ctx: unknown, row: MyInteractionResponseTableRow): void => {
      handleRow(row);
    };

    const handleUpdate = (_ctx: unknown, row: MyInteractionResponseTableRow): void => {
      handleRow(row);
    };

    responseView.onInsert(handleInsert);
    responseView.onUpdate(handleUpdate);

    const builder = connection.subscriptionBuilder();
    const sql = 'SELECT * FROM my_interaction_response';

    return new Promise((resolve, reject) => {
      let handle: ReturnType<typeof builder.subscribe> | null = null;
      let listenersRemoved = false;

      const cleanup = (): void => {
        if (listenersRemoved) {
          return;
        }
        listenersRemoved = true;
        responseView.removeOnInsert(handleInsert);
        responseView.removeOnUpdate(handleUpdate);
      };

      builder
        .onApplied(() => {
          try {
            for (const row of responseView.iter()) {
              latestSeenResponseId = Math.max(latestSeenResponseId, Number(row.responseId ?? 0));
            }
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
          const error = ctx.event ?? new Error('Interaction response subscription failed');
          cleanup();
          handle?.unsubscribe();
          reject(error);
        });

      handle = builder.subscribe(sql);
    });
  }
}
