import { t } from '../../i18n';
import type { GameState, MapDefinition, TilePosition } from '../../model/gamestate/GameState';
import type { TileMapRenderer } from '../../renderer/tilemap/TileMapRenderer';
import type { SpaceTimeClient } from '../../spacetime/SpaceTimeClient';
import { loadClientMapDefinitionFromAuthoritative } from '../../terrain/MapLoader';
import type { StatusBarHandle } from '../../ui/StatusBar';
import type { PauseController } from '../../controller/PauseController';
import { resolveSnapshotPositionToWorld } from '../../model/world/sceneCoordinates';

interface UnloadActiveMapParams {
  stopMapSubscriptions: (options?: { preserveVisualState?: boolean }) => void;
  gameState: GameState;
  preserveVisualState?: boolean;
}

interface LoadActiveMapParams {
  client: SpaceTimeClient;
  config: { playerId: string; instanceId?: string };
  mapCache: Map<string, MapDefinition>;
  gameState: GameState;
  renderer: TileMapRenderer;
  statusBar: StatusBarHandle | null;
  hud: HTMLSpanElement | null;
  getInventoryCapacity: () => number;
  setInventoryCapacity: (next: number) => void;
  startMapSubscriptions: () => Promise<void>;
  onAfterMapLoaded?: (map: MapDefinition) => void;
}

interface EnterDungeonParams {
  pauseController: PauseController | null;
  client: SpaceTimeClient;
  unloadActiveMap: () => void;
  loadActiveMap: () => Promise<void>;
}

export function unloadActiveMap(params: UnloadActiveMapParams): void {
  const preserveVisualState = params.preserveVisualState === true;
  params.stopMapSubscriptions({ preserveVisualState });
  if (!preserveVisualState) {
    params.gameState.clearMapState();
  }
}

async function waitForPlayerOnMap(
  client: SpaceTimeClient,
  playerId: string,
  mapId: string,
  attempts = 6,
  delayMs = 50,
): Promise<Awaited<ReturnType<SpaceTimeClient['players']['fetchPlayerSnapshot']>>> {
  for (let attempt = 0; attempt < attempts; attempt += 1) {
    const player = await client.players.fetchPlayerSnapshot(playerId);
    if (!player) {
      throw new Error(`Player ${playerId} not found`);
    }
    if (player.currentMapId === mapId) {
      return player;
    }

    await new Promise<void>((resolve) => {
      window.setTimeout(resolve, delayMs);
    });
  }

  throw new Error(
    `[CLIENT] Player '${playerId}' did not reach authoritative current map '${mapId}' before load timeout.`,
  );
}

export async function loadActiveMap(params: LoadActiveMapParams): Promise<void> {
  const {
    client,
    config,
    mapCache,
    gameState,
    renderer,
    statusBar,
    hud,
    getInventoryCapacity,
    setInventoryCapacity,
    startMapSubscriptions,
    onAfterMapLoaded,
  } = params;

  try {
    const authoritativeMap = await client.maps.getCurrentMapDefinition({ forceRefresh: true });
    if (!authoritativeMap) {
      throw new Error(`Current map definition unavailable for player ${config.playerId}`);
    }

    const player = await waitForPlayerOnMap(client, config.playerId, authoritativeMap.mapId);

    const currentInventoryCapacity = getInventoryCapacity();
    setInventoryCapacity(player.inventoryCapacity || currentInventoryCapacity);

    const loadedMap = await loadClientMapDefinitionFromAuthoritative(mapCache, authoritativeMap);

    statusBar?.update({
      hp: player.hp,
      maxHp: player.maxHp,
      mana: player.mana,
      maxMana: player.maxMana,
      stamina: player.stamina,
      maxStamina: player.maxStamina,
    });

    const position: TilePosition = resolveSnapshotPositionToWorld(player);

    gameState.updateServerQueue([]);
    gameState.clearPendingQueue();
    gameState.setMap(loadedMap, authoritativeMap.mapId);
    gameState.applyAuthoritativeState(position, player.rotation);

    if (gameState.getIsTransitioning()) {
      gameState.completeMapTransition();
      gameState.applyAuthoritativeState(position, player.rotation);
    }

    renderer.swapToNewMap(loadedMap, authoritativeMap.mapId);
    renderer.setCharacterPosition(position, { immediate: true, rotation: player.rotation });
    window.setTimeout(() => {
      renderer.setCameraFocus(position);
    }, 500);
    renderer.setPlayerDisplayName(player.displayName);
    onAfterMapLoaded?.(loadedMap);

    gameState.updateRemotePlayers([]);
    gameState.updateRuntimeMobs([]);
    config.instanceId = player.currentInstanceId;
    if (hud) {
      hud.textContent = t('hud.mapStatus', { mapId: authoritativeMap.mapId, x: position.x, y: position.y });
    }

    await startMapSubscriptions();

  } catch (error) {
    if (hud) hud.textContent = t('hud.errorLoadingMap');
    throw error;
  }
}

export async function enterDungeonFromUserMenu(params: EnterDungeonParams, dungeonId: string): Promise<void> {
  params.pauseController?.setPaused(false);
  await params.client.dungeon.enterDungeon(dungeonId);
  params.unloadActiveMap();
  await params.loadActiveMap();
}
