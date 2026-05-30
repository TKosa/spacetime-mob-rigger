import type { GoblinHeadDeps } from './common';

export function drawGoblinHeadSouth(ctx: CanvasRenderingContext2D, deps: GoblinHeadDeps): void {
  ctx.beginPath();
  ctx.ellipse(0, 0, 28, 28, 0, 0, deps.twoPi);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = deps.palette.eyeBlack;
  ctx.beginPath();
  ctx.ellipse(-12, -3, 7, 9, -0.2, 0, deps.twoPi);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(12, -3, 7, 9, 0.2, 0, deps.twoPi);
  ctx.fill();

  ctx.save();
  ctx.shadowColor = deps.palette.eyeGlow;
  ctx.shadowBlur = 10;
  ctx.fillStyle = deps.palette.eyeGlow;
  ctx.beginPath();
  ctx.ellipse(-12, -3, 3.5, 5, -0.2, 0, deps.twoPi);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(12, -3, 3.5, 5, 0.2, 0, deps.twoPi);
  ctx.fill();
  ctx.restore();

  ctx.fillStyle = deps.radialGradient(ctx, 0, 8, 10, deps.palette.skinLight, deps.palette.skinDark);
  ctx.beginPath();
  ctx.moveTo(-8, 8);
  ctx.quadraticCurveTo(0, 3, 8, 8);
  ctx.quadraticCurveTo(4, 14, 0, 14);
  ctx.quadraticCurveTo(-4, 14, -8, 8);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#064e3b';
  ctx.beginPath();
  ctx.ellipse(0, 18, 11, 5, 0, 0, deps.twoPi);
  ctx.fill();
}
