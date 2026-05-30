import { getGrid, type GridGeometry } from '../../grid';
import type { MapDefinition } from '../../model/gamestate/GameState';
import type { VisualObjectPlacement, MapObjectPlacement } from '../../model/gamestate/types';
import { getMapObjectVisualDefinition, reportMapObjectImageLoadFailure } from '../../content/objectVisualRegistry';
import { getAssetImageUrl } from '../../settings/developmentMode';
import type { WorldRect } from './board';
import { subscribeToMapObjectImageUpdates } from './objectImages';
import { resolveMapObjectDrawSize, resolveMapObjectSpriteMetrics, resolveMapObjectWorldAnchor, type MapObjectSpriteInput, type ResolvedMapObjectSpriteMetrics } from './mapObjectSprites';
import type { Viewport } from './viewport';

function rectsIntersect(a: WorldRect, b: WorldRect): boolean {
    return !(a.right < b.left || a.bottom < b.top || a.left > b.right || a.top > b.bottom);
}

interface ObjectDrawEntryBase {
    /** Explicit admin-controlled render depth. Higher depths draw later. */
    renderDepth: number;
    /** World-space Y of the object's ground-contact point. */
    sortY: number;
    metrics: ResolvedMapObjectSpriteMetrics;
    /** World-space anchor position (add camera offset for screen coords). */
    anchorX: number;
    anchorY: number;
    /** True for animated objects rendered in the overlay div — skip canvas draw. */
    isAnimated: boolean;
    /** Optional draw opacity; used by placement previews. */
    alpha?: number;
}

/**
 * Entry returned by {@link StaticObjectLayerRenderer.getVisibleObjectEntries}
 * containing everything needed to draw one placement and sort it against actors.
 */
export type ObjectDrawEntry =
    | (ObjectDrawEntryBase & { item: MapObjectPlacement; kind: 'object' })
    | (ObjectDrawEntryBase & { item: VisualObjectPlacement; kind: 'visualObject' });

export function compareObjectDrawEntries(left: ObjectDrawEntry, right: ObjectDrawEntry): number {
    if (left.renderDepth !== right.renderDepth) return left.renderDepth - right.renderDepth;
    if (left.sortY !== right.sortY) return left.sortY - right.sortY;
    const leftBottom = left.anchorY + left.metrics.spriteCenterY + (left.metrics.drawHeight / 2);
    const rightBottom = right.anchorY + right.metrics.spriteCenterY + (right.metrics.drawHeight / 2);
    if (leftBottom !== rightBottom) return leftBottom - rightBottom;
    if (left.anchorX !== right.anchorX) return left.anchorX - right.anchorX;
    return left.item.id.localeCompare(right.item.id);
}

export class StaticObjectLayerRenderer {
    private readonly tileSize: number;
    private readonly requestRender: () => void;
    private readonly animatedOverlay: HTMLDivElement;
    private readonly unsubscribeMapObjectImageUpdates: () => void;
    private grid: GridGeometry;
    private map: MapDefinition;
    private objects: readonly MapObjectPlacement[] = [];
    private viewportWidth = 1;
    private viewportHeight = 1;
    private animatedObjects: MapObjectSpriteInput[] = [];
    /** Non-animated objects drawn per-frame on the actor canvas via Y-sorting. */
    private ySortedObjects: MapObjectSpriteInput[] = [];
    /**
     * All object draw entries (every object with resolvable metrics), pre-sorted
     * with the render comparator. Built lazily on first use after invalidation.
     * Visibility filter is applied per-call; sort order is preserved.
     */
    private cachedAllEntries: ObjectDrawEntry[] | null = null;
    private cachedVisibleEntries: ObjectDrawEntry[] | null = null;
    private cachedVisibleRectKey = '';
    private layoutDirty = true;
    private lastLayoutCameraOffsetX = Number.NaN;
    private lastLayoutCameraOffsetY = Number.NaN;
    private lastLayoutViewportW = 0;
    private lastLayoutViewportH = 0;

    constructor(
        tileSize: number,
        map: MapDefinition,
        objects: readonly MapObjectPlacement[],
        animatedOverlay: HTMLDivElement,
        requestRender: () => void
    ) {
        this.tileSize = tileSize;
        this.requestRender = requestRender;
        this.animatedOverlay = animatedOverlay;
        this.map = map;
        this.objects = objects;
        this.grid = getGrid(map.gridType);
        this.rebuildObjectLists();
        this.unsubscribeMapObjectImageUpdates = subscribeToMapObjectImageUpdates(() => {
            this.rebuildObjectLists();
            this.requestRender();
        });
    }

    public setMap(map: MapDefinition): void {
        this.map = map;
        this.grid = getGrid(map.gridType);
        this.rebuildObjectLists();
    }

    public setObjects(objects: readonly MapObjectPlacement[]): void {
        this.objects = objects;
        this.rebuildObjectLists();
    }

    public syncCanvasDimensions(viewportWidth: number, viewportHeight: number): void {
        this.viewportWidth = Math.max(1, Math.round(viewportWidth));
        this.viewportHeight = Math.max(1, Math.round(viewportHeight));
        this.animatedOverlay.style.width = `${this.viewportWidth}px`;
        this.animatedOverlay.style.height = `${this.viewportHeight}px`;
        this.layoutDirty = true;
        this.requestRender();
    }

    public drawAnimatedOverlays(viewport: Viewport): void {
        const offset = viewport.getCameraOffset();
        if (
            !this.layoutDirty
            && offset.x === this.lastLayoutCameraOffsetX
            && offset.y === this.lastLayoutCameraOffsetY
            && this.viewportWidth === this.lastLayoutViewportW
            && this.viewportHeight === this.lastLayoutViewportH
        ) {
            return;
        }
        this.renderAnimatedOverlays(offset);
        this.layoutDirty = false;
        this.lastLayoutCameraOffsetX = offset.x;
        this.lastLayoutCameraOffsetY = offset.y;
        this.lastLayoutViewportW = this.viewportWidth;
        this.lastLayoutViewportH = this.viewportHeight;
    }

    /**
     * Return draw entries for all objects visible in the viewport.
     * Animated objects are still included here so hit-testing and targeting can
     * resolve the same live object set that rendering uses, even though their
     * draw path is split into the overlay layer.
     * Each entry contains a `sortY` (ground-contact world Y) so the caller can
     * interleave objects with actors via the painter's algorithm.
     */
    public getVisibleObjectEntries(viewport: Viewport): ObjectDrawEntry[] {
        const visibleWorldRect = viewport.getVisibleWorldRect(this.tileSize * 2);
        const key = `${visibleWorldRect.left}|${visibleWorldRect.top}|${visibleWorldRect.right}|${visibleWorldRect.bottom}`;
        if (this.cachedVisibleEntries && key === this.cachedVisibleRectKey) {
            return this.cachedVisibleEntries;
        }

        const all = this.ensureSortedEntries();
        const visible: ObjectDrawEntry[] = [];
        for (let i = 0; i < all.length; i += 1) {
            const entry = all[i];
            const bounds = this.computeWorldBounds({ x: entry.anchorX, y: entry.anchorY }, entry.metrics);
            if (rectsIntersect(bounds, visibleWorldRect)) {
                visible.push(entry);
            }
        }
        this.cachedVisibleEntries = visible;
        this.cachedVisibleRectKey = key;
        return visible;
    }

    private ensureSortedEntries(): ObjectDrawEntry[] {
        if (this.cachedAllEntries) return this.cachedAllEntries;

        const entries: ObjectDrawEntry[] = [];
        for (const drawable of this.getDrawableSpriteInputs()) {
            const object = drawable.input;
            const anchor = resolveMapObjectWorldAnchor(object, this.tileSize, this.grid);
            const metrics = resolveMapObjectSpriteMetrics(object, this.tileSize, this.grid);
            if (!metrics) continue;

            const visualId = object.appearance ?? object.asset ?? object.id;
            const definition = getMapObjectVisualDefinition(visualId);
            const sortOrder = Number.isFinite(object.sortOrder) ? Math.trunc(Number(object.sortOrder)) : 0;
            entries.push({
                item: drawable.item,
                kind: drawable.kind,
                renderDepth: sortOrder,
                sortY: anchor.y,
                metrics,
                anchorX: anchor.x,
                anchorY: anchor.y,
                isAnimated: definition?.animated ?? false,
            });
        }

        entries.sort(compareObjectDrawEntries);

        this.cachedAllEntries = entries;
        return entries;
    }

    public destroy(): void {
        this.unsubscribeMapObjectImageUpdates();
        this.animatedOverlay.replaceChildren();
    }

    private rebuildObjectLists(): void {
        this.cachedAllEntries = null;
        this.cachedVisibleEntries = null;
        this.cachedVisibleRectKey = '';
        this.layoutDirty = true;
        this.animatedObjects = [];
        this.ySortedObjects = [];
        for (const { input: object } of this.getDrawableSpriteInputs()) {
            const visualId = object.appearance ?? object.asset ?? object.id;
            const definition = getMapObjectVisualDefinition(visualId);
            if (definition?.animated) {
                // Animated objects stay in the shared object list so interaction
                // code can target them just like any other visible world object.
                this.animatedObjects.push(object);
                continue;
            }
            // All non-animated objects are drawn per-frame on the actor canvas,
            // Y-sorted with actors, so they participate in the painter's algorithm.
            this.ySortedObjects.push(object);
        }
    }

    private getDrawableSpriteInputs(): Array<
        | { item: MapObjectPlacement; input: MapObjectSpriteInput; kind: 'object' }
        | { item: VisualObjectPlacement; input: MapObjectSpriteInput; kind: 'visualObject' }
    > {
        return [
            ...this.objects.map((object) => ({
                item: object,
                input: object,
                kind: 'object' as const,
            })),
            ...(this.map.visualObjects ?? []).map((visualObject) => ({
                item: visualObject,
                input: {
                    ...visualObject,
                    asset: visualObject.assetId,
                },
                kind: 'visualObject' as const,
            })),
        ];
    }

    private computeWorldBounds(
        anchor: { x: number; y: number },
        metrics: ResolvedMapObjectSpriteMetrics,
    ): WorldRect {
        const rotationRadians = metrics.rotationSteps * (Math.PI / 6);
        const halfWidth =
            Math.abs(Math.cos(rotationRadians)) * (metrics.drawWidth / 2) +
            Math.abs(Math.sin(rotationRadians)) * (metrics.drawHeight / 2);
        const halfHeight =
            Math.abs(Math.sin(rotationRadians)) * (metrics.drawWidth / 2) +
            Math.abs(Math.cos(rotationRadians)) * (metrics.drawHeight / 2);
        const centerX = anchor.x + metrics.spriteCenterX;
        const centerY = anchor.y + metrics.spriteCenterY;
        return {
            left: centerX - halfWidth,
            top: centerY - halfHeight,
            right: centerX + halfWidth,
            bottom: centerY + halfHeight,
            width: halfWidth * 2,
            height: halfHeight * 2,
        };
    }

    private renderAnimatedOverlays(offset: { x: number; y: number }): void {
        const visibleIds = new Set<string>();
        for (const object of this.animatedObjects) {
            const definition = getMapObjectVisualDefinition(object.appearance ?? object.asset ?? object.id);
            if (!definition) {
                continue;
            }
            const metrics = this.resolveAnimatedOverlayMetrics(object, definition);
            if (!metrics) {
                continue;
            }
            const anchor = resolveMapObjectWorldAnchor(object, this.tileSize, this.grid);
            const centerX = anchor.x + offset.x + metrics.spriteCenterX;
            const centerY = anchor.y + offset.y + metrics.spriteCenterY;
            const left = centerX - metrics.drawWidth / 2;
            const top = centerY - metrics.drawHeight / 2;

            if (
                left + metrics.drawWidth < 0
                || top + metrics.drawHeight < 0
                || left > this.viewportWidth
                || top > this.viewportHeight
            ) {
                continue;
            }

            const element = this.getOrCreateAnimatedOverlayElement(object, definition);
            element.style.display = 'block';
            element.style.width = `${Math.round(metrics.drawWidth)}px`;
            element.style.height = `${Math.round(metrics.drawHeight)}px`;
            const transformEffects = this.buildAnimatedOverlayTransform(object);
            const base = `translate3d(${left}px, ${top}px, 0)`;
            element.style.transform = transformEffects ? `${base} ${transformEffects}` : base;
            element.style.opacity = '1';
            visibleIds.add(object.id);
        }

        const children = this.animatedOverlay.children;
        for (let i = 0; i < children.length; i++) {
            const child = children[i];
            if (!(child instanceof HTMLImageElement)) {
                continue;
            }
            if (!visibleIds.has(child.dataset.objectId ?? '')) {
                child.style.display = 'none';
            }
        }
    }

    private getOrCreateAnimatedOverlayElement(
        object: MapObjectSpriteInput,
        definition: NonNullable<ReturnType<typeof getMapObjectVisualDefinition>>,
    ): HTMLImageElement {
        const existing = this.animatedOverlay.querySelector(`img[data-object-id="${CSS.escape(object.id)}"]`);
        const imagePath = getAssetImageUrl(definition.imagePath);
        if (existing instanceof HTMLImageElement) {
            existing.alt = definition.label;
            if (existing.src !== new URL(imagePath, window.location.href).href) {
                existing.src = imagePath;
            }

            return existing;
        }

        const image = document.createElement('img');
        image.dataset.objectId = object.id;
        image.alt = definition.label;
        image.draggable = false;
        image.decoding = 'async';
        image.src = imagePath;
        image.style.position = 'absolute';
        image.style.left = '0px';
        image.style.top = '0px';
        image.style.pointerEvents = 'none';
        image.style.transformOrigin = 'center';
        image.style.imageRendering = 'pixelated';
        image.style.display = 'none';
        image.onerror = () => {
            reportMapObjectImageLoadFailure(object.appearance ?? object.asset ?? object.id, definition.imagePath);
            image.style.display = 'none';
        };
        this.animatedOverlay.appendChild(image);
        return image;
    }

    private resolveAnimatedOverlayMetrics(
        object: MapObjectSpriteInput,
        definition: NonNullable<ReturnType<typeof getMapObjectVisualDefinition>>,
    ): { drawWidth: number; drawHeight: number; spriteCenterX: number; spriteCenterY: number } | null {
        return resolveMapObjectDrawSize(definition, this.tileSize, object, this.grid);
    }

    private buildAnimatedOverlayTransform(object: MapObjectSpriteInput): string {
        const transforms: string[] = [];
        const scaleX = object.flipHorizontal ? -1 : 1;
        const scaleY = object.flipVertical ? -1 : 1;
        if (scaleX !== 1 || scaleY !== 1) {
            transforms.push(`scale(${scaleX}, ${scaleY})`);
        }
        const rotationSteps = (((object.rotationSteps ?? 0) % 12) + 12) % 12;
        if (rotationSteps !== 0) {
            transforms.push(`rotate(${rotationSteps * 30}deg)`);
        }
        return transforms.join(' ');
    }
}
