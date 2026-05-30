import { afterEach, describe, expect, it, vi } from 'vitest';
import { ActionLogger, type ActionFailureEvent } from '../../src/utils/ActionLogger';

describe('ActionLogger failure subscriptions', () => {
  const listeners: Array<(event: ActionFailureEvent) => void> = [];

  afterEach(() => {
    for (const listener of listeners.splice(0)) {
      ActionLogger.offFailure(listener);
    }
    vi.restoreAllMocks();
  });

  it('publishes failure events for action errors', () => {
    const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const events: ActionFailureEvent[] = [];
    const listener = (event: ActionFailureEvent): void => {
      events.push(event);
    };
    listeners.push(listener);
    ActionLogger.onFailure(listener);

    ActionLogger.failure('Enqueue move', new Error('Not logged in'));

    expect(consoleErrorSpy).toHaveBeenCalledWith('[ACTION] ✗ Enqueue move: Not logged in');
    expect(events).toEqual([
      {
        action: 'Enqueue move',
        message: 'Not logged in',
        details: undefined,
      },
    ]);
  });
});
