export interface GoblinHeadPalette {
  readonly skinLight: string;
  readonly skinDark: string;
  readonly outline: string;
  readonly eyeBlack: string;
  readonly eyeGlow: string;
}

export interface GoblinHeadFrame {
  readonly phase: number;
  readonly action: 'idle' | 'moving';
}

export type GoblinRadialGradient = (
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  light: string,
  dark: string,
) => CanvasGradient;

export interface GoblinHeadDeps {
  readonly twoPi: number;
  readonly radialGradient: GoblinRadialGradient;
  readonly palette: GoblinHeadPalette;
}

export function computeEarTwitch(frame: GoblinHeadFrame, twoPi: number): number {
  const phaseRad = frame.phase * twoPi;
  return frame.action === 'moving' ? Math.sin(phaseRad * 3) * 3 : Math.sin(phaseRad * 0.5) * 1.2;
}

export function beginHeadFill(ctx: CanvasRenderingContext2D, deps: GoblinHeadDeps): void {
  ctx.fillStyle = deps.radialGradient(ctx, 0, 0, 28, deps.palette.skinLight, deps.palette.skinDark);
  ctx.strokeStyle = deps.palette.outline;
  ctx.lineWidth = 3;
}

export function drawEyeGlow(
  ctx: CanvasRenderingContext2D,
  deps: GoblinHeadDeps,
  x: number,
  y: number,
  rx: number,
  ry: number,
  rotation = 0,
): void {
  ctx.fillStyle = deps.palette.eyeBlack;
  ctx.beginPath();
  ctx.ellipse(x, y, rx * 2, ry * 1.8, rotation, 0, deps.twoPi);
  ctx.fill();
  ctx.save();
  ctx.shadowColor = deps.palette.eyeGlow;
  ctx.shadowBlur = 10;
  ctx.fillStyle = deps.palette.eyeGlow;
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, rotation, 0, deps.twoPi);
  ctx.fill();
  ctx.restore();
}
