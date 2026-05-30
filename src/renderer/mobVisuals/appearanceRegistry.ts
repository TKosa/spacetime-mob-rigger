import { drawProceduralMobType, isProceduralMobType, PROCEDURAL_ENTITY_TYPES } from './procedural_drawers/registry';
import {
  getOrCreateBakedMobProfileSprite,
  getOrCreateBakedMobSpriteSet,
  nearestBakedMobFacingAngle,
} from './BakedMobSpriteRenderer';
import { angelAppearance } from './procedurally_animated_mobs/angelMob';
import { bearAppearance } from './procedurally_animated_mobs/bearMob';
import { caveBatAppearance } from './procedurally_animated_mobs/caveBatMob';
import { cherubAppearance } from './procedurally_animated_mobs/cherubMob';
import { crystalCrabAppearance } from './procedurally_animated_mobs/crystalCrabMob';
import { demonAppearance } from './procedurally_animated_mobs/demonMob';
import { dinoChickAppearance } from './procedurally_animated_mobs/dinoChickMob';
import { dragonAppearance } from './procedurally_animated_mobs/dragonMob';
import { emberLizardAppearance } from './procedurally_animated_mobs/emberLizardMob';
import { childAngelAppearance } from './rigged_mobs/mobs/childAngelMob';
import { goblinAppearance } from './rigged_mobs/mobs/goblinMob';
import { kingSlimeAppearance } from './procedurally_animated_mobs/kingSlimeMob';
import { pigAppearance } from './procedurally_animated_mobs/pigMob';
import { riggedKingSlimeAppearance } from './rigged_mobs/mobs/riggedKingSlimeMob';
import { sasquatchAppearance } from './procedurally_animated_mobs/sasquatchMob';
import { slimeAppearance } from './procedurally_animated_mobs/slimeMob';
import { sporecapAppearance } from './procedurally_animated_mobs/sporecapMob';
import { thornlingAppearance } from './procedurally_animated_mobs/thornlingMob';
import { totemGolemAppearance } from './rigged_mobs/mobs/totemGolemMob';
import { voidWispAppearance } from './procedurally_animated_mobs/voidWispMob';
import { yetiAppearance } from './procedurally_animated_mobs/yetiMob';
import { zombieAppearance } from './procedurally_animated_mobs/zombieMob';
import {
  drawMobAppearanceSheet,
  renderMobIcon,
  type MobAppearanceSheet,
} from './spriteSheets';

/**
 * Unified draw contract for baked-frame appearances.
 * Position is applied by the caller: the frame is drawn so that
 * (pivotX * drawWidth, pivotY * drawHeight) within the sprite lands on the
 * caller-supplied center point.
 */
export interface MobSpriteFrame {
  readonly source: CanvasImageSource;
  readonly drawWidth: number;
  readonly drawHeight: number;
  readonly pivotX: number;
  readonly pivotY: number;
  readonly mirrorX: boolean;
}

export interface MobFrameContext {
  readonly entityType: string;
  readonly rotation: number;
  readonly isMoving: boolean;
  readonly timeSeconds: number;
  readonly tileSize: number;
  readonly color: string;
}

interface MobAppearance {
  readonly continuousIdleAnimation: boolean;
  /** Upper-bound draw size for culling; independent of asset load state or animation. */
  readonly drawScale: number;
  /** If set, this appearance renders from a pre-baked sprite sheet. */
  readonly sheet?: MobAppearanceSheet;
  /** Foot anchor offset below center, as a fraction of draw size (sheet-based only). */
  readonly footAnchorRatio?: number;
  getFrame(ctx: MobFrameContext): MobSpriteFrame | null;
  getIconFrame(entityType: string, size: number): MobSpriteFrame | null;
}

const PROCEDURAL_FACING_ANGLES = [0, 60, 90, 120, 180, 240, 270, 300] as const;
const PROCEDURAL_MOB_DRAW_SCALE = 1.408;
// Legacy procedural sprites are cached once and drawn in-world. Keep the cache
// larger than the current draw size so rendering downscales instead of upscales.
const PROCEDURAL_MOB_CACHE_BASE_SIZE = 128;

const SKELETON_SPRITE_DRAW_SCALE = 1.35;

type ProceduralFacingAngle = (typeof PROCEDURAL_FACING_ANGLES)[number];
type ProceduralSpriteSet = Record<ProceduralFacingAngle, HTMLCanvasElement>;

const proceduralSpriteCache = new Map<string, ProceduralSpriteSet>();

function normalizeRotation(degrees: number): number {
  return ((degrees % 360) + 360) % 360;
}

function shortestAngleDelta(a: number, b: number): number {
  let delta = normalizeRotation(a) - normalizeRotation(b);
  if (delta > 180) delta -= 360;
  if (delta < -180) delta += 360;
  return Math.abs(delta);
}

function nearestAvailableAngle(rotation: number, angles: readonly number[]): number {
  let nearest = angles[0];
  let best = shortestAngleDelta(rotation, nearest);
  for (let i = 1; i < angles.length; i += 1) {
    const candidate = angles[i];
    const distance = shortestAngleDelta(rotation, candidate);
    if (distance < best) {
      best = distance;
      nearest = candidate;
    }
  }
  return nearest;
}

function nearestProceduralFacingAngle(rotation: number): ProceduralFacingAngle {
  return nearestAvailableAngle(rotation, PROCEDURAL_FACING_ANGLES) as ProceduralFacingAngle;
}

function getOrCreateProceduralSpriteSet(entityType: string): ProceduralSpriteSet | null {
  if (!isProceduralMobType(entityType)) return null;
  const existing = proceduralSpriteCache.get(entityType);
  if (existing) return existing;
  if (typeof document === 'undefined') return null;

  const devicePixelRatio =
    typeof window !== 'undefined' && Number.isFinite(window.devicePixelRatio)
      ? Math.max(1, window.devicePixelRatio)
      : 1;
  const cacheScale = Math.max(1, Math.ceil(devicePixelRatio));
  const baseSize = PROCEDURAL_MOB_CACHE_BASE_SIZE * cacheScale;
  const spriteSize = baseSize * 0.9;
  const set = {} as ProceduralSpriteSet;

  for (let i = 0; i < PROCEDURAL_FACING_ANGLES.length; i += 1) {
    const angle = PROCEDURAL_FACING_ANGLES[i];
    const canvas = document.createElement('canvas');
    canvas.width = baseSize;
    canvas.height = baseSize;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    ctx.imageSmoothingEnabled = true;
    drawProceduralMobType(entityType, ctx, baseSize / 2, baseSize / 2, spriteSize, angle);
    set[angle as ProceduralFacingAngle] = canvas;
  }

  proceduralSpriteCache.set(entityType, set);
  return set;
}

function makeCenteredFrame(source: CanvasImageSource, size: number, mirrorX = false): MobSpriteFrame {
  return { source, drawWidth: size, drawHeight: size, pivotX: 0.5, pivotY: 0.5, mirrorX };
}

/**
 * Apply a squash/bob transform around a bottom-ish anchor by reshaping the
 * frame's pivot and draw size.
 */
function applySquash(
  frame: MobSpriteFrame,
  anchorOffsetRatio: number,
  scaleX: number,
  scaleY: number,
  bobOffsetPx: number,
): MobSpriteFrame {
  const originalSize = frame.drawWidth;
  const drawWidth = originalSize * scaleX;
  const drawHeight = originalSize * scaleY;
  const numer = originalSize * (0.5 + anchorOffsetRatio) * scaleY - originalSize * anchorOffsetRatio - bobOffsetPx;
  const pivotY = numer / drawHeight;
  return { ...frame, drawWidth, drawHeight, pivotX: 0.5, pivotY };
}

// ---------- Baked 3D factory ----------

function makeBaked3dAppearance(drawScale: number, iconColor: string): MobAppearance {
  return {
    continuousIdleAnimation: true,
    drawScale,
    getFrame(ctx) {
      if (!ctx.isMoving && ctx.entityType === 'slime') {
        const set = getOrCreateBakedMobSpriteSet(ctx.entityType, ctx.color, undefined, 'idle');
        if (!set) return null;
        const sprite = set[nearestBakedMobFacingAngle(ctx.rotation)];
        const size = ctx.tileSize * drawScale;
        const base = makeCenteredFrame(sprite, size);
        const wobble = Math.sin(ctx.timeSeconds * 2.6);
        const bobOffset = wobble * size * 0.012;
        const scaleX = 1 - wobble * 0.025;
        const scaleY = 1 + wobble * 0.045;
        return applySquash(base, 0.5, scaleX, scaleY, bobOffset);
      }
      const pose = ctx.isMoving ? 'jumping' : 'idle';
      const set = getOrCreateBakedMobSpriteSet(ctx.entityType, ctx.color, undefined, pose);
      if (!set) return null;
      const sprite = set[nearestBakedMobFacingAngle(ctx.rotation)];
      return makeCenteredFrame(sprite, ctx.tileSize * drawScale);
    },
    getIconFrame(entityType, size) {
      const profile = getOrCreateBakedMobProfileSprite(entityType, iconColor);
      if (!profile) return null;
      return makeCenteredFrame(profile, size);
    },
  };
}

// ---------- Procedural factory ----------

function makeProceduralAppearance(): MobAppearance {
  return {
    continuousIdleAnimation: false,
    drawScale: PROCEDURAL_MOB_DRAW_SCALE,
    getFrame(ctx) {
      const set = getOrCreateProceduralSpriteSet(ctx.entityType);
      if (!set) return null;
      const sprite = set[nearestProceduralFacingAngle(ctx.rotation)];
      return makeCenteredFrame(sprite, ctx.tileSize * PROCEDURAL_MOB_DRAW_SCALE);
    },
    getIconFrame(entityType, size) {
      const set = getOrCreateProceduralSpriteSet(entityType);
      if (!set) return null;
      return makeCenteredFrame(set[0], size);
    },
  };
}

// ---------- Sprite-sheet factory ----------

function makeSheetAppearance(sheet: MobAppearanceSheet): MobAppearance {
  return {
    continuousIdleAnimation: true,
    drawScale: sheet.drawScale,
    footAnchorRatio: sheet.footAnchorRatio,
    sheet,
    getFrame: () => null,
    getIconFrame(_entityType, size) {
      const canvas = renderMobIcon(sheet, size);
      if (!canvas) return null;
      return makeCenteredFrame(canvas, size, false);
    },
  };
}

// ---------- Registry ----------

function resolveAppearance(entityType: string): MobAppearance | null {
  const normalized = entityType.trim().toLowerCase().replace(/[\s-]+/g, '_');

  if (normalized === 'zombie') return makeSheetAppearance(zombieAppearance);
  if (normalized === 'slime') return makeSheetAppearance(slimeAppearance);
  if (normalized === 'king_slime') return makeSheetAppearance(kingSlimeAppearance);
  if (normalized === 'rigged_king_slime') return makeSheetAppearance(riggedKingSlimeAppearance);
  if (normalized === 'sporecap') return makeSheetAppearance(sporecapAppearance);
  if (normalized === 'ember_lizard') return makeSheetAppearance(emberLizardAppearance);
  if (normalized === 'crystal_crab') return makeSheetAppearance(crystalCrabAppearance);
  if (normalized === 'void_wisp') return makeSheetAppearance(voidWispAppearance);
  if (normalized === 'thornling') return makeSheetAppearance(thornlingAppearance);
  if (normalized === 'cave_bat') return makeSheetAppearance(caveBatAppearance);
  if (normalized === 'pig') return makeSheetAppearance(pigAppearance);
  if (normalized === 'dino_chick') return makeSheetAppearance(dinoChickAppearance);
  if (normalized === 'cherub') return makeSheetAppearance(cherubAppearance);
  if (normalized === 'angel') return makeSheetAppearance(angelAppearance);
  if (normalized === 'child_angel') return makeSheetAppearance(childAngelAppearance);
  if (normalized === 'bear') return makeSheetAppearance(bearAppearance);
  if (normalized === 'sasquatch') return makeSheetAppearance(sasquatchAppearance);
  if (normalized === 'yeti') return makeSheetAppearance(yetiAppearance);
  if (normalized === 'dragon') return makeSheetAppearance(dragonAppearance);
  if (normalized === 'goblin') return makeSheetAppearance(goblinAppearance);
  if (normalized === 'demon') return makeSheetAppearance(demonAppearance);
  if (normalized === 'demon2') return makeSheetAppearance(demonAppearance);
  if (normalized === 'totem_golem') return makeSheetAppearance(totemGolemAppearance);

  if (isProceduralMobType(normalized)) {
    return makeProceduralAppearance();
  }
  if (normalized === 'skeleton_3d_prebaked') return makeBaked3dAppearance(SKELETON_SPRITE_DRAW_SCALE, '#f8fafc');
  if (normalized === 'skeleton_3d_runtimebaked') {
    return makeBaked3dAppearance(SKELETON_SPRITE_DRAW_SCALE, '#f8fafc');
  }
  if (normalized === '3d_yeti') {
    return makeBaked3dAppearance(1.38, '#f1f5f9');
  }
  return null;
}

// ---------- Public API ----------

export function getMobSpriteFrame(ctx: MobFrameContext): MobSpriteFrame | null {
  const appearance = resolveAppearance(ctx.entityType);
  if (!appearance) return null;
  return appearance.getFrame(ctx);
}

export function getMobIconFrame(entityType: string, size: number): MobSpriteFrame | null {
  const normalized = entityType.toLowerCase();
  const appearance = resolveAppearance(normalized);
  if (!appearance) return null;
  return appearance.getIconFrame(normalized, size);
}

/** Max draw size in px (tileSize * drawScale); null if entity type not recognized. */
export function getMobMaxDrawSize(entityType: string, tileSize: number): number | null {
  const appearance = resolveAppearance(entityType);
  if (!appearance) return null;
  const ANIM_SCALE_MARGIN = 1.2;
  const overscan = appearance.sheet?.config.overscan ?? 1;
  return tileSize * appearance.drawScale * Math.max(ANIM_SCALE_MARGIN, overscan);
}

export function mobAppearanceNeedsContinuousIdleAnimation(entityType: string): boolean {
  const appearance = resolveAppearance(entityType);
  return appearance?.continuousIdleAnimation === true;
}

/**
 * Draws a sprite-sheet-based mob onto ctx and returns true.
 * Returns false if the entity uses frame-based (SVG/3D) rendering instead.
 */
export function drawMobAppearanceDirect(
  ctx: CanvasRenderingContext2D,
  frameCtx: MobFrameContext,
  centerX: number,
  centerY: number,
  alpha: number,
  _instanceKey?: string,
  alignToTileCenter = false,
): boolean {
  const appearance = resolveAppearance(frameCtx.entityType.toLowerCase());
  if (!appearance?.sheet) return false;
  const size = frameCtx.tileSize * appearance.drawScale;
  const anchoredCenterY = alignToTileCenter
    ? centerY - size * (appearance.footAnchorRatio ?? 0)
    : centerY;
  return drawMobAppearanceSheet(
    ctx,
    appearance.sheet,
    centerX,
    anchoredCenterY,
    size,
    frameCtx.rotation,
    frameCtx.isMoving,
    frameCtx.timeSeconds,
    alpha,
  );
}

export function getMobDirectAppearanceAnchorYOffset(
  entityType: string,
  tileSize: number,
  alignToTileCenter: boolean,
): number {
  if (!alignToTileCenter) return 0;
  const appearance = resolveAppearance(entityType.toLowerCase());
  if (!appearance?.sheet) return 0;
  const size = tileSize * appearance.drawScale;
  return size * (appearance.footAnchorRatio ?? 0);
}

export function getMobHoverHitboxProfile(
  entityType: string,
): { widthScale: number; heightScale: number; offsetYScale: number } | null {
  const appearance = resolveAppearance(entityType.toLowerCase());
  if (!appearance?.sheet) return null;
  return appearance.sheet.config.hoverHitbox ?? null;
}

function prewarmProceduralMobSpriteCache(): void {
  if (typeof document === 'undefined') return;
  for (const entityType of PROCEDURAL_ENTITY_TYPES) {
    getOrCreateProceduralSpriteSet(entityType);
  }
}

// Kept for potential external callers; harmless no-ops if unused.
void prewarmProceduralMobSpriteCache;
