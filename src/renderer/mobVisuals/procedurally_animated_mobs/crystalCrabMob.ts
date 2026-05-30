import { defineMobSpriteSheet, type MobAppearanceSheet, type RenderFrameParams } from '../spriteSheets';

const SHELL = '#38bdf8';
const SHELL_DARK = '#075985';
const SHELL_LIGHT = '#bae6fd';
const CLAW = '#67e8f9';
const EYE = '#0f172a';
const CYCLE_SECONDS = 1.0;

type Facing = 'north' | 'south' | 'east';

function setStroke(ctx: CanvasRenderingContext2D, width = 1.4): void {
  ctx.strokeStyle = SHELL_DARK;
  ctx.lineWidth = width;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
}

function drawShard(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, rot: number): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate((rot * Math.PI) / 180);
  ctx.fillStyle = SHELL_LIGHT;
  setStroke(ctx, 1);
  ctx.beginPath();
  ctx.moveTo(0, -h / 2);
  ctx.lineTo(w / 2, 0);
  ctx.lineTo(0, h / 2);
  ctx.lineTo(-w / 2, 0);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

function drawLegs(ctx: CanvasRenderingContext2D, facing: Facing, phase: number, isMoving: boolean): void {
  const stride = isMoving ? Math.sin(phase * Math.PI * 2 * 2) * 5 : Math.sin(phase * Math.PI * 2) * 1;
  ctx.strokeStyle = SHELL_DARK;
  ctx.lineWidth = 4;
  const sideLean = facing === 'east' ? 4 : 0;
  for (let i = 0; i < 3; i += 1) {
    const y = -1 + i * 9;
    const alt = (i % 2 === 0 ? stride : -stride);
    ctx.beginPath(); ctx.moveTo(-18 + sideLean, y); ctx.lineTo(-34 - alt, y + 7); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(18 + sideLean, y); ctx.lineTo(34 + alt, y + 7); ctx.stroke();
  }
}

function drawClaw(ctx: CanvasRenderingContext2D, x: number, y: number, side: -1 | 1, open: number): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(side, 1);
  ctx.fillStyle = CLAW;
  setStroke(ctx);
  ctx.beginPath();
  ctx.ellipse(0, 0, 10, 8, -0.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(3, -3);
  ctx.quadraticCurveTo(18, -12 - open, 18, 0);
  ctx.quadraticCurveTo(10, 0, 3, -3);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(3, 3);
  ctx.quadraticCurveTo(18, 13 + open, 18, 0);
  ctx.quadraticCurveTo(10, 2, 3, 3);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

function drawShell(ctx: CanvasRenderingContext2D, facing: Facing): void {
  const x = facing === 'east' ? 5 : 0;
  const gradient = ctx.createLinearGradient(-24, -22, 26, 27);
  gradient.addColorStop(0, SHELL_LIGHT);
  gradient.addColorStop(0.45, SHELL);
  gradient.addColorStop(1, SHELL_DARK);
  ctx.fillStyle = gradient;
  setStroke(ctx, 1.6);
  ctx.beginPath();
  ctx.moveTo(x - 28, -7);
  ctx.lineTo(x - 11, -26);
  ctx.lineTo(x + 14, -25);
  ctx.lineTo(x + 31, -5);
  ctx.lineTo(x + 23, 22);
  ctx.lineTo(x, 31);
  ctx.lineTo(x - 24, 22);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  drawShard(ctx, x - 10, -6, 14, 22, -12);
  drawShard(ctx, x + 8, -8, 13, 24, 14);
  drawShard(ctx, x + 1, 14, 17, 18, 0);

  if (facing === 'north') return;
  ctx.fillStyle = EYE;
  if (facing === 'east') {
    ctx.beginPath(); ctx.arc(x + 18, -12, 2.5, 0, Math.PI * 2); ctx.fill();
  } else {
    ctx.beginPath(); ctx.arc(x - 8, -13, 2.3, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(x + 8, -13, 2.3, 0, Math.PI * 2); ctx.fill();
  }
}

function renderCrystalCrabFrame({ ctx, size, facing, action, phase }: RenderFrameParams): void {
  const s = size / 100;
  const isMoving = action === 'moving';
  const p = phase * Math.PI * 2;
  const sidestep = isMoving ? Math.sin(p * 2) * 3 : 0;
  const bobY = isMoving ? -Math.abs(Math.sin(p * 2)) * 2 : Math.sin(p) * 0.7;
  const open = (Math.sin(p) + 1) * 2.5;

  ctx.save();
  ctx.translate(sidestep * s, bobY * s);
  ctx.scale(s, s);
  drawLegs(ctx, facing, phase, isMoving);
  drawClaw(ctx, facing === 'east' ? 31 : -31, -2, -1, open);
  drawClaw(ctx, facing === 'east' ? 42 : 31, -2, 1, open * 0.7);
  drawShell(ctx, facing);
  ctx.restore();
}

export const crystalCrabAppearance: MobAppearanceSheet = defineMobSpriteSheet({
  drawScale: 1.22,
  footAnchorRatio: 0.25,
  cycleSeconds: CYCLE_SECONDS,
  overscan: 1.55,
  render: renderCrystalCrabFrame,
});
