import type { SpaceTimeConfig } from '../../spacetime/config';
import type { SpaceTimeClient } from '../../spacetime/SpaceTimeClient';

export interface ForumPageParams {
  client: SpaceTimeClient;
  config: SpaceTimeConfig;
  root: HTMLElement;
  onLoginRequest: () => Promise<boolean>;
  onLogoutRequest: () => Promise<void>;
  onSessionLost?: () => void;
  isAuthenticated?: () => boolean;
  page: ForumPageMode;
  threadId?: number;
}

export type Unsubscribe = () => void;

export type ForumPageMode = 'thread-list' | 'thread-detail' | 'new-thread';

export interface ForumPageHandle {
  destroy(): void;
  refreshAuthState(): void;
  refreshSessionState(): void;
}
