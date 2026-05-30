import { vi } from 'vitest';
import {
  GameState,
  buildDemoMap,
  type MapDefinition,
  type TilePosition,
  type QueuedIntent,
  type PortalData,
} from '../../src/model/gamestate/GameState';
import type { IntentControllerConfig } from '../../src/controller/IntentController';
import { InputController } from '../../src/controller/InputController';
import { EventHub } from '../../src/events/EventHub';
import type { TileMapRenderer } from '../../src/renderer/tilemap/TileMapRenderer';
import type { SpaceTimeClient } from '../../src/spacetime/SpaceTimeClient';
import type { ConfirmPopupHandle } from '../../src/ui/ConfirmPopup';
import { WorldSurface } from '../../src/model/world/WorldSurface';

export interface TestGameStateOptions {
  map?: MapDefinition;
  initialPosition?: TilePosition;
  mapId?: string;
}

export function createTestGameState(options?: TestGameStateOptions): GameState {
  const map = options?.map ?? buildDemoMap();
  const position = options?.initialPosition ?? { x: 1, y: 1 };
  const mapId = options?.mapId ?? 'test-map';
  return new GameState(map, position, mapId);
}

export function addPortal(map: MapDefinition, portal: PortalData): void {
  (map.portals as PortalData[]).push(portal);
}

export function createStubSpaceTimeClient(overrides?: Partial<SpaceTimeClient>): SpaceTimeClient {
  const base: Partial<SpaceTimeClient> = {
    intents: {
      enqueueIntent: vi.fn(async () => ''),
      clearIntentQueue: vi.fn(async () => undefined)
    } as any
  };
  return Object.assign({}, base, overrides) as SpaceTimeClient;
}

export function createIntentControllerConfig(overrides?: Partial<IntentControllerConfig>): IntentControllerConfig {
  const confirmPopup: ConfirmPopupHandle = {
    show: async () => true,
    hide: () => undefined,
    destroy: () => undefined,
  };
  return {
    client: overrides?.client ?? createStubSpaceTimeClient(),
    characterId: overrides?.characterId ?? 'test-character',
    instanceId: overrides?.instanceId ?? 'test-instance',
    getTickTarget: overrides?.getTickTarget ?? (() => 1),
    confirmPopup: overrides?.confirmPopup ?? confirmPopup,
  };
}

export interface InputControllerFactoryOptions {
  directionalButtons?: HTMLButtonElement[];
  referencePosition?: () => TilePosition;
  referenceFacing?: () => number;
}

export function createInputControllerForTest(
  renderer: TileMapRenderer,
  gameState: GameState,
  events: EventHub,
  options?: InputControllerFactoryOptions
): InputController {
  return new InputController({
    renderer,
    worldSurface: new WorldSurface(gameState),
    getReferencePosition: options?.referencePosition ?? (() => gameState.getQueueCursor()),
    getReferenceRotation: options?.referenceFacing ?? (() => gameState.getQueueFrontRotation()),
    eventHub: events,
    directionalButtons: options?.directionalButtons
  });
}

export function extractMovePositions(intents: ReadonlyArray<QueuedIntent>): TilePosition[] {
  return intents
    .filter((intent): intent is Extract<QueuedIntent, { type: 'moveToTile' }> => intent.type === 'moveToTile')
    .map((intent) => ({ ...intent.position }));
}

export class FakeRenderer extends EventTarget {
  public readonly view: HTMLCanvasElement;
  public lastCharacterPosition: TilePosition | null = null;
  public lastQueue: (TilePosition | null)[] = [];

  constructor() {
    super();
    this.view = document.createElement('canvas');
  }

  public setCharacterPosition(position: TilePosition, _options?: { immediate?: boolean; facing?: number }): void {
    this.lastCharacterPosition = { ...position };
  }

  public setQueuePreview(queue: (TilePosition | null)[]): void {
    this.lastQueue = queue.slice();
  }

  public emitTileSelection(tile: TilePosition, options?: { shiftKey?: boolean; button?: number }): void {
    const event = new CustomEvent('tileSelected', {
      detail: { tile, shiftKey: options?.shiftKey, button: options?.button ?? 0 }
    });
    this.dispatchEvent(event);
  }
}
