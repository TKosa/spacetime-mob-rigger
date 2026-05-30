import { t } from '../../i18n';
import type { KeyBindingsManager } from '../../settings/KeyBindings';
import type { SpaceTimeClient } from '../../spacetime/SpaceTimeClient';
import { applyRuntimeEnvironment, type SpaceTimeConfig, type RuntimeEnvironmentId } from '../../spacetime/config';
import {
  loadStoredEnvironmentId,
  loadStoredLoginCredentials,
  persistLoginCredentials,
  type LoginPromptHandle,
} from '../../ui/LoginPrompt';

type AuthConfig = SpaceTimeConfig;

interface RunAuthFlowParams {
  loginPrompt?: LoginPromptHandle;
  spaceTimeClient: SpaceTimeClient;
  keyBindings?: KeyBindingsManager;
  config: AuthConfig;
  requireAuthenticated?: boolean;
}

interface AuthRequest {
  username: string;
  password: string;
  environmentId: RuntimeEnvironmentId;
  action: 'login' | 'register';
}

interface RestoredAuthRequest {
  environmentId: RuntimeEnvironmentId;
}

export async function runAuthFlow(params: RunAuthFlowParams): Promise<boolean> {
  const {
    loginPrompt,
    spaceTimeClient,
    keyBindings,
    config,
    requireAuthenticated = true
  } = params;

  let connectedEnvironmentId: RuntimeEnvironmentId | null = null;

  const connectForEnvironment = async (environmentId: RuntimeEnvironmentId): Promise<void> => {
    if (connectedEnvironmentId === environmentId && spaceTimeClient.isConnected()) {
      return;
    }

    if (spaceTimeClient.isConnected()) {
      await spaceTimeClient.disconnect({ skipLogout: true });
    }
    applyRuntimeEnvironment(config, environmentId);
    await spaceTimeClient.connect();
    connectedEnvironmentId = environmentId;
  };

  const applyAuthenticatedConfig = (
    request: AuthRequest,
    myPlayer: { playerId: string; accountId: string; displayName: string; currentInstanceId: string },
  ): void => {
    config.username = request.username;
    config.password = undefined;
    config.accountId = request.username;
    config.playerId = myPlayer.playerId;
    config.characterId = myPlayer.playerId;
    config.playerDisplayName = myPlayer.displayName;
    config.instanceId = myPlayer.currentInstanceId;
    keyBindings?.setStorageScope(myPlayer.playerId);
  };

  const applyRestoredConfig = (
    request: RestoredAuthRequest,
    myPlayer: { playerId: string; accountId: string; displayName: string; currentInstanceId: string },
  ): void => {
    config.username = myPlayer.accountId;
    config.password = undefined;
    config.accountId = myPlayer.accountId;
    config.playerId = myPlayer.playerId;
    config.characterId = myPlayer.playerId;
    config.playerDisplayName = myPlayer.displayName;
    config.instanceId = myPlayer.currentInstanceId;
    keyBindings?.setStorageScope(myPlayer.playerId);
  };

  const restoreExistingSession = async (): Promise<boolean> => {
    const environmentId = loadStoredLoginCredentials()?.environmentId ?? loadStoredEnvironmentId();

    await connectForEnvironment(environmentId);
    try {
      await spaceTimeClient.auth.refreshSessionLease();
    } catch {
      return false;
    }
    const myPlayer = await spaceTimeClient.players.waitForMyPlayerSnapshot(2_500, 100);
    if (!myPlayer) {
      return false;
    }

    applyRestoredConfig({ environmentId }, {
      playerId: myPlayer.playerId,
      accountId: myPlayer.accountId,
      displayName: myPlayer.displayName,
      currentInstanceId: myPlayer.currentInstanceId
    });
    return true;
  };

  const authenticate = async (request: AuthRequest): Promise<void> => {
    await connectForEnvironment(request.environmentId);
    if (request.action === 'register') {
      await spaceTimeClient.auth.registerPlayer({
        playerId: request.username,
        username: request.username,
        password: request.password,
        displayName: request.username
      });
    }

    await spaceTimeClient.auth.login({
      username: request.username,
      password: request.password
    });

    const myPlayer = await spaceTimeClient.players.waitForMyPlayerSnapshot();
    if (!myPlayer) {
      throw new Error('Login succeeded but my_player was not available');
    }

    persistLoginCredentials({
      username: request.username,
      environmentId: request.environmentId
    });
    applyAuthenticatedConfig(request, {
      playerId: myPlayer.playerId,
      accountId: myPlayer.accountId,
      displayName: myPlayer.displayName,
      currentInstanceId: myPlayer.currentInstanceId
    });
  };

  if (await restoreExistingSession()) {
    return true;
  }

  if (!requireAuthenticated) {
    return false;
  }

  if (!loginPrompt) {
    throw new Error('Login prompt is required for interactive authentication');
  }

  let authenticated = false;
  while (!authenticated) {
    try {
      const authAction = await loginPrompt.waitForAction();
      const selectedEnvironmentId = authAction.environmentId;

      if (authAction.action === 'cancel') {
        loginPrompt.close();
        return false;
      }

      const request: AuthRequest = {
        action: authAction.action,
        username: authAction.username,
        password: authAction.password,
        environmentId: selectedEnvironmentId
      };

      await authenticate(request);
      loginPrompt.close();
      authenticated = true;
    } catch (error) {
      const message = error instanceof Error ? error.message : t('app.authFailed');
      loginPrompt.showError(message);
    }
  }

  return authenticated;
}
