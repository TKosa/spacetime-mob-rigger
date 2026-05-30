import { defineMobSpriteSheet, type MobAppearanceSheet, type RenderFrameParams } from '../spriteSheets';

const BEAR_BODY = '#78350f';
const BEAR_STROKE = '#451a03';
const BEAR_MUZZLE = '#b45309';
const BEAR_EYE = '#000000';
const BEAR_EYE_GLINT = '#ffffff';
const BEAR_CYCLE_SECONDS = 0.9;

function setStroke(ctx: CanvasRenderingContext2D): void {
  ctx.strokeStyle = BEAR_STROKE;
  ctx.lineWidth = 1.2;
  ctx.lineJoin = 'round';
}

function drawFootPad(ctx: CanvasRenderingContext2D): void {
  ctx.beginPath();
  ctx.moveTo(-5.5, -1.5);
  ctx.lineTo(-5.5, 2);
  ctx.bezierCurveTo(-5.5, 4.5, 7.5, 4.5, 7.5, 2);
  ctx.lineTo(5.5, -1.5);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
}

function drawLimb(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  hipDeg: number,
  kneeDeg: number,
  ankleDeg: number,
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate((hipDeg * Math.PI) / 180);

  ctx.fillStyle = BEAR_BODY;
  setStroke(ctx);
  ctx.beginPath();
  ctx.roundRect(-5, -3, 10, 15, 5);
  ctx.fill();
  ctx.stroke();

  ctx.translate(0, 10);
  ctx.rotate((kneeDeg * Math.PI) / 180);
  ctx.beginPath();
  ctx.roundRect(-4.5, -2, 9, 13, 4.5);
  ctx.fill();
  ctx.stroke();

  ctx.translate(0, 9);
  ctx.rotate((ankleDeg * Math.PI) / 180);
  drawFootPad(ctx);
  ctx.restore();
}

function drawHeadSouth(ctx: CanvasRenderingContext2D): void {
  ctx.fillStyle = BEAR_BODY;
  setStroke(ctx);
  ctx.beginPath(); ctx.arc(-11, 4, 5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  ctx.beginPath(); ctx.arc(11, 4, 5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  ctx.fillStyle = BEAR_STROKE;
  ctx.beginPath(); ctx.arc(-11, 4, 2.5, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(11, 4, 2.5, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = BEAR_BODY;
  ctx.beginPath(); ctx.arc(0, 14, 14, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  ctx.fillStyle = BEAR_MUZZLE;
  ctx.beginPath(); ctx.ellipse(0, 20, 7, 5.5, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  ctx.fillStyle = BEAR_EYE;
  ctx.beginPath(); ctx.ellipse(0, 17, 3.5, 2.5, 0, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(-5.5, 12, 2.2, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(5.5, 12, 2.2, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = BEAR_EYE_GLINT;
  ctx.beginPath(); ctx.arc(-6, 11.5, 0.8, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(5, 11.5, 0.8, 0, Math.PI * 2); ctx.fill();
}

function drawHeadNorth(ctx: CanvasRenderingContext2D): void {
  ctx.fillStyle = BEAR_BODY;
  setStroke(ctx);
  ctx.beginPath(); ctx.arc(-11, -22, 5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  ctx.beginPath(); ctx.arc(11, -22, 5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  ctx.beginPath(); ctx.arc(0, -14, 14, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
}

function drawHeadEast(ctx: CanvasRenderingContext2D): void {
  ctx.fillStyle = BEAR_BODY;
  setStroke(ctx);
  ctx.beginPath(); ctx.arc(11, -10, 5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  ctx.beginPath(); ctx.arc(18, 0, 14, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  ctx.beginPath(); ctx.arc(9, -2, 5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  ctx.fillStyle = BEAR_STROKE;
  ctx.beginPath(); ctx.arc(9, -2, 2.5, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = BEAR_MUZZLE;
  ctx.beginPath(); ctx.ellipse(29, 4, 6, 5.5, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  ctx.fillStyle = BEAR_EYE;
  ctx.beginPath(); ctx.arc(33, 2, 2.2, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(22, -4, 2.2, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = BEAR_EYE_GLINT;
  ctx.beginPath(); ctx.arc(22.5, -4.5, 0.8, 0, Math.PI * 2); ctx.fill();
}

function drawTail(ctx: CanvasRenderingContext2D, facing: 'north' | 'south' | 'east', wag: number): void {
  ctx.fillStyle = BEAR_BODY;
  setStroke(ctx);
  ctx.beginPath();
  if (facing === 'south') {
    ctx.arc(wag, -16, 4, 0, Math.PI * 2);
  } else if (facing === 'north') {
    ctx.arc(wag, 26, 4, 0, Math.PI * 2);
  } else {
    ctx.arc(-20, 2 + wag, 4, 0, Math.PI * 2);
  }
  ctx.fill();
  ctx.stroke();
}

interface LimbAngles {
  hip: number;
  knee: number;
  ankle: number;
  yOffset: number;
}

function movingAngles(phase: number, sideView: boolean): LimbAngles {
  if (sideView) {
    const hip = Math.sin(phase) * 25;
    const knee = Math.max(0, -Math.cos(phase)) * 40 + 35;
    const air = Math.max(0, -Math.cos(phase));
    const ankle = -(hip + knee) + air * 35;
    return { hip, knee, ankle, yOffset: 0 };
  }
  return {
    hip: 0,
    knee: 0,
    ankle: 0,
    yOffset: -Math.max(0, Math.cos(phase)) * 6,
  };
}

function idleAngles(bounceY: number, sideView: boolean): LimbAngles {
  if (!sideView) {
    return { hip: 0, knee: 0, ankle: 0, yOffset: -bounceY };
  }
  const baseD = 17;
  const d = baseD - bounceY;
  const l1 = 10;
  const l2 = 9;
  const clampedD = Math.max(Math.abs(l1 - l2) + 0.1, Math.min(l1 + l2 - 0.1, d));
  const cosK = (l1 * l1 + l2 * l2 - clampedD * clampedD) / (2 * l1 * l2);
  const kneeInner = Math.acos(cosK) * (180 / Math.PI);
  const knee = 180 - kneeInner;
  const cosH = (l1 * l1 + clampedD * clampedD - l2 * l2) / (2 * l1 * clampedD);
  const hipOffset = Math.acos(cosH) * (180 / Math.PI);
  return {
    hip: -hipOffset,
    knee,
    ankle: hipOffset - knee,
    yOffset: 0,
  };
}

function drawBody(ctx: CanvasRenderingContext2D, sideView: boolean, bounceY: number): void {
  ctx.fillStyle = BEAR_BODY;
  setStroke(ctx);
  ctx.beginPath();
  if (sideView) {
    ctx.ellipse(0, 2 + bounceY, 22, 15, 0, 0, Math.PI * 2);
  } else {
    ctx.ellipse(0, 5 + bounceY, 18, 22, 0, 0, Math.PI * 2);
  }
  ctx.fill();
  ctx.stroke();
}

function renderBearFrame({ ctx, size, facing, action, phase }: RenderFrameParams): void {
  const s = size / 100;
  const moving = action === 'moving';
  const sideView = facing === 'east';
  const twoPi = Math.PI * 2;
  const phaseRad = phase * twoPi;

  const bounceY = moving ? Math.abs(Math.sin(phaseRad * 2)) * -2 : Math.sin(phaseRad) * 1.5;
  const tilt = moving ? Math.sin(phaseRad * (sideView ? 1 : 2)) * 4 : 0;
  const limbSwing = moving ? Math.sin(phaseRad) * 10 : 0;
  const tailWag = Math.sin(phaseRad * 0.6) * 3;

  const hL = moving ? movingAngles(phaseRad + Math.PI, sideView) : idleAngles(bounceY, sideView);
  const hR = moving ? movingAngles(phaseRad, sideView) : idleAngles(bounceY, sideView);
  const fL = moving ? movingAngles(phaseRad + Math.PI, sideView) : idleAngles(bounceY, sideView);
  const fR = moving ? movingAngles(phaseRad, sideView) : idleAngles(bounceY, sideView);
  const northLegShift = 0.5;

  let lxFront = 0; let rxFront = 0; let lyFront = 0; let ryFront = 0;
  let lxBack = 0; let rxBack = 0; let lyBack = 0; let ryBack = 0;
  if (sideView) {
    lxFront = 8; rxFront = 12; lyFront = 6; ryFront = 8;
    lxBack = -12; rxBack = -8; lyBack = 6; ryBack = 8;
  } else if (facing === 'south') {
    lxFront = -10; rxFront = 10;
    lyFront = 12 + (moving ? limbSwing : 0);
    ryFront = 12 - (moving ? limbSwing : 0);
    lxBack = -12; rxBack = 12;
    lyBack = -4 - (moving ? limbSwing : 0);
    ryBack = -4 + (moving ? limbSwing : 0);
  } else {
    lxFront = -13; rxFront = 13;
    lyFront = -8 + (moving ? limbSwing * northLegShift : 0);
    ryFront = -8 - (moving ? limbSwing * northLegShift : 0);
    lxBack = -12; rxBack = 12;
    lyBack = 14 - (moving ? limbSwing * northLegShift : 0);
    ryBack = 14 + (moving ? limbSwing * northLegShift : 0);
  }
  lyFront += bounceY; ryFront += bounceY; lyBack += bounceY; ryBack += bounceY;

  ctx.save();
  ctx.rotate((tilt * Math.PI) / 180);
  ctx.scale(s, s);

  drawTail(ctx, facing, tailWag);

  // Behind layer
  if (sideView) {
    drawLimb(ctx, lxBack, lyBack + fL.yOffset, fL.hip, fL.knee, fL.ankle);
    drawLimb(ctx, lxFront, lyFront + hL.yOffset, hL.hip, hL.knee, hL.ankle);
  } else if (facing === 'south') {
    drawLimb(ctx, lxBack, lyBack + fL.yOffset, fL.hip, fL.knee, fL.ankle);
    drawLimb(ctx, rxBack, ryBack + fR.yOffset, fR.hip, fR.knee, fR.ankle);
  } else {
    drawLimb(ctx, lxBack, lyBack + fL.yOffset * northLegShift, fL.hip, fL.knee, fL.ankle);
    drawLimb(ctx, rxBack, ryBack + fR.yOffset * northLegShift, fR.hip, fR.knee, fR.ankle);
    drawLimb(ctx, lxFront, lyFront + hL.yOffset * northLegShift, hL.hip, hL.knee, hL.ankle);
    drawLimb(ctx, rxFront, ryFront + hR.yOffset * northLegShift, hR.hip, hR.knee, hR.ankle);
  }

  drawBody(ctx, sideView, bounceY);

  // Front layer
  if (sideView) {
    drawLimb(ctx, rxBack, ryBack + fR.yOffset, fR.hip, fR.knee, fR.ankle);
    drawLimb(ctx, rxFront, ryFront + hR.yOffset, hR.hip, hR.knee, hR.ankle);
  } else if (facing === 'south') {
    drawLimb(ctx, lxFront, lyFront + hL.yOffset, hL.hip, hL.knee, hL.ankle);
    drawLimb(ctx, rxFront, ryFront + hR.yOffset, hR.hip, hR.knee, hR.ankle);
  }

  ctx.save();
  ctx.translate(0, bounceY);
  if (facing === 'south') drawHeadSouth(ctx);
  else if (facing === 'north') drawHeadNorth(ctx);
  else drawHeadEast(ctx);
  ctx.restore();

  ctx.restore();
}

export const bearAppearance: MobAppearanceSheet = defineMobSpriteSheet({
  drawScale: 1.35,
  footAnchorRatio: 0.36,
  cycleSeconds: BEAR_CYCLE_SECONDS,
  overscan: 1.55,
  render: renderBearFrame,
});
