import { describe, expect, it, vi } from 'vitest';
import { IntentController } from '../../src/controller/IntentController';
import { buildDemoMap, type PortalData } from '../../src/model/gamestate/GameState';
import { InputController, INPUT_INTENT_EVENT } from '../../src/controller/InputController';
import { EventHub } from '../../src/events/EventHub';
import type { TileMapRenderer } from "../../src/renderer/tilemap/TileMapRenderer";
import { addPortal, createIntentControllerConfig, createTestGameState, FakeRenderer } from '../frontend_client_interaction/testHelpers';

describe('Portal Interaction', () => {
    it('enqueues interact and does not start local transition when on a portal tile', async () => {
        // 1. Setup Map with a Portal
        const map = buildDemoMap();
        const portal: PortalData = {
            x: 3,
            y: 3,
            destMapId: 'target-map',
            destX: 10,
            destY: 20
        };
        addPortal(map, portal);

        const gameState = createTestGameState({ map, initialPosition: { x: 3, y: 3 } });
        const events = new EventHub();
        const renderer = new FakeRenderer();
        const mockInputController = {} as InputController;
        const enqueueIntent = vi.fn(async () => undefined);

        const controller = new IntentController(
            mockInputController,
            renderer as unknown as TileMapRenderer,
            gameState,
            events,
            createIntentControllerConfig({
                client: {
                    intents: {
                        enqueueIntent,
                        clearIntentQueue: async () => undefined,
                    },
                } as any,
                characterId: 'test-char',
                instanceId: 'test-inst',
                getTickTarget: () => 100
            })
        );

        // 2. Simulate "interact" input at the portal location
        // The IntentController listens for INPUT_INTENT_EVENT
        events.emit(INPUT_INTENT_EVENT, { type: 'interact' });
        await Promise.resolve();

        // 3. Verify: no local transition event, server intent is enqueued.
        expect(enqueueIntent).toHaveBeenCalledTimes(1);
        expect(enqueueIntent).toHaveBeenCalledWith(expect.objectContaining({
            payload: expect.objectContaining({ type: 'interact' })
        }));

        controller.dispose();
    });
});
