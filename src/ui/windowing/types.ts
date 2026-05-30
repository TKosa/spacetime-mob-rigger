export interface WindowPoint {
    x: number;
    y: number;
}

export interface WindowSize {
    width: number;
    height: number;
}

export interface WindowState {
    position: WindowPoint;
    size: WindowSize;
}
export type WindowExtras = Record<string, unknown>;
export type WindowViewState = 'open' | 'minimized' | 'closed';

export interface ViewportBounds {
    width: number;
    height: number;
}

export interface WindowDefinition {
    id: string;
    container: HTMLDivElement;
    header: HTMLDivElement;
    resizeHandle?: HTMLDivElement;
    closeButton?: HTMLButtonElement;
    consumeEscape?: boolean;
    minWidth: number;
    minHeight: number;
    defaultPosition: WindowPoint;
    defaultSize: WindowSize;
    defaultTab?: string;
    allowedTabs?: readonly string[];
    defaultExtras?: WindowExtras;
    persistState?: boolean;
    onOpen?: () => void;
    onClose?: () => void;
    onMoveEnd?: (state: WindowState) => void;
    onResizeEnd?: (state: WindowState) => void;
    onStateChange?: (state: WindowState) => void;
    stateChangeDebounceMs?: number;
}

export interface WindowRegistration {
    definition: WindowDefinition;
    state: WindowState;
    extras: WindowExtras;
}
