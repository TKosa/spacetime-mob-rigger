import type { ForumCommentRecord, ForumThreadRecord } from '../../../spacetime/types';
import { formatTimestamp } from '../../../spacetime/utils/timestamp';
import { appendThreadBadges, createCommentElement } from '../forumRender';

export const renderThreadDetailPageShell = (): string => `
  <section class="forum-shell">
    <aside class="forum-sidebar">
      <button id="forum-open-create-thread-btn" type="button" class="forum-primary-button">Create new thread</button>
      <button id="forum-back-to-threads-btn" type="button" class="forum-secondary-button">Back to threads</button>
    </aside>
    <section class="forum-main">
      <section id="forum-thread-view" class="forum-thread-view">
        <header class="forum-main-header">
          <h2 id="forum-thread-view-title">Thread</h2>
        </header>
        <section id="forum-thread-detail" class="forum-thread-detail">
          <p id="forum-thread-empty">Loading thread...</p>
          <div id="forum-thread-body" hidden></div>
          <div class="forum-thread-footer">
            <div id="forum-comment-form-host"></div>
            <div class="forum-pagination forum-comments-pagination" id="forum-comments-pagination" hidden>
              <button id="forum-comment-prev" type="button">Previous</button>
              <span id="forum-comment-page">Page 1</span>
              <button id="forum-comment-next" type="button">Next</button>
            </div>
          </div>
        </section>
      </section>
    </section>
  </section>
  <p id="forum-error" class="forum-error" role="alert" hidden></p>
`;

export const renderThreadDetailContent = (params: {
  detailBody: HTMLDivElement;
  thread: ForumThreadRecord;
  comments: ForumCommentRecord[];
  canModerateAuthor: (authorPlayerId: string) => boolean;
  onDeleteComment: (commentId: number) => void;
}): void => {
  const { detailBody, thread, comments, canModerateAuthor, onDeleteComment } = params;
  const originalPost = document.createElement('article');
  originalPost.className = 'forum-thread-origin';

  const originalPostLabel = document.createElement('span');
  originalPostLabel.className = 'forum-thread-origin-label';
  originalPostLabel.textContent = 'Original post';

  const byline = document.createElement('p');
  byline.className = 'forum-thread-meta';
  byline.textContent = `${thread.authorDisplayName} · ${formatTimestamp(thread.createdAt)} · ${thread.commentCount} comment(s)`;
  const body = document.createElement('p');
  body.className = 'forum-thread-content';
  body.textContent = thread.body;
  originalPost.append(originalPostLabel, byline);
  appendThreadBadges(originalPost, thread);
  originalPost.append(body);
  detailBody.append(originalPost);

  const section = document.createElement('section');
  section.className = 'forum-comments';
  for (const comment of comments) {
    section.append(
      createCommentElement(comment, canModerateAuthor(comment.authorPlayerId), () => {
        onDeleteComment(comment.commentId);
      })
    );
  }
  detailBody.append(section);
};

export const createCommentFormElement = (): { form: HTMLFormElement; bodyInput: HTMLTextAreaElement } => {
  const form = document.createElement('form');
  form.id = 'forum-comment-form';
  form.className = 'forum-compose-form';

  const label = document.createElement('label');
  label.setAttribute('for', 'forum-new-comment');
  label.textContent = 'Add comment';

  const bodyInput = document.createElement('textarea');
  bodyInput.id = 'forum-new-comment';
  bodyInput.rows = 3;
  bodyInput.placeholder = 'Comment...';
  bodyInput.maxLength = 2048;

  const postButton = document.createElement('button');
  postButton.type = 'submit';
  postButton.className = 'forum-primary-button';
  postButton.textContent = 'Post Comment';

  form.append(label, bodyInput, postButton);
  return { form, bodyInput };
};

export const createCommentFromForm = async (params: {
  event: SubmitEvent;
  selectedThreadId: number | null;
  commentBody: HTMLTextAreaElement | null;
  isAuthenticated: () => boolean;
  onCreateComment: (threadId: number, body: string) => Promise<void>;
  onSessionLost?: () => void;
  onError: (message: string) => void;
  onSuccess: () => Promise<void>;
}): Promise<void> => {
  const {
    event,
    selectedThreadId,
    commentBody,
    isAuthenticated,
    onCreateComment,
    onSessionLost,
    onError,
    onSuccess,
  } = params;

  event.preventDefault();
  if (!isAuthenticated()) {
    onError('You must be signed in to post a comment.');
    return;
  }
  if (selectedThreadId === null) {
    onError('Select a thread first.');
    return;
  }

  if (!commentBody) {
    onError('Comment input unavailable. Open a thread to post a comment.');
    return;
  }

  const body = commentBody.value.trim();
  if (!body) {
    onError('Comment body is required.');
    return;
  }
  try {
    await onCreateComment(selectedThreadId, body);
    commentBody.value = '';
    await onSuccess();
    onError('');
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Failed to create comment';
    if (message === 'Not logged in') {
      onSessionLost?.();
    }
    onError(message);
  }
};

export const deleteCommentFromDetail = async (params: {
  commentId: number;
  onDeleteComment: (commentId: number) => Promise<void>;
  onDeleted: () => Promise<void>;
  onError: (message: string) => void;
}): Promise<void> => {
  const { commentId, onDeleteComment, onDeleted, onError } = params;
  try {
    await onDeleteComment(commentId);
    await onDeleted();
    onError('');
  } catch (error) {
    onError(error instanceof Error ? error.message : 'Failed to delete comment');
  }
};

export const updateCommentPager = (params: {
  commentPagination: HTMLDivElement | null;
  commentPrevButton: HTMLButtonElement | null;
  commentNextButton: HTMLButtonElement | null;
  commentPageLabel: HTMLSpanElement | null;
  selectedThreadId: number | null;
  commentPage: number;
  commentsHasMore: boolean;
}): void => {
  const {
    commentPagination,
    commentPrevButton,
    commentNextButton,
    commentPageLabel,
    selectedThreadId,
    commentPage,
    commentsHasMore,
  } = params;

  if (!commentPagination || !commentPrevButton || !commentNextButton || !commentPageLabel) {
    return;
  }
  commentPagination.hidden = selectedThreadId === null;
  commentPrevButton.disabled = commentPage <= 0;
  commentNextButton.disabled = !commentsHasMore;
  commentPageLabel.textContent = `Page ${commentPage + 1}`;
};
