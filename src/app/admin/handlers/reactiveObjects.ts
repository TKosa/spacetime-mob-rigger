import type { ReactiveObjectAttemptEvent } from '../../../controller/InputController';
import type { EventHub } from '../../../events/EventHub';
import type { GameState } from '../../../model/gamestate/GameState';
import type { SpaceTimeClient } from '../../../spacetime/SpaceTimeClient';
import type { TileMapRenderer } from '../../../renderer/tilemap/TileMapRenderer';
import { ActionLogger } from '../../../utils/ActionLogger';
import { normalizeMapObjectPlacement } from '../../../maps/mapObjectPlacement';
import { getMapObjectVisualDefinition } from '../../../content/objectVisualRegistry';
import { resolveTileDrawMetrics } from '../../../renderer/tilemap/board';
import { getVisualAssetDefinition } from '../../../visualAssets/catalog';
import type { AdminMapEditController } from '../mapEditController';

interface RegisterAdminReactiveObjectHandlersParams {
  eventHub: EventHub;
  client: SpaceTimeClient;
  gameState: GameState;
  renderer: TileMapRenderer;
  controller: AdminMapEditController;
}

const VISUAL_ASSET_REMOVE_RADIUS_PX = 100;

export function registerAdminReactiveObjectHandlers(params: RegisterAdminReactiveObjectHandlersParams): () => void {
  const { eventHub, client, gameState, renderer, controller } = params;

  const handleReactiveObjectAttempt = (event: ReactiveObjectAttemptEvent): void => {
    const {
      action,
      objectKind,
      assetId,
      metadataJson,
      mapX,
      mapY,
      placementMode,
      tileX,
      tileY,
      offsetX,
      offsetY,
      stretchX,
      stretchY,
      flipHorizontal,
      flipVertical,
      rotationSteps,
      isHidden,
      sortOrder,
      appearance,
      hiddenAppearance,
      screenX,
      screenY,
    } = event;

    if (action === 'remove') {
      ActionLogger.attempt('Remove reactive object', { details: { mapX, mapY, screenX, screenY } });
      if (!Number.isFinite(screenX) || !Number.isFinite(screenY)) {
        return;
      }
      const normalizedFilterAssetId = typeof assetId === 'string' ? assetId.trim() : '';
      const normalizedFilterObjectKind = typeof objectKind === 'string' ? objectKind.trim() : '';
      const objects = [...gameState.getObjects()];
      let target: typeof objects[number] | null = null;
      let bestDistanceSquared = VISUAL_ASSET_REMOVE_RADIUS_PX * VISUAL_ASSET_REMOVE_RADIUS_PX;
      for (const object of objects) {
        if (normalizedFilterAssetId && object.asset !== normalizedFilterAssetId) {
          continue;
        }
        if (normalizedFilterObjectKind && object.objectType !== normalizedFilterObjectKind) {
          continue;
        }
        const anchor = resolveMapObjectScreenAnchor(renderer, object);
        if (!anchor) {
          continue;
        }
        const dx = anchor.x - screenX!;
        const dy = anchor.y - screenY!;
        const distanceSquared = dx * dx + dy * dy;
        if (distanceSquared >= bestDistanceSquared) {
          continue;
        }
        target = object;
        bestDistanceSquared = distanceSquared;
      }
      if (!target) {
        return;
      }
      const mapId = gameState.getCurrentMapId();
      ActionLogger.attempt('Remove reactive object', { details: { mapId, objectId: target.id } });
      void controller.runMutation(async () => {
        await client.admin.removeMapObject(mapId, target.id);
          await controller.refreshCurrentMap({ refreshRenderer: true });
          ActionLogger.success('Remove reactive object');
        })
        .catch((error) => ActionLogger.failure('Remove reactive object', error));
      return;
    }

    if (!objectKind || !assetId) {
      return;
    }
    const normalizedAssetId = assetId.trim();
    if (!normalizedAssetId || !getVisualAssetDefinition(normalizedAssetId)) {
      const error = new Error(`Invalid asset ID "${assetId}".`);
      console.error('[Admin object placement rejected]', {
        objectKind,
        assetId,
        mapId: gameState.getCurrentMapId(),
      });
      ActionLogger.failure('Place reactive object', error, {
        details: {
          mapId: gameState.getCurrentMapId(),
          objectKind,
          assetId,
        },
      });
      return;
    }

    const placement = resolveMapObjectPlacement({
      mapX,
      mapY,
      placementMode,
      tileX,
      tileY,
      offsetX,
      offsetY,
      stretchX,
      stretchY,
      flipHorizontal,
      flipVertical,
      rotationSteps,
    });
    const normalizedSortOrder = Number.isFinite(sortOrder) ? Math.trunc(Number(sortOrder)) : 0;
    ActionLogger.attempt('Place reactive object', {
      details: {
        mapId: gameState.getCurrentMapId(),
        objectKind,
        assetId: normalizedAssetId,
        x: placement.x,
        y: placement.y,
        offsetX: placement.offsetX,
        offsetY: placement.offsetY,
        stretchX: placement.stretchX,
        stretchY: placement.stretchY,
        flipHorizontal: placement.flipHorizontal,
        flipVertical: placement.flipVertical,
        rotationSteps: placement.rotationSteps,
        isHidden: isHidden === true,
        sortOrder: normalizedSortOrder,
      }
    });
    const mapId = gameState.getCurrentMapId();
    void controller.runMutation(async () => {
      await client.admin.addMapObject(
        mapId,
        '',
        objectKind,
        normalizedAssetId,
        placement.x,
        placement.y,
        placement.offsetX,
        placement.offsetY,
        placement.stretchX,
        placement.stretchY,
        placement.flipHorizontal,
        placement.flipVertical,
        placement.rotationSteps,
        'objects',
        isHidden === true,
        metadataJson ?? '{}',
        normalizedSortOrder,
        typeof appearance === 'string' ? appearance : '',
        hiddenAppearance === undefined ? null : hiddenAppearance,
      );
        await controller.refreshCurrentMap({ refreshRenderer: true });
        ActionLogger.success('Place reactive object');
      })
      .catch((error) => ActionLogger.failure('Place reactive object', error));
  };

  eventHub.on('admin:reactiveObjectAttempt', handleReactiveObjectAttempt);
  return () => {
    eventHub.off('admin:reactiveObjectAttempt', handleReactiveObjectAttempt);
  };
}

function resolveMapObjectPlacement(
  input: {
    mapX: number;
    mapY: number;
    placementMode?: 'cursor' | 'tile-anchor';
    tileX?: number;
    tileY?: number;
    offsetX?: number;
    offsetY?: number;
    stretchX?: number;
    stretchY?: number;
    flipHorizontal?: boolean;
    flipVertical?: boolean;
    rotationSteps?: number;
  },
): {
  x: number;
  y: number;
  offsetX: number;
  offsetY: number;
  stretchX: number;
  stretchY: number;
  flipHorizontal: boolean;
  flipVertical: boolean;
  rotationSteps: number;
} {
  const placementTransform = {
    flipHorizontal: Boolean(input.flipHorizontal),
    flipVertical: Boolean(input.flipVertical),
    rotationSteps: Number.isFinite(input.rotationSteps) ? ((input.rotationSteps as number) % 12 + 12) % 12 : 0,
    stretchX: Number.isFinite(input.stretchX) && (input.stretchX as number) > 0
      ? Number(input.stretchX)
      : 1,
    stretchY: Number.isFinite(input.stretchY) && (input.stretchY as number) > 0
      ? Number(input.stretchY)
      : 1,
  };

  if (input.placementMode !== 'tile-anchor' || !Number.isFinite(input.tileX) || !Number.isFinite(input.tileY)) {
    return {
      x: Math.floor(input.mapX),
      y: Math.floor(input.mapY),
      offsetX: 0,
      offsetY: 0,
      ...placementTransform,
    };
  }

  return {
    x: input.tileX!,
    y: input.tileY!,
    offsetX: Number.isFinite(input.offsetX) ? input.offsetX! : 0,
    offsetY: Number.isFinite(input.offsetY) ? input.offsetY! : 0,
    ...placementTransform,
  };
}

function resolveMapObjectScreenAnchor(
  renderer: TileMapRenderer,
  object: { x: number; y: number; offsetX?: number; offsetY?: number },
): { x: number; y: number } | null {
  const visualId = 'asset' in object && typeof object.asset === 'string' && object.asset
    ? object.asset
    : 'id' in object && typeof object.id === 'string'
      ? object.id
      : null;
  if (!visualId || !getMapObjectVisualDefinition(visualId)) {
    return null;
  }
  const grid = renderer.getCurrentGrid();
  const normalized = normalizeMapObjectPlacement(object);
  const tileMetrics = resolveTileDrawMetrics(grid, 1, normalized.x, normalized.y);
  return renderer.mapPositionToScreen(
    tileMetrics.centerX + normalized.offsetX * tileMetrics.spanWidth,
    tileMetrics.centerY + normalized.offsetY * tileMetrics.spanHeight,
  ) ?? null;
}
