import { defineMobSpriteSheet, type MobAppearanceSheet, type RenderFrameParams } from '../spriteSheets';

const CAP_TOP = '#dc2626';
const CAP_DARK = '#7f1d1d';
const CAP_LIGHT = '#f87171';
const CAP_SPOT = '#fef3c7';
const STEM = '#fde68a';
const STEM_SHADE = '#d97706';
const SPORE = '#bef264';
const EYE = '#1f2937';
const CYCLE_SECONDS = 0.95;

type Facing = 'north' | 'south' | 'east';

function setStroke(ctx: CanvasRenderingContext2D, color = '#451a03', width = 1.2): void {
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
}

function drawSporePuffs(ctx: CanvasRenderingContext2D, phase: number, isMoving: boolean): void {
  const alpha0 = ctx.globalAlpha;
  const p = phase * Math.PI * 2;
  const lift = isMoving ? 5 : 2;
  const motes = [
    { x: -27, y: -19, r: 2.2, offset: 0.0 },
    { x: 26, y: -24, r: 1.8, offset: 0.22 },
    { x: -16, y: -37, r: 1.5, offset: 0.47 },
    { x: 15, y: -42, r: 2.0, offset: 0.68 },
    { x: 35, y: -7, r: 1.4, offset: 0.84 },
  ];

  ctx.fillStyle = SPORE;
  for (const mote of motes) {
    const pulse = (Math.sin(p + mote.offset * Math.PI * 2) + 1) * 0.5;
    ctx.globalAlpha = alpha0 * (0.18 + pulse * 0.28);
    ctx.beginPath();
    ctx.arc(
      mote.x + Math.sin(p * 0.5 + mote.offset) * 2.5,
      mote.y - pulse * lift,
      mote.r + pulse * 0.8,
      0,
      Math.PI * 2,
    );
    ctx.fill();
  }
  ctx.globalAlpha = alpha0;
}

function drawStem(ctx: CanvasRenderingContext2D, facing: Facing): void {
  const side = facing === 'east';
  const x = side ? 3 : 0;
  const width = side ? 28 : 32;

  const gradient = ctx.createLinearGradient(-18, -5, 18, 30);
  gradient.addColorStop(0, '#fff7ed');
  gradient.addColorStop(0.52, STEM);
  gradient.addColorStop(1, '#f59e0b');
  ctx.fillStyle = gradient;
  setStroke(ctx, '#854d0e', 1.4);
  ctx.beginPath();
  ctx.roundRect(x - width / 2, -5, width, 42, 13);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = STEM_SHADE;
  ctx.globalAlpha *= 0.25;
  ctx.beginPath();
  ctx.ellipse(x + width * 0.18, 22, width * 0.18, 11, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha /= 0.25;

  if (facing === 'north') {
    return;
  }

  ctx.fillStyle = EYE;
  if (facing === 'east') {
    ctx.beginPath(); ctx.ellipse(13, 9, 2.6, 3.6, -0.15, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.arc(13.7, 7.9, 0.8, 0, Math.PI * 2); ctx.fill();
  } else {
    ctx.beginPath(); ctx.ellipse(-6, 8, 2.6, 3.4, 0, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(6, 8, 2.6, 3.4, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.arc(-5.3, 7, 0.75, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(6.7, 7, 0.75, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = EYE;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(0, 16, 4, 0.15 * Math.PI, 0.85 * Math.PI);
    ctx.stroke();
  }
}

function drawCapSpots(ctx: CanvasRenderingContext2D, facing: Facing): void {
  ctx.fillStyle = CAP_SPOT;
  if (facing === 'east') {
    ctx.beginPath(); ctx.ellipse(12, -24, 7, 4, -0.25, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(33, -14, 5, 3.5, 0.3, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(-7, -13, 4, 3, 0.2, 0, Math.PI * 2); ctx.fill();
    return;
  }

  ctx.beginPath(); ctx.ellipse(-20, -20, 7, 4.5, -0.3, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.ellipse(0, -29, 8, 5, 0.1, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.ellipse(22, -17, 6, 4, 0.25, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.ellipse(-2, -9, 5, 3, 0, 0, Math.PI * 2); ctx.fill();
}

function drawCap(ctx: CanvasRenderingContext2D, facing: Facing, phase: number): void {
  const capOffsetX = facing === 'east' ? -11 : 0;
  const sway = Math.sin(phase * Math.PI * 2) * 1.4;
  ctx.save();
  ctx.translate(capOffsetX, 0);

  const gradient = ctx.createLinearGradient(-35, -42, 35, 5);
  gradient.addColorStop(0, CAP_LIGHT);
  gradient.addColorStop(0.35, CAP_TOP);
  gradient.addColorStop(1, CAP_DARK);
  ctx.fillStyle = gradient;
  setStroke(ctx, '#450a0a', 2.2);

  ctx.beginPath();
  if (facing === 'east') {
    ctx.moveTo(-20, -7);
    ctx.bezierCurveTo(-10, -43 + sway, 45, -43 - sway, 50, -5);
    ctx.quadraticCurveTo(22, 8, -18, -1);
    ctx.quadraticCurveTo(-22, -3, -20, -7);
  } else if (facing === 'north') {
    ctx.moveTo(-43, -4);
    ctx.bezierCurveTo(-35, -44 + sway, 35, -44 - sway, 43, -4);
    ctx.quadraticCurveTo(20, 10, 0, 6);
    ctx.quadraticCurveTo(-20, 10, -43, -4);
  } else {
    ctx.moveTo(-45, -4);
    ctx.bezierCurveTo(-35, -45 + sway, 35, -45 - sway, 45, -4);
    ctx.quadraticCurveTo(22, 14, 0, 9);
    ctx.quadraticCurveTo(-22, 14, -45, -4);
  }
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  drawCapSpots(ctx, facing);
  ctx.restore();
}

function renderSporecapFrame({ ctx, size, facing, action, phase }: RenderFrameParams): void {
  const s = size / 100;
  const isMoving = action === 'moving';
  const p = phase * Math.PI * 2;
  const hop = Math.abs(Math.sin(p));
  const bounceY = isMoving ? -hop * 7 : Math.sin(p) * 1.2;
  const tilt = isMoving ? Math.sin(p * 2) * 4 : Math.sin(p) * 1.2;
  const breathe = isMoving ? hop : (Math.sin(p) + 1) * 0.5;
  const scaleX = isMoving ? 1.04 - hop * 0.08 : 1 + breathe * 0.025;
  const scaleY = isMoving ? 0.96 + hop * 0.12 : 1 - breathe * 0.02;

  ctx.save();
  ctx.translate(0, bounceY * s);
  ctx.rotate((tilt * Math.PI) / 180);
  ctx.scale(s * scaleX, s * scaleY);

  drawSporePuffs(ctx, phase, isMoving);
  drawStem(ctx, facing);
  drawCap(ctx, facing, phase);

  ctx.restore();
}

export const sporecapAppearance: MobAppearanceSheet = defineMobSpriteSheet({
  drawScale: 1.18,
  footAnchorRatio: 0.34,
  cycleSeconds: CYCLE_SECONDS,
  overscan: 1.5,
  render: renderSporecapFrame,
});
