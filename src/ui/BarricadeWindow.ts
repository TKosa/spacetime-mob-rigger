import type {
  BarricadeRoomMessageSnapshot,
  BarricadeRoomSnapshot,
} from '../spacetime/modules/BarricadeModule';
import { createWindowFrame, type WindowFrameHandle } from './windowing/createWindowFrame';
import { windowId } from './windowing/windowIds';

interface PawnPosition {
  row: number;
  col: number;
}

interface ParsedBarricadePositions {
  red: PawnPosition;
  blue: PawnPosition;
}

interface ParsedBarricadeRemainingWalls {
  red: number;
  blue: number;
}

interface ParsedMoveLogMove {
  type: 'move';
  player: string;
  row: number;
  col: number;
}

interface ParsedMoveLogWall {
  type: 'wall';
  player: string;
  orientation: 'h' | 'v';
  row: number;
  col: number;
}

type ParsedMoveLogEntry = ParsedMoveLogMove | ParsedMoveLogWall;

interface HoverWall {
  orientation: 'h' | 'v';
  row: number;
  col: number;
}

interface RoomParticipant {
  readonly playerId: string;
  readonly displayName: string;
  readonly role: 'host' | 'guest';
}

export interface BarricadeWindowOptions {
  readonly getSelfPlayerId: () => string | null;
  readonly onMovePawn: (roomId: string, row: number, col: number) => Promise<void>;
  readonly onPlaceWall: (
    roomId: string,
    orientation: 'h' | 'v',
    row: number,
    col: number
  ) => Promise<void>;
  readonly onRequestMatchStart: (
    roomId: string,
    baseSeconds: number,
    incrementSeconds: number
  ) => Promise<void>;
  readonly onRespondToMatchStartRequest: (roomId: string, accept: boolean) => Promise<void>;
  readonly onRequestRematch: (roomId: string) => Promise<void>;
  readonly onRespondToRematchRequest: (roomId: string, accept: boolean) => Promise<void>;
  readonly onKickParticipant: (roomId: string, playerId: string) => Promise<void>;
  readonly onCloseRoom: (roomId: string) => Promise<void>;
  readonly onForfeitRoom: (roomId: string) => Promise<void>;
  readonly onSendMessage: (roomId: string, message: string) => Promise<void>;
  readonly onMessage?: (message: string) => void;
}

export interface BarricadeWindowHandle {
  updateRoom(room: BarricadeRoomSnapshot | null): void;
  updateMessages(messages: BarricadeRoomMessageSnapshot[]): void;
  destroy(): void;
}

const BOARD_SIZE = 9;
const BOARD_EXTENT = BOARD_SIZE * 2 - 1;
const STYLE_ID = 'barricade-window-style';

function ensureStyles(): void {
  if (document.getElementById(STYLE_ID)) return;
  const style = document.createElement('style');
  style.id = STYLE_ID;
  style.textContent = `
.barricade-shell { --bg: #f5f7fb; --card: #ffffff; --panel: #eef2f7; --border: #d6deea; --text: #1f2937; --muted: #5b6472; --primary: #2563eb; --primary-hover: #1d4ed8; color: var(--text); font-family: "Segoe UI", "Inter", Arial, sans-serif; line-height: 1.35; height: 100%; overflow: hidden; background: var(--bg); }
.barricade-shell .app-container { max-width: 1400px; margin: 0 auto; padding: 14px; display: flex; flex-direction: column; min-height: 0; }
.barricade-shell .connection-panel { background: var(--card); border-radius: 12px; padding: 12px 14px; margin-bottom: 12px; border: 1px solid var(--border); box-shadow: 0 8px 24px rgba(15,23,42,.06); display: flex; align-items: center; justify-content: space-between; gap: 10px; }
.barricade-shell .connection-status { color: var(--muted); font-size: 13px; }
.barricade-shell .game-container { display: flex; flex: 1; min-height: 0; flex-direction: row; align-items: stretch; gap: 14px; }
.barricade-shell .game { background: var(--card); border-radius: 12px; padding: 14px; border: 1px solid var(--border); box-shadow: 0 8px 24px rgba(15,23,42,.06); display: flex; flex-direction: column; min-height: 0; }
.barricade-shell .game-controls { display: flex; align-items: center; justify-content: space-between; gap: 10px; margin-bottom: 12px; flex-wrap: wrap; }
.barricade-shell .status { margin-top: 12px; font-size: 16px; font-weight: 600; text-align: center; color: #111827; }
.barricade-shell .board-and-moves { display: flex; align-items: stretch; gap: 12px; min-height: 0; }
.barricade-shell .board-shell { position: relative; width: fit-content; padding: 16px 30px 30px 12px; background: #fff; border-radius: 22px; border: 1px solid var(--border); }
.barricade-shell .board { display: grid; grid-template-columns: repeat(8,54px 10px) 54px; grid-template-rows: repeat(8,54px 10px) 54px; border: 1px solid #2c343d; width: fit-content; background: #dde3ea; border-radius: 14px; overflow: hidden; }
.barricade-shell .board.reflected { transform: rotate(180deg); transform-origin: center center; }
.barricade-shell .square { background: #f1f4f7; display: flex; align-items: center; justify-content: center; font-weight: bold; cursor: pointer; user-select: none; }
.barricade-shell .edge { cursor: pointer; }
.barricade-shell .h-edge, .barricade-shell .v-edge, .barricade-shell .junction { background: #c8d1db; }
.barricade-shell .junction { position: relative; }
.barricade-shell .occupied-red::after, .barricade-shell .occupied-blue::after { content: ""; width: 62%; height: 62%; border-radius: 50%; box-shadow: 0 1px 0 rgba(255,255,255,.15) inset; }
.barricade-shell .occupied-red::after { background: #7f1212; }
.barricade-shell .occupied-blue::after { background: #12386f; }
.barricade-shell .win-tile { background: #bfe6bf; }
.barricade-shell .legal-target { box-shadow: inset 0 0 0 2px rgba(38,114,201,.55); }
.barricade-shell .legal-target-hover { background: #ece6a8; box-shadow: inset 0 0 0 2px rgba(38,114,201,.25); }
.barricade-shell .wall-placed { background: #0b0f14; border-radius: 0; }
.barricade-shell .wall-red { background: #8f1818; }
.barricade-shell .wall-blue { background: #1f4e8c; }
.barricade-shell .wall-ghost { opacity: .45; }
.barricade-shell .moves-panel { width: 220px; min-width: 220px; height: 612px; border: 1px solid var(--border); border-radius: 12px; background: #fff; display: flex; flex-direction: column; overflow: hidden; }
.barricade-shell .moves-header { padding: 10px 12px; font-weight: 700; border-bottom: 1px solid var(--border); }
.barricade-shell .moves-list { flex: 1; overflow-y: auto; min-height: 300px; }
.barricade-shell .move-row { display: grid; grid-template-columns: 1fr 1fr; }
.barricade-shell .move-row:nth-child(odd) { background: #f8fafc; }
.barricade-shell .move-row:nth-child(even) { background: #eef2f7; }
.barricade-shell .move-cell { padding: 8px 10px; font-size: 13px; min-height: 18px; border-right: 1px solid #dbe3ee; }
.barricade-shell .move-cell:last-child { border-right: none; }
.barricade-shell .move-cell.active { outline: 2px solid #2563eb; outline-offset: -2px; font-weight: 700; }
.barricade-shell .move-cell-red { background: #fee2e2; color: #7f1d1d; }
.barricade-shell .move-cell-blue { background: #dbeafe; color: #1e3a8a; }
.barricade-shell .walls { margin-top: 10px; font-size: 14px; margin-left: auto; margin-right: auto; display: flex; justify-content: center; align-items: center; gap: 8px; text-align: center; }
.barricade-shell .right-labels { position: absolute; top: 16px; right: 8px; bottom: 30px; display: grid; align-items: center; justify-items: center; font-size: 13px; color: #0f141a; grid-template-rows: repeat(8,54px 10px) 54px; }
.barricade-shell .bottom-labels { position: absolute; left: 12px; right: 30px; bottom: 8px; display: grid; justify-items: center; align-items: center; font-size: 13px; color: #0f141a; grid-template-columns: repeat(8,54px 10px) 54px; }
.barricade-shell .chat-container { flex-grow: 1; border: 1px solid #d6deea; background-color: #fff; display: flex; flex-direction: column; border-radius: 12px; box-shadow: 0 8px 24px rgba(15,23,42,.06); overflow: hidden; min-width: 320px; min-height: 0; }
.barricade-shell .chat-messages { overflow-y: auto; flex-grow: 1; padding: 12px; display: flex; flex-direction: column; background-color: #f8fafc; }
.barricade-shell .chat-message { max-width: 70%; margin-bottom: 10px; padding: 8px 12px; border-radius: 14px; word-wrap: break-word; color: #111827; }
.barricade-shell .self-message { align-self: flex-start; background-color: #dbeafe; color: #1e3a8a; margin-right: auto; }
.barricade-shell .other-message { align-self: flex-end; background-color: #e5e7eb; color: #111827; margin-left: auto; }
.barricade-shell .notification-message { align-self: center; background-color: #fef3c7; color: #92400e; font-style: italic; max-width: 90%; }
.barricade-shell .chat-input { display: flex; border-top: 1px solid #d6deea; background: #fff; padding: 10px; gap: 8px; width: 100%; box-sizing: border-box; }
.barricade-shell input[type="text"] { flex-grow: 1; padding: 9px 10px; border: 1px solid #d6deea; background: #fff; color: #111827; border-radius: 8px; }
.barricade-shell button { padding: 8px 12px; border: 1px solid var(--primary); border-radius: 8px; background: var(--primary); color: #fff; font-weight: 600; cursor: pointer; transition: background-color .15s ease,border-color .15s ease; }
.barricade-shell button:hover { background: var(--primary-hover); border-color: var(--primary-hover); }
.barricade-shell button:disabled { opacity: 0.55; cursor: not-allowed; }
.barricade-shell .start-controls { margin-top: 10px; display: flex; flex-wrap: wrap; gap: 10px; align-items: center; justify-content: center; }
.barricade-shell .start-controls label { display: inline-flex; align-items: center; gap: 6px; font-size: 13px; color: #334155; }
.barricade-shell .start-controls input[type="number"] { width: 92px; padding: 7px 8px; border: 1px solid #d6deea; border-radius: 8px; background: #fff; color: #111827; }
.barricade-shell .clock-strip { margin-top: 8px; display: flex; justify-content: center; gap: 18px; font-size: 14px; font-weight: 700; color: #0f172a; }
.barricade-shell .clock-red { color: #7f1d1d; }
.barricade-shell .clock-blue { color: #1e3a8a; }
.barricade-shell .start-request-panel { margin-top: 8px; padding: 10px 12px; border: 1px solid #d6deea; border-radius: 10px; background: #f8fafc; display: flex; flex-wrap: wrap; gap: 8px; align-items: center; justify-content: center; font-size: 13px; color: #1f2937; }
.barricade-shell .participants-panel { border-top: 1px solid var(--border); padding: 8px 10px; background: #fbfdff; display: flex; flex-direction: column; gap: 6px; min-height: 140px; max-height: 170px; }
.barricade-shell .participants-header { font-size: 12px; font-weight: 700; color: #334155; text-transform: uppercase; letter-spacing: 0.03em; }
.barricade-shell .participants-list { list-style: none; margin: 0; padding: 0; overflow-y: auto; display: flex; flex-direction: column; gap: 4px; }
.barricade-shell .participant-row { font-size: 13px; line-height: 1.3; padding: 6px 8px; border: 1px solid transparent; border-radius: 8px; cursor: pointer; user-select: none; display: flex; justify-content: space-between; gap: 8px; }
.barricade-shell .participant-row:hover { background: #e8eef9; }
.barricade-shell .participant-row.selected { border-color: #2563eb; background: #dbeafe; }
.barricade-shell .participant-role { color: #475569; font-size: 12px; }
.barricade-shell .participant-muted { opacity: 0.6; font-style: italic; }
.barricade-shell .player-context-menu { position: fixed; z-index: 20010; min-width: 130px; border: 1px solid #cbd5e1; border-radius: 8px; background: #ffffff; box-shadow: 0 10px 24px rgba(15,23,42,.18); padding: 6px; display: flex; flex-direction: column; gap: 4px; }
.barricade-shell .player-context-menu button { width: 100%; text-align: left; background: #fff; color: #1f2937; border: 1px solid transparent; padding: 7px 8px; }
.barricade-shell .player-context-menu button:hover:not(:disabled) { background: #e2e8f0; border-color: #cbd5e1; }
@media (max-width: 980px) { .barricade-shell .game-container { flex-direction: column; } .barricade-shell .board-and-moves { flex-direction: column; } .barricade-shell .moves-panel { width: 100%; min-width: 0; max-height: 280px; } }`;
  document.head.appendChild(style);
}

function parsePositions(jsonText: string): ParsedBarricadePositions {
  const fallback: ParsedBarricadePositions = {
    red: { row: 8, col: 4 },
    blue: { row: 0, col: 4 },
  };
  try {
    const parsed = JSON.parse(jsonText) as Partial<ParsedBarricadePositions>;
    if (!parsed?.red || !parsed?.blue) return fallback;
    return {
      red: {
        row: Number(parsed.red.row ?? fallback.red.row),
        col: Number(parsed.red.col ?? fallback.red.col),
      },
      blue: {
        row: Number(parsed.blue.row ?? fallback.blue.row),
        col: Number(parsed.blue.col ?? fallback.blue.col),
      },
    };
  } catch {
    return fallback;
  }
}

function parseRemainingWalls(jsonText: string): ParsedBarricadeRemainingWalls {
  const fallback: ParsedBarricadeRemainingWalls = { red: 10, blue: 10 };
  try {
    const parsed = JSON.parse(jsonText) as Partial<ParsedBarricadeRemainingWalls>;
    return {
      red: Number(parsed.red ?? fallback.red),
      blue: Number(parsed.blue ?? fallback.blue),
    };
  } catch {
    return fallback;
  }
}

function parseStringArray(jsonText: string): string[] {
  try {
    const parsed = JSON.parse(jsonText) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((value): value is string => typeof value === 'string');
  } catch {
    return [];
  }
}

function parseMoveLog(jsonText: string): ParsedMoveLogEntry[] {
  try {
    const parsed = JSON.parse(jsonText) as unknown;
    if (!Array.isArray(parsed)) return [];
    const out: ParsedMoveLogEntry[] = [];
    for (const entry of parsed) {
      const row = Number((entry as { row?: unknown }).row);
      const col = Number((entry as { col?: unknown }).col);
      const playerRaw = String((entry as { player?: unknown }).player ?? '');
      if (!Number.isFinite(row) || !Number.isFinite(col) || !playerRaw) continue;
      if ((entry as { type?: unknown }).type === 'wall') {
        const orientationRaw = (entry as { orientation?: unknown }).orientation;
        if (orientationRaw === 'h' || orientationRaw === 'v') {
          out.push({ type: 'wall', player: playerRaw, orientation: orientationRaw, row, col });
        }
      } else if ((entry as { type?: unknown }).type === 'move') {
        out.push({ type: 'move', player: playerRaw, row, col });
      }
    }
    return out;
  } catch {
    return [];
  }
}

function getMyColor(room: BarricadeRoomSnapshot, selfPlayerId: string | null): 'red' | 'blue' | null {
  if (!selfPlayerId) return null;
  if (room.hostPlayerId === selfPlayerId) return 'red';
  if (room.joinerPlayerId === selfPlayerId) return 'blue';
  return null;
}

function isMyTurn(room: BarricadeRoomSnapshot, selfPlayerId: string | null): boolean {
  const myColor = getMyColor(room, selfPlayerId);
  return room.status === 'in_progress' && myColor !== null && room.currentTurnColor === myColor;
}

function edgeKey(r1: number, c1: number, r2: number, c2: number): string {
  const a = `${r1},${c1}`;
  const b = `${r2},${c2}`;
  return a <= b ? `${a}|${b}` : `${b}|${a}`;
}

function inBounds(row: number, col: number): boolean {
  return row >= 0 && row < BOARD_SIZE && col >= 0 && col < BOARD_SIZE;
}

function adjacent(row: number, col: number): PawnPosition[] {
  return [
    { row: row - 1, col },
    { row: row + 1, col },
    { row, col: col - 1 },
    { row, col: col + 1 },
  ].filter((pos) => inBounds(pos.row, pos.col));
}

function getLegalMoves(room: BarricadeRoomSnapshot, selfPlayerId: string | null): PawnPosition[] {
  const color = getMyColor(room, selfPlayerId);
  if (!color) return [];
  const positions = parsePositions(room.positionsJson);
  const blockedEdges = new Set(parseStringArray(room.blockedEdgesJson));
  const me = color === 'red' ? positions.red : positions.blue;
  const enemy = color === 'red' ? positions.blue : positions.red;
  const legal: PawnPosition[] = [];

  for (const next of adjacent(me.row, me.col)) {
    if (blockedEdges.has(edgeKey(me.row, me.col, next.row, next.col))) continue;
    if (next.row === enemy.row && next.col === enemy.col) {
      for (const redirect of adjacent(enemy.row, enemy.col)) {
        if (redirect.row === me.row && redirect.col === me.col) continue;
        if (redirect.row === enemy.row && redirect.col === enemy.col) continue;
        if (blockedEdges.has(edgeKey(enemy.row, enemy.col, redirect.row, redirect.col))) continue;
        legal.push(redirect);
      }
    } else {
      legal.push(next);
    }
  }

  const dedupe = new Set<string>();
  return legal.filter((move) => {
    const key = `${move.row},${move.col}`;
    if (dedupe.has(key)) return false;
    dedupe.add(key);
    return true;
  });
}

function formatMove(entry: ParsedMoveLogEntry, reflected: boolean): string {
  if (entry.type === 'move') {
    const file = String.fromCharCode('a'.charCodeAt(0) + entry.col);
    const rank = (reflected ? entry.row + 1 : BOARD_SIZE - entry.row).toString();
    return `${file}${rank}`;
  }
  const file = String.fromCharCode('a'.charCodeAt(0) + entry.col);
  const rank = (reflected ? entry.row + 1 : BOARD_SIZE - (entry.row + 1)).toString();
  return `${file}${rank}${entry.orientation}`;
}

function formatClockMs(totalMs: number): string {
  const clampedMs = Math.max(0, Math.floor(totalMs));
  const totalSeconds = Math.floor(clampedMs / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}:${seconds.toString().padStart(2, '0')}`;
}

function parseClockInput(value: string, fallback: number): number {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return fallback;
  return Math.floor(parsed);
}

export function createBarricadeWindow(options: BarricadeWindowOptions): BarricadeWindowHandle {
  ensureStyles();

  const container = document.createElement('div');
  container.className = 'window-container barricade-shell';
  const minWidthPx = 1220;
  const minHeightPx = 880;
  const defaultWidthPx = 1320;
  const defaultHeightPx = 980;
  const initialWidthPx = Math.max(
    minWidthPx,
    Math.min(defaultWidthPx, window.innerWidth - 48)
  );
  const initialHeightPx = Math.max(
    minHeightPx,
    Math.min(defaultHeightPx, window.innerHeight - 48)
  );
  Object.assign(container.style, {
    width: `${initialWidthPx}px`,
    height: `${initialHeightPx}px`,
    minWidth: `${minWidthPx}px`,
    minHeight: `${minHeightPx}px`,
    display: 'none',
    border: '1px solid #374151',
    borderRadius: '8px',
    overflow: 'hidden',
    background: '#f5f7fb',
  });

  const header = document.createElement('div');
  header.className = 'window-header';
  const title = document.createElement('div');
  title.className = 'window-header-title';
  title.textContent = 'Barricade';
  const resizeHandle = document.createElement('div');
  resizeHandle.className = 'window-resize-handle';
  resizeHandle.innerHTML =
    '<svg width="10" height="10" viewBox="0 0 10 10" style="pointer-events: none;"><path d="M0 0 L10 0 L10 10 Z" fill="#9ca3af" /></svg>';
  const closeButton = document.createElement('button');
  closeButton.type = 'button';
  closeButton.textContent = '×';
  Object.assign(closeButton.style, {
    marginLeft: 'auto',
    background: 'transparent',
    border: 'none',
    color: '#9ca3af',
    fontSize: '1.2rem',
    cursor: 'pointer',
    lineHeight: '1',
  });
  header.appendChild(title);
  header.appendChild(resizeHandle);
  header.appendChild(closeButton);
  container.appendChild(header);

  const app = document.createElement('div');
  app.className = 'app-container';
  Object.assign(app.style, {
    height: 'calc(100% - 32px)',
    boxSizing: 'border-box',
  });
  container.appendChild(app);

  const connectionPanel = document.createElement('div');
  connectionPanel.className = 'connection-panel';
  app.appendChild(connectionPanel);
  const connectionStatus = document.createElement('div');
  connectionStatus.className = 'connection-status';
  connectionPanel.appendChild(connectionStatus);

  const gameContainer = document.createElement('div');
  gameContainer.className = 'game-container';
  app.appendChild(gameContainer);

  const game = document.createElement('div');
  game.className = 'game';
  gameContainer.appendChild(game);

  const gameControls = document.createElement('div');
  gameControls.className = 'game-controls';
  game.appendChild(gameControls);
  const reflectButton = document.createElement('button');
  reflectButton.type = 'button';
  reflectButton.textContent = 'Rotate 180°';
  gameControls.appendChild(reflectButton);
  const roomActionButton = document.createElement('button');
  roomActionButton.type = 'button';
  roomActionButton.textContent = 'Leave Room';
  gameControls.appendChild(roomActionButton);
  const rematchButton = document.createElement('button');
  rematchButton.type = 'button';
  rematchButton.textContent = 'Request Rematch';
  gameControls.appendChild(rematchButton);

  const boardAndMoves = document.createElement('div');
  boardAndMoves.className = 'board-and-moves';
  game.appendChild(boardAndMoves);

  const boardShell = document.createElement('div');
  boardShell.className = 'board-shell';
  boardAndMoves.appendChild(boardShell);

  const board = document.createElement('div');
  board.className = 'board';
  boardShell.appendChild(board);

  const rightLabels = document.createElement('div');
  rightLabels.className = 'right-labels';
  for (let rank = BOARD_SIZE; rank >= 1; rank -= 1) {
    const span = document.createElement('span');
    span.textContent = rank.toString();
    if (rank > 1) span.style.gridRow = 'span 2';
    rightLabels.appendChild(span);
  }
  boardShell.appendChild(rightLabels);

  const bottomLabels = document.createElement('div');
  bottomLabels.className = 'bottom-labels';
  for (let file = 0; file < BOARD_SIZE; file += 1) {
    const span = document.createElement('span');
    span.textContent = String.fromCharCode('a'.charCodeAt(0) + file);
    if (file < BOARD_SIZE - 1) span.style.gridColumn = 'span 2';
    bottomLabels.appendChild(span);
  }
  boardShell.appendChild(bottomLabels);

  const movesPanel = document.createElement('div');
  movesPanel.className = 'moves-panel';
  boardAndMoves.appendChild(movesPanel);
  const movesHeader = document.createElement('div');
  movesHeader.className = 'moves-header';
  movesHeader.textContent = 'Moves';
  movesPanel.appendChild(movesHeader);
  const movesList = document.createElement('div');
  movesList.className = 'moves-list';
  movesPanel.appendChild(movesList);
  const participantsPanel = document.createElement('div');
  participantsPanel.className = 'participants-panel';
  const participantsHeader = document.createElement('div');
  participantsHeader.className = 'participants-header';
  participantsHeader.textContent = 'Connected Players';
  const participantsList = document.createElement('ul');
  participantsList.className = 'participants-list';
  participantsPanel.appendChild(participantsHeader);
  participantsPanel.appendChild(participantsList);
  movesPanel.appendChild(participantsPanel);

  const walls = document.createElement('div');
  walls.className = 'walls';
  const redWallsWrap = document.createElement('span');
  redWallsWrap.textContent = 'Red walls: ';
  const redWalls = document.createElement('span');
  redWallsWrap.appendChild(redWalls);
  const sep = document.createElement('span');
  sep.textContent = '|';
  const blueWallsWrap = document.createElement('span');
  blueWallsWrap.textContent = 'Blue walls: ';
  const blueWalls = document.createElement('span');
  blueWallsWrap.appendChild(blueWalls);
  walls.appendChild(redWallsWrap);
  walls.appendChild(sep);
  walls.appendChild(blueWallsWrap);
  game.appendChild(walls);

  const status = document.createElement('div');
  status.className = 'status';
  game.appendChild(status);

  const clockStrip = document.createElement('div');
  clockStrip.className = 'clock-strip';
  const redClock = document.createElement('span');
  redClock.className = 'clock-red';
  const blueClock = document.createElement('span');
  blueClock.className = 'clock-blue';
  clockStrip.appendChild(redClock);
  clockStrip.appendChild(blueClock);
  game.appendChild(clockStrip);

  const startControls = document.createElement('div');
  startControls.className = 'start-controls';
  const baseSecondsLabel = document.createElement('label');
  baseSecondsLabel.textContent = 'Base (s)';
  const baseSecondsInput = document.createElement('input');
  baseSecondsInput.type = 'number';
  baseSecondsInput.min = '10';
  baseSecondsInput.max = '86400';
  baseSecondsInput.step = '1';
  baseSecondsInput.value = '300';
  baseSecondsLabel.appendChild(baseSecondsInput);
  const incrementSecondsLabel = document.createElement('label');
  incrementSecondsLabel.textContent = 'Increment (s)';
  const incrementSecondsInput = document.createElement('input');
  incrementSecondsInput.type = 'number';
  incrementSecondsInput.min = '0';
  incrementSecondsInput.max = '600';
  incrementSecondsInput.step = '1';
  incrementSecondsInput.value = '2';
  incrementSecondsLabel.appendChild(incrementSecondsInput);
  const startMatchButton = document.createElement('button');
  startMatchButton.type = 'button';
  startMatchButton.textContent = 'Start Match';
  startControls.appendChild(baseSecondsLabel);
  startControls.appendChild(incrementSecondsLabel);
  startControls.appendChild(startMatchButton);
  game.appendChild(startControls);

  const startRequestPanel = document.createElement('div');
  startRequestPanel.className = 'start-request-panel';
  const startRequestText = document.createElement('span');
  const acceptStartButton = document.createElement('button');
  acceptStartButton.type = 'button';
  acceptStartButton.textContent = 'Accept';
  const declineStartButton = document.createElement('button');
  declineStartButton.type = 'button';
  declineStartButton.textContent = 'Decline';
  startRequestPanel.appendChild(startRequestText);
  startRequestPanel.appendChild(acceptStartButton);
  startRequestPanel.appendChild(declineStartButton);
  game.appendChild(startRequestPanel);

  const rematchRequestPanel = document.createElement('div');
  rematchRequestPanel.className = 'start-request-panel';
  const rematchRequestText = document.createElement('span');
  const acceptRematchButton = document.createElement('button');
  acceptRematchButton.type = 'button';
  acceptRematchButton.textContent = 'Accept';
  const declineRematchButton = document.createElement('button');
  declineRematchButton.type = 'button';
  declineRematchButton.textContent = 'Decline';
  rematchRequestPanel.appendChild(rematchRequestText);
  rematchRequestPanel.appendChild(acceptRematchButton);
  rematchRequestPanel.appendChild(declineRematchButton);
  game.appendChild(rematchRequestPanel);

  const playerContextMenu = document.createElement('div');
  playerContextMenu.className = 'player-context-menu';
  playerContextMenu.style.display = 'none';
  const contextKickButton = document.createElement('button');
  contextKickButton.type = 'button';
  contextKickButton.textContent = 'Kick';
  const contextMuteButton = document.createElement('button');
  contextMuteButton.type = 'button';
  contextMuteButton.textContent = 'Mute';
  playerContextMenu.appendChild(contextKickButton);
  playerContextMenu.appendChild(contextMuteButton);
  document.body.appendChild(playerContextMenu);

  const chatContainer = document.createElement('div');
  chatContainer.className = 'chat-container';
  gameContainer.appendChild(chatContainer);
  const chatMessages = document.createElement('div');
  chatMessages.className = 'chat-messages';
  chatContainer.appendChild(chatMessages);
  const chatInput = document.createElement('div');
  chatInput.className = 'chat-input';
  const messageInput = document.createElement('input');
  messageInput.type = 'text';
  messageInput.placeholder = 'Type your message...';
  const sendButton = document.createElement('button');
  sendButton.type = 'button';
  sendButton.textContent = 'Send';
  chatInput.appendChild(messageInput);
  chatInput.appendChild(sendButton);
  chatContainer.appendChild(chatInput);

  document.body.appendChild(container);
  const frame: WindowFrameHandle = createWindowFrame({
    windowId: windowId('barricade', 'main'),
    container,
    header,
    resizeHandle,
    closeButton,
    minWidth: minWidthPx,
    minHeight: minHeightPx,
    initialPosition: { x: 120, y: 52 },
    initialSize: { width: initialWidthPx, height: initialHeightPx },
    persistState: false,
  });

  let currentRoom: BarricadeRoomSnapshot | null = null;
  let allMessages: BarricadeRoomMessageSnapshot[] = [];
  let isReflected = false;
  let hoverSquare: PawnPosition | null = null;
  let hoverWall: HoverWall | null = null;
  let busy = false;
  let selectedParticipantId: string | null = null;
  let contextMenuTargetPlayerId: string | null = null;
  const mutedPlayerIds = new Set<string>();
  let liveNowMs = Date.now();
  const clockInterval = window.setInterval(() => {
    if (!currentRoom || currentRoom.status !== 'in_progress') return;
    liveNowMs = Date.now();
    render();
  }, 250);
  const nodeByKey = new Map<string, HTMLDivElement>();

  const runAction = async (fn: () => Promise<void>): Promise<void> => {
    if (busy) return;
    busy = true;
    try {
      await fn();
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Barricade action failed';
      options.onMessage?.(message);
    } finally {
      busy = false;
    }
  };

  const hidePlayerContextMenu = (): void => {
    playerContextMenu.style.display = 'none';
    contextMenuTargetPlayerId = null;
  };

  const showPlayerContextMenu = (x: number, y: number, playerId: string): void => {
    contextMenuTargetPlayerId = playerId;
    playerContextMenu.style.left = `${x}px`;
    playerContextMenu.style.top = `${y}px`;
    playerContextMenu.style.display = 'flex';
  };

  for (let r = 0; r < BOARD_EXTENT; r += 1) {
    for (let c = 0; c < BOARD_EXTENT; c += 1) {
      const node = document.createElement('div');
      node.dataset.r = String(r);
      node.dataset.c = String(c);
      nodeByKey.set(`${r}:${c}`, node);
      if (r % 2 === 0 && c % 2 === 0) {
        node.className = 'square';
        node.addEventListener('mouseenter', () => {
          hoverSquare = { row: r / 2, col: c / 2 };
          render();
        });
        node.addEventListener('mouseleave', () => {
          hoverSquare = null;
          render();
        });
        node.addEventListener('click', () => {
          if (!currentRoom) return;
          const targetRow = r / 2;
          const targetCol = c / 2;
          void runAction(() => options.onMovePawn(currentRoom!.roomId, targetRow, targetCol));
        });
      } else if (r % 2 === 1 && c % 2 === 0) {
        node.className = 'edge h-edge';
        node.addEventListener('mouseenter', () => {
          hoverWall = { orientation: 'h', row: (r - 1) / 2, col: c / 2 };
          render();
        });
        node.addEventListener('mouseleave', () => {
          hoverWall = null;
          render();
        });
        node.addEventListener('click', () => {
          if (!currentRoom) return;
          void runAction(() =>
            options.onPlaceWall(currentRoom!.roomId, 'h', (r - 1) / 2, c / 2)
          );
        });
      } else if (r % 2 === 0 && c % 2 === 1) {
        node.className = 'edge v-edge';
        node.addEventListener('mouseenter', () => {
          hoverWall = { orientation: 'v', row: r / 2, col: (c - 1) / 2 };
          render();
        });
        node.addEventListener('mouseleave', () => {
          hoverWall = null;
          render();
        });
        node.addEventListener('click', () => {
          if (!currentRoom) return;
          void runAction(() =>
            options.onPlaceWall(currentRoom!.roomId, 'v', r / 2, (c - 1) / 2)
          );
        });
      } else {
        node.className = 'junction';
      }
      board.appendChild(node);
    }
  }

  board.addEventListener('mouseleave', () => {
    hoverSquare = null;
    hoverWall = null;
    render();
  });

  reflectButton.addEventListener('click', () => {
    isReflected = !isReflected;
    render();
  });

  roomActionButton.addEventListener('click', () => {
    if (!currentRoom) return;
    const room = currentRoom;
    if (room.status === 'in_progress') {
      const confirmed = window.confirm('Are you sure you want to forfeit this Barricade match?');
      if (!confirmed) return;
      void runAction(() => options.onForfeitRoom(room.roomId));
      return;
    }
    void runAction(() => options.onCloseRoom(room.roomId));
  });

  startMatchButton.addEventListener('click', () => {
    if (!currentRoom) return;
    const room = currentRoom;
    const baseSeconds = parseClockInput(baseSecondsInput.value, room.clockBaseSeconds || 300);
    const incrementSeconds = parseClockInput(
      incrementSecondsInput.value,
      room.clockIncrementSeconds || 2
    );
    void runAction(async () => {
      if (baseSeconds < 10 || baseSeconds > 86400) {
        throw new Error('Base time must be between 10 and 86400 seconds');
      }
      if (incrementSeconds < 0 || incrementSeconds > 600) {
        throw new Error('Increment must be between 0 and 600 seconds');
      }
      await options.onRequestMatchStart(room.roomId, baseSeconds, incrementSeconds);
    });
  });

  acceptStartButton.addEventListener('click', () => {
    if (!currentRoom) return;
    void runAction(() => options.onRespondToMatchStartRequest(currentRoom!.roomId, true));
  });

  declineStartButton.addEventListener('click', () => {
    if (!currentRoom) return;
    void runAction(() => options.onRespondToMatchStartRequest(currentRoom!.roomId, false));
  });

  rematchButton.addEventListener('click', () => {
    if (!currentRoom) return;
    void runAction(() => options.onRequestRematch(currentRoom!.roomId));
  });

  acceptRematchButton.addEventListener('click', () => {
    if (!currentRoom) return;
    void runAction(() => options.onRespondToRematchRequest(currentRoom!.roomId, true));
  });

  declineRematchButton.addEventListener('click', () => {
    if (!currentRoom) return;
    void runAction(() => options.onRespondToRematchRequest(currentRoom!.roomId, false));
  });

  contextKickButton.addEventListener('click', () => {
    if (!currentRoom || !contextMenuTargetPlayerId) return;
    const targetPlayerId = contextMenuTargetPlayerId;
    hidePlayerContextMenu();
    void runAction(() => options.onKickParticipant(currentRoom!.roomId, targetPlayerId));
  });

  contextMuteButton.addEventListener('click', () => {
    if (!contextMenuTargetPlayerId) return;
    if (mutedPlayerIds.has(contextMenuTargetPlayerId)) {
      mutedPlayerIds.delete(contextMenuTargetPlayerId);
    } else {
      mutedPlayerIds.add(contextMenuTargetPlayerId);
    }
    hidePlayerContextMenu();
    render();
  });

  const handleDocumentClick = (event: MouseEvent): void => {
    if (!(event.target instanceof Node)) return;
    if (playerContextMenu.contains(event.target)) return;
    hidePlayerContextMenu();
  };
  const handleDocumentKeydown = (event: KeyboardEvent): void => {
    if (event.key === 'Escape') {
      hidePlayerContextMenu();
    }
  };
  document.addEventListener('click', handleDocumentClick);
  document.addEventListener('keydown', handleDocumentKeydown);

  const renderChat = (): void => {
    chatMessages.innerHTML = '';
    if (!currentRoom) return;
    const selfPlayerId = options.getSelfPlayerId();
    const roomMessages = allMessages.filter((message) => message.roomId === currentRoom!.roomId);
    for (const message of roomMessages) {
      if (
        message.senderPlayerId.length > 0
        && message.senderPlayerId !== selfPlayerId
        && mutedPlayerIds.has(message.senderPlayerId)
      ) {
        continue;
      }
      const row = document.createElement('div');
      const baseClass = (() => {
        if (!message.senderPlayerId) return 'chat-message notification-message';
        if (message.senderPlayerId === selfPlayerId) return 'chat-message self-message';
        return 'chat-message other-message';
      })();
      row.className = baseClass;
      row.textContent = `${message.senderDisplayName}: ${message.messageText}`;
      chatMessages.appendChild(row);
    }
    chatMessages.scrollTop = chatMessages.scrollHeight;
  };

  const submitMessage = (): void => {
    if (!currentRoom) return;
    const text = messageInput.value.trim();
    if (!text) return;
    messageInput.value = '';
    void runAction(() => options.onSendMessage(currentRoom!.roomId, text));
  };
  sendButton.addEventListener('click', submitMessage);
  messageInput.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      submitMessage();
    }
  });

  const renderMoves = (moveLog: ParsedMoveLogEntry[]): void => {
    movesList.innerHTML = '';
    const rows = Math.ceil(moveLog.length / 2);
    const activePly = moveLog.length - 1;
    for (let row = 0; row < rows; row += 1) {
      const rowEl = document.createElement('div');
      rowEl.className = 'move-row';
      for (let col = 0; col < 2; col += 1) {
        const ply = row * 2 + col;
        const cell = document.createElement('div');
        cell.className = 'move-cell';
        if (ply < moveLog.length) {
          const move = moveLog[ply];
          const player = move.player === 'red' ? 'red' : 'blue';
          cell.classList.add(`move-cell-${player}`);
          cell.textContent = formatMove(move, isReflected);
          if (ply === activePly) cell.classList.add('active');
        }
        rowEl.appendChild(cell);
      }
      movesList.appendChild(rowEl);
    }
  };

  const renderParticipants = (
    participants: readonly RoomParticipant[],
    selfPlayerId: string | null,
    isHost: boolean,
    joinerPlayerId: string | null
  ): void => {
    participantsList.innerHTML = '';
    const participantIdSet = new Set(participants.map((participant) => participant.playerId));
    if (selectedParticipantId && !participantIdSet.has(selectedParticipantId)) {
      selectedParticipantId = null;
      hidePlayerContextMenu();
    }

    for (const participant of participants) {
      const openContextForParticipant = (clientX: number, clientY: number): void => {
        selectedParticipantId = participant.playerId;
        const targetIsSelf = participant.playerId === selfPlayerId;
        const targetIsJoiner = participant.playerId === joinerPlayerId;
        const canKick = isHost && targetIsJoiner && !busy;
        contextKickButton.style.display = canKick ? 'block' : 'none';
        contextKickButton.disabled = !canKick;
        const canMute = !targetIsSelf;
        contextMuteButton.style.display = canMute ? 'block' : 'none';
        contextMuteButton.disabled = !canMute;
        if (!canKick && !canMute) {
          hidePlayerContextMenu();
          return;
        }
        if (canMute) {
          contextMuteButton.textContent = mutedPlayerIds.has(participant.playerId) ? 'Unmute' : 'Mute';
        }
        showPlayerContextMenu(clientX, clientY, participant.playerId);
      };

      const li = document.createElement('li');
      li.className = 'participant-row';
      if (selectedParticipantId === participant.playerId) {
        li.classList.add('selected');
      }
      if (mutedPlayerIds.has(participant.playerId) && participant.playerId !== selfPlayerId) {
        li.classList.add('participant-muted');
      }
      const label = document.createElement('span');
      const youSuffix = participant.playerId === selfPlayerId ? ' (You)' : '';
      label.textContent = `${participant.displayName}${youSuffix}`;
      const role = document.createElement('span');
      role.className = 'participant-role';
      role.textContent = participant.role === 'host' ? 'Host' : 'Guest';
      li.appendChild(label);
      li.appendChild(role);

      li.addEventListener('click', () => {
        const rect = li.getBoundingClientRect();
        openContextForParticipant(rect.left + rect.width - 4, rect.top + rect.height - 4);
        render();
      });
      li.addEventListener('contextmenu', (event) => {
        event.preventDefault();
        openContextForParticipant(event.clientX, event.clientY);
        render();
      });
      participantsList.appendChild(li);
    }
  };

  const render = (): void => {
    const room = currentRoom;
    if (!room) {
      hidePlayerContextMenu();
      container.style.display = 'none';
      return;
    }
    if (frame.getWindowState() === 'closed') {
      frame.setWindowState('open');
    }
    container.style.display = 'block';
    board.classList.toggle('reflected', isReflected);
    const rightLabelSpans = Array.from(rightLabels.querySelectorAll('span'));
    for (let index = 0; index < rightLabelSpans.length; index += 1) {
      const rank = isReflected ? index + 1 : BOARD_SIZE - index;
      rightLabelSpans[index].textContent = String(rank);
    }

    const positions = parsePositions(room.positionsJson);
    const remaining = parseRemainingWalls(room.remainingWallsJson);
    const placedWalls = new Set(parseStringArray(room.placedWallsJson));
    const moveLog = parseMoveLog(room.moveLogJson);
    const ownerByWall = new Map<string, 'red' | 'blue'>();
    for (const move of moveLog) {
      if (move.type === 'wall' && (move.player === 'red' || move.player === 'blue')) {
        ownerByWall.set(`${move.orientation}:${move.row},${move.col}`, move.player);
      }
    }

    const selfPlayerId = options.getSelfPlayerId();
    const myColor = getMyColor(room, selfPlayerId);
    const myTurn = isMyTurn(room, selfPlayerId);
    const legalMoves = myTurn ? getLegalMoves(room, selfPlayerId) : [];
    const legalSet = new Set(legalMoves.map((move) => `${move.row},${move.col}`));

    const isHost = selfPlayerId !== null && room.hostPlayerId === selfPlayerId;
    const isJoiner = selfPlayerId !== null && room.joinerPlayerId === selfPlayerId;
    const isParticipant = isHost || isJoiner;
    const hasJoiner = room.joinerPlayerId !== null && room.joinerEntityId !== null;
    const startRequestPending = room.startRequestByPlayerId === room.hostPlayerId;
    const rematchRequesterId = room.rematchRequestByPlayerId;
    const rematchRequestedBySelf =
      rematchRequesterId !== null && selfPlayerId !== null && rematchRequesterId === selfPlayerId;
    const rematchRequestedForSelf =
      rematchRequesterId !== null && selfPlayerId !== null && rematchRequesterId !== selfPlayerId;
    const rematchRequesterName =
      rematchRequesterId === room.hostPlayerId
        ? room.hostDisplayName
        : rematchRequesterId === room.joinerPlayerId
          ? (room.joinerDisplayName ?? 'Guest')
          : 'Opponent';
    const participants: RoomParticipant[] = [
      { playerId: room.hostPlayerId, displayName: room.hostDisplayName, role: 'host' },
      ...(room.joinerPlayerId
        ? [{
            playerId: room.joinerPlayerId,
            displayName: room.joinerDisplayName ?? room.joinerPlayerId,
            role: 'guest' as const,
          }]
        : []),
    ];

    connectionStatus.textContent = `Room ${room.roomId} | Host: ${room.hostDisplayName} | Joiner: ${room.joinerDisplayName ?? '(waiting)'} | You: ${myColor ?? 'observer'}`;
    roomActionButton.textContent = room.status === 'in_progress' ? 'Forfeit Match' : 'Leave Room';
    rematchButton.style.display = room.status === 'finished' && isParticipant && hasJoiner ? 'inline-block' : 'none';
    rematchButton.disabled = !(
      room.status === 'finished'
      && isParticipant
      && hasJoiner
      && rematchRequesterId === null
      && !busy
    );
    redWalls.textContent = String(remaining.red);
    blueWalls.textContent = String(remaining.blue);

    if (document.activeElement !== baseSecondsInput) {
      baseSecondsInput.value = String(room.clockBaseSeconds);
    }
    if (document.activeElement !== incrementSecondsInput) {
      incrementSecondsInput.value = String(room.clockIncrementSeconds);
    }
    const showStartControls = isHost && (room.status === 'open' || room.status === 'awaiting_start');
    startControls.style.display = showStartControls ? 'flex' : 'none';
    const canStartMatch =
      isHost && room.status === 'awaiting_start' && hasJoiner && !startRequestPending && !busy;
    startMatchButton.disabled = !canStartMatch;
    baseSecondsInput.disabled = !showStartControls || busy;
    incrementSecondsInput.disabled = !showStartControls || busy;

    const showJoinerStartPrompt = isJoiner && room.status === 'awaiting_start' && startRequestPending;
    const showHostStartPending = isHost && room.status === 'awaiting_start' && startRequestPending;
    startRequestPanel.style.display = showJoinerStartPrompt || showHostStartPending ? 'flex' : 'none';
    if (showJoinerStartPrompt) {
      startRequestText.textContent = `Start request: ${room.clockBaseSeconds}s base, +${room.clockIncrementSeconds}s/turn`;
      acceptStartButton.style.display = 'inline-block';
      declineStartButton.style.display = 'inline-block';
      acceptStartButton.disabled = busy;
      declineStartButton.disabled = busy;
    } else {
      startRequestText.textContent = `Start request sent: ${room.clockBaseSeconds}s base, +${room.clockIncrementSeconds}s/turn`;
      acceptStartButton.style.display = 'none';
      declineStartButton.style.display = 'none';
    }

    rematchRequestPanel.style.display =
      room.status === 'finished' && (rematchRequestedBySelf || rematchRequestedForSelf) ? 'flex' : 'none';
    if (room.status === 'finished' && rematchRequestedForSelf) {
      rematchRequestText.textContent = `${rematchRequesterName} requested a rematch`;
      acceptRematchButton.style.display = 'inline-block';
      declineRematchButton.style.display = 'inline-block';
      acceptRematchButton.disabled = busy;
      declineRematchButton.disabled = busy;
    } else if (room.status === 'finished' && rematchRequestedBySelf) {
      rematchRequestText.textContent = 'Rematch request sent';
      acceptRematchButton.style.display = 'none';
      declineRematchButton.style.display = 'none';
    } else {
      acceptRematchButton.style.display = 'none';
      declineRematchButton.style.display = 'none';
    }

    let redClockMs = room.redTimeRemainingMs;
    let blueClockMs = room.blueTimeRemainingMs;
    if (room.status === 'in_progress' && room.turnStartedAt instanceof Date) {
      const elapsedMs = Math.max(0, liveNowMs - room.turnStartedAt.getTime());
      if (room.currentTurnColor === 'red') {
        redClockMs = Math.max(0, redClockMs - elapsedMs);
      } else {
        blueClockMs = Math.max(0, blueClockMs - elapsedMs);
      }
    }
    redClock.textContent = `Red: ${formatClockMs(redClockMs)}`;
    blueClock.textContent = `Blue: ${formatClockMs(blueClockMs)}`;

    status.textContent = (() => {
      if (room.status === 'finished') return `Game over - ${room.winnerColor ?? 'unknown'} wins`;
      if (room.status === 'open') return 'Waiting for opponent';
      if (room.status === 'awaiting_start') {
        if (showJoinerStartPrompt) return 'Host requested match start';
        if (showHostStartPending) return 'Waiting for opponent to accept start';
        if (isHost) return 'Set clock and click Start Match';
        return 'Waiting for host to start';
      }
      if (myTurn) return `${myColor === 'red' ? 'Red' : 'Blue'}'s turn`;
      return `${room.currentTurnColor === 'red' ? 'Red' : 'Blue'}'s turn`;
    })();

    for (const node of nodeByKey.values()) {
      node.classList.remove(
        'occupied-red',
        'occupied-blue',
        'win-tile',
        'legal-target',
        'legal-target-hover',
        'wall-placed',
        'wall-red',
        'wall-blue',
        'wall-ghost'
      );
    }

    const redNode = nodeByKey.get(`${positions.red.row * 2}:${positions.red.col * 2}`);
    const blueNode = nodeByKey.get(`${positions.blue.row * 2}:${positions.blue.col * 2}`);
    redNode?.classList.add('occupied-red');
    blueNode?.classList.add('occupied-blue');

    const myGoalRow = myColor === 'red' ? 0 : myColor === 'blue' ? BOARD_SIZE - 1 : null;
    if (myGoalRow !== null) {
      for (let col = 0; col < BOARD_SIZE; col += 1) {
        nodeByKey.get(`${myGoalRow * 2}:${col * 2}`)?.classList.add('win-tile');
      }
    }

    const applyWallNode = (orientation: 'h' | 'v', row: number, col: number, className: string): void => {
      if (orientation === 'h') {
        nodeByKey.get(`${row * 2 + 1}:${col * 2}`)?.classList.add(className);
        nodeByKey.get(`${row * 2 + 1}:${col * 2 + 1}`)?.classList.add(className);
        nodeByKey.get(`${row * 2 + 1}:${col * 2 + 2}`)?.classList.add(className);
        return;
      }
      nodeByKey.get(`${row * 2}:${col * 2 + 1}`)?.classList.add(className);
      nodeByKey.get(`${row * 2 + 1}:${col * 2 + 1}`)?.classList.add(className);
      nodeByKey.get(`${row * 2 + 2}:${col * 2 + 1}`)?.classList.add(className);
    };

    for (const wallKey of placedWalls) {
      const [orientationRaw, anchorRaw] = wallKey.split(':');
      const [rowRaw, colRaw] = (anchorRaw ?? '').split(',');
      const row = Number(rowRaw);
      const col = Number(colRaw);
      const orientation = orientationRaw === 'h' || orientationRaw === 'v' ? orientationRaw : null;
      if (orientation === null || !Number.isFinite(row) || !Number.isFinite(col)) continue;
      applyWallNode(orientation, row, col, 'wall-placed');
      const owner = ownerByWall.get(wallKey);
      if (owner) applyWallNode(orientation, row, col, owner === 'red' ? 'wall-red' : 'wall-blue');
    }

    if (hoverWall && myTurn && room.status === 'in_progress') {
      applyWallNode(hoverWall.orientation, hoverWall.row, hoverWall.col, 'wall-ghost');
      if (myColor) {
        applyWallNode(hoverWall.orientation, hoverWall.row, hoverWall.col, myColor === 'red' ? 'wall-red' : 'wall-blue');
      }
    }

    if (myTurn) {
      for (const move of legalMoves) {
        nodeByKey.get(`${move.row * 2}:${move.col * 2}`)?.classList.add('legal-target');
      }
      if (hoverSquare && legalSet.has(`${hoverSquare.row},${hoverSquare.col}`)) {
        nodeByKey.get(`${hoverSquare.row * 2}:${hoverSquare.col * 2}`)?.classList.add('legal-target-hover');
      }
    }

    renderMoves(moveLog);
    renderParticipants(participants, selfPlayerId, isHost, room.joinerPlayerId);
    renderChat();
  };

  return {
    updateRoom(room: BarricadeRoomSnapshot | null): void {
      currentRoom = room;
      liveNowMs = Date.now();
      if (!room) {
        allMessages = [];
      }
      render();
    },
    updateMessages(messages: BarricadeRoomMessageSnapshot[]): void {
      allMessages = messages;
      renderChat();
    },
    destroy(): void {
      window.clearInterval(clockInterval);
      document.removeEventListener('click', handleDocumentClick);
      document.removeEventListener('keydown', handleDocumentKeydown);
      frame.destroy();
      container.remove();
      playerContextMenu.remove();
    },
  };
}
