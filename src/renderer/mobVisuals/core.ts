import { drawActorSprite } from '../ActorSprite';
import { ACTOR_CACHE_DRAW_SCALE } from '../ActorSpriteCache';
import {
  drawMobAppearanceDirect,
  getMobDirectAppearanceAnchorYOffset,
  getMobHoverHitboxProfile,
  getMobIconFrame,
  getMobMaxDrawSize,
  getMobSpriteFrame,
  type MobSpriteFrame,
} from './appearanceRegistry';

const lastMobFrameByCacheKey = new Map<string, MobSpriteFrame>();
const DEFAULT_MOB_HITBOX_SCALE = 0.72;

function drawFrame(
  ctx: CanvasRenderingContext2D,
  frame: MobSpriteFrame,
  centerX: number,
  centerY: number,
  alpha: number,
): void {
  const left = centerX - frame.drawWidth * frame.pivotX;
  const top = centerY - frame.drawHeight * frame.pivotY;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.imageSmoothingEnabled = true;
  if (frame.mirrorX) {
    ctx.translate(centerX, 0);
    ctx.scale(-1, 1);
    const mirroredX = -frame.drawWidth * (1 - frame.pivotX);
    ctx.drawImage(frame.source, mirroredX, top, frame.drawWidth, frame.drawHeight);
  } else {
    ctx.drawImage(frame.source, left, top, frame.drawWidth, frame.drawHeight);
  }
  ctx.restore();
}

export function drawMobVisual(
  ctx: CanvasRenderingContext2D,
  options: {
    cacheKey?: string;
    entityType: string;
    centerX: number;
    centerY: number;
    size: number;
    rotation: number;
    color: string;
    alpha?: number;
    isMoving?: boolean;
    alignToTileCenter?: boolean;
  },
): void {
  const alpha = options.alpha ?? 1;
  const timeSeconds = (performance.now?.() ?? Date.now()) / 1000;
  const frameCtx = {
    entityType: options.entityType,
    rotation: options.rotation,
    isMoving: options.isMoving === true,
    timeSeconds,
    tileSize: options.size,
    color: options.color,
  };

  if (
    drawMobAppearanceDirect(
      ctx,
      frameCtx,
      options.centerX,
      options.centerY,
      alpha,
      options.cacheKey,
      options.alignToTileCenter === true,
    )
  ) {
    return;
  }

  const frame = getMobSpriteFrame(frameCtx);

  if (frame) {
    if (options.cacheKey) {
      lastMobFrameByCacheKey.set(options.cacheKey, frame);
    }
    drawFrame(ctx, frame, options.centerX, options.centerY, alpha);
    return;
  }

  if (options.cacheKey) {
    const cached = lastMobFrameByCacheKey.get(options.cacheKey);
    if (cached) {
      drawFrame(ctx, cached, options.centerX, options.centerY, alpha);
      return;
    }
  }

  drawActorSprite(ctx, {
    centerX: options.centerX,
    centerY: options.centerY,
    size: options.size,
    rotation: options.rotation,
    color: options.color,
    alpha,
  });
}

export function createMobIconElement(entityType: string): HTMLElement | null {
  const renderSize = 64;
  const frame = getMobIconFrame(entityType, renderSize);
  if (!frame) return null;
  const canvas = document.createElement('canvas');
  canvas.width = renderSize;
  canvas.height = renderSize;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(frame.source, 0, 0, renderSize, renderSize);

  const image = document.createElement('img');
  image.src = canvas.toDataURL('image/png');
  image.alt = '';
  image.decoding = 'async';
  image.loading = 'lazy';
  image.draggable = false;
  return image;
}

export function getMobVisualDrawSize(entityType: string | undefined, size: number): number {
  if (!entityType) return size * ACTOR_CACHE_DRAW_SCALE;
  const max = getMobMaxDrawSize(entityType, size);
  if (max === null) return size * ACTOR_CACHE_DRAW_SCALE;
  return max;
}

export function getMobVisualHitbox(
  entityType: string | undefined,
  size: number,
): { width: number; height: number; offsetY: number } {
  const drawSize = getMobVisualDrawSize(entityType, size);
  if (!entityType) {
    const side = drawSize * DEFAULT_MOB_HITBOX_SCALE;
    return { width: side, height: side, offsetY: 0 };
  }
  const profile = getMobHoverHitboxProfile(entityType)
    ?? { widthScale: DEFAULT_MOB_HITBOX_SCALE, heightScale: DEFAULT_MOB_HITBOX_SCALE, offsetYScale: 0 };
  return {
    width: drawSize * profile.widthScale,
    height: drawSize * profile.heightScale,
    offsetY: drawSize * profile.offsetYScale,
  };
}

export function getMobVisualAnchorYOffset(
  entityType: string | undefined,
  size: number,
  alignToTileCenter: boolean,
): number {
  if (!entityType) return 0;
  return getMobDirectAppearanceAnchorYOffset(entityType, size, alignToTileCenter);
}
