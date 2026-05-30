import type { WindowPoint, WindowSize } from './types';

interface ChatWindowExtras {
  expandedPosition: WindowPoint;
  expandedSize: WindowSize;
  isCollapsed: boolean;
}

interface MinimapWindowExtras {
  expandedPosition: WindowPoint;
  isCollapsed: boolean;
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function decodePoint(raw: unknown, defaults: WindowPoint): WindowPoint {
  if (!raw || typeof raw !== 'object') {
    return { ...defaults };
  }
  const value = raw as { x?: unknown; y?: unknown };
  return {
    x: isFiniteNumber(value.x) ? value.x : defaults.x,
    y: isFiniteNumber(value.y) ? value.y : defaults.y,
  };
}

function decodeSize(raw: unknown, defaults: WindowSize): WindowSize {
  if (!raw || typeof raw !== 'object') {
    return { ...defaults };
  }
  const value = raw as { width?: unknown; height?: unknown };
  return {
    width: isFiniteNumber(value.width) ? value.width : defaults.width,
    height: isFiniteNumber(value.height) ? value.height : defaults.height,
  };
}

export function decodeChatWindowExtras(raw: unknown, defaults: ChatWindowExtras): ChatWindowExtras {
  const value = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  return {
    expandedPosition: decodePoint(value.expandedPosition, defaults.expandedPosition),
    expandedSize: decodeSize(value.expandedSize, defaults.expandedSize),
    isCollapsed: typeof value.isCollapsed === 'boolean' ? value.isCollapsed : defaults.isCollapsed,
  };
}

export function decodeMinimapWindowExtras(raw: unknown, defaults: MinimapWindowExtras): MinimapWindowExtras {
  const value = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  return {
    expandedPosition: decodePoint(value.expandedPosition, defaults.expandedPosition),
    isCollapsed: typeof value.isCollapsed === 'boolean' ? value.isCollapsed : defaults.isCollapsed,
  };
}
