import { defineMobSpriteSheet, type MobAppearanceSheet, type RenderFrameParams } from '../spriteSheets';

const VINE = '#166534';
const VINE_DARK = '#052e16';
const LEAF = '#22c55e';
const THORN = '#fef3c7';
const FLOWER = '#f472b6';
const EYE = '#0f172a';
const CYCLE_SECONDS = 1.05;

type Facing = 'north' | 'south' | 'east';

function setStroke(ctx: CanvasRenderingContext2D, width = 1.3): void {
  ctx.strokeStyle = VINE_DARK;
  ctx.lineWidth = width;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
}

function drawTendril(ctx: CanvasRenderingContext2D, x: number, y: number, len: number, phase: number, side: -1 | 1): void {
  const sway = Math.sin(phase * Math.PI * 2 + x * 0.1) * 5;
  ctx.strokeStyle = VINE;
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.quadraticCurveTo(x + side * (10 + sway), y + len * 0.45, x + side * 3, y + len);
  ctx.stroke();

  ctx.fillStyle = THORN;
  ctx.beginPath();
  ctx.moveTo(x + side * 4, y + len * 0.35);
  ctx.lineTo(x + side * 14, y + len * 0.3);
  ctx.lineTo(x + side * 6, y + len * 0.47);
  ctx.closePath();
  ctx.fill();
}

function drawLeaves(ctx: CanvasRenderingContext2D, phase: number): void {
  const flutter = Math.sin(phase * Math.PI * 2) * 0.2;
  ctx.fillStyle = LEAF;
  setStroke(ctx, 0.9);
  const leaves = [
    [-22, -2, -0.5 + flutter],
    [20, 2, 0.45 - flutter],
    [-11, 21, 0.25],
    [13, 23, -0.25],
  ] as const;
  for (const [x, y, rot] of leaves) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rot);
    ctx.beginPath();
    ctx.ellipse(0, 0, 9, 4, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }
}

function drawBody(ctx: CanvasRenderingContext2D, facing: Facing): void {
  const gradient = ctx.createRadialGradient(-10, -8, 4, 0, 8, 34);
  gradient.addColorStop(0, '#34d399');
  gradient.addColorStop(0.5, VINE);
  gradient.addColorStop(1, VINE_DARK);
  ctx.fillStyle = gradient;
  setStroke(ctx, 1.5);
  ctx.beginPath();
  ctx.ellipse(0, 9, facing === 'east' ? 24 : 27, 31, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.strokeStyle = '#064e3b';
  ctx.lineWidth = 3;
  for (const x of [-13, 0, 13]) {
    ctx.beginPath();
    ctx.moveTo(x, -16);
    ctx.quadraticCurveTo(x * 0.4, 8, x * 0.8, 34);
    ctx.stroke();
  }

  ctx.fillStyle = THORN;
  const thorns = [[-21, -7], [23, -4], [-19, 17], [18, 20], [2, -20]] as const;
  for (const [x, y] of thorns) {
    ctx.beginPath();
    ctx.moveTo(x, y - 5);
    ctx.lineTo(x + 5, y + 2);
    ctx.lineTo(x - 4, y + 3);
    ctx.closePath();
    ctx.fill();
  }
}

function drawFaceAndFlower(ctx: CanvasRenderingContext2D, facing: Facing, phase: number): void {
  const bloom = 1 + Math.sin(phase * Math.PI * 2) * 0.08;
  ctx.save();
  ctx.translate(facing === 'east' ? 7 : 0, -26);
  ctx.scale(bloom, bloom);
  ctx.fillStyle = FLOWER;
  for (let i = 0; i < 5; i += 1) {
    const a = i * (Math.PI * 2 / 5);
    ctx.beginPath();
    ctx.ellipse(Math.cos(a) * 6, Math.sin(a) * 6, 4, 7, a, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = '#fef08a';
  ctx.beginPath(); ctx.arc(0, 0, 3, 0, Math.PI * 2); ctx.fill();
  ctx.restore();

  if (facing === 'north') return;
  ctx.fillStyle = EYE;
  if (facing === 'east') {
    ctx.beginPath(); ctx.arc(8, 3, 2.4, 0, Math.PI * 2); ctx.fill();
  } else {
    ctx.beginPath(); ctx.arc(-6, 2, 2.2, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(6, 2, 2.2, 0, Math.PI * 2); ctx.fill();
  }
}

function drawRoots(ctx: CanvasRenderingContext2D, phase: number, isMoving: boolean): void {
  const stride = isMoving ? Math.sin(phase * Math.PI * 2 * 2) * 4 : 0;
  ctx.strokeStyle = VINE_DARK;
  ctx.lineWidth = 4;
  for (const [x, dir] of [[-12, -1], [0, 1], [12, -1]] as const) {
    ctx.beginPath();
    ctx.moveTo(x, 31);
    ctx.lineTo(x + dir * (7 + stride), 43);
    ctx.stroke();
  }
}

function renderThornlingFrame({ ctx, size, facing, action, phase }: RenderFrameParams): void {
  const s = size / 100;
  const isMoving = action === 'moving';
  const p = phase * Math.PI * 2;
  const hop = isMoving ? Math.abs(Math.sin(p)) : 0;
  const bounceY = isMoving ? -hop * 5 : Math.sin(p) * 1;
  const tilt = isMoving ? Math.sin(p * 2) * 3 : Math.sin(p) * 1;

  ctx.save();
  ctx.translate(0, bounceY * s);
  ctx.rotate((tilt * Math.PI) / 180);
  ctx.scale(s, s);
  drawTendril(ctx, -18, 11, 32, phase, -1);
  drawTendril(ctx, 18, 9, 34, phase + 0.2, 1);
  drawRoots(ctx, phase, isMoving);
  drawBody(ctx, facing);
  drawLeaves(ctx, phase);
  drawFaceAndFlower(ctx, facing, phase);
  ctx.restore();
}

export const thornlingAppearance: MobAppearanceSheet = defineMobSpriteSheet({
  drawScale: 1.15,
  footAnchorRatio: 0.36,
  cycleSeconds: CYCLE_SECONDS,
  overscan: 1.55,
  render: renderThornlingFrame,
});
