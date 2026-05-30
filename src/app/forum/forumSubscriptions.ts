import type { AdminStatusSnapshot, ForumCommentRecord, ForumThreadRecord } from '../../spacetime/types';
import type { SpaceTimeClient } from '../../spacetime/SpaceTimeClient';
import type { Unsubscribe } from './forumTypes';

export interface ForumSubscriptions {
  subscribeThreadList(params: {
    page: number;
    onUpdate: (threads: ForumThreadRecord[], hasMore: boolean) => void;
  }): Promise<void>;
  subscribeThreadDetail(params: {
    threadId: number | null;
    onMissing: () => void;
    onUpdate: (thread: ForumThreadRecord | null) => void;
  }): Promise<void>;
  subscribeComments(params: {
    threadId: number | null;
    page: number;
    onMissing: () => void;
    onUpdate: (comments: ForumCommentRecord[], hasMore: boolean) => void;
  }): Promise<void>;
  subscribeAdminStatus(params: {
    isAuthenticated: boolean;
    onGuest: () => void;
    onUpdate: (status: AdminStatusSnapshot | null) => void;
  }): Promise<void>;
  destroy(): void;
}

export const createForumSubscriptions = (client: SpaceTimeClient): ForumSubscriptions => {
  let threadSubscription: Unsubscribe | null = null;
  let commentSubscription: Unsubscribe | null = null;
  let adminStatusSubscription: Unsubscribe | null = null;
  let threadSubscriptionVersion = 0;
  let commentSubscriptionVersion = 0;
  let adminStatusVersion = 0;

  const closeThreadSubscription = (): void => {
    threadSubscription?.();
    threadSubscription = null;
  };

  const closeCommentSubscription = (): void => {
    commentSubscription?.();
    commentSubscription = null;
  };

  const closeAdminStatusSubscription = (): void => {
    adminStatusSubscription?.();
    adminStatusSubscription = null;
  };

  return {
    async subscribeThreadList(params) {
      const epoch = ++threadSubscriptionVersion;
      closeThreadSubscription();

      const subscription = await client.forum.subscribeToThreadsPage({
        page: params.page,
        onUpdate: (nextThreads, hasMore) => {
          if (epoch !== threadSubscriptionVersion) {
            return;
          }
          params.onUpdate(nextThreads, hasMore);
        },
      });

      if (epoch !== threadSubscriptionVersion) {
        subscription.unsubscribe();
        return;
      }

      threadSubscription = subscription.unsubscribe;
    },

    async subscribeThreadDetail(params) {
      const epoch = ++threadSubscriptionVersion;
      closeThreadSubscription();

      if (params.threadId === null) {
        params.onMissing();
        return;
      }

      const subscription = await client.forum.subscribeToThread({
        threadId: params.threadId,
        onUpdate: (nextThread) => {
          if (epoch !== threadSubscriptionVersion) {
            return;
          }
          params.onUpdate(nextThread);
        },
      });

      if (epoch !== threadSubscriptionVersion) {
        subscription.unsubscribe();
        return;
      }

      threadSubscription = subscription.unsubscribe;
    },

    async subscribeComments(params) {
      const epoch = ++commentSubscriptionVersion;
      closeCommentSubscription();

      if (params.threadId === null) {
        params.onMissing();
        return;
      }

      const subscription = await client.forum.subscribeToCommentsPage({
        threadId: params.threadId,
        page: params.page,
        onUpdate: (nextComments, hasMore) => {
          if (epoch !== commentSubscriptionVersion) {
            return;
          }
          params.onUpdate(nextComments, hasMore);
        },
      });

      if (epoch !== commentSubscriptionVersion) {
        subscription.unsubscribe();
        return;
      }

      commentSubscription = subscription.unsubscribe;
    },

    async subscribeAdminStatus(params) {
      const epoch = ++adminStatusVersion;
      closeAdminStatusSubscription();

      if (!params.isAuthenticated) {
        params.onGuest();
        return;
      }

      const subscription = await client.admin.subscribeToMyAdminStatus({
        onUpdate: (status) => {
          if (epoch !== adminStatusVersion) {
            return;
          }
          params.onUpdate(status);
        },
      });

      if (epoch !== adminStatusVersion) {
        subscription.unsubscribe();
        return;
      }

      adminStatusSubscription = subscription.unsubscribe.bind(subscription);
    },

    destroy() {
      closeThreadSubscription();
      closeCommentSubscription();
      closeAdminStatusSubscription();
      threadSubscriptionVersion += 1;
      commentSubscriptionVersion += 1;
      adminStatusVersion += 1;
    },
  };
};
