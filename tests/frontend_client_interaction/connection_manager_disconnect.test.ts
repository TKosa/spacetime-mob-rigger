import { describe, expect, it, vi } from 'vitest';
import { ConnectionManager } from '../../src/spacetime/core/ConnectionManager';

describe('ConnectionManager.disconnect', () => {
  const baseConfig = {
    endpoint: 'ws://127.0.0.1:3000',
    schema: 'mmo',
  };

  it('skips logout reducer when skipLogout is true', async () => {
    const callReducerWithParams = vi.fn(async () => undefined);
    const disconnect = vi.fn(() => undefined);
    const manager = new ConnectionManager({ config: { ...baseConfig } });

    (manager as any).connection = {
      isActive: true,
      callReducerWithParams,
      disconnect,
    };

    await manager.disconnect({ skipLogout: true });

    expect(callReducerWithParams).not.toHaveBeenCalled();
    expect(disconnect).toHaveBeenCalledTimes(1);
  });

  it('sends logout reducer when skipLogout is not provided', async () => {
    const callReducerWithParams = vi.fn(async () => undefined);
    const disconnect = vi.fn(() => undefined);
    const manager = new ConnectionManager({ config: { ...baseConfig } });

    (manager as any).connection = {
      isActive: true,
      callReducerWithParams,
      disconnect,
    };

    await manager.disconnect();

    expect(callReducerWithParams).toHaveBeenCalledTimes(1);
    expect(callReducerWithParams.mock.calls[0]?.[0]).toBe('logout');
    expect(disconnect).toHaveBeenCalledTimes(1);
  });
});

