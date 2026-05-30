import type { ForumThreadRecord } from '../../../spacetime/types';
import { communityPath } from '../../routes';
import { createThreadOption } from '../forumRender';

export const renderThreadListPageShell = (): string => `
  <section class="forum-shell">
    <aside class="forum-sidebar">
      <button id="forum-open-create-thread-btn" type="button" class="forum-primary-button">Create new thread</button>
    </aside>
    <section class="forum-main">
      <h2>Threads</h2>
      <div id="forum-threads-root" class="forum-threads-list"></div>
      <div class="forum-pagination">
        <button id="forum-thread-prev" type="button">Previous</button>
        <span id="forum-thread-page">Page 1</span>
        <button id="forum-thread-next" type="button">Next</button>
      </div>
    </section>
  </section>
  <p id="forum-error" class="forum-error" role="alert" hidden></p>
`;

export const renderThreadListContent = (params: {
  threadsRoot: HTMLDivElement | null;
  threads: ForumThreadRecord[];
  canModerateAuthor: (authorPlayerId: string) => boolean;
  onSelectThread: (threadId: number) => void;
  onDeleteThread: (threadId: number) => void;
  onPagerUpdate: () => void;
}): void => {
  const { threadsRoot, threads, canModerateAuthor, onSelectThread, onDeleteThread, onPagerUpdate } = params;
  if (!threadsRoot) {
    return;
  }
  threadsRoot.innerHTML = '';
  for (const thread of threads) {
    const item = createThreadOption(
      thread,
      canModerateAuthor(thread.authorPlayerId),
      () => onSelectThread(thread.threadId),
      () => onDeleteThread(thread.threadId)
    );
    threadsRoot.append(item);
  }
  onPagerUpdate();
};

export const updateThreadListPager = (params: {
  threadPrevButton: HTMLButtonElement | null;
  threadNextButton: HTMLButtonElement | null;
  threadPageLabel: HTMLSpanElement | null;
  threadPage: number;
  threadsHasMore: boolean;
}): void => {
  const { threadPrevButton, threadNextButton, threadPageLabel, threadPage, threadsHasMore } = params;
  if (!threadPrevButton || !threadNextButton || !threadPageLabel) {
    return;
  }
  threadPrevButton.disabled = threadPage <= 0;
  threadNextButton.disabled = !threadsHasMore;
  threadPageLabel.textContent = `Page ${threadPage + 1}`;
};

export const deleteThreadFromList = async (params: {
  threadId: number;
  selectedThreadId: number | null;
  isDetailPage: boolean;
  onDeleteThread: (threadId: number) => Promise<void>;
  onDeletedFromList: () => Promise<void>;
  onError: (message: string) => void;
}): Promise<void> => {
  const { threadId, selectedThreadId, isDetailPage, onDeleteThread, onDeletedFromList, onError } = params;
  try {
    await onDeleteThread(threadId);
    if (selectedThreadId === threadId && isDetailPage) {
      goToThreadListPage();
      return;
    }
    await onDeletedFromList();
    onError('');
  } catch (error) {
    onError(error instanceof Error ? error.message : 'Failed to delete thread');
  }
};

export const goToCreateThreadPage = (): void => {
  window.location.assign(communityPath('/new-thread'));
};

export const goToThreadPage = (threadId: number): void => {
  window.location.assign(communityPath(`/thread/${threadId}`));
};

export const goToThreadListPage = (): void => {
  window.location.assign(communityPath());
};
