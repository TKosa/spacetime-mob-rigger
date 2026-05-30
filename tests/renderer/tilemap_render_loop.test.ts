import { beforeEach, describe, expect, it, vi } from 'vitest';

import { IDLE_FRAME_INTERVAL_MS } from '../../src/renderer/tilemap/constants';

vi.mock('../../src/content/objectVisualRegistry', () => ({
    getMapObjectVisualDefinition: () => null,
    reportMapObjectImageLoadFailure: () => undefined,
}));

vi.mock('../../src/renderer/tilemap/objectImages', () => ({
    getMapObjectImage: () => null,
    invalidateMapObjectImage: () => undefined,
    subscribeToMapObjectImageUpdates: () => () => undefined,
}));

vi.mock('../../src/renderer/tilemap/ui/WorldMarkerRenderer', () => ({
    WorldMarkerRenderer: class {
        public drawVisualAssets(): void {}
        public drawNpcs(): void {}
        public drawLootChests(): void {}
    },
}));

vi.mock('../../src/renderer/tilemap/visualAssetImages', () => ({
    getVisualAssetImage: () => null,
}));

import { TileMapRenderer } from '../../src/renderer/tilemap/TileMapRenderer2D';

type RenderState = { hasActualActivity: boolean; hasIdleAnimation: boolean };

function createCanvasContextStub() {
    return {
        clearRect: vi.fn(),
        setTransform: vi.fn(),
        fillRect: vi.fn(),
        drawImage: vi.fn(),
        beginPath: vi.fn(),
        moveTo: vi.fn(),
        lineTo: vi.fn(),
        stroke: vi.fn(),
        save: vi.fn(),
        restore: vi.fn(),
        translate: vi.fn(),
        rotate: vi.fn(),
        scale: vi.fn(),
        clip: vi.fn(),
        setLineDash: vi.fn(),
        fill: vi.fn(),
        arc: vi.fn(),
        rect: vi.fn(),
        imageSmoothingEnabled: false,
        globalAlpha: 1,
        fillStyle: '',
        strokeStyle: '',
        lineWidth: 1,
    };
}

function createRendererStub() {
    const renderer = Object.create(TileMapRenderer.prototype) as TileMapRenderer & {
        renderScene: ReturnType<typeof vi.fn>;
        handleAnimationFrame: (time: number) => void;
        handleIdleTimeout: () => void;
        animationFrameId: number | null;
        renderTimeoutId: number | null;
        lastFrameTimestamp: number | null;
        lastIdleFrameTimestamp: number | null;
        pendingRender: boolean;
        isRenderingFrame: boolean;
        destroyed: boolean;
    };

    renderer.renderScene = vi.fn();
    renderer.handleAnimationFrame = (time: number) => {
        (renderer as any).runRenderFrame(time);
    };
    renderer.handleIdleTimeout = () => {
        renderer.renderTimeoutId = null;
        const now = performance.now();
        if (renderer.lastIdleFrameTimestamp !== null) {
            const elapsedSinceIdleFrame = now - renderer.lastIdleFrameTimestamp;
            if (elapsedSinceIdleFrame < IDLE_FRAME_INTERVAL_MS) {
                renderer.renderTimeoutId = window.setTimeout(
                    renderer.handleIdleTimeout,
                    IDLE_FRAME_INTERVAL_MS - elapsedSinceIdleFrame,
                );
                return;
            }
        }
        (renderer as any).runRenderFrame(now);
    };
    renderer.animationFrameId = null;
    renderer.renderTimeoutId = null;
    renderer.lastFrameTimestamp = null;
    renderer.lastIdleFrameTimestamp = null;
    renderer.pendingRender = false;
    renderer.isRenderingFrame = false;
    renderer.destroyed = false;

    return renderer;
}

function createLowerOverlayRendererStub() {
    const renderer = createRendererStub() as any;
    const lowerOverlayCtx = createCanvasContextStub();
    const ctx = createCanvasContextStub();
    const drawActiveTiles = vi.fn();
    const drawHoverHighlight = vi.fn();
    const drawPathTilePlacementPreview = vi.fn();
    const drawBiomeRegionPlacementPreview = vi.fn();
    const drawMapObjectPlacementPreview = vi.fn();
    const drawPathLines = vi.fn();
    const drawQueueMarkers = vi.fn();

    Object.assign(renderer, {
        ctx,
        lowerOverlayCtx,
        canvas: { width: 320, height: 180 },
        lowerOverlayCanvas: { width: 320, height: 180 },
        canvasDevicePixelRatio: 1,
        canvasLogicalWidth: 320,
        canvasLogicalHeight: 180,
        gameState: {
            getNpcs: () => [],
            getCurrentMapId: () => 'test-map',
            getMap: () => ({ width: 8, height: 8, gridType: 'square' }),
            getCharacterPosition: () => null,
        },
        mapLayer: {
            beginFrame: vi.fn(),
            drawBackground: vi.fn(),
            getMap: () => ({ width: 8, height: 8, gridType: 'square' }),
            getGrid: () => ({ distance: () => 0 }),
            getTileWorldCenter: (x: number, y: number) => ({ x: x * 48, y: y * 48 }),
        },
        entityManager: {
            updateActorVisuals: () => ({ hasActiveAnimation: false, clearedSnapTarget: false }),
            getSelfActorState: () => null,
            updateEffects: () => false,
            renderEffectsOverlay: vi.fn(),
            getActorVisuals: () => new Map(),
        },
        interactionManager: {
            checkHoveredActorExists: vi.fn(),
            checkHoveredObjectExists: vi.fn(),
            getHoveredTile: () => ({ tile: null, inFog: false }),
        },
        uiRenderer: {
            beginFrame: vi.fn(),
            drawActiveTiles,
            drawHoverHighlight,
            drawPathTilePlacementPreview,
            drawBiomeRegionPlacementPreview,
            drawMapObjectPlacementPreview,
            drawPathLines,
            drawQueueMarkers,
            drawNpcs: vi.fn(),
            drawHoveredActorTooltip: vi.fn(),
            collectVisibleActors: () => ({ actors: [], hasSpeechBubbles: false }),
        },
        staticObjectLayer: {
            drawAnimatedOverlays: vi.fn(),
            getVisibleObjectEntries: () => [],
        },
        viewport: {
            updateCameraFromWorldCenter: vi.fn(),
            getInterpolatedTileCentroid: () => ({ x: 0, y: 0 }),
            worldCenterToScreen: (center: { x: number; y: number }) => center,
            worldToScreen: (x: number, y: number) => ({ x, y }),
            worldTileCenter: (x: number, y: number) => ({ x: x * 48, y: y * 48 }),
            getCameraOffset: () => ({ x: 0, y: 0 }),
        },
        portalTransition: null,
        cameraFocus: null,
        lastCharacterPosition: null,
        selfSnapTarget: null,
        activeZones: [],
        destroyed: false,
        lowerOverlayDirty: false,
        frameTileWorldCenterCache: new Map(),
        lastFrameTimestamp: null,
    });

    (renderer as any).drawYSorted = vi.fn(() => false);
    (renderer as any).drawActiveZones = vi.fn();
    (renderer as any).applyWorldFogOverlay = vi.fn();
    (renderer as any).updateCamera = vi.fn();

    return { renderer, lowerOverlayCtx, ctx, drawActiveTiles, drawHoverHighlight, drawPathTilePlacementPreview, drawBiomeRegionPlacementPreview, drawMapObjectPlacementPreview, drawPathLines, drawQueueMarkers };
}

describe('TileMapRenderer idle render scheduling', () => {
    beforeEach(() => {
        vi.restoreAllMocks();
    });

    it('throttles idle-only frames with a timeout instead of rAF', () => {
        const renderer = createRendererStub();
        const requestAnimationFrameSpy = vi.spyOn(globalThis, 'requestAnimationFrame').mockReturnValue(17);
        const setTimeoutSpy = vi.spyOn(globalThis, 'setTimeout').mockReturnValue(23 as unknown as ReturnType<typeof setTimeout>);
        const clearTimeoutSpy = vi.spyOn(globalThis, 'clearTimeout');
        renderer.renderScene.mockReturnValue({
            hasActualActivity: false,
            hasIdleAnimation: true,
        } satisfies RenderState);

        (renderer as any).runRenderFrame(100);

        expect(requestAnimationFrameSpy).not.toHaveBeenCalled();
        expect(setTimeoutSpy).toHaveBeenCalledTimes(1);
        expect(setTimeoutSpy).toHaveBeenCalledWith(expect.any(Function), IDLE_FRAME_INTERVAL_MS);
        expect(clearTimeoutSpy).not.toHaveBeenCalled();
        expect(renderer.renderTimeoutId).toBe(23);
        expect(renderer.lastIdleFrameTimestamp).toBe(100);
    });

    it('reschedules the remaining idle delay when a timeout fires too early', () => {
        const renderer = createRendererStub();
        const requestAnimationFrameSpy = vi.spyOn(globalThis, 'requestAnimationFrame').mockReturnValue(17);
        const setTimeoutSpy = vi.spyOn(globalThis, 'setTimeout').mockReturnValue(23 as unknown as ReturnType<typeof setTimeout>);
        const clearTimeoutSpy = vi.spyOn(globalThis, 'clearTimeout');
        const nowSpy = vi.spyOn(performance, 'now').mockReturnValue(1030);
        renderer.lastIdleFrameTimestamp = 1000;

        renderer.handleIdleTimeout();

        expect(nowSpy).toHaveBeenCalled();
        expect(requestAnimationFrameSpy).not.toHaveBeenCalled();
        expect(setTimeoutSpy).toHaveBeenCalledTimes(1);
        expect(setTimeoutSpy).toHaveBeenCalledWith(expect.any(Function), IDLE_FRAME_INTERVAL_MS - 30);
        expect(clearTimeoutSpy).not.toHaveBeenCalled();
        expect(renderer.renderTimeoutId).toBe(23);
    });

    it('cancels the idle timeout and wakes immediately when new work arrives', () => {
        const renderer = createRendererStub();
        const requestAnimationFrameSpy = vi.spyOn(globalThis, 'requestAnimationFrame').mockReturnValue(17);
        const setTimeoutSpy = vi.spyOn(globalThis, 'setTimeout').mockReturnValue(23 as unknown as ReturnType<typeof setTimeout>);
        const clearTimeoutSpy = vi.spyOn(globalThis, 'clearTimeout');
        renderer.renderScene.mockReturnValue({
            hasActualActivity: false,
            hasIdleAnimation: true,
        } satisfies RenderState);

        (renderer as any).runRenderFrame(100);
        renderer.renderScene.mockReturnValue({
            hasActualActivity: true,
            hasIdleAnimation: false,
        } satisfies RenderState);
        renderer.pendingRender = true;

        (renderer as any).scheduleRender();

        expect(clearTimeoutSpy).toHaveBeenCalledWith(23);
        expect(requestAnimationFrameSpy).toHaveBeenCalledTimes(1);
        expect(setTimeoutSpy).toHaveBeenCalledTimes(1);
        expect(renderer.renderTimeoutId).toBeNull();
        expect(renderer.pendingRender).toBe(true);
    });

    it('uses a timeout until the next speech-bubble visual change', () => {
        const renderer = createRendererStub();
        const requestAnimationFrameSpy = vi.spyOn(globalThis, 'requestAnimationFrame').mockReturnValue(17);
        const setTimeoutSpy = vi.spyOn(globalThis, 'setTimeout').mockReturnValue(23 as unknown as ReturnType<typeof setTimeout>);
        renderer.renderScene.mockReturnValue({
            hasActualActivity: false,
            hasIdleAnimation: false,
            hasSpeechBubbles: true,
            speechBubbleNextChangeAtMs: 250,
        } satisfies RenderState & { hasSpeechBubbles: boolean; speechBubbleNextChangeAtMs: number | null });

        (renderer as any).runRenderFrame(100);

        expect(requestAnimationFrameSpy).not.toHaveBeenCalled();
        expect(setTimeoutSpy).toHaveBeenCalledTimes(1);
        expect(setTimeoutSpy).toHaveBeenCalledWith(expect.any(Function), 150);
        expect(renderer.renderTimeoutId).toBe(23);
    });

    it('skips redrawing the lower overlay when it is clean', () => {
        const { renderer, lowerOverlayCtx, drawActiveTiles, drawHoverHighlight } = createLowerOverlayRendererStub();

        (TileMapRenderer.prototype as any).renderScene.call(renderer, 100);

        expect(lowerOverlayCtx.clearRect).not.toHaveBeenCalled();
        expect(drawActiveTiles).not.toHaveBeenCalled();
        expect(drawHoverHighlight).not.toHaveBeenCalled();
    });

    it('redraws the lower overlay once when marked dirty', () => {
        const { renderer, lowerOverlayCtx, drawActiveTiles, drawHoverHighlight, drawPathLines, drawQueueMarkers } = createLowerOverlayRendererStub();
        renderer.lowerOverlayDirty = true;

        (TileMapRenderer.prototype as any).renderScene.call(renderer, 100);

        expect(lowerOverlayCtx.clearRect).toHaveBeenCalledTimes(1);
        expect(drawActiveTiles).toHaveBeenCalledTimes(1);
        expect(drawHoverHighlight).toHaveBeenCalledTimes(1);
        expect(drawPathLines).toHaveBeenCalledTimes(1);
        expect(drawQueueMarkers).toHaveBeenCalledTimes(1);
        expect(renderer.lowerOverlayDirty).toBe(false);
    });

    it('reuses the same fog cache canvas across rebuilds', () => {
        const cacheCtx = createCanvasContextStub();
        const originalCreateElement = document.createElement.bind(document);
        const canvas = {
            width: 0,
            height: 0,
            getContext: vi.fn(() => cacheCtx),
        } as any;
        const createElementSpy = vi.spyOn(document, 'createElement').mockImplementation(((tagName: string) => {
            if (tagName === 'canvas') {
                return canvas;
            }
            return originalCreateElement(tagName);
        }) as typeof document.createElement);

        const renderer = {
            currentMapId: 'test-map',
            activeRadius: 1,
            tileSize: 48,
            mapLayer: {
                getMap: () => ({ width: 2, height: 2, gridType: 'square', visibilityMode: 'partial_map' }),
                getGrid: () => ({
                    distance: () => 2,
                    fillTile: vi.fn(),
                }),
            },
            viewport: {
                worldTileCenter: (x: number, y: number) => ({ x: x * 48, y: y * 48 }),
            },
            fogOverlayCanvas: null,
            fogOverlayCtx: null,
            fogOverlayOriginX: 0,
            fogOverlayOriginY: 0,
            fogOverlayWorldWidth: 0,
            fogOverlayWorldHeight: 0,
            fogOverlayKey: null,
        } as any;

        const first = (TileMapRenderer.prototype as any).ensureFogOverlayCache.call(renderer, 0, 0);
        const second = (TileMapRenderer.prototype as any).ensureFogOverlayCache.call(renderer, 1, 0);

        expect(first).toBe(canvas);
        expect(second).toBe(canvas);
        expect(createElementSpy).toHaveBeenCalledTimes(1);
        expect(canvas.width).toBeGreaterThan(0);
        expect(canvas.height).toBeGreaterThan(0);
    });

    it('rebuilds the active-radius mask only when the player tile or radius changes', () => {
        const distance = vi.fn((cx: number, cy: number, x: number, y: number) => Math.max(Math.abs(cx - x), Math.abs(cy - y)));
        const renderer = {
            gameState: {
                getCharacterPosition: () => null,
            },
            mapLayer: {
                getMap: () => ({ width: 8, height: 8, gridType: 'square' }),
                getGrid: () => ({ distance }),
            },
            lastCharacterPosition: { x: 3, y: 3 },
            activeRadius: 2,
            activeRangeMask: null,
            activeRangeMaskMapWidth: 0,
            activeRangeMaskMapHeight: 0,
            activeRangeMaskCenterX: Number.NaN,
            activeRangeMaskCenterY: Number.NaN,
            activeRangeMaskRadius: Number.NaN,
            refreshActiveRangeMask(center?: { x: number; y: number }) {
                return (TileMapRenderer.prototype as any).refreshActiveRangeMask.call(this, center);
            },
        } as any;

        expect((TileMapRenderer.prototype as any).isWithinActiveRadius.call(renderer, { x: 4, y: 3 })).toBe(true);
        const firstCallCount = distance.mock.calls.length;
        expect(firstCallCount).toBeGreaterThan(0);

        expect((TileMapRenderer.prototype as any).isWithinActiveRadius.call(renderer, { x: 4, y: 3 })).toBe(true);
        expect(distance).toHaveBeenCalledTimes(firstCallCount);

        renderer.lastCharacterPosition = { x: 4, y: 3 };
        expect((TileMapRenderer.prototype as any).isWithinActiveRadius.call(renderer, { x: 4, y: 3 })).toBe(true);
        expect(distance).toHaveBeenCalledTimes(firstCallCount + 25);

        renderer.activeRadius = 3;
        expect((TileMapRenderer.prototype as any).isWithinActiveRadius.call(renderer, { x: 6, y: 3 })).toBe(true);
        expect(distance.mock.calls.length).toBeGreaterThan(firstCallCount + 25);
    });
});
