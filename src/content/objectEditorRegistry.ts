import { invalidateObjectDefinitions } from './objectRegistry';

export interface ObjectEditorPropertyDefinition {
  readonly key: string;
  readonly label: string;
  readonly inputKind: string;
  readonly target: string;
  readonly placeholder?: string | null;
  readonly minValue?: number | null;
  readonly maxValue?: number | null;
  readonly stepValue?: number | null;
}

export interface ObjectEditorDefinition {
  readonly objectTypeId: string;
  readonly label: string;
  readonly description: string;
  readonly defaultAssetId?: string | null;
  readonly defaultMetadataJson: string;
  readonly editorPlaceable: boolean;
  readonly editorProperties: readonly ObjectEditorPropertyDefinition[];
  readonly defaultObjectAppearanceId?: string | null;
  readonly defaultHiddenObjectAppearanceId?: string | null;
}

let cachedDefinitions: readonly ObjectEditorDefinition[] = [];
let definitionsByObjectType = new Map<string, ObjectEditorDefinition>();

export function replaceObjectEditorDefinitions(definitions: readonly ObjectEditorDefinition[]): void {
  cachedDefinitions = [...definitions];
  definitionsByObjectType = new Map(
    cachedDefinitions.map((definition) => [definition.objectTypeId, definition] as const),
  );
  invalidateObjectDefinitions();
}

export function getAllObjectEditorDefinitions(): readonly ObjectEditorDefinition[] {
  return cachedDefinitions;
}

export function getObjectEditorDefinition(objectTypeId: string): ObjectEditorDefinition | null {
  return definitionsByObjectType.get(objectTypeId) ?? null;
}
