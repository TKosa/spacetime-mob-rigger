import type { ForumCommentRecord, ForumThreadRecord } from '../../spacetime/types';
import { formatTimestamp } from '../../spacetime/utils/timestamp';
import { boardLabelFor, FORUM_BOARDS } from './forumTaxonomy';

export const appendThreadBadges = (target: HTMLElement, thread: ForumThreadRecord): void => {
  const badges = document.createElement('div');
  badges.className = 'forum-thread-badges';

  const boardBadge = document.createElement('span');
  boardBadge.className = 'forum-thread-badge';
  boardBadge.textContent = boardLabelFor(thread.boardId);
  badges.append(boardBadge);

  for (const tagId of thread.tagsCsv.split(',').map((tag) => tag.trim()).filter(Boolean)) {
    const tagBadge = document.createElement('span');
    tagBadge.className = 'forum-thread-badge forum-thread-tag';
    tagBadge.textContent = tagId;
    badges.append(tagBadge);
  }

  target.append(badges);
};

export const createThreadOption = (
  thread: ForumThreadRecord,
  canDelete: boolean,
  onSelect: () => void,
  onDelete: () => void
): HTMLElement => {
  const item = document.createElement('article');
  item.className = 'forum-thread-item';

  const button = document.createElement('button');
  button.className = 'forum-thread-button';
  button.type = 'button';
  button.addEventListener('click', onSelect);

  const title = document.createElement('strong');
  title.textContent = thread.title;
  const meta = document.createElement('span');
  meta.className = 'forum-thread-meta-inline';
  meta.textContent = `${thread.authorDisplayName} · ${thread.commentCount} comment(s) · ${formatTimestamp(thread.createdAt)}`;

  button.append(title, meta);
  appendThreadBadges(button, thread);
  if (thread.bodyPreview) {
    const preview = document.createElement('p');
    preview.className = 'forum-thread-preview';
    preview.textContent = thread.bodyPreview;
    button.append(preview);
  }
  item.append(button);

  if (canDelete) {
    const deleteButton = document.createElement('button');
    deleteButton.className = 'forum-thread-delete-button';
    deleteButton.type = 'button';
    deleteButton.textContent = 'Delete';
    deleteButton.addEventListener('click', (event) => {
      event.stopPropagation();
      onDelete();
    });
    item.append(deleteButton);
  }

  return item;
};

export const createCommentElement = (
  comment: ForumCommentRecord,
  canDelete: boolean,
  onDelete: () => void
): HTMLElement => {
  const row = document.createElement('article');
  row.className = 'forum-comment';

  const author = document.createElement('strong');
  author.className = 'forum-comment-author';
  author.textContent = comment.authorDisplayName;

  const body = document.createElement('p');
  body.className = 'forum-comment-body';
  body.textContent = comment.body;

  const footer = document.createElement('div');
  footer.className = 'forum-comment-footer';

  const time = document.createElement('span');
  time.className = 'forum-comment-time';
  time.textContent = formatTimestamp(comment.createdAt);

  if (canDelete) {
    const deleteButton = document.createElement('button');
    deleteButton.className = 'forum-comment-delete-button';
    deleteButton.type = 'button';
    deleteButton.textContent = 'Delete';
    deleteButton.addEventListener('click', onDelete);
    footer.append(deleteButton);
  }

  footer.append(time);
  row.append(author, body, footer);
  return row;
};

export const renderForumBoardChoices = (params: {
  threadBoard: HTMLSelectElement | null;
  threadBoardDescription: HTMLDivElement | null;
  viewerIsSuperAdmin: boolean;
}): void => {
  const { threadBoard, threadBoardDescription, viewerIsSuperAdmin } = params;
  if (!threadBoard || !threadBoardDescription) {
    return;
  }

  for (const option of Array.from(threadBoard.options)) {
    const requiresSuperAdmin = option.dataset.superAdminOnly === 'true';
    option.disabled = requiresSuperAdmin && !viewerIsSuperAdmin;
  }

  if (threadBoard.selectedOptions[0]?.disabled) {
    threadBoard.value = 'general';
  }

  const board = FORUM_BOARDS.find((candidate) => candidate.id === threadBoard.value) ?? FORUM_BOARDS[0]!;
  threadBoardDescription.textContent = board.description;
};
