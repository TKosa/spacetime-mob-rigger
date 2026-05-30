import { IntentController } from './controller/IntentController';
import { GameState, buildDemoMap, type MapDefinition } from './model/gamestate/GameState';
import { createTileMapRenderer, type EntityContextActionEvent, type TileMapRenderer } from './renderer/tilemap/TileMapRenderer';
import { PlayerInventory } from './ui/PlayerInventory';
import { CodexWindow } from './ui/CodexWindow';
import { createCodexPicker } from './ui/CodexPicker';
import { DebugWindow } from './ui/DebugWindow';
import { ItemBar } from './ui/ItemBar';
import { SkillBar } from './ui/SkillBar';
import { PauseController } from './controller/PauseController';
import { InputController } from './controller/InputController';
import { CameraController } from './controller/CameraController';
import { EventHub } from './events/EventHub';
import { loadSpaceTimeConfig, requireAuthenticatedConfig } from './spacetime/config';
import { SpaceTimeClient, type PlayerSnapshot } from './spacetime/SpaceTimeClient';
import {
  clearLoginCredentials,
  showLoginPrompt
} from './ui/LoginPrompt';

import { getGrid } from './grid';
import { ChestUI } from './ui/ChestUI/index';

import { ActionLogger } from './utils/ActionLogger';
import { createStatusBar } from './ui/StatusBar';
import { createEntityIdCard } from './ui/EntityIdCard';
import { createActorInventoryWindow } from './ui/ActorInventoryWindow';
import { createSelfCharacterWindow } from './ui/SelfCharacterWindow';
import { createMinimap } from './ui/Minimap';
import { createKeyBindings } from './settings/KeyBindings';
import { createKeyBindingsPanel } from './ui/KeyBindingsWindow';
import { t } from './i18n';
import { runAuthFlow } from './app/bootstrap/auth';
import { bootstrapCommunity } from './app/bootstrap/community';
import {
  ensureAppRoots,
  getAppRoute,
  getSiteAuthButton,
  setSiteAuthButtonState,
} from './app/routes';
import {
  getBootstrapSettings,
  queryBootstrapDom,
  setBootstrapSettingsScope,
  setRendererSelectionVisibility,
  setupLocalization,
  setupRendererSelection,
  setupCacheAnimationFramesToggle
} from './app/bootstrap/dom';
import { setCacheAnimationFrames } from './renderer/mobVisuals/spriteSheets';
import { createMapSubscriptionManager } from './app/subscriptions/map';
import { createBarricadeController } from './app/subscriptions/barricade';
import { createSessionSubscriptionManager } from './app/subscriptions/session';
import { setupHotkeys } from './app/input/hotkeys';
import {
  INVENTORY_DROP_ON_GROUND_EVENT,
  type InventoryDropOnGroundEvent,
  type PlacementConfig,
} from './controller/InputController';
import type { AdminWindowHandle } from './ui/admin';
import { setWindowPersistenceScope, windowRegistry } from './ui/windowing';
import {
  enterDungeonFromUserMenu as enterDungeonFromUserMenuLifecycle,
  loadActiveMap as loadActiveMapLifecycle,
  unloadActiveMap as unloadActiveMapLifecycle,
} from './app/lifecycle/mapLifecycle';
import { WorldTransitionCoordinator } from './app/lifecycle/WorldTransitionCoordinator';
import { createVisualAssetPlacementOffsetHotkeys } from './visualAssets/debugPlacementOffset';
import { createConfirmPopup } from './ui/ConfirmPopup';
import { createShopWindow } from './ui/ShopWindow';
import type { ShopItem } from './ui/ShopWindow';
import { CraftingWindow } from './ui/CraftingWindow/index';
import { setGlobalLogLevel } from 'spacetimedb';
import { showSignTextPanel } from './ui/SignTextPanel';
import { LOCAL_MESSAGE_EVENT } from './ui/ChatBox';
import type { SubscriptionHandle } from './spacetime/core/SubscriptionFactory';
import { saveJsonDocument } from './app/admin/mapAsset';
import { WorldSurface } from './model/world/WorldSurface';
import {
  resolveSnapshotPositionToWorld,
} from './model/world/sceneCoordinates';

const TILE_SIZE_PX = 73;

type RuntimeConfig = {
  username?: string;
  password?: string;
  playerId: string;
  instanceId: string;
};

type Cleanup = () => void;

type AdminRuntime = {
  window: AdminWindowHandle;
  cleanup: Cleanup;
};

function createMapHandlers(params: {
  client: SpaceTimeClient;
  config: RuntimeConfig;
  mapCache: Map<string, MapDefinition>;
  gameState: GameState;
  renderer: TileMapRenderer;
  statusBar: ReturnType<typeof createStatusBar> | null;
  hud: HTMLElement | null;
  playerInventory: PlayerInventory;
  inputControllerRef: () => InputController | null;
  mapSubscriptionManager: ReturnType<typeof createMapSubscriptionManager>;
  inventoryCapacityRef: { current: number };
}) {
  const unloadActiveMap = (options?: { preserveVisualState?: boolean }): void => {
    unloadActiveMapLifecycle({
      stopMapSubscriptions: (stopOptions) => params.mapSubscriptionManager.stop(stopOptions),
      gameState: params.gameState,
      preserveVisualState: options?.preserveVisualState,
    });
  };

  const loadActiveMap = async (): Promise<void> => {
    await loadActiveMapLifecycle({
      client: params.client,
      config: params.config,
      mapCache: params.mapCache,
      gameState: params.gameState,
      renderer: params.renderer,
      statusBar: params.statusBar,
      hud: params.hud,
      getInventoryCapacity: () => params.inventoryCapacityRef.current,
      setInventoryCapacity: (next) => {
        params.inventoryCapacityRef.current = next;
      },
      startMapSubscriptions: () => params.mapSubscriptionManager.start(),
      onAfterMapLoaded: (map) => {
        params.inputControllerRef()?.setGrid(getGrid(map.gridType));
        params.playerInventory.setStorageAvailable(map.mapKind === 'town');
      },
    });
  };

  return { unloadActiveMap, loadActiveMap };
}

function setupPlayerInventoryEditing(playerInventory: PlayerInventory, skillBar: SkillBar): void {
  playerInventory.onOpen(() => {
    skillBar.setEditable(true);
  });

  playerInventory.onClose(() => {
    skillBar.setEditable(false);
  });
}

function setupChestInteractions(params: {
  gameState: GameState;
  chestUI: ChestUI;
  statusBar: ReturnType<typeof createStatusBar> | null;
}): Cleanup {
  const isLootContainerObject = (object: { objectType?: string }): boolean =>
    object.objectType === 'chest' || object.objectType === 'ground_item';

  const handleGameStateChange = ((event: Event) => {
    const detail = (event as CustomEvent).detail as import('./model/gamestate/types').StateChangeDetail;
    if (detail.type === 'tickUpdated') {
      params.statusBar?.update({
        statusEffects: params.gameState.getActiveStatusEffects(),
      });
      return;
    }
    if (detail.type === 'chestInventoryUpdated') {
      if (detail.rows.length > 0) {
        const objectId = detail.rows[0].objectId;
        const object = params.gameState.getObjects().find((row) => row.id === objectId && isLootContainerObject(row));
        if (object && params.chestUI.getCurrentObjectId() !== objectId) {
          void params.chestUI.showObjectId(objectId);
        }
      } else {
        params.chestUI.hide();
      }
    }
  }) as EventListener;

  params.gameState.addEventListener('stateChanged', handleGameStateChange);

  return () => {
    params.gameState.removeEventListener('stateChanged', handleGameStateChange);
  };
}

function applyWindowPersistenceAfterLogin(config: RuntimeConfig): void {
  // Contract: set per-user scope first, then rehydrate existing registered windows.
  // Reversing this order can restore defaults under null scope and lose persisted UI state.
  setWindowPersistenceScope(config.username ?? config.playerId);
  windowRegistry.rehydrateAll();
}

async function bootstrapGame(): Promise<void> {
  const DEBUG_WORLD_CONTINUITY = true;
  let debugLastAppliedWorldPos: { x: number; y: number } | null = null;
  let debugSuppressedJumpCount = 0;
  setGlobalLogLevel('warn');
  ensureAppRoots('play');
  const {
    stage,
    hud,
    overlay,
    unpauseButton,
    logoffButton,
    keyBindingsButton,
    inventoryOverlay,
    inventoryGrid,
    inventoryClose,
    codexOverlay,
    codexClose,
    debugOverlay,
    debugClose,
    itemBarSlots,
    skillBarSlots,
    statusBarRoot,
    statusEffectsRoot,
    languageSelect,
    rendererSelect,
    rendererRow,
    cacheFramesCheckbox,
  } = queryBootstrapDom();
  const bootstrapSettings = getBootstrapSettings();
  setupLocalization(languageSelect);
  setupRendererSelection(rendererSelect);
  setupCacheAnimationFramesToggle(cacheFramesCheckbox, setCacheAnimationFrames);
  document.documentElement.dataset.rendererMode = bootstrapSettings.renderer;

  const keyBindings = createKeyBindings();
  keyBindings.install();
  setWindowPersistenceScope(null);
  codexOverlay.hidden = true;

  if (hud) hud.textContent = t('hud.connecting');

  const eventHub = new EventHub();
  const directionalButtons = document.querySelectorAll<HTMLButtonElement>('[data-direction]');
  const config = loadSpaceTimeConfig();
  const spaceTimeClient = new SpaceTimeClient({ config });
  const siteAuthButton = getSiteAuthButton();
  let isAuthenticated = false;
  let isAuthPromptInFlight = false;
  const mapCache = new Map<string, MapDefinition>();
  const itemBarUtils = new ItemBar(itemBarSlots, spaceTimeClient, eventHub, inventoryOverlay);
  const confirmPopup = createConfirmPopup();
  const shopWindow = createShopWindow({
    confirmPopup,
    onBuy: (itemId, quantity) => spaceTimeClient.interactions.buyMarketStallItem(itemId, quantity),
    onMessage: (msg) => eventHub.emit(LOCAL_MESSAGE_EVENT, msg),
  });
  const craftingWindow = new CraftingWindow(spaceTimeClient);
  const chestUI = new ChestUI(spaceTimeClient, spaceTimeClient.inventory);

  const handleLoginClickWhileUnauthenticated = async (): Promise<void> => {
    if (isAuthPromptInFlight || isAuthenticated) {
      return;
    }
    isAuthPromptInFlight = true;
    if (siteAuthButton) {
      siteAuthButton.disabled = true;
    }
    try {
      const didLogin = await runAuthFlow({
        loginPrompt: showLoginPrompt(),
        spaceTimeClient,
        keyBindings,
        config,
        requireAuthenticated: true,
      });
      if (didLogin) {
        isAuthenticated = true;
        setSiteAuthButtonState(true, config.username ?? config.playerDisplayName);
        window.location.reload();
      } else {
        setSiteAuthButtonState(false);
      }
    } catch (error) {
      console.error('[Auth] Interactive login failed', error);
      setSiteAuthButtonState(false);
    } finally {
      isAuthPromptInFlight = false;
      if (siteAuthButton) {
        siteAuthButton.disabled = false;
      }
    }
  };

  siteAuthButton?.addEventListener('click', () => {
    if (!isAuthenticated) {
      void handleLoginClickWhileUnauthenticated();
    }
  });

  let didRestoreSession = false;
  try {
    didRestoreSession = await runAuthFlow({
      spaceTimeClient,
      keyBindings,
      config,
      requireAuthenticated: false,
    });
  } catch (error) {
    console.warn('[Auth] Session restore failed', error);
  }
  if (!didRestoreSession) {
    try {
      await runAuthFlow({
        loginPrompt: showLoginPrompt(),
        spaceTimeClient,
        keyBindings,
        config,
        requireAuthenticated: true,
      });
      isAuthenticated = true;
    } catch (error) {
      console.error('[Auth] Initial login failed', error);
      setSiteAuthButtonState(false);
      throw error;
    }
  } else {
    isAuthenticated = true;
  }
  setSiteAuthButtonState(true, config.username ?? config.playerDisplayName);
  const runtimeConfig = requireAuthenticatedConfig(config);
  setBootstrapSettingsScope(runtimeConfig.playerId);
  const scopedBootstrapSettings = getBootstrapSettings();
  document.documentElement.dataset.rendererMode = '2d';
  if (languageSelect) {
    languageSelect.value = scopedBootstrapSettings.language;
  }
  if (rendererSelect) {
    rendererSelect.value = '2d';
  }
  setRendererSelectionVisibility(rendererRow, rendererSelect, false);
  applyWindowPersistenceAfterLogin(runtimeConfig);
  const codexWindow = new CodexWindow(codexOverlay, codexClose);
  const codexPicker = createCodexPicker();
  const playerInventory = new PlayerInventory(spaceTimeClient, inventoryOverlay, inventoryGrid, inventoryClose, codexPicker);
  const debugWindow = new DebugWindow(debugOverlay, debugClose);

  const dummyMap = buildDemoMap();
  const gameState = new GameState(dummyMap, { x: 0, y: 0 }, 'loading');
  const worldSurface = new WorldSurface(gameState);
  const renderer = await createTileMapRenderer('2d', {
    container: stage,
    map: dummyMap,
    tileSize: TILE_SIZE_PX,
    gameState: gameState,
    eventHub,
    projectionMode: 'perspective',
  });
  const statusBar = statusBarRoot ? createStatusBar(
    statusBarRoot,
    gameState,
    statusEffectsRoot ?? undefined,
    (effectId: string) => {
      void spaceTimeClient.skills.cancelStatusEffect(effectId);
    }
  ) : null;
  const skillBarUtils = new SkillBar(skillBarSlots, spaceTimeClient, eventHub, gameState, codexPicker);

  if (hud) hud.textContent = t('hud.loadingWorld');

  const inventoryCapacityRef = { current: 10 };
  let latestMyPlayerSnapshot: PlayerSnapshot | null = null;
  let transitionCoordinator: WorldTransitionCoordinator | null = null;
  const USER_MENU_DUNGEONS: ReadonlyArray<{ id: string; name: string }> = [
    { id: 'starter_town', name: t('dungeons.list.starterTown') },
    { id: 'starter_crossroads', name: t('dungeons.list.starterCrossroads') },
    { id: 'overworld_north', name: t('dungeons.list.overworldNorth') },
  ];
  let mapSubscriptionManager: ReturnType<typeof createMapSubscriptionManager> | null = null;

  setupPlayerInventoryEditing(playerInventory, skillBarUtils);

  const handleMyPlayerUpdate = (thisPlayer: PlayerSnapshot | null): void => {
    latestMyPlayerSnapshot = thisPlayer;
    if (!thisPlayer) return;
    statusBar?.update({
      hp: thisPlayer.hp,
      maxHp: thisPlayer.maxHp,
      mana: thisPlayer.mana,
      maxMana: thisPlayer.maxMana,
      stamina: thisPlayer.stamina,
      maxStamina: thisPlayer.maxStamina,
      statusEffects: gameState.getActiveStatusEffects(),
    });

    inventoryCapacityRef.current = thisPlayer.inventoryCapacity || inventoryCapacityRef.current;
    playerInventory.updateCapacity(inventoryCapacityRef.current);
    playerInventory.updateStorageCapacity(thisPlayer.storageCapacity);
    gameState.setMoveDistance(thisPlayer.moveDistance);
    gameState.setViewRadius(thisPlayer.viewRadius);

    gameState.updateServerQueue(thisPlayer.queue);
    const authoritativePosition = resolveSnapshotPositionToWorld(thisPlayer);
    if (DEBUG_WORLD_CONTINUITY) {
      const prev = debugLastAppliedWorldPos;
      if (prev) {
        const dx = authoritativePosition.x - prev.x;
        const dy = authoritativePosition.y - prev.y;
        const jump = Math.sqrt((dx * dx) + (dy * dy));
        const suspiciousOverworldJump = (
          gameState.getMap().mapKind === 'overworld'
          && jump > 3
        );
        if (suspiciousOverworldJump) {
          debugSuppressedJumpCount += 1;
          console.warn('[WORLDDBG main] suppressed suspicious authoritative jump', {
            expectation: 'EXPECTATION: continuous overworld movement should not jump >3 tiles in one authoritative step; suppressing to prevent snap.',
            suppressedCount: debugSuppressedJumpCount,
            jump,
            from: prev,
            to: authoritativePosition,
            snapshot: {
              currentMapId: thisPlayer.currentMapId,
              currentInstanceId: thisPlayer.currentInstanceId,
              mapX: thisPlayer.mapX,
              mapY: thisPlayer.mapY,
              worldX: thisPlayer.worldX,
              worldY: thisPlayer.worldY,
            },
          });
          return;
        }
        if (jump > 2.5) {
          console.warn('[WORLDDBG main] large authoritative jump', {
            expectation: 'EXPECTATION: normal streamed movement should be <= ~1 tile per tick.',
            jump,
            from: prev,
            to: authoritativePosition,
          });
        }
      }
      debugLastAppliedWorldPos = { ...authoritativePosition };
    }
    gameState.applyAuthoritativeState(authoritativePosition, thisPlayer.rotation);

  };

  gameState.addEventListener('stateChanged', ((event: Event) => {
    const detail = (event as CustomEvent).detail as import('./model/gamestate/types').StateChangeDetail;
    if (detail.type === 'chunkWindowUpdated') {
      transitionCoordinator?.onChunkWindowUpdated();
    }
  }) as EventListener);

  const entityIdCard = createEntityIdCard({ isAdmin: true });
  const actorInventoryWindow = createActorInventoryWindow();
  const selfCharacterWindow = createSelfCharacterWindow({
    getProfile: () => {
      const live = mapSubscriptionManager?.getPlayerInformation(runtimeConfig.playerId);
      const appearance = gameState.getSelfAppearance();
      return {
        actorId: live?.entityId || gameState.getSelfEntityId() || runtimeConfig.playerId,
        playerId: runtimeConfig.playerId,
        name: live?.displayName || runtimeConfig.playerDisplayName,
        guildName: live?.guildName,
        hp: live?.hp,
        maxHp: live?.maxHp,
        mana: latestMyPlayerSnapshot?.mana,
        maxMana: latestMyPlayerSnapshot?.maxMana,
        stamina: latestMyPlayerSnapshot?.stamina,
        maxStamina: latestMyPlayerSnapshot?.maxStamina,
        moveDistance: latestMyPlayerSnapshot?.moveDistance,
        viewRadius: latestMyPlayerSnapshot?.viewRadius,
        entityType: appearance.entityType || 'player',
        color: appearance.color || '#3b82f6',
        accessoriesJson: appearance.accessoriesJson || '{}',
      };
    },
  });
  let pauseController: PauseController | null = null;

  mapSubscriptionManager = createMapSubscriptionManager({
    client: spaceTimeClient,
    config: runtimeConfig,
    gameState,
    renderer,
    mapCache,
    debugWindow,
    statusBar,
    entityIdCard,
    selfCharacterWindow,
    eventHub,
    onMyPlayerUpdate: handleMyPlayerUpdate,
    onStreamedOverworldAdopted: ({ map, mapId, position, rotation }) => {
      renderer.setCharacterPosition(position, { rotation });
      inputControllerRef?.setGrid(getGrid(map.gridType));
      playerInventory.setStorageAvailable(map.mapKind === 'town');
      if (hud) {
        hud.textContent = t('hud.mapStatus', { mapId, x: position.x, y: position.y });
      }
    },
  });

  const visualAssetPlacementOffsetHotkeys = createVisualAssetPlacementOffsetHotkeys(renderer);
  const cameraController = new CameraController(renderer);
  const minimap = createMinimap(gameState, renderer, cameraController, runtimeConfig.username);

  const sessionSubscriptionManager = createSessionSubscriptionManager({
    client: spaceTimeClient,
    config: { username: runtimeConfig.username },
    gameState,
    renderer,
    cameraController,
    eventHub,
    hud,
    playerInventory,
    codexWindow,
    codexPicker,
    itemBarUtils,
    skillBarUtils,
    entityIdCard,
    dungeons: USER_MENU_DUNGEONS,
    onDungeonEnter: enterDungeonFromUserMenu,
  });
  const barricadeController = createBarricadeController({
    client: spaceTimeClient,
    gameState,
    eventHub,
  });

  renderer.addEventListener('entityContextAction', (event: Event) => {
    const detail = (event as EntityContextActionEvent).detail;
    if (detail.action === 'inventory') {
      if (!detail.profile) return;
      const profile = { ...detail.profile };
      void (async () => {
        const allRows = await spaceTimeClient.inventory.fetchVisibleActorInventory();
        const rows = allRows.filter((row) => row.actorId === profile.actorId);
        const itemCatalog = spaceTimeClient.catalogs.getCachedItemCatalog()
          ?? await spaceTimeClient.catalogs.syncItemCatalog();
        actorInventoryWindow.open(profile, rows, itemCatalog.entries);
      })();
      return;
    }
    if (detail.action === 'id') {
      if (!detail.profile) return;
      const profile = { ...detail.profile };
      if (profile.kind === 'remotePlayer' && profile.playerId) {
        const live = mapSubscriptionManager?.getPlayerInformation(profile.playerId);
        if (live) {
          profile.actorId = live.entityId || profile.actorId;
          profile.name = live.displayName || profile.name;
          profile.guildName = live.guildName;
          profile.hp = live.hp;
          profile.maxHp = live.maxHp;
          profile.rotation = live.rotation;
        }
      }
      entityIdCard.open(profile);
      return;
    }
    if (detail.action === 'join_barricade') {
      if (!detail.targetEntityId) return;
      void barricadeController.joinRoomByHostEntityId(detail.targetEntityId, detail.targetPlayerId);
      return;
    }
    if (detail.action !== 'trade') return;
    if (!detail.targetName) return;
    void sessionSubscriptionManager.getUserMenuPopupHandle()?.openTradeWith(detail.targetName);
  });

  let inputControllerRef: InputController | null = null;
  const { unloadActiveMap, loadActiveMap } = createMapHandlers({
    client: spaceTimeClient,
    config,
    mapCache,
    gameState,
    renderer,
    statusBar,
    hud,
    playerInventory,
    inputControllerRef: () => inputControllerRef,
    mapSubscriptionManager: mapSubscriptionManager!,
    inventoryCapacityRef,
  });

  const performMapFadeTransition = async (): Promise<void> => {
    if (renderer.isPortalTransitioning() || gameState.getIsTransitioning()) {
      return;
    }

    const waitForRenderFrames = async (frameCount = 2): Promise<void> => {
      for (let i = 0; i < frameCount; i += 1) {
        await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
      }
    };

    await new Promise<void>((resolve, reject) => {
      gameState.startPortalTransition('authoritative-map-sync');
      renderer.startPortalTransition(
        async () => {
          try {
            unloadActiveMap();
            await loadActiveMap();
            await waitForRenderFrames(2);
            renderer.startPortalFadeIn();
            resolve();
          } catch (error) {
            console.error('Failed to complete map transition', error);
            gameState.setTransitioning(false);
            renderer.cancelPortalTransition();
            if (hud) {
              hud.textContent = t('hud.errorLoadingMap');
            }
            reject(error);
          }
        },
        () => { /* transition complete */ }
      );
    });
  };
  transitionCoordinator = new WorldTransitionCoordinator({
    gameState,
    runtimeConfig,
    getLatestSnapshot: () => latestMyPlayerSnapshot,
    tryAdoptStreamedOverworldMap: (thisPlayer) => mapSubscriptionManager?.tryAdoptStreamedOverworldMap(thisPlayer) ?? false,
    performMapFadeTransition,
    onMapSyncError: (error) => {
      console.error('[MapSync] Failed to resync active map to authoritative server map', error);
    },
  });

  async function enterDungeonFromUserMenu(dungeonId: string): Promise<void> {
    await enterDungeonFromUserMenuLifecycle(
      {
        pauseController,
        client: spaceTimeClient,
        unloadActiveMap,
        loadActiveMap,
      },
      dungeonId
    );
  }

  await sessionSubscriptionManager.start();
  await barricadeController.start();
  await spaceTimeClient.interactions.subscribeToInteractionResponses((response) => {
    if (response.kind === 'sign_text') {
      try {
        const payload = JSON.parse(response.payloadJson) as { text?: unknown };
        if (typeof payload.text === 'string' && payload.text.trim().length > 0) {
          showSignTextPanel(payload.text.trim());
        }
      } catch (error) {
        console.warn('[Interactions] Failed to parse sign_text payload', error);
      }
      return;
    }

    if (response.kind === 'identify_object') {
      try {
        const payload = JSON.parse(response.payloadJson) as { message?: unknown };
        if (typeof payload.message === 'string' && payload.message.trim().length > 0) {
          eventHub.emit(LOCAL_MESSAGE_EVENT, payload.message.trim());
        } else {
          eventHub.emit(LOCAL_MESSAGE_EVENT, response.payloadJson);
        }
      } catch (error) {
        console.warn('[Interactions] Failed to parse identify_object payload', error);
      }
    }

    if (response.kind === 'shop_open') {
      try {
        const payload = JSON.parse(response.payloadJson) as { shopId?: unknown; items?: ShopItem[] };
        if (payload.shopId === 'market_stall') {
          shopWindow.open(payload.items ?? []);
        }
      } catch (error) {
        console.warn('[Interactions] Failed to parse shop_open payload', error);
      }
    }

    if (response.kind === 'crafting_open') {
      try {
        const payload = JSON.parse(response.payloadJson) as { stationType?: unknown; objectId?: unknown };
        const stationType = typeof payload.stationType === 'string' ? payload.stationType : 'workbench';
        const objectId = typeof payload.objectId === 'string' ? payload.objectId : '';
        if (objectId) {
          void craftingWindow.showStation(objectId, stationType);
        }
      } catch (error) {
        console.warn('[Interactions] Failed to parse crafting_open payload', error);
      }
    }

    if (response.kind === 'interaction_session_closed') {
      try {
        const payload = JSON.parse(response.payloadJson) as { kind?: unknown; objectId?: unknown };
        const kind = typeof payload.kind === 'string' ? payload.kind : '';
        const objectId = typeof payload.objectId === 'string' ? payload.objectId : '';
        if (kind === 'shop') {
          shopWindow.close();
        } else if (kind === 'crafting_station') {
          if (!objectId || craftingWindow.getCurrentObjectId() === objectId) {
            craftingWindow.hide();
          }
        } else if (kind === 'chest') {
          if (!objectId || chestUI.getCurrentObjectId() === objectId) {
            chestUI.hide();
          }
        }
      } catch (error) {
        console.warn('[Interactions] Failed to parse interaction_session_closed payload', error);
      }
    }

    if (response.kind === 'craft_result') {
      craftingWindow.handleCraftResult(response.payloadJson);
    }
  });
  await spaceTimeClient.players.subscribeToMyStatusEffects({
    onUpdate: (effects) => {
      gameState.setStatusEffects(effects);
      statusBar?.update({
        statusEffects: effects,
      });
    }
  });
  await loadActiveMap();

  const inputController = new InputController({
    renderer,
    worldSurface,
    getReferencePosition: () => gameState.getQueueCursor(),
    getReferenceRotation: () => gameState.getQueueFrontRotation(),
    directionalButtons,
    eventHub
  });
  inputController.setGrid(getGrid(gameState.getMap().gridType));
  inputControllerRef = inputController;
  const playerSnapshot = await spaceTimeClient.players.fetchPlayerSnapshot(runtimeConfig.playerId);
  if (!playerSnapshot) {
    throw new Error(`Player ${runtimeConfig.playerId} not found`);
  }
  const initialAdminStatus = await spaceTimeClient.admin.getMyAdminStatus();
  let isAdmin = initialAdminStatus?.isAdmin === true;
  let isSuperAdmin = initialAdminStatus?.isSuperAdmin === true;
  let spawnZoneOverlaySubscription: SubscriptionHandle | null = null;
  let adminActionResultSubscription: SubscriptionHandle | null = null;
  let latestAdminActionResultUpdatedAt = -1;
  let adminActionResultPrimed = false;
  const adminActionToast = document.createElement('div');
  Object.assign(adminActionToast.style, {
    position: 'fixed',
    top: '18px',
    left: '50%',
    transform: 'translateX(-50%)',
    zIndex: '99999',
    pointerEvents: 'none',
    display: 'none',
    opacity: '0',
    transition: 'opacity 220ms ease-out',
    borderRadius: '8px',
    padding: '10px 14px',
    font: '600 13px monospace',
    boxShadow: '0 10px 28px rgba(0,0,0,0.35)',
    maxWidth: 'min(88vw, 900px)',
    textAlign: 'center',
    whiteSpace: 'pre-wrap',
  });
  document.body.appendChild(adminActionToast);
  let adminActionToastHideTimeout: number | null = null;
  let adminActionToastFadeTimeout: number | null = null;
  const ADMIN_TOAST_PALETTES = {
    success: { background: 'rgba(6, 78, 59, 0.96)', color: '#d1fae5', border: '1px solid rgba(16, 185, 129, 0.95)' },
    error:   { background: 'rgba(127, 29, 29, 0.96)', color: '#fee2e2', border: '1px solid rgba(239, 68, 68, 0.95)' },
    info:    { background: 'rgba(30, 41, 59, 0.96)', color: '#e2e8f0', border: '1px solid rgba(148, 163, 184, 0.95)' },
  } as const;
  type AdminToastKind = keyof typeof ADMIN_TOAST_PALETTES;
  const showAdminActionToast = (message: string, kind: AdminToastKind = 'info'): void => {
    if (adminActionToastHideTimeout !== null) {
      window.clearTimeout(adminActionToastHideTimeout);
      adminActionToastHideTimeout = null;
    }
    if (adminActionToastFadeTimeout !== null) {
      window.clearTimeout(adminActionToastFadeTimeout);
      adminActionToastFadeTimeout = null;
    }
    const palette = ADMIN_TOAST_PALETTES[kind];
    adminActionToast.style.background = palette.background;
    adminActionToast.style.color = palette.color;
    adminActionToast.style.border = palette.border;
    adminActionToast.textContent = message;
    adminActionToast.style.display = 'block';
    adminActionToast.style.opacity = '1';
    adminActionToastFadeTimeout = window.setTimeout(() => {
      adminActionToast.style.opacity = '0';
      adminActionToastHideTimeout = window.setTimeout(() => {
        adminActionToast.style.display = 'none';
      }, 280);
    }, 2400);
  };

  const setAdminSpawnZoneOverlayEnabled = (enabled: boolean): void => {
    if ('setAdminSpawnZoneOverlayEnabled' in renderer && typeof renderer.setAdminSpawnZoneOverlayEnabled === 'function') {
      renderer.setAdminSpawnZoneOverlayEnabled(enabled);
    }
  };

  const setAdminPortalOverlayEnabled = (enabled: boolean): void => {
    if ('setAdminPortalOverlayEnabled' in renderer && typeof renderer.setAdminPortalOverlayEnabled === 'function') {
      renderer.setAdminPortalOverlayEnabled(enabled);
    }
  };

  const setAdminSpawnZones = (zones: import('./spacetime/types').AdminSpawnZoneRecord[]): void => {
    if ('setAdminSpawnZones' in renderer && typeof renderer.setAdminSpawnZones === 'function') {
      renderer.setAdminSpawnZones(zones);
    }
  };

  const stopSpawnZoneOverlaySubscription = (): void => {
    spawnZoneOverlaySubscription?.unsubscribe();
    spawnZoneOverlaySubscription = null;
    setAdminSpawnZones([]);
    setAdminSpawnZoneOverlayEnabled(false);
  };

  const stopAdminActionResultSubscription = (): void => {
    adminActionResultSubscription?.unsubscribe();
    adminActionResultSubscription = null;
    latestAdminActionResultUpdatedAt = -1;
    adminActionResultPrimed = false;
  };

  const ensureSpawnZoneOverlaySubscription = async (): Promise<void> => {
    if (!isSuperAdmin || spawnZoneOverlaySubscription) {
      return;
    }
    spawnZoneOverlaySubscription = await spaceTimeClient.admin.subscribeToSpawnZones({
      onUpdate: (zones) => {
        if (!isSuperAdmin) {
          return;
        }
        setAdminSpawnZones(zones);
      },
    });
    setAdminSpawnZoneOverlayEnabled(true);
  };

  const ensureAdminActionResultSubscription = async (): Promise<void> => {
    if (!isSuperAdmin || adminActionResultSubscription) {
      return;
    }
    adminActionResultSubscription = await spaceTimeClient.admin.subscribeToMyAdminActionResult({
      onUpdate: (result) => {
        if (!isSuperAdmin || !result) {
          return;
        }
        if (!adminActionResultPrimed) {
          adminActionResultPrimed = true;
          latestAdminActionResultUpdatedAt = result.updatedAt;
          return;
        }
        if (result.updatedAt <= latestAdminActionResultUpdatedAt) {
          return;
        }
        latestAdminActionResultUpdatedAt = result.updatedAt;
        const kind: AdminToastKind = result.status === 'success'
          ? 'success'
          : result.status === 'error' ? 'error' : 'info';
        showAdminActionToast(result.message, kind);
      },
    });
  };
  let adminRuntime: AdminRuntime | null = null;
  let adminRuntimePromise: Promise<AdminRuntime | null> | null = null;

  const applyAdminToolSelection = (selection: PlacementConfig | null): void => {
    inputController.setInteractionMode(selection ? 'placement' : 'movement');
    inputController.setPlacementConfig(selection);
  };

  const destroyAdminRuntime = (): void => {
    const runtime = adminRuntime;
    adminRuntime = null;
    if (!runtime) {
      applyAdminToolSelection(null);
      return;
    }
    runtime.window.hide();
    runtime.cleanup();
    runtime.window.destroy();
    applyAdminToolSelection(null);
  };

  const ensureAdminRuntime = (): Promise<AdminRuntime | null> => {
    if (!isSuperAdmin) {
      return Promise.resolve(null);
    }
    if (adminRuntime) {
      return Promise.resolve(adminRuntime);
    }
    if (adminRuntimePromise) {
      return adminRuntimePromise;
    }

    adminRuntimePromise = (async () => {
      const [
        { createAdminMapEditController },
        { createAdminPlayerHandlers, registerAdminMapHandlers, registerAdminReactiveObjectHandlers, registerAdminVisualObjectHandlers },
        { replaceObjectEditorDefinitions },
        { createAdminWindow },
      ] = await Promise.all([
        import('./app/admin/mapEditController'),
        import('./app/admin/handlers'),
        import('./content/objectEditorRegistry'),
        import('./ui/admin'),
      ]);

      if (!isSuperAdmin) {
        return null;
      }

      const objectEditorCatalog = await spaceTimeClient.catalogs.syncObjectEditorCatalog();
      if (!isSuperAdmin) {
        return null;
      }
      replaceObjectEditorDefinitions(objectEditorCatalog.entries);

      const adminPlayerHandlers = createAdminPlayerHandlers({
        client: spaceTimeClient,
        gameState,
      });
      const adminMapEditController = createAdminMapEditController({
        client: spaceTimeClient,
        gameState,
        renderer,
        mapCache,
        refreshNpcs: async () => undefined,
      });
      const adminWindow = createAdminWindow({
        player: playerSnapshot,
        getIsSuperAdmin: () => isSuperAdmin,
        onToolSelect: applyAdminToolSelection,
        eventHub,
        onWipeAndReloadMaps: () => adminMapEditController.wipeAndReloadMaps(),
        onUploadMapJson: () => adminMapEditController.uploadMapJson(),
        onSaveFrontendMapAsset: () => adminMapEditController.saveFrontendMapAsset(),
        onSetMapDefaultBiome: async ({ mapId, biome }) => {
          await adminMapEditController.setMapDefaultBiome(mapId, biome);
        },
        loadSpawnZones: async () => spaceTimeClient.admin.listSpawnZones(),
        loadSpawnRules: async () => spaceTimeClient.admin.listSpawnRules(),
        loadSpawnRuleBindings: async () => spaceTimeClient.admin.listSpawnRuleBindings(),
        loadMapGroups: async () => spaceTimeClient.admin.listMapGroups(),
        loadMobCatalog: async () => [...(await spaceTimeClient.catalogs.syncMobCatalog()).entries],
        createSpawnZone: async (input) => spaceTimeClient.admin.createSpawnZone(input),
        createNamedSpawnZone: async (input) => spaceTimeClient.admin.createNamedSpawnZone(input),
        updateSpawnZone: async (input) => spaceTimeClient.admin.updateSpawnZone(input),
        deleteSpawnZone: async (zoneId) => spaceTimeClient.admin.deleteSpawnZone(zoneId),
        createSpawnRule: async (input) => spaceTimeClient.admin.createSpawnRule(input),
        createNamedSpawnRule: async (input) => spaceTimeClient.admin.createNamedSpawnRule(input),
        updateSpawnRule: async (input) => spaceTimeClient.admin.updateSpawnRule(input),
        deleteSpawnRule: async (ruleId) => spaceTimeClient.admin.deleteSpawnRule(ruleId),
        createSpawnRuleBinding: async (input) => spaceTimeClient.admin.createSpawnRuleBinding(input),
        deleteSpawnRuleBinding: async (bindingId) => spaceTimeClient.admin.deleteSpawnRuleBinding(bindingId),
        createMapGroup: async (groupId, name) => spaceTimeClient.admin.createMapGroup(groupId, name),
        deleteMapGroup: async (groupId) => spaceTimeClient.admin.deleteMapGroup(groupId),
        addMapToGroup: async (groupId, mapId) => spaceTimeClient.admin.addMapToGroup(groupId, mapId),
        removeMapFromGroup: async (groupId, mapId) => spaceTimeClient.admin.removeMapFromGroup(groupId, mapId),
        exportMapGroupsJson: async () => {
          const groups = await spaceTimeClient.admin.listMapGroups();
          const document = groups.map((g) => ({
            groupId: g.groupId,
            name: g.name,
            memberMapIds: [...g.memberMapIds],
          }));
          await saveJsonDocument(document, {
            pickerId: 'map-groups',
            filename: 'map_groups.json',
            description: 'Map groups JSON',
          });
        },
        loadMapCatalog: async () => spaceTimeClient.admin.listMaps(),
        createMap: async ({ mapId, name, width, height, gridType }) => {
          await spaceTimeClient.admin.createMap(mapId, name, width, height, gridType);
          await spaceTimeClient.admin.createInstance(mapId, 'channel_1');
        },
        deleteMap: async (mapId) => {
          await spaceTimeClient.admin.deleteMap(mapId);
        },
        setMapPvpEnabled: async ({ mapId, pvpEnabled }) => {
          await spaceTimeClient.admin.setMapPvpEnabled(mapId, pvpEnabled);
        },
        moveToMap: async ({ mapId, mapX, mapY, rotation }) => {
          await spaceTimeClient.admin.movePlayerToMap(playerSnapshot.playerId, mapId, mapX, mapY, rotation);
        },
        getCurrentMapId: () => gameState.getCurrentMapId(),
        getCurrentMapGridShape: () => {
          const gridType = gameState.getMap().gridType;
          return gridType === 'square' || gridType === 'triangle' || gridType === 'hex'
            ? gridType
            : 'hex';
        },
        getCurrentMapSize: () => {
          const map = gameState.getMap();
          return { width: map.width, height: map.height };
        },
        scanPlayersOnMap: adminPlayerHandlers.scanPlayersOnMap,
        disconnectPlayerSession: adminPlayerHandlers.disconnectPlayerSession,
        bringPlayerHere: adminPlayerHandlers.bringPlayerHere,
        loadEventListeners: async () => spaceTimeClient.admin.listEventListeners(),
        loadEventListenerAudit: async () => spaceTimeClient.admin.listEventListenerAudit(),
        cleanupEventListeners: async () => spaceTimeClient.admin.cleanupEventListeners(),
        rebuildObjectEventListeners: async () => spaceTimeClient.admin.rebuildObjectEventListeners(),
        setEventListenerEnabled: async (listenerId, enabled) => {
          await spaceTimeClient.admin.setEventListenerEnabled(listenerId, enabled);
        },
      });

      const unregisterAdminMapHandlers = registerAdminMapHandlers({
        eventHub,
        client: spaceTimeClient,
        gameState,
        renderer,
        controller: adminMapEditController,
      });
      const unregisterAdminReactiveObjectHandlers = registerAdminReactiveObjectHandlers({
        eventHub,
        client: spaceTimeClient,
        gameState,
        renderer,
        controller: adminMapEditController,
      });
      const unregisterAdminVisualObjectHandlers = registerAdminVisualObjectHandlers({
        eventHub,
        client: spaceTimeClient,
        gameState,
        renderer,
        controller: adminMapEditController,
      });

      adminRuntime = {
        window: adminWindow,
        cleanup: () => {
          unregisterAdminMapHandlers();
          unregisterAdminReactiveObjectHandlers();
          unregisterAdminVisualObjectHandlers();
        },
      };
      return adminRuntime;
    })().finally(() => {
      adminRuntimePromise = null;
    });

    return adminRuntimePromise;
  };

  const adminWindow: AdminWindowHandle = {
    show(): void {
      void ensureAdminRuntime().then((runtime) => runtime?.window.show());
    },
    hide(): void {
      adminRuntime?.window.hide();
    },
    isOpen(): boolean {
      return adminRuntime?.window.isOpen() ?? false;
    },
    openTab(tab): void {
      void ensureAdminRuntime().then((runtime) => runtime?.window.openTab(tab));
    },
    isOpenOnTab(tab): boolean {
      return adminRuntime?.window.isOpenOnTab(tab) ?? false;
    },
    refresh(): void {
      adminRuntime?.window.refresh();
    },
    destroy(): void {
      destroyAdminRuntime();
    },
  };

  await spaceTimeClient.admin.subscribeToMyAdminStatus({
    onUpdate: (status) => {
      const nextIsAdmin = status?.isAdmin === true;
      const nextIsSuperAdmin = status?.isSuperAdmin === true;
      if (nextIsAdmin === isAdmin && nextIsSuperAdmin === isSuperAdmin) {
        return;
      }
      isAdmin = nextIsAdmin;
      isSuperAdmin = nextIsSuperAdmin;
      setAdminPortalOverlayEnabled(isAdmin);
      if (isSuperAdmin) {
        void ensureSpawnZoneOverlaySubscription();
      } else {
        stopSpawnZoneOverlaySubscription();
      }
      if (isSuperAdmin) {
        void ensureAdminRuntime().then((runtime) => runtime?.window.refresh());
        void ensureAdminActionResultSubscription();
      } else {
        destroyAdminRuntime();
        stopAdminActionResultSubscription();
      }
    },
  });
  if (isSuperAdmin) {
    void ensureSpawnZoneOverlaySubscription();
  } else {
    stopSpawnZoneOverlaySubscription();
  }
  setAdminPortalOverlayEnabled(isAdmin);
  if (isSuperAdmin) {
    void ensureAdminRuntime();
    void ensureAdminActionResultSubscription();
  } else {
    stopAdminActionResultSubscription();
  }

  const cleanupChestInteractions = setupChestInteractions({
    gameState,
    chestUI,
    statusBar,
  });
  const handleInventoryDropOnGround = (detail: InventoryDropOnGroundEvent | undefined): void => {
    const inventoryId = detail?.inventoryId?.trim();
    if (!inventoryId) {
      return;
    }
    void spaceTimeClient.inventory.dropInventoryItemOnGround(inventoryId)
      .catch((err) => console.error('[Inventory] Failed to drop item on ground', err));
  };
  eventHub.on(INVENTORY_DROP_ON_GROUND_EVENT, handleInventoryDropOnGround);

  new IntentController(inputController, renderer, gameState, eventHub, {
    client: spaceTimeClient,
    characterId: runtimeConfig.playerId,
    instanceId: runtimeConfig.instanceId,
    getTickTarget: () => gameState.claimNextTickTarget(),
  }, hud);

  let keyBindingsPanelVisible = false;
  pauseController = new PauseController({ overlay, toggleButton: unpauseButton, eventHub });
  const keyBindingsPanel = createKeyBindingsPanel(keyBindings, {
    onShow: () => {
      keyBindingsPanelVisible = true;
    },
    onHide: () => {
      keyBindingsPanelVisible = false;
    },
  });
  document.body.appendChild(keyBindingsPanel.element);

  keyBindingsButton?.addEventListener('click', () => {
    keyBindingsPanel.show();
  });

  const handleLogoff = async (): Promise<void> => {
    if (logoffButton.disabled) return;
    logoffButton.disabled = true;
    if (siteAuthButton) {
      siteAuthButton.disabled = true;
    }
    let disconnectError: Error | null = null;
    try {
      await spaceTimeClient.disconnect();
    } catch (error) {
      disconnectError = error instanceof Error ? error : new Error(String(error));
    } finally {
      clearLoginCredentials();
      window.location.reload();
    }

    if (disconnectError) {
      ActionLogger.failure('Log off', disconnectError);
    }
  };

  logoffButton.addEventListener('click', () => {
    void handleLogoff();
  });
  siteAuthButton?.addEventListener('click', () => {
    if (isAuthenticated) {
      void handleLogoff();
    }
  });

  const hotkeys = setupHotkeys({
    pauseController,
    inputController,
    playerInventory,
    selfCharacterWindow,
    chatBox: sessionSubscriptionManager.getChatBoxHandle()!,
    minimap,
    chestUI,
    codexWindow,
    debugWindow,
    adminWindow,
    inventoryOverlay,
    codexOverlay,
    debugOverlay,
    itemBarUtils,
    skillBarUtils,
    keyBindingsPanel,
    isKeyBindingsPanelVisible: () => keyBindingsPanelVisible,
    isAdminWindowAvailable: () => isSuperAdmin,
    getUserMenuPopupHandle: () => sessionSubscriptionManager.getUserMenuPopupHandle(),
  });

  window.addEventListener('beforeunload', () => {
    const cleanups: Cleanup[] = [
      // Do not issue a global logout on tab/window unload.
      // Explicit user logoff is handled by `handleLogoff`; unload should only
      // detach this client to avoid cross-tab/session flapping.
      () => { void spaceTimeClient.disconnect({ skipLogout: true }); },
      () => hotkeys.dispose(),
      () => eventHub.off(INVENTORY_DROP_ON_GROUND_EVENT, handleInventoryDropOnGround),
      cleanupChestInteractions,
      () => sessionSubscriptionManager.stop(),
      () => barricadeController.stop(),
      () => mapSubscriptionManager?.stop(),
      () => transitionCoordinator?.dispose(),
      () => stopSpawnZoneOverlaySubscription(),
      () => stopAdminActionResultSubscription(),
      () => entityIdCard.destroy(),
      () => actorInventoryWindow.destroy(),
      () => selfCharacterWindow.destroy(),
      () => minimap.destroy(),
      () => cameraController.dispose(),
      () => visualAssetPlacementOffsetHotkeys.dispose(),
      cleanupHexPathStretchHotkeys,
      () => keyBindings.dispose(),
      () => statusBar?.destroy(),
      () => chestUI.destroy(),
      () => craftingWindow.destroy(),
      () => adminWindow.destroy(),
      () => debugWindow.destroy(),
      () => codexPicker.destroy(),
      () => codexWindow.destroy(),
      () => playerInventory.destroy(),
      () => adminActionToast.remove(),
    ];
    cleanups.forEach((cleanup) => {
      cleanup();
    });
  });

  hotkeys.setContext('gameplay');
} // End bootstrap

if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(console.error);
  });
}

const route = getAppRoute();
if (route === 'community') {
  bootstrapCommunity().catch(console.error);
} else {
  bootstrapGame().catch(console.error);
}
