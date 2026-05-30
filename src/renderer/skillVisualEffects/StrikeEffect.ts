import type { VisualEffect } from '../tilemap/types';

type TilePoint = { x: number; y: number };
type PixelPoint = { x: number; y: number };

export class StrikeEffect implements VisualEffect {
  private elapsed = 0;
  private readonly duration: number;
  private readonly x: number;
  private readonly y: number;
  private readonly source?: TilePoint;
  private readonly rotation: number;
  private readonly widthTiles: number;
  private readonly depthTiles: number;
  private readonly tiles: readonly TilePoint[];
  private readonly tileToScreenCenter: (x: number, y: number) => PixelPoint;
  private readonly tileSize: number;
  private readonly clipTilePath?: (ctx: CanvasRenderingContext2D, tileX: number, tileY: number) => void;
  private readonly color: string;

  public constructor(options: {
    x: number;
    y: number;
    source?: TilePoint;
    tiles?: readonly TilePoint[];
    rotation: number;
    widthTiles: number;
    depthTiles: number;
    tileToScreenCenter: (x: number, y: number) => PixelPoint;
    tileSize: number;
    clipTilePath?: (ctx: CanvasRenderingContext2D, tileX: number, tileY: number) => void;
    color?: string;
    durationMs?: number;
  }) {
    this.x = options.x;
    this.y = options.y;
    this.source = options.source;
    this.tiles = options.tiles ?? [];
    this.rotation = options.rotation;
    this.widthTiles = Math.max(0.25, options.widthTiles);
    this.depthTiles = Math.max(0.25, options.depthTiles);
    this.tileToScreenCenter = options.tileToScreenCenter;
    this.tileSize = options.tileSize;
    this.clipTilePath = options.clipTilePath;
    this.color = options.color ?? '255, 255, 255';
    const requestedDurationMs = Number.isFinite(options.durationMs) ? options.durationMs as number : 360;
    this.duration = Math.max(0.16, Math.min(0.7, requestedDurationMs / 1000));
  }

  public update(deltaSeconds: number): void {
    this.elapsed += deltaSeconds;
  }

  public renderOverlay(ctx: CanvasRenderingContext2D): void {
    const progress = Math.min(this.elapsed / this.duration, 1);
    if (progress <= 0 || progress >= 1) {
      return;
    }

    const alpha = Math.sin(progress * Math.PI);
    const reveal = easeOutCubic(progress);
    const tileSpan = this.resolveTileSpan();
    const sourceCenter = this.resolveSourceCenter();
    const localTiles = this.resolveLocalTileCenters(sourceCenter);
    const footprint = localTiles.length > 0
      ? resolveFootprint(localTiles, tileSpan)
      : this.resolveRectangularFootprint(tileSpan);

    for (const tile of this.tiles) {
      this.renderTileGlint(ctx, tile, alpha, reveal, tileSpan);
    }

    this.renderFootprintCrescent(ctx, sourceCenter, footprint, alpha, reveal, tileSpan);
  }

  public isComplete(): boolean {
    return this.elapsed >= this.duration;
  }

  private renderTileGlint(
    ctx: CanvasRenderingContext2D,
    tile: TilePoint,
    alpha: number,
    reveal: number,
    tileSpan: number,
  ): void {
    const center = this.tileToScreenCenter(tile.x, tile.y);
    const radius = tileSpan * (0.2 + reveal * 0.42);

    ctx.save();
    if (this.clipTilePath) {
      ctx.beginPath();
      this.clipTilePath(ctx, tile.x, tile.y);
      ctx.clip();
    }
    ctx.globalCompositeOperation = 'lighter';

    const gradient = ctx.createRadialGradient(center.x, center.y, 0, center.x, center.y, radius);
    gradient.addColorStop(0, `rgba(${this.color}, ${0.32 * alpha})`);
    gradient.addColorStop(0.55, `rgba(${this.color}, ${0.16 * alpha})`);
    gradient.addColorStop(1, `rgba(${this.color}, 0)`);
    ctx.fillStyle = gradient;
    ctx.beginPath();
    ctx.arc(center.x, center.y, radius, 0, Math.PI * 2);
    ctx.fill();

    ctx.globalAlpha = 0.24 * alpha;
    ctx.strokeStyle = `rgba(${this.color}, 0.9)`;
    ctx.lineWidth = Math.max(1, this.tileSize * 0.025);
    ctx.beginPath();
    ctx.arc(center.x, center.y, tileSpan * 0.22, 0, Math.PI * 2);
    ctx.stroke();

    ctx.restore();
  }

  private renderFootprintCrescent(
    ctx: CanvasRenderingContext2D,
    sourceCenter: PixelPoint,
    footprint: LocalFootprint,
    alpha: number,
    reveal: number,
    tileSpan: number,
  ): void {
    const halfWidth = Math.max(
      tileSpan * 0.28,
      Math.max(Math.abs(footprint.minX), Math.abs(footprint.maxX)) + tileSpan * 0.18,
    );
    const nearY = footprint.maxY + tileSpan * 0.26;
    const farY = footprint.minY - tileSpan * 0.28;
    const travel = lerp(tileSpan * 0.1, -tileSpan * 0.08, reveal);

    ctx.save();
    ctx.translate(sourceCenter.x, sourceCenter.y);
    ctx.rotate(this.rotation * (Math.PI / 180));
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    const outerArc = {
      halfWidth,
      nearY: nearY + travel,
      farY: farY + travel,
    };
    const innerArc = {
      halfWidth: halfWidth * 0.72,
      nearY: (nearY + footprint.maxY) * 0.5 + travel,
      farY: lerp(nearY, farY, 0.68) + travel,
    };

    ctx.globalAlpha = 0.18 * alpha;
    ctx.strokeStyle = `rgba(${this.color}, 0.9)`;
    ctx.lineWidth = tileSpan * 0.12;
    drawCrescentPath(ctx, outerArc.halfWidth, outerArc.nearY, outerArc.farY);
    ctx.stroke();

    ctx.globalAlpha = 0.95 * alpha;
    ctx.strokeStyle = `rgba(${this.color}, 1)`;
    ctx.lineWidth = tileSpan * 0.045;
    ctx.setLineDash([tileSpan * 1.25, tileSpan * 0.8]);
    ctx.lineDashOffset = tileSpan * (1.25 - reveal * 1.45);
    drawCrescentPath(ctx, outerArc.halfWidth, outerArc.nearY, outerArc.farY);
    ctx.stroke();

    ctx.globalAlpha = 0.55 * alpha;
    ctx.setLineDash([]);
    ctx.lineWidth = tileSpan * 0.024;
    ctx.strokeStyle = `rgba(${this.color}, 0.72)`;
    drawCrescentPath(ctx, innerArc.halfWidth, innerArc.nearY, innerArc.farY);
    ctx.stroke();

    ctx.globalAlpha = 0.12 * alpha;
    ctx.fillStyle = `rgba(${this.color}, 1)`;
    ctx.beginPath();
    ctx.ellipse(0, lerp(nearY, farY, 0.55) + travel, halfWidth * 0.5, Math.max(tileSpan * 0.12, (nearY - farY) * 0.12), 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  private resolveSourceCenter(): PixelPoint {
    const source = this.source ?? { x: this.x, y: this.y };
    return this.tileToScreenCenter(source.x, source.y);
  }

  private resolveLocalTileCenters(sourceCenter: PixelPoint): PixelPoint[] {
    const rotationRad = this.rotation * (Math.PI / 180);
    const cos = Math.cos(rotationRad);
    const sin = Math.sin(rotationRad);
    return this.tiles.map((tile) => {
      const center = this.tileToScreenCenter(tile.x, tile.y);
      const dx = center.x - sourceCenter.x;
      const dy = center.y - sourceCenter.y;
      return {
        x: dx * cos + dy * sin,
        y: -dx * sin + dy * cos,
      };
    });
  }

  private resolveRectangularFootprint(tileSpan: number): LocalFootprint {
    const halfWidth = tileSpan * this.widthTiles * 0.5;
    return {
      minX: -halfWidth,
      maxX: halfWidth,
      minY: -tileSpan * this.depthTiles,
      maxY: 0,
    };
  }

  private resolveTileSpan(): number {
    const source = this.source ?? { x: this.x, y: this.y };
    const sourceCenter = this.tileToScreenCenter(source.x, source.y);
    const distances = this.tiles
      .map((tile) => {
        const center = this.tileToScreenCenter(tile.x, tile.y);
        return Math.hypot(center.x - sourceCenter.x, center.y - sourceCenter.y);
      })
      .filter((distance) => Number.isFinite(distance) && distance > 0);

    if (distances.length > 0) {
      return Math.min(...distances);
    }
    return this.tileSize * 1.5;
  }
}

interface LocalFootprint {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
}

function resolveFootprint(points: readonly PixelPoint[], tileSpan: number): LocalFootprint {
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  const pad = tileSpan * 0.34;
  for (const point of points) {
    minX = Math.min(minX, point.x - pad);
    maxX = Math.max(maxX, point.x + pad);
    minY = Math.min(minY, point.y - pad);
    maxY = Math.max(maxY, point.y + pad);
  }
  return { minX, maxX, minY, maxY };
}

function drawCrescentPath(
  ctx: CanvasRenderingContext2D,
  halfWidth: number,
  nearY: number,
  farY: number,
): void {
  ctx.beginPath();
  ctx.moveTo(-halfWidth, nearY);
  ctx.quadraticCurveTo(0, farY, halfWidth, nearY);
}

function lerp(start: number, end: number, amount: number): number {
  return start + (end - start) * amount;
}

function easeOutCubic(value: number): number {
  return 1 - Math.pow(1 - value, 3);
}
