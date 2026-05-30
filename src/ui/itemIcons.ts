import { getAssetImageUrl } from '../settings/developmentMode';

export const MISSING_ITEM_IMAGE_PATH = '/visual-assets/ui/missing-item.svg';

export interface ItemIconDefinition {
  readonly id: string;
  readonly imagePath: string;
  readonly sourceX: number;
  readonly sourceY: number;
  readonly sourceWidth: number;
  readonly sourceHeight: number;
  readonly atlasWidth: number;
  readonly atlasHeight: number;
}

interface ItemAtlasAssetRecord {
  readonly id?: unknown;
  readonly publicPath?: unknown;
  readonly sourceX?: unknown;
  readonly sourceY?: unknown;
  readonly sourceWidth?: unknown;
  readonly sourceHeight?: unknown;
  readonly atlasWidth?: unknown;
  readonly atlasHeight?: unknown;
}

interface ItemAtlasRecord {
  readonly publicPath?: unknown;
  readonly width?: unknown;
  readonly height?: unknown;
  readonly assets?: readonly ItemAtlasAssetRecord[];
}

const ITEM_ATLAS_URL = `${import.meta.env.BASE_URL}visual-assets/atlases/items.core.v1.json`;
const itemIconDefinitionById = await loadItemIconDefinitions();

export function getItemIconDefinition(itemId: string): ItemIconDefinition | null {
  const normalizedItemId = itemId.trim();
  return itemIconDefinitionById.get(normalizedItemId)
    ?? itemIconDefinitionById.get(`item.${normalizedItemId}`)
    ?? null;
}

export function resolveItemImagePath(
  itemId: string,
  itemMetadata: Record<string, unknown> | undefined,
  catalogMetadata?: Record<string, unknown>
): string {
  const explicitImagePath = readExplicitImagePath(catalogMetadata) || readExplicitImagePath(itemMetadata);
  if (explicitImagePath && !explicitImagePath.includes('/visual-assets/items/')) {
    return explicitImagePath;
  }
  return MISSING_ITEM_IMAGE_PATH;
}

export function createItemIconElement(
  itemId: string,
  itemMetadata: Record<string, unknown> | undefined,
  catalogMetadata: Record<string, unknown> | undefined,
  alt: string,
  size: number,
): HTMLElement {
  const definition = getItemIconDefinition(itemId);
  if (!definition) {
    const image = document.createElement('img');
    image.src = getAssetImageUrl(resolveItemImagePath(itemId, itemMetadata, catalogMetadata));
    image.alt = alt;
    image.draggable = false;
    Object.assign(image.style, {
      width: `${size}px`,
      height: `${size}px`,
      objectFit: 'contain',
      display: 'inline-block',
    });
    return image;
  }

  const scale = size / Math.max(definition.sourceWidth, definition.sourceHeight, 1);
  const scaledWidth = definition.sourceWidth * scale;
  const scaledHeight = definition.sourceHeight * scale;
  const element = document.createElement('span');
  element.setAttribute('role', 'img');
  element.setAttribute('aria-label', alt);
  Object.assign(element.style, {
    width: `${size}px`,
    height: `${size}px`,
    display: 'inline-block',
    flex: '0 0 auto',
    backgroundImage: `url(${getAssetImageUrl(definition.imagePath)})`,
    backgroundRepeat: 'no-repeat',
    backgroundSize: `${definition.atlasWidth * scale}px ${definition.atlasHeight * scale}px`,
    backgroundPosition: `${(size - scaledWidth) / 2 - definition.sourceX * scale}px ${(size - scaledHeight) / 2 - definition.sourceY * scale}px`,
    imageRendering: 'auto',
  });
  return element;
}

async function loadItemIconDefinitions(): Promise<Map<string, ItemIconDefinition>> {
  const resolved = new Map<string, ItemIconDefinition>();
  try {
    const response = await fetch(ITEM_ATLAS_URL, { cache: 'no-cache' });
    if (!response.ok) return resolved;
    const atlas = (await response.json()) as ItemAtlasRecord;
    const fallbackImagePath = typeof atlas.publicPath === 'string' ? atlas.publicPath.trim() : '';
    const fallbackAtlasWidth = typeof atlas.width === 'number' ? atlas.width : 1;
    const fallbackAtlasHeight = typeof atlas.height === 'number' ? atlas.height : 1;
    const assets = Array.isArray(atlas.assets) ? atlas.assets : [];
    for (const asset of assets) {
      const rawId = typeof asset.id === 'string' ? asset.id.trim() : '';
      const imagePath = typeof asset.publicPath === 'string' && asset.publicPath.trim().length > 0
        ? asset.publicPath.trim()
        : fallbackImagePath;
      const sourceX = readNumber(asset.sourceX);
      const sourceY = readNumber(asset.sourceY);
      const sourceWidth = readNumber(asset.sourceWidth);
      const sourceHeight = readNumber(asset.sourceHeight);
      if (!rawId || !imagePath || sourceX === null || sourceY === null || sourceWidth === null || sourceHeight === null) {
        continue;
      }
      const definition: ItemIconDefinition = {
        id: rawId,
        imagePath,
        sourceX,
        sourceY,
        sourceWidth,
        sourceHeight,
        atlasWidth: readNumber(asset.atlasWidth) ?? fallbackAtlasWidth,
        atlasHeight: readNumber(asset.atlasHeight) ?? fallbackAtlasHeight,
      };
      resolved.set(rawId, definition);
      if (rawId.startsWith('item.')) {
        resolved.set(rawId.slice('item.'.length), definition);
      }
    }
  } catch {
    return resolved;
  }
  return resolved;
}

function readExplicitImagePath(metadata: Record<string, unknown> | undefined): string {
  return typeof metadata?.imagePath === 'string' ? metadata.imagePath.trim() : '';
}

function readNumber(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}
