import { defineMobSpriteSheet, type MobAppearanceSheet, type RenderFrameParams } from '../spriteSheets';

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.arcTo(x + w, y, x + w, y + r, r);
  ctx.lineTo(x + w, y + h - r);
  ctx.arcTo(x + w, y + h, x + w - r, y + h, r);
  ctx.lineTo(x + r, y + h);
  ctx.arcTo(x, y + h, x, y + h - r, r);
  ctx.lineTo(x, y + r);
  ctx.arcTo(x, y, x + r, y, r);
  ctx.closePath();
}

function drawZombieHead(ctx: CanvasRenderingContext2D, facing: 'north' | 'south' | 'east'): void {
  if (facing === 'south') {
    ctx.fillStyle = '#4ade80';
    drawRoundedRectPath(ctx, -14, -30, 28, 28, 6);
    ctx.fill();
    ctx.fillStyle = '#000000';
    ctx.beginPath(); ctx.arc(-6, -20, 3, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(6, -18, 4, 0, Math.PI * 2); ctx.fill();
    ctx.save();
    ctx.translate(1, -8.5);
    ctx.rotate((10 * Math.PI) / 180);
    ctx.fillRect(-5, -1.5, 10, 3);
    ctx.restore();
    return;
  }
  if (facing === 'north') {
    ctx.fillStyle = '#22c55e';
    drawRoundedRectPath(ctx, -14, -30, 28, 28, 6);
    ctx.fill();
    return;
  }
  ctx.fillStyle = '#4ade80';
  drawRoundedRectPath(ctx, -10, -30, 24, 28, 6);
  ctx.fill();
  ctx.fillStyle = '#000000';
  ctx.beginPath(); ctx.arc(10, -20, 3.5, 0, Math.PI * 2); ctx.fill();
  ctx.fillRect(6, -11.5, 8, 3);
}

function renderZombieFrame({ ctx, size, facing, action, phase }: RenderFrameParams): void {
  const s = size / 100;
  const isMoving = action === 'moving';
  // Integer cycles/loop so baked frames close cleanly at the seam.
  const twoPi = Math.PI * 2;
  const gait = Math.sin(phase * twoPi * 1);
  const bounceY = isMoving ? -Math.abs(gait) * 5 : Math.sin(phase * twoPi) * 1;
  const tilt = isMoving ? gait * 3 : 0;
  const limbSwing = isMoving ? gait * 8 : 0;

  ctx.save();
  ctx.translate(0, bounceY * s);
  ctx.rotate((tilt * Math.PI) / 180);
  ctx.scale(s, s);

  ctx.fillStyle = '#4338ca';
  drawRoundedRectPath(ctx, -12, -5, 24, 30, 5);
  ctx.fill();
  ctx.fillStyle = '#1e3a8a';
  ctx.fillRect(-10, 20, 20, 15);

  ctx.strokeStyle = '#1e3a8a';
  ctx.lineWidth = 8;
  ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(-6, 30); ctx.lineTo(-8, 45 + (limbSwing * 0.3)); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(6, 30); ctx.lineTo(8, 45 - (limbSwing * 0.3)); ctx.stroke();

  ctx.strokeStyle = '#4ade80';
  ctx.lineWidth = 7;
  ctx.lineCap = 'round';
  if (facing === 'east') {
    ctx.beginPath(); ctx.moveTo(-10, 5); ctx.lineTo(25, 5); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(10, 8); ctx.lineTo(30, 8); ctx.stroke();
  } else if (facing === 'north') {
    ctx.beginPath(); ctx.moveTo(-10, 5); ctx.lineTo(-10, -25); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(10, 8); ctx.lineTo(10, -25); ctx.stroke();
  } else {
    ctx.beginPath(); ctx.moveTo(-10, 5); ctx.lineTo(-10, 20); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(10, 8); ctx.lineTo(10, 23); ctx.stroke();
  }

  drawZombieHead(ctx, facing);
  ctx.restore();
}

export const zombieAppearance: MobAppearanceSheet = defineMobSpriteSheet({
  drawScale: 1.28,
  footAnchorRatio: 0.45,
  overscan: 1.35,
  render: renderZombieFrame,
});
