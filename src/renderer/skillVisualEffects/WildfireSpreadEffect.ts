import type { VisualEffect } from '../tilemap/types';

type TilePoint = { x: number; y: number };

type FlameTongue = {
  angle: number;
  radiusNorm: number;
  heightNorm: number;
  widthNorm: number;
  delay: number;
  sway: number;
};

type EmberSpark = {
  angle: number;
  radiusNorm: number;
  delay: number;
  liftNorm: number;
  sizeNorm: number;
};

type SmokeWisp = {
  angle: number;
  radiusNorm: number;
  delay: number;
  driftNorm: number;
  sizeNorm: number;
};

type TileVisualPlan = {
  tile: TilePoint;
  tongues: FlameTongue[];
  sparks: EmberSpark[];
  smoke: SmokeWisp[];
};

const DURATION_SECONDS = 1.55;
const EDGE_RADIUS_SCALE = 0.66;

const FIRE_PALETTE = {
  red: 'rgba(201, 45, 18, 0.82)',
  orange: 'rgba(248, 127, 30, 0.93)',
  yellow: 'rgba(255, 238, 148, 0.98)',
  smoke: 'rgba(64, 56, 50, 0.34)',
} as const;

export class WildfireSpreadEffect implements VisualEffect {
  private readonly plans: readonly TileVisualPlan[];
  private readonly tileToScreenCenter: (x: number, y: number) => { x: number; y: number };
  private readonly tileSize: number;
  private readonly clipTilePath:
    | ((ctx: CanvasRenderingContext2D, tileX: number, tileY: number) => void)
    | null;
  private elapsedSeconds = 0;

  public constructor(options: {
    tiles: readonly TilePoint[];
    tileToScreenCenter: (x: number, y: number) => { x: number; y: number };
    tileSize: number;
    clipTilePath?: (ctx: CanvasRenderingContext2D, tileX: number, tileY: number) => void;
  }) {
    this.plans = options.tiles.map(buildTileVisualPlan);
    this.tileToScreenCenter = options.tileToScreenCenter;
    this.tileSize = options.tileSize;
    this.clipTilePath = options.clipTilePath ?? null;
  }

  public update(deltaSeconds: number): void {
    this.elapsedSeconds += deltaSeconds;
  }

  public renderOverlay(ctx: CanvasRenderingContext2D): void {
    const progress = clamp(this.elapsedSeconds / DURATION_SECONDS, 0, 1);

    for (const plan of this.plans) {
      const center = this.tileToScreenCenter(plan.tile.x, plan.tile.y);

      ctx.save();
      this.clipToTile(ctx, center.x, center.y, plan.tile);
      this.renderGroundHeat(ctx, center.x, center.y, progress);
      this.renderIgnitionRing(ctx, center.x, center.y, progress);
      this.renderFlames(ctx, center.x, center.y, plan.tongues, progress);
      this.renderSparks(ctx, center.x, center.y, plan.sparks, progress);
      this.renderSmoke(ctx, center.x, center.y, plan.smoke, progress);
      ctx.restore();
    }
  }

  public isComplete(): boolean {
    return this.elapsedSeconds >= DURATION_SECONDS;
  }

  private clipToTile(
    ctx: CanvasRenderingContext2D,
    centerX: number,
    centerY: number,
    tile: TilePoint,
  ): void {
    if (this.clipTilePath) {
      this.clipTilePath(ctx, tile.x, tile.y);
    } else {
      const clipHalfExtent = this.tileSize * 0.64;
      ctx.beginPath();
      ctx.rect(
        centerX - clipHalfExtent,
        centerY - clipHalfExtent,
        clipHalfExtent * 2,
        clipHalfExtent * 2,
      );
    }
    ctx.clip();
  }

  private renderGroundHeat(
    ctx: CanvasRenderingContext2D,
    centerX: number,
    centerY: number,
    progress: number,
  ): void {
    const rise = easeOutCubic(clamp(progress / 0.42, 0, 1));
    const fade = 1 - smoothstep(0.72, 1, progress);
    const radius = this.tileSize * (0.18 + 0.48 * rise);
    const gradient = ctx.createRadialGradient(centerX, centerY, 0, centerX, centerY, radius);
    gradient.addColorStop(0, `rgba(255, 216, 111, ${0.52 * fade})`);
    gradient.addColorStop(0.34, `rgba(238, 90, 24, ${0.42 * fade})`);
    gradient.addColorStop(1, 'rgba(80, 12, 4, 0)');

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = gradient;
    ctx.beginPath();
    ctx.arc(centerX, centerY, radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  private renderIgnitionRing(
    ctx: CanvasRenderingContext2D,
    centerX: number,
    centerY: number,
    progress: number,
  ): void {
    const ringProgress = easeOutCubic(clamp(progress / 0.58, 0, 1));
    const alpha = (1 - smoothstep(0.42, 0.88, progress)) * 0.9;
    if (alpha <= 0) {
      return;
    }

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = alpha;
    ctx.lineWidth = Math.max(1.5, this.tileSize * 0.045);
    ctx.strokeStyle = FIRE_PALETTE.yellow;
    ctx.beginPath();
    ctx.arc(centerX, centerY, this.tileSize * EDGE_RADIUS_SCALE * ringProgress, 0, Math.PI * 2);
    ctx.stroke();

    ctx.globalAlpha = alpha * 0.72;
    ctx.lineWidth = Math.max(2, this.tileSize * 0.09);
    ctx.strokeStyle = FIRE_PALETTE.orange;
    ctx.beginPath();
    ctx.arc(centerX, centerY, this.tileSize * EDGE_RADIUS_SCALE * ringProgress * 0.92, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  private renderFlames(
    ctx: CanvasRenderingContext2D,
    centerX: number,
    centerY: number,
    tongues: readonly FlameTongue[],
    progress: number,
  ): void {
    for (const tongue of tongues) {
      const localProgress = clamp((progress - tongue.delay) / 0.56, 0, 1);
      if (localProgress <= 0) {
        continue;
      }

      const bloom = Math.sin(localProgress * Math.PI);
      const settle = 1 - smoothstep(0.72, 1, progress);
      const flameAlpha = clamp((0.22 + bloom * 0.9) * settle, 0, 1);
      if (flameAlpha <= 0) {
        continue;
      }

      const radius =
        this.tileSize * EDGE_RADIUS_SCALE * tongue.radiusNorm * easeOutCubic(localProgress);
      const pulse = 0.92 + 0.12 * Math.sin(this.elapsedSeconds * 9 + tongue.sway);
      const px = centerX + Math.cos(tongue.angle) * radius;
      const py = centerY + Math.sin(tongue.angle) * radius;
      const lean = Math.cos(tongue.angle) * this.tileSize * 0.035;
      const height = this.tileSize * tongue.heightNorm * pulse * (0.55 + bloom * 0.55);
      const width = this.tileSize * tongue.widthNorm * pulse;

      const gradient = ctx.createRadialGradient(
        px,
        py - height * 0.36,
        0,
        px,
        py,
        height,
      );
      gradient.addColorStop(0, FIRE_PALETTE.yellow);
      gradient.addColorStop(0.27, FIRE_PALETTE.orange);
      gradient.addColorStop(0.66, FIRE_PALETTE.red);
      gradient.addColorStop(1, 'rgba(52, 8, 3, 0)');

      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = flameAlpha;
      ctx.fillStyle = gradient;
      ctx.beginPath();
      ctx.moveTo(px + lean * 1.8, py - height);
      ctx.bezierCurveTo(
        px + width + lean,
        py - height * 0.74,
        px + width * 0.76,
        py - height * 0.18,
        px,
        py + height * 0.1,
      );
      ctx.bezierCurveTo(
        px - width * 0.82,
        py - height * 0.18,
        px - width + lean * 0.4,
        py - height * 0.68,
        px + lean * 1.8,
        py - height,
      );
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  }

  private renderSparks(
    ctx: CanvasRenderingContext2D,
    centerX: number,
    centerY: number,
    sparks: readonly EmberSpark[],
    progress: number,
  ): void {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';

    for (const spark of sparks) {
      const localProgress = clamp((progress - spark.delay) / 0.48, 0, 1);
      if (localProgress <= 0) {
        continue;
      }

      const fade = 1 - localProgress;
      const radius = this.tileSize * EDGE_RADIUS_SCALE * spark.radiusNorm;
      const lift = this.tileSize * spark.liftNorm * easeOutCubic(localProgress);
      const px = centerX + Math.cos(spark.angle) * radius * (0.45 + localProgress * 0.5);
      const py = centerY + Math.sin(spark.angle) * radius * 0.42 - lift;

      ctx.globalAlpha = fade * 0.92;
      ctx.fillStyle = localProgress < 0.42 ? FIRE_PALETTE.yellow : FIRE_PALETTE.orange;
      ctx.beginPath();
      ctx.arc(px, py, this.tileSize * spark.sizeNorm * (0.5 + fade * 0.5), 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }

  private renderSmoke(
    ctx: CanvasRenderingContext2D,
    centerX: number,
    centerY: number,
    smoke: readonly SmokeWisp[],
    progress: number,
  ): void {
    for (const wisp of smoke) {
      const localProgress = clamp((progress - wisp.delay) / 0.44, 0, 1);
      if (localProgress <= 0) {
        continue;
      }

      const fade = Math.sin(localProgress * Math.PI) * smoothstep(0.58, 0.96, progress);
      if (fade <= 0) {
        continue;
      }

      const radius = this.tileSize * EDGE_RADIUS_SCALE * wisp.radiusNorm;
      const drift = this.tileSize * wisp.driftNorm * localProgress;
      const px =
        centerX +
        Math.cos(wisp.angle) * radius * 0.48 +
        Math.cos(wisp.angle + Math.PI / 2) * drift * 0.32;
      const py = centerY + Math.sin(wisp.angle) * radius * 0.34 - drift;
      const size = this.tileSize * wisp.sizeNorm * (0.65 + localProgress * 0.7);

      const gradient = ctx.createRadialGradient(px, py, 0, px, py, size);
      gradient.addColorStop(0, FIRE_PALETTE.smoke);
      gradient.addColorStop(1, 'rgba(64, 56, 50, 0)');

      ctx.save();
      ctx.globalAlpha = fade;
      ctx.fillStyle = gradient;
      ctx.beginPath();
      ctx.arc(px, py, size, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }
}

function buildTileVisualPlan(tile: TilePoint): TileVisualPlan {
  const random = seededRandom(tile.x * 73856093 ^ tile.y * 19349663);
  const tongueCount = 8;
  const sparkCount = 10;
  const smokeCount = 4;

  const tongues = Array.from({ length: tongueCount }, (_, index) => ({
    angle: (index / tongueCount) * Math.PI * 2 + randomRange(random, -0.22, 0.22),
    radiusNorm: randomRange(random, 0.38, 1),
    heightNorm: randomRange(random, 0.17, 0.31),
    widthNorm: randomRange(random, 0.075, 0.125),
    delay: randomRange(random, 0.04, 0.34),
    sway: randomRange(random, 0, Math.PI * 2),
  }));

  const sparks = Array.from({ length: sparkCount }, () => ({
    angle: randomRange(random, 0, Math.PI * 2),
    radiusNorm: randomRange(random, 0.26, 0.94),
    delay: randomRange(random, 0.12, 0.62),
    liftNorm: randomRange(random, 0.16, 0.34),
    sizeNorm: randomRange(random, 0.012, 0.026),
  }));

  const smoke = Array.from({ length: smokeCount }, () => ({
    angle: randomRange(random, 0, Math.PI * 2),
    radiusNorm: randomRange(random, 0.2, 0.86),
    delay: randomRange(random, 0.62, 0.88),
    driftNorm: randomRange(random, 0.16, 0.3),
    sizeNorm: randomRange(random, 0.11, 0.2),
  }));

  return { tile, tongues, sparks, smoke };
}

function seededRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

function randomRange(random: () => number, min: number, max: number): number {
  return min + (max - min) * random();
}

function easeOutCubic(value: number): number {
  return 1 - Math.pow(1 - value, 3);
}

function smoothstep(edge0: number, edge1: number, value: number): number {
  const t = clamp((value - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}
