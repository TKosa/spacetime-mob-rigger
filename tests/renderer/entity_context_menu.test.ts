import { describe, expect, it } from 'vitest';

import { getGrid } from '../../src/grid';
import type { TileData } from '../../src/model/gamestate/GameState';
import { InteractionManager } from '../../src/renderer/tilemap/InteractionManager';
import { EntityContextMenuController } from '../../src/renderer/tilemap/ui/EntityContextMenuController';
import type { EntityContextActionEvent, HoveredActorInfo } from '../../src/renderer/tilemap/types';

function createController(): {
  container: HTMLDivElement;
  canvas: HTMLCanvasElement;
  eventTarget: EventTarget;
  controller: EntityContextMenuController;
} {
  const container = document.createElement('div');
  const canvas = document.createElement('canvas');
  canvas.width = 320;
  canvas.height = 180;
  container.appendChild(canvas);
  document.body.appendChild(container);
  const eventTarget = new EventTarget();
  const controller = new EntityContextMenuController(container, canvas, eventTarget);
  return { container, canvas, eventTarget, controller };
}

function createActor(overrides: Partial<HoveredActorInfo> = {}): HoveredActorInfo {
  return {
    id: 'self-entity',
    kind: 'self',
    center: { x: 100, y: 80 },
    position: { x: 4, y: 5 },
    displayName: 'Self Player',
    rotation: 180,
    ...overrides,
  };
}

describe('EntityContextMenuController', () => {
  it('shows only ID for the self actor and dispatches a self profile', () => {
    const { container, eventTarget, controller } = createController();
    const actions: EntityContextActionEvent['detail'][] = [];
    eventTarget.addEventListener('entityContextAction', (event) => {
      actions.push((event as EntityContextActionEvent).detail);
    });

    controller.showEntityContextMenu({ x: 12, y: 20 }, createActor());

    const buttons = Array.from(container.querySelectorAll('button'));
    const idButton = buttons.find((button) => button.textContent === 'ID');
    const inventoryButton = buttons.find((button) => button.textContent === 'Inventory');
    const tradeButton = buttons.find((button) => button.textContent === 'Trade');

    expect(idButton?.style.display).toBe('block');
    expect(inventoryButton?.style.display).toBe('none');
    expect(tradeButton?.style.display).toBe('none');

    idButton?.click();

    expect(actions).toHaveLength(1);
    expect(actions[0]).toMatchObject({
      action: 'id',
      profile: {
        actorId: 'self-entity',
        kind: 'self',
        name: 'Self Player',
      },
    });

    controller.destroy();
    container.remove();
  });
});

describe('InteractionManager context menu targeting', () => {
  it('allows the self actor to open an entity context menu', () => {
    const canvas = document.createElement('canvas');
    canvas.getBoundingClientRect = () => new DOMRect(0, 0, 320, 180);

    const showCalls: Array<{ pointer: { x: number; y: number }; actor: HoveredActorInfo }> = [];
    const actor = createActor();
    const mapTiles: TileData[][] = [[{
      x: 0,
      y: 0,
      terrain: 'floor',
      walkable: true,
    }]];

    const manager = new InteractionManager(
      canvas,
      {
        worldCenterToScreen: () => ({ x: 100, y: 80 }),
        screenToTile: () => ({ x: 0, y: 0 }),
      } as never,
      {
        getMap: () => ({
          width: 1,
          height: 1,
          tiles: mapTiles,
        }),
        getGrid: () => getGrid('square'),
      } as never,
      {
        getActorVisuals: () => new Map([[
          actor.id,
          {
            current: actor.position,
            currentCenter: { x: 100, y: 80 },
            opacity: 1,
            data: actor,
          },
        ]]),
      } as never,
      new EventTarget(),
      48,
      {
        isPortalTransitioning: () => false,
        getLastCharacterPosition: () => actor.position,
        showEntityContextMenu: (pointer, targetActor) => {
          showCalls.push({ pointer, actor: targetActor });
        },
        hideEntityContextMenu: () => undefined,
        requestRender: () => undefined,
        isWithinActiveRadius: () => true,
        allowGhostTileSelection: () => false,
        getVisibleObjectEntries: () => [],
      },
    );

    manager.attachPointerEvents();
    const event = new MouseEvent('contextmenu', {
      clientX: 100,
      clientY: 80,
      bubbles: true,
      cancelable: true,
    });
    canvas.dispatchEvent(event);

    expect(event.defaultPrevented).toBe(true);
    expect(showCalls).toHaveLength(1);
    expect(showCalls[0]).toMatchObject({
      pointer: { x: 100, y: 80 },
      actor: {
        id: 'self-entity',
        kind: 'self',
      },
    });

    manager.detachPointerEvents();
  });
});
