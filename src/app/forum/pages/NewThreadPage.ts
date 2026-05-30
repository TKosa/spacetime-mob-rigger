import type { ForumThreadRecord } from '../../../spacetime/types';
import { FORUM_BOARDS } from '../forumTaxonomy';

export const renderNewThreadPageShell = (): string => `
  <section class="forum-shell forum-compose-page">
    <section class="forum-compose-view">
      <header class="forum-main-header">
        <h2>Create a thread</h2>
        <button id="forum-close-create-thread-btn" type="button" class="forum-secondary-button">Back to threads</button>
      </header>
      <section id="forum-create-auth-required" class="forum-auth-required" hidden>
        <p>You must be signed in to create a thread.</p>
        <button id="forum-create-login-btn" type="button" class="forum-primary-button">Log in</button>
      </section>
      <form id="forum-create-thread-form" class="forum-compose-form forum-thread-composer">
        <label for="forum-new-title">Title</label>
        <input id="forum-new-title" type="text" placeholder="Thread title" maxlength="140" />
        <label for="forum-new-board">Board</label>
        <select id="forum-new-board">
          ${FORUM_BOARDS.map((board) => `<option value="${board.id}"${board.superAdminOnly ? ' data-super-admin-only="true"' : ''}>${board.label}</option>`).join('')}
        </select>
        <div id="forum-board-description" class="forum-board-description"></div>
        <label for="forum-new-tags">Tags</label>
        <input id="forum-new-tags" type="text" placeholder="comma,separated,tags" maxlength="120" />
        <label for="forum-new-body">Body</label>
        <textarea id="forum-new-body" rows="6" placeholder="Write your thread details" maxlength="4096"></textarea>
        <button id="forum-post-thread-btn" type="submit" class="forum-primary-button">Post Thread</button>
      </form>
    </section>
  </section>
  <p id="forum-error" class="forum-error" role="alert" hidden></p>
`;

export const updateNewThreadAuthState = (params: {
  authRequired: HTMLElement | null;
  threadForm: HTMLFormElement | null;
  threadSubmitButton: HTMLButtonElement | null;
  loggedIn: boolean;
}): void => {
  const { authRequired, threadForm, threadSubmitButton, loggedIn } = params;
  if (authRequired) {
    authRequired.hidden = loggedIn;
  }
  if (threadForm) {
    threadForm.hidden = !loggedIn;
  }
  if (threadSubmitButton) {
    threadSubmitButton.disabled = !loggedIn;
  }
};

export const createThreadFromForm = async (params: {
  event: SubmitEvent;
  threadTitle: HTMLInputElement | null;
  threadBody: HTMLTextAreaElement | null;
  threadBoard: HTMLSelectElement | null;
  threadTags: HTMLInputElement | null;
  isAuthenticated: () => boolean;
  onLoginRequest: () => Promise<boolean>;
  onSessionLost?: () => void;
  onCreateThread: (title: string, body: string, boardId: string, tagsCsv: string) => Promise<ForumThreadRecord | null>;
  onAuthStateChanged: () => void;
  onError: (message: string) => void;
  onSuccess: (createdThread: ForumThreadRecord | null) => Promise<void>;
}): Promise<void> => {
  const {
    event,
    threadTitle,
    threadBody,
    threadBoard,
    threadTags,
    isAuthenticated,
    onLoginRequest,
    onSessionLost,
    onCreateThread,
    onAuthStateChanged,
    onError,
    onSuccess,
  } = params;

  event.preventDefault();
  if (!isAuthenticated()) {
    const didLogin = await onLoginRequest();
    if (!didLogin) {
      return;
    }
    onAuthStateChanged();
  }

  if (!isAuthenticated()) {
    onError('You must be signed in to create a thread.');
    return;
  }
  if (!threadTitle || !threadBody) {
    onError('Thread form is not ready yet.');
    return;
  }

  const title = threadTitle.value.trim();
  const body = threadBody.value.trim();
  const boardId = threadBoard?.value ?? 'general';
  const tagsCsv = threadTags?.value?.trim() ?? '';
  if (!title || !body) {
    onError('Both title and body are required.');
    return;
  }

  onError('');
  try {
    const createdThread = await onCreateThread(title, body, boardId, tagsCsv);
    threadTitle.value = '';
    threadBody.value = '';
    if (threadTags) {
      threadTags.value = '';
    }
    onError('');
    await onSuccess(createdThread);
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Failed to create thread';
    if (message === 'Not logged in') {
      onSessionLost?.();
      const didLogin = await onLoginRequest();
      if (didLogin) {
        try {
          const createdThread = await onCreateThread(title, body, boardId, tagsCsv);
          threadTitle.value = '';
          threadBody.value = '';
          if (threadTags) {
            threadTags.value = '';
          }
          onError('');
          await onSuccess(createdThread);
        } catch (retryError) {
          const retryMessage = retryError instanceof Error ? retryError.message : 'Failed to create thread';
          if (retryMessage === 'Not logged in') {
            onSessionLost?.();
          }
          onError(retryMessage);
        }
        return;
      }
    }
    onError(message);
  }
};
