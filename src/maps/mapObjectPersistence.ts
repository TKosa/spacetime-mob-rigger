import { normalizeMapObjectPlacement } from './mapObjectPlacement';
import { isSyntheticTiledMapObjectAssetId } from './syntheticTileObjects';
import type { MapObjectPlacement } from '../model/gamestate/types';
import type { MapObjectPlacementRecord } from '../spacetime/types';

export interface CanonicalMapObjectRecord {
  readonly id: string;
  readonly objectType?: string;
  readonly asset?: string;
  readonly x: number;
  readonly y: number;
  readonly sortOrder: number;
  readonly offsetX: number;
  readonly offsetY: number;
  readonly stretchX: number;
  readonly stretchY: number;
  readonly flipHorizontal: boolean;
  readonly flipVertical: boolean;
  readonly rotationSteps: number;
  readonly layer?: string;
  readonly isHidden?: boolean;
  readonly metadata?: unknown;
}

function readFiniteNumber(value: unknown, fallback: number): number {
  const numeric = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(numeric) ? numeric : fallback;
}

export function coerceAuthoritativeMapObjectRecord(
  record: MapObjectPlacementRecord,
): MapObjectPlacementRecord {
  const normalized = normalizeMapObjectPlacement({
    x: readFiniteNumber(record.x, 0),
    y: readFiniteNumber(record.y, 0),
    sortOrder: readFiniteNumber(record.sortOrder, 0),
    offsetX: readFiniteNumber(record.offsetX, 0),
    offsetY: readFiniteNumber(record.offsetY, 0),
    stretchX: readFiniteNumber(record.stretchX, 1),
    stretchY: readFiniteNumber(record.stretchY, 1),
  });
  return {
    id: record.id,
    objectType: typeof (record as { objectType?: unknown }).objectType === 'string'
      ? (record as { objectType: string }).objectType
      : undefined,
    asset: record.asset,
    x: normalized.x,
    y: normalized.y,
    sortOrder: normalized.sortOrder,
    offsetX: normalized.offsetX,
    offsetY: normalized.offsetY,
    stretchX: normalized.stretchX,
    stretchY: normalized.stretchY,
    flipHorizontal: record.flipHorizontal === true,
    flipVertical: record.flipVertical === true,
    rotationSteps: readFiniteNumber(record.rotationSteps, 0),
    layer: record.layer,
    isHidden: record.isHidden === true,
    metadata: (record as { metadata?: unknown }).metadata,
  };
}

export function parsePersistedMapObjects(
  objectsRaw: unknown,
  width: number,
  height: number,
): MapObjectPlacement[] {
  if (!Array.isArray(objectsRaw)) {
    return [];
  }

  return objectsRaw
    .filter((entry): entry is MapObjectPlacementRecord =>
      typeof entry === 'object'
      && entry !== null
      && typeof (entry as Record<string, unknown>).id === 'string'
      && (typeof (entry as Record<string, unknown>).x === 'number'
        || Number.isFinite(Number((entry as Record<string, unknown>).x)))
      && (typeof (entry as Record<string, unknown>).y === 'number'
        || Number.isFinite(Number((entry as Record<string, unknown>).y)))
    )
    .filter((entry) => !isSyntheticTiledMapObjectAssetId(typeof entry.asset === 'string' ? entry.asset : entry.id))
    .map((entry) => {
      const normalized = coerceAuthoritativeMapObjectRecord(entry);
      return {
        id: normalized.id,
        objectType: typeof normalized.objectType === 'string' ? normalized.objectType : undefined,
        asset: typeof normalized.asset === 'string' ? normalized.asset : normalized.id,
        x: Math.max(0, Math.min(width - 1, Math.floor(normalized.x))),
        y: Math.max(0, Math.min(height - 1, Math.floor(normalized.y))),
        sortOrder: normalized.sortOrder,
        offsetX: normalized.offsetX,
        offsetY: normalized.offsetY,
        stretchX: normalized.stretchX,
        stretchY: normalized.stretchY,
        flipHorizontal: normalized.flipHorizontal === true,
        flipVertical: normalized.flipVertical === true,
        rotationSteps: Math.trunc(readFiniteNumber(normalized.rotationSteps, 0)),
        layer: typeof normalized.layer === 'string' ? normalized.layer : undefined,
        isHidden: normalized.isHidden === true,
        metadata: normalized.metadata,
      };
    });
}

export function buildCanonicalMapObjectRecords(
  objects: readonly MapObjectPlacementRecord[],
): CanonicalMapObjectRecord[] {
  return objects
    .filter((object) => !isSyntheticTiledMapObjectAssetId(object.asset ?? object.id))
    .map((object) => {
      const normalized = coerceAuthoritativeMapObjectRecord(object);
      return {
        id: normalized.id,
        objectType: typeof normalized.objectType === 'string' ? normalized.objectType : undefined,
        asset: normalized.asset,
        x: normalized.x,
        y: normalized.y,
        sortOrder: normalized.sortOrder,
        offsetX: normalized.offsetX ?? 0,
        offsetY: normalized.offsetY ?? 0,
        stretchX: normalized.stretchX ?? 1,
        stretchY: normalized.stretchY ?? 1,
        flipHorizontal: normalized.flipHorizontal === true,
        flipVertical: normalized.flipVertical === true,
        rotationSteps: normalized.rotationSteps ?? 0,
        layer: normalized.layer,
        isHidden: normalized.isHidden === true,
        metadata: normalized.metadata,
      };
    });
}
