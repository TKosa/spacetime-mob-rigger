import { reducers } from '../generated';
import type { ConnectionManager } from '../core/ConnectionManager';
import type { ReducerClient } from '../core/ReducerClient';
import type { RegisterPlayerPayload, LoginPayload, Logger } from '../types';

export class AuthModule {
  constructor(
    private readonly connectionManager: ConnectionManager,
    private readonly reducerClient: ReducerClient,
    private readonly logger: Logger = () => undefined
  ) {}

  public async registerPlayer(payload: RegisterPlayerPayload): Promise<void> {
    await this.reducerClient.callAndConfirm({
      reducerName: 'register_player',
      paramsType: reducers.registerPlayer.paramsType,
      args: {
        playerId: payload.playerId,
        username: payload.username,
        password: payload.password,
        displayName: payload.displayName ?? null
      },
      failureMessage: 'Registration failed'
    });
  }

  public async login(payload: LoginPayload): Promise<void> {
    await this.reducerClient.callAndConfirm({
      reducerName: 'login',
      paramsType: reducers.login.paramsType,
      args: {
        username: payload.username,
        password: payload.password
      },
      failureMessage: 'Login failed'
    });
    this.connectionManager.startSessionHeartbeat();
  }

  public resumeSessionHeartbeat(): void {
    this.connectionManager.startSessionHeartbeat();
  }

  public async refreshSessionLease(): Promise<void> {
    try {
      await this.reducerClient.callFireAndForget(
        'refresh_session_lease',
        reducers.refreshSessionLease.paramsType,
        {}
      );
    } catch (error) {
      const message = error instanceof Error ? error.message : '';
      if (this.isExpectedUnauthenticatedError(message)) {
        return;
      }
      throw error;
    }
    this.connectionManager.startSessionHeartbeat();
  }

  public async logout(): Promise<void> {
    this.connectionManager.stopSessionHeartbeat();
    await this.reducerClient.callFireAndForget(
      'logout',
      reducers.logout.paramsType,
      {}
    );
  }

  private isExpectedUnauthenticatedError(message: string): boolean {
    const normalized = message.toLowerCase();
    return (
      normalized === 'not logged in' ||
      normalized.includes('not logged in') ||
      normalized.includes('no auth session') ||
      normalized.includes('no active gameplay session')
    );
  }
}
