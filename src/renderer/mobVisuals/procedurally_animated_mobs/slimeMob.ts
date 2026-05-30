import { defineMobSpriteSheet, type MobAppearanceSheet, type RenderFrameParams } from '../spriteSheets';

export function drawSlimeFace(ctx: CanvasRenderingContext2D, facing: 'north' | 'south' | 'east'): void {
  if (facing === 'south') {
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.ellipse(0, 5, 10, 10, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#000000';
    ctx.beginPath();
    ctx.ellipse(0, 5, 2, 2, 0, 0, Math.PI * 2);
    ctx.fill();
    return;
  }
  if (facing === 'north') {
    ctx.fillStyle = '#15803d';
    ctx.globalAlpha *= 0.5;
    ctx.beginPath();
    ctx.ellipse(0, 5, 10, 6, 0, 0, Math.PI * 2);
    ctx.fill();
    return;
  }
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.ellipse(12, 5, 6, 6, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#000000';
  ctx.beginPath();
  ctx.ellipse(14, 5, 2, 2, 0, 0, Math.PI * 2);
  ctx.fill();
}

function renderSlimeFrame({ ctx, size, facing, action, phase }: RenderFrameParams): void {
  const s = size / 100;
  const isMoving = action === 'moving';

  let bounceY = 0;
  let scaleX = 1;
  let scaleY = 1;
  if (isMoving) {
    // phase*2PI gives one full hop per cycle; abs(sin) gives two bounces per cycle.
    const hop = Math.abs(Math.sin(phase * Math.PI * 2));
    bounceY = -hop * 15;
    scaleY = 0.85 + hop * 0.3;
    scaleX = 1.15 - hop * 0.3;
  } else {
    const breathe = Math.sin(phase * Math.PI * 2) * 0.05;
    scaleX = 1 + breathe;
    scaleY = 1 - breathe;
  }

  ctx.save();
  ctx.translate(0, bounceY * s);
  ctx.scale(s * scaleX, s * scaleY);

  const alpha0 = ctx.globalAlpha;
  ctx.fillStyle = '#22c55e';
  ctx.globalAlpha = alpha0 * 0.9;
  ctx.beginPath();
  ctx.ellipse(0, 15, 35, 30, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#166534';
  ctx.globalAlpha = alpha0 * 0.56;
  ctx.beginPath();
  ctx.ellipse(0, 30, 28, 10, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.globalAlpha = alpha0;
  drawSlimeFace(ctx, facing);
  ctx.restore();
}

export const slimeAppearance: MobAppearanceSheet = defineMobSpriteSheet({
  drawScale: 1.05,
  footAnchorRatio: 0.3,
  hoverHitbox: {
    widthScale: 0.68,
    heightScale: 0.6,
    offsetYScale: -0.08,
  },
  overscan: 1.35,
  render: renderSlimeFrame,
});
