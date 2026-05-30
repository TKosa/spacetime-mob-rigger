import { defineMobSpriteSheet, type MobAppearanceSheet, type RenderFrameParams } from '../spriteSheets';
import { drawSlimeFace } from './slimeMob';

function drawCape(ctx: CanvasRenderingContext2D, facing: 'north' | 'south' | 'east', phase: number): void {
  const sway = Math.sin(phase * Math.PI * 2) * 2.5;
  ctx.fillStyle = '#dc2626';
  ctx.strokeStyle = '#991b1b';
  ctx.lineWidth = 3;

  ctx.beginPath();
  if (facing === 'east') {
    ctx.moveTo(-30, -10);
    ctx.quadraticCurveTo(-62, 14 + sway, -46, 54);
    ctx.quadraticCurveTo(-19, 45, -10, 20);
    ctx.quadraticCurveTo(-13, 1, -30, -10);
  } else if (facing === 'north') {
    ctx.moveTo(-43, -8);
    ctx.quadraticCurveTo(-62, 24 + sway, -50, 59);
    ctx.quadraticCurveTo(-24, 68, 0, 64);
    ctx.quadraticCurveTo(24, 68, 50, 59);
    ctx.quadraticCurveTo(62, 24 - sway, 43, -8);
    ctx.quadraticCurveTo(0, 11, -43, -8);
  } else {
    ctx.moveTo(-38, -5);
    ctx.quadraticCurveTo(-60, 25 + sway, -48, 58);
    ctx.quadraticCurveTo(-24, 48, -8, 35);
    ctx.lineTo(8, 35);
    ctx.quadraticCurveTo(24, 48, 48, 58);
    ctx.quadraticCurveTo(60, 25 - sway, 38, -5);
    ctx.quadraticCurveTo(0, 11, -38, -5);
  }
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.strokeStyle = '#facc15';
  ctx.lineWidth = 2;
  ctx.beginPath();
  if (facing === 'east') {
    ctx.moveTo(-31, -7);
    ctx.quadraticCurveTo(-58, 18 + sway, -44, 53);
  } else {
    ctx.moveTo(-43, -3);
    ctx.quadraticCurveTo(-58, 28 + sway, -48, 56);
    ctx.moveTo(43, -3);
    ctx.quadraticCurveTo(58, 28 - sway, 48, 56);
  }
  ctx.stroke();
}

function drawCrown(ctx: CanvasRenderingContext2D, phase: number): void {
  const bob = Math.sin(phase * Math.PI * 2) * 1.4;
  ctx.save();
  ctx.translate(0, bob);

  ctx.fillStyle = '#facc15';
  ctx.strokeStyle = '#92400e';
  ctx.lineWidth = 3;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(-28, -27);
  ctx.lineTo(-22, -49);
  ctx.lineTo(-8, -34);
  ctx.lineTo(0, -55);
  ctx.lineTo(8, -34);
  ctx.lineTo(22, -49);
  ctx.lineTo(28, -27);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#b45309';
  ctx.beginPath();
  ctx.roundRect(-30, -30, 60, 13, 4);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#ef4444';
  ctx.beginPath();
  ctx.ellipse(0, -25, 5, 4, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#ffffff';
  ctx.globalAlpha *= 0.65;
  ctx.beginPath();
  ctx.ellipse(-9, -43, 3, 2, -0.5, 0, Math.PI * 2);
  ctx.ellipse(9, -43, 3, 2, 0.5, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

function drawBody(ctx: CanvasRenderingContext2D, alpha0: number): void {
  const bodyGradient = ctx.createRadialGradient(-18, -4, 8, 2, 20, 58);
  bodyGradient.addColorStop(0, '#86efac');
  bodyGradient.addColorStop(0.45, '#22c55e');
  bodyGradient.addColorStop(1, '#15803d');
  ctx.fillStyle = bodyGradient;
  ctx.globalAlpha = alpha0 * 0.92;
  ctx.beginPath();
  ctx.ellipse(0, 17, 47, 40, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#14532d';
  ctx.globalAlpha = alpha0 * 0.48;
  ctx.beginPath();
  ctx.ellipse(0, 37, 36, 12, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#bbf7d0';
  ctx.globalAlpha = alpha0 * 0.5;
  ctx.beginPath();
  ctx.ellipse(-17, -3, 13, 8, -0.35, 0, Math.PI * 2);
  ctx.fill();

  ctx.globalAlpha = alpha0;
}

function renderKingSlimeFrame({ ctx, size, facing, action, phase }: RenderFrameParams): void {
  const s = size / 100;
  const isMoving = action === 'moving';
  let bounceY = 0;
  let scaleX = 1;
  let scaleY = 1;

  if (isMoving) {
    const hop = Math.abs(Math.sin(phase * Math.PI * 2));
    bounceY = -hop * 10;
    scaleY = 0.9 + hop * 0.22;
    scaleX = 1.1 - hop * 0.18;
  } else {
    const breathe = Math.sin(phase * Math.PI * 2) * 0.035;
    scaleX = 1 + breathe;
    scaleY = 1 - breathe;
  }

  ctx.save();
  ctx.translate(0, bounceY * s);
  ctx.scale(s * scaleX, s * scaleY);

  const alpha0 = ctx.globalAlpha;
  ctx.fillStyle = '#0f172a';
  ctx.globalAlpha = alpha0 * 0.16;
  ctx.beginPath();
  ctx.ellipse(0, 51, 50, 11, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.globalAlpha = alpha0;
  if (facing === 'north') {
    drawBody(ctx, alpha0);
    drawSlimeFace(ctx, facing);
    drawCape(ctx, facing, phase);
  } else {
    drawCape(ctx, facing, phase);
    drawBody(ctx, alpha0);
    drawSlimeFace(ctx, facing);
  }
  drawCrown(ctx, phase);
  ctx.restore();
}

export const kingSlimeAppearance: MobAppearanceSheet = defineMobSpriteSheet({
  drawScale: 1.9,
  footAnchorRatio: 0.34,
  bakeSize: 160,
  overscan: 1.55,
  render: renderKingSlimeFrame,
});
