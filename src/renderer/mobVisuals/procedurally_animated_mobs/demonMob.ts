import { defineMobSpriteSheet, type MobAppearanceSheet, type RenderFrameParams } from '../spriteSheets';

const BODY_COLOR = '#b91c1c';
const WING_COLOR = '#7f1d1d';
const EYE_COLOR = '#fef08a';
const HORN_COLOR = '#000000';

function drawRoundedRect(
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

function drawHead(ctx: CanvasRenderingContext2D, facing: 'north' | 'south' | 'east'): void {
  ctx.fillStyle = BODY_COLOR;
  ctx.beginPath();
  ctx.arc(0, -20, 12, 0, Math.PI * 2);
  ctx.fill();

  if (facing === 'south') {
    ctx.fillStyle = EYE_COLOR;
    ctx.beginPath(); ctx.arc(-4, -20, 2, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(4, -20, 2, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = HORN_COLOR;
    ctx.beginPath();
    ctx.moveTo(-8, -28); ctx.quadraticCurveTo(-15, -35, -10, -40); ctx.quadraticCurveTo(-5, -35, -5, -28); ctx.closePath(); ctx.fill();
    ctx.beginPath();
    ctx.moveTo(8, -28); ctx.quadraticCurveTo(15, -35, 10, -40); ctx.quadraticCurveTo(5, -35, 5, -28); ctx.closePath(); ctx.fill();
  } else if (facing === 'north') {
    ctx.fillStyle = HORN_COLOR;
    ctx.beginPath();
    ctx.moveTo(-8, -28); ctx.quadraticCurveTo(-15, -35, -10, -40); ctx.quadraticCurveTo(-5, -35, -5, -28); ctx.closePath(); ctx.fill();
    ctx.beginPath();
    ctx.moveTo(8, -28); ctx.quadraticCurveTo(15, -35, 10, -40); ctx.quadraticCurveTo(5, -35, 5, -28); ctx.closePath(); ctx.fill();
  } else {
    ctx.fillStyle = EYE_COLOR;
    ctx.beginPath(); ctx.arc(6, -20, 2, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = HORN_COLOR;
    ctx.beginPath();
    ctx.moveTo(2, -28); ctx.quadraticCurveTo(8, -35, 5, -40); ctx.quadraticCurveTo(0, -35, 0, -28); ctx.closePath(); ctx.fill();
  }
}

function drawTail(
  ctx: CanvasRenderingContext2D,
  tailSwing: number,
  facing: 'north' | 'south' | 'east',
): void {
  const side = facing === 'south' ? 1 : -1;
  ctx.beginPath();
  ctx.moveTo(0, 20);
  ctx.quadraticCurveTo(side * (20 - tailSwing), 30, side * 15, 45);
  ctx.lineTo(side * 20, 45);
  ctx.lineTo(side * 15, 50);
  ctx.lineTo(side * 10, 45);
  ctx.closePath();
  ctx.strokeStyle = BODY_COLOR;
  ctx.lineWidth = 3;
  ctx.lineJoin = 'round';
  ctx.stroke();
}

function renderDemonFrame({ ctx, size, facing, action, phase }: RenderFrameParams): void {
  const s = size / 100;
  const isMoving = action === 'moving';

  // Base phase drives the body; idle & moving use the same clock so transitions
  // land on neutral poses at phase=0 (sin(0)=0).
  const p = phase * Math.PI * 2;
  const sinP = Math.sin(p);

  const bounceY = isMoving ? -Math.abs(sinP) * 6 : sinP * 0.45;
  const tilt = isMoving ? sinP * 4 : 0;
  const limbSwing = isMoving ? sinP * 12 : 0;
  const wingFlap = isMoving ? Math.cos(p) * 0.2 + 0.8 : Math.cos(p) * 0.1 + 0.9;
  // Integer cycles/loop so the sheet seam closes cleanly.
  const tailSwing = Math.sin(phase * Math.PI * 2 * 2) * 5;

  ctx.save();
  ctx.translate(0, bounceY * s);
  ctx.rotate((tilt * Math.PI) / 180);
  ctx.scale(s, s);

  drawTail(ctx, tailSwing, facing);

  ctx.save();
  ctx.scale(wingFlap, 1);
  ctx.fillStyle = WING_COLOR;
  ctx.beginPath(); ctx.moveTo(-10, -5); ctx.lineTo(-35, -25); ctx.lineTo(-25, -5); ctx.lineTo(-35, 15); ctx.closePath(); ctx.fill();
  ctx.beginPath(); ctx.moveTo(10, -5); ctx.lineTo(35, -25); ctx.lineTo(25, -5); ctx.lineTo(35, 15); ctx.closePath(); ctx.fill();
  ctx.restore();

  ctx.strokeStyle = BODY_COLOR;
  ctx.lineWidth = 6;
  ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(-5, 20); ctx.lineTo(-8, 40 + limbSwing * 0.3); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(5, 20); ctx.lineTo(8, 40 - limbSwing * 0.3); ctx.stroke();

  ctx.fillStyle = BODY_COLOR;
  drawRoundedRect(ctx, -10, -10, 20, 30, 5);
  ctx.fill();

  ctx.strokeStyle = BODY_COLOR;
  ctx.lineWidth = 5;
  ctx.lineCap = 'round';
  if (facing === 'east') {
    ctx.beginPath(); ctx.moveTo(-10, 0); ctx.lineTo(15, 15); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(10, 0); ctx.lineTo(20, 15); ctx.stroke();
  } else {
    ctx.beginPath(); ctx.moveTo(-10, 0); ctx.lineTo(-20 + limbSwing, 15); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(10, 0); ctx.lineTo(20 + limbSwing, 15); ctx.stroke();
  }

  drawHead(ctx, facing);

  ctx.restore();
}

export const demonAppearance: MobAppearanceSheet = defineMobSpriteSheet({
  drawScale: 1.175,
  footAnchorRatio: 0.4,
  overscan: 1.6,
  render: renderDemonFrame,
});
