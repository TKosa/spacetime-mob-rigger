export interface ForumDom {
  threadsRoot: HTMLDivElement | null;
  authText: HTMLDivElement | null;
  loginButton: HTMLButtonElement | null;
  logoutButton: HTMLButtonElement | null;
  refreshButton: HTMLButtonElement | null;
  openCreateThreadButton: HTMLButtonElement | null;
  closeCreateThreadButton: HTMLButtonElement | null;
  backToThreadsButton: HTMLButtonElement | null;
  createLoginButton: HTMLButtonElement | null;
  createAuthRequired: HTMLElement | null;
  threadForm: HTMLFormElement | null;
  threadTitle: HTMLInputElement | null;
  threadBoard: HTMLSelectElement | null;
  threadBoardDescription: HTMLDivElement | null;
  threadTags: HTMLInputElement | null;
  threadBody: HTMLTextAreaElement | null;
  threadSubmitButton: HTMLButtonElement | null;
  detailTitle: HTMLHeadingElement | null;
  detailEmpty: HTMLParagraphElement | null;
  detailBody: HTMLDivElement | null;
  commentFormHost: HTMLDivElement | null;
  threadPrevButton: HTMLButtonElement | null;
  threadNextButton: HTMLButtonElement | null;
  threadPageLabel: HTMLSpanElement | null;
  commentPrevButton: HTMLButtonElement | null;
  commentNextButton: HTMLButtonElement | null;
  commentPageLabel: HTMLSpanElement | null;
  commentPagination: HTMLDivElement | null;
  errorText: HTMLParagraphElement;
}

export const queryForumDom = (params: {
  root: HTMLElement;
  isCreatePage: boolean;
  isDetailPage: boolean;
}): ForumDom => {
  const { root, isCreatePage, isDetailPage } = params;
  const errorText = root.querySelector<HTMLParagraphElement>('#forum-error');

  if (!errorText) {
    throw new Error('Missing forum error node');
  }

  return {
    threadsRoot: isDetailPage || isCreatePage ? null : root.querySelector<HTMLDivElement>('#forum-threads-root'),
    authText: isCreatePage ? null : root.querySelector<HTMLDivElement>('#forum-auth-text'),
    loginButton: isCreatePage ? null : root.querySelector<HTMLButtonElement>('#forum-login-btn'),
    logoutButton: isCreatePage ? null : root.querySelector<HTMLButtonElement>('#forum-logout-btn'),
    refreshButton: isCreatePage ? null : root.querySelector<HTMLButtonElement>('#forum-refresh-btn'),
    openCreateThreadButton: isCreatePage ? null : root.querySelector<HTMLButtonElement>('#forum-open-create-thread-btn'),
    closeCreateThreadButton: root.querySelector<HTMLButtonElement>('#forum-close-create-thread-btn'),
    backToThreadsButton: root.querySelector<HTMLButtonElement>('#forum-back-to-threads-btn'),
    createLoginButton: root.querySelector<HTMLButtonElement>('#forum-create-login-btn'),
    createAuthRequired: root.querySelector<HTMLElement>('#forum-create-auth-required'),
    threadForm: root.querySelector<HTMLFormElement>('#forum-create-thread-form'),
    threadTitle: root.querySelector<HTMLInputElement>('#forum-new-title'),
    threadBoard: root.querySelector<HTMLSelectElement>('#forum-new-board'),
    threadBoardDescription: root.querySelector<HTMLDivElement>('#forum-board-description'),
    threadTags: root.querySelector<HTMLInputElement>('#forum-new-tags'),
    threadBody: root.querySelector<HTMLTextAreaElement>('#forum-new-body'),
    threadSubmitButton: root.querySelector<HTMLButtonElement>('#forum-post-thread-btn'),
    detailTitle: root.querySelector<HTMLHeadingElement>('#forum-thread-view-title'),
    detailEmpty: root.querySelector<HTMLParagraphElement>('#forum-thread-empty'),
    detailBody: root.querySelector<HTMLDivElement>('#forum-thread-body'),
    commentFormHost: isCreatePage ? null : root.querySelector<HTMLDivElement>('#forum-comment-form-host'),
    threadPrevButton: isCreatePage || isDetailPage ? null : root.querySelector<HTMLButtonElement>('#forum-thread-prev'),
    threadNextButton: isCreatePage || isDetailPage ? null : root.querySelector<HTMLButtonElement>('#forum-thread-next'),
    threadPageLabel: isCreatePage || isDetailPage ? null : root.querySelector<HTMLSpanElement>('#forum-thread-page'),
    commentPrevButton: isCreatePage || !isDetailPage ? null : root.querySelector<HTMLButtonElement>('#forum-comment-prev'),
    commentNextButton: isCreatePage || !isDetailPage ? null : root.querySelector<HTMLButtonElement>('#forum-comment-next'),
    commentPageLabel: isCreatePage || !isDetailPage ? null : root.querySelector<HTMLSpanElement>('#forum-comment-page'),
    commentPagination: isCreatePage || !isDetailPage ? null : root.querySelector<HTMLDivElement>('#forum-comments-pagination'),
    errorText,
  };
};
