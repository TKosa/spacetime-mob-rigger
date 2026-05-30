import type { VisualObjectAttemptEvent, VisualObjectSortOrderAttemptEvent } from '../../../controller/InputController';
import type { EventHub } from '../../../events/EventHub';
import type { GameState } from '../../../model/gamestate/GameState';
import type { VisualObjectPlacement } from '../../../model/gamestate/types';
import type { TileMapRenderer } from '../../../renderer/tilemap/TileMapRenderer';
import { resolveTileDrawMetrics } from '../../../renderer/tilemap/board';
import { getMapObjectVisualDefinition } from '../../../content/objectVisualRegistry';
import { getVisualAssetDefinition } from '../../../visualAssets/catalog';
import { normalizeMapObjectPlacement } from '../../../maps/mapObjectPlacement';
import type { SpaceTimeClient } from '../../../spacetime/SpaceTimeClient';
import { ActionLogger } from '../../../utils/ActionLogger';
import type { AdminMapEditController } from '../mapEditController';

interface RegisterAdminVisualObjectHandlersParams {
  eventHub: EventHub;
  client: SpaceTimeClient;
  gameState: GameState;
  renderer: TileMapRenderer;
  controller: AdminMapEditController;
}

const VISUAL_OBJECT_REMOVE_RADIUS_PX = 100;

export function registerAdminVisualObjectHandlers(params: RegisterAdminVisualObjectHandlersParams): () => void {
  const { eventHub, client, gameState, renderer, controller } = params;

  const handleVisualObjectAttempt = (event: VisualObjectAttemptEvent): void => {
    if (event.action === 'remove') {
      const target = findNearestVisualObject(gameState.getMap().visualObjects ?? [], renderer, event);
      if (!target) {
        return;
      }
      const mapId = gameState.getCurrentMapId();
      ActionLogger.attempt('Remove visual object', { details: { mapId, visualObjectId: target.id } });
      void controller.runMutation(async () => {
        await client.admin.removeVisualObject(mapId, target.id);
        await controller.refreshCurrentMap({ refreshRenderer: true });
        ActionLogger.success('Remove visual object');
      }).catch((error) => ActionLogger.failure('Remove visual object', error));
      return;
    }

    const assetId = typeof event.assetId === 'string' ? event.assetId.trim() : '';
    if (!assetId || !getVisualAssetDefinition(assetId)) {
      ActionLogger.failure('Place visual object', new Error(`Invalid visualObject asset ID "${event.assetId ?? ''}".`));
      return;
    }

    const placement = resolveVisualObjectPlacement(event);
    const mapId = gameState.getCurrentMapId();
    const visualObjectId = createVisualObjectId(assetId);
    ActionLogger.attempt('Place visual object', {
      details: {
        mapId,
        visualObjectId,
        assetId,
        x: placement.x,
        y: placement.y,
      },
    });
    void controller.runMutation(async () => {
      await client.admin.addVisualObject(
        mapId,
        visualObjectId,
        assetId,
        placement.x,
        placement.y,
        placement.offsetX,
        placement.offsetY,
        placement.stretchX,
        placement.stretchY,
        placement.flipHorizontal,
        placement.flipVertical,
        placement.rotationSteps,
        typeof event.layer === 'string' ? event.layer : 'visualObjects',
        Number.isFinite(event.sortOrder) ? Math.trunc(Number(event.sortOrder)) : 0,
      );
      await controller.refreshCurrentMap({ refreshRenderer: true });
      ActionLogger.success('Place visual object');
    }).catch((error) => ActionLogger.failure('Place visual object', error));
  };

  const handleVisualObjectSortOrderAttempt = (event: VisualObjectSortOrderAttemptEvent): void => {
    const target = findVisualObjectOnTile(gameState.getMap().visualObjects ?? [], event);
    if (!target) {
      return;
    }
    const mapId = gameState.getCurrentMapId();
    const nextSortOrder = (Number.isFinite(target.sortOrder) ? Math.trunc(Number(target.sortOrder)) : 0) + event.delta;
    ActionLogger.attempt('Update visual object depth', {
      details: {
        mapId,
        visualObjectId: target.id,
        assetId: target.assetId,
        x: target.x,
        y: target.y,
        sortOrder: nextSortOrder,
      },
    });
    void controller.runMutation(async () => {
      await client.admin.updateVisualObject(
        mapId,
        target.id,
        target.assetId,
        target.x,
        target.y,
        target.offsetX ?? 0,
        target.offsetY ?? 0,
        target.stretchX ?? 1,
        target.stretchY ?? 1,
        target.flipHorizontal === true,
        target.flipVertical === true,
        target.rotationSteps ?? 0,
        target.layer ?? 'visualObjects',
        nextSortOrder,
      );
      await controller.refreshCurrentMap({ refreshRenderer: true });
      ActionLogger.success('Update visual object depth');
    }).catch((error) => ActionLogger.failure('Update visual object depth', error));
  };

  eventHub.on('admin:visualObjectAttempt', handleVisualObjectAttempt);
  eventHub.on('admin:visualObjectSortOrderAttempt', handleVisualObjectSortOrderAttempt);
  return () => {
    eventHub.off('admin:visualObjectAttempt', handleVisualObjectAttempt);
    eventHub.off('admin:visualObjectSortOrderAttempt', handleVisualObjectSortOrderAttempt);
  };
}

function createVisualObjectId(assetId: string): string {
  const safeAsset = assetId.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'visualObject';
  return `visualObject-${safeAsset}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

function resolveVisualObjectPlacement(input: VisualObjectAttemptEvent): {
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
  const transform = {
    offsetX: Number.isFinite(input.offsetX) ? Number(input.offsetX) : 0,
    offsetY: Number.isFinite(input.offsetY) ? Number(input.offsetY) : 0,
    stretchX: Number.isFinite(input.stretchX) && Number(input.stretchX) > 0 ? Number(input.stretchX) : 1,
    stretchY: Number.isFinite(input.stretchY) && Number(input.stretchY) > 0 ? Number(input.stretchY) : 1,
    flipHorizontal: input.flipHorizontal === true,
    flipVertical: input.flipVertical === true,
    rotationSteps: Number.isFinite(input.rotationSteps) ? ((Math.trunc(Number(input.rotationSteps)) % 12) + 12) % 12 : 0,
  };
  if (input.placementMode === 'tile-anchor' && Number.isFinite(input.tileX) && Number.isFinite(input.tileY)) {
    return {
      x: Math.trunc(Number(input.tileX)),
      y: Math.trunc(Number(input.tileY)),
      ...transform,
    };
  }
  return {
    x: Math.floor(input.mapX),
    y: Math.floor(input.mapY),
    ...transform,
  };
}

function findNearestVisualObject(
  visualObjects: readonly VisualObjectPlacement[],
  renderer: TileMapRenderer,
  event: VisualObjectAttemptEvent,
): VisualObjectPlacement | null {
  if (!Number.isFinite(event.screenX) || !Number.isFinite(event.screenY)) {
    return null;
  }
  const filterAssetId = typeof event.assetId === 'string' ? event.assetId.trim() : '';
  let target: VisualObjectPlacement | null = null;
  let bestDistanceSquared = VISUAL_OBJECT_REMOVE_RADIUS_PX * VISUAL_OBJECT_REMOVE_RADIUS_PX;
  for (const visualObject of visualObjects) {
    if (filterAssetId && visualObject.assetId !== filterAssetId) {
      continue;
    }
    const anchor = resolveVisualObjectScreenAnchor(renderer, visualObject);
    if (!anchor) {
      continue;
    }
    const dx = anchor.x - event.screenX!;
    const dy = anchor.y - event.screenY!;
    const distanceSquared = dx * dx + dy * dy;
    if (distanceSquared >= bestDistanceSquared) {
      continue;
    }
    target = visualObject;
    bestDistanceSquared = distanceSquared;
  }
  return target;
}

function findVisualObjectOnTile(
  visualObjects: readonly VisualObjectPlacement[],
  event: VisualObjectSortOrderAttemptEvent,
): VisualObjectPlacement | null {
  const assetId = event.assetId.trim();
  let target: VisualObjectPlacement | null = null;
  for (const visualObject of visualObjects) {
    if (
      visualObject.assetId !== assetId
      || visualObject.x !== event.x
      || visualObject.y !== event.y
    ) {
      continue;
    }
    if (!target) {
      target = visualObject;
      continue;
    }
    const targetSortOrder = Number.isFinite(target.sortOrder) ? Number(target.sortOrder) : 0;
    const candidateSortOrder = Number.isFinite(visualObject.sortOrder) ? Number(visualObject.sortOrder) : 0;
    if (candidateSortOrder > targetSortOrder || (
      candidateSortOrder === targetSortOrder && visualObject.id.localeCompare(target.id) > 0
    )) {
      target = visualObject;
    }
  }
  return target;
}

function resolveVisualObjectScreenAnchor(
  renderer: TileMapRenderer,
  visualObject: VisualObjectPlacement,
): { x: number; y: number } | null {
  if (!getMapObjectVisualDefinition(visualObject.assetId)) {
    return null;
  }
  const grid = renderer.getCurrentGrid();
  const normalized = normalizeMapObjectPlacement(visualObject);
  const tileMetrics = resolveTileDrawMetrics(grid, 1, normalized.x, normalized.y);
  return renderer.mapPositionToScreen(
    tileMetrics.centerX + normalized.offsetX * tileMetrics.spanWidth,
    tileMetrics.centerY + normalized.offsetY * tileMetrics.spanHeight,
  ) ?? null;
}
