import type { SpaceTimeClient } from '../../../spacetime/SpaceTimeClient';
import type { GameState } from '../../../model/gamestate/GameState';
import type { PlayerLookupHandler } from '../types';
import { t } from '../../../i18n';

interface CreateAdminPlayerHandlersParams {
  client: SpaceTimeClient;
  gameState: GameState;
}

export interface AdminPlayerHandlers {
  scanPlayersOnMap: PlayerLookupHandler;
  disconnectPlayerSession: PlayerLookupHandler;
  bringPlayerHere: PlayerLookupHandler;
}

export function createAdminPlayerHandlers(params: CreateAdminPlayerHandlersParams): AdminPlayerHandlers {
  const { client, gameState } = params;

  const scanPlayersOnMap: PlayerLookupHandler = async (rawName) => {
    const query = rawName.trim();
    if (!query) {
      return { exists: false, message: t('admin.errors.enterSearch') };
    }

    const mapId = gameState.getCurrentMapId();
    try {
      const roster = await client.players.fetchPlayersOnMap(mapId);
      const lower = query.toLowerCase();
      const match = roster.find((candidate) => {
        const display = candidate.displayName ?? '';
        return display.toLowerCase() === lower || candidate.playerId.toLowerCase() === lower;
      });

      const exists = Boolean(match);
      const playerLabel = match?.displayName ?? match?.playerId ?? query;
      const message = exists
        ? t('admin.messages.playerOnMap', { name: playerLabel, mapId })
        : t('admin.messages.playerNotOnMap', { name: query, mapId });

      console.log('[Admin] Player search:', message);
      return { exists, message };
    } catch (error) {
      console.error('Failed to scan players on map', error);
      return { exists: false, message: t('admin.messages.scanUnavailable') };
    }
  };

  const disconnectPlayerSession: PlayerLookupHandler = async (rawName) => {
    const query = rawName.trim();
    if (!query) {
      return { exists: false, message: t('admin.errors.enterDisconnect') };
    }

    try {
      await client.admin.disconnectPlayerSession(query);
      const message = t('admin.messages.sessionTerminated', { name: query });
      console.log('[Admin] Player disconnect:', message);
      return { exists: true, message };
    } catch (error) {
      const message = error instanceof Error ? error.message : t('admin.messages.disconnectError');
      console.error('Failed to disconnect player from the game', error);
      return { exists: false, message };
    }
  };

  const bringPlayerHere: PlayerLookupHandler = async (rawName) => {
    const query = rawName.trim();
    if (!query) {
      return { exists: false, message: t('admin.errors.enterTeleport') };
    }

    try {
      await client.admin.bringPlayerHere(query);
      const message = t('admin.messages.playerMoved', { name: query });
      console.log('[Admin] Bring player:', message);
      return { exists: true, message };
    } catch (error) {
      const message = error instanceof Error ? error.message : t('admin.messages.moveFailed');
      console.error('Failed to move player', error);
      return { exists: false, message };
    }
  };

  return {
    scanPlayersOnMap,
    disconnectPlayerSession,
    bringPlayerHere,
  };
}
