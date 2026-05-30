import type { VisualEffect } from '../tilemap/types';

type TilePoint = { x: number; y: number };

export class YellowFlashEffect implements VisualEffect {
  private elapsed = 0;
  private readonly duration = 0.38;
  private readonly tiles: readonly TilePoint[];
  private readonly tileToScreenCenter: (x: number, y: number) => { x: number; y: number };
  private readonly tileSize: number;

  public constructor(options: {
    tiles: readonly TilePoint[];
    tileToScreenCenter: (x: number, y: number) => { x: number; y: number };
    tileSize: number;
  }) {
    this.tiles = options.tiles;
    this.tileToScreenCenter = options.tileToScreenCenter;
    this.tileSize = options.tileSize;
  }

  public update(deltaSeconds: number): void {
    this.elapsed += deltaSeconds;
  }

  public renderOverlay(ctx: CanvasRenderingContext2D): void {
    const progress = Math.min(this.elapsed / this.duration, 1);
    const alpha = 1 - progress;

    for (const tile of this.tiles) {
      const center = this.tileToScreenCenter(tile.x, tile.y);
      const radius = this.tileSize * (0.28 + progress * 0.95);
      const coreRadius = this.tileSize * (0.16 + progress * 0.28);

      ctx.save();
      ctx.globalCompositeOperation = 'lighter';

      const gradient = ctx.createRadialGradient(
        center.x,
        center.y,
        0,
        center.x,
        center.y,
        radius,
      );
      gradient.addColorStop(0, `rgba(255, 255, 210, ${0.88 * alpha})`);
      gradient.addColorStop(0.36, `rgba(255, 224, 64, ${0.62 * alpha})`);
      gradient.addColorStop(1, 'rgba(255, 224, 64, 0)');

      ctx.fillStyle = gradient;
      ctx.beginPath();
      ctx.arc(center.x, center.y, radius, 0, Math.PI * 2);
      ctx.fill();

      ctx.globalAlpha = alpha;
      ctx.lineWidth = this.tileSize * 0.08;
      ctx.strokeStyle = 'rgba(255, 245, 157, 0.95)';
      ctx.beginPath();
      ctx.arc(center.x, center.y, coreRadius, 0, Math.PI * 2);
      ctx.stroke();

      ctx.restore();
    }
  }

  public isComplete(): boolean {
    return this.elapsed >= this.duration;
  }
}
