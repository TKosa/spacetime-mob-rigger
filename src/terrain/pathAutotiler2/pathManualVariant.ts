import { resolveHexPathBrushMask } from './hexPathBrushCatalog';
import { resolveSquarePathBrushShape } from './squarePathProcedural';
import { resolveTrianglePathBrush } from './trianglePathProcedural';

export type FixedPathVariantProfile = 'square' | 'hex' | 'triangle';

export interface FixedPathVariant {
  readonly profile: FixedPathVariantProfile;
  readonly brushIndex: number;
  readonly variantId: string;
}

function normalizeGridProfile(gridType: string): FixedPathVariantProfile | null {
  if (gridType === 'square' || gridType === 'hex' || gridType === 'triangle') {
    return gridType;
  }
  return null;
}

function isValidBrushIndex(profile: FixedPathVariantProfile, brushIndex: number, brushCount?: number): boolean {
  if (!Number.isFinite(brushIndex) || Math.trunc(brushIndex) !== brushIndex || brushIndex < 0) {
    return false;
  }
  if (typeof brushCount === 'number' && Number.isFinite(brushCount)) {
    return brushIndex < Math.trunc(brushCount);
  }
  if (profile === 'square') {
    return resolveSquarePathBrushShape(brushIndex) !== null;
  }
  if (profile === 'hex') {
    return resolveHexPathBrushMask(brushIndex) !== null;
  }
  return resolveTrianglePathBrush(brushIndex) !== null;
}

export function encodeFixedPathVariantId(gridType: string, brushIndex: number, brushCount?: number): string | null {
  const profile = normalizeGridProfile(gridType);
  if (!profile || !isValidBrushIndex(profile, brushIndex, brushCount)) {
    return null;
  }
  return `${profile}-brush-${brushIndex}`;
}

export function decodeFixedPathVariantId(
  gridType: string,
  variantId: string,
  brushCount?: number,
): FixedPathVariant | null {
  const profile = normalizeGridProfile(gridType);
  if (!profile || typeof variantId !== 'string') {
    return null;
  }
  const match = /^(square|hex|triangle)-brush-(\d+)$/.exec(variantId.trim());
  if (!match || match[1] !== profile) {
    return null;
  }
  const brushIndex = Number.parseInt(match[2] ?? '', 10);
  if (!isValidBrushIndex(profile, brushIndex, brushCount)) {
    return null;
  }
  return {
    profile,
    brushIndex,
    variantId: `${profile}-brush-${brushIndex}`,
  };
}

export function isFixedPathVariantId(gridType: string, variantId: string, brushCount?: number): boolean {
  return decodeFixedPathVariantId(gridType, variantId, brushCount) !== null;
}
