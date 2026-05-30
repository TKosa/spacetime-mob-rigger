import type { ForumPageMode } from './forumTypes';
import { renderNewThreadPageShell } from './pages/NewThreadPage';
import { renderThreadDetailPageShell } from './pages/ThreadDetailPage';
import { renderThreadListPageShell } from './pages/ThreadListPage';

export const renderForumShell = (mode: ForumPageMode): string => {
  if (mode === 'new-thread') {
    return renderNewThreadPageShell();
  }
  if (mode === 'thread-detail') {
    return renderThreadDetailPageShell();
  }
  return renderThreadListPageShell();
};
