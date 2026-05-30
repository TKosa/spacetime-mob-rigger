import { defineMobSpriteSheet, type MobAppearanceSheet, type RenderFrameParams } from '../spriteSheets';

const PIG_HEAD_COLOR = '#fbcfe8';
const PIG_EARS_COLOR = '#fbcfe8';
const PIG_BODY_COLOR = '#fbcfe8';
const PIG_FEET_COLOR = '#f8b4d9';

function setStroke(ctx: CanvasRenderingContext2D): void {
  ctx.strokeStyle = '#000000';
  ctx.lineWidth = 0.8;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
}

function drawCircleLimb(ctx: CanvasRenderingContext2D, x: number, y: number, r: number): void {
  ctx.fillStyle = PIG_FEET_COLOR;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
  setStroke(ctx);
  ctx.stroke();
}

function drawPigHead(ctx: CanvasRenderingContext2D, facing: 'north' | 'south' | 'east'): void {
  setStroke(ctx);
  if (facing === 'south') {
    ctx.fillStyle = PIG_EARS_COLOR;
    ctx.beginPath();
    ctx.moveTo(-8, 2); ctx.lineTo(-18, 9); ctx.lineTo(-10, 17); ctx.closePath();
    ctx.fill(); ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(8, 2); ctx.lineTo(18, 9); ctx.lineTo(10, 17); ctx.closePath();
    ctx.fill(); ctx.stroke();

    ctx.fillStyle = PIG_HEAD_COLOR;
    ctx.beginPath();
    ctx.arc(0, 14, 13, 0, Math.PI * 2);
    ctx.fill(); ctx.stroke();

    ctx.fillStyle = '#000000';
    ctx.beginPath(); ctx.arc(-5, 10, 2, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(5, 10, 2, 0, Math.PI * 2); ctx.fill();

    ctx.fillStyle = '#f472b6';
    setStroke(ctx);
    ctx.beginPath();
    ctx.ellipse(0, 18, 7, 5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#be185d';
    ctx.beginPath(); ctx.ellipse(-2.5, 18, 1.5, 2.5, 0, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(2.5, 18, 1.5, 2.5, 0, 0, Math.PI * 2); ctx.fill();
    return;
  }

  if (facing === 'north') {
    ctx.fillStyle = PIG_EARS_COLOR;
    ctx.beginPath();
    ctx.moveTo(-8, -18); ctx.lineTo(-18, -25); ctx.lineTo(-10, -7); ctx.closePath();
    ctx.fill(); ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(8, -18); ctx.lineTo(18, -25); ctx.lineTo(10, -7); ctx.closePath();
    ctx.fill(); ctx.stroke();

    ctx.fillStyle = PIG_HEAD_COLOR;
    ctx.beginPath();
    ctx.arc(0, -10, 13, 0, Math.PI * 2);
    ctx.fill(); ctx.stroke();
    return;
  }

  // east
  ctx.fillStyle = PIG_EARS_COLOR;
  ctx.beginPath();
  ctx.moveTo(10, -10); ctx.lineTo(12, -22); ctx.lineTo(20, -10); ctx.closePath();
  ctx.fill(); ctx.stroke();

  ctx.fillStyle = PIG_HEAD_COLOR;
  ctx.beginPath();
  ctx.arc(18, 0, 12, 0, Math.PI * 2);
  ctx.fill(); ctx.stroke();

  ctx.fillStyle = PIG_EARS_COLOR;
  ctx.beginPath();
  ctx.moveTo(15, -5); ctx.lineTo(5, -12); ctx.lineTo(13, 5); ctx.closePath();
  ctx.fill(); ctx.stroke();

  ctx.fillStyle = '#000000';
  ctx.beginPath(); ctx.arc(22, -4, 2.5, 0, Math.PI * 2); ctx.fill();

  ctx.fillStyle = '#f472b6';
  setStroke(ctx);
  ctx.beginPath();
  ctx.ellipse(30, 4, 4, 5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#be185d';
  ctx.beginPath();
  ctx.ellipse(31, 4, 1.5, 2.5, 0, 0, Math.PI * 2);
  ctx.fill();
}

function drawPigTail(ctx: CanvasRenderingContext2D, facing: 'north' | 'south' | 'east', wagDeg: number): void {
  ctx.save();
  const traceTailPath = () => {
    if (facing === 'south') {
      ctx.moveTo(0, 0);
      ctx.bezierCurveTo(-8, -6, -9, -14, -2, -14);
      ctx.bezierCurveTo(5, -14, 6, -7, 1, -6);
      ctx.bezierCurveTo(-3, -5, -3, -9, 0, -9);
      return;
    }
    if (facing === 'north') {
      ctx.moveTo(0, 0);
      ctx.bezierCurveTo(-8, 6, -9, 14, -2, 14);
      ctx.bezierCurveTo(5, 14, 6, 7, 1, 6);
      ctx.bezierCurveTo(-3, 5, -3, 9, 0, 9);
      return;
    }
    ctx.moveTo(0, 0);
    ctx.bezierCurveTo(-7, 4, -10, -3, -6, -7);
    ctx.bezierCurveTo(-2, -11, 4, -8, 2, -4);
    ctx.bezierCurveTo(1, -2, -1, -3, 0, -5);
  };
  if (facing === 'south') {
    ctx.translate(0, -15);
    ctx.rotate((wagDeg * Math.PI) / 180);
  } else if (facing === 'north') {
    ctx.translate(0, 25);
    ctx.rotate((wagDeg * Math.PI) / 180);
  } else {
    ctx.translate(-22, 2);
    ctx.rotate((wagDeg * Math.PI) / 180);
  }
  ctx.beginPath();
  traceTailPath();
  ctx.lineWidth = 3.8;
  ctx.strokeStyle = '#000000';
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.stroke();
  ctx.beginPath();
  traceTailPath();
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = '#f472b6';
  ctx.stroke();
  ctx.restore();
}

function renderPigFrame({ ctx, size, facing, action, phase }: RenderFrameParams): void {
  const s = size / 100;
  const isMoving = action === 'moving';
  const isSide = facing === 'east';
  // Integer cycles/loop so baked frames close cleanly at the seam.
  const twoPi = Math.PI * 2;
  const gait = Math.sin(phase * twoPi * 1);
  const bounceY = isMoving
    ? -Math.abs(Math.sin(phase * twoPi * 1)) * 6
    : Math.sin(phase * twoPi) * 1;
  const tilt = isMoving ? Math.sin(phase * twoPi * (isSide ? 1 : 2)) * 8 : 0;
  const limbSwing = isMoving ? gait * 12 : 0;
  const tailWag = Math.sin(phase * twoPi * 1) * 5;

  ctx.save();
  ctx.translate(0, bounceY * s);
  ctx.rotate((tilt * Math.PI) / 180);
  ctx.scale(s, s);

  drawPigTail(ctx, facing, tailWag);

  let lxFront = 0;
  let rxFront = 0;
  let lyFront = 0;
  let ryFront = 0;
  let lxBack = 0;
  let rxBack = 0;
  let lyBack = 0;
  let ryBack = 0;

  if (isSide) {
    lxFront = 12 + limbSwing;
    rxFront = 16 + limbSwing;
    lyFront = 10;
    ryFront = 15;
    lxBack = -16 - limbSwing;
    rxBack = -12 - limbSwing;
    lyBack = 10;
    ryBack = 15;
  } else if (facing === 'south') {
    const vSwing = limbSwing * 0.5;
    lxFront = -12.5; rxFront = 12.5;
    lyFront = 22 + vSwing; ryFront = 22 - vSwing;
    lxBack = -12.5; rxBack = 12.5;
    lyBack = -11 - (vSwing * 0.4); ryBack = -11 + (vSwing * 0.4);
  } else {
    const vSwing = limbSwing * 0.5;
    lxFront = -12.5; rxFront = 12.5;
    lyFront = -15 + vSwing; ryFront = -15 - vSwing;
    lxBack = -12.5; rxBack = 12.5;
    lyBack = 23 - (vSwing * 0.4); ryBack = 23 + (vSwing * 0.4);
  }

  ctx.fillStyle = PIG_BODY_COLOR;
  setStroke(ctx);
  if (!isSide) {
    drawCircleLimb(ctx, lxBack, lyBack, 5);
    drawCircleLimb(ctx, rxBack, ryBack, 5);
  } else {
    drawCircleLimb(ctx, lxBack, lyBack, 4.5);
    drawCircleLimb(ctx, lxFront, lyFront, 4.5);
  }
  ctx.beginPath();
  if (isSide) {
    ctx.ellipse(0, 2, 22, 14, 0, 0, Math.PI * 2);
  } else {
    ctx.ellipse(0, 5, 16, 20, 0, 0, Math.PI * 2);
  }
  ctx.fill();
  ctx.stroke();

  if (isSide) {
    drawCircleLimb(ctx, rxBack, ryBack, 5);
    drawCircleLimb(ctx, rxFront, ryFront, 5);
  } else if (facing === 'south') {
    drawCircleLimb(ctx, lxFront, lyFront, 4.5);
    drawCircleLimb(ctx, rxFront, ryFront, 4.5);
  } else {
    drawCircleLimb(ctx, lxFront, lyFront, 4.5);
    drawCircleLimb(ctx, rxFront, ryFront, 4.5);
  }

  drawPigHead(ctx, facing);
  ctx.restore();
}

export const pigAppearance: MobAppearanceSheet = defineMobSpriteSheet({
  drawScale: 1.24,
  footAnchorRatio: 0.34,
  overscan: 1.45,
  render: renderPigFrame,
});
