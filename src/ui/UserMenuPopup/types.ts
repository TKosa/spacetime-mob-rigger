export type UserMenuTab = 'Socials' | 'Mailbox' | 'Trades' | 'Dungeons';
export type SocialTab = 'Friends' | 'Guild';
export type MailboxTab = 'Messages' | 'IncomingTrades' | 'OutgoingTrades';

export interface DungeonOption {
    id: string;
    name: string;
}

export interface FriendDisplay {
    id: string;
    name: string;
    status: 'Online' | 'Offline';
}

export interface GuildMemberDisplay {
    id: string;
    name: string;
    rank: string;
    status: 'Online' | 'Offline';
}

export interface MailboxDisplay {
    mailId: number;
    fromPlayerId: string;
    fromDisplayName: string;
    toPlayerId: string;
    toDisplayName: string;
    msg: string;
    trade: string;
    read: boolean;
    timeSent: unknown;
}

export interface TradeGridItem {
    itemId: string;
    quantity: number;
    displayName: string;
    imagePath: string;
    metadata?: Record<string, unknown> | string;
    tradeable?: boolean;
}

export interface UserMenuPopupOptions {
    dungeons?: ReadonlyArray<DungeonOption>;
    onDungeonEnter?: (dungeonId: string) => Promise<void>;
}

export interface UserMenuPopupHandle {
    destroy(): void;
    show(): void;
    open(tab?: UserMenuTab): void;
    close(): void;
    isOpen(): boolean;
    isOpenOnTab(tab: UserMenuTab): boolean;
    openTradeWith(targetName: string): Promise<void>;
}
