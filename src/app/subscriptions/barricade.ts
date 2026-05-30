import { showSpeechBubble } from '../../chat/speechBubbles';
import type { EventHub } from '../../events/EventHub';
import type { GameState } from '../../model/gamestate/GameState';
import type { SpaceTimeClient } from '../../spacetime/SpaceTimeClient';
import type {
  BarricadeRoomMessageSnapshot,
  BarricadeRoomSnapshot,
} from '../../spacetime/modules/BarricadeModule';
import { LOCAL_MESSAGE_EVENT } from '../../ui/ChatBox';
import { createBarricadeWindow, type BarricadeWindowHandle } from '../../ui/BarricadeWindow';

interface BarricadeControllerParams {
  client: SpaceTimeClient;
  gameState: GameState;
  eventHub: EventHub;
}

export interface BarricadeController {
  start(): Promise<void>;
  stop(): void;
  joinRoomByHostEntityId(hostEntityId: string, hostPlayerId?: string): Promise<void>;
}

const BARRICADE_OPEN_BUBBLE_TEXT = 'Barricade room open - right-click to join';

export function createBarricadeController(params: BarricadeControllerParams): BarricadeController {
  const { client, gameState, eventHub } = params;
  let roomSubscription: { unsubscribe: () => void } | null = null;
  let messageSubscription: { unsubscribe: () => void } | null = null;
  let rooms: BarricadeRoomSnapshot[] = [];
  let messages: BarricadeRoomMessageSnapshot[] = [];
  let bubbleTimer: number | null = null;
  const windowHandle: BarricadeWindowHandle = createBarricadeWindow({
    getSelfPlayerId: () => gameState.getSelfPlayerId(),
    onMovePawn: (roomId, row, col) => client.barricade.movePawn(roomId, row, col),
    onPlaceWall: (roomId, orientation, row, col) =>
      client.barricade.placeWall(roomId, orientation, row, col),
    onRequestMatchStart: (roomId, baseSeconds, incrementSeconds) =>
      client.barricade.requestMatchStart(roomId, baseSeconds, incrementSeconds),
    onRespondToMatchStartRequest: (roomId, accept) =>
      client.barricade.respondToMatchStartRequest(roomId, accept),
    onRequestRematch: (roomId) => client.barricade.requestRematch(roomId),
    onRespondToRematchRequest: (roomId, accept) =>
      client.barricade.respondToRematchRequest(roomId, accept),
    onKickParticipant: (roomId, playerId) => client.barricade.kickParticipant(roomId, playerId),
    onCloseRoom: (roomId) => client.barricade.closeRoom(roomId),
    onForfeitRoom: (roomId) => client.barricade.forfeitRoom(roomId),
    onSendMessage: (roomId, message) => client.barricade.sendRoomMessage(roomId, message),
    onMessage: (message) => eventHub.emit(LOCAL_MESSAGE_EVENT, message),
  });

  const activeRoomForSelf = (): BarricadeRoomSnapshot | null => {
    const selfPlayerId = gameState.getSelfPlayerId();
    if (!selfPlayerId) return null;
    return (
      rooms.find(
        (room) =>
          (room.status === 'awaiting_start'
            || room.status === 'in_progress'
            || room.status === 'finished')
          && (room.hostPlayerId === selfPlayerId || room.joinerPlayerId === selfPlayerId)
      )
      ?? rooms.find((room) => room.status === 'open' && room.hostPlayerId === selfPlayerId)
      ?? null
    );
  };

  const refreshBubbles = (): void => {
    const selfPlayerId = gameState.getSelfPlayerId();
    if (!selfPlayerId) return;
    for (const room of rooms) {
      if (room.status !== 'open') continue;
      if (room.hostPlayerId === selfPlayerId) continue;
      showSpeechBubble(room.hostEntityId, BARRICADE_OPEN_BUBBLE_TEXT);
    }
  };

  const refreshUi = (): void => {
    gameState.setOpenBarricadeHostPlayerIds(
      rooms
        .filter((room) => room.status === 'open')
        .map((room) => room.hostPlayerId)
    );
    windowHandle.updateRoom(activeRoomForSelf());
    windowHandle.updateMessages(messages);
    refreshBubbles();
  };

  return {
    async start(): Promise<void> {
      if (roomSubscription || messageSubscription) return;
      roomSubscription = await client.barricade.subscribeToVisibleRooms((nextRooms) => {
        rooms = nextRooms;
        refreshUi();
      });
      messageSubscription = await client.barricade.subscribeToVisibleRoomMessages((nextMessages) => {
        messages = nextMessages;
        refreshUi();
      });
      bubbleTimer = window.setInterval(() => {
        refreshBubbles();
      }, 1200);
    },
    stop(): void {
      roomSubscription?.unsubscribe();
      messageSubscription?.unsubscribe();
      roomSubscription = null;
      messageSubscription = null;
      rooms = [];
      messages = [];
      gameState.setOpenBarricadeHostPlayerIds([]);
      if (bubbleTimer !== null) {
        window.clearInterval(bubbleTimer);
        bubbleTimer = null;
      }
      windowHandle.updateRoom(null);
      windowHandle.destroy();
    },
    async joinRoomByHostEntityId(hostEntityId: string, hostPlayerId?: string): Promise<void> {
      const hostEntity = hostEntityId.trim();
      const hostPlayer = hostPlayerId?.trim() ?? '';
      if (!hostEntity && !hostPlayer) return;
      const matchingRoom = rooms.find(
        (room) =>
          room.status === 'open'
          && (
            (hostEntity.length > 0 && room.hostEntityId === hostEntity)
            || (hostPlayer.length > 0 && room.hostPlayerId === hostPlayer)
          )
      );
      const reducerHostEntity = matchingRoom?.hostEntityId ?? hostEntity;
      if (!reducerHostEntity) {
        eventHub.emit(LOCAL_MESSAGE_EVENT, 'No open Barricade room found for that player');
        return;
      }
      try {
        await client.barricade.joinRoomByHostEntity(reducerHostEntity);
      } catch (error) {
        const message =
          error instanceof Error ? error.message : 'Failed to join Barricade room';
        eventHub.emit(LOCAL_MESSAGE_EVENT, message);
      }
    },
  };
}
