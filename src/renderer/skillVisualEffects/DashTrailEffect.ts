import type { VisualEffect } from '../tilemap/types';

type TilePoint = { x: number; y: number };
type PixelPoint = { x: number; y: number };

export class DashTrailEffect implements VisualEffect {
  private static readonly START_DELAY_SECONDS = 0.1;
  private elapsed = 0;
  private readonly duration: number;
  private readonly from: TilePoint;
  private readonly to: TilePoint;
  private readonly tiles: readonly TilePoint[];
  private readonly rotation?: number;
  private readonly tileToScreenCenter: (x: number, y: number) => PixelPoint;
  private readonly tileSize: number;
  private readonly color: string;

  public constructor(options: {
    from: TilePoint;
    to: TilePoint;
    tiles?: readonly TilePoint[];
    rotation?: number;
    tileToScreenCenter: (x: number, y: number) => PixelPoint;
    tileSize: number;
    color?: string;
    durationMs?: number;
  }) {
    this.from = options.from;
    this.to = options.to;
    this.tiles = options.tiles ?? [];
    this.rotation = options.rotation;
    this.tileToScreenCenter = options.tileToScreenCenter;
    this.tileSize = options.tileSize;
    this.color = options.color ?? '255, 255, 255';
    const requestedDurationMs = Number.isFinite(options.durationMs) ? options.durationMs as number : 1100;
    this.duration = Math.max(0.35, Math.min(1.4, requestedDurationMs / 1000));
  }

  public update(deltaSeconds: number): void {
    this.elapsed += deltaSeconds;
  }

  public renderOverlay(ctx: CanvasRenderingContext2D): void {
    const activeElapsed = this.elapsed - DashTrailEffect.START_DELAY_SECONDS;
    if (activeElapsed <= 0) {
      return;
    }
    const progress = Math.min(activeElapsed / this.duration, 1);
    if (progress <= 0 || progress >= 1) {
      return;
    }

    const fromCenter = this.tileToScreenCenter(this.from.x, this.from.y);
    const toCenter = this.tileToScreenCenter(this.to.x, this.to.y);
    const basis = this.resolveBasis(fromCenter, toCenter);
    const distance = Math.max(this.tileSize * 0.9, Math.hypot(toCenter.x - fromCenter.x, toCenter.y - fromCenter.y));
    const movementProgress = hopMovementProgress(progress);
    const alpha = Math.sin(progress * Math.PI);

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    this.renderPathMist(ctx, fromCenter, basis, distance, alpha, movementProgress);
    this.renderSpeedLines(ctx, fromCenter, basis, distance, alpha, movementProgress);

    ctx.restore();
  }

  public isComplete(): boolean {
    return this.elapsed >= this.duration + DashTrailEffect.START_DELAY_SECONDS;
  }

  private renderPathMist(
    ctx: CanvasRenderingContext2D,
    fromCenter: PixelPoint,
    basis: DashBasis,
    distance: number,
    alpha: number,
    movementProgress: number,
  ): void {
    if (movementProgress <= 0) {
      return;
    }
    const trailLength = distance * Math.min(0.52, movementProgress * 0.65);
    const center = pointAlong(fromCenter, basis.forward, Math.max(0, distance * movementProgress - trailLength * 0.5));
    const width = this.tileSize * 0.32;
    const height = Math.max(this.tileSize * 0.2, trailLength * 0.5);

    ctx.save();
    ctx.translate(center.x, center.y);
    ctx.rotate(basis.angle);
    ctx.globalAlpha = 0.12 * alpha;
    ctx.fillStyle = `rgba(${this.color}, 1)`;
    ctx.beginPath();
    ctx.ellipse(0, 0, width, height, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  private renderSpeedLines(
    ctx: CanvasRenderingContext2D,
    fromCenter: PixelPoint,
    basis: DashBasis,
    distance: number,
    alpha: number,
    movementProgress: number,
  ): void {
    if (movementProgress <= 0) {
      return;
    }
    const offsets = [-0.32, -0.18, -0.06, 0.08, 0.24, 0.36];
    for (let index = 0; index < offsets.length; index += 1) {
      const offset = offsets[index] * this.tileSize;
      const lineAlpha = alpha * (0.58 + index * 0.055);
      const headT = Math.max(0, Math.min(1, movementProgress - index * 0.018));
      const tailT = Math.max(0, headT - (0.18 + (index % 2) * 0.08));
      if (headT <= 0 || tailT >= 1) {
        continue;
      }

      const jitter = ((index % 3) - 1) * this.tileSize * 0.035;
      const start = offsetPoint(
        pointAlong(fromCenter, basis.forward, distance * tailT),
        basis.side,
        offset + jitter,
      );
      const end = offsetPoint(
        pointAlong(fromCenter, basis.forward, distance * headT),
        basis.side,
        offset,
      );

      ctx.globalAlpha = 0.16 * lineAlpha;
      ctx.strokeStyle = `rgba(${this.color}, 0.9)`;
      ctx.lineWidth = this.tileSize * 0.105;
      drawLine(ctx, start, end);

      ctx.globalAlpha = 0.86 * lineAlpha;
      ctx.strokeStyle = `rgba(${this.color}, 1)`;
      ctx.lineWidth = this.tileSize * 0.028;
      drawLine(ctx, start, end);
    }

    for (const tile of this.tiles.slice(0, -1)) {
      const center = this.tileToScreenCenter(tile.x, tile.y);
      ctx.globalAlpha = 0.08 * alpha * Math.min(1, movementProgress * 1.8);
      ctx.strokeStyle = `rgba(${this.color}, 0.85)`;
      ctx.lineWidth = Math.max(1, this.tileSize * 0.018);
      ctx.beginPath();
      ctx.arc(center.x, center.y, this.tileSize * 0.2, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  private resolveBasis(fromCenter: PixelPoint, toCenter: PixelPoint): DashBasis {
    let dx = toCenter.x - fromCenter.x;
    let dy = toCenter.y - fromCenter.y;
    if (Math.hypot(dx, dy) <= 0.001 && typeof this.rotation === 'number') {
      const rotationRad = this.rotation * (Math.PI / 180);
      dx = Math.sin(rotationRad);
      dy = -Math.cos(rotationRad);
    }
    const length = Math.hypot(dx, dy) || 1;
    const forward = { x: dx / length, y: dy / length };
    return {
      forward,
      side: { x: -forward.y, y: forward.x },
      angle: Math.atan2(forward.y, forward.x) + Math.PI / 2,
    };
  }
}

interface DashBasis {
  forward: PixelPoint;
  side: PixelPoint;
  angle: number;
}

function pointAlong(origin: PixelPoint, direction: PixelPoint, distance: number): PixelPoint {
  return {
    x: origin.x + direction.x * distance,
    y: origin.y + direction.y * distance,
  };
}

function offsetPoint(origin: PixelPoint, side: PixelPoint, distance: number): PixelPoint {
  return {
    x: origin.x + side.x * distance,
    y: origin.y + side.y * distance,
  };
}

function drawLine(ctx: CanvasRenderingContext2D, start: PixelPoint, end: PixelPoint): void {
  ctx.beginPath();
  ctx.moveTo(start.x, start.y);
  ctx.lineTo(end.x, end.y);
  ctx.stroke();
}

function hopMovementProgress(progress: number): number {
  const clamped = Math.max(0, Math.min(1, progress));
  const startHold = 0.28;
  const endHold = 0.28;
  const travelStart = startHold;
  const travelEnd = 1 - endHold;
  if (clamped <= travelStart) {
    return 0;
  }
  if (clamped >= travelEnd) {
    return 1;
  }
  const travelT = (clamped - travelStart) / (travelEnd - travelStart);
  return travelT * travelT * (3 - 2 * travelT);
}
