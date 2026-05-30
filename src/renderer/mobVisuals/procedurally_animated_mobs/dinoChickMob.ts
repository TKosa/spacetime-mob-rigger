import { defineMobSpriteSheet, type MobAppearanceSheet, type RenderFrameParams } from '../spriteSheets';

const DINO_BODY_COLOR = '#4ade80';
const DINO_BODY_STROKE = '#064e3b';
const DINO_FEET_COLOR = '#facc15';
const DINO_FEET_STROKE = '#854d0e';
const DINO_COMB_COLOR = '#ef4444';
const DINO_COMB_STROKE = '#7f1d1d';


function drawHead(ctx: CanvasRenderingContext2D, facing: 'north' | 'south' | 'east'): void {
  if (facing === 'south') {
    ctx.fillStyle = DINO_COMB_COLOR;
    ctx.strokeStyle = DINO_COMB_STROKE;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(-4, 0); ctx.lineTo(0, -8); ctx.lineTo(4, 0); ctx.closePath();
    ctx.fill(); ctx.stroke();

    ctx.fillStyle = DINO_BODY_COLOR;
    ctx.strokeStyle = DINO_BODY_STROKE;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(0, 12, 12, 0, Math.PI * 2);
    ctx.fill(); ctx.stroke();

    ctx.fillStyle = '#000000';
    ctx.beginPath(); ctx.arc(-5, 8, 2.5, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(5, 8, 2.5, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.arc(-5.5, 7.5, 0.8, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(4.5, 7.5, 0.8, 0, Math.PI * 2); ctx.fill();

    ctx.fillStyle = DINO_FEET_COLOR;
    ctx.strokeStyle = DINO_FEET_STROKE;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(-4, 18); ctx.lineTo(4, 18); ctx.lineTo(0, 26); ctx.closePath();
    ctx.fill(); ctx.stroke();
    return;
  }

  if (facing === 'north') {
    ctx.fillStyle = DINO_COMB_COLOR;
    ctx.strokeStyle = DINO_COMB_STROKE;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(-6, -18); ctx.lineTo(0, -26); ctx.lineTo(6, -18); ctx.closePath();
    ctx.fill(); ctx.stroke();

    ctx.fillStyle = DINO_BODY_COLOR;
    ctx.strokeStyle = DINO_BODY_STROKE;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(0, -10, 12, 0, Math.PI * 2);
    ctx.fill(); ctx.stroke();
    return;
  }

  ctx.fillStyle = DINO_COMB_COLOR;
  ctx.strokeStyle = DINO_COMB_STROKE;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(12, -8); ctx.lineTo(18, -18); ctx.lineTo(22, -6); ctx.closePath();
  ctx.fill(); ctx.stroke();

  ctx.fillStyle = DINO_BODY_COLOR;
  ctx.strokeStyle = DINO_BODY_STROKE;
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.arc(16, 0, 12, 0, Math.PI * 2);
  ctx.fill(); ctx.stroke();

  ctx.fillStyle = '#000000';
  ctx.beginPath(); ctx.arc(20, -4, 2.5, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath(); ctx.arc(20.5, -4.5, 0.8, 0, Math.PI * 2); ctx.fill();

  ctx.fillStyle = DINO_FEET_COLOR;
  ctx.strokeStyle = DINO_FEET_STROKE;
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(26, -4); ctx.lineTo(26, 6); ctx.lineTo(36, 2); ctx.closePath();
  ctx.fill(); ctx.stroke();
}

function drawTail(ctx: CanvasRenderingContext2D, facing: 'north' | 'south' | 'east', wag: number): void {
  const traceTailPath = () => {
    if (facing === 'south') {
      ctx.moveTo(0, -10);
      ctx.quadraticCurveTo(-15 + wag, -25, 0, -35);
      return;
    }
    if (facing === 'north') {
      ctx.moveTo(0, 20);
      ctx.quadraticCurveTo(15 + wag, 35, 0, 45);
      return;
    }
    ctx.moveTo(-14, 0);
    ctx.quadraticCurveTo(-25, 10 + wag, -35, 5 + wag * 0.5);
  };

  ctx.beginPath();
  traceTailPath();
  ctx.strokeStyle = '#000000';
  ctx.lineWidth = 8;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.stroke();

  ctx.beginPath();
  traceTailPath();
  ctx.strokeStyle = DINO_BODY_COLOR;
  ctx.lineWidth = 6;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.stroke();
}

function drawArm(ctx: CanvasRenderingContext2D, x: number, y: number): void {
  ctx.fillStyle = DINO_BODY_COLOR;
  ctx.strokeStyle = DINO_BODY_STROKE;
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.arc(x, y, 3.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
}

function drawFoot(ctx: CanvasRenderingContext2D, x: number, y: number): void {
  ctx.fillStyle = DINO_FEET_COLOR;
  ctx.strokeStyle = DINO_FEET_STROKE;
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.arc(x, y, 5.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
}

function renderDinoChickFrame({ ctx, size, facing, action, phase }: RenderFrameParams): void {
  const s = size / 100;
  const isMoving = action === 'moving';
  const isSide = facing === 'east';
  // Integer cycles/loop so baked frames close cleanly at the seam.
  const twoPi = Math.PI * 2;
  const gait = Math.sin(phase * twoPi * 2);
  const bounceY = isMoving ? -Math.abs(gait) * 6 : Math.sin(phase * twoPi) * 1.5;
  const tilt = isMoving ? Math.sin(phase * twoPi * (isSide ? 1 : 2)) * 6 : 0;
  const limbSwing = isMoving ? gait * 12 : 0;
  const tailWag = Math.sin(phase * twoPi) * 10;
  // Peck channel — dormant placeholder. Can't live in a pre-baked sheet
  // (one-shot, per-instance trigger), but keep the hook so a future
  // non-sheet overlay pass knows where to offset the head.
  const peckOffsetY = 0;

  ctx.save();
  ctx.translate(0, bounceY * s);
  ctx.rotate((tilt * Math.PI) / 180);
  ctx.scale(s, s);

  drawTail(ctx, facing, tailWag);

  const armLeftX = isSide ? (12 - limbSwing * 0.2) : -10;
  const armRightX = isSide ? (16 + limbSwing * 0.2) : 10;
  const armLeftY = isSide ? 6 : (facing === 'south' ? 10 + limbSwing * 0.2 : 8 - limbSwing * 0.2);
  const armRightY = isSide ? 8 : (facing === 'south' ? 10 - limbSwing * 0.2 : 8 + limbSwing * 0.2);

  const legLeftX = isSide ? (2 - limbSwing) : -8;
  const legRightX = isSide ? (2 + limbSwing) : 8;
  const legLeftY = isSide ? (18 - Math.abs(limbSwing * 0.2)) : (18 + (facing === 'south' ? limbSwing : -limbSwing));
  const legRightY = isSide ? (18 - Math.abs(limbSwing * 0.2)) : (18 + (facing === 'south' ? -limbSwing : limbSwing));

  if (isSide) {
    drawArm(ctx, armLeftX, armLeftY);
    drawFoot(ctx, legLeftX, legLeftY);
  } else if (facing === 'south') {
    drawFoot(ctx, legLeftX, legLeftY);
    drawFoot(ctx, legRightX, legRightY);
  } else {
    drawArm(ctx, armLeftX, armLeftY);
    drawArm(ctx, armRightX, armRightY);
    drawFoot(ctx, legLeftX, legLeftY);
    drawFoot(ctx, legRightX, legRightY);
  }

  ctx.fillStyle = DINO_BODY_COLOR;
  ctx.strokeStyle = DINO_BODY_STROKE;
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  if (isSide) {
    ctx.ellipse(0, 2, 18, 14, (15 * Math.PI) / 180, 0, Math.PI * 2);
  } else {
    ctx.ellipse(0, 5, 14, 18, 0, 0, Math.PI * 2);
  }
  ctx.fill();
  ctx.stroke();

  if (isSide) {
    drawArm(ctx, armRightX, armRightY);
    drawFoot(ctx, legRightX, legRightY);
  } else if (facing === 'south') {
    drawArm(ctx, armLeftX, armLeftY);
    drawArm(ctx, armRightX, armRightY);
  }

  ctx.save();
  ctx.translate(0, peckOffsetY);
  drawHead(ctx, facing);
  ctx.restore();
  ctx.restore();
}

export const dinoChickAppearance: MobAppearanceSheet = defineMobSpriteSheet({
  drawScale: 1.16,
  footAnchorRatio: 0.3,
  overscan: 1.45,
  render: renderDinoChickFrame,
});
