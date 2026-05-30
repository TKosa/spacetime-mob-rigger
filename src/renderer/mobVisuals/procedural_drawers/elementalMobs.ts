export function drawCrimsonSunProcedural(
  ctx: CanvasRenderingContext2D,
  centerX: number,
  centerY: number,
  size: number,
  alpha: number,
  rotation: number = 0
): void {
  const visualRotation = rotation - 135;
  const spikeOuter = size * 0.38;
  const spikeInner = size * 0.23;
  const coreR = size * 0.16;
  const bodyR = size * 0.26;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(centerX, centerY);
  ctx.rotate((visualRotation * Math.PI) / 180);
  ctx.translate(-centerX, -centerY);
  ctx.shadowColor = 'rgba(127, 29, 29, 0.9)';
  ctx.shadowBlur = size * 0.3;
  ctx.beginPath();
  for (let i = 0; i < 16; i += 1) {
    const angle = (i * Math.PI) / 8;
    const r = i % 2 === 0 ? spikeOuter : spikeInner;
    const x = centerX + Math.cos(angle) * r;
    const y = centerY + Math.sin(angle) * r;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.fillStyle = 'rgba(127, 29, 29, 0.72)';
  ctx.fill();
  ctx.beginPath();
  ctx.arc(centerX, centerY, bodyR, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(153, 27, 27, 0.9)';
  ctx.fill();
  ctx.beginPath();
  ctx.arc(centerX, centerY, coreR, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(248, 113, 113, 0.72)';
  ctx.fill();
  ctx.beginPath();
  ctx.arc(centerX + size * 0.18, centerY + size * 0.18, size * 0.08, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.95)';
  ctx.fill();
  ctx.restore();
}

export function drawPrismHaloProcedural(
  ctx: CanvasRenderingContext2D,
  centerX: number,
  centerY: number,
  size: number,
  alpha: number,
  rotation: number = 0
): void {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(centerX, centerY);
  ctx.rotate((rotation * Math.PI) / 180);
  ctx.translate(-centerX, -centerY);
  ctx.shadowColor = 'rgba(45, 212, 191, 0.9)';
  ctx.shadowBlur = size * 0.32;
  ctx.beginPath();
  ctx.arc(centerX, centerY, size * 0.37, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(12, 74, 110, 0.3)';
  ctx.fill();
  ctx.lineWidth = size * 0.06;
  ctx.strokeStyle = 'rgba(103, 232, 249, 0.8)';
  ctx.stroke();
  for (let i = 0; i < 6; i += 1) {
    const angle = -Math.PI / 2 + i * (Math.PI / 3);
    const r = size * 0.24;
    const px = centerX + Math.cos(angle) * r;
    const py = centerY + Math.sin(angle) * r;
    ctx.beginPath();
    ctx.arc(px, py, size * 0.05, 0, Math.PI * 2);
    ctx.fillStyle = i === 0 ? 'rgba(125, 211, 252, 1)' : 'rgba(186, 230, 253, 0.8)';
    ctx.fill();
  }
  ctx.restore();
}

export function drawVoidEyeProcedural(
  ctx: CanvasRenderingContext2D,
  centerX: number,
  centerY: number,
  size: number,
  alpha: number,
  rotation: number = 0
): void {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(centerX, centerY);
  ctx.rotate((rotation * Math.PI) / 180);
  ctx.translate(-centerX, -centerY);
  ctx.shadowColor = 'rgba(196, 181, 253, 0.75)';
  ctx.shadowBlur = size * 0.3;
  ctx.beginPath();
  ctx.arc(centerX, centerY, size * 0.36, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(30, 27, 75, 0.72)';
  ctx.fill();
  ctx.beginPath();
  ctx.arc(centerX, centerY, size * 0.2, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(0, 0, 0, 0.88)';
  ctx.fill();
  const eyeX = centerX;
  const eyeY = centerY - size * 0.26;
  ctx.beginPath();
  ctx.arc(eyeX, eyeY, size * 0.09, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(233, 213, 255, 0.95)';
  ctx.fill();
  ctx.beginPath();
  ctx.arc(eyeX, eyeY - size * 0.045, size * 0.045, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(0, 0, 0, 0.9)';
  ctx.fill();
  ctx.restore();
}

export function drawSolarFloretProcedural(
  ctx: CanvasRenderingContext2D,
  centerX: number,
  centerY: number,
  size: number,
  alpha: number,
  rotation: number = 0
): void {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(centerX, centerY);
  ctx.rotate((rotation * Math.PI) / 180);
  ctx.translate(-centerX, -centerY);
  ctx.shadowColor = 'rgba(251, 191, 36, 0.9)';
  ctx.shadowBlur = size * 0.34;
  for (let i = 0; i < 8; i += 1) {
    const angle = -Math.PI / 2 + i * (Math.PI / 4);
    const px = centerX + Math.cos(angle) * size * 0.19;
    const py = centerY + Math.sin(angle) * size * 0.19;
    ctx.beginPath();
    ctx.arc(px, py, size * 0.11, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(249, 115, 22, 0.72)';
    ctx.fill();
  }
  ctx.beginPath();
  ctx.arc(centerX, centerY, size * 0.21, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(254, 243, 199, 0.82)';
  ctx.fill();
  ctx.beginPath();
  ctx.arc(centerX, centerY - size * 0.24, size * 0.06, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(255, 251, 235, 0.95)';
  ctx.fill();
  ctx.restore();
}

export function drawRuneGyreProcedural(
  ctx: CanvasRenderingContext2D,
  centerX: number,
  centerY: number,
  size: number,
  alpha: number,
  rotation: number = 0
): void {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(centerX, centerY);
  ctx.rotate((rotation * Math.PI) / 180);
  ctx.translate(-centerX, -centerY);
  ctx.shadowColor = 'rgba(167, 139, 250, 0.9)';
  ctx.shadowBlur = size * 0.28;
  ctx.beginPath();
  ctx.arc(centerX, centerY, size * 0.34, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(49, 46, 129, 0.6)';
  ctx.fill();
  ctx.lineWidth = size * 0.04;
  ctx.strokeStyle = 'rgba(196, 181, 253, 0.75)';
  for (let i = 0; i < 3; i += 1) {
    const start = (-Math.PI / 2) + i * (2 * Math.PI / 3);
    ctx.beginPath();
    ctx.arc(centerX, centerY, size * (0.14 + i * 0.06), start, start + Math.PI);
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.arc(centerX, centerY - size * 0.25, size * 0.055, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.94)';
  ctx.fill();
  ctx.restore();
}

export function drawDuskSeraphProcedural(
  ctx: CanvasRenderingContext2D,
  centerX: number,
  centerY: number,
  size: number,
  alpha: number,
  rotation: number = 0
): void {
  const visualRotation = rotation + 90;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(centerX, centerY);
  ctx.rotate((visualRotation * Math.PI) / 180);
  ctx.translate(-centerX, -centerY);
  ctx.shadowColor = 'rgba(251, 191, 36, 0.85)';
  ctx.shadowBlur = size * 0.34;
  for (let i = 0; i < 2; i += 1) {
    const side = i === 0 ? -1 : 1;
    ctx.beginPath();
    ctx.moveTo(centerX + side * size * 0.06, centerY - size * 0.02);
    ctx.quadraticCurveTo(centerX + side * size * 0.36, centerY - size * 0.16, centerX + side * size * 0.29, centerY + size * 0.18);
    ctx.quadraticCurveTo(centerX + side * size * 0.18, centerY + size * 0.09, centerX + side * size * 0.02, centerY + size * 0.2);
    ctx.closePath();
    ctx.fillStyle = 'rgba(244, 114, 182, 0.58)';
    ctx.fill();
  }
  ctx.beginPath();
  ctx.arc(centerX, centerY, size * 0.2, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(251, 207, 232, 0.82)';
  ctx.fill();
  ctx.beginPath();
  ctx.arc(centerX + size * 0.18, centerY, size * 0.07, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.95)';
  ctx.fill();
  ctx.beginPath();
  ctx.arc(centerX + size * 0.21, centerY, size * 0.03, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(30, 27, 75, 0.92)';
  ctx.fill();
  ctx.restore();
}

export function drawFrostShardProcedural(
  ctx: CanvasRenderingContext2D,
  centerX: number,
  centerY: number,
  size: number,
  alpha: number,
  rotation: number = 0
): void {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(centerX, centerY);
  ctx.rotate((rotation * Math.PI) / 180);
  ctx.translate(-centerX, -centerY);

  ctx.shadowColor = 'rgba(186, 230, 253, 0.9)';
  ctx.shadowBlur = size * 0.28;

  const outerR = size * 0.38;
  const innerR = size * 0.18;
  ctx.beginPath();
  for (let i = 0; i < 12; i += 1) {
    const angle = (i * Math.PI) / 6 - Math.PI / 6;
    const r = i % 2 === 0 ? outerR : innerR;
    const x = centerX + Math.cos(angle) * r;
    const y = centerY + Math.sin(angle) * r;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.fillStyle = 'rgba(186, 230, 253, 0.72)';
  ctx.fill();
  ctx.lineWidth = size * 0.025;
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.9)';
  ctx.stroke();

  ctx.shadowBlur = 0;
  ctx.lineWidth = size * 0.015;
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.6)';
  for (let i = 0; i < 6; i += 1) {
    const angle = (i * Math.PI) / 3 - Math.PI / 6;
    ctx.beginPath();
    ctx.moveTo(centerX, centerY);
    ctx.lineTo(centerX + Math.cos(angle) * outerR, centerY + Math.sin(angle) * outerR);
    ctx.stroke();
  }

  ctx.beginPath();
  ctx.arc(centerX, centerY, size * 0.1, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(240, 249, 255, 0.95)';
  ctx.fill();

  ctx.restore();
}

export function drawPlagueWispProcedural(
  ctx: CanvasRenderingContext2D,
  centerX: number,
  centerY: number,
  size: number,
  alpha: number,
  rotation: number = 0
): void {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(centerX, centerY);
  ctx.rotate((rotation * Math.PI) / 180);
  ctx.translate(-centerX, -centerY);

  ctx.shadowColor = 'rgba(163, 230, 53, 0.85)';
  ctx.shadowBlur = size * 0.28;

  ctx.beginPath();
  ctx.arc(centerX, centerY, size * 0.38, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(77, 124, 15, 0.28)';
  ctx.fill();

  ctx.shadowBlur = size * 0.1;
  for (let i = 0; i < 10; i += 1) {
    const angle = -Math.PI / 2 + (i / 10) * Math.PI * 2;
    const spiralR = size * (0.22 + (i % 3) * 0.024);
    const dotX = centerX + Math.cos(angle) * spiralR;
    const dotY = centerY + Math.sin(angle) * spiralR * 0.82;
    const dotSize = i === 0 ? size * 0.052 : size * 0.035;
    ctx.beginPath();
    ctx.arc(dotX, dotY, dotSize, 0, Math.PI * 2);
    ctx.fillStyle = i < 3 ? 'rgba(190, 242, 100, 0.95)' : 'rgba(132, 204, 22, 0.78)';
    ctx.fill();
  }

  ctx.shadowBlur = size * 0.2;
  ctx.shadowColor = 'rgba(190, 242, 100, 0.9)';
  ctx.beginPath();
  ctx.arc(centerX, centerY, size * 0.15, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(101, 163, 13, 0.9)';
  ctx.fill();

  ctx.shadowBlur = 0;
  ctx.beginPath();
  ctx.ellipse(centerX, centerY, size * 0.038, size * 0.075, 0, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(0, 0, 0, 0.92)';
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(centerX, centerY, size * 0.014, size * 0.038, 0, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(190, 242, 100, 0.9)';
  ctx.fill();

  ctx.restore();
}

export function drawCoralBloomProcedural(
  ctx: CanvasRenderingContext2D,
  centerX: number,
  centerY: number,
  size: number,
  alpha: number,
  rotation: number = 0
): void {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(centerX, centerY);
  ctx.rotate((rotation * Math.PI) / 180);
  ctx.translate(-centerX, -centerY);

  ctx.shadowColor = 'rgba(251, 113, 133, 0.85)';
  ctx.shadowBlur = size * 0.3;

  const petalOrbit = size * 0.22;
  const petalR = size * 0.16;
  for (let i = 0; i < 5; i += 1) {
    const angle = -Math.PI / 2 + (i / 5) * Math.PI * 2;
    const px = centerX + Math.cos(angle) * petalOrbit;
    const py = centerY + Math.sin(angle) * petalOrbit;
    ctx.beginPath();
    ctx.arc(px, py, petalR, 0, Math.PI * 2);
    ctx.fillStyle = i % 2 === 0 ? 'rgba(251, 113, 133, 0.88)' : 'rgba(244, 63, 94, 0.75)';
    ctx.fill();
  }

  ctx.shadowBlur = size * 0.1;
  for (let i = 0; i < 5; i += 1) {
    const angle = -Math.PI / 2 + (i / 5) * Math.PI * 2;
    const tipX = centerX + Math.cos(angle) * (petalOrbit + petalR * 0.65);
    const tipY = centerY + Math.sin(angle) * (petalOrbit + petalR * 0.65);
    ctx.beginPath();
    ctx.arc(tipX, tipY, size * 0.045, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255, 228, 230, 0.9)';
    ctx.fill();
  }

  ctx.shadowBlur = size * 0.15;
  ctx.shadowColor = 'rgba(255, 241, 242, 0.9)';
  ctx.beginPath();
  ctx.arc(centerX, centerY, size * 0.14, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(255, 228, 230, 0.95)';
  ctx.fill();

  ctx.restore();
}

export function drawArcLensProcedural(
  ctx: CanvasRenderingContext2D,
  centerX: number,
  centerY: number,
  size: number,
  alpha: number,
  rotation: number = 0
): void {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(centerX, centerY);
  ctx.rotate((rotation * Math.PI) / 180);
  ctx.translate(-centerX, -centerY);

  ctx.shadowColor = 'rgba(34, 211, 238, 0.85)';
  ctx.shadowBlur = size * 0.26;

  const rings = [
    { rx: size * 0.38, ry: size * 0.28, color: 'rgba(103, 232, 249, 0.65)', lw: size * 0.03 },
    { rx: size * 0.28, ry: size * 0.21, color: 'rgba(34, 211, 238, 0.75)', lw: size * 0.025 },
    { rx: size * 0.18, ry: size * 0.14, color: 'rgba(186, 230, 253, 0.85)', lw: size * 0.02 },
  ];
  for (const ring of rings) {
    ctx.beginPath();
    ctx.ellipse(centerX, centerY, ring.rx, ring.ry, 0, 0, Math.PI * 2);
    ctx.lineWidth = ring.lw;
    ctx.strokeStyle = ring.color;
    ctx.stroke();
  }

  ctx.beginPath();
  ctx.ellipse(centerX, centerY, size * 0.38, size * 0.28, 0, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(8, 145, 178, 0.1)';
  ctx.fill();

  ctx.shadowBlur = size * 0.14;
  ctx.shadowColor = 'rgba(186, 230, 253, 0.95)';
  ctx.beginPath();
  ctx.arc(centerX, centerY, size * 0.095, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(224, 242, 254, 0.97)';
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.beginPath();
  ctx.arc(centerX, centerY, size * 0.05, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(7, 89, 133, 0.95)';
  ctx.fill();
  ctx.beginPath();
  ctx.arc(centerX - size * 0.025, centerY - size * 0.025, size * 0.022, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.95)';
  ctx.fill();

  ctx.restore();
}
