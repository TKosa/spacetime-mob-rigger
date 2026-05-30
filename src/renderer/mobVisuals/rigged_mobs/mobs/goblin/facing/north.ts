import type { GoblinHeadDeps } from './common';

export function drawGoblinHeadNorth(ctx: CanvasRenderingContext2D, deps: GoblinHeadDeps): void {
  ctx.beginPath();
  ctx.ellipse(0, 0, 28, 28, 0, 0, deps.twoPi);
  ctx.fill();
  ctx.stroke();
}

export function drawGoblinEarNorthSouth(
  ctx: CanvasRenderingContext2D,
  side: 'left' | 'right',
  twitch: number,
): void {
  const sideSign = side === 'left' ? -1 : 1;
  ctx.beginPath();
  ctx.moveTo(sideSign * 2, -5);
  ctx.quadraticCurveTo(sideSign * 20, -20 + twitch, sideSign * 30, -16 + twitch * 0.8);
  ctx.quadraticCurveTo(sideSign * 12, 2, sideSign * 18, 11);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
}
