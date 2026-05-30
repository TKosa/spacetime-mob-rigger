export interface StaticVisualAssetDefinition {
  readonly id: string;
  readonly label: string;
  readonly imagePath: string;
  readonly width?: number;
  readonly height?: number;
  readonly sourceX?: number;
  readonly sourceY?: number;
  readonly sourceWidth?: number;
  readonly sourceHeight?: number;
  readonly targetWidthTiles: number;
  readonly targetHeightTiles: number;
  readonly targetSizeBasis: 'logicalTile' | 'paintedTile';
  readonly anchorMode: 'bottom' | 'center';
  readonly xOffsetTiles: number;
  readonly yOffsetTiles: number;
  readonly animated: boolean;
  readonly aliases: readonly string[];
}

export interface ManifestAssetRecord {
  readonly id?: unknown;
  readonly name?: unknown;
  readonly label?: unknown;
  readonly publicPath?: unknown;
  readonly width?: unknown;
  readonly height?: unknown;
  readonly sourceX?: unknown;
  readonly sourceY?: unknown;
  readonly sourceWidth?: unknown;
  readonly sourceHeight?: unknown;
  readonly targetWidthTiles?: unknown;
  readonly targetHeightTiles?: unknown;
  readonly targetSizeBasis?: unknown;
  readonly anchorMode?: unknown;
  readonly drawScale?: unknown;
  readonly defaultStretchX?: unknown;
  readonly defaultStretchY?: unknown;
  readonly xOffsetTiles?: unknown;
  readonly yOffsetTiles?: unknown;
  readonly animated?: unknown;
  readonly aliases?: unknown;
}

export interface ManifestRecord {
  readonly schema?: unknown;
  readonly assets?: readonly ManifestAssetRecord[];
}

const DEFAULT_TARGET_SIZE_TILES = 1.25;
const DEFAULT_Y_OFFSET_TILES = 0;
const manifestCacheVersion = `${Date.now().toString(36)}`;

const MANIFEST_URLS = [
  `${import.meta.env.BASE_URL}visual-assets/map-object-assets.json`,
  `${import.meta.env.BASE_URL}visual-assets/atlases/objects.overworld.v1.json`,
  `${import.meta.env.BASE_URL}visual-assets/atlases/items.core.v1.json`,
].map((url) => withQueryVersion(url, manifestCacheVersion)) as const;

function normalizeAssetRecord(
  record: ManifestAssetRecord,
  manifestVersion: string,
): StaticVisualAssetDefinition | null {
  const id = typeof record.id === 'string'
    ? record.id
    : typeof record.name === 'string'
      ? record.name
      : null;
  const publicPath = typeof record.publicPath === 'string' ? record.publicPath : null;
  if (!id || !publicPath) {
    return null;
  }
  const imagePath = withCacheVersion(publicPath, manifestVersion);

  const aliases = Array.isArray(record.aliases)
    ? record.aliases.filter((value): value is string => typeof value === 'string' && value.length > 0)
    : [];
  const targetSize = resolveTargetSizeTiles(record);

  return {
    id,
    label: typeof record.label === 'string' && record.label.length > 0 ? record.label : humanizeId(id),
    imagePath,
    width: typeof record.width === 'number' && Number.isFinite(record.width) ? record.width : undefined,
    height: typeof record.height === 'number' && Number.isFinite(record.height) ? record.height : undefined,
    sourceX: typeof record.sourceX === 'number' && Number.isFinite(record.sourceX) ? record.sourceX : undefined,
    sourceY: typeof record.sourceY === 'number' && Number.isFinite(record.sourceY) ? record.sourceY : undefined,
    sourceWidth: typeof record.sourceWidth === 'number' && Number.isFinite(record.sourceWidth) ? record.sourceWidth : undefined,
    sourceHeight: typeof record.sourceHeight === 'number' && Number.isFinite(record.sourceHeight) ? record.sourceHeight : undefined,
    targetWidthTiles: targetSize.width,
    targetHeightTiles: targetSize.height,
    targetSizeBasis: normalizeTargetSizeBasis(record.targetSizeBasis),
    anchorMode: normalizeAnchorMode(record.anchorMode, id),
    xOffsetTiles: typeof record.xOffsetTiles === 'number' && Number.isFinite(record.xOffsetTiles)
      ? record.xOffsetTiles
      : DEFAULT_Y_OFFSET_TILES,
    yOffsetTiles: typeof record.yOffsetTiles === 'number' && Number.isFinite(record.yOffsetTiles)
      ? record.yOffsetTiles
      : DEFAULT_Y_OFFSET_TILES,
    animated: record.animated === true,
    aliases,
  };
}

function withCacheVersion(publicPath: string, manifestVersion: string): string {
  if (!publicPath.includes('/visual-assets/')) {
    return publicPath;
  }
  return withQueryVersion(publicPath, manifestVersion);
}

function withQueryVersion(pathOrUrl: string, version: string): string {
  const separator = pathOrUrl.includes('?') ? '&' : '?';
  return `${pathOrUrl}${separator}v=${encodeURIComponent(version)}`;
}

function computeManifestVersion(manifest: ManifestRecord): string {
  const assets = Array.isArray(manifest.assets) ? manifest.assets : [];
  const fingerprint = JSON.stringify(assets.map((record) => ({
    id: typeof record.id === 'string' ? record.id : '',
    publicPath: typeof record.publicPath === 'string' ? record.publicPath : '',
    sourceX: typeof record.sourceX === 'number' ? record.sourceX : 0,
    sourceY: typeof record.sourceY === 'number' ? record.sourceY : 0,
    sourceWidth: typeof record.sourceWidth === 'number' ? record.sourceWidth : 0,
    sourceHeight: typeof record.sourceHeight === 'number' ? record.sourceHeight : 0,
    targetWidthTiles: typeof record.targetWidthTiles === 'number' ? record.targetWidthTiles : 0,
    targetHeightTiles: typeof record.targetHeightTiles === 'number' ? record.targetHeightTiles : 0,
    targetSizeBasis: typeof record.targetSizeBasis === 'string' ? record.targetSizeBasis : '',
    anchorMode: typeof record.anchorMode === 'string' ? record.anchorMode : '',
    xOffsetTiles: typeof record.xOffsetTiles === 'number' ? record.xOffsetTiles : 0,
    yOffsetTiles: typeof record.yOffsetTiles === 'number' ? record.yOffsetTiles : 0,
  })));
  let hash = 0;
  for (let index = 0; index < fingerprint.length; index += 1) {
    hash = Math.imul(hash ^ fingerprint.charCodeAt(index), 16777619);
  }
  return (hash >>> 0).toString(36);
}

function resolveTargetSizeTiles(record: ManifestAssetRecord): { width: number; height: number } {
  const explicitWidth = readPositiveNumber(record.targetWidthTiles);
  const explicitHeight = readPositiveNumber(record.targetHeightTiles);
  if (explicitWidth !== null || explicitHeight !== null) {
    const fallback = explicitWidth ?? explicitHeight ?? 1;
    return {
      width: explicitWidth ?? fallback,
      height: explicitHeight ?? fallback,
    };
  }

  const sourceWidth = readPositiveNumber(record.sourceWidth) ?? readPositiveNumber(record.width);
  const sourceHeight = readPositiveNumber(record.sourceHeight) ?? readPositiveNumber(record.height);
  const drawScale = readFiniteNumber(record.drawScale) ?? DEFAULT_TARGET_SIZE_TILES;
  const defaultStretchX = readPositiveNumber(record.defaultStretchX) ?? 1;
  const defaultStretchY = readPositiveNumber(record.defaultStretchY) ?? 1;
  const aspect = sourceWidth !== null && sourceHeight !== null ? sourceWidth / sourceHeight : 1;
  return {
    width: Math.max(0.01, drawScale * aspect * defaultStretchX),
    height: Math.max(0.01, drawScale * defaultStretchY),
  };
}

function readFiniteNumber(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

function readPositiveNumber(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : null;
}

function normalizeAnchorMode(value: unknown, id: string): 'bottom' | 'center' {
  if (value === 'bottom' || value === 'center') {
    return value;
  }
  return id.startsWith('decal.') ? 'center' : 'bottom';
}

function normalizeTargetSizeBasis(value: unknown): 'logicalTile' | 'paintedTile' {
  return value === 'paintedTile' ? 'paintedTile' : 'logicalTile';
}

function humanizeId(id: string): string {
  return id
    .replace(/^object_\d+_/, '')
    .replace(/[_-]+/g, ' ')
    .replace(/\b\w/g, (match) => match.toUpperCase());
}

export async function loadAssetManifest(url: string): Promise<ManifestRecord> {
  const manifestResponse = await fetch(url, { cache: 'no-store' });
  const manifest = (await manifestResponse.json()) as ManifestRecord;
  return manifest;
}

const manifests = await Promise.all(MANIFEST_URLS.map((url) => loadAssetManifest(url)));

const STATIC_VISUAL_ASSET_DEFINITIONS: readonly StaticVisualAssetDefinition[] = Object.freeze(
  manifests
    .flatMap((manifest) => {
      const manifestVersion = computeManifestVersion(manifest);
      return (Array.isArray(manifest.assets) ? manifest.assets : [])
        .map((record) => normalizeAssetRecord(record, manifestVersion));
    })
    .filter((value): value is StaticVisualAssetDefinition => value !== null)
);

const staticVisualAssetDefinitionsById = new Map<string, StaticVisualAssetDefinition>();

for (const definition of STATIC_VISUAL_ASSET_DEFINITIONS) {
  staticVisualAssetDefinitionsById.set(definition.id, definition);
  for (const alias of definition.aliases) {
    if (!staticVisualAssetDefinitionsById.has(alias)) {
      staticVisualAssetDefinitionsById.set(alias, definition);
    }
  }
}

export function getStaticVisualAssetDefinitions(): readonly StaticVisualAssetDefinition[] {
  return STATIC_VISUAL_ASSET_DEFINITIONS;
}

export function getStaticVisualAssetDefinition(assetId: string): StaticVisualAssetDefinition | null {
  return staticVisualAssetDefinitionsById.get(assetId) ?? null;
}
