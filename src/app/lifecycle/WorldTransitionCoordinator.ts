import type { GameState } from '../../model/gamestate/GameState';
import type { PlayerSnapshot } from '../../spacetime/SpaceTimeClient';
import { logTransitionDebug } from './transitionDebug';

export type WorldTransitionState =
  | 'steady'
  | 'streaming_adopt';

interface WorldTransitionCoordinatorOptions {
  gameState: GameState;
  runtimeConfig: { instanceId: string };
  getLatestSnapshot: () => PlayerSnapshot | null;
  tryAdoptStreamedOverworldMap: (player: PlayerSnapshot) => boolean;
  performMapFadeTransition: () => Promise<void>;
  onMapSyncError?: (error: unknown) => void;
}

export class WorldTransitionCoordinator {
  private static readonly DEBUG_WORLD_CONTINUITY = true;
  private state: WorldTransitionState = 'steady';
  private mapResyncInFlight = false;
  private deferredMapResyncTimer: number | null = null;
  private lastDeferredTargetKey: string | null = null;

  public constructor(private readonly options: WorldTransitionCoordinatorOptions) {}

  public getState(): WorldTransitionState {
    return this.state;
  }

  public dispose(): void {
    if (this.deferredMapResyncTimer !== null) {
      window.clearTimeout(this.deferredMapResyncTimer);
      this.deferredMapResyncTimer = null;
    }
    this.lastDeferredTargetKey = null;
    this.setState('steady', 'dispose');
  }

  public onChunkWindowUpdated(): void {
    if (this.mapResyncInFlight || this.options.gameState.getIsTransitioning() || this.state !== 'steady') {
      return;
    }
    const latest = this.options.getLatestSnapshot();
    if (!latest) {
      return;
    }
    if (this.options.gameState.getMap().mapKind !== 'overworld') {
      return;
    }
    this.setState('streaming_adopt', 'chunkWindowUpdated');
    if (this.options.tryAdoptStreamedOverworldMap(latest)) {
      this.setState('steady', 'streamed scene adopted from map scenes update');
    } else {
      this.setState('steady', 'streamed scene adoption failed on map scenes update');
    }
  }

  public async syncToAuthoritativeMap(player: PlayerSnapshot): Promise<void> {
    if (this.mapResyncInFlight || this.options.gameState.getIsTransitioning()) {
      return;
    }

    this.setState('streaming_adopt', 'syncToAuthoritativeMap');
    if (this.options.tryAdoptStreamedOverworldMap(player)) {
      this.clearDeferredResyncTimer();
      this.lastDeferredTargetKey = null;
      this.setState('steady', 'streamed scene adopted from authoritative player state');
      return;
    }

    if (this.shouldDeferOverworldSync(player)) {
      if (WorldTransitionCoordinator.DEBUG_WORLD_CONTINUITY) {
        console.warn('[WORLDDBG transition] deferred overworld sync', {
          expectation: 'EXPECTATION: continuous overworld should usually adopt streamed scene quickly without repeated defers.',
          instanceId: player.currentInstanceId,
          mapId: player.currentMapId,
        });
      }
      this.scheduleDeferredAuthoritativeMapSync(player);
      this.setState('steady', 'deferred streamed adoption retry scheduled');
      return;
    }

    // Overworld movement is streamed; do not fall back to map fade/reload.
    if (this.options.gameState.getMap().mapKind === 'overworld') {
      if (WorldTransitionCoordinator.DEBUG_WORLD_CONTINUITY) {
        console.warn('[WORLDDBG transition] overworld waiting for streamed adoption', {
          expectation: 'EXPECTATION: this should clear quickly once map scenes update.',
          instanceId: player.currentInstanceId,
          mapId: player.currentMapId,
        });
      }
      this.setState('steady', 'overworld authoritative sync waiting for streamed scene adoption');
      return;
    }

    this.clearDeferredResyncTimer();
    this.lastDeferredTargetKey = null;
    this.mapResyncInFlight = true;
    try {
      await this.options.performMapFadeTransition();
      this.setState('steady', 'map fade transition complete');
    } catch (error) {
      this.setState('steady', 'map fade transition failed');
      this.options.onMapSyncError?.(error);
    } finally {
      this.mapResyncInFlight = false;
    }
  }

  private shouldDeferOverworldSync(player: PlayerSnapshot): boolean {
    if (this.options.gameState.getMap().mapKind !== 'overworld') {
      return false;
    }
    return true;
  }

  private scheduleDeferredAuthoritativeMapSync(player: PlayerSnapshot): void {
    if (this.deferredMapResyncTimer !== null) {
      return;
    }
    const expectedInstanceId = player.currentInstanceId;
    this.lastDeferredTargetKey = expectedInstanceId;
    this.deferredMapResyncTimer = window.setTimeout(() => {
      this.deferredMapResyncTimer = null;
      const latest = this.options.getLatestSnapshot();
      if (
        latest
        && latest.currentInstanceId === expectedInstanceId
        && this.options.runtimeConfig.instanceId !== expectedInstanceId
      ) {
        logTransitionDebug('sync', 'Deferred map resync timer fired', {
          expectedInstanceId,
        });
        void this.syncToAuthoritativeMap(latest).catch((error) => {
          this.options.onMapSyncError?.(error);
        });
      } else {
        this.lastDeferredTargetKey = null;
        this.setState('steady', 'deferred sync no longer needed');
      }
    }, 250);
  }

  private clearDeferredResyncTimer(): void {
    if (this.deferredMapResyncTimer !== null) {
      window.clearTimeout(this.deferredMapResyncTimer);
      this.deferredMapResyncTimer = null;
    }
  }

  private setState(next: WorldTransitionState, reason: string): void {
    if (this.state === next) {
      return;
    }
    const previous = this.state;
    this.state = next;
    logTransitionDebug('state', `${previous} -> ${next}`, { reason });
  }
}
