import { describe, expect, it } from 'vitest';

import { getGrid } from '../../src/grid';
import type { MapDefinition, TileData } from '../../src/model/gamestate/GameState';
import { RenderBoard, resolveTileDrawMetrics } from '../../src/renderer/tilemap/board';
import { Viewport } from '../../src/renderer/tilemap/viewport';

function createMap(width: number, height: number, gridType: 'square' | 'hex' | 'triangle'): MapDefinition {
    const tiles: TileData[][] = [];
    for (let y = 0; y < height; y += 1) {
        const row: TileData[] = [];
        for (let x = 0; x < width; x += 1) {
            row.push({
                x,
                y,
                terrain: 'floor',
                walkable: true,
                biome: 'grass',
            });
        }
        tiles.push(row);
    }

    return {
        width,
        height,
        gridType,
        tiles,
        portals: [],
        objects: [],
        spawnPoints: {},
        pathLayers: [],
        pathBorderContinuations: [],
        pathLayer: [],
        authoredTileMap: null,
    };
}

function createViewport(tileSize: number, width: number, height: number, center: { x: number; y: number }): Viewport {
    const viewport = new Viewport(tileSize);
    const container = document.createElement('div');
    container.getBoundingClientRect = () => new DOMRect(0, 0, width, height);
    viewport.setContainerRect(new DOMRect(0, 0, width, height));
    viewport.updateCameraFromWorldCenter(center, container);
    return viewport;
}

describe('tilemap board helper', () => {
    it('computes positive tile metrics for square, hex, and triangle grids', () => {
        for (const gridType of ['square', 'hex', 'triangle'] as const) {
            const metrics = resolveTileDrawMetrics(getGrid(gridType), 48, 5, 7);
            expect(metrics.spanWidth).toBeGreaterThan(0);
            expect(metrics.spanHeight).toBeGreaterThan(0);
            expect(Number.isFinite(metrics.centerX)).toBe(true);
            expect(Number.isFinite(metrics.centerY)).toBe(true);
        }
    });

    it('chunks maps in tile space regardless of board shape', () => {
        const board = new RenderBoard(createMap(33, 17, 'hex'), getGrid('hex'), 48, 16);
        expect(board.getChunkCount()).toEqual({ cols: 3, rows: 2 });
        expect(board.getChunk(2, 1, 0).tileBounds).toEqual({
            startX: 32,
            startY: 16,
            endX: 33,
            endY: 17,
        });
    });

    it('includes adjacent chunks when the viewport crosses a seam', () => {
        const tileSize = 48;
        const map = createMap(32, 32, 'square');
        const board = new RenderBoard(map, getGrid('square'), tileSize, 16);
        const seamCenter = resolveTileDrawMetrics(getGrid('square'), tileSize, 15.5, 15.5);
        const viewport = createViewport(tileSize, 160, 160, {
            x: seamCenter.centerX,
            y: seamCenter.centerY,
        });

        const keys = new Set(board.getVisibleChunks(viewport, 0, 0).map((chunk) => chunk.key));

        expect(keys.has('0:0')).toBe(true);
        expect(keys.has('1:0')).toBe(true);
        expect(keys.has('0:1')).toBe(true);
        expect(keys.has('1:1')).toBe(true);
    });
});
