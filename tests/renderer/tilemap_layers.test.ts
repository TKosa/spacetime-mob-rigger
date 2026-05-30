import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { MapDefinition, MapObjectPlacement, TileData } from '../../src/model/gamestate/GameState';

const terrainTextureListeners = new Set<(key: string) => void>();

vi.mock('../../src/renderer/tilemap/terrainTextures', () => ({
    getTerrainTexture: () => null,
    getTileTextureKey: (tile: { terrain: string; biome?: string }) => {
        if (tile.terrain === 'portal') {
            return null;
        }
        return tile.biome && tile.biome !== 'default' ? tile.biome : null;
    },
    subscribeToTerrainTextureUpdates: (listener: (key: string) => void) => {
        terrainTextureListeners.add(listener);
        return () => {
            terrainTextureListeners.delete(listener);
        };
    },
}));

vi.mock('../../src/renderer/tilemap/squarePathOverlay', () => ({
    drawSquarePathOverlay: () => undefined,
    prepareSquarePathAtlas: () => undefined,
}));

vi.mock('../../src/terrain/pathTileRegistry', () => ({
    getPathTileAtlasDefinition: () => null,
    getPathTileQuarterAtlasDefinition: () => null,
    loadPathTileAtlasImage: async () => new Image(),
    loadPathTilePreviewAtlasImage: async () => new Image(),
}));

vi.mock('../../src/terrain/pathAutotiler/activePathAutotiler', () => ({
    pathAutotiler: {
        resolveRenderTile: () => null,
    },
}));

vi.mock('../../src/renderer/tilemap/objectImages', () => ({
    subscribeToMapObjectImageUpdates: () => () => undefined,
}));

vi.mock('../../src/content/objectVisualRegistry', () => ({
    getMapObjectVisualDefinition: () => null,
}));

vi.mock('../../src/renderer/tilemap/mapObjectSprites', () => ({
    resolveMapObjectSpriteMetrics: () => ({
        drawWidth: 48,
        drawHeight: 48,
        rotationSteps: 0,
        spriteCenterY: -24,
    }),
    resolveMapObjectWorldAnchor: (object: { x: number; y: number }, tileSize: number) => ({
        x: object.x * tileSize,
        y: object.y * tileSize,
    }),
    drawResolvedMapObjectSprite: () => undefined,
}));

vi.mock('../../src/renderer/ActorSpriteCache', () => ({
    drawCachedActorSprite: () => undefined,
    getCachedActorSpriteDrawSize: () => 48,
}));

vi.mock('../../src/renderer/mobVisuals/index', () => ({
    drawMobVisual: () => undefined,
    getMobVisualDrawSize: () => 48,
}));

vi.mock('../../src/renderer/textSpriteCache', () => ({
    drawCachedLabel: () => undefined,
    drawCachedSpeechBubble: () => undefined,
    getCachedLabelSize: () => ({ width: 0, height: 0 }),
    getCachedSpeechBubbleSize: () => ({ width: 0, height: 0, bubbleHeight: 0 }),
}));

vi.mock('../../src/chat/speechBubbles', () => ({
    getSpeechBubble: () => null,
    hasActiveSpeechBubbles: () => false,
    getNextSpeechBubbleVisualChangeAtMs: () => null,
}));

import { MapLayerRenderer } from '../../src/renderer/tilemap/MapLayerRenderer';
import { RenderBoard } from '../../src/renderer/tilemap/board';
import { StaticObjectLayerRenderer } from '../../src/renderer/tilemap/StaticObjectLayerRenderer';
import { ActorRenderer } from '../../src/renderer/tilemap/ui/ActorRenderer';
import { resolveTileDrawMetrics } from '../../src/renderer/tilemap/board';
import { Viewport } from '../../src/renderer/tilemap/viewport';
import { getGrid } from '../../src/grid';

interface FakeCanvasContext {
    clearRect: ReturnType<typeof vi.fn>;
    drawImage: ReturnType<typeof vi.fn>;
    setTransform: ReturnType<typeof vi.fn>;
    save: ReturnType<typeof vi.fn>;
    restore: ReturnType<typeof vi.fn>;
    translate: ReturnType<typeof vi.fn>;
    rotate: ReturnType<typeof vi.fn>;
    scale: ReturnType<typeof vi.fn>;
    transform: ReturnType<typeof vi.fn>;
    clip: ReturnType<typeof vi.fn>;
    beginPath: ReturnType<typeof vi.fn>;
    arc: ReturnType<typeof vi.fn>;
    fill: ReturnType<typeof vi.fn>;
    stroke: ReturnType<typeof vi.fn>;
    fillRect: ReturnType<typeof vi.fn>;
    rect: ReturnType<typeof vi.fn>;
    moveTo: ReturnType<typeof vi.fn>;
    lineTo: ReturnType<typeof vi.fn>;
    closePath: ReturnType<typeof vi.fn>;
    imageSmoothingEnabled: boolean;
    globalAlpha: number;
    fillStyle: string;
    strokeStyle: string;
    lineWidth: number;
}

interface FillStyleCall {
    type: 'fillStyle';
    value: string;
}

interface FillRectCall {
    type: 'fillRect';
    args: [number, number, number, number];
}

function createFakeCanvasContext(): FakeCanvasContext {
    return {
        clearRect: vi.fn(),
        drawImage: vi.fn(),
        setTransform: vi.fn(),
        save: vi.fn(),
        restore: vi.fn(),
        translate: vi.fn(),
        rotate: vi.fn(),
        scale: vi.fn(),
        transform: vi.fn(),
        clip: vi.fn(),
        beginPath: vi.fn(),
        arc: vi.fn(),
        fill: vi.fn(),
        stroke: vi.fn(),
        fillRect: vi.fn(),
        rect: vi.fn(),
        moveTo: vi.fn(),
        lineTo: vi.fn(),
        closePath: vi.fn(),
        imageSmoothingEnabled: false,
        globalAlpha: 1,
        fillStyle: '',
        strokeStyle: '',
        lineWidth: 1,
    };
}

function createFillBatchCanvasContext() {
    const calls: Array<FillStyleCall | FillRectCall> = [];
    let currentFillStyle = '';
    const ctx = {
        clearRect: vi.fn(),
        drawImage: vi.fn(),
        setTransform: vi.fn(),
        save: vi.fn(),
        restore: vi.fn(),
        translate: vi.fn(),
        rotate: vi.fn(),
        scale: vi.fn(),
        transform: vi.fn(),
        clip: vi.fn(),
        beginPath: vi.fn(),
        arc: vi.fn(),
        fill: vi.fn(),
        stroke: vi.fn(),
        fillRect: vi.fn((x: number, y: number, width: number, height: number) => {
            calls.push({ type: 'fillRect', args: [x, y, width, height] });
        }),
        rect: vi.fn(),
        moveTo: vi.fn(),
        lineTo: vi.fn(),
        closePath: vi.fn(),
        imageSmoothingEnabled: false,
        globalAlpha: 1,
        strokeStyle: '',
        lineWidth: 1,
        get fillStyle() {
            return currentFillStyle;
        },
        set fillStyle(value: string) {
            currentFillStyle = value;
            calls.push({ type: 'fillStyle', value });
        },
    } as unknown as CanvasRenderingContext2D & { calls: Array<FillStyleCall | FillRectCall> };
    return { ctx, calls };
}

function installCanvasStub(): Map<HTMLCanvasElement, FakeCanvasContext> {
    const contexts = new Map<HTMLCanvasElement, FakeCanvasContext>();
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(function getContext(type: string) {
        if (type !== '2d') {
            return null;
        }
        let context = contexts.get(this);
        if (!context) {
            context = createFakeCanvasContext();
            contexts.set(this, context);
        }
        return context as unknown as CanvasRenderingContext2D;
    });
    return contexts;
}

function createMap(
    width: number,
    height: number,
    gridType: 'square' | 'hex' | 'triangle',
    objects: readonly MapObjectPlacement[] = [],
): MapDefinition {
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
        objects,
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

describe('tilemap layer renderers', () => {
    beforeEach(() => {
        terrainTextureListeners.clear();
        vi.restoreAllMocks();
        installCanvasStub();
    });

    it('invalidates only chunks that use the updated terrain texture', () => {
        const map = createMap(32, 16, 'square');
        map.tiles[0][0].biome = 'sand';
        map.tiles[0][20].biome = 'water';
        const backgroundCanvas = document.createElement('canvas');
        const requestRender = vi.fn();
        const renderer = new MapLayerRenderer(48, map, backgroundCanvas, requestRender);
        renderer.syncCanvasDimensions(1536, 768);

        const center = resolveTileDrawMetrics(getGrid('square'), 48, 15.5, 7.5);
        const viewport = createViewport(48, 1536, 768, { x: center.centerX, y: center.centerY });
        renderer.drawBackground(viewport);
        requestRender.mockClear();

        const dirtyChunkKeys = (renderer as unknown as { dirtyChunkKeys: Set<string> }).dirtyChunkKeys;
        expect([...dirtyChunkKeys]).toEqual([]);

        for (const listener of terrainTextureListeners) {
            listener('sand');
        }
        expect([...dirtyChunkKeys]).toEqual(['0:0']);

        for (const listener of terrainTextureListeners) {
            listener('water');
        }
        expect(new Set(dirtyChunkKeys)).toEqual(new Set(['0:0', '1:0']));
        expect(requestRender).toHaveBeenCalledTimes(2);
    });

    it('skips the background blit loop when the camera and visible chunks are unchanged', () => {
        const map = createMap(32, 16, 'square');
        const backgroundCanvas = document.createElement('canvas');
        const contexts = installCanvasStub();
        const requestRender = vi.fn();
        const renderer = new MapLayerRenderer(48, map, backgroundCanvas, requestRender);
        renderer.syncCanvasDimensions(1536, 768);

        const center = resolveTileDrawMetrics(getGrid('square'), 48, 15.5, 7.5);
        const viewport = createViewport(48, 1536, 768, { x: center.centerX, y: center.centerY });
        const ctx = contexts.get(backgroundCanvas)!;

        renderer.drawBackground(viewport);
        const clearCount = ctx.clearRect.mock.calls.length;
        const drawCount = ctx.drawImage.mock.calls.length;

        renderer.drawBackground(viewport);

        expect(ctx.clearRect.mock.calls.length).toBe(clearCount);
        expect(ctx.drawImage.mock.calls.length).toBe(drawCount);
    });

    it('returns updated visible object entries after setMap moves an object', () => {
        const initialObjects = [{ id: 'oak', x: 15, y: 7, asset: 'oak' } as never];
        const map = createMap(32, 16, 'square', initialObjects);
        const overlay = document.createElement('div');
        const requestRender = vi.fn();
        const renderer = new StaticObjectLayerRenderer(48, map, initialObjects, overlay, requestRender);
        renderer.syncCanvasDimensions(1536, 768);

        const center = resolveTileDrawMetrics(getGrid('square'), 48, 15.5, 7.5);
        const viewport = createViewport(48, 1536, 768, { x: center.centerX, y: center.centerY });

        const entriesBefore = renderer.getVisibleObjectEntries(viewport);
        expect(entriesBefore.length).toBe(1);
        expect(entriesBefore[0].anchorX).toBe(15 * 48);
        // sortY should equal the anchor Y (ground-contact point)
        expect(entriesBefore[0].sortY).toBe(entriesBefore[0].anchorY);

        const movedObjects = [{ id: 'oak', x: 16, y: 8, asset: 'oak' } as never];
        const movedMap = createMap(32, 16, 'square', movedObjects);
        renderer.setMap(movedMap);
        renderer.setObjects(movedObjects);

        const entriesAfter = renderer.getVisibleObjectEntries(viewport);
        expect(entriesAfter.length).toBe(1);
        expect(entriesAfter[0].anchorX).toBe(16 * 48);
    });

    it('applies object sortOrder without changing actor sortY', () => {
        const objects = [
            { id: 'crate', x: 10, y: 6, asset: 'crate', sortOrder: 72 } as never,
        ];
        const map = createMap(32, 16, 'square', objects);
        const overlay = document.createElement('div');
        const requestRender = vi.fn();
        const staticRenderer = new StaticObjectLayerRenderer(48, map, objects, overlay, requestRender);
        staticRenderer.syncCanvasDimensions(1536, 768);

        const center = resolveTileDrawMetrics(getGrid('square'), 48, 10.5, 6.5);
        const viewport = createViewport(48, 1536, 768, { x: center.centerX, y: center.centerY });
        const objectEntries = staticRenderer.getVisibleObjectEntries(viewport);
        expect(objectEntries).toHaveLength(1);
        expect(objectEntries[0].sortY).toBe(objectEntries[0].anchorY + 72);

        const actorRenderer = new ActorRenderer(48, () => true);
        const actorState = {
            current: { x: 10, y: 6 },
            target: { x: 10, y: 6 },
            currentCenter: { x: 480, y: 288 },
            targetCenter: { x: 480, y: 288 },
            worldMoveSpeedPerSecond: 0,
            opacity: 1,
            fadeState: 'visible',
            fadeFromOpacity: 1,
            fadeToOpacity: 1,
            fadeStartedAtMs: 0,
            fadeDurationMs: 0,
            lastServerSeenAtMs: 0,
            isInServerSet: true,
            data: {
                id: 'actor',
                kind: 'mob',
                entityType: 'slime',
                color: '#fff',
            },
        };
        const actorEntries = actorRenderer.collectVisibleActors(
            { getActorVisuals: () => new Map([['actor', actorState]]) } as any,
            { x: 10, y: 6 },
            { worldCenterToScreen: (center: { x: number; y: number }) => center } as Viewport,
            { getGrid: () => getGrid('square') } as any,
            {
                left: -1000,
                top: -1000,
                right: 1000,
                bottom: 1000,
                width: 2000,
                height: 2000,
            },
        );
        expect(actorEntries.actors).toHaveLength(1);
        expect(actorEntries.actors[0].sortY).toBe(actorState.currentCenter.y);
    });

    it('memoizes tile geometry within a frame and skips fractional coordinates', () => {
        const map = createMap(8, 8, 'square');
        const backgroundCanvas = document.createElement('canvas');
        const requestRender = vi.fn();
        const renderer = new MapLayerRenderer(48, map, backgroundCanvas, requestRender);
        const boardSpy = vi.spyOn(RenderBoard.prototype, 'getTileDrawMetrics');

        renderer.beginFrame();
        const first = renderer.getTileDrawMetrics(2, 3);
        const second = renderer.getTileDrawMetrics(2, 3);
        expect(second).toBe(first);
        expect(boardSpy).toHaveBeenCalledTimes(1);

        const fractionalFirst = renderer.getTileDrawMetrics(2.5, 3);
        const fractionalSecond = renderer.getTileDrawMetrics(2.5, 3);
        expect(fractionalSecond).not.toBe(fractionalFirst);
        expect(boardSpy).toHaveBeenCalledTimes(3);

        renderer.beginFrame();
        renderer.getTileDrawMetrics(2, 3);
        expect(boardSpy).toHaveBeenCalledTimes(4);
    });

    it('uses the precomputed tile center cache for integer tiles', () => {
        const map = createMap(8, 8, 'hex');
        const backgroundCanvas = document.createElement('canvas');
        const requestRender = vi.fn();
        const renderer = new MapLayerRenderer(48, map, backgroundCanvas, requestRender);
        const grid = getGrid('hex');
        const centroidSpy = vi.spyOn(grid, 'tileCentroid');
        centroidSpy.mockClear();

        renderer.beginFrame();
        const center = renderer.getTileWorldCenter(3, 4);
        const metrics = renderer.getTileDrawMetrics(3, 4);

        expect(center).toEqual(metrics ? { x: metrics.centerX, y: metrics.centerY } : center);
        expect(centroidSpy).not.toHaveBeenCalled();
    });

    it('reuses the actor draw array and slot objects across frames', () => {
        const actorRenderer = new ActorRenderer(48, (tile) => tile.x === 1 && tile.y === 1);
        const viewport = {
            worldCenterToScreen: (center: { x: number; y: number }) => center,
        } as Viewport;
        const viewportBounds = {
            left: -1000,
            top: -1000,
            right: 1000,
            bottom: 1000,
            width: 2000,
            height: 2000,
        };
        const firstState = {
            current: { x: 1, y: 1 },
            target: { x: 1, y: 1 },
            currentCenter: { x: 48, y: 48 },
            targetCenter: { x: 48, y: 48 },
            worldMoveSpeedPerSecond: 0,
            opacity: 1,
            fadeState: 'visible',
            fadeFromOpacity: 1,
            fadeToOpacity: 1,
            fadeStartedAtMs: 0,
            fadeDurationMs: 0,
            lastServerSeenAtMs: 0,
            isInServerSet: true,
            data: {
                id: 'actor-a',
                kind: 'mob',
                entityType: 'slime',
                color: '#0f0',
            },
        };
        const secondState = {
            ...firstState,
            currentCenter: { x: 96, y: 48 },
            targetCenter: { x: 96, y: 48 },
            data: {
                id: 'actor-b',
                kind: 'mob',
                entityType: 'slime',
                color: '#0f0',
            },
        };
        const entityManager = {
            getActorVisuals: () => new Map([['actor', firstState]]),
        } as any;

        const first = actorRenderer.collectVisibleActors(entityManager, { x: 1, y: 1 }, viewport, { getGrid: () => getGrid('square') } as any, viewportBounds);
        expect(first.actors).toHaveLength(1);
        const firstArray = first.actors;
        const firstEntry = first.actors[0];

        entityManager.getActorVisuals = () => new Map([['actor', secondState]]);
        const second = actorRenderer.collectVisibleActors(entityManager, { x: 1, y: 1 }, viewport, { getGrid: () => getGrid('square') } as any, viewportBounds);
        expect(second.actors).toBe(firstArray);
        expect(second.actors).toHaveLength(1);
        expect(second.actors[0]).toBe(firstEntry);
        expect(second.actors[0].id).toBe('actor-b');
        expect(second.actors[0].center.x).toBe(96);
    });

    it('batches resource bars into grouped fill passes', () => {
        const actorRenderer = new ActorRenderer(48, () => true);
        const { ctx, calls } = createFillBatchCanvasContext();
        const actorA = {
            id: 'actor-a',
            playerId: undefined,
            kind: 'mob' as const,
            entityType: 'slime',
            center: { x: 48, y: 48 },
            rotation: 180,
            color: '#ffffff',
            accessoriesJson: undefined,
            label: undefined,
            hp: 50,
            maxHp: 100,
            stamina: 20,
            maxStamina: 40,
            alpha: 1,
            isMoving: false,
            sortY: 48,
        };
        const actorB = {
            ...actorA,
            id: 'actor-b',
            center: { x: 96, y: 48 },
            sortY: 96,
        };

        actorRenderer.drawSingleActor(ctx, actorA, 0);
        actorRenderer.drawSingleActor(ctx, actorB, 0);
        actorRenderer.flushResourceBars(ctx);

        const fillStyleCalls = calls.filter((call): call is FillStyleCall => call.type === 'fillStyle');
        const fillRectCalls = calls.filter((call): call is FillRectCall => call.type === 'fillRect');

        expect(fillStyleCalls.map((call) => call.value)).toEqual([
            'rgba(0, 0, 0, 0.5)',
            'rgb(127, 127, 60)',
            '#22c55e',
        ]);
        expect(fillRectCalls).toHaveLength(8);
        expect(fillRectCalls[0].args[2]).toBeCloseTo(33.6);
        expect(fillRectCalls[4].args[2]).toBeCloseTo(16.8);
    });

    it('canonicalizes atlas transform when both flips are set', () => {
        const contexts = installCanvasStub();
        const backgroundCanvas = document.createElement('canvas');
        backgroundCanvas.width = 256;
        backgroundCanvas.height = 256;
        const map = createMap(2, 2, 'square');
        const renderer = new MapLayerRenderer(48, map, backgroundCanvas, vi.fn());
        const transform = (renderer as any).resolveAtlasCellTransform(3, true, true);
        expect(transform).toEqual({
            rotationSteps: 9,
            flipHorizontal: false,
            flipVertical: false,
        });
        const passthrough = (renderer as any).resolveAtlasCellTransform(2, true, false);
        expect(passthrough).toEqual({
            rotationSteps: 2,
            flipHorizontal: true,
            flipVertical: false,
        });
        contexts.clear();
    });
});
