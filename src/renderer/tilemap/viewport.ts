import type { GridGeometry } from '../../grid';
import type { MapDefinition, TilePosition } from '../../model/gamestate/GameState';
import type { PixelPosition } from './types';
import type { WorldRect } from './board';

export class Viewport {
    private cameraOffset = { x: 0, y: 0 };
    private containerRect: DOMRect | null = null;
    private tileSize: number;
    private constantCentroidGrid: GridGeometry | null = null;
    private constantCentroidTileSize: number = -1;
    private constantCentroidValue: { x: number; y: number } | null = null;

    constructor(tileSize: number) {
        this.tileSize = tileSize;
    }

    public setContainerRect(rect: DOMRect): void {
        this.containerRect = rect;
    }

    public setTileSize(tileSize: number): void {
        this.tileSize = tileSize;
        this.constantCentroidGrid = null;
        this.constantCentroidTileSize = -1;
        this.constantCentroidValue = null;
    }

    public setCameraOffset(x: number, y: number): void {
        this.cameraOffset = { x, y };
    }

    public getCameraOffset(): { x: number; y: number } {
        return this.cameraOffset;
    }

    public updateCameraFromWorldCenter(center: PixelPosition, container: HTMLElement): void {
        this.containerRect = container.getBoundingClientRect();
        const viewportWidth = this.containerRect.width;
        const viewportHeight = this.containerRect.height;

        // Calculate offset to center player in viewport
        const translateX = viewportWidth / 2 - center.x;
        const translateY = viewportHeight / 2 - center.y;

        this.cameraOffset = { x: translateX, y: translateY };
    }

    public worldToScreen(x: number, y: number, grid: GridGeometry): { x: number; y: number } {
        const p = grid.tileToPixel(x, y, this.tileSize);
        return {
            x: p.x + this.cameraOffset.x,
            y: p.y + this.cameraOffset.y
        };
    }

    public worldToScreenCenter(x: number, y: number, grid: GridGeometry): { x: number; y: number } {
        const screen = this.worldToScreen(x, y, grid);
        const c = this.getInterpolatedTileCentroid(x, y, grid);
        return { x: screen.x + c.x, y: screen.y + c.y };
    }

    public worldCenterToScreen(center: PixelPosition): { x: number; y: number } {
        return {
            x: center.x + this.cameraOffset.x,
            y: center.y + this.cameraOffset.y
        };
    }

    public worldTileCenter(x: number, y: number, grid: GridGeometry): { x: number; y: number } {
        const world = grid.tileToPixel(x, y, this.tileSize);
        const centroid = this.getInterpolatedTileCentroid(x, y, grid);
        return { x: world.x + centroid.x, y: world.y + centroid.y };
    }

    public screenToTile(
        canvasX: number,
        canvasY: number,
        grid: GridGeometry,
        mapWidth: number,
        mapHeight: number,
        margin = 0,
    ): TilePosition | null {
        // Convert screen coordinates into world tile coordinates using camera offset
        const worldX = canvasX - this.cameraOffset.x;
        const worldY = canvasY - this.cameraOffset.y;
        const tile = grid.pixelToTile(worldX, worldY, this.tileSize);

        if (tile.q < -margin || tile.r < -margin || tile.q >= mapWidth + margin || tile.r >= mapHeight + margin) {
            return null;
        }

        return { x: tile.q, y: tile.r };
    }

    public screenToTileInBounds(
        canvasX: number,
        canvasY: number,
        grid: GridGeometry,
        bounds: { minX: number; minY: number; maxX: number; maxY: number },
        margin = 0,
    ): TilePosition | null {
        const worldX = canvasX - this.cameraOffset.x;
        const worldY = canvasY - this.cameraOffset.y;
        const tile = grid.pixelToTile(worldX, worldY, this.tileSize);

        if (
            tile.q < bounds.minX - margin
            || tile.r < bounds.minY - margin
            || tile.q > bounds.maxX + margin
            || tile.r > bounds.maxY + margin
        ) {
            return null;
        }

        return { x: tile.q, y: tile.r };
    }

    public screenToWorld(canvasX: number, canvasY: number): { x: number; y: number } {
        return {
            x: canvasX - this.cameraOffset.x,
            y: canvasY - this.cameraOffset.y
        };
    }

    public getVisibleWorldRect(margin = 0): WorldRect {
        const width = this.containerRect?.width ?? 0;
        const height = this.containerRect?.height ?? 0;
        const left = -this.cameraOffset.x - margin;
        const top = -this.cameraOffset.y - margin;
        const right = left + width + margin * 2;
        const bottom = top + height + margin * 2;
        return {
            left,
            top,
            right,
            bottom,
            width: Math.max(0, right - left),
            height: Math.max(0, bottom - top),
        };
    }

    /**
     * Interpolate tile centroid continuously for fractional tile coordinates.
     * This prevents visible jitter on grids (notably triangles) where centroid
     * differs by tile parity while entities are moving between tiles.
     */
    public getInterpolatedTileCentroid(x: number, y: number, grid: GridGeometry): { x: number; y: number } {
        // Fast path: grids whose centroid is independent of (q, r) — hex and
        // square by default — short-circuit before any per-call centroid math.
        const constant = this.getConstantCentroid(grid);
        if (constant) {
            return constant;
        }

        const q0 = Math.floor(x);
        const r0 = Math.floor(y);
        const fx = x - q0;
        const fy = y - r0;

        const c00 = grid.tileCentroid(this.tileSize, q0, r0);
        if (fx === 0 && fy === 0) {
            return c00;
        }

        const c10 = grid.tileCentroid(this.tileSize, q0 + 1, r0);
        const c01 = grid.tileCentroid(this.tileSize, q0, r0 + 1);
        const c11 = grid.tileCentroid(this.tileSize, q0 + 1, r0 + 1);

        const cx =
            c00.x * (1 - fx) * (1 - fy) +
            c10.x * fx * (1 - fy) +
            c01.x * (1 - fx) * fy +
            c11.x * fx * fy;
        const cy =
            c00.y * (1 - fx) * (1 - fy) +
            c10.y * fx * (1 - fy) +
            c01.y * (1 - fx) * fy +
            c11.y * fx * fy;

        return { x: cx, y: cy };
    }

    /**
     * Probes whether the active grid's tileCentroid is independent of (q, r).
     * Hex and square grids use the default centroid ({size/2, size/2}) and pass.
     * Triangle fails because centroid differs by tile parity — it needs the
     * full bilinear blend. A custom grid whose tileCentroid varies with (q, r)
     * must produce differing values at one of the 4 sample coords below to
     * opt out of the fast path.
     */
    private getConstantCentroid(grid: GridGeometry): { x: number; y: number } | null {
        if (this.constantCentroidGrid === grid && this.constantCentroidTileSize === this.tileSize) {
            return this.constantCentroidValue;
        }
        const c00 = grid.tileCentroid(this.tileSize, 0, 0);
        const c10 = grid.tileCentroid(this.tileSize, 1, 0);
        const c01 = grid.tileCentroid(this.tileSize, 0, 1);
        const c11 = grid.tileCentroid(this.tileSize, 1, 1);
        const isConstant =
            c00.x === c10.x && c00.x === c01.x && c00.x === c11.x &&
            c00.y === c10.y && c00.y === c01.y && c00.y === c11.y;
        this.constantCentroidGrid = grid;
        this.constantCentroidTileSize = this.tileSize;
        this.constantCentroidValue = isConstant ? { x: c00.x, y: c00.y } : null;
        return this.constantCentroidValue;
    }
}
