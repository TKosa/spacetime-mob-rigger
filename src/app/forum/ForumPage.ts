import { clearLoginCredentials } from '../../ui/LoginPrompt';
import type { ForumCommentRecord, ForumThreadRecord } from '../../spacetime/types';
import type { ForumPageHandle, ForumPageMode, ForumPageParams } from './forumTypes';
import { renderForumBoardChoices } from './forumRender';
import { renderForumShell } from './forumTemplates';
import { queryForumDom } from './forumDom';
import { DisposableGroup } from './DisposableGroup';
import {
  createCommentFormElement,
  createCommentFromForm,
  deleteCommentFromDetail,
  renderThreadDetailContent,
  updateCommentPager,
} from './pages/ThreadDetailPage';
import { createForumSubscriptions } from './forumSubscriptions';
import { createThreadFromForm, updateNewThreadAuthState } from './pages/NewThreadPage';
import {
  deleteThreadFromList,
  goToCreateThreadPage,
  goToThreadListPage,
  goToThreadPage,
  renderThreadListContent,
  updateThreadListPager,
} from './pages/ThreadListPage';

export function mountForumPage(params: ForumPageParams): ForumPageHandle {
  const { client, config, root, onLoginRequest, onLogoutRequest, onSessionLost, isAuthenticated: resolveAuthenticated, page, threadId } = params;
  const mode = page as ForumPageMode;
  const isCreatePage = mode === 'new-thread';
  const isListPage = mode === 'thread-list';
  const isDetailPage = mode === 'thread-detail';

  const currentThreadId = isDetailPage && Number.isFinite(threadId ?? NaN) ? threadId! : null;

  root.innerHTML = renderForumShell(mode);
  const {
    threadsRoot,
    authText,
    loginButton,
    logoutButton,
    refreshButton,
    openCreateThreadButton,
    closeCreateThreadButton,
    backToThreadsButton,
    createLoginButton,
    createAuthRequired,
    threadForm,
    threadTitle,
    threadBoard,
    threadBoardDescription,
    threadTags,
    threadBody,
    threadSubmitButton,
    detailTitle,
    detailEmpty,
    detailBody,
    commentFormHost,
    threadPrevButton,
    threadNextButton,
    threadPageLabel,
    commentPrevButton,
    commentNextButton,
    commentPageLabel,
    commentPagination,
    errorText,
  } = queryForumDom({ root, isCreatePage, isDetailPage });

  // State
  const handleError = (message: string): void => {
    errorText.textContent = message;
    errorText.hidden = !message;
  };

  let threads: ForumThreadRecord[] = [];
  let comments: ForumCommentRecord[] = [];
  let selectedThreadId: number | null = currentThreadId;
  let threadsHasMore = false;
  let commentsHasMore = false;
  let threadPage = 0;
  let commentPage = 0;
  let commentForm: HTMLFormElement | null = null;
  let commentBody: HTMLTextAreaElement | null = null;
  let threadDetail: ForumThreadRecord | null = null;
  let viewerIsAdmin = false;
  let viewerIsSuperAdmin = false;
  const disposables = new DisposableGroup();
  const subscriptions = createForumSubscriptions(client);

  const isAuthenticated = (): boolean => resolveAuthenticated?.() ?? Boolean(client.getPlayerId());
  const currentPlayerId = (): string | null => client.getPlayerId();
  const canModerateAuthor = (authorPlayerId: string): boolean => {
    return authorPlayerId === currentPlayerId() || viewerIsAdmin;
  };

  // Auth and compose helpers
  const refreshAuthState = (): void => {
    const loggedIn = isAuthenticated();
    if (!isCreatePage && authText && loginButton && logoutButton) {
      const playerId = config.username;
      authText.textContent = loggedIn ? `Signed in as ${playerId}` : 'Browsing as guest';
      loginButton.hidden = loggedIn;
      logoutButton.hidden = !loggedIn;
    }
    if (openCreateThreadButton) {
      openCreateThreadButton.disabled = !loggedIn;
      openCreateThreadButton.textContent = loggedIn ? 'Create new thread' : 'Sign in to create thread';
      openCreateThreadButton.title = loggedIn ? '' : 'You must be signed in to create a thread.';
    }
    if (isCreatePage) {
      updateNewThreadAuthState({
        authRequired: createAuthRequired,
        threadForm,
        threadSubmitButton,
        loggedIn,
      });
    }
    if (!isCreatePage && threadSubmitButton) {
      threadSubmitButton.disabled = !loggedIn;
    }
    if (commentForm) {
      commentForm.hidden = !loggedIn;
    }
  };

  const renderBoardChoices = (): void => {
    renderForumBoardChoices({
      threadBoard,
      threadBoardDescription,
      viewerIsSuperAdmin,
    });
  };

  const ensureCommentForm = (): void => {
    if (!commentFormHost) {
      return;
    }
    if (commentForm && commentForm.parentElement === commentFormHost) {
      return;
    }

    const created = createCommentFormElement();
    commentForm = created.form;
    commentBody = created.bodyInput;
    disposables.listen(created.form, 'submit', onCreateCommentSubmit);
  };

  const attachCommentForm = (): void => {
    if (!commentFormHost) {
      return;
    }
    if (!commentForm) {
      ensureCommentForm();
    }
    if (commentForm && commentForm.parentElement !== commentFormHost) {
      commentFormHost.appendChild(commentForm);
    }
  };

  const detachCommentForm = (): void => {
    if (commentForm?.parentElement) {
      commentForm.parentElement.removeChild(commentForm);
    }
    commentForm = null;
    commentBody = null;
  };

  // Pagination controls
  const updateThreadPagerControls = (): void => {
    updateThreadListPager({
      threadPrevButton,
      threadNextButton,
      threadPageLabel,
      threadPage,
      threadsHasMore,
    });
  };

  const updateCommentPagerControls = (): void => {
    updateCommentPager({
      commentPagination,
      commentPrevButton,
      commentNextButton,
      commentPageLabel,
      selectedThreadId,
      commentPage,
      commentsHasMore,
    });
  };

  // Subscriptions
  const subscribeThreadList = async (): Promise<void> => {
    if (!isListPage || !threadsRoot) {
      return;
    }
    const requestPage = threadPage;

    await subscriptions.subscribeThreadList({
      page: requestPage,
      onUpdate: (nextThreads, hasMore) => {
        threadsHasMore = hasMore;
        setThreads(nextThreads);
      },
    });
    updateThreadPagerControls();
  };

  const subscribeThreadDetail = async (): Promise<void> => {
    if (!isDetailPage) {
      return;
    }

    await subscriptions.subscribeThreadDetail({
      threadId: selectedThreadId,
      onMissing: () => {
        threadDetail = null;
        renderThreadDetail();
      },
      onUpdate: (nextThread) => {
        threadDetail = nextThread;
        renderThreadDetail();
      },
    });
  };

  const subscribeComments = async (): Promise<void> => {
    if (!isDetailPage || !detailBody) {
      return;
    }
    const requestPage = commentPage;

    await subscriptions.subscribeComments({
      threadId: selectedThreadId,
      page: requestPage,
      onMissing: () => {
        setComments([]);
        commentsHasMore = false;
        updateCommentPagerControls();
      },
      onUpdate: (nextComments, hasMore) => {
        commentsHasMore = hasMore;
        setComments(nextComments);
      },
    });
    updateCommentPagerControls();
  };

  const subscribeAdminStatus = async (): Promise<void> => {
    await subscriptions.subscribeAdminStatus({
      isAuthenticated: isAuthenticated(),
      onGuest: () => {
        viewerIsAdmin = false;
        viewerIsSuperAdmin = false;
        renderThreads();
        renderThreadDetail();
        renderBoardChoices();
      },
      onUpdate: (status) => {
        viewerIsAdmin = Boolean(status?.isAdmin);
        viewerIsSuperAdmin = Boolean(status?.isSuperAdmin);
        renderThreads();
        renderThreadDetail();
        renderBoardChoices();
      },
    });
  };

  // Rendering
  const setThreads = (next: ForumThreadRecord[]): void => {
    threads = next;
    renderThreads();
  };

  const setComments = (next: ForumCommentRecord[]): void => {
    comments = next;
    updateCommentPagerControls();
    renderThreadDetail();
  };

  const renderThreads = (): void => {
    renderThreadListContent({
      threadsRoot,
      threads,
      canModerateAuthor,
      onSelectThread: goToThreadPage,
      onDeleteThread: (threadToDelete) => {
        void deleteThread(threadToDelete);
      },
      onPagerUpdate: updateThreadPagerControls,
    });
  };

  const renderThreadDetail = (): void => {
    if (!isDetailPage || !detailEmpty || !detailBody) {
      return;
    }
    refreshAuthState();
    detailBody.innerHTML = '';

    if (selectedThreadId === null || !threadDetail) {
      detailEmpty.textContent = 'Thread not found.';
      detailEmpty.hidden = false;
      detailBody.hidden = true;
      if (detailTitle) {
        detailTitle.textContent = 'Thread';
      }
      detachCommentForm();
      updateCommentPagerControls();
      return;
    }

    detailEmpty.hidden = true;
    detailBody.hidden = false;
    if (detailTitle) {
      detailTitle.textContent = threadDetail.title;
    }

    renderThreadDetailContent({
      detailBody,
      thread: threadDetail,
      comments,
      canModerateAuthor,
      onDeleteComment: (commentId) => {
        void deleteComment(commentId);
      },
    });

    attachCommentForm();
    if (commentForm) {
      commentForm.hidden = !isAuthenticated();
    }

    updateCommentPagerControls();
  };

  // Event handlers
  const onLoginClick = async (): Promise<void> => {
    handleError('');
    const didLogin = await onLoginRequest();
    if (didLogin) {
      refreshAuthState();
      renderThreadDetail();
      void subscribeThreadList();
      void subscribeThreadDetail();
      void subscribeAdminStatus();
    }
  };

  const onLogoutClick = async (): Promise<void> => {
    await onLogoutRequest();
    clearLoginCredentials();
    refreshAuthState();
    selectedThreadId = isDetailPage ? currentThreadId : null;
    config.username = undefined;
    config.password = undefined;
    config.accountId = undefined;
    config.playerId = undefined;
    config.playerDisplayName = undefined;
    config.instanceId = undefined;
    viewerIsAdmin = false;
    viewerIsSuperAdmin = false;
    void subscribeAdminStatus();
    renderThreadDetail();
    void subscribeThreadList();
    void subscribeThreadDetail();
  };

  const onRefreshClick = (): void => {
    handleError('');
    void subscribeThreadList();
    void subscribeThreadDetail();
    void subscribeComments();
  };

  const onThreadPreviousPage = (): void => {
    if (threadPage <= 0) {
      return;
    }
    threadPage -= 1;
    void subscribeThreadList();
  };

  const onThreadNextPage = (): void => {
    if (!threadsHasMore) {
      return;
    }
    threadPage += 1;
    void subscribeThreadList();
  };

  const onCommentPreviousPage = (): void => {
    if (commentPage <= 0 || selectedThreadId === null) {
      return;
    }
    commentPage -= 1;
    void subscribeComments();
  };

  const onCommentNextPage = (): void => {
    if (!commentsHasMore || selectedThreadId === null) {
      return;
    }
    commentPage += 1;
    void subscribeComments();
  };

  const deleteThread = async (threadToDelete: number): Promise<void> => {
    await deleteThreadFromList({
      threadId: threadToDelete,
      selectedThreadId,
      isDetailPage,
      onDeleteThread: (threadId) => client.forum.deleteThread(threadId),
      onDeletedFromList: async () => {
        threadPage = 0;
        await subscribeThreadList();
      },
      onError: handleError,
    });
  };

  const deleteComment = async (commentId: number): Promise<void> => {
    await deleteCommentFromDetail({
      commentId,
      onDeleteComment: (targetCommentId) => client.forum.deleteComment(targetCommentId),
      onDeleted: async () => {
        await subscribeComments();
        void subscribeThreadDetail();
      },
      onError: handleError,
    });
  };

  const onOpenCreateThread = (): void => {
    handleError('');
    if (!isAuthenticated()) {
      handleError('You must be signed in to create a thread.');
      return;
    }
    goToCreateThreadPage();
  };

  const onCloseCreateThread = (): void => {
    handleError('');
    goToThreadListPage();
  };

  const onBackToThreads = (): void => {
    handleError('');
    goToThreadListPage();
  };

  const onCreateThread = async (event: SubmitEvent): Promise<void> => {
    await createThreadFromForm({
      event,
      threadTitle,
      threadBody,
      threadBoard,
      threadTags,
      isAuthenticated,
      onLoginRequest,
      onSessionLost,
      onCreateThread: async (title, body, boardId, tagsCsv) => {
        await client.forum.createThread(title, body, boardId, tagsCsv);
        const authorPlayerId = currentPlayerId();
        if (!authorPlayerId) {
          return null;
        }
        return client.forum.findNewestMatchingThread({
          authorPlayerId,
          title,
          body,
          boardId,
          tagsCsv,
        });
      },
      onAuthStateChanged: refreshAuthState,
      onError: handleError,
      onSuccess: async (createdThread) => {
        if (createdThread) {
          goToThreadPage(createdThread.threadId);
          return;
        }
        threadPage = 0;
        await subscribeThreadList();
        goToThreadListPage();
      },
    });
  };

  const onCreateComment = async (event: SubmitEvent): Promise<void> => {
    await createCommentFromForm({
      event,
      selectedThreadId,
      commentBody,
      isAuthenticated,
      onSessionLost,
      onCreateComment: (threadId, body) => client.forum.createComment(threadId, body),
      onError: handleError,
      onSuccess: async () => {
        commentPage = 0;
        await subscribeComments();
        void subscribeThreadDetail();
      },
    });
  };

  function onCreateThreadSubmit(event: Event): void {
    void onCreateThread(event as SubmitEvent);
  }

  function onCreateCommentSubmit(event: Event): void {
    void onCreateComment(event as SubmitEvent);
  }

  // Teardown
  const destroy = (): void => {
    subscriptions.destroy();
    disposables.dispose();
  };

  disposables.listen(threadForm, 'submit', onCreateThreadSubmit);
  disposables.listen(threadBoard, 'change', renderBoardChoices);
  disposables.listen(openCreateThreadButton, 'click', onOpenCreateThread);
  disposables.listen(closeCreateThreadButton, 'click', onCloseCreateThread);
  disposables.listen(backToThreadsButton, 'click', onBackToThreads);
  disposables.listen(createLoginButton, 'click', onLoginClick);
  disposables.listen(loginButton, 'click', onLoginClick);
  disposables.listen(logoutButton, 'click', onLogoutClick);
  disposables.listen(refreshButton, 'click', onRefreshClick);
  disposables.listen(threadPrevButton, 'click', onThreadPreviousPage);
  disposables.listen(threadNextButton, 'click', onThreadNextPage);
  disposables.listen(commentPrevButton, 'click', onCommentPreviousPage);
  disposables.listen(commentNextButton, 'click', onCommentNextPage);

  void subscribeThreadList();
  void subscribeThreadDetail();
  void subscribeComments();
  void subscribeAdminStatus();
  refreshAuthState();
  renderBoardChoices();

  return {
    destroy,
    refreshAuthState,
    refreshSessionState: () => {
      refreshAuthState();
      void subscribeAdminStatus();
      renderThreads();
      renderThreadDetail();
      renderBoardChoices();
    }
  };
}
