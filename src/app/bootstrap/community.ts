import { loadForumSpaceTimeConfig } from '../../spacetime/config';
import { SpaceTimeClient } from '../../spacetime/SpaceTimeClient';
import { clearLoginCredentials, showLoginPrompt } from '../../ui/LoginPrompt';
import { mountForumPage } from '../forum/ForumPage';
import { runAuthFlow } from './auth';
import {
  ensureAppRoots,
  getSiteAuthButton,
  normalizeCommunityLocation,
  parseCommunityRoute,
  setSiteAuthButtonState,
} from '../routes';

export async function bootstrapCommunity(): Promise<void> {
  normalizeCommunityLocation();

  const { communityRoot } = ensureAppRoots('community');

  const config = loadForumSpaceTimeConfig();
  const spaceTimeClient = new SpaceTimeClient({ config });
  const siteAuthButton = getSiteAuthButton();
  const communityConfig = config;
  const forumRoute = parseCommunityRoute();
  let communityAuthenticated = false;

  const clearCommunityConfig = (): void => {
    communityConfig.username = undefined;
    communityConfig.password = undefined;
    communityConfig.accountId = undefined;
    communityConfig.playerId = undefined;
    communityConfig.characterId = undefined;
    communityConfig.playerDisplayName = undefined;
    communityConfig.instanceId = undefined;
  };

  const isCommunityAuthenticated = (): boolean => {
    return communityAuthenticated;
  };

  const refreshCommunityAuthState = (): void => {
    setSiteAuthButtonState(
      isCommunityAuthenticated(),
      communityConfig.username || communityConfig.playerDisplayName
    );
    forumPage?.refreshAuthState();
  };

  const didRestoreCommunitySession = await runAuthFlow({
    spaceTimeClient,
    config: communityConfig,
    requireAuthenticated: false,
  });
  communityAuthenticated = didRestoreCommunitySession;

  const handleCommunityLogin = async (): Promise<boolean> => {
    if (!isCommunityAuthenticated() && spaceTimeClient.isConnected()) {
      await spaceTimeClient.disconnect({ skipLogout: true });
    }

    const loginPrompt = showLoginPrompt();
    const didLogin = await runAuthFlow({
      loginPrompt,
      spaceTimeClient,
      config: communityConfig,
      requireAuthenticated: true,
    });
    if (didLogin) {
      communityAuthenticated = true;
      refreshCommunityAuthState();
      forumPage?.refreshSessionState();
    }
    return didLogin;
  };

  const handleCommunityLogout = async (): Promise<void> => {
    try {
      await spaceTimeClient.disconnect();
    } catch (error) {
      console.warn('[Forum] Logout disconnect failed, retrying without logout call', error);
      await spaceTimeClient.disconnect({ skipLogout: true });
    }
    clearLoginCredentials();
    communityAuthenticated = false;
    clearCommunityConfig();
    refreshCommunityAuthState();
  };

  const handleCommunitySessionLost = (): void => {
    communityAuthenticated = false;
    clearCommunityConfig();
    refreshCommunityAuthState();
  };

  let forumPage = mountForumPage({
    client: spaceTimeClient,
    config: communityConfig,
    root: communityRoot,
    page: forumRoute.page,
    threadId: forumRoute.threadId,
    isAuthenticated: isCommunityAuthenticated,
    onSessionLost: handleCommunitySessionLost,
    onLoginRequest: handleCommunityLogin,
    onLogoutRequest: handleCommunityLogout,
  });

  refreshCommunityAuthState();

  siteAuthButton?.addEventListener('click', () => {
    if (isCommunityAuthenticated()) {
      void handleCommunityLogout();
      return;
    }
    void handleCommunityLogin();
  });

  window.addEventListener('beforeunload', () => {
    forumPage.destroy();
    void spaceTimeClient.disconnect({ skipLogout: true });
  });
}
