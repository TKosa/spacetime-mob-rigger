import type { GoblinHeadDeps } from './common';

export function drawGoblinHeadEast(ctx: CanvasRenderingContext2D, deps: GoblinHeadDeps): void {
  ctx.beginPath();
  ctx.ellipse(0, 0, 26, 30, 0.18, 0, deps.twoPi);
  ctx.fill();
  ctx.stroke();

  ctx.save();
  ctx.translate(30, -6);
  ctx.rotate((-15 * Math.PI) / 180);
  ctx.beginPath();
  ctx.moveTo(-3, -8);
  ctx.quadraticCurveTo(10, -2, 13, 6);
  ctx.quadraticCurveTo(5, 8, -3, 6);
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  ctx.fillStyle = deps.palette.eyeBlack;
  ctx.beginPath();
  ctx.ellipse(10, -8, 7, 9, 0, 0, deps.twoPi);
  ctx.fill();
  ctx.save();
  ctx.shadowColor = deps.palette.eyeGlow;
  ctx.shadowBlur = 10;
  ctx.fillStyle = deps.palette.eyeGlow;
  ctx.beginPath();
  ctx.ellipse(11, -8, 3.5, 5, 0, 0, deps.twoPi);
  ctx.fill();
  ctx.restore();
}

export function drawGoblinEarEast(
  ctx: CanvasRenderingContext2D,
  deps: GoblinHeadDeps,
  twitch: number,
): void {
  ctx.beginPath();
  ctx.moveTo(3, -3);
  ctx.quadraticCurveTo(-18, -18 + twitch, -30, -12 + twitch * 0.8);
  ctx.quadraticCurveTo(-16, 0, -2, 11);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
}
