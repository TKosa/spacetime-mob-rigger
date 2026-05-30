import { defineMobSpriteSheet, type MobAppearanceSheet, type RenderFrameParams } from '../spriteSheets';

const BODY = '#ea580c';
const BODY_DARK = '#7c2d12';
const BELLY = '#fed7aa';
const SPINE = '#facc15';
const FLAME = '#f97316';
const FLAME_HOT = '#fef08a';
const EYE = '#111827';
const CYCLE_SECONDS = 0.85;

type Facing = 'north' | 'south' | 'east';

function setStroke(ctx: CanvasRenderingContext2D): void {
  ctx.strokeStyle = BODY_DARK;
  ctx.lineWidth = 1.4;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
}

function drawTail(ctx: CanvasRenderingContext2D, facing: Facing, phase: number): void {
  const wag = Math.sin(phase * Math.PI * 2) * 5;
  const flamePulse = (Math.sin(phase * Math.PI * 4) + 1) * 0.5;
  ctx.save();
  ctx.strokeStyle = BODY;
  ctx.lineWidth = 9;
  ctx.lineCap = 'round';
  ctx.beginPath();
  if (facing === 'east') {
    ctx.moveTo(-18, 8);
    ctx.quadraticCurveTo(-36, 18 + wag, -45, 6 + wag);
  } else if (facing === 'north') {
    ctx.moveTo(0, 5);
    ctx.quadraticCurveTo(9 + wag * 0.35, 20, 0 + wag * 0.2, 38);
  } else {
    ctx.moveTo(0, -10);
    ctx.quadraticCurveTo(-18 + wag, -28, -3 + wag, -41);
  }
  ctx.stroke();

  const flameX = facing === 'east' ? -47 : (facing === 'north' ? wag * 0.2 : -3 + wag);
  const flameY = facing === 'east' ? 5 + wag : (facing === 'north' ? 39 : -42);
  ctx.translate(flameX, flameY);
  ctx.fillStyle = FLAME;
  ctx.beginPath();
  ctx.moveTo(0, -9 - flamePulse * 5);
  ctx.quadraticCurveTo(10, -1, 3, 10);
  ctx.quadraticCurveTo(-8, 3, 0, -9 - flamePulse * 5);
  ctx.fill();
  ctx.fillStyle = FLAME_HOT;
  ctx.beginPath();
  ctx.moveTo(0, -4 - flamePulse * 3);
  ctx.quadraticCurveTo(5, 1, 1, 6);
  ctx.quadraticCurveTo(-4, 2, 0, -4 - flamePulse * 3);
  ctx.fill();
  ctx.restore();
}

function drawLegs(ctx: CanvasRenderingContext2D, facing: Facing, phase: number, isMoving: boolean): void {
  const stride = isMoving ? Math.sin(phase * Math.PI * 2 * 2) * 5 : Math.sin(phase * Math.PI * 2) * 1.2;
  ctx.strokeStyle = BODY_DARK;
  ctx.lineWidth = 4;
  const legs = facing === 'east'
    ? [[-5, 10, -13 - stride, 20], [9, 11, 18 + stride, 20], [-1, 18, -10 + stride, 27], [16, 17, 25 - stride, 25]]
    : [[-14, 9, -24, 18 + stride], [14, 9, 24, 18 - stride], [-12, 20, -21, 29 - stride], [12, 20, 21, 29 + stride]];
  for (const [x1, y1, x2, y2] of legs) {
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
  }
}

function drawBody(ctx: CanvasRenderingContext2D, facing: Facing): void {
  const side = facing === 'east';
  const gradient = ctx.createLinearGradient(-24, -18, 26, 22);
  gradient.addColorStop(0, '#fb923c');
  gradient.addColorStop(0.65, BODY);
  gradient.addColorStop(1, BODY_DARK);
  ctx.fillStyle = gradient;
  setStroke(ctx);
  ctx.beginPath();
  if (side) {
    ctx.ellipse(5, 8, 31, 17, -0.08, 0, Math.PI * 2);
  } else {
    ctx.ellipse(0, 9, 24, 25, 0, 0, Math.PI * 2);
  }
  ctx.fill();
  ctx.stroke();

  if (facing !== 'north') {
    ctx.fillStyle = BELLY;
    ctx.globalAlpha *= 0.55;
    ctx.beginPath();
    if (side) {
      ctx.ellipse(2, 18, 14, 7, -0.08, 0, Math.PI * 2);
    } else {
      ctx.ellipse(0, 16, 10, 13, 0, 0, Math.PI * 2);
    }
    ctx.fill();
    ctx.globalAlpha /= 0.55;
  }

  ctx.fillStyle = SPINE;
  const spikes = side ? [[-12, -7], [1, -11], [14, -9], [27, -3]] : [[-12, -13], [0, -18], [12, -13]];
  for (const [x, y] of spikes) {
    ctx.beginPath();
    ctx.moveTo(x - 4, y + 4);
    ctx.lineTo(x, y - 6);
    ctx.lineTo(x + 4, y + 4);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }
}

function drawHead(ctx: CanvasRenderingContext2D, facing: Facing): void {
  ctx.fillStyle = BODY;
  setStroke(ctx);
  ctx.beginPath();
  if (facing === 'east') {
    ctx.ellipse(32, 1, 15, 12, 0.15, 0, Math.PI * 2);
  } else if (facing === 'north') {
    ctx.ellipse(0, -12, 15, 12, 0, 0, Math.PI * 2);
  } else {
    ctx.ellipse(0, -9, 16, 13, 0, 0, Math.PI * 2);
  }
  ctx.fill();
  ctx.stroke();

  if (facing === 'north') return;
  ctx.fillStyle = EYE;
  if (facing === 'east') {
    ctx.beginPath(); ctx.arc(38, -3, 2.5, 0, Math.PI * 2); ctx.fill();
  } else {
    ctx.beginPath(); ctx.arc(-6, -11, 2.3, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(6, -11, 2.3, 0, Math.PI * 2); ctx.fill();
  }
}

function renderEmberLizardFrame({ ctx, size, facing, action, phase }: RenderFrameParams): void {
  const s = size / 100;
  const isMoving = action === 'moving';
  const p = phase * Math.PI * 2;
  const scuttle = isMoving ? Math.sin(p * 2) : Math.sin(p);
  const bounceY = isMoving ? -Math.abs(scuttle) * 3 : Math.sin(p) * 0.8;
  const tilt = isMoving ? scuttle * 2.5 : Math.sin(p) * 0.8;

  ctx.save();
  ctx.translate(0, bounceY * s);
  ctx.rotate((tilt * Math.PI) / 180);
  ctx.scale(s, s);
  if (facing !== 'north') {
    drawTail(ctx, facing, phase);
  }
  drawLegs(ctx, facing, phase, isMoving);
  drawBody(ctx, facing);
  if (facing === 'north') {
    drawTail(ctx, facing, phase);
  }
  drawHead(ctx, facing);
  ctx.restore();
}

export const emberLizardAppearance: MobAppearanceSheet = defineMobSpriteSheet({
  drawScale: 1.16,
  footAnchorRatio: 0.28,
  cycleSeconds: CYCLE_SECONDS,
  overscan: 1.55,
  render: renderEmberLizardFrame,
});
