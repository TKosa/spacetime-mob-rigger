import taxonomyBoards from './forumTaxonomy.json';

export const ANNOUNCEMENTS_BOARD_ID = 'announcements';

export interface ForumTagDefinition {
  readonly id: string;
  readonly label: string;
}

export interface ForumBoardDefinition {
  readonly id: string;
  readonly label: string;
  readonly description: string;
  readonly superAdminOnly?: boolean;
  readonly tags: readonly ForumTagDefinition[];
}

export const FORUM_BOARDS = taxonomyBoards as readonly ForumBoardDefinition[];

export const boardLabelFor = (boardId: string): string => {
  return FORUM_BOARDS.find((board) => board.id === boardId)?.label ?? boardId;
};

export const tagLabelFor = (boardId: string, tagId: string): string => {
  return FORUM_BOARDS
    .find((board) => board.id === boardId)
    ?.tags
    .find((tag) => tag.id === tagId)
    ?.label ?? tagId;
};
