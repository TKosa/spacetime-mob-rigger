import { defineMobSpriteSheet, type MobAppearanceSheet, type RenderFrameParams } from '../spriteSheets';

const FUR = '#3e2723';
const FUR_DARK = '#1b120a';
const SKIN = '#6d4c41';
const EYE = '#000000';
const SASQUATCH_CYCLE_SECONDS = 1.0;

function setStroke(ctx: CanvasRenderingContext2D): void {
  ctx.strokeStyle = FUR_DARK;
  ctx.lineWidth = 1.2;
  ctx.lineJoin = 'round';
}

function drawArmLimb(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  shoulderDeg: number,
  elbowDeg: number,
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate((shoulderDeg * Math.PI) / 180);
  ctx.fillStyle = FUR;
  setStroke(ctx);
  ctx.beginPath();
  ctx.roundRect(-4, -3, 8, 18, 4);
  ctx.fill();
  ctx.stroke();
  ctx.translate(0, 13);
  ctx.rotate((elbowDeg * Math.PI) / 180);
  ctx.beginPath();
  ctx.roundRect(-3.5, -2, 7, 15, 3.5);
  ctx.fill();
  ctx.stroke();
  ctx.translate(0, 11);
  ctx.fillStyle = SKIN;
  ctx.strokeStyle = FUR;
  ctx.beginPath();
  ctx.arc(0, 2, 4, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

function drawFootShape(ctx: CanvasRenderingContext2D, facing: 'north' | 'south' | 'east'): void {
  ctx.fillStyle = SKIN;
  ctx.strokeStyle = FUR;
  if (facing === 'south') {
    ctx.beginPath();
    ctx.moveTo(-5.5, -2);
    ctx.lineTo(-6, 4);
    ctx.quadraticCurveTo(-6, 8, 0, 8);
    ctx.quadraticCurveTo(6, 8, 6, 4);
    ctx.lineTo(5.5, -2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-3, 5); ctx.lineTo(-3, 8); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, 5); ctx.lineTo(0, 8); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(3, 5); ctx.lineTo(3, 8); ctx.stroke();
    return;
  }
  if (facing === 'north') {
    ctx.beginPath();
    ctx.moveTo(-5, -2);
    ctx.lineTo(-5.5, 3);
    ctx.quadraticCurveTo(-5.5, 6, 0, 6);
    ctx.quadraticCurveTo(5.5, 6, 5.5, 3);
    ctx.lineTo(5, -2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    return;
  }
  ctx.beginPath();
  ctx.moveTo(-4, -2);
  ctx.lineTo(-4, 3);
  ctx.bezierCurveTo(-4, 5, 8, 5, 8, 3);
  ctx.lineTo(5, -2);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
}

function drawLegLimb(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  hipDeg: number,
  kneeDeg: number,
  ankleDeg: number,
  facing: 'north' | 'south' | 'east',
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate((hipDeg * Math.PI) / 180);
  ctx.fillStyle = FUR;
  setStroke(ctx);
  ctx.beginPath();
  ctx.roundRect(-4.5, -3, 9, 16, 4.5);
  ctx.fill();
  ctx.stroke();
  ctx.translate(0, 11);
  ctx.rotate((kneeDeg * Math.PI) / 180);
  ctx.beginPath();
  ctx.roundRect(-4, -2, 8, 16, 4);
  ctx.fill();
  ctx.stroke();
  ctx.translate(0, 12);
  ctx.rotate((ankleDeg * Math.PI) / 180);
  drawFootShape(ctx, facing);
  ctx.restore();
}

function drawHeadSouth(ctx: CanvasRenderingContext2D): void {
  ctx.fillStyle = FUR;
  setStroke(ctx);
  ctx.beginPath();
  ctx.ellipse(0, -24, 12, 14, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = SKIN;
  ctx.beginPath();
  ctx.ellipse(0, -22, 9, 9, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(-9, -22);
  ctx.bezierCurveTo(-9, -30, 9, -30, 9, -22);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = FUR_DARK;
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(-7, -25); ctx.quadraticCurveTo(0, -22, 7, -25); ctx.stroke();
  ctx.fillStyle = EYE;
  ctx.beginPath(); ctx.arc(-3.5, -22, 1.5, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(3.5, -22, 1.5, 0, Math.PI * 2); ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.moveTo(-3, -18); ctx.quadraticCurveTo(0, -16, 3, -18); ctx.stroke();
  ctx.lineWidth = 1;
  ctx.beginPath(); ctx.moveTo(-2, -15); ctx.quadraticCurveTo(0, -14, 2, -15); ctx.stroke();
}

function drawHeadNorth(ctx: CanvasRenderingContext2D): void {
  ctx.fillStyle = FUR;
  setStroke(ctx);
  ctx.beginPath();
  ctx.ellipse(0, -24, 12, 14, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
}

function drawHeadEast(ctx: CanvasRenderingContext2D): void {
  ctx.fillStyle = FUR;
  setStroke(ctx);
  ctx.beginPath();
  ctx.ellipse(6, -22, 11, 13, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = SKIN;
  ctx.beginPath();
  ctx.moveTo(6, -32);
  ctx.bezierCurveTo(16, -32, 18, -20, 14, -12);
  ctx.bezierCurveTo(10, -12, 6, -15, 6, -20);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = FUR_DARK;
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(12, -28); ctx.quadraticCurveTo(16, -26, 17, -24); ctx.stroke();
  ctx.fillStyle = EYE;
  ctx.beginPath(); ctx.arc(14, -23, 1.5, 0, Math.PI * 2); ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.moveTo(17, -19); ctx.quadraticCurveTo(18, -18, 16, -16); ctx.stroke();
  ctx.lineWidth = 1;
  ctx.beginPath(); ctx.moveTo(15, -14); ctx.lineTo(12, -14); ctx.stroke();
}

interface Angles {
  hip: number;
  knee: number;
  ankle: number;
  yOffset: number;
}

function movingLegAngles(phase: number, sideView: boolean): Angles {
  if (sideView) {
    const hip = Math.sin(phase) * 30;
    const knee = Math.max(0, -Math.cos(phase)) * 45 + 10;
    const air = Math.max(0, -Math.cos(phase));
    return { hip, knee, ankle: -(hip + knee) + air * 25, yOffset: 0 };
  }
  return { hip: 0, knee: 0, ankle: 0, yOffset: -Math.max(0, Math.cos(phase)) * 8 };
}

function movingArmAngles(phase: number, sideView: boolean): Angles {
  if (sideView) {
    const shoulder = Math.sin(phase) * 25;
    const elbow = Math.abs(Math.sin(phase)) * -15 - 5;
    return { hip: shoulder, knee: elbow, ankle: 0, yOffset: 0 };
  }
  return { hip: Math.sin(phase) * 10, knee: -5, ankle: 0, yOffset: 0 };
}

function idleLegAngles(bounceY: number, sideView: boolean): Angles {
  if (!sideView) return { hip: 0, knee: 0, ankle: 0, yOffset: -bounceY };
  const baseD = 23;
  const d = baseD - bounceY;
  const l1 = 11;
  const l2 = 12;
  const clampedD = Math.max(Math.abs(l1 - l2) + 0.1, Math.min(l1 + l2 - 0.1, d));
  const cosK = (l1 * l1 + l2 * l2 - clampedD * clampedD) / (2 * l1 * l2);
  const kneeInner = Math.acos(cosK) * (180 / Math.PI);
  const knee = 180 - kneeInner;
  const cosH = (l1 * l1 + clampedD * clampedD - l2 * l2) / (2 * l1 * clampedD);
  const hipOffset = Math.acos(cosH) * (180 / Math.PI);
  return { hip: -hipOffset, knee, ankle: hipOffset - knee, yOffset: 0 };
}

function drawBody(ctx: CanvasRenderingContext2D, sideView: boolean, bounceY: number): void {
  ctx.fillStyle = FUR;
  setStroke(ctx);
  ctx.beginPath();
  if (sideView) {
    ctx.save();
    ctx.rotate((10 * Math.PI) / 180);
    ctx.ellipse(0, bounceY, 14, 24, 0, 0, Math.PI * 2);
    ctx.restore();
  } else {
    ctx.ellipse(0, bounceY, 18, 24, 0, 0, Math.PI * 2);
  }
  ctx.fill();
  ctx.stroke();
}

function renderSasquatchFrame({ ctx, size, facing, action, phase }: RenderFrameParams): void {
  const s = size / 100;
  const moving = action === 'moving';
  const sideView = facing === 'east';
  const p = phase * Math.PI * 2;

  const bounceY = moving ? Math.abs(Math.sin(p * 2)) * -3 : Math.sin(p) * 1.5;
  const tilt = moving ? Math.sin(p * (sideView ? 1 : 2)) * 3 : 0;

  const lLeg = moving ? movingLegAngles(p, sideView) : idleLegAngles(bounceY, sideView);
  const rLeg = moving ? movingLegAngles(p + Math.PI, sideView) : idleLegAngles(bounceY, sideView);
  const lArm = moving ? movingArmAngles(p + Math.PI, sideView) : { hip: sideView ? 0 : 5, knee: sideView ? -10 : -5, ankle: 0, yOffset: 0 };
  const rArm = moving ? movingArmAngles(p, sideView) : { hip: sideView ? 0 : 5, knee: sideView ? -10 : -5, ankle: 0, yOffset: 0 };

  let lxArm: number; let rxArm: number; let lyArm: number; let ryArm: number;
  let lxLeg: number; let rxLeg: number; let lyLeg: number; let ryLeg: number;
  if (sideView) {
    lxArm = 2; rxArm = -2; lyArm = -12; ryArm = -12;
    lxLeg = 2; rxLeg = -2; lyLeg = 14; ryLeg = 14;
  } else {
    lxArm = -15; rxArm = 15; lyArm = -10; ryArm = -10;
    lxLeg = -8; rxLeg = 8; lyLeg = 14; ryLeg = 14;
  }
  lyArm += bounceY; ryArm += bounceY; lyLeg += bounceY; ryLeg += bounceY;

  ctx.save();
  ctx.rotate((tilt * Math.PI) / 180);
  ctx.scale(s, s);

  // Behind layer
  if (sideView) {
    drawArmLimb(ctx, lxArm, lyArm + lArm.yOffset, lArm.hip, lArm.knee);
    drawLegLimb(ctx, lxLeg, lyLeg + lLeg.yOffset, lLeg.hip, lLeg.knee, lLeg.ankle, facing);
  } else if (facing === 'south') {
    drawLegLimb(ctx, lxLeg, lyLeg + lLeg.yOffset, lLeg.hip, lLeg.knee, lLeg.ankle, facing);
    drawLegLimb(ctx, rxLeg, ryLeg + rLeg.yOffset, rLeg.hip, rLeg.knee, rLeg.ankle, facing);
  } else {
    drawArmLimb(ctx, lxArm, lyArm + lArm.yOffset, lArm.hip, lArm.knee);
    drawArmLimb(ctx, rxArm, ryArm + rArm.yOffset, rArm.hip, rArm.knee);
    drawLegLimb(ctx, lxLeg, lyLeg + lLeg.yOffset, lLeg.hip, lLeg.knee, lLeg.ankle, facing);
    drawLegLimb(ctx, rxLeg, ryLeg + rLeg.yOffset, rLeg.hip, rLeg.knee, rLeg.ankle, facing);
  }

  drawBody(ctx, sideView, bounceY);

  // Front layer
  if (sideView) {
    drawArmLimb(ctx, rxArm, ryArm + rArm.yOffset, rArm.hip, rArm.knee);
    drawLegLimb(ctx, rxLeg, ryLeg + rLeg.yOffset, rLeg.hip, rLeg.knee, rLeg.ankle, facing);
  } else if (facing === 'south') {
    drawArmLimb(ctx, lxArm, lyArm + lArm.yOffset, lArm.hip, lArm.knee);
    drawArmLimb(ctx, rxArm, ryArm + rArm.yOffset, rArm.hip, rArm.knee);
  }

  ctx.save();
  ctx.translate(0, bounceY);
  if (facing === 'south') drawHeadSouth(ctx);
  else if (facing === 'north') drawHeadNorth(ctx);
  else drawHeadEast(ctx);
  ctx.restore();

  ctx.restore();
}

export const sasquatchAppearance: MobAppearanceSheet = defineMobSpriteSheet({
  drawScale: 1.38,
  footAnchorRatio: 0.43,
  cycleSeconds: SASQUATCH_CYCLE_SECONDS,
  overscan: 1.6,
  render: renderSasquatchFrame,
});
