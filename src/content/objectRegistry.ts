import { getAllVisualAssetDefinitions, getVisualAssetDefinition, type VisualAssetDefinition } from '../visualAssets/catalog';
import { getAllObjectEditorDefinitions, getObjectEditorDefinition, type ObjectEditorPropertyDefinition } from './objectEditorRegistry';

export type ObjectPropertyDefinition =
  | {
    readonly key: string;
    readonly label: string;
    readonly input: 'text';
    readonly target: 'instance';
    readonly placeholder?: string;
  }
  | {
    readonly key: string;
    readonly label: string;
    readonly input: 'boolean';
    readonly target: 'instance';
  }
  | {
    readonly key: string;
    readonly label: string;
    readonly input: 'text';
    readonly target: 'metadata';
    readonly placeholder?: string;
  }
  | {
    readonly key: string;
    readonly label: string;
    readonly input: 'number';
    readonly target: 'transform';
    readonly min?: number;
    readonly max?: number;
    readonly step?: number;
  }
  | {
    readonly key: string;
    readonly label: string;
    readonly input: 'boolean';
    readonly target: 'transform';
  };

export interface ObjectDefinition {
  readonly id: string;
  readonly kind: string;
  readonly assetId: string;
  readonly defaultAssetId: string | null;
  readonly label: string;
  readonly description: string;
  readonly reactive: boolean;
  readonly metadata: readonly ObjectPropertyDefinition[];
  readonly transform: readonly ObjectPropertyDefinition[];
  readonly properties: readonly ObjectPropertyDefinition[];
  readonly defaultMetadata: Record<string, unknown>;
  readonly defaultAppearance: string;
  readonly defaultHiddenAppearance: string | null;
  readonly visual: VisualAssetDefinition;
}

export const DEFAULT_OBJECT_KIND = 'fixture';
const OBJECT_KIND_DEFAULT_ASSET_FALLBACKS: Readonly<Record<string, string>> = Object.freeze({
  crafting_station: 'object.workbench',
  field_cache: 'object.chest',
});

const SHARED_TRANSFORM_PROPERTIES: readonly ObjectPropertyDefinition[] = Object.freeze([
  { key: 'offsetX', label: 'Offset X', input: 'number', target: 'transform', min: -1, max: 1, step: 0.05 },
  { key: 'offsetY', label: 'Offset Y', input: 'number', target: 'transform', min: -1, max: 1, step: 0.05 },
  { key: 'stretchX', label: 'Stretch X', input: 'number', target: 'transform', min: 0.1, max: 8, step: 0.05 },
  { key: 'stretchY', label: 'Stretch Y', input: 'number', target: 'transform', min: 0.1, max: 8, step: 0.05 },
  { key: 'rotationSteps', label: 'Rotation', input: 'number', target: 'transform', min: 0, max: 11, step: 1 },
  { key: 'flipHorizontal', label: 'Flip Horizontal', input: 'boolean', target: 'transform' },
  { key: 'flipVertical', label: 'Flip Vertical', input: 'boolean', target: 'transform' },
]);

const SHARED_INSTANCE_PROPERTIES: readonly ObjectPropertyDefinition[] = Object.freeze([
  {
    key: 'assetId',
    label: 'Asset ID',
    input: 'text',
    target: 'instance',
    placeholder: 'visual asset id',
  },
  {
    key: 'isHidden',
    label: 'Hidden From Players',
    input: 'boolean',
    target: 'instance',
  },
]);

let cachedAllDefinitions: ObjectDefinition[] | null = null;

export function invalidateObjectDefinitions(): void {
  cachedAllDefinitions = null;
}

export function getAllObjectDefinitions(): ObjectDefinition[] {
  if (cachedAllDefinitions) {
    return cachedAllDefinitions;
  }
  const reactiveDefinitions = getAllObjectEditorDefinitions()
    .filter((definition) => definition.editorPlaceable)
    .map((definition) => {
      try {
        return buildReactiveObjectDefinition(definition);
      } catch (error) {
        console.error(
          `[objectRegistry] Skipping object kind "${definition.objectTypeId}" in palette:`,
          error,
        );
        return null;
      }
    })
    .filter((definition): definition is ObjectDefinition => definition !== null);
  const fixtureDefinitions = getAllVisualAssetDefinitions()
    .filter(isPlaceableObjectVisualAsset)
    .map(buildFixtureObjectDefinition);
  cachedAllDefinitions = [...reactiveDefinitions, ...fixtureDefinitions];
  return cachedAllDefinitions;
}

export function getObjectDefinition(objectId: string): ObjectDefinition | null {
  if (objectId.startsWith('kind:')) {
    const kind = objectId.slice('kind:'.length).trim();
    if (!kind) {
      return null;
    }
    const definition = getObjectEditorDefinition(kind);
    return definition?.editorPlaceable ? buildReactiveObjectDefinition(definition) : null;
  }
  if (objectId.startsWith('fixture:')) {
    const assetId = objectId.slice('fixture:'.length).trim();
    const visual = getVisualAssetDefinition(assetId);
    return visual && isPlaceableObjectVisualAsset(visual) ? buildFixtureObjectDefinition(visual) : null;
  }
  return null;
}

export function getObjectDefinitionForPlacement(kind: string, assetId: string): ObjectDefinition | null {
  if (kind === DEFAULT_OBJECT_KIND) {
    const visual = getVisualAssetDefinition(assetId);
    return visual && isPlaceableObjectVisualAsset(visual) ? buildFixtureObjectDefinition(visual) : null;
  }

  const definition = getObjectEditorDefinition(kind);
  if (!definition?.editorPlaceable) {
    return null;
  }
  return buildReactiveObjectDefinition(definition, assetId);
}

function buildReactiveObjectDefinition(
  definition: NonNullable<ReturnType<typeof getObjectEditorDefinition>>,
  assetOverrideId?: string,
): ObjectDefinition | null {
  const configuredDefaultAssetId = definition.defaultAssetId?.trim() ?? '';
  const defaultAssetId = configuredDefaultAssetId || OBJECT_KIND_DEFAULT_ASSET_FALLBACKS[definition.objectTypeId] || '';
  if (!defaultAssetId) {
    throw new Error(`[objectRegistry] Object kind "${definition.objectTypeId}" is missing a default asset.`);
  }
  const visual = getVisualAssetDefinition(assetOverrideId?.trim() || defaultAssetId);
  if (!visual) {
    throw new Error(
      `[objectRegistry] Object kind "${definition.objectTypeId}" references missing asset `
      + `"${assetOverrideId?.trim() || defaultAssetId}".`,
    );
  }

  const metadata = definition.editorProperties.map(normalizeMetadataProperty);
  return {
    id: `kind:${definition.objectTypeId}`,
    kind: definition.objectTypeId,
    assetId: visual.id,
    defaultAssetId,
    label: definition.label,
    description: definition.description,
    reactive: true,
    metadata,
    transform: SHARED_TRANSFORM_PROPERTIES,
    properties: [...SHARED_INSTANCE_PROPERTIES, ...SHARED_TRANSFORM_PROPERTIES, ...metadata],
    defaultMetadata: parseDefaultMetadata(definition.defaultMetadataJson),
    defaultAppearance: definition.defaultObjectAppearanceId ?? visual.id,
    defaultHiddenAppearance: definition.defaultHiddenObjectAppearanceId ?? null,
    visual,
  };
}

function buildFixtureObjectDefinition(visual: VisualAssetDefinition): ObjectDefinition {
  return {
    id: `fixture:${visual.id}`,
    kind: DEFAULT_OBJECT_KIND,
    assetId: visual.id,
    defaultAssetId: visual.id,
    label: visual.label,
    description: `Object · ${visual.id}`,
    reactive: false,
    metadata: [],
    transform: SHARED_TRANSFORM_PROPERTIES,
    properties: [...SHARED_INSTANCE_PROPERTIES, ...SHARED_TRANSFORM_PROPERTIES],
    defaultMetadata: {},
    defaultAppearance: visual.id,
    defaultHiddenAppearance: null,
    visual,
  };
}

export function isPlaceableObjectVisualAsset(visual: VisualAssetDefinition): boolean {
  return (
    visual.id.startsWith('object.')
    || visual.id.startsWith('decal.')
    || visual.id.startsWith('local:')
  );
}

function normalizeMetadataProperty(property: ObjectEditorPropertyDefinition): ObjectPropertyDefinition {
  if (property.target !== 'metadata') {
    throw new Error(
      `[objectRegistry] Unsupported object editor property target "${property.target}" for "${property.key}".`,
    );
  }
  if (property.inputKind !== 'text') {
    throw new Error(
      `[objectRegistry] Unsupported metadata input kind "${property.inputKind}" for "${property.key}". `
      + 'Only text metadata properties are supported.',
    );
  }
  return {
    key: property.key,
    label: property.label,
    input: 'text',
    target: 'metadata',
    placeholder: property.placeholder ?? undefined,
  };
}

function parseDefaultMetadata(source: string): Record<string, unknown> {
  try {
    const parsed = JSON.parse(source) as unknown;
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
      ? parsed as Record<string, unknown>
      : {};
  } catch {
    return {};
  }
}
