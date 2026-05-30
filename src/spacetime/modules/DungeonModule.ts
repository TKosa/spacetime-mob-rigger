import { reducers } from '../generated';
import type { ConnectionManager } from '../core/ConnectionManager';
import type { ReducerClient } from '../core/ReducerClient';
import type { Logger } from '../types';

export class DungeonModule {
  constructor(
    private readonly connectionManager: ConnectionManager,
    private readonly reducerClient: ReducerClient,
    private readonly logger: Logger = () => undefined
  ) {}

  public async enterDungeon(dungeonId: string): Promise<void> {
    await this.reducerClient.callAndConfirm({
      reducerName: 'enter_dungeon',
      paramsType: reducers.enterDungeon.paramsType,
      args: { dungeonId },
      failureMessage: 'Failed to enter dungeon'
    });
  }
}
