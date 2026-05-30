import { defineMobSpriteSheet, type MobAppearanceSheet, type RenderFrameParams } from '../spriteSheets';

const CORE = '#7c3aed';
const CORE_DARK = '#2e1065';
const CORE_LIGHT = '#c4b5fd';
const ORBIT = '#22d3ee';
const EYE = '#f8fafc';
const CYCLE_SECONDS = 1.15;

type Facing = 'north' | 'south' | 'east';

function drawOrbitingMotes(ctx: CanvasRenderingContext2D, phase: number): void {
  const alpha0 = ctx.globalAlpha;
  const p = phase * Math.PI * 2;
  for (let i = 0; i < 5; i += 1) {
    const a = p + i * (Math.PI * 2 / 5);
    const depth = (Math.sin(a) + 1) * 0.5;
    const x = Math.cos(a) * (27 + depth * 5);
    const y = Math.sin(a) * 12 - 2;
    ctx.globalAlpha = alpha0 * (0.25 + depth * 0.45);
    ctx.fillStyle = i % 2 === 0 ? ORBIT : CORE_LIGHT;
    ctx.beginPath();
    ctx.arc(x, y, 2 + depth * 1.4, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = alpha0;
}

function drawCore(ctx: CanvasRenderingContext2D, phase: number): void {
  const pulse = (Math.sin(phase * Math.PI * 2) + 1) * 0.5;
  const gradient = ctx.createRadialGradient(-9, -11, 4, 0, 0, 32);
  gradient.addColorStop(0, CORE_LIGHT);
  gradient.addColorStop(0.45, CORE);
  gradient.addColorStop(1, CORE_DARK);
  ctx.fillStyle = gradient;
  ctx.shadowColor = CORE;
  ctx.shadowBlur = 8 + pulse * 5;
  ctx.beginPath();
  ctx.ellipse(0, 0, 25 + pulse * 2, 28 - pulse, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.shadowBlur = 0;

  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 1.2;
  ctx.stroke();
}

function drawEye(ctx: CanvasRenderingContext2D, facing: Facing, phase: number): void {
  if (facing === 'north') {
    ctx.fillStyle = CORE_DARK;
    ctx.globalAlpha *= 0.35;
    ctx.beginPath();
    ctx.ellipse(0, 0, 12, 5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha /= 0.35;
    return;
  }

  const blink = Math.max(0.25, Math.abs(Math.sin(phase * Math.PI * 2 * 0.5)));
  ctx.fillStyle = EYE;
  ctx.beginPath();
  if (facing === 'east') {
    ctx.ellipse(9, -1, 8, 8 * blink, 0, 0, Math.PI * 2);
  } else {
    ctx.ellipse(0, -1, 13, 9 * blink, 0, 0, Math.PI * 2);
  }
  ctx.fill();

  ctx.fillStyle = '#111827';
  ctx.beginPath();
  ctx.ellipse(facing === 'east' ? 12 : 0, -1, 3, 4 * blink, 0, 0, Math.PI * 2);
  ctx.fill();
}

function drawTailWisps(ctx: CanvasRenderingContext2D, phase: number): void {
  const sway = Math.sin(phase * Math.PI * 2) * 4;
  ctx.strokeStyle = CORE_LIGHT;
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  ctx.globalAlpha *= 0.5;
  for (const x of [-9, 0, 9]) {
    ctx.beginPath();
    ctx.moveTo(x, 21);
    ctx.quadraticCurveTo(x + sway, 35, x - sway * 0.4, 45);
    ctx.stroke();
  }
  ctx.globalAlpha /= 0.5;
}

function renderVoidWispFrame({ ctx, size, facing, phase }: RenderFrameParams): void {
  const s = size / 100;
  const p = phase * Math.PI * 2;
  const floatY = Math.sin(p) * 4 - 8;
  const tilt = Math.sin(p * 0.5) * 2;

  ctx.save();
  ctx.translate(0, floatY * s);
  ctx.rotate((tilt * Math.PI) / 180);
  ctx.scale(s, s);
  drawOrbitingMotes(ctx, phase);
  drawTailWisps(ctx, phase);
  drawCore(ctx, phase);
  drawEye(ctx, facing, phase);
  ctx.restore();
}

export const voidWispAppearance: MobAppearanceSheet = defineMobSpriteSheet({
  drawScale: 1.12,
  footAnchorRatio: 0.08,
  cycleSeconds: CYCLE_SECONDS,
  overscan: 1.6,
  render: renderVoidWispFrame,
});
