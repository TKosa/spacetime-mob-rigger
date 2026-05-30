import { isPlaceableObjectVisualAsset, type ObjectDefinition } from '../../../content/objectRegistry';
import type { AdminToolSelection } from '../types';
import { createAdminInput, createSectionLabel } from './common';
import { getAllVisualAssetDefinitions } from '../../../visualAssets/catalog';

export function createObjectSelection(
  object: Pick<ObjectDefinition, 'id' | 'kind' | 'assetId' | 'defaultMetadata' | 'defaultAppearance' | 'defaultHiddenAppearance'>,
  current?: Extract<AdminToolSelection, { kind: 'map-reactive-object-place' }> | null,
): Extract<AdminToolSelection, { kind: 'map-reactive-object-place' }> {
  return {
    kind: 'map-reactive-object-place',
    objectId: object.id,
    objectKind: object.kind,
    assetId: object.assetId,
    metadataJson: current?.metadataJson ?? JSON.stringify(object.defaultMetadata ?? {}),
    sortOrder: current?.sortOrder ?? 0,
    offsetX: current?.offsetX ?? 0,
    offsetY: current?.offsetY ?? 0,
    stretchX: current?.stretchX ?? 1,
    stretchY: current?.stretchY ?? 1,
    flipHorizontal: current?.flipHorizontal ?? false,
    flipVertical: current?.flipVertical ?? false,
    rotationSteps: current?.rotationSteps ?? 0,
    isHidden: current?.isHidden ?? false,
    appearance: current?.appearance ?? object.defaultAppearance ?? '',
    hiddenAppearance: current?.hiddenAppearance !== undefined
      ? current.hiddenAppearance
      : object.defaultHiddenAppearance ?? null,
  };
}

function parseObjectMetadata(metadataJson: string | undefined): Record<string, unknown> {
  if (typeof metadataJson !== 'string' || metadataJson.trim().length === 0) {
    return {};
  }
  try {
    const parsed = JSON.parse(metadataJson) as unknown;
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
      ? { ...(parsed as Record<string, unknown>) }
      : {};
  } catch {
    return {};
  }
}

export function createObjectPropertiesSection(
  definition: ObjectDefinition,
  selection: Extract<AdminToolSelection, { kind: 'map-reactive-object-place' }>,
  setSelectedTool: (tool: AdminToolSelection | null) => void,
): HTMLDivElement {
  const propertiesSection = createSectionLabel('Properties');
  const metadata = {
    ...definition.defaultMetadata,
    ...parseObjectMetadata(selection.metadataJson),
  };

  for (const property of definition.properties) {
    if (property.target === 'instance' && property.input === 'text') {
      const currentValue = getInstancePropertyValue(selection, property.key);
      const inputRow = createAdminInput(property.label, currentValue, (value) => {
        setSelectedTool(applyInstanceProperty(selection, property.key, value));
      });
      const inputEl = inputRow.querySelector('input');
      if (inputEl && property.placeholder) {
        inputEl.placeholder = property.placeholder;
      }
      propertiesSection.appendChild(inputRow);
      continue;
    }

    if (property.target === 'instance' && property.input === 'boolean') {
      propertiesSection.appendChild(createBooleanPropertyRow(
        property.label,
        Boolean(getInstanceBooleanPropertyValue(selection, property.key)),
        (checked) => {
          setSelectedTool(applyInstanceBooleanProperty(selection, property.key, checked));
        },
      ));
      continue;
    }

    if (property.target === 'metadata' && property.input === 'text') {
      const currentValue = typeof metadata[property.key] === 'string' ? metadata[property.key] as string : '';
      const inputRow = createAdminInput(property.label, currentValue, (value) => {
        const nextMetadata = {
          ...definition.defaultMetadata,
          ...parseObjectMetadata(selection.metadataJson),
          [property.key]: value,
        };
        setSelectedTool({
          ...selection,
          metadataJson: JSON.stringify(nextMetadata),
        });
      });
      const inputEl = inputRow.querySelector('input');
      if (inputEl && property.placeholder) {
        inputEl.placeholder = property.placeholder;
      }
      propertiesSection.appendChild(inputRow);
      continue;
    }

    if (property.target === 'transform' && property.input === 'number') {
      const currentValue = getTransformPropertyValue(selection, property.key);
      const inputRow = createAdminInput(property.label, String(currentValue), (value) => {
        const parsed = Number(value);
        if (!Number.isFinite(parsed)) {
          return;
        }
        setSelectedTool(applyTransformProperty(selection, property.key, parsed));
      }, 'number');
      const inputEl = inputRow.querySelector('input');
      if (inputEl) {
        if (typeof property.min === 'number') {
          inputEl.min = String(property.min);
        }
        if (typeof property.max === 'number') {
          inputEl.max = String(property.max);
        }
        if (typeof property.step === 'number') {
          inputEl.step = String(property.step);
        }
      }
      propertiesSection.appendChild(inputRow);
      continue;
    }

    if (property.target === 'transform' && property.input === 'boolean') {
      propertiesSection.appendChild(createBooleanPropertyRow(
        property.label,
        Boolean(getTransformPropertyValue(selection, property.key)),
        (checked) => {
          setSelectedTool(applyTransformProperty(selection, property.key, checked));
        },
      ));
    }
  }

  propertiesSection.appendChild(
    createAppearanceDropdown('Appearance', selection.appearance ?? '', false, (value) => {
      setSelectedTool({ ...selection, appearance: value });
    }),
  );
  propertiesSection.appendChild(
    createAppearanceDropdown(
      'Hidden Appearance',
      selection.hiddenAppearance ?? '',
      true,
      (value) => {
        // For hidden appearance, empty string is an explicit "withhold" sentinel.
        setSelectedTool({ ...selection, hiddenAppearance: value });
      },
    ),
  );

  const sortOrderRow = createAdminInput('Render Depth', String(selection.sortOrder ?? 0), (value) => {
    const parsed = Number(value);
    if (!Number.isFinite(parsed)) {
      return;
    }
    setSelectedTool({
      ...selection,
      sortOrder: Math.trunc(parsed),
    });
  }, 'number');
  const sortOrderInput = sortOrderRow.querySelector('input');
  if (sortOrderInput) {
    sortOrderInput.step = '1';
  }
  propertiesSection.appendChild(sortOrderRow);

  return propertiesSection;
}

export function createEmptyObjectPropertiesSection(): HTMLDivElement {
  const propertiesSection = createSectionLabel('Properties');
  const emptyState = document.createElement('div');
  emptyState.textContent = 'Select an object to edit its properties.';
  Object.assign(emptyState.style, {
    color: '#94a3b8',
    fontSize: '12px',
    padding: '8px',
    borderRadius: '6px',
    background: 'rgba(15, 23, 42, 0.45)',
  });
  propertiesSection.appendChild(emptyState);
  return propertiesSection;
}

// ---------------------------------------------------------------------------
// Transform property accessor maps
// ---------------------------------------------------------------------------

type TransformKey = 'offsetX' | 'offsetY' | 'stretchX' | 'stretchY' | 'flipHorizontal' | 'flipVertical' | 'rotationSteps';
type ObjectPlaceSelection = Extract<AdminToolSelection, { kind: 'map-reactive-object-place' }>;

const TRANSFORM_DEFAULTS: Record<TransformKey, number | boolean> = {
  offsetX: 0,
  offsetY: 0,
  stretchX: 1,
  stretchY: 1,
  flipHorizontal: false,
  flipVertical: false,
  rotationSteps: 0,
};

const TRANSFORM_APPLY: Record<TransformKey, (s: ObjectPlaceSelection, v: number | boolean) => ObjectPlaceSelection> = {
  offsetX: (s, v) => ({ ...s, offsetX: Number(v) }),
  offsetY: (s, v) => ({ ...s, offsetY: Number(v) }),
  stretchX: (s, v) => ({ ...s, stretchX: Math.max(0.1, Number(v)) }),
  stretchY: (s, v) => ({ ...s, stretchY: Math.max(0.1, Number(v)) }),
  flipHorizontal: (s, v) => ({ ...s, flipHorizontal: v === true }),
  flipVertical: (s, v) => ({ ...s, flipVertical: v === true }),
  rotationSteps: (s, v) => ({ ...s, rotationSteps: ((Number(v) % 12) + 12) % 12 }),
};

function isTransformKey(key: string): key is TransformKey {
  return Object.prototype.hasOwnProperty.call(TRANSFORM_DEFAULTS, key);
}

function getTransformPropertyValue(
  selection: ObjectPlaceSelection,
  key: string,
): number | boolean {
  if (isTransformKey(key)) {
    return selection[key] ?? TRANSFORM_DEFAULTS[key];
  }
  return 0;
}

// ---------------------------------------------------------------------------
// Instance property accessor maps
// ---------------------------------------------------------------------------

type InstanceKey = 'assetId';
type InstanceBooleanKey = 'isHidden';

const INSTANCE_GET: Record<InstanceKey, (s: ObjectPlaceSelection) => string> = {
  assetId: (s) => s.assetId,
};

const INSTANCE_APPLY: Record<InstanceKey, (s: ObjectPlaceSelection, v: string) => ObjectPlaceSelection> = {
  assetId: (s, v) => {
    const trimmed = v.trim();
    return trimmed.length > 0 ? { ...s, assetId: trimmed } : s;
  },
};

function isInstanceKey(key: string): key is InstanceKey {
  return Object.prototype.hasOwnProperty.call(INSTANCE_GET, key);
}

function getInstancePropertyValue(
  selection: ObjectPlaceSelection,
  key: string,
): string {
  return isInstanceKey(key) ? INSTANCE_GET[key](selection) : '';
}

const INSTANCE_BOOLEAN_GET: Record<InstanceBooleanKey, (s: ObjectPlaceSelection) => boolean> = {
  isHidden: (s) => s.isHidden === true,
};

const INSTANCE_BOOLEAN_APPLY: Record<InstanceBooleanKey, (s: ObjectPlaceSelection, v: boolean) => ObjectPlaceSelection> = {
  isHidden: (s, v) => ({ ...s, isHidden: v === true }),
};

function isInstanceBooleanKey(key: string): key is InstanceBooleanKey {
  return Object.prototype.hasOwnProperty.call(INSTANCE_BOOLEAN_GET, key);
}

function getInstanceBooleanPropertyValue(
  selection: ObjectPlaceSelection,
  key: string,
): boolean {
  return isInstanceBooleanKey(key) ? INSTANCE_BOOLEAN_GET[key](selection) : false;
}

function applyInstanceProperty(
  selection: ObjectPlaceSelection,
  key: string,
  value: string,
): ObjectPlaceSelection {
  return isInstanceKey(key) ? INSTANCE_APPLY[key](selection, value) : selection;
}

function applyInstanceBooleanProperty(
  selection: ObjectPlaceSelection,
  key: string,
  value: boolean,
): ObjectPlaceSelection {
  return isInstanceBooleanKey(key) ? INSTANCE_BOOLEAN_APPLY[key](selection, value) : selection;
}

function applyTransformProperty(
  selection: ObjectPlaceSelection,
  key: string,
  value: number | boolean,
): ObjectPlaceSelection {
  if (isTransformKey(key)) {
    return TRANSFORM_APPLY[key](selection, value);
  }
  return selection;
}

function createAppearanceDropdown(
  label: string,
  value: string,
  includeWithhold: boolean,
  onChange: (value: string) => void,
): HTMLDivElement {
  const wrapper = document.createElement('div');
  Object.assign(wrapper.style, { display: 'flex', flexDirection: 'column', gap: '4px' });

  const labelEl = document.createElement('span');
  labelEl.textContent = label;
  Object.assign(labelEl.style, { color: '#cbd5e1', fontSize: '12px' });
  wrapper.appendChild(labelEl);

  const select = document.createElement('select');
  Object.assign(select.style, {
    padding: '6px',
    borderRadius: '6px',
    background: 'rgba(15, 23, 42, 0.75)',
    color: '#e2e8f0',
    fontSize: '12px',
    border: '1px solid rgba(148, 163, 184, 0.3)',
  });

  if (includeWithhold) {
    const opt = document.createElement('option');
    opt.value = '';
    opt.textContent = '— withhold —';
    select.appendChild(opt);
  } else {
    const opt = document.createElement('option');
    opt.value = '';
    opt.textContent = '(default)';
    select.appendChild(opt);
  }

  const definitions = getAllVisualAssetDefinitions()
    .filter(isPlaceableObjectVisualAsset)
    .slice()
    .sort((a, b) => a.id.localeCompare(b.id));
  for (const def of definitions) {
    const opt = document.createElement('option');
    opt.value = def.id;
    opt.textContent = `${def.label ?? def.id} (${def.id})`;
    select.appendChild(opt);
  }

  select.value = value;
  select.addEventListener('change', () => onChange(select.value));
  select.addEventListener('keydown', (event) => event.stopPropagation());
  wrapper.appendChild(select);
  return wrapper;
}

function createBooleanPropertyRow(
  label: string,
  value: boolean,
  onChange: (checked: boolean) => void,
): HTMLDivElement {
  const wrapper = document.createElement('div');
  Object.assign(wrapper.style, {
    display: 'flex',
    flexDirection: 'column',
    gap: '6px',
  });

  const row = document.createElement('label');
  Object.assign(row.style, {
    display: 'flex',
    alignItems: 'center',
    gap: '8px',
    color: '#cbd5e1',
    fontSize: '12px',
    padding: '8px',
    borderRadius: '6px',
    background: 'rgba(15, 23, 42, 0.75)',
  });

  const input = document.createElement('input');
  input.type = 'checkbox';
  input.checked = value;
  input.addEventListener('change', () => onChange(input.checked));
  input.addEventListener('keydown', (event) => event.stopPropagation());
  input.addEventListener('keypress', (event) => event.stopPropagation());
  input.addEventListener('keyup', (event) => event.stopPropagation());
  row.appendChild(input);
  row.appendChild(document.createTextNode(label));
  wrapper.appendChild(row);
  return wrapper;
}
