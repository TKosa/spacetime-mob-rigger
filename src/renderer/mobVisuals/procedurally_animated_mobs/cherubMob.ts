import { defineMobSpriteSheet, type MobAppearanceSheet, type RenderFrameParams } from '../spriteSheets';

function drawCherubHead(ctx: CanvasRenderingContext2D, facing: 'north' | 'south' | 'east'): void {
  ctx.fillStyle = '#fbcfe8';
  ctx.beginPath();
  ctx.arc(0, -15, 8, 0, Math.PI * 2);
  ctx.fill();

  if (facing === 'south') {
    ctx.fillStyle = '#000000';
    ctx.beginPath(); ctx.arc(-3, -15, 1.5, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(3, -15, 1.5, 0, Math.PI * 2); ctx.fill();
  } else if (facing === 'east') {
    ctx.fillStyle = '#000000';
    ctx.beginPath(); ctx.arc(4, -15, 1.5, 0, Math.PI * 2); ctx.fill();
  }
}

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

function drawCherubBody(ctx: CanvasRenderingContext2D): void {
  ctx.fillStyle = '#fbcfe8';
  drawRoundedRectPath(ctx, -8, -5, 16, 15, 5);
  ctx.fill();

  ctx.fillStyle = '#ffffff';
  drawRoundedRectPath(ctx, -9, 5, 18, 8, 4);
  ctx.fill();
}

function drawCherubBow(ctx: CanvasRenderingContext2D): void {
  ctx.save();
  ctx.translate(0, 4);
  ctx.strokeStyle = '#d97706';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(5, -5);
  ctx.quadraticCurveTo(15, -10, 5, -15);
  ctx.stroke();

  ctx.strokeStyle = '#fcd34d';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(5, -5);
  ctx.lineTo(5, -15);
  ctx.stroke();
  ctx.restore();
}

function renderCherubFrame({ ctx, size, facing, action, phase }: RenderFrameParams): void {
  const s = size / 100;
  const isMoving = action === 'moving';

  const flap = Math.cos(phase * Math.PI * 2) * 0.3 + 0.7;
  const bounceY = isMoving
    ? Math.sin(phase * Math.PI * 2) * -6 - 8
    : Math.sin(phase * Math.PI * 2) * 4 - 8;

  ctx.save();
  ctx.translate(0, bounceY * s);
  ctx.scale(s, s);

  ctx.save();
  ctx.scale(flap, 1);
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.ellipse(-12, -5, 8, 4, (-30 * Math.PI) / 180, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(12, -5, 8, 4, (30 * Math.PI) / 180, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  drawCherubBody(ctx);
  drawCherubHead(ctx, facing);

  if (facing !== 'north') {
    drawCherubBow(ctx);
  }

  ctx.restore();
}

export const cherubAppearance: MobAppearanceSheet = defineMobSpriteSheet({
  drawScale: 1.08,
  footAnchorRatio: 0.13,
  overscan: 1.4,
  render: renderCherubFrame,
});
