import type { ProductType } from 'spacetimedb';
import { reducers } from '../generated';
import type { ReducerClient } from '../core/ReducerClient';
import type { SubscriptionFactory } from '../core/SubscriptionFactory';
import type { ForumCommentRecord, ForumThreadRecord } from '../types';
import { resolveTimestamp } from '../utils/timestamp';

const toNumber = (value: unknown): number => Number(value ?? 0);
const escapeSqlString = (value: string): string => value.split("'").join("''");
const THREAD_PAGE_SIZE = 12;
const COMMENT_PAGE_SIZE = 24;
const forumBodyPreview = (body: string): string => {
  const firstLine = body.trim().split(/\r?\n/, 1)[0]?.trim() ?? '';
  const preview = Array.from(firstLine).slice(0, 40).join('');
  return Array.from(firstLine).length > 40 ? `${preview}...` : preview;
};

const forumRequestId = (): string => {
  const random = globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random()}`;
  return random.replace(/[^A-Za-z0-9_-]/g, '_');
};

const forumRequestScopeId = (): string => {
  const storageKey = 'mmo.forum.request_scope_id';
  try {
    const existing = sessionStorage.getItem(storageKey);
    if (existing) {
      return existing;
    }
    const next = forumRequestId();
    sessionStorage.setItem(storageKey, next);
    return next;
  } catch {
    return forumRequestId();
  }
};

const toReducerU64 = (value: number): bigint => {
  if (!Number.isSafeInteger(value) || value < 0) {
    throw new Error('Invalid forum id.');
  }
  return BigInt(value);
};

type ForumThreadViewRowLike = {
  requestId?: unknown;
  threadId?: unknown;
  position?: unknown;
  hasNextPage?: unknown;
  authorPlayerId: string;
  authorDisplayName: string;
  title: string;
  body?: string;
  bodyPreview?: string;
  boardId?: string;
  tagsCsv?: string;
  createdAt: unknown;
  updatedAt: unknown;
  commentCount?: unknown;
};

type ReducerAccessor = { paramsType?: ProductType | undefined };

const resolveForumReducerParams = (snakeCaseName: string, camelCaseName: string): ProductType => {
  const reducerMap = reducers as Record<string, ReducerAccessor>;
  const reducer = reducerMap[camelCaseName] ?? reducerMap[snakeCaseName];

  if (!reducer?.paramsType) {
    throw new Error(`Missing reducer schema for '${snakeCaseName}'.`);
  }

  return reducer.paramsType;
};

type ForumCommentViewRowLike = {
  requestId?: unknown;
  commentId?: unknown;
  threadId?: unknown;
  position?: unknown;
  hasNextPage?: unknown;
  authorPlayerId: string;
  authorDisplayName: string;
  body: string;
  createdAt: unknown;
};

const formatThreadRow = (row: unknown): ForumThreadRecord => {
  const typedRow = row as ForumThreadViewRowLike;
  return {
    threadId: toNumber(typedRow.threadId),
    hasNextPage: Boolean(typedRow.hasNextPage),
    authorPlayerId: typedRow.authorPlayerId,
    authorDisplayName: typedRow.authorDisplayName,
    title: typedRow.title,
    body: typedRow.body ?? '',
    bodyPreview: typedRow.bodyPreview ?? '',
    boardId: typedRow.boardId ?? 'general',
    tagsCsv: typedRow.tagsCsv ?? '',
    createdAt: typedRow.createdAt,
    updatedAt: typedRow.updatedAt,
    commentCount: toNumber(typedRow.commentCount),
  };
};

const formatCommentRow = (row: unknown): ForumCommentRecord => {
  const typedRow = row as ForumCommentViewRowLike;
  return {
    commentId: toNumber(typedRow.commentId),
    threadId: toNumber(typedRow.threadId),
    hasNextPage: Boolean(typedRow.hasNextPage),
    authorPlayerId: typedRow.authorPlayerId,
    authorDisplayName: typedRow.authorDisplayName,
    body: typedRow.body,
    createdAt: typedRow.createdAt,
  };
};

export class ForumModule {
  private readonly requestScopeId = forumRequestScopeId();

  constructor(
    private readonly reducerClient: ReducerClient,
    private readonly subscriptionFactory: SubscriptionFactory,
  ) {}

  private requestId(kind: 'threads' | 'thread-detail' | 'comments' | 'find-thread'): string {
    return `${this.requestScopeId}-${kind}`;
  }

  private toSafePage(page: number): number {
    return Math.max(0, Math.floor(page));
  }

  private async requestThreadsPage(requestId: string, page: number): Promise<void> {
    await this.reducerClient.callAndConfirm({
      reducerName: 'request_forum_threads_page',
      paramsType: resolveForumReducerParams('request_forum_threads_page', 'requestForumThreadsPage'),
      args: { requestId, page, pageSize: THREAD_PAGE_SIZE },
      failureMessage: 'Failed to load forum threads'
    });
  }

  private async requestThreadDetail(requestId: string, threadId: number): Promise<void> {
    await this.reducerClient.callAndConfirm({
      reducerName: 'request_forum_thread_detail',
      paramsType: resolveForumReducerParams('request_forum_thread_detail', 'requestForumThreadDetail'),
      args: { requestId, threadId: toReducerU64(threadId) },
      failureMessage: 'Failed to load forum thread'
    });
  }

  private async requestCommentsPage(requestId: string, threadId: number, page: number): Promise<void> {
    await this.reducerClient.callAndConfirm({
      reducerName: 'request_forum_comments_page',
      paramsType: resolveForumReducerParams('request_forum_comments_page', 'requestForumCommentsPage'),
      args: {
        requestId,
        threadId: toReducerU64(threadId),
        page,
        pageSize: COMMENT_PAGE_SIZE,
      },
      failureMessage: 'Failed to load forum comments'
    });
  }

  public async subscribeToThreads(
    onUpdate: (rows: ForumThreadRecord[]) => void
  ): Promise<{ unsubscribe: () => void }> {
    return this.subscribeToThreadsPage({
      page: 0,
      onUpdate: (rows) => onUpdate(rows),
    });
  }

  public async subscribeToThreadsPage(params: {
    page: number;
    onUpdate: (rows: ForumThreadRecord[], hasMore: boolean) => void;
  }): Promise<{ unsubscribe: () => void }> {
    const page = this.toSafePage(params.page);
    const requestId = this.requestId('threads');
    await this.requestThreadsPage(requestId, page);
    const sql = `SELECT * FROM my_forum_thread_list_results WHERE request_id = '${escapeSqlString(requestId)}'`;

    return this.subscriptionFactory.createArraySubscription(
      {
        sql,
        getTable: (db) => db.my_forum_thread_list_results,
        mapRow: formatThreadRow,
        sortFn: (a, b) => resolveTimestamp(b.updatedAt) - resolveTimestamp(a.updatedAt),
      },
      (rows) => {
        const hasMore = rows.some((row) => Boolean(row.hasNextPage));
        params.onUpdate(rows, hasMore);
      }
    );
  }

  public async subscribeToThread(params: {
    threadId: number;
    onUpdate: (thread: ForumThreadRecord | null) => void;
  }): Promise<{ unsubscribe: () => void }> {
    const threadId = this.toSafePage(params.threadId);
    const requestId = this.requestId('thread-detail');
    await this.requestThreadDetail(requestId, threadId);
    const sql = `SELECT * FROM my_forum_thread_detail_results WHERE request_id = '${escapeSqlString(requestId)}'`;

    return this.subscriptionFactory.createArraySubscription(
      {
        sql,
        getTable: (db) => db.my_forum_thread_detail_results,
        mapRow: formatThreadRow,
        sortFn: (a, b) => resolveTimestamp(b.updatedAt) - resolveTimestamp(a.updatedAt),
      },
      (rows) => {
        const thread = rows.find((row) => row.threadId === threadId) ?? null;
        params.onUpdate(thread);
      }
    );
  }

  public async subscribeToCommentsPage(params: {
    threadId: number;
    page: number;
    onUpdate: (rows: ForumCommentRecord[], hasMore: boolean) => void;
  }): Promise<{ unsubscribe: () => void }> {
    const threadId = this.toSafePage(params.threadId);
    const page = this.toSafePage(params.page);
    const requestId = this.requestId('comments');
    await this.requestCommentsPage(requestId, threadId, page);
    const sql = `SELECT * FROM my_forum_comment_list_results WHERE request_id = '${escapeSqlString(requestId)}'`;

    return this.subscriptionFactory.createArraySubscription(
      {
        sql,
        getTable: (db) => db.my_forum_comment_list_results,
        mapRow: formatCommentRow,
        sortFn: (a, b) => resolveTimestamp(a.createdAt) - resolveTimestamp(b.createdAt),
      },
      (rows) => {
        const hasMore = rows.some((row) => Boolean(row.hasNextPage));
        params.onUpdate(rows, hasMore);
      }
    );
  }

  public async subscribeToThreadComments(
    threadId: number,
    onUpdate: (rows: ForumCommentRecord[]) => void
  ): Promise<{ unsubscribe: () => void }> {
    return this.subscribeToCommentsPage({
      threadId,
      page: 0,
      onUpdate: (rows) => onUpdate(rows),
    });
  }

  public async createThread(title: string, body: string, boardId: string, tagsCsv: string): Promise<void> {
    await this.reducerClient.callAndConfirm({
      reducerName: 'create_forum_thread',
      paramsType: resolveForumReducerParams('create_forum_thread', 'createForumThread'),
      args: { title, body, boardId, tagsCsv },
      failureMessage: 'Failed to create forum thread'
    });
  }

  public async findNewestMatchingThread(params: {
    authorPlayerId: string;
    title: string;
    body: string;
    boardId: string;
    tagsCsv: string;
  }): Promise<ForumThreadRecord | null> {
    const requestId = this.requestId('find-thread');
    await this.requestThreadsPage(requestId, 0);
    const sql = `SELECT * FROM my_forum_thread_list_results WHERE request_id = '${escapeSqlString(requestId)}'`;
    const rows = await this.subscriptionFactory.runOneTimeQuery({
      sql,
      getTable: (db) => db.my_forum_thread_list_results,
      mapRow: formatThreadRow,
      sortFn: (a, b) => resolveTimestamp(b.createdAt) - resolveTimestamp(a.createdAt),
    });

    return rows.find((thread) => {
      return thread.authorPlayerId === params.authorPlayerId
        && thread.title === params.title
        && thread.bodyPreview === forumBodyPreview(params.body)
        && thread.boardId === params.boardId
        && thread.tagsCsv === params.tagsCsv;
    }) ?? null;
  }

  public async createComment(threadId: number, body: string): Promise<void> {
    await this.reducerClient.callAndConfirm({
      reducerName: 'create_forum_comment',
      paramsType: resolveForumReducerParams('create_forum_comment', 'createForumComment'),
      args: { threadId: toReducerU64(threadId), body },
      failureMessage: 'Failed to create forum comment'
    });
  }

  public async deleteThread(threadId: number): Promise<void> {
    await this.reducerClient.callAndConfirm({
      reducerName: 'delete_forum_thread',
      paramsType: resolveForumReducerParams('delete_forum_thread', 'deleteForumThread'),
      args: { threadId: toReducerU64(threadId) },
      failureMessage: 'Failed to delete forum thread'
    });
  }

  public async deleteComment(commentId: number): Promise<void> {
    await this.reducerClient.callAndConfirm({
      reducerName: 'delete_forum_comment',
      paramsType: resolveForumReducerParams('delete_forum_comment', 'deleteForumComment'),
      args: { commentId: toReducerU64(commentId) },
      failureMessage: 'Failed to delete forum comment'
    });
  }
}
