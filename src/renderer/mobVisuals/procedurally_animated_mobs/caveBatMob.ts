import { defineMobSpriteSheet, type MobAppearanceSheet, type RenderFrameParams } from '../spriteSheets';

const FUR = '#334155';
const FUR_DARK = '#0f172a';
const WING = '#1e293b';
const WING_MEMBRANE = '#475569';
const EAR = '#64748b';
const EYE = '#fef08a';
const CYCLE_SECONDS = 0.72;

type Facing = 'north' | 'south' | 'east';

function setStroke(ctx: CanvasRenderingContext2D): void {
  ctx.strokeStyle = FUR_DARK;
  ctx.lineWidth = 1.2;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
}

function drawWing(ctx: CanvasRenderingContext2D, side: -1 | 1, facing: Facing, flap: number): void {
  const sideScale = facing === 'east' && side < 0 ? 0.55 : 1;
  ctx.save();
  ctx.scale(side * sideScale, 1);
  ctx.fillStyle = WING;
  setStroke(ctx);
  ctx.beginPath();
  ctx.moveTo(5, -4);
  ctx.lineTo(23, -20 - flap * 10);
  ctx.lineTo(41, -4 - flap * 5);
  ctx.lineTo(31, 6 + flap * 3);
  ctx.lineTo(42, 19 + flap * 4);
  ctx.lineTo(20, 14);
  ctx.lineTo(5, 8);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = WING_MEMBRANE;
  ctx.globalAlpha *= 0.65;
  ctx.beginPath();
  ctx.moveTo(10, -1);
  ctx.lineTo(25, -13 - flap * 7);
  ctx.lineTo(32, 3);
  ctx.lineTo(22, 9);
  ctx.closePath();
  ctx.fill();
  ctx.globalAlpha /= 0.65;
  ctx.restore();
}

function drawBody(ctx: CanvasRenderingContext2D, facing: Facing): void {
  const gradient = ctx.createRadialGradient(-5, -10, 3, 0, 4, 24);
  gradient.addColorStop(0, EAR);
  gradient.addColorStop(0.55, FUR);
  gradient.addColorStop(1, FUR_DARK);
  ctx.fillStyle = gradient;
  setStroke(ctx);
  ctx.beginPath();
  ctx.ellipse(facing === 'east' ? 5 : 0, 5, facing === 'east' ? 14 : 16, 23, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
}

function drawHead(ctx: CanvasRenderingContext2D, facing: Facing): void {
  const x = facing === 'east' ? 8 : 0;
  ctx.fillStyle = FUR;
  setStroke(ctx);
  ctx.beginPath();
  ctx.ellipse(x, -16, facing === 'east' ? 12 : 14, 11, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = EAR;
  ctx.beginPath();
  if (facing === 'east') {
    ctx.moveTo(x - 5, -24); ctx.lineTo(x - 2, -39); ctx.lineTo(x + 5, -25);
    ctx.moveTo(x + 5, -24); ctx.lineTo(x + 15, -35); ctx.lineTo(x + 13, -20);
  } else {
    ctx.moveTo(x - 8, -23); ctx.lineTo(x - 15, -38); ctx.lineTo(x - 2, -27);
    ctx.moveTo(x + 8, -23); ctx.lineTo(x + 15, -38); ctx.lineTo(x + 2, -27);
  }
  ctx.fill();
  ctx.stroke();

  if (facing === 'north') return;
  ctx.fillStyle = EYE;
  if (facing === 'east') {
    ctx.beginPath(); ctx.arc(x + 7, -17, 2.3, 0, Math.PI * 2); ctx.fill();
  } else {
    ctx.beginPath(); ctx.arc(x - 5, -17, 2.2, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(x + 5, -17, 2.2, 0, Math.PI * 2); ctx.fill();
  }
}

function drawFeet(ctx: CanvasRenderingContext2D, phase: number): void {
  const curl = Math.sin(phase * Math.PI * 2) * 2;
  ctx.strokeStyle = '#020617';
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(-5, 25); ctx.lineTo(-8, 32 + curl); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(5, 25); ctx.lineTo(8, 32 - curl); ctx.stroke();
}

function renderCaveBatFrame({ ctx, size, facing, action, phase }: RenderFrameParams): void {
  const s = size / 100;
  const p = phase * Math.PI * 2;
  const isMoving = action === 'moving';
  const flap = isMoving ? Math.abs(Math.sin(p * 1.5)) : (Math.sin(p) + 1) * 0.25;
  const floatY = isMoving ? -Math.abs(Math.sin(p * 1.5)) * 8 - 8 : Math.sin(p) * 3 - 8;
  const tilt = isMoving ? Math.sin(p) * 4 : Math.sin(p * 0.5) * 1.5;

  ctx.save();
  ctx.translate(0, floatY * s);
  ctx.rotate((tilt * Math.PI) / 180);
  ctx.scale(s, s);
  drawWing(ctx, -1, facing, flap);
  drawWing(ctx, 1, facing, flap);
  drawFeet(ctx, phase);
  drawBody(ctx, facing);
  drawHead(ctx, facing);
  ctx.restore();
}

export const caveBatAppearance: MobAppearanceSheet = defineMobSpriteSheet({
  drawScale: 1.18,
  footAnchorRatio: 0.12,
  cycleSeconds: CYCLE_SECONDS,
  overscan: 1.7,
  render: renderCaveBatFrame,
});
