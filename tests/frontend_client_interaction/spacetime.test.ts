import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest';
import { loadSpaceTimeConfig } from '../../src/spacetime/config';

describe('loadSpaceTimeConfig', () => {
  const keys = [
    'SPACE_TIME_ENDPOINT',
    'SPACE_TIME_WALLET_PRIVATE_KEY',
    'SPACE_TIME_SCHEMA',
    'SPACE_TIME_INSTANCE_ID',
    'SPACE_TIME_ACCOUNT_ID',
    'SPACE_TIME_PLAYER_ID',
    'SPACE_TIME_CHARACTER_ID',
    'SPACE_TIME_PLAYER_DISPLAY_NAME',
    'SPACE_TIME_USERNAME',
    'SPACE_TIME_PASSWORD'
  ];
  const stored: Record<string, string | undefined> = {};

  beforeEach(() => {
    keys.forEach((key) => {
      stored[key] = process.env[key];
      vi.stubEnv(key, '');
      vi.stubEnv('VITE_' + key, '');
    });
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    keys.forEach((key) => {
      const original = stored[key];
      if (original !== undefined) {
        vi.stubEnv(key, original);
      }
    });
  });

  it('reads configuration from process.env', () => {
    vi.stubEnv('SPACE_TIME_ENDPOINT', 'wss://example');
    vi.stubEnv('SPACE_TIME_WALLET_PRIVATE_KEY', 'secret');
    vi.stubEnv('SPACE_TIME_SCHEMA', 'mmo_dev');
    vi.stubEnv('SPACE_TIME_INSTANCE_ID', 'instance-1');
    vi.stubEnv('SPACE_TIME_ACCOUNT_ID', 'account-2');
    vi.stubEnv('SPACE_TIME_PLAYER_ID', 'player-3');
    vi.stubEnv('SPACE_TIME_CHARACTER_ID', 'char-4');
    vi.stubEnv('SPACE_TIME_PLAYER_DISPLAY_NAME', 'Demo Hero');
    vi.stubEnv('SPACE_TIME_USERNAME', 'test-user');
    vi.stubEnv('SPACE_TIME_PASSWORD', 'test-pass');

    const config = loadSpaceTimeConfig();
    expect(config).toEqual({
      endpoint: 'wss://example',
      walletPrivateKey: 'secret',
      schema: 'mmo_dev',
      instanceId: 'instance-1',
      accountId: 'account-2',
      playerId: 'player-3',
      characterId: 'char-4',
      playerDisplayName: 'Demo Hero',
      username: 'test-user',
      password: 'test-pass'
    });
  });

  it('falls back to VITE_ aliases when base keys are missing', () => {
    vi.stubEnv('VITE_SPACE_TIME_ENDPOINT', 'wss://vite-endpoint');
    vi.stubEnv('VITE_SPACE_TIME_WALLET_PRIVATE_KEY', 'vite-key');
    vi.stubEnv('VITE_SPACE_TIME_SCHEMA', 'vite_schema');
    vi.stubEnv('VITE_SPACE_TIME_INSTANCE_ID', 'inst-lite');
    vi.stubEnv('VITE_SPACE_TIME_ACCOUNT_ID', 'account-lite');
    vi.stubEnv('VITE_SPACE_TIME_PLAYER_ID', 'player-lite');
    vi.stubEnv('VITE_SPACE_TIME_CHARACTER_ID', 'char-lite');
    vi.stubEnv('VITE_SPACE_TIME_PLAYER_DISPLAY_NAME', 'Lite Hero');
    vi.stubEnv('VITE_SPACE_TIME_USERNAME', 'vite-user');
    vi.stubEnv('VITE_SPACE_TIME_PASSWORD', 'vite-pass');

    const config = loadSpaceTimeConfig();
    expect(config).toMatchObject({
      schema: 'vite_schema',
      endpoint: 'wss://vite-endpoint',
      walletPrivateKey: 'vite-key',
      instanceId: 'inst-lite',
      accountId: 'account-lite',
      playerId: 'player-lite',
      characterId: 'char-lite',
      playerDisplayName: 'Lite Hero',
      username: 'vite-user',
      password: 'vite-pass'
    });
  });

  it('throws when required keys are missing', () => {
    expect(() => loadSpaceTimeConfig()).toThrow(/Missing Config:/);
  });
});
