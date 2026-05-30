import { describe, expect, it, vi } from 'vitest';
import { ReducerClient } from '../../src/spacetime/core/ReducerClient';

describe('ReducerClient', () => {
  it('wraps reducer args under args when paramsType expects single args field', async () => {
    const callReducerWithParams = vi.fn(async () => undefined);
    const client = new ReducerClient(
      {
        ensureConnection: vi.fn(async () => ({ callReducerWithParams })),
      } as any,
    );

    const args = { mapId: 'grass_starter', worldX: 10, worldY: 5 };
    await client.callFireAndForget('wrapped_reducer', { elements: [{ name: 'args' }] } as any, args);

    expect(callReducerWithParams).toHaveBeenCalledWith(
      'wrapped_reducer',
      expect.any(Object),
      { args },
    );
  });

  it('passes args through unchanged when paramsType is not an args-wrapper', async () => {
    const callReducerWithParams = vi.fn(async () => undefined);
    const client = new ReducerClient(
      {
        ensureConnection: vi.fn(async () => ({ callReducerWithParams })),
      } as any,
    );

    await client.callFireAndForget(
      'plain_reducer',
      { elements: [{ name: 'mapX' }, { name: 'mapY' }] } as any,
      { mapX: 1, mapY: 2 },
    );

    expect(callReducerWithParams).toHaveBeenCalledWith(
      'plain_reducer',
      expect.any(Object),
      { mapX: 1, mapY: 2 },
    );
  });
});
