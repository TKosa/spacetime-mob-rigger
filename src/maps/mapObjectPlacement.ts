export interface MapObjectPlacementLike {
  readonly x: number;
  readonly y: number;
  readonly sortOrder?: number;
  readonly offsetX?: number;
  readonly offsetY?: number;
}

export interface NormalizedMapObjectPlacement {
  readonly x: number;
  readonly y: number;
  readonly sortOrder: number;
  readonly offsetX: number;
  readonly offsetY: number;
  readonly stretchX: number;
  readonly stretchY: number;
}

function clampOffset(offset: number): number {
  const safeOffset = Number.isFinite(offset) ? offset : 0;
  return Math.max(-1, Math.min(1, safeOffset));
}

function normalizeStretch(stretch: number | undefined): number {
  if (typeof stretch !== 'number' || !Number.isFinite(stretch) || stretch <= 0) {
    return 1;
  }
  return stretch;
}

export function normalizeMapObjectPlacement<T extends MapObjectPlacementLike>(placement: T): T & NormalizedMapObjectPlacement {
  // This helper only normalizes per-instance visual metadata. Callers still own
  // any map-bounds validation or clamping for x/y tile coordinates.
  return {
    ...placement,
    x: placement.x,
    y: placement.y,
    sortOrder: Math.trunc(Number.isFinite(placement.sortOrder) ? Number(placement.sortOrder) : 0),
    offsetX: clampOffset(placement.offsetX ?? 0),
    offsetY: clampOffset(placement.offsetY ?? 0),
    stretchX: normalizeStretch((placement as T & { stretchX?: number }).stretchX),
    stretchY: normalizeStretch((placement as T & { stretchY?: number }).stretchY),
  };
}
