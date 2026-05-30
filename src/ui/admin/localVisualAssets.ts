import type { VisualAssetDefinition } from '../../visualAssets/catalog';

const STORAGE_KEY = 'mmo:adminLocalVisualAssets';
const LOCAL_PREFIX = 'local:';

interface PersistedLocalVisualAsset {
  readonly id: string;
  readonly label: string;
  readonly imagePath: string;
  readonly targetWidthTiles?: number;
  readonly targetHeightTiles?: number;
  readonly targetSizeBasis?: 'logicalTile' | 'paintedTile';
  readonly xOffsetTiles?: number;
  readonly drawScale?: number;
  readonly yOffsetTiles: number;
  readonly animated?: boolean;
}

export function isLocalVisualAssetId(assetId: string): boolean {
  return assetId.startsWith(LOCAL_PREFIX);
}

export function loadLocalVisualAssets(): VisualAssetDefinition[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return [];
    }
    const parsed = JSON.parse(raw) as PersistedLocalVisualAsset[];
    if (!Array.isArray(parsed)) {
      return [];
    }
    return parsed
      .filter((asset) => typeof asset.id === 'string' && typeof asset.label === 'string' && typeof asset.imagePath === 'string')
      .map((asset) => ({
        id: asset.id,
        label: asset.label,
        imagePath: asset.imagePath,
        targetWidthTiles: resolvePersistedTargetSize(asset).width,
        targetHeightTiles: resolvePersistedTargetSize(asset).height,
        targetSizeBasis: asset.targetSizeBasis === 'paintedTile' ? 'paintedTile' : 'logicalTile',
        anchorMode: 'center',
        xOffsetTiles: Number.isFinite(asset.xOffsetTiles) ? Number(asset.xOffsetTiles) : 0,
        yOffsetTiles: Number.isFinite(asset.yOffsetTiles) ? asset.yOffsetTiles : 0,
        animated: asset.animated === true,
      }));
  } catch {
    return [];
  }
}

export function saveLocalVisualAssets(assets: readonly VisualAssetDefinition[]): void {
  const persisted = assets.map((asset) => ({
      id: asset.id,
      label: asset.label,
      imagePath: asset.imagePath,
      targetWidthTiles: asset.targetWidthTiles,
      targetHeightTiles: asset.targetHeightTiles,
      targetSizeBasis: asset.targetSizeBasis,
      xOffsetTiles: asset.xOffsetTiles,
      yOffsetTiles: asset.yOffsetTiles,
      animated: asset.animated,
    }));
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(persisted));
}

export async function fileToLocalVisualAsset(
  file: File,
  existing?: VisualAssetDefinition | null,
): Promise<VisualAssetDefinition> {
  const imagePath = await readFileAsDataUrl(file);
  const baseName = file.name.replace(/\.[^.]+$/, '').trim() || 'Local Asset';
  const slug = baseName.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'local-asset';
  return {
    id: existing?.id ?? `${LOCAL_PREFIX}${slug}-${Math.random().toString(36).slice(2, 8)}`,
    label: existing?.label ?? baseName,
    imagePath,
    targetWidthTiles: existing?.targetWidthTiles ?? 1.25,
    targetHeightTiles: existing?.targetHeightTiles ?? 1.25,
    targetSizeBasis: existing?.targetSizeBasis ?? 'paintedTile',
    anchorMode: existing?.anchorMode ?? 'center',
    xOffsetTiles: existing?.xOffsetTiles ?? 0,
    yOffsetTiles: existing?.yOffsetTiles ?? 0,
    animated: existing?.animated ?? false,
  };
}

function resolvePersistedTargetSize(asset: PersistedLocalVisualAsset): { width: number; height: number } {
  const width = Number.isFinite(asset.targetWidthTiles) && Number(asset.targetWidthTiles) > 0
    ? Number(asset.targetWidthTiles)
    : null;
  const height = Number.isFinite(asset.targetHeightTiles) && Number(asset.targetHeightTiles) > 0
    ? Number(asset.targetHeightTiles)
    : null;
  if (width !== null || height !== null) {
    const fallback = width ?? height ?? 1;
    return { width: width ?? fallback, height: height ?? fallback };
  }
  const drawScale = Number.isFinite(asset.drawScale) && Number(asset.drawScale) > 0
    ? Number(asset.drawScale)
    : 1.25;
  return { width: drawScale, height: drawScale };
}

export function findExistingObjectForUpload(
  fileName: string,
  definitions: readonly VisualAssetDefinition[],
): VisualAssetDefinition | null {
  const normalizedFileName = fileName.trim().toLowerCase();
  if (!normalizedFileName) {
    return null;
  }
  const baseName = normalizedFileName.replace(/\.[^.]+$/, '');
  return definitions.find((definition) => {
    const imageName = definition.imagePath.split('/').pop()?.toLowerCase() ?? '';
    const definitionId = definition.id.toLowerCase();
    return imageName === normalizedFileName || definitionId === baseName;
  }) ?? null;
}

export function summarizeObjectUpload(createdCount: number, replacedCount: number): string {
  const parts: string[] = [];
  if (replacedCount > 0) {
    parts.push(`updated ${replacedCount} existing asset${replacedCount === 1 ? '' : 's'}`);
  }
  if (createdCount > 0) {
    parts.push(`uploaded ${createdCount} new local asset${createdCount === 1 ? '' : 's'}`);
  }
  if (parts.length === 0) {
    return 'No assets were uploaded.';
  }
  const [first, second] = parts;
  return `${first.charAt(0).toUpperCase()}${first.slice(1)}${second ? ` and ${second}` : ''}.`;
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(reader.error ?? new Error(`Failed to read ${file.name}`));
    reader.onload = () => {
      if (typeof reader.result !== 'string') {
        reject(new Error(`Failed to load ${file.name}`));
        return;
      }
      resolve(reader.result);
    };
    reader.readAsDataURL(file);
  });
}
