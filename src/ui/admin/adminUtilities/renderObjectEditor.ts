import { DEFAULT_OBJECT_KIND, getObjectDefinitionForPlacement, isPlaceableObjectVisualAsset } from '../../../content/objectRegistry';
import { getAllObjectEditorDefinitions } from '../../../content/objectEditorRegistry';
import { getAllVisualAssetDefinitions, type VisualAssetDefinition } from '../../../visualAssets/catalog';
import type { AdminToolSelection } from '../types';
import { isLocalVisualAssetId } from '../localVisualAssets';
import { createSectionLabel, buttonStyle } from './common';
import { createBrushTileGrid } from './brushTileGrid';
import { appendNoResultsMessage, createEditorActionRow, matchesTileEditorSearch } from './tileEditorCommon';
import {
  createObjectPropertiesSection,
  createEmptyObjectPropertiesSection,
} from './renderObjectProperties';
import {
  applyWoodWallPresetToVisualSelection,
  getWoodWallPlacementPresetsForAsset,
  type WoodWallPlacementPreset,
} from './woodWallPlacementPresets';

// ---------------------------------------------------------------------------
// Visuals tab drag / split-pane constants
// ---------------------------------------------------------------------------

const MAP_OBJECT_DRAG_CONFIG_MIME = 'application/x-mmo-map-object-config';
const MAP_OBJECT_DRAG_STARTED_EVENT = 'map-object-drag-started';
const MAP_OBJECT_DRAG_ENDED_EVENT = 'map-object-drag-ended';
const ASSET_EDITOR_MIN_PANE_WIDTH_PX = 220;
const ASSET_EDITOR_SPLIT_HANDLE_WIDTH_PX = 10;

const EMPTY_DRAG_IMAGE = (() => {
  const canvas = document.createElement('canvas');
  canvas.width = 1;
  canvas.height = 1;
  return canvas;
})();

const ASSET_EDITOR_SPLIT_STORAGE_KEY = 'mmo.admin.assetEditorSplitRatio';

type VisualPlacementMode = 'visualObject' | 'reactiveObject';

let assetEditorObjectsScrollTop = 0;
let visualPlacementMode: VisualPlacementMode = 'visualObject';
let selectedVisualAssetId = '';
let selectedVisualPresetId = '';
let selectedObjectKind = '';

export function loadAssetEditorSplitRatio(): number {
  const stored = window.localStorage.getItem(ASSET_EDITOR_SPLIT_STORAGE_KEY);
  const parsed = stored ? Number(stored) : NaN;
  return Number.isFinite(parsed) ? parsed : 0.5;
}

function persistAssetEditorSplitRatio(ratio: number): void {
  window.localStorage.setItem(ASSET_EDITOR_SPLIT_STORAGE_KEY, String(ratio));
}

function clampAssetEditorSplitRatio(ratio: number, totalWidth: number): number {
  const availableWidth = Math.max(
    ASSET_EDITOR_MIN_PANE_WIDTH_PX * 2 + ASSET_EDITOR_SPLIT_HANDLE_WIDTH_PX,
    totalWidth - 24,
  );
  const minRatio = ASSET_EDITOR_MIN_PANE_WIDTH_PX / availableWidth;
  const maxRatio = 1 - minRatio;
  return Math.min(maxRatio, Math.max(minRatio, ratio));
}

// ---------------------------------------------------------------------------
// renderAssetEditor state / actions interfaces
// ---------------------------------------------------------------------------

export interface AssetEditorState {
  selectedTool: AdminToolSelection | null;
  tileEditorSearchQuery: string;
  assetEditorSplitRatio: number;
  localVisualAssets: VisualAssetDefinition[];
}

export interface AssetEditorActions {
  setSelectedTool: (tool: AdminToolSelection | null) => void;
  setAssetEditorSplitRatio: (ratio: number) => void;
  addLocalVisualAssets: (files: File[]) => void;
  removeLocalVisualAsset: (assetId: string) => void;
  render: () => void;
  getContainerWidth: () => number;
  dragCleanupRef: { current: (() => void) | null };
}

function createVisualPreviewStyle(asset: VisualAssetDefinition): Partial<CSSStyleDeclaration> {
  if (asset.id.startsWith('decal.')) {
    return {
      backgroundColor: 'rgba(30, 41, 59, 0.65)',
      boxShadow: 'inset 0 0 0 1px rgba(125, 211, 252, 0.42)',
    };
  }
  return {
    backgroundColor: 'rgba(2, 6, 23, 0.55)',
  };
}

function syncPlacementStateFromSelection(selectedTool: AdminToolSelection | null): void {
  if (selectedTool?.kind === 'map-visual-object-place') {
    visualPlacementMode = 'visualObject';
    selectedVisualAssetId = selectedTool.assetId;
    return;
  }
  if (selectedTool?.kind === 'map-reactive-object-place') {
    visualPlacementMode = 'reactiveObject';
    selectedVisualAssetId = selectedTool.assetId;
    selectedObjectKind = selectedTool.objectKind;
  }
}

function parseDefaultMetadataJson(source: string | null | undefined): Record<string, unknown> {
  if (!source) {
    return {};
  }
  try {
    const parsed = JSON.parse(source) as unknown;
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
      ? parsed as Record<string, unknown>
      : {};
  } catch {
    return {};
  }
}

function createObjectSelectionForVisual(
  asset: VisualAssetDefinition,
  objectKind: string,
  current?: Extract<AdminToolSelection, { kind: 'map-reactive-object-place' }> | null,
): Extract<AdminToolSelection, { kind: 'map-reactive-object-place' }> {
  const editorDefinition = objectKind === DEFAULT_OBJECT_KIND
    ? null
    : getAllObjectEditorDefinitions().find((definition) => definition.objectTypeId === objectKind) ?? null;
  const sameSelection = current?.assetId === asset.id && current.objectKind === objectKind;
  const defaultMetadata = editorDefinition ? parseDefaultMetadataJson(editorDefinition.defaultMetadataJson) : {};
  return {
    kind: 'map-reactive-object-place',
    objectId: `kind:${objectKind}:${asset.id}`,
    objectKind,
    assetId: asset.id,
    metadataJson: sameSelection ? current?.metadataJson ?? JSON.stringify(defaultMetadata) : JSON.stringify(defaultMetadata),
    sortOrder: sameSelection ? current?.sortOrder ?? 0 : 0,
    offsetX: sameSelection ? current?.offsetX ?? 0 : 0,
    offsetY: sameSelection ? current?.offsetY ?? 0 : 0,
    stretchX: sameSelection ? current?.stretchX ?? 1 : 1,
    stretchY: sameSelection ? current?.stretchY ?? 1 : 1,
    flipHorizontal: sameSelection ? current?.flipHorizontal ?? false : false,
    flipVertical: sameSelection ? current?.flipVertical ?? false : false,
    rotationSteps: sameSelection ? current?.rotationSteps ?? 0 : 0,
    isHidden: sameSelection ? current?.isHidden ?? false : false,
    appearance: sameSelection ? current?.appearance ?? asset.id : asset.id,
    hiddenAppearance: sameSelection && current?.hiddenAppearance !== undefined
      ? current.hiddenAppearance
      : editorDefinition?.defaultHiddenObjectAppearanceId ?? null,
  };
}

function createVisualObjectSelectionForVisual(
  asset: VisualAssetDefinition,
  current?: Extract<AdminToolSelection, { kind: 'map-visual-object-place' }> | null,
  preset: WoodWallPlacementPreset | null = null,
): Extract<AdminToolSelection, { kind: 'map-visual-object-place' }> {
  const sameSelection = current?.assetId === asset.id;
  const selection: Extract<AdminToolSelection, { kind: 'map-visual-object-place' }> = {
    kind: 'map-visual-object-place',
    assetId: asset.id,
    layer: sameSelection ? current?.layer ?? 'visualObjects' : 'visualObjects',
    sortOrder: sameSelection ? current?.sortOrder ?? 0 : 0,
    offsetX: sameSelection ? current?.offsetX ?? 0 : 0,
    offsetY: sameSelection ? current?.offsetY ?? 0 : 0,
    stretchX: sameSelection ? current?.stretchX ?? 1 : 1,
    stretchY: sameSelection ? current?.stretchY ?? 1 : 1,
    flipHorizontal: sameSelection ? current?.flipHorizontal ?? false : false,
    flipVertical: sameSelection ? current?.flipVertical ?? false : false,
    rotationSteps: sameSelection ? current?.rotationSteps ?? 0 : 0,
  };
  return applyWoodWallPresetToVisualSelection(selection, preset);
}

function resolveToolForVisual(
  asset: VisualAssetDefinition,
  selectedTool: AdminToolSelection | null,
  preset: WoodWallPlacementPreset | null = null,
): AdminToolSelection | null {
  if (visualPlacementMode === 'visualObject') {
    return createVisualObjectSelectionForVisual(
      asset,
      selectedTool?.kind === 'map-visual-object-place' ? selectedTool : null,
      preset,
    );
  }
  if (!selectedObjectKind) {
    return null;
  }
  return createObjectSelectionForVisual(
    asset,
    selectedObjectKind,
    selectedTool?.kind === 'map-reactive-object-place' ? selectedTool : null,
  );
}

function createVisualPlacementPropertiesSection(
  selectedTool: AdminToolSelection | null,
  setSelectedTool: (tool: AdminToolSelection | null) => void,
  selectedVisual: VisualAssetDefinition | null,
): HTMLDivElement {
  const propertiesSection = createSectionLabel('Properties');

  const selectedVisualLabel = document.createElement('div');
  selectedVisualLabel.textContent = selectedVisual
    ? `Selected visual: ${selectedVisual.label}`
    : 'Select a visual asset to place.';
  Object.assign(selectedVisualLabel.style, {
    color: selectedVisual ? '#cbd5e1' : '#94a3b8',
    fontSize: '12px',
    padding: '8px',
    borderRadius: '6px',
    background: 'rgba(15, 23, 42, 0.45)',
    marginBottom: '8px',
  });
  propertiesSection.appendChild(selectedVisualLabel);

  const objectModeLabel = document.createElement('label');
  Object.assign(objectModeLabel.style, {
    display: 'flex',
    alignItems: 'center',
    gap: '8px',
    color: '#cbd5e1',
    fontSize: '12px',
    fontWeight: '600',
    padding: '8px',
    borderRadius: '6px',
    background: visualPlacementMode === 'reactiveObject' ? 'rgba(37, 99, 235, 0.18)' : 'rgba(15, 23, 42, 0.45)',
    marginBottom: '8px',
  });
  const objectModeCheckbox = document.createElement('input');
  objectModeCheckbox.type = 'checkbox';
  objectModeCheckbox.checked = visualPlacementMode === 'reactiveObject';
  objectModeCheckbox.addEventListener('change', () => {
    visualPlacementMode = objectModeCheckbox.checked ? 'reactiveObject' : 'visualObject';
    setSelectedTool(selectedVisual ? resolveToolForVisual(selectedVisual, selectedTool) : null);
  });
  objectModeLabel.appendChild(objectModeCheckbox);
  objectModeLabel.appendChild(document.createTextNode('Place as reactive object'));
  propertiesSection.appendChild(objectModeLabel);

  const objectTypeRow = document.createElement('label');
  Object.assign(objectTypeRow.style, {
    display: 'flex',
    flexDirection: 'column',
    gap: '4px',
    marginBottom: '8px',
    color: '#cbd5e1',
    fontSize: '12px',
    fontWeight: '600',
  });
  objectTypeRow.textContent = 'Reactive Object Type';
  const select = document.createElement('select');
  Object.assign(select.style, {
    padding: '8px 10px',
    borderRadius: '8px',
    border: visualPlacementMode === 'reactiveObject' && !selectedObjectKind
      ? '1px solid rgba(248, 113, 113, 0.78)'
      : '1px solid rgba(148, 163, 184, 0.28)',
    background: 'rgba(15, 23, 42, 0.85)',
    color: '#e2e8f0',
  });
  select.disabled = visualPlacementMode !== 'reactiveObject';
  select.appendChild(new Option('Choose reactive object type...', ''));
  select.appendChild(new Option('Fixture (inert visual object)', DEFAULT_OBJECT_KIND));
  for (const definition of getAllObjectEditorDefinitions().filter((definition) => definition.editorPlaceable)) {
    select.appendChild(new Option(definition.label, definition.objectTypeId));
  }
  select.value = selectedObjectKind;
  select.addEventListener('change', () => {
    selectedObjectKind = select.value;
    setSelectedTool(selectedVisual ? resolveToolForVisual(selectedVisual, selectedTool) : null);
  });
  objectTypeRow.appendChild(select);
  propertiesSection.appendChild(objectTypeRow);

  if (visualPlacementMode === 'reactiveObject' && !selectedObjectKind) {
    const warning = document.createElement('div');
    warning.textContent = 'Choose a reactive object type before placing this visual as a reactive object.';
    Object.assign(warning.style, {
      marginBottom: '8px',
      padding: '8px 10px',
      borderRadius: '8px',
      border: '1px solid rgba(248, 113, 113, 0.55)',
      background: 'rgba(127, 29, 29, 0.22)',
      color: '#fecaca',
      fontSize: '12px',
      lineHeight: '1.3',
    });
    propertiesSection.appendChild(warning);
  }
  return propertiesSection;
}

// ---------------------------------------------------------------------------
// renderAssetEditor - the full Visuals tab renderer
// ---------------------------------------------------------------------------

export function renderAssetEditor(
  content: HTMLElement,
  state: AssetEditorState,
  actions: AssetEditorActions,
): void {
  const {
    selectedTool,
    tileEditorSearchQuery,
    assetEditorSplitRatio,
    localVisualAssets,
  } = state;
  const {
    setSelectedTool,
    setAssetEditorSplitRatio,
    addLocalVisualAssets,
    removeLocalVisualAsset,
    render,
    getContainerWidth,
    dragCleanupRef,
  } = actions;

  syncPlacementStateFromSelection(selectedTool);

  const allVisualAssets = getAllVisualAssetDefinitions().filter(isPlaceableObjectVisualAsset);
  const selectedVisual = allVisualAssets.find((asset) => asset.id === selectedVisualAssetId) ?? null;
  const filteredVisuals = allVisualAssets
    .filter((asset) => (
      matchesTileEditorSearch(asset.label, tileEditorSearchQuery)
      || matchesTileEditorSearch(asset.id, tileEditorSearchQuery)
    ));

  const section = createSectionLabel('Visuals');
  Object.assign(section.style, {
    flex: '1 1 auto',
    minHeight: '0',
  });
  section.appendChild(createEditorActionRow({
    onClear: () => {
      selectedVisualAssetId = '';
      selectedVisualPresetId = '';
      setSelectedTool(null);
    },
    onErase: () => setSelectedTool(visualPlacementMode === 'visualObject' ? { kind: 'map-visual-object-remove' } : { kind: 'map-reactive-object-remove' }),
    eraseActive: selectedTool?.kind === 'map-reactive-object-remove' || selectedTool?.kind === 'map-visual-object-remove',
  }));

  const uploadButton = document.createElement('button');
  uploadButton.type = 'button';
  uploadButton.textContent = 'Upload Local Visual';
  Object.assign(uploadButton.style, buttonStyle('#475569'));
  uploadButton.addEventListener('click', () => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/*';
    input.multiple = true;
    input.addEventListener('change', () => {
      const files = Array.from(input.files ?? []);
      if (files.length === 0) {
        return;
      }
      void addLocalVisualAssets(files);
    });
    input.click();
  });
  section.appendChild(uploadButton);

  const body = document.createElement('div');
  const clampedSplitRatio = clampAssetEditorSplitRatio(
    assetEditorSplitRatio,
    section.clientWidth || getContainerWidth(),
  );
  Object.assign(body.style, {
    display: 'grid',
    gridTemplateColumns: `${Math.round(clampedSplitRatio * 1000) / 10}% ${ASSET_EDITOR_SPLIT_HANDLE_WIDTH_PX}px minmax(0, 1fr)`,
    gap: '12px',
    flex: '1 1 auto',
    minHeight: '0',
    alignItems: 'stretch',
  });

  const visualsPane = createSectionLabel('Visual Assets');
  Object.assign(visualsPane.style, {
    minHeight: '0',
    overflow: 'hidden',
  });
  const visualsScroll = document.createElement('div');
  Object.assign(visualsScroll.style, {
    overflowY: 'auto',
    flex: '1 1 0',
    minHeight: '0',
    paddingRight: '4px',
  });
  visualsScroll.addEventListener('scroll', () => {
    assetEditorObjectsScrollTop = visualsScroll.scrollTop;
  });
  const visualBrushItems = filteredVisuals.flatMap((asset) => {
    const presets = visualPlacementMode === 'visualObject'
      ? getWoodWallPlacementPresetsForAsset(asset.id)
      : [];
    const entries: Array<{ asset: VisualAssetDefinition; preset: WoodWallPlacementPreset | null }> = presets.length > 0
      ? presets.map((preset) => ({ asset, preset }))
      : [{ asset, preset: null }];
    return entries.map(({ asset, preset }) => {
      const active = selectedVisualAssetId === asset.id
        && selectedVisualPresetId === (preset?.id ?? '')
        && (
          (visualPlacementMode === 'visualObject' && selectedTool?.kind === 'map-visual-object-place' && selectedTool.assetId === asset.id)
          || (visualPlacementMode === 'reactiveObject' && selectedTool?.kind === 'map-reactive-object-place' && selectedTool.assetId === asset.id)
          || (visualPlacementMode === 'reactiveObject' && !selectedObjectKind)
        );
      const objectSelection = selectedObjectKind
        ? createObjectSelectionForVisual(
          asset,
          selectedObjectKind,
          selectedTool?.kind === 'map-reactive-object-place' ? selectedTool : null,
        )
        : null;
      return {
        label: preset?.label ?? asset.label,
        description: preset
          ? `Visual Object preset · ${asset.id}`
          : `${visualPlacementMode === 'visualObject' ? 'Visual Object' : 'Reactive Object'} · ${asset.id}`,
        previewCrop: {
          imagePath: asset.imagePath,
          sourceX: Math.max(0, asset.sourceX ?? 0),
          sourceY: Math.max(0, asset.sourceY ?? 0),
          sourceWidth: Math.max(1, asset.sourceWidth ?? asset.width ?? 1),
          sourceHeight: Math.max(1, asset.sourceHeight ?? asset.height ?? 1),
        },
        previewStyle: createVisualPreviewStyle(asset),
        active,
        onClick: () => {
          assetEditorObjectsScrollTop = visualsScroll.scrollTop;
          selectedVisualAssetId = asset.id;
          selectedVisualPresetId = preset?.id ?? '';
          setSelectedTool(resolveToolForVisual(asset, selectedTool, preset));
        },
        onDragStart: objectSelection
          ? (event: DragEvent) => {
            event.dataTransfer?.setData(
              MAP_OBJECT_DRAG_CONFIG_MIME,
              JSON.stringify(objectSelection),
            );
            if (event.dataTransfer) {
              event.dataTransfer.effectAllowed = 'copy';
              event.dataTransfer.setDragImage(EMPTY_DRAG_IMAGE, 0, 0);
            }
            window.dispatchEvent(new CustomEvent(MAP_OBJECT_DRAG_STARTED_EVENT, {
              detail: objectSelection,
            }));
          }
          : undefined,
        onDragEnd: objectSelection
          ? () => {
            window.dispatchEvent(new CustomEvent(MAP_OBJECT_DRAG_ENDED_EVENT));
          }
          : undefined,
        secondaryAction: localVisualAssets.some((runtimeAsset) => runtimeAsset.id === asset.id)
          ? {
            label: isLocalVisualAssetId(asset.id) ? 'Remove' : 'Reset',
            onClick: () => removeLocalVisualAsset(asset.id),
          }
          : undefined,
      };
    });
  });
  visualsScroll.appendChild(createBrushTileGrid(visualBrushItems));
  appendNoResultsMessage(visualsScroll, filteredVisuals.length === 0);
  visualsPane.appendChild(visualsScroll);
  body.appendChild(visualsPane);
  requestAnimationFrame(() => {
    visualsScroll.scrollTop = assetEditorObjectsScrollTop;
  });

  const splitHandle = document.createElement('div');
  splitHandle.title = 'Drag to resize panes';
  Object.assign(splitHandle.style, {
    width: `${ASSET_EDITOR_SPLIT_HANDLE_WIDTH_PX}px`,
    alignSelf: 'stretch',
    cursor: 'col-resize',
    borderRadius: '6px',
    background: 'rgba(148, 163, 184, 0.18)',
    border: '1px solid rgba(148, 163, 184, 0.24)',
    position: 'relative',
  });
  const splitHandleGrip = document.createElement('div');
  Object.assign(splitHandleGrip.style, {
    position: 'absolute',
    left: '50%',
    top: '50%',
    width: '2px',
    height: '48px',
    transform: 'translate(-50%, -50%)',
    borderRadius: '999px',
    background: 'rgba(226, 232, 240, 0.55)',
    boxShadow: '0 -10px 0 rgba(226, 232, 240, 0.3), 0 10px 0 rgba(226, 232, 240, 0.3)',
    pointerEvents: 'none',
  });
  splitHandle.appendChild(splitHandleGrip);
  splitHandle.addEventListener('pointerdown', (event) => {
    event.preventDefault();
    const rect = body.getBoundingClientRect();
    const dragStart = event.clientX;
    const startRatio = assetEditorSplitRatio;
    if (dragCleanupRef.current) {
      dragCleanupRef.current();
    }
    const handlePointerMove = (moveEvent: PointerEvent): void => {
      const availableWidth = Math.max(
        ASSET_EDITOR_MIN_PANE_WIDTH_PX * 2 + ASSET_EDITOR_SPLIT_HANDLE_WIDTH_PX,
        rect.width - 24,
      );
      const delta = moveEvent.clientX - dragStart;
      const nextLeftWidth = startRatio * availableWidth + delta;
      setAssetEditorSplitRatio(clampAssetEditorSplitRatio(nextLeftWidth / availableWidth, rect.width));
      render();
    };
    const handlePointerUp = (): void => {
      persistAssetEditorSplitRatio(assetEditorSplitRatio);
      cleanupDrag();
    };
    const cleanupDrag = (): void => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
      dragCleanupRef.current = null;
    };
    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp, { once: true });
    dragCleanupRef.current = cleanupDrag;
  });
  body.appendChild(splitHandle);

  const propertiesPane = document.createElement('div');
  Object.assign(propertiesPane.style, {
    display: 'flex',
    flexDirection: 'column',
    gap: '12px',
  });
  propertiesPane.appendChild(createVisualPlacementPropertiesSection(
    selectedTool,
    setSelectedTool,
    selectedVisual,
  ));
  if (selectedTool?.kind === 'map-reactive-object-place') {
    const selectedDefinition = getObjectDefinitionForPlacement(selectedTool.objectKind, selectedTool.assetId);
    propertiesPane.appendChild(selectedDefinition
      ? createObjectPropertiesSection(selectedDefinition, selectedTool, setSelectedTool)
      : createEmptyObjectPropertiesSection());
  }
  Object.assign(propertiesPane.style, {
    minHeight: '0',
    overflowY: 'auto',
  });
  body.appendChild(propertiesPane);

  section.appendChild(body);
  content.appendChild(section);
}
