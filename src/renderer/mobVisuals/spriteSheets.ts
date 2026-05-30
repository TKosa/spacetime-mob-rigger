/**
 * Pre-baked sprite sheet engine for procedurally-rendered mobs.
 *
 * Each mob declares a pure renderFrame(size, facing, action, phase) function.
 * At first use, we bake N frames per (action, facing) into offscreen canvases
 * and keep them forever. Runtime draw is a single drawImage from the sheet.
 */

export const SHEET_FACINGS = ['north', 'east', 'south'] as const;
export type SheetFacing = (typeof SHEET_FACINGS)[number];
export type SheetAction = 'idle' | 'moving';

export interface RenderFrameParams {
  readonly ctx: CanvasRenderingContext2D;
  /** Nominal sprite size in logical px. Render coords are SVG-space with s = size/100. */
  readonly size: number;
  readonly facing: SheetFacing;
  readonly action: SheetAction;
  /** Position within the animation cycle, [0, 1). */
  readonly phase: number;
}

export type RenderFrame = (p: RenderFrameParams) => void;

export interface MobSpriteSheetConfig {
  readonly drawScale: number;
  readonly footAnchorRatio: number;
  /** Optional hover collider tuning, relative to final draw size. */
  readonly hoverHitbox?: {
    readonly widthScale: number;
    readonly heightScale: number;
    readonly offsetYScale: number;
  };
  /** Wall-clock duration of one animation loop. Defaults to DEFAULT_CYCLE_SECONDS (one tick). */
  readonly cycleSeconds?: number;
  /** Defaults to DEFAULT_FPS × cycleSeconds. */
  readonly frameCount?: number;
  /** Baking size (logical px). The sheet scales to target size at draw time. */
  readonly bakeSize?: number;
  /** Draw-bound padding multiplier for silhouette extents (wings, horns). */
  readonly overscan?: number;
  readonly render: RenderFrame;
}

const DEFAULT_FPS = 8;
const DEFAULT_CYCLE_SECONDS = 1.0;
// Keep the cached source at or above normal in-world draw sizes. Baking too
// small and upscaling later makes procedural/vector-like mobs look blurry.
const DEFAULT_BAKE_SIZE = 128;
const DEFAULT_OVERSCAN = 1.0;

let cacheAnimationFramesEnabled = false;

export function setCacheAnimationFrames(enabled: boolean): void {
  cacheAnimationFramesEnabled = enabled;
}

interface BakedSheet {
  readonly frames: Record<SheetAction, Record<SheetFacing, HTMLCanvasElement[]>>;
  readonly frameCount: number;
  readonly cycleSeconds: number;
  readonly bakeSize: number;
  readonly overscan: number;
}

export interface MobAppearanceSheet {
  readonly drawScale: number;
  readonly footAnchorRatio: number;
  readonly render: RenderFrame;
  readonly config: MobSpriteSheetConfig;
  /** Lazily baked; call `getBakedSheet(appearance)` to materialize. */
  bakedSheet?: BakedSheet;
}

export function defineMobSpriteSheet(config: MobSpriteSheetConfig): MobAppearanceSheet {
  return {
    drawScale: config.drawScale,
    footAnchorRatio: config.footAnchorRatio,
    render: config.render,
    config,
  };
}

function bakeSheet(config: MobSpriteSheetConfig): BakedSheet | null {
  if (typeof document === 'undefined') return null;
  const cycleSeconds = config.cycleSeconds ?? DEFAULT_CYCLE_SECONDS;
  const frameCount = config.frameCount ?? Math.max(1, Math.round(cycleSeconds * DEFAULT_FPS));
  const bakeSize = config.bakeSize ?? DEFAULT_BAKE_SIZE;
  const overscan = config.overscan ?? DEFAULT_OVERSCAN;
  const dpr =
    typeof window !== 'undefined' && Number.isFinite(window.devicePixelRatio)
      ? Math.max(1, Math.ceil(window.devicePixelRatio))
      : 1;
  const canvasPx = Math.ceil(bakeSize * overscan * dpr);

  const make = (): Record<SheetFacing, HTMLCanvasElement[]> => {
    const perFacing = {} as Record<SheetFacing, HTMLCanvasElement[]>;
    for (const facing of SHEET_FACINGS) perFacing[facing] = [];
    return perFacing;
  };

  const frames: Record<SheetAction, Record<SheetFacing, HTMLCanvasElement[]>> = {
    idle: make(),
    moving: make(),
  };

  const actions: readonly SheetAction[] = ['idle', 'moving'];
  for (const action of actions) {
    for (const facing of SHEET_FACINGS) {
      for (let i = 0; i < frameCount; i += 1) {
        const canvas = document.createElement('canvas');
        canvas.width = canvasPx;
        canvas.height = canvasPx;
        const ctx = canvas.getContext('2d');
        if (!ctx) continue;
        ctx.imageSmoothingEnabled = true;
        // Render into SVG-style space: origin at canvas center, sprite scales by s=size/100.
        ctx.translate(canvasPx / 2, canvasPx / 2);
        ctx.scale(dpr, dpr);
        config.render({
          ctx,
          size: bakeSize,
          facing,
          action,
          phase: i / frameCount,
        });
        frames[action][facing].push(canvas);
      }
    }
  }

  return { frames, frameCount, cycleSeconds, bakeSize, overscan };
}

export function getBakedSheet(appearance: MobAppearanceSheet): BakedSheet | null {
  if (appearance.bakedSheet) return appearance.bakedSheet;
  const baked = bakeSheet(appearance.config);
  if (baked) appearance.bakedSheet = baked;
  return baked;
}

function rotationToFacing(rotation: number): { facing: SheetFacing; mirrorX: boolean } {
  const n = ((rotation % 360) + 360) % 360;
  if (n >= 315 || n < 45) return { facing: 'north', mirrorX: false };
  if (n >= 45 && n < 135) return { facing: 'east', mirrorX: false };
  if (n >= 135 && n < 225) return { facing: 'south', mirrorX: false };
  return { facing: 'east', mirrorX: true }; // west → mirrored east
}

export function drawMobAppearanceSheet(
  ctx: CanvasRenderingContext2D,
  appearance: MobAppearanceSheet,
  centerX: number,
  centerY: number,
  size: number,
  rotation: number,
  isMoving: boolean,
  timeSeconds: number,
  alpha: number,
): boolean {
  const { facing, mirrorX } = rotationToFacing(rotation);
  const action: SheetAction = isMoving ? 'moving' : 'idle';

  if (!cacheAnimationFramesEnabled) {
    const cycleSeconds = appearance.config.cycleSeconds ?? DEFAULT_CYCLE_SECONDS;
    // Uncached path should be fully procedural/continuous in time.
    // Do not wrap phase, so non-integer channel multipliers remain smooth.
    const phase = timeSeconds / cycleSeconds;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.imageSmoothingEnabled = true;
    ctx.translate(centerX, centerY);
    if (mirrorX) ctx.scale(-1, 1);
    appearance.config.render({ ctx, size, facing, action, phase });
    ctx.restore();
    return true;
  }

  const sheet = getBakedSheet(appearance);
  if (!sheet) return false;
  const phase = (timeSeconds / sheet.cycleSeconds) % 1;
  const frameIdx = Math.floor(phase * sheet.frameCount) % sheet.frameCount;
  const canvas = sheet.frames[action][facing][frameIdx];
  if (!canvas) return false;

  const logicalW = sheet.bakeSize * sheet.overscan;
  const scale = size / sheet.bakeSize;
  const drawW = logicalW * scale;
  const drawH = drawW;

  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.imageSmoothingEnabled = true;
  if (mirrorX) {
    ctx.translate(centerX, centerY);
    ctx.scale(-1, 1);
    ctx.drawImage(canvas, -drawW / 2, -drawH / 2, drawW, drawH);
  } else {
    ctx.drawImage(canvas, centerX - drawW / 2, centerY - drawH / 2, drawW, drawH);
  }
  ctx.restore();
  return true;
}

/** Draw a single frozen frame (action=idle, facing=south, phase=0) at arbitrary size. */
export function renderMobIcon(
  appearance: MobAppearanceSheet,
  iconSize: number,
): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = iconSize;
  canvas.height = iconSize;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  ctx.imageSmoothingEnabled = true;
  ctx.translate(iconSize / 2, iconSize / 2);
  appearance.render({
    ctx,
    size: iconSize * 0.9,
    facing: 'south',
    action: 'idle',
    phase: 0,
  });
  return canvas;
}
