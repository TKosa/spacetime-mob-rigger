import type { TileMapRenderer } from '../renderer/tilemap/TileMapRenderer';

const STRETCH_STEP = 0.05;
const MIN_UNIFORM_STRETCH = 0.1;
export const MAP_OBJECT_PLACEMENT_UNIFORM_STRETCH_CHANGED_EVENT = 'map-object-placement-uniform-stretch-changed';

let currentUniformStretch = 1;

function isEditableTarget(target: EventTarget | null): boolean {
  return target instanceof HTMLInputElement
    || target instanceof HTMLTextAreaElement
    || target instanceof HTMLSelectElement
    || (target instanceof HTMLElement && target.isContentEditable);
}

export function getMapObjectPlacementUniformStretch(): number {
  return currentUniformStretch;
}

function logUniformStretch(): void {
  console.log('[MapObjectPlacementUniformStretch]', currentUniformStretch);
}

function dispatchUniformStretchChanged(): void {
  window.dispatchEvent(new CustomEvent(MAP_OBJECT_PLACEMENT_UNIFORM_STRETCH_CHANGED_EVENT, {
    detail: {
      stretchX: currentUniformStretch,
      stretchY: currentUniformStretch,
    },
  }));
}

export function createVisualAssetPlacementOffsetHotkeys(renderer: Pick<TileMapRenderer, 'requestRender'>): { dispose(): void } {
  const handleWheel = (event: WheelEvent): void => {
    if (!event.shiftKey || isEditableTarget(event.target)) {
      return;
    }

    const direction = event.deltaY < 0 ? 1 : -1;
    currentUniformStretch = Math.max(
      MIN_UNIFORM_STRETCH,
      Number((currentUniformStretch + direction * STRETCH_STEP).toFixed(2)),
    );
    logUniformStretch();
    dispatchUniformStretchChanged();
    renderer.requestRender();
    event.preventDefault();
    event.stopPropagation();
    event.stopImmediatePropagation();
  };

  window.addEventListener('wheel', handleWheel, { capture: true, passive: false });

  return {
    dispose(): void {
      window.removeEventListener('wheel', handleWheel, true);
    },
  };
}
