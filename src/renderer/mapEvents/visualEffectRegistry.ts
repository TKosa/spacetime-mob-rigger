import { ChainLightningEffect } from '../skillVisualEffects/ChainLightningEffect';
import { DashTrailEffect } from '../skillVisualEffects/DashTrailEffect';
import { ExplosionEffect } from '../skillVisualEffects/ExplosionEffect';
import { LineShotEffect } from '../skillVisualEffects/LineShotEffect';
import { RingPulseEffect } from '../skillVisualEffects/RingPulseEffect';
import { SmiteEffect } from '../skillVisualEffects/SmiteEffect';
import { StrikeEffect } from '../skillVisualEffects/StrikeEffect';
import { WildfireSpreadEffect } from '../skillVisualEffects/WildfireSpreadEffect';
import { YellowFlashEffect } from '../skillVisualEffects/YellowFlashEffect';
import type { PixelPosition, VisualEffect } from '../tilemap/types';
import { resolveBouncePositions } from './animationHandlers';
import type {
  ChainAnimationPayload,
  DashTrailAnimationPayload,
  ExplosionAnimationPayload,
  LineShotAnimationPayload,
  SmiteAnimationPayload,
  StrikeAnimationPayload,
  WildfireSpreadPayload,
  YellowFlashAnimationPayload,
} from './types';

export interface VisualEffectPlaybackContext {
  visualName: string;
  args: unknown;
  tileSize: number;
  tileToScreenCenter: (x: number, y: number) => PixelPosition;
  clipTilePath?: (ctx: CanvasRenderingContext2D, tileX: number, tileY: number) => void;
  resolveEntityPosition: (entityId: string) => { x: number; y: number } | null;
  addEffect: (effect: VisualEffect) => void;
}

type VisualEffectHandler = (context: VisualEffectPlaybackContext) => boolean;

const visualEffectRegistry: Record<string, VisualEffectHandler> = {
  chain_lightning: playChainLightning,
  lightning_wall: playChainLightning,
  explosion: playExplosion,
  scatter_shot: playExplosion,
  lightning_bolt: playSmite,
  guard_stance: (context) => playRingPulse(context, 'rgba(147, 197, 253, 0.9)'),
  berserker_fury: (context) => playRingPulse(context, 'rgba(248, 113, 113, 0.95)'),
  object_statue_pulse: (context) => playRingPulse(context, 'rgba(226, 232, 240, 0.9)'),
  snipe: playLineShot,
  wildfire_spread: playWildfireSpread,
  yellow_flash: playYellowFlash,
  strike: playStrike,
  dash_trail: playDashTrail,
};

export function playRegisteredVisualEffect(context: VisualEffectPlaybackContext): boolean {
  const handler = visualEffectRegistry[context.visualName];
  if (!handler) {
    console.error(`[visualEffect] No handler registered for '${context.visualName}'`, {
      args: context.args,
    });
    return false;
  }

  const didPlay = handler(context);
  if (!didPlay) {
    console.error(`[visualEffect] Handler rejected '${context.visualName}' payload`, {
      args: context.args,
    });
  }
  return didPlay;
}

function playChainLightning(context: VisualEffectPlaybackContext): boolean {
  const payload = context.args as ChainAnimationPayload;
  const positions = resolveBouncePositions(
    context.visualName,
    payload,
    context.resolveEntityPosition,
  );
  if (!positions || positions.length < 2) {
    return false;
  }

  context.addEffect(new ChainLightningEffect({
    bounces: positions,
    tileToScreenCenter: context.tileToScreenCenter,
    durationMs:
      context.visualName === 'lightning_wall'
        ? Math.max(800, positions.length * 150 + 500)
        : undefined,
  }));
  return true;
}

function playExplosion(context: VisualEffectPlaybackContext): boolean {
  const { x, y, radius } = context.args as ExplosionAnimationPayload;
  if (typeof x !== 'number' || typeof y !== 'number') {
    return false;
  }
  context.addEffect(new ExplosionEffect({
    x,
    y,
    radius: typeof radius === 'number' && Number.isFinite(radius) && radius >= 0 ? radius : 1,
    tileToScreenCenter: context.tileToScreenCenter,
    tileSize: context.tileSize,
  }));
  return true;
}

function playSmite(context: VisualEffectPlaybackContext): boolean {
  const { x, y } = context.args as SmiteAnimationPayload;
  if (typeof x !== 'number' || typeof y !== 'number') {
    return false;
  }
  context.addEffect(new SmiteEffect({
    target: { x, y },
    tileToScreenCenter: context.tileToScreenCenter,
    tileSize: context.tileSize,
  }));
  return true;
}

function playRingPulse(context: VisualEffectPlaybackContext, color: string): boolean {
  const { x, y } = context.args as SmiteAnimationPayload;
  if (typeof x !== 'number' || typeof y !== 'number') {
    return false;
  }
  context.addEffect(new RingPulseEffect({
    x,
    y,
    tileToScreenCenter: context.tileToScreenCenter,
    tileSize: context.tileSize,
    color,
  }));
  return true;
}

function playLineShot(context: VisualEffectPlaybackContext): boolean {
  const { fromX, fromY, toX, toY } = context.args as LineShotAnimationPayload;
  if (![fromX, fromY, toX, toY].every((value) => typeof value === 'number')) {
    return false;
  }
  context.addEffect(new LineShotEffect({
    fromX: fromX as number,
    fromY: fromY as number,
    toX: toX as number,
    toY: toY as number,
    tileToScreenCenter: context.tileToScreenCenter,
    tileSize: context.tileSize,
    glowColor: 'rgba(255, 248, 196, 0.25)',
    coreColor: 'rgba(255, 214, 102, 0.95)',
  }));
  return true;
}

function playWildfireSpread(context: VisualEffectPlaybackContext): boolean {
  const payload = context.args as WildfireSpreadPayload;
  if (!Array.isArray(payload.tiles) || payload.tiles.length === 0) {
    return false;
  }
  const tiles = payload.tiles
    .filter(isPointPayload)
    .map((tile) => ({ x: tile.x as number, y: tile.y as number }));
  if (tiles.length === 0) {
    return false;
  }
  context.addEffect(new WildfireSpreadEffect({
    tiles,
    tileToScreenCenter: context.tileToScreenCenter,
    tileSize: context.tileSize,
    clipTilePath: context.clipTilePath,
  }));
  return true;
}

function playYellowFlash(context: VisualEffectPlaybackContext): boolean {
  const payload = context.args as YellowFlashAnimationPayload;
  if (!Array.isArray(payload.tiles) || payload.tiles.length === 0) {
    return false;
  }
  const tiles = payload.tiles
    .filter(isPointPayload)
    .map((tile) => ({ x: tile.x as number, y: tile.y as number }));
  if (tiles.length === 0) {
    return false;
  }
  context.addEffect(new YellowFlashEffect({
    tiles,
    tileToScreenCenter: context.tileToScreenCenter,
    tileSize: context.tileSize,
  }));
  return true;
}

function playStrike(context: VisualEffectPlaybackContext): boolean {
  const payload = context.args as StrikeAnimationPayload;
  if (typeof payload.rotation !== 'number') {
    return false;
  }
  const origin = resolveStrikeOrigin(payload);
  if (!origin) {
    return false;
  }
  const source = isPointPayload(payload.source) ? { x: payload.source.x, y: payload.source.y } : undefined;
  const widthTiles = positiveFiniteOrDefault(payload.widthTiles, 1);
  const depthTiles = positiveFiniteOrDefault(payload.depthTiles, payload.tiles?.length || 1);
  context.addEffect(new StrikeEffect({
    x: origin.x,
    y: origin.y,
    source,
    tiles: Array.isArray(payload.tiles)
      ? payload.tiles.filter(isPointPayload).map((tile) => ({ x: tile.x, y: tile.y }))
      : undefined,
    rotation: payload.rotation,
    widthTiles,
    depthTiles,
    tileToScreenCenter: context.tileToScreenCenter,
    tileSize: context.tileSize,
    clipTilePath: context.clipTilePath,
    color: isRgbTriplet(payload.color) ? payload.color : undefined,
    durationMs: typeof payload.durationMs === 'number' && Number.isFinite(payload.durationMs)
      ? payload.durationMs
      : undefined,
  }));
  return true;
}

function playDashTrail(context: VisualEffectPlaybackContext): boolean {
  const payload = context.args as DashTrailAnimationPayload;
  if (!isPointPayload(payload.from) || !isPointPayload(payload.to)) {
    return false;
  }
  context.addEffect(new DashTrailEffect({
    from: { x: payload.from.x, y: payload.from.y },
    to: { x: payload.to.x, y: payload.to.y },
    tiles: Array.isArray(payload.tiles)
      ? payload.tiles.filter(isPointPayload).map((tile) => ({ x: tile.x, y: tile.y }))
      : undefined,
    rotation: typeof payload.rotation === 'number' ? payload.rotation : undefined,
    tileToScreenCenter: context.tileToScreenCenter,
    tileSize: context.tileSize,
    color: isRgbTriplet(payload.color) ? payload.color : undefined,
    durationMs: typeof payload.durationMs === 'number' && Number.isFinite(payload.durationMs)
      ? payload.durationMs
      : undefined,
  }));
  return true;
}

function resolveStrikeOrigin(payload: StrikeAnimationPayload): { x: number; y: number } | null {
  if (typeof payload.x === 'number' && typeof payload.y === 'number') {
    return { x: payload.x, y: payload.y };
  }
  const firstTile = Array.isArray(payload.tiles) ? payload.tiles.find(isPointPayload) : undefined;
  return firstTile ? { x: firstTile.x as number, y: firstTile.y as number } : null;
}

function positiveFiniteOrDefault(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0
    ? value
    : fallback;
}

function isPointPayload(value: unknown): value is { x: number; y: number } {
  return Boolean(
    value
      && typeof value === 'object'
      && typeof (value as { x?: unknown }).x === 'number'
      && typeof (value as { y?: unknown }).y === 'number',
  );
}

function isRgbTriplet(value: unknown): value is string {
  return typeof value === 'string' && /^\d{1,3},\s*\d{1,3},\s*\d{1,3}$/.test(value);
}
