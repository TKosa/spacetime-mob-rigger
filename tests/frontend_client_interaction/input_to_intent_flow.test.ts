import { describe, expect, it } from 'vitest';
import { IntentController } from '../../src/controller/IntentController';
import { InputController, INPUT_INTENT_EVENT, type InputIntentDetail } from '../../src/controller/InputController';
import { EventHub } from '../../src/events/EventHub';
import { buildDemoMap } from '../../src/model/gamestate/GameState';
import type { TileMapRenderer } from '../../src/renderer/tilemap/TileMapRenderer';
import {
  FakeRenderer,
  createInputControllerForTest,
  createIntentControllerConfig,
  createTestGameState,
} from './testHelpers';

function invokeKeydown(controller: InputController, key: string): void {
  const event = new KeyboardEvent('keydown');
  Object.defineProperty(event, 'key', { get: () => key });
  controller.handleInput(event);
}

describe('input-to-intent flow', () => {
  it('converts keyboard input into input intent and optimistic remote enqueue with matching intentId/tickTarget', async () => {
    const map = buildDemoMap();
    const gameState = createTestGameState({ map, initialPosition: { x: 2, y: 2 } });
    const renderer = new FakeRenderer();
    const events = new EventHub();
    const inputController = createInputControllerForTest(
      renderer as unknown as TileMapRenderer,
      gameState,
      events,
    );
    const hud = document.createElement('span');
    const config = createIntentControllerConfig({
      getTickTarget: () => 77,
    });

    new IntentController(
      inputController,
      renderer as unknown as TileMapRenderer,
      gameState,
      events,
      config,
      hud,
    );

    const seenInputIntents: InputIntentDetail[] = [];
    const handler = (detail: InputIntentDetail): void => {
      seenInputIntents.push(detail);
    };
    events.on(INPUT_INTENT_EVENT, handler);

    invokeKeydown(inputController, 'w');
    await Promise.resolve();

    expect(seenInputIntents[0]).toEqual({
      type: 'moveToTile',
      position: { x: 2, y: 1 },
    });

    expect(config.client.intents.enqueueIntent).toHaveBeenCalledTimes(1);
    const sent = (config.client.intents.enqueueIntent as any).mock.calls[0][0];
    expect(sent).toMatchObject({
      characterId: 'test-character',
      instanceId: 'test-instance',
      tickTarget: 77,
      payload: { type: 'moveToTile', position: { x: 2, y: 1 } },
    });
    expect(typeof sent.intentId).toBe('string');
    expect(sent.intentId.length).toBeGreaterThan(0);

    const pending = gameState.getPendingQueue();
    expect(pending).toHaveLength(1);
    expect(pending[0]).toMatchObject({
      type: 'moveToTile',
      position: { x: 2, y: 1 },
      tickTarget: 77,
      intentId: sent.intentId,
    });

    events.off(INPUT_INTENT_EVENT, handler);
  });
});
