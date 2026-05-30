type StoneTone = 'shadow' | 'dark' | 'mid' | 'light';

interface StonePalette {
  shadow: string;
  dark: string;
  mid: string;
  light: string;
  outline: string;
  edgeLight: string;
  edgeWarm: string;
  crack: string;
  moss: string;
  mossShadow: string;
  eyeGlow: string;
  eyeCore: string;
  rune: string;
}

interface StoneBlock {
  x: number;
  y: number;
  w: number;
  h: number;
  radius: number;
  tone: StoneTone;
  chipped?: boolean;
}

const TOTEM_PALETTE: StonePalette = {
  shadow: '#101417',
  dark: '#1a2025',
  mid: '#262e36',
  light: '#37414a',
  outline: 'rgba(8, 12, 14, 0.88)',
  edgeLight: 'rgba(216, 184, 138, 0.36)',
  edgeWarm: 'rgba(151, 115, 71, 0.5)',
  crack: 'rgba(6, 9, 11, 0.78)',
  moss: '#4d6a43',
  mossShadow: '#2e4329',
  eyeGlow: 'rgba(32, 214, 231, 0.8)',
  eyeCore: '#97f6ff',
  rune: 'rgba(64, 223, 231, 0.68)',
};

function drawStoneBlock(
  ctx: CanvasRenderingContext2D,
  block: StoneBlock,
  size: number,
  palette: StonePalette
): void {
  ctx.fillStyle = palette[block.tone];
  ctx.strokeStyle = palette.outline;
  ctx.lineWidth = Math.max(1.1, size * 0.015);
  ctx.beginPath();
  ctx.roundRect(block.x, block.y, block.w, block.h, block.radius);
  ctx.fill();
  ctx.stroke();

  ctx.strokeStyle = palette.edgeLight;
  ctx.lineWidth = Math.max(0.75, size * 0.0085);
  ctx.beginPath();
  ctx.moveTo(block.x + block.radius * 0.85, block.y + block.radius * 0.55);
  ctx.lineTo(block.x + block.w - block.radius * 0.75, block.y + block.radius * 0.48);
  ctx.stroke();

  ctx.strokeStyle = palette.edgeWarm;
  ctx.lineWidth = Math.max(0.7, size * 0.007);
  ctx.beginPath();
  ctx.moveTo(block.x + block.w - block.radius * 0.6, block.y + block.radius * 0.68);
  ctx.lineTo(block.x + block.w - block.radius * 0.62, block.y + block.h - block.radius * 0.58);
  ctx.stroke();

  if (!block.chipped) {
    return;
  }

  ctx.fillStyle = palette.shadow;
  ctx.beginPath();
  ctx.moveTo(block.x + block.w * 0.72, block.y + block.h * 0.07);
  ctx.lineTo(block.x + block.w * 0.93, block.y + block.h * 0.07);
  ctx.lineTo(block.x + block.w * 0.86, block.y + block.h * 0.24);
  ctx.closePath();
  ctx.fill();
}

function drawMossPatch(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  radius: number,
  palette: StonePalette
): void {
  ctx.fillStyle = palette.mossShadow;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, radius);
  ctx.fill();

  ctx.fillStyle = palette.moss;
  ctx.beginPath();
  ctx.roundRect(x + w * 0.06, y - h * 0.07, w * 0.9, h * 0.9, radius * 0.9);
  ctx.fill();
}

function drawFacePlate(ctx: CanvasRenderingContext2D, size: number, palette: StonePalette): void {
  ctx.fillStyle = '#8d795a';
  ctx.strokeStyle = 'rgba(40, 30, 18, 0.92)';
  ctx.lineWidth = Math.max(0.9, size * 0.009);
  ctx.beginPath();
  ctx.moveTo(-size * 0.248, -size * 0.256);
  ctx.lineTo(-size * 0.102, -size * 0.245);
  ctx.lineTo(-size * 0.064, -size * 0.166);
  ctx.lineTo(-size * 0.088, -size * 0.044);
  ctx.lineTo(-size * 0.184, size * 0.012);
  ctx.lineTo(-size * 0.278, -size * 0.11);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = 'rgba(24, 18, 10, 0.88)';
  ctx.beginPath();
  ctx.moveTo(-size * 0.192, -size * 0.124);
  ctx.lineTo(-size * 0.154, -size * 0.112);
  ctx.lineTo(-size * 0.178, -size * 0.072);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = 'rgba(24, 18, 10, 0.9)';
  ctx.beginPath();
  ctx.moveTo(-size * 0.212, -size * 0.026);
  ctx.lineTo(-size * 0.108, -size * 0.034);
  ctx.lineTo(-size * 0.162, size * 0.028);
  ctx.closePath();
  ctx.fill();

  ctx.save();
  ctx.shadowColor = palette.eyeGlow;
  ctx.shadowBlur = size * 0.08;
  ctx.fillStyle = palette.eyeCore;
  ctx.beginPath();
  ctx.roundRect(-size * 0.238, -size * 0.196, size * 0.092, size * 0.033, size * 0.012);
  ctx.fill();
  ctx.restore();
}

function drawSurfaceCracks(ctx: CanvasRenderingContext2D, size: number, palette: StonePalette): void {
  ctx.strokeStyle = palette.crack;
  ctx.lineWidth = Math.max(0.85, size * 0.009);
  ctx.beginPath();
  ctx.moveTo(size * 0.068, -size * 0.083);
  ctx.lineTo(size * 0.126, -size * 0.037);
  ctx.lineTo(size * 0.088, size * 0.018);
  ctx.moveTo(-size * 0.03, size * 0.176);
  ctx.lineTo(size * 0.038, size * 0.233);
  ctx.moveTo(-size * 0.202, size * 0.128);
  ctx.lineTo(-size * 0.138, size * 0.204);
  ctx.stroke();
}

function drawRuneMarks(ctx: CanvasRenderingContext2D, size: number, palette: StonePalette): void {
  ctx.strokeStyle = palette.rune;
  ctx.lineWidth = Math.max(0.85, size * 0.01);
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(size * 0.098, -size * 0.02);
  ctx.lineTo(size * 0.146, size * 0.016);
  ctx.lineTo(size * 0.084, size * 0.062);
  ctx.moveTo(-size * 0.052, size * 0.03);
  ctx.lineTo(-size * 0.004, size * 0.056);
  ctx.moveTo(-size * 0.12, size * 0.27);
  ctx.lineTo(-size * 0.074, size * 0.298);
  ctx.stroke();
}

export function drawTotemGolemProcedural(
  ctx: CanvasRenderingContext2D,
  centerX: number,
  centerY: number,
  size: number,
  alpha: number,
  rotation: number = 0
): void {
  const palette = TOTEM_PALETTE;

  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(centerX, centerY);
  ctx.rotate((rotation * Math.PI) / 180);

  ctx.fillStyle = 'rgba(3, 8, 10, 0.35)';
  ctx.beginPath();
  ctx.ellipse(0, size * 0.44, size * 0.26, size * 0.085, 0, 0, Math.PI * 2);
  ctx.fill();

  const rearBlocks: StoneBlock[] = [
    { x: size * 0.06, y: -size * 0.24, w: size * 0.21, h: size * 0.19, radius: size * 0.036, tone: 'dark' },
    { x: size * 0.058, y: -size * 0.068, w: size * 0.248, h: size * 0.24, radius: size * 0.042, tone: 'mid' },
    { x: size * 0.096, y: size * 0.142, w: size * 0.163, h: size * 0.242, radius: size * 0.031, tone: 'dark' },
    { x: size * 0.138, y: size * 0.294, w: size * 0.162, h: size * 0.102, radius: size * 0.026, tone: 'mid' },
  ];
  for (const block of rearBlocks) {
    drawStoneBlock(ctx, block, size, palette);
  }

  const coreBlocks: StoneBlock[] = [
    { x: -size * 0.056, y: -size * 0.28, w: size * 0.18, h: size * 0.124, radius: size * 0.031, tone: 'mid', chipped: true },
    { x: -size * 0.13, y: -size * 0.184, w: size * 0.258, h: size * 0.232, radius: size * 0.04, tone: 'dark', chipped: true },
    { x: -size * 0.116, y: size * 0.024, w: size * 0.214, h: size * 0.17, radius: size * 0.036, tone: 'mid' },
  ];
  for (const block of coreBlocks) {
    drawStoneBlock(ctx, block, size, palette);
  }

  const crownBlocks: StoneBlock[] = [
    { x: -size * 0.252, y: -size * 0.374, w: size * 0.056, h: size * 0.067, radius: size * 0.014, tone: 'mid' },
    { x: -size * 0.194, y: -size * 0.386, w: size * 0.056, h: size * 0.074, radius: size * 0.014, tone: 'light' },
    { x: -size * 0.134, y: -size * 0.38, w: size * 0.058, h: size * 0.068, radius: size * 0.014, tone: 'mid' },
    { x: -size * 0.074, y: -size * 0.372, w: size * 0.056, h: size * 0.067, radius: size * 0.014, tone: 'dark' },
    { x: -size * 0.018, y: -size * 0.356, w: size * 0.052, h: size * 0.062, radius: size * 0.013, tone: 'mid' },
  ];
  for (const block of crownBlocks) {
    drawStoneBlock(ctx, block, size, palette);
  }

  drawFacePlate(ctx, size, palette);

  const frontArmAndLeg: StoneBlock[] = [
    { x: -size * 0.028, y: -size * 0.048, w: size * 0.154, h: size * 0.176, radius: size * 0.031, tone: 'light' },
    { x: -size * 0.228, y: size * 0.018, w: size * 0.198, h: size * 0.13, radius: size * 0.028, tone: 'mid' },
    { x: -size * 0.29, y: size * 0.086, w: size * 0.114, h: size * 0.102, radius: size * 0.022, tone: 'dark' },
    { x: -size * 0.18, y: size * 0.134, w: size * 0.152, h: size * 0.232, radius: size * 0.03, tone: 'mid' },
    { x: -size * 0.236, y: size * 0.258, w: size * 0.14, h: size * 0.154, radius: size * 0.028, tone: 'dark' },
    { x: -size * 0.302, y: size * 0.356, w: size * 0.208, h: size * 0.1, radius: size * 0.022, tone: 'light' },
  ];
  for (const block of frontArmAndLeg) {
    drawStoneBlock(ctx, block, size, palette);
  }

  const toeBlocks: StoneBlock[] = [
    { x: -size * 0.306, y: size * 0.378, w: size * 0.056, h: size * 0.044, radius: size * 0.013, tone: 'mid' },
    { x: -size * 0.242, y: size * 0.382, w: size * 0.056, h: size * 0.04, radius: size * 0.012, tone: 'mid' },
    { x: -size * 0.18, y: size * 0.386, w: size * 0.052, h: size * 0.038, radius: size * 0.011, tone: 'dark' },
  ];
  for (const block of toeBlocks) {
    drawStoneBlock(ctx, block, size, palette);
  }

  drawMossPatch(ctx, size * 0.118, -size * 0.102, size * 0.08, size * 0.048, size * 0.012, palette);
  drawMossPatch(ctx, -size * 0.012, size * 0.236, size * 0.078, size * 0.044, size * 0.012, palette);
  drawMossPatch(ctx, -size * 0.252, size * 0.108, size * 0.066, size * 0.04, size * 0.01, palette);

  drawSurfaceCracks(ctx, size, palette);
  drawRuneMarks(ctx, size, palette);

  ctx.restore();
}
