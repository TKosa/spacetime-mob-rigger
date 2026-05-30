export interface GridGeometry {
  readonly directions: number;
  readonly facingAngles: number[];
  tileToPixel(q: number, r: number, size: number): { x: number; y: number };
  pixelToTile(px: number, py: number, size: number): { q: number; r: number };
  neighbors(q: number, r: number): Array<{ x: number; y: number }>;
  distance(x1: number, y1: number, x2: number, y2: number): number;
  isAdjacent(x1: number, y1: number, x2: number, y2: number): boolean;
  drawTilePath(
    ctx: CanvasRenderingContext2D,
    cx: number,
    cy: number,
    size: number,
    q?: number,
    r?: number
  ): void;
  fillTile(
    ctx: CanvasRenderingContext2D,
    cx: number,
    cy: number,
    size: number,
    q?: number,
    r?: number
  ): void;
  /** Return the visual centroid of a tile relative to the top-left origin returned by tileToPixel. */
  tileCentroid(size: number, q?: number, r?: number): { x: number; y: number };
  /** Return the painted footprint of one tile for visual asset sizing. */
  visualTileSize(size: number): { width: number; height: number };
  mapPixelDimensions(width: number, height: number, size: number): { w: number; h: number };
  snapFacing(angle: number): number;
  getNextEdgeFacing(currentFacing: number, direction: 'left' | 'right'): number;
  resolveTurnFacingForKey(key: string, x: number, y: number, currentFacing: number): number | null;
  resolveMovementDeltaForKey?(key: string, x: number, y: number): { dx: number; dy: number } | null;
  rotationStep: number;
  movementAngleTolerance: number;
  keyDirections: Record<string, { dx: number; dy: number; facing: number }>;
}
