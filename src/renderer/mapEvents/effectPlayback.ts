import type { PixelPosition, VisualEffect } from '../tilemap/types';
import { playRegisteredVisualEffect } from './visualEffectRegistry';

interface SharedMapAnimationContext {
  animationName: string;
  payloadJson: string;
  tileSize: number;
  tileToScreenCenter: (x: number, y: number) => PixelPosition;
  clipTilePath?: (ctx: CanvasRenderingContext2D, tileX: number, tileY: number) => void;
  resolveEntityPosition: (entityId: string) => { x: number; y: number } | null;
  addEffect: (effect: VisualEffect) => void;
}

export function playSharedMapAnimation(context: SharedMapAnimationContext): boolean {
  let args: unknown;
  try {
    args = context.payloadJson.trim() ? JSON.parse(context.payloadJson) : {};
  } catch (error) {
    console.error(`[visualEffect] Failed to parse '${context.animationName}' payload`, {
      payloadJson: context.payloadJson,
      error,
    });
    return false;
  }

  return playRegisteredVisualEffect({
    visualName: context.animationName,
    args,
    tileSize: context.tileSize,
    tileToScreenCenter: context.tileToScreenCenter,
    clipTilePath: context.clipTilePath,
    resolveEntityPosition: context.resolveEntityPosition,
    addEffect: context.addEffect,
  });
}
