import type { TileMapRenderer } from '../../renderer/tilemap/TileMapRenderer';
import type { GameState } from '../../model/gamestate/GameState';
import type {
  CurrentMapMetadata,
  CurrentMapRenderRevision,
  PlayerSnapshot,
  SpaceTimeClient,
} from '../../spacetime/SpaceTimeClient';
import type {
  CurrentChunkWindowCellRecord,
  CurrentChunkWindowObjectRecord,
  CurrentChunkWindowRuntimeEntityRecord,
  CurrentChunkWindowTerrainRecord,
} from '../../spacetime/types';
import type { DebugWindow } from '../../ui/DebugWindow';
import type { EntityIdCardHandle } from '../../ui/EntityIdCard';
import type { SelfCharacterWindowHandle } from '../../ui/SelfCharacterWindow';
import type { StatusBarHandle } from '../../ui/StatusBar';
import type { EventHub } from '../../events/EventHub';
import type { MapDefinition } from '../../model/gamestate/GameState';
import { loadClientMapDefinitionFromAuthoritative } from '../../terrain/MapLoader';
import type { ActiveZoneData } from '../../spacetime/modules/SkillModule';
import { createMapEventPlaybackController } from './mapEventPlayback';
import { track } from './utils';
import { buildChunkWindowSnapshot } from './mapSceneAssembler';

interface RuntimeConfig {
  instanceId: string;
  playerId: string;
}

interface PlayerInformation {
  entityId: string;
  displayName: string;
  guildName?: string;
  hp?: number;
  maxHp?: number;
  rotation: number;
}

interface PlayerIdentityInfo {
  displayName: string;
  guildName?: string;
}

interface PlayerRuntimeInfo {
  entityId: string;
  hp?: number;
  maxHp?: number;
  rotation: number;
}

interface ChunkWindowMapApi {
  subscribeToCurrentChunkWindowCells(options: { onUpdate: (rows: CurrentChunkWindowCellRecord[]) => void }): Promise<{ unsubscribe(): void }>;
  subscribeToCurrentChunkWindowTerrain(options: { onUpdate: (rows: CurrentChunkWindowTerrainRecord[]) => void }): Promise<{ unsubscribe(): void }>;
  prewarmAdjacentChunks(): Promise<void>;
}

interface ChunkWindowInventoryApi {
  subscribeToChunkWindowObjects(onUpdate: (objects: CurrentChunkWindowObjectRecord[]) => void): Promise<{ unsubscribe(): void }>;
}

interface ChunkWindowPlayerApi {
  subscribeToChunkWindowRuntimeEntities(options: { onUpdate: (entities: CurrentChunkWindowRuntimeEntityRecord[]) => void }): Promise<{ unsubscribe(): void }>;
}

interface CreateMapSubscriptionManagerParams {
  client: SpaceTimeClient;
  config: RuntimeConfig;
  gameState: GameState;
  renderer: TileMapRenderer;
  mapCache: Map<string, MapDefinition>;
  debugWindow: DebugWindow;
  statusBar: StatusBarHandle | null;
  entityIdCard: EntityIdCardHandle;
  selfCharacterWindow: SelfCharacterWindowHandle;
  eventHub: EventHub;
  onMyPlayerUpdate: (player: PlayerSnapshot | null) => void;
  onStreamedOverworldAdopted?: (payload: {
    map: MapDefinition;
    mapId: string;
    position: { x: number; y: number };
    rotation: number;
  }) => void;
}

export interface MapSubscriptionManager {
  start(): Promise<void>;
  stop(options?: { preserveVisualState?: boolean }): void;
  syncCurrentMapSubscriptions(): void;
  tryAdoptStreamedOverworldMap(player: PlayerSnapshot): boolean;
  getPlayerInformation(playerId: string): PlayerInformation | undefined;
}

export function createMapSubscriptionManager(params: CreateMapSubscriptionManagerParams): MapSubscriptionManager {
  const {
    client,
    config,
    gameState,
    renderer,
    mapCache,
    debugWindow,
    statusBar,
    entityIdCard,
    selfCharacterWindow,
    eventHub,
    onMyPlayerUpdate,
  } = params;

  let mapSubscriptions: Array<{ unsubscribe: () => void }> = [];
  let currentMapRenderRevisionSub: { unsubscribe: () => void } | null = null;
  let currentMapRenderRevisionMapId: string | null = null;
  let currentMapRenderRevisionRetryTimer: number | null = null;
  const playerInformationByPlayerId = new Map<string, PlayerInformation>();
  const playerIdentityByPlayerId = new Map<string, PlayerIdentityInfo>();
  const playerRuntimeByPlayerId = new Map<string, PlayerRuntimeInfo>();
  let latestPlayerEntities: import('../../spacetime/types').RuntimeEntitySnapshot[] = [];
  let currentMapRenderSignature: string | null = null;
  let currentMapRenderRevision: number | null = null;
  const currentMapCachedRevisionByMapId = new Map<string, number>();
  let currentMapRefreshToken: string | null = null;
  let renderRefreshInFlight: Promise<void> | null = null;
  let pendingRenderRefreshToken: string | null = null;
  let latestChunkWindowCells: CurrentChunkWindowCellRecord[] = [];
  let latestChunkWindowTerrain: CurrentChunkWindowTerrainRecord[] = [];
  let latestChunkWindowRuntimeEntities: CurrentChunkWindowRuntimeEntityRecord[] = [];
  let latestChunkWindowObjects: CurrentChunkWindowObjectRecord[] = [];
  let latestActiveZones: ActiveZoneData[] = [];
  let chunkWindowRefreshVersion = 0;
  let lastAdjacentPrewarmKey: string | null = null;
  let adjacentPrewarmInFlight = false;
  let adjacentPrewarmPending = false;
  const chunkMapApi = client.maps as unknown as ChunkWindowMapApi;
  const chunkInventoryApi = client.inventory as unknown as ChunkWindowInventoryApi;
  const chunkPlayerApi = client.players as unknown as ChunkWindowPlayerApi;
  const mapEventPlayback = createMapEventPlaybackController({
    gameState,
    renderer,
    debugWindow,
    eventHub,
  });

  const refreshCurrentMapRenderData = async (): Promise<void> => {
    const mapId = gameState.getCurrentMapId();
    client.maps.clearMapDefinitionCache(mapId);
    mapCache.delete(mapId);
    const authoritativeMap = await client.maps.getCurrentMapDefinition({ forceRefresh: true });
    if (!authoritativeMap || authoritativeMap.mapId !== mapId) {
      return;
    }
    if (typeof currentMapRenderRevision === 'number') {
      currentMapCachedRevisionByMapId.set(mapId, currentMapRenderRevision);
    }
    const nextMap = await loadClientMapDefinitionFromAuthoritative(mapCache, authoritativeMap);
    gameState.setMap(nextMap, authoritativeMap.mapId);
    renderer.refreshCurrentMap(nextMap);
    renderer.requestRender();
  };

  const scheduleChunkWindowRefresh = (): void => {
    const version = ++chunkWindowRefreshVersion;
    void refreshChunkWindow(version).catch((error) => {
      console.error('[MapSubscription] Failed to refresh chunk window', error);
    });
  };

  const refreshChunkWindow = async (version: number): Promise<void> => {
    const anchorWorldPosition = gameState.getQueueFrontPosition();
    const snapshot = buildChunkWindowSnapshot({
      cells: latestChunkWindowCells,
      terrain: latestChunkWindowTerrain,
      runtimeEntities: latestChunkWindowRuntimeEntities,
      objects: latestChunkWindowObjects,
      activeZones: latestActiveZones,
      anchorWorldPosition,
    });

    if (version !== chunkWindowRefreshVersion) {
      return;
    }

    gameState.setChunkWindowSnapshot(snapshot);
    renderer.requestRender();
  };

  const tryAdoptStreamedOverworldMap = (_thisPlayer: PlayerSnapshot): boolean => {
    return false;
  };

  const maybePrewarmAdjacentChunks = (): void => {
    if (latestChunkWindowCells.length === 0) {
      return;
    }
    const position = gameState.getQueueFrontPosition();
    const chunkKey = latestChunkWindowCells
      .map((cell) => `${cell.chunkX},${cell.chunkY}`)
      .sort()
      .join(',');
    const prewarmKey = `${gameState.getCurrentMapId()}:${position.x},${position.y}:${chunkKey}`;
    if (prewarmKey === lastAdjacentPrewarmKey) {
      return;
    }
    lastAdjacentPrewarmKey = prewarmKey;
    if (adjacentPrewarmInFlight) {
      adjacentPrewarmPending = true;
      return;
    }
    adjacentPrewarmInFlight = true;
    void chunkMapApi.prewarmAdjacentChunks()
      .catch((error) => {
        console.warn('[MapSubscription] Adjacent chunk prewarm failed', error);
      })
      .finally(() => {
        adjacentPrewarmInFlight = false;
        if (adjacentPrewarmPending) {
          adjacentPrewarmPending = false;
          maybePrewarmAdjacentChunks();
        }
      });
  };

  const scheduleCurrentMapRenderRefresh = (token: string): void => {
    pendingRenderRefreshToken = token;
    if (renderRefreshInFlight) {
      return;
    }
    renderRefreshInFlight = (async () => {
      while (
        pendingRenderRefreshToken
        && pendingRenderRefreshToken !== currentMapRefreshToken
      ) {
        const nextToken = pendingRenderRefreshToken;
        pendingRenderRefreshToken = null;
        await refreshCurrentMapRenderData();
        currentMapRefreshToken = nextToken;
      }
    })()
      .catch((error) => {
        console.error('[MapSubscription] Failed to refresh current map render data', error);
      })
      .finally(() => {
        renderRefreshInFlight = null;
      });
  };

  const applyCurrentMapMetadata = (metadata: CurrentMapMetadata | null): void => {
    if (!metadata || metadata.mapId !== gameState.getCurrentMapId()) {
      return;
    }

    if (currentMapRenderSignature === null) {
      currentMapRenderSignature = metadata.renderSignature;
      currentMapRefreshToken ??= `signature:${metadata.renderSignature}`;
    } else if (currentMapRenderSignature !== metadata.renderSignature) {
      currentMapRenderSignature = metadata.renderSignature;
      scheduleCurrentMapRenderRefresh(`signature:${metadata.renderSignature}`);
    }

    const currentMap = gameState.getMap();
    const visibilityMode: 'radius' | 'full_map' = metadata.rules.visibilityMode === 'full_map'
      ? 'full_map'
      : metadata.mapKind === 'town'
        ? 'full_map'
        : 'radius';
    if (
      currentMap.name === metadata.name
      && currentMap.mapKind === metadata.mapKind
      && currentMap.pvpEnabled === metadata.pvpEnabled
      && currentMap.visibilityMode === visibilityMode
      && currentMap.requireFacingForMove === (metadata.mapKind === 'dungeon')
    ) {
      return;
    }

    const nextMap = {
      ...currentMap,
      name: metadata.name,
      mapKind: metadata.mapKind,
      pvpEnabled: metadata.pvpEnabled,
      visibilityMode,
      requireFacingForMove: metadata.mapKind === 'dungeon',
    };
    gameState.setMap(nextMap, metadata.mapId);
    scheduleChunkWindowRefresh();
    renderer.refreshCurrentMap(nextMap);
    renderer.requestRender();
  };

  const applyCurrentMapRenderRevision = (revision: CurrentMapRenderRevision | null): void => {
    if (!revision || revision.mapId !== gameState.getCurrentMapId()) {
      return;
    }
    const mapId = revision.mapId;
    if (currentMapRenderRevision === null) {
      currentMapRenderRevision = revision.revision;
      currentMapCachedRevisionByMapId.set(mapId, revision.revision);
      currentMapRefreshToken ??= `revision:${revision.mapId}:${revision.revision}`;
      return;
    }
    if (currentMapRenderRevision !== revision.revision) {
      currentMapRenderRevision = revision.revision;
      scheduleCurrentMapRenderRefresh(`revision:${revision.mapId}:${revision.revision}`);
    }
  };

  const resetCurrentMapRenderTracking = (): void => {
    currentMapRenderSignature = null;
    currentMapRenderRevision = null;
    currentMapRefreshToken = null;
    pendingRenderRefreshToken = null;
  };

  const syncCurrentMapSubscriptions = (): void => {
    const nextMapId = gameState.getCurrentMapId();
    if (!nextMapId) {
      return;
    }
    if (nextMapId === currentMapRenderRevisionMapId && currentMapRenderRevisionSub) {
      return;
    }
    if (currentMapRenderRevisionRetryTimer !== null) {
      window.clearTimeout(currentMapRenderRevisionRetryTimer);
      currentMapRenderRevisionRetryTimer = null;
    }
    currentMapRenderRevisionSub?.unsubscribe();
    currentMapRenderRevisionSub = null;
    currentMapRenderRevisionMapId = nextMapId;
    resetCurrentMapRenderTracking();
    void client.maps.subscribeToMapRenderRevision(
      nextMapId,
      { onUpdate: applyCurrentMapRenderRevision },
    ).then((subscription) => {
      if (currentMapRenderRevisionMapId !== nextMapId) {
        subscription.unsubscribe();
        return;
      }
      currentMapRenderRevisionSub = subscription;
      const cachedRevision = currentMapCachedRevisionByMapId.get(nextMapId);
      if (typeof cachedRevision === 'number') {
        currentMapRenderRevision = cachedRevision;
        currentMapRefreshToken = `revision:${nextMapId}:${cachedRevision}`;
      }
    }).catch((error) => {
      console.error('[MapSubscription] Failed to subscribe map render revision', error);
      if (currentMapRenderRevisionMapId === nextMapId) {
        currentMapRenderRevisionMapId = null;
        currentMapRenderRevisionRetryTimer = window.setTimeout(() => {
          currentMapRenderRevisionRetryTimer = null;
          if (gameState.getCurrentMapId() === nextMapId) {
            syncCurrentMapSubscriptions();
          }
        }, 1000);
      }
    });
  };

  const stop = (options?: { preserveVisualState?: boolean }): void => {
    const preserveVisualState = options?.preserveVisualState === true;
    currentMapRenderRevisionSub?.unsubscribe();
    currentMapRenderRevisionSub = null;
    currentMapRenderRevisionMapId = null;
    if (currentMapRenderRevisionRetryTimer !== null) {
      window.clearTimeout(currentMapRenderRevisionRetryTimer);
      currentMapRenderRevisionRetryTimer = null;
    }
    mapSubscriptions.forEach((subscription) => subscription.unsubscribe());
    mapSubscriptions = [];
    resetCurrentMapRenderTracking();
    renderRefreshInFlight = null;
    playerInformationByPlayerId.clear();
    playerIdentityByPlayerId.clear();
    playerRuntimeByPlayerId.clear();
    latestPlayerEntities = [];
    latestChunkWindowCells = [];
    latestChunkWindowTerrain = [];
    latestChunkWindowRuntimeEntities = [];
    latestChunkWindowObjects = [];
    latestActiveZones = [];
    chunkWindowRefreshVersion += 1;
    lastAdjacentPrewarmKey = null;
    adjacentPrewarmPending = false;
    if (!preserveVisualState) {
      gameState.setChunkWindowSnapshot({ chunks: [], bounds: null });
    }
    currentMapCachedRevisionByMapId.clear();
    mapEventPlayback.stop();
  };

  const refreshOpenPlayerProfiles = (): void => {
    const openProfile = entityIdCard.getCurrentProfile();
    const openRemotePlayerId =
      openProfile && openProfile.kind === 'remotePlayer' ? openProfile.playerId : undefined;
    if (!openProfile || !openRemotePlayerId) {
      return;
    }
    const live = playerInformationByPlayerId.get(openRemotePlayerId);
    if (!live) {
      return;
    }
    entityIdCard.open({
      ...openProfile,
      actorId: live.entityId || openProfile.actorId,
      name: live.displayName || openProfile.name,
      guildName: live.guildName,
      hp: live.hp,
      maxHp: live.maxHp,
      rotation: live.rotation,
    });
  };

  const rebuildPlayerInformation = (): void => {
    playerInformationByPlayerId.clear();
    for (const [playerId, runtime] of playerRuntimeByPlayerId.entries()) {
      const identity = playerIdentityByPlayerId.get(playerId);
      playerInformationByPlayerId.set(playerId, {
        entityId: runtime.entityId,
        displayName: identity?.displayName ?? (playerId === config.playerId ? config.playerId : 'Player'),
        guildName: identity?.guildName,
        hp: runtime.hp,
        maxHp: runtime.maxHp,
        rotation: runtime.rotation,
      });
    }
    refreshOpenPlayerProfiles();
  };

  const updateRemotePlayersFromLatestRuntime = (): void => {
    const chunkRuntimeByEntityId = new Map<string, CurrentChunkWindowRuntimeEntityRecord>();
    for (const entity of latestChunkWindowRuntimeEntities) {
      chunkRuntimeByEntityId.set(entity.entityId, entity);
    }
    const remotes = latestPlayerEntities
      .filter((entity) => entity.playerId !== config.playerId)
      .map((entity) => {
        const playerId = entity.playerId ?? entity.entityId;
        const identity = playerIdentityByPlayerId.get(playerId);
        const runtime = chunkRuntimeByEntityId.get(entity.entityId);
        const resolvedWorldX = runtime?.worldX ?? entity.worldX ?? entity.mapX ?? entity.position.x;
        const resolvedWorldY = runtime?.worldY ?? entity.worldY ?? entity.mapY ?? entity.position.y;
        const resolvedPrevX = runtime?.prevWorldX ?? entity.prevWorldX ?? resolvedWorldX;
        const resolvedPrevY = runtime?.prevWorldY ?? entity.prevWorldY ?? resolvedWorldY;
        const displayName =
          (typeof entity.displayName === 'string' && entity.displayName.trim().length > 0
            ? entity.displayName
            : undefined) ??
          identity?.displayName ??
          playerId;
        return {
          entityId: entity.entityId,
          playerId,
          displayName,
          entityType: entity.entityType,
          position: { x: resolvedWorldX, y: resolvedWorldY },
          prevMapX: resolvedPrevX,
          prevMapY: resolvedPrevY,
          rotation: entity.rotation ?? 180,
          color: entity.appearanceColorHex ?? '#3b82f6',
          accessoriesJson: entity.appearanceAccessoriesJson ?? '{}',
          hp: entity.hp,
          maxHp: entity.maxHp,
          mana: entity.mana,
          maxMana: entity.maxMana,
          stamina: entity.stamina,
          maxStamina: entity.maxStamina,
          isExiting: entity.isExiting,
        };
      });
    gameState.updateRemotePlayers(remotes);
  };

  const start = async (): Promise<void> => {
    mapEventPlayback.start();
    gameState.setSelfPlayerId(config.playerId);
    gameState.setChunkWindowSnapshot({ chunks: [], bounds: null });

    const myPlayerSub = await client.players.subscribeToMyPlayer({
      onUpdate: onMyPlayerUpdate
    });
    track(mapSubscriptions, myPlayerSub);

    const currentMapMetadataSub = await client.maps.subscribeToCurrentMapMetadata({
      onUpdate: applyCurrentMapMetadata,
    });
    track(mapSubscriptions, currentMapMetadataSub);

    syncCurrentMapSubscriptions();

    const chunkCellsSub = await chunkMapApi.subscribeToCurrentChunkWindowCells({
      onUpdate: (rows) => {
        latestChunkWindowCells = rows;
        scheduleChunkWindowRefresh();
        maybePrewarmAdjacentChunks();
      },
    });
    track(mapSubscriptions, chunkCellsSub);

    const chunkTerrainSub = await chunkMapApi.subscribeToCurrentChunkWindowTerrain({
      onUpdate: (rows) => {
        latestChunkWindowTerrain = rows;
        scheduleChunkWindowRefresh();
      },
    });
    track(mapSubscriptions, chunkTerrainSub);

    const chunkRuntimeEntitiesSub = await chunkPlayerApi.subscribeToChunkWindowRuntimeEntities({
      onUpdate: (entities) => {
        latestChunkWindowRuntimeEntities = entities;
        scheduleChunkWindowRefresh();
      },
    });
    track(mapSubscriptions, chunkRuntimeEntitiesSub);

    const chunkObjectsSub = await chunkInventoryApi.subscribeToChunkWindowObjects((objects) => {
      latestChunkWindowObjects = objects;
      scheduleChunkWindowRefresh();
    });
    track(mapSubscriptions, chunkObjectsSub);

    const visiblePlayerIdentitySub = await client.players.subscribeToVisiblePlayerIdentity({
      onUpdate: (players) => {
        playerIdentityByPlayerId.clear();
        for (const player of players) {
          playerIdentityByPlayerId.set(player.playerId, {
            displayName: player.displayName,
            guildName: player.guildName,
          });
        }
        rebuildPlayerInformation();
        updateRemotePlayersFromLatestRuntime();
        selfCharacterWindow.refresh();
        renderer.requestRender();
      }
    });
    track(mapSubscriptions, visiblePlayerIdentitySub);

    const runtimeEntitiesSub = await client.players.subscribeToRuntimeEntitiesForInstance(
      {
        onUpdate: (entities) => {
          const isPlayerEntity = (entity: (typeof entities)[number]): boolean =>
            entity.entityClass === 'player' || entity.entityType === 'player';
          const playerEntities = entities.filter(isPlayerEntity);
          latestPlayerEntities = playerEntities;
          playerRuntimeByPlayerId.clear();
          for (const entity of playerEntities) {
            if (!entity.playerId) {
              continue;
            }
            playerRuntimeByPlayerId.set(entity.playerId, {
              entityId: entity.entityId,
              hp: entity.hp,
              maxHp: entity.maxHp,
              rotation: entity.rotation ?? 180,
            });

            if (entity.playerId === config.playerId) {
              selfCharacterWindow.refresh();
            }
          }
          rebuildPlayerInformation();
          const selfEntity =
            playerEntities.find((entity) => entity.playerId === config.playerId) ?? null;
          updateRemotePlayersFromLatestRuntime();

          if (selfEntity) {
            gameState.setSelfEntityId(selfEntity.entityId);
            mapEventPlayback.onSelfEntityResolved();
            gameState.setSelfAppearance(
              selfEntity.entityType,
              selfEntity.appearanceColorHex ?? '#3b82f6',
              selfEntity.appearanceAccessoriesJson ?? '{}'
            );
            statusBar?.update({
              hp: selfEntity.hp,
              maxHp: selfEntity.maxHp,
              mana: selfEntity.mana,
              maxMana: selfEntity.maxMana,
              stamina: selfEntity.stamina,
              maxStamina: selfEntity.maxStamina,
            });
            const selfPos = {
              x: selfEntity.worldX ?? selfEntity.mapX ?? selfEntity.position.x,
              y: selfEntity.worldY ?? selfEntity.mapY ?? selfEntity.position.y,
            };
            gameState.applyAuthoritativeState(selfPos, selfEntity.rotation ?? gameState.getCharacterRotation());
            maybePrewarmAdjacentChunks();
            selfCharacterWindow.refresh();
          }

          const chunkRuntimeByEntityId = new Map<string, CurrentChunkWindowRuntimeEntityRecord>();
          for (const entity of latestChunkWindowRuntimeEntities) {
            chunkRuntimeByEntityId.set(entity.entityId, entity);
          }
          const mobs = entities
            .filter((entity) => entity.entityClass !== 'player' && entity.entityType !== 'player')
            .map((entity) => {
              const runtime = chunkRuntimeByEntityId.get(entity.entityId);
              const resolvedWorldX = runtime?.worldX ?? entity.worldX ?? entity.mapX ?? entity.position.x;
              const resolvedWorldY = runtime?.worldY ?? entity.worldY ?? entity.mapY ?? entity.position.y;
              const resolvedPrevX = runtime?.prevWorldX ?? entity.prevWorldX ?? resolvedWorldX;
              const resolvedPrevY = runtime?.prevWorldY ?? entity.prevWorldY ?? resolvedWorldY;
              return ({
                entityId: entity.entityId,
                entityType: entity.entityType,
                displayName: entity.displayName,
                color: entity.appearanceColorHex ?? '#ef4444',
                accessoriesJson: entity.appearanceAccessoriesJson ?? '{}',
                mobInventoryValue: entity.mobInventoryValue ?? null,
                mobInventoryItemsJson: entity.mobInventoryItemsJson ?? null,
                prevMapX: resolvedPrevX,
                prevMapY: resolvedPrevY,
                rotation: entity.rotation,
                hp: entity.hp,
                maxHp: entity.maxHp,
                mana: entity.mana,
                maxMana: entity.maxMana,
                stamina: entity.stamina,
                maxStamina: entity.maxStamina,
                isExiting: entity.isExiting,
                position: { x: resolvedWorldX, y: resolvedWorldY }
              });
            });
          gameState.updateRuntimeMobs(mobs);
          renderer.requestRender();
        }
      }
    );
    track(mapSubscriptions, runtimeEntitiesSub);

    const mapEventsSub = await client.mapEvents.subscribeToMapEvents((events) => {
      mapEventPlayback.handleEvents(events);
    });
    track(mapSubscriptions, mapEventsSub);

    const activeZonesSub = await client.skills.subscribeToActiveZones((zones) => {
      latestActiveZones = zones;
      scheduleChunkWindowRefresh();
      renderer.setActiveZones(zones);
      renderer.requestRender();
    });
    track(mapSubscriptions, activeZonesSub);

    const objectsSub = await client.inventory.subscribeToMapObjects((objects) => {
      gameState.setRealMapObjects(objects.map((object) => ({
        id: object.objectId,
        objectType: object.objectType,
        asset: object.assetId,
        appearance: object.appearance,
        x: object.x,
        y: object.y,
        offsetX: object.offsetX,
        offsetY: object.offsetY,
        stretchX: object.stretchX,
        stretchY: object.stretchY,
        flipHorizontal: object.flipHorizontal,
        flipVertical: object.flipVertical,
        rotationSteps: object.rotationSteps,
        sortOrder: object.sortOrder,
        layer: object.layer,
        isHidden: object.isHidden === true,
        metadata: JSON.parse(object.metadataJson || '{}'),
      })));
      renderer.refreshCurrentMap(gameState.getMap());
      renderer.requestRender();
    });
    track(mapSubscriptions, objectsSub);

    const hiddenObjectsSub = await client.inventory.subscribeToHiddenMapObjects((objects) => {
      gameState.setHiddenMapObjects(objects.map((object) => ({
        id: object.objectId,
        appearance: object.appearance,
        x: object.x,
        y: object.y,
      })));
      renderer.refreshCurrentMap(gameState.getMap());
      renderer.requestRender();
    });
    track(mapSubscriptions, hiddenObjectsSub);

    const chestInventorySub = await client.inventory.subscribeToChestInventory((rows) => {
      gameState.updateChestInventory(rows.map((r) => ({
        entryId: r.entryId,
        objectId: r.objectId,
        slotIndex: r.slotIndex,
        itemId: r.itemId,
        quantity: r.quantity,
        metadataJson: r.metadataJson,
      })));
    });
    track(mapSubscriptions, chestInventorySub);
  };

  return {
    start,
    stop,
    syncCurrentMapSubscriptions,
    tryAdoptStreamedOverworldMap,
    getPlayerInformation: (playerId: string) => playerInformationByPlayerId.get(playerId),
  };
}
