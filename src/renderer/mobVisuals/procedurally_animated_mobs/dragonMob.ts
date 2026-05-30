import { defineMobSpriteSheet, type MobAppearanceSheet, type RenderFrameParams } from '../spriteSheets';

const BODY_FILL = '#22c55e';
const BELLY_FILL = '#fef08a';
const SPIKE_FILL = '#fbbf24';
const OUTLINE = '#000000';
const EYE_FILL = '#fde047';
const PUPIL_FILL = '#000000';

const DRAGON_CYCLE_SECONDS = 1.256;
const TWO_PI = Math.PI * 2;

interface Angles {
  hip: number;
  knee: number;
  ankle: number;
  yOffset: number;
}

function setStroke(ctx: CanvasRenderingContext2D, width = 1.5): void {
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = width;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
}

function drawFoot(ctx: CanvasRenderingContext2D, facing: 'north' | 'south' | 'east'): void {
  ctx.fillStyle = BODY_FILL;
  setStroke(ctx);
  if (facing === 'east') {
    ctx.beginPath();
    ctx.moveTo(-4, -2);
    ctx.lineTo(-4, 3);
    ctx.bezierCurveTo(-4, 5, 8, 5, 8, 3);
    ctx.lineTo(5, -2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(8, 3); ctx.lineTo(11, 4); ctx.lineTo(8, 1);
    ctx.moveTo(7, 5); ctx.lineTo(10, 6); ctx.lineTo(6, 3);
    ctx.stroke();
    return;
  }
  if (facing === 'north') {
    ctx.beginPath();
    ctx.moveTo(-4.5, -2);
    ctx.lineTo(-5, 3);
    ctx.quadraticCurveTo(-5, 6, 0, 6);
    ctx.quadraticCurveTo(5, 6, 5, 3);
    ctx.lineTo(4.5, -2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    return;
  }
  ctx.beginPath();
  ctx.moveTo(-5, -2);
  ctx.lineTo(-5.5, 4);
  ctx.quadraticCurveTo(-5.5, 8, 0, 8);
  ctx.quadraticCurveTo(5.5, 8, 5.5, 4);
  ctx.lineTo(5, -2);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = SPIKE_FILL;
  setStroke(ctx, 1);
  ctx.beginPath();
  ctx.moveTo(-4, 8); ctx.lineTo(-4, 11); ctx.lineTo(-2, 8);
  ctx.moveTo(0, 8); ctx.lineTo(0, 11.5); ctx.lineTo(1, 8);
  ctx.moveTo(4, 8); ctx.lineTo(4, 11); ctx.lineTo(2, 8);
  ctx.fill();
  ctx.stroke();
}

function drawLeg(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  angles: Angles,
  facing: 'north' | 'south' | 'east',
  rear: boolean,
): void {
  ctx.save();
  ctx.translate(x, y + angles.yOffset);
  ctx.rotate((angles.hip * Math.PI) / 180);
  ctx.fillStyle = BODY_FILL;
  setStroke(ctx);
  ctx.beginPath();
  if (rear) {
    ctx.moveTo(-5, -4);
    ctx.lineTo(5, -4);
    ctx.bezierCurveTo(7, 5, 4, 14, 0, 16);
    ctx.bezierCurveTo(-4, 14, -7, 5, -5, -4);
  } else {
    ctx.moveTo(-4, -3);
    ctx.lineTo(4, -3);
    ctx.bezierCurveTo(6, 4, 3, 12, 0, 14);
    ctx.bezierCurveTo(-3, 12, -6, 4, -4, -3);
  }
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.translate(0, rear ? 12 : 10);
  ctx.rotate((angles.knee * Math.PI) / 180);
  if (rear) {
    ctx.beginPath();
    ctx.roundRect(-3.5, -2, 7, 15, 3.5);
    ctx.fill();
    ctx.stroke();
    ctx.translate(0, 11);
  } else {
    ctx.beginPath();
    ctx.roundRect(-3, -2, 6, 13, 3);
    ctx.fill();
    ctx.stroke();
    ctx.translate(0, 10);
  }

  ctx.rotate((angles.ankle * Math.PI) / 180);
  drawFoot(ctx, facing);
  ctx.restore();
}

function drawWing(ctx: CanvasRenderingContext2D, left: boolean, flap: number): void {
  const dir = left ? -1 : 1;
  const pivotX = left ? -10 : 10;
  const pivotY = -10;
  ctx.save();
  ctx.translate(pivotX, pivotY);
  ctx.rotate((flap * Math.PI) / 180 * (left ? 1 : -1));
  ctx.translate(-pivotX, -pivotY);
  ctx.fillStyle = BELLY_FILL;
  setStroke(ctx);
  ctx.beginPath();
  ctx.moveTo(0, -10);
  ctx.bezierCurveTo(20 * dir, -40, 55 * dir, -45, 75 * dir, -25);
  ctx.bezierCurveTo(55 * dir, -15, 60 * dir, 5, 45 * dir, 5);
  ctx.bezierCurveTo(35 * dir, 15, 15 * dir, 5, 0, -10);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Wing membrane bones/veins (matches the original SVG rig style).
  ctx.beginPath();
  ctx.moveTo(0, -10);
  ctx.bezierCurveTo(20 * dir, -40, 55 * dir, -45, 75 * dir, -25);
  ctx.moveTo(28 * dir, -24);
  ctx.bezierCurveTo(45 * dir, -12, 60 * dir, 5, 45 * dir, 5);
  ctx.moveTo(14 * dir, -15);
  ctx.bezierCurveTo(25 * dir, 0, 15 * dir, 5, 15 * dir, 5);
  ctx.stroke();
  ctx.restore();
}

function drawHead(ctx: CanvasRenderingContext2D, facing: 'north' | 'south' | 'east'): void {
  setStroke(ctx);
  if (facing === 'south') {
    ctx.fillStyle = SPIKE_FILL;
    ctx.beginPath(); ctx.moveTo(-5, -4); ctx.quadraticCurveTo(-12, -12, -20, -18); ctx.quadraticCurveTo(-10, -8, -6, -2); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(5, -4); ctx.quadraticCurveTo(12, -12, 20, -18); ctx.quadraticCurveTo(10, -8, 6, -2); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = BODY_FILL;
    ctx.beginPath(); ctx.arc(0, 0, 11, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-6, 4); ctx.quadraticCurveTo(0, 16, 6, 4); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = OUTLINE;
    ctx.beginPath(); ctx.arc(-2.5, 10, 1, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(2.5, 10, 1, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = EYE_FILL;
    ctx.beginPath(); ctx.ellipse(-4.5, 2, 3, 4, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.ellipse(4.5, 2, 3, 4, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = PUPIL_FILL;
    ctx.beginPath(); ctx.ellipse(-4.5, 2, 0.5, 3, 0, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(4.5, 2, 0.5, 3, 0, 0, Math.PI * 2); ctx.fill();
    return;
  }
  if (facing === 'north') {
    ctx.fillStyle = SPIKE_FILL;
    ctx.beginPath(); ctx.moveTo(-5, -2); ctx.quadraticCurveTo(-12, -10, -22, -14); ctx.quadraticCurveTo(-12, -6, -5, 4); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(5, -2); ctx.quadraticCurveTo(12, -10, 22, -14); ctx.quadraticCurveTo(12, -6, 5, 4); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = BODY_FILL;
    ctx.beginPath(); ctx.arc(0, 0, 11, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = SPIKE_FILL;
    ctx.beginPath();
    ctx.moveTo(-3, 0); ctx.lineTo(0, -6); ctx.lineTo(3, 0); ctx.lineTo(0, 4); ctx.closePath();
    ctx.moveTo(-2, 6); ctx.lineTo(0, 0); ctx.lineTo(2, 6); ctx.lineTo(0, 10); ctx.closePath();
    ctx.fill(); ctx.stroke();
    return;
  }
  ctx.fillStyle = SPIKE_FILL;
  ctx.beginPath(); ctx.moveTo(2, -5); ctx.quadraticCurveTo(-4, -12, -14, -16); ctx.quadraticCurveTo(-4, -8, 2, 0); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.fillStyle = BODY_FILL;
  ctx.beginPath(); ctx.ellipse(0, 0, 10, 11, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(4, -6); ctx.quadraticCurveTo(16, -6, 18, 2); ctx.quadraticCurveTo(16, 8, 2, 8); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.fillStyle = OUTLINE;
  ctx.beginPath(); ctx.arc(14, 0, 1, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.moveTo(18, 2); ctx.quadraticCurveTo(12, 4, 4, 4); ctx.stroke();
  ctx.fillStyle = SPIKE_FILL;
  ctx.beginPath(); ctx.moveTo(-2, -2); ctx.quadraticCurveTo(-10, -10, -22, -14); ctx.quadraticCurveTo(-10, -4, -2, 2); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.fillStyle = EYE_FILL;
  ctx.beginPath(); ctx.ellipse(6, -1, 2.5, 3.5, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  ctx.fillStyle = PUPIL_FILL;
  ctx.beginPath(); ctx.ellipse(6.5, -1, 0.5, 2.5, 0, 0, Math.PI * 2); ctx.fill();
}

function movingLegAngles(phaseRad: number, facing: 'north' | 'south' | 'east'): Angles {
  if (facing === 'east') {
    const hip = Math.sin(phaseRad) * 35;
    const knee = Math.max(0, -Math.cos(phaseRad)) * 40 + 15;
    const ankle = -(hip + knee) + Math.max(0, -Math.cos(phaseRad)) * 25;
    return { hip, knee, ankle, yOffset: 0 };
  }
  return {
    hip: 0,
    knee: 0,
    ankle: 0,
    yOffset: -Math.max(0, Math.cos(phaseRad)) * 8,
  };
}

function idleLegAngles(bounceY: number, facing: 'north' | 'south' | 'east'): Angles {
  if (facing !== 'east') return { hip: 0, knee: 0, ankle: 0, yOffset: -bounceY };
  const d = Math.max(1.1, Math.min(24.9, 23 - bounceY));
  const l1 = 12;
  const l2 = 13;
  const hip = -(Math.acos((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d)) * 180 / Math.PI);
  const knee = 180 - (Math.acos((l1 * l1 + l2 * l2 - d * d) / (2 * l1 * l2)) * 180 / Math.PI);
  return { hip, knee, ankle: -hip - knee, yOffset: 0 };
}

function drawTailAndSpade(
  ctx: CanvasRenderingContext2D,
  facing: 'north' | 'south' | 'east',
  tailWag: number,
): void {
  let endX = 0;
  let endY = 0;
  let endRot = 0;

  ctx.beginPath();
  if (facing === 'south') {
    ctx.moveTo(0, -10);
    ctx.quadraticCurveTo(tailWag, -35, 0, -55);
    endX = 0;
    endY = -55;
    endRot = tailWag * 0.8;
  } else if (facing === 'north') {
    ctx.moveTo(0, 15);
    ctx.quadraticCurveTo(tailWag, 40, 0, 60);
    endX = 0;
    endY = 60;
    endRot = 180 + tailWag * -0.8;
  } else {
    ctx.moveTo(-10, 5);
    ctx.quadraticCurveTo(-25, 5 + tailWag, -45, 10 + tailWag * 0.5);
    endX = -45;
    endY = 10 + tailWag * 0.5;
    endRot = -90 + tailWag * 0.8;
  }

  setStroke(ctx, 8);
  ctx.stroke();
  setStroke(ctx, 5);
  ctx.strokeStyle = BODY_FILL;
  ctx.stroke();

  if (facing !== 'south') {
    ctx.save();
    ctx.translate(0, facing === 'north' ? 1 : 1.5);
    setStroke(ctx, 3.5);
    ctx.beginPath();
    if (facing === 'north') {
      ctx.moveTo(0, 15);
      ctx.quadraticCurveTo(tailWag, 40, 0, 60);
    } else {
      ctx.moveTo(-10, 5);
      ctx.quadraticCurveTo(-25, 5 + tailWag, -45, 10 + tailWag * 0.5);
    }
    ctx.stroke();
    setStroke(ctx, 1.5);
    ctx.strokeStyle = BELLY_FILL;
    ctx.stroke();
    ctx.restore();
  }

  ctx.save();
  ctx.translate(endX, endY);
  ctx.rotate((endRot * Math.PI) / 180);
  ctx.fillStyle = BODY_FILL;
  setStroke(ctx);
  ctx.beginPath();
  ctx.moveTo(0, -8);
  ctx.lineTo(5, 4);
  ctx.lineTo(0, 1);
  ctx.lineTo(-5, 4);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

function drawNeck(
  ctx: CanvasRenderingContext2D,
  facing: 'north' | 'south' | 'east',
  bounceY: number,
): { headX: number; headY: number } {
  let bodyX = 0;
  let bodyY = -8 + bounceY;
  let headX = 0;
  let headY = -46 + bounceY;
  if (facing === 'east') {
    bodyX = 14;
    bodyY = -5 + bounceY;
    headX = 32;
    headY = -22 + bounceY;
  } else if (facing === 'north') {
    bodyY = -15 + bounceY;
  }
  const controlX = (bodyX + headX) / 2 + (facing === 'east' ? 8 : 0);
  const controlY = (bodyY + headY) / 2 + (facing === 'east' ? 10 : 0);

  let nboStartX = 0;
  let nboStartY = 0;
  let nboCtrlX = 0;
  let nboCtrlY = 0;
  let nboEndX = 0;
  let nboEndY = 0;
  let neckBellyWidth = 0;
  let drawNeckBelly = false;
  if (facing === 'east') {
    nboStartX = 2;
    nboStartY = 4.5;
    nboCtrlX = 5;
    nboCtrlY = 6;
    nboEndX = 4.5;
    nboEndY = 4.5;
    neckBellyWidth = 2.5;
    drawNeckBelly = true;
  } else if (facing === 'south') {
    neckBellyWidth = 6;
    drawNeckBelly = true;
  }

  ctx.beginPath();
  ctx.moveTo(bodyX, bodyY);
  ctx.quadraticCurveTo(controlX, controlY, headX, headY);
  setStroke(ctx, 16);
  ctx.stroke();
  setStroke(ctx, 12);
  ctx.strokeStyle = BODY_FILL;
  ctx.stroke();

  if (drawNeckBelly) {
    ctx.beginPath();
    ctx.moveTo(bodyX + nboStartX, bodyY + nboStartY);
    ctx.quadraticCurveTo(controlX + nboCtrlX, controlY + nboCtrlY, headX + nboEndX, headY + nboEndY);
    setStroke(ctx, neckBellyWidth);
    ctx.strokeStyle = BELLY_FILL;
    ctx.stroke();
  }

  return { headX, headY };
}

function drawBackSpikes(ctx: CanvasRenderingContext2D, facing: 'north' | 'south' | 'east', bounceY: number): void {
  if (facing === 'south') return;
  ctx.save();
  ctx.translate(0, bounceY);
  if (facing === 'east') ctx.rotate((10 * Math.PI) / 180);
  ctx.fillStyle = SPIKE_FILL;
  setStroke(ctx, 1.5);
  ctx.beginPath();
  if (facing === 'east') {
    ctx.moveTo(-18, -8); ctx.lineTo(-24, -15); ctx.lineTo(-12, -12);
    ctx.lineTo(-18, -20); ctx.lineTo(-6, -16);
  } else {
    ctx.moveTo(-3, -15); ctx.lineTo(0, -20); ctx.lineTo(3, -15);
    ctx.moveTo(-4, -5); ctx.lineTo(0, -10); ctx.lineTo(4, -5);
    ctx.moveTo(-3, 5); ctx.lineTo(0, 0); ctx.lineTo(3, 5);
    ctx.moveTo(-2, 15); ctx.lineTo(0, 10); ctx.lineTo(2, 15);
  }
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

function drawBody(ctx: CanvasRenderingContext2D, facing: 'north' | 'south' | 'east', bounceY: number): void {
  const side = facing === 'east';
  const rx = side ? 24 : 14;
  const ry = side ? 14 : 24;
  const rot = side ? 10 : 0;
  ctx.save();
  ctx.rotate((rot * Math.PI) / 180);

  // Base body fill.
  ctx.fillStyle = BODY_FILL;
  ctx.beginPath();
  ctx.ellipse(0, bounceY, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();

  // Belly fill must be clipped to the body silhouette to match SVG behavior.
  ctx.save();
  ctx.beginPath();
  ctx.ellipse(0, bounceY, rx, ry, 0, 0, Math.PI * 2);
  ctx.clip();
  if (side) {
    ctx.fillStyle = BELLY_FILL;
    ctx.beginPath();
    ctx.ellipse(0, bounceY + 18, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
  } else if (facing === 'south') {
    ctx.fillStyle = BELLY_FILL;
    ctx.beginPath();
    ctx.ellipse(0, bounceY, 4, ry, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  setStroke(ctx);
  ctx.beginPath();
  ctx.ellipse(0, bounceY, rx, ry, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}

function renderDragonFrame({ ctx, size, facing, action, phase }: RenderFrameParams): void {
  const moving = action === 'moving';
  const phaseRad = phase * TWO_PI;
  const bounceY = moving ? Math.abs(Math.sin(phaseRad * 1)) * -3 : Math.sin(phaseRad * 1.25) * 2;
  const bodyRotation = moving ? Math.sin(phaseRad * (facing === 'east' ? 1 : 2)) * 4 : 0;
  const wingFlap = moving ? Math.sin(phaseRad * 1) * 25 : Math.sin(phaseRad * 1.665) * 8;
  const tailWag = moving ? Math.sin(phaseRad * 1.5) * 25 : Math.sin(phaseRad * 2.0) * 8;

  const fL = moving ? movingLegAngles(phaseRad, facing) : idleLegAngles(bounceY, facing);
  const bR = moving ? movingLegAngles(phaseRad, facing) : idleLegAngles(bounceY, facing);
  const fR = moving ? movingLegAngles(phaseRad + Math.PI, facing) : idleLegAngles(bounceY, facing);
  const bL = moving ? movingLegAngles(phaseRad + Math.PI, facing) : idleLegAngles(bounceY, facing);

  let legFL: [number, number];
  let legFR: [number, number];
  let legBL: [number, number];
  let legBR: [number, number];
  if (facing === 'east') {
    legFL = [12, 4 + bounceY];
    legFR = [6, 4 + bounceY];
    legBL = [-10, 4 + bounceY];
    legBR = [-16, 4 + bounceY];
  } else {
    legFL = [-10, 10 + bounceY];
    legFR = [10, 10 + bounceY];
    legBL = [-12, -4 + bounceY];
    legBR = [12, -4 + bounceY];
  }

  ctx.save();
  ctx.scale(size / 100, size / 100);
  ctx.rotate((bodyRotation * Math.PI) / 180);

  const leftWingFront = facing === 'east';
  const rightWingFront = false;
  if (!leftWingFront) drawWing(ctx, true, wingFlap);
  if (!rightWingFront) drawWing(ctx, false, wingFlap);

  drawTailAndSpade(ctx, facing, tailWag);

  if (facing === 'north') {
    drawLeg(ctx, legFL[0], legFL[1], fL, facing, false);
    drawLeg(ctx, legFR[0], legFR[1], fR, facing, false);
    drawLeg(ctx, legBL[0], legBL[1], bL, facing, true);
    drawLeg(ctx, legBR[0], legBR[1], bR, facing, true);
  } else if (facing === 'south') {
    drawLeg(ctx, legBL[0], legBL[1], bL, facing, true);
    drawLeg(ctx, legBR[0], legBR[1], bR, facing, true);
  } else {
    drawLeg(ctx, legFL[0], legFL[1], fL, facing, false);
    drawLeg(ctx, legBL[0], legBL[1], bL, facing, true);
  }

  const head = drawNeck(ctx, facing, bounceY);
  drawBackSpikes(ctx, facing, bounceY);
  drawBody(ctx, facing, bounceY);

  if (facing === 'south') {
    drawLeg(ctx, legFL[0], legFL[1], fL, facing, false);
    drawLeg(ctx, legFR[0], legFR[1], fR, facing, false);
  } else if (facing === 'east') {
    drawLeg(ctx, legFR[0], legFR[1], fR, facing, false);
    drawLeg(ctx, legBR[0], legBR[1], bR, facing, true);
  }

  if (leftWingFront) drawWing(ctx, true, wingFlap);
  if (rightWingFront) drawWing(ctx, false, wingFlap);

  ctx.save();
  ctx.translate(head.headX, head.headY);
  if (facing === 'east') ctx.rotate((15 * Math.PI) / 180);
  drawHead(ctx, facing);
  ctx.restore();

  ctx.restore();
}

export const dragonAppearance: MobAppearanceSheet = defineMobSpriteSheet({
  drawScale: 1.0,
  footAnchorRatio: 0.5,
  cycleSeconds: DRAGON_CYCLE_SECONDS,
  overscan: 1.5,
  render: renderDragonFrame,
});
