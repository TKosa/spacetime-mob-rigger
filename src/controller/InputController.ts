import type { TileMapRenderer, TileSelectedEvent } from '../renderer/tilemap/TileMapRenderer';
import type { TilePosition } from '../model/gamestate/GameState';
import type { Input, InputType } from '../model/Input';
import type { EventHub } from '../events/EventHub';
import { grid as defaultGrid, type GridGeometry } from '../grid';
import { calculateTargetAngleFromTileCenters } from '../utils/rotation';
import type { AdminBiomeBrush, AdminTerrainBrush, AdminToolSelection } from '../ui/admin';
import { ADMIN_TOOL_SELECTED_EXTERNALLY_EVENT } from '../ui/admin/types';
import type { PathTileAtlasId } from '../terrain/pathTileRegistry';
import { recommendPathTileAt } from '../terrain/pathAutotiler2/recommendPathTile';
import {
  rotateHexPathTileRecipe,
  toggleHexPathTileRecipeHorizontalFlip,
} from '../terrain/pathAutotiler2/hexPathTileAtlasResolver';
import {
  MAP_OBJECT_PLACEMENT_UNIFORM_STRETCH_CHANGED_EVENT,
  getMapObjectPlacementUniformStretch,
} from '../visualAssets/debugPlacementOffset';
import { resolveTileDrawMetrics } from '../renderer/tilemap/board';
import type { WorldSurface } from '../model/world/WorldSurface';

const MAP_OBJECT_DRAG_STARTED_EVENT = 'map-object-drag-started';
const MAP_OBJECT_DRAG_ENDED_EVENT = 'map-object-drag-ended';
const MAP_OBJECT_DRAG_CONFIG_MIME = 'application/x-mmo-map-object-config';
const INVENTORY_ITEM_DRAG_MIME = 'application/inventory-id';
// Offsets are persisted as normalized tile-space values in [-1, 1].
const MAP_OBJECT_OFFSET_NUDGE_STEP = 1 / 32;

type TempLogWindow = Window & typeof globalThis & {
  templog?: string[];
  printTempLog?: () => void;
  __lastPathDebugLine?: string | null;
};

function getTempLogWindow(): TempLogWindow {
  return window as TempLogWindow;
}

function ensureTempLogTools(): void {
  const tempWindow = getTempLogWindow();
  tempWindow.templog ??= [];
  tempWindow.printTempLog ??= () => {
    const lines = tempWindow.templog ?? [];
    console.info(lines.length === 0 ? '[templog] empty' : lines.join('\n'));
  };
  tempWindow.__lastPathDebugLine ??= null;
}

function rememberPathDebugLine(line: string): void {
  ensureTempLogTools();
  getTempLogWindow().__lastPathDebugLine = line;
}

function appendLastPathDebugLineToTempLog(): boolean {
  ensureTempLogTools();
  const tempWindow = getTempLogWindow();
  const line = tempWindow.__lastPathDebugLine;
  if (!line) {
    console.info('[templog] no path-debug line to append');
    return false;
  }
  tempWindow.templog!.push(line);
  console.info(`[templog] appended line ${tempWindow.templog!.length}`);
  return true;
}

export type InputIntentDetail =
  | { type: 'moveToTile'; position: TilePosition }
  | { type: 'turn'; direction: number }
  | { type: 'interact' }
  | { type: 'useSkill'; skillId: string; inputTypes?: InputType[]; inputs?: Input[] }
  | {
    type: 'useItem';
    itemId: string;
    inputTypes?: InputType[];
    inputs?: Input[];
  }
  | { type: 'useItemOnTile'; itemId: string; inventoryId: string; targetPosition: TilePosition };
export const INPUT_INTENT_EVENT = 'input:intent';
export const INPUT_CLEAR_EVENT = 'input:clearQueue';
export const INVENTORY_DROP_ON_GROUND_EVENT = 'inventory:dropOnGround';

export interface InventoryDropOnGroundEvent {
  inventoryId: string;
}

export interface ReactiveObjectAttemptEvent {
  action: 'place' | 'remove';
  objectKind?: string;
  assetId?: string;
  metadataJson?: string;
  isHidden?: boolean;
  sortOrder?: number;
  appearance?: string;
  hiddenAppearance?: string | null;
  mapX: number;
  mapY: number;
  placementMode?: 'cursor' | 'tile-anchor';
  tileX?: number;
  tileY?: number;
  offsetX?: number;
  offsetY?: number;
  stretchX?: number;
  stretchY?: number;
  flipHorizontal?: boolean;
  flipVertical?: boolean;
  rotationSteps?: number;
  screenX?: number;
  screenY?: number;
}

export interface VisualObjectAttemptEvent {
  action: 'place' | 'remove';
  assetId?: string;
  mapX: number;
  mapY: number;
  placementMode?: 'cursor' | 'tile-anchor';
  tileX?: number;
  tileY?: number;
  offsetX?: number;
  offsetY?: number;
  stretchX?: number;
  stretchY?: number;
  flipHorizontal?: boolean;
  flipVertical?: boolean;
  rotationSteps?: number;
  layer?: string;
  sortOrder?: number;
  screenX?: number;
  screenY?: number;
}

export interface VisualObjectSortOrderAttemptEvent {
  assetId: string;
  x: number;
  y: number;
  delta: number;
  screenX?: number;
  screenY?: number;
}

type MapObjectPlacementDragDetail = Extract<PlacementConfig, { kind: 'map-reactive-object-place' }>;

export type PlacementConfig =
  | Exclude<AdminToolSelection, { kind: 'portal-place' } | { kind: 'portal-remove' } | { kind: 'map-reactive-object-remove' } | { kind: 'map-visual-object-remove' }>
  | { kind: 'map-reactive-object-remove'; objectKind?: string; assetId?: string }
  | { kind: 'map-visual-object-remove'; assetId?: string }
  | { kind: 'portal-place'; destMapId: string; destX: number; destY: number; autoPortal?: boolean }
  | { kind: 'portal-remove' };

export interface MapTileAttemptEvent {
  layer: 'terrain' | 'biome';
  value: string;
  x: number;
  y: number;
}

export interface MapBiomeRegionAttemptEvent {
  biome: string;
  startX: number;
  startY: number;
  endX: number;
  endY: number;
}

export interface MapSpawnZoneBoundsSelectedEvent {
  zoneName: string;
  startX: number;
  startY: number;
  endX: number;
  endY: number;
}

export interface PathTileAttemptEvent {
  atlasId: PathTileAtlasId;
  tileIndex: number | null;
  autotile?: boolean;
  flipHorizontal?: boolean;
  flipVertical?: boolean;
  rotationSteps?: number;
  x: number;
  y: number;
}

export interface DebugExerciseHexPathAtlasEvent {
  atlasId: PathTileAtlasId;
}

export interface PortalAttemptEvent {
  action: 'place' | 'remove';
  x: number;
  y: number;
  destMapId?: string;
  destX?: number;
  destY?: number;
  autoPortal?: boolean;
  hidden?: boolean;
}

interface InputControllerOptions {
  renderer: TileMapRenderer;
  worldSurface: WorldSurface;
  getReferencePosition: () => TilePosition;
  getReferenceRotation: () => number;
  eventHub: EventHub;
  directionalButtons?: NodeListOf<HTMLButtonElement> | HTMLButtonElement[];
}

const buttonDirectionMap: Record<string, TilePosition> = {
  up: { x: 0, y: -1 },
  down: { x: 0, y: 1 },
  left: { x: -1, y: 0 },
  right: { x: 1, y: 0 }
};

interface MapObjectPlacementTransform {
  offsetX: number;
  offsetY: number;
  stretchX: number;
  stretchY: number;
  flipHorizontal: boolean;
  flipVertical: boolean;
  rotationSteps: number;
}

type MapObjectPlacementPreviewDetail =
  | ({
    active: true;
    assetId: string;
    previewMode: 'tile-anchor' | 'map-anchor';
    tileX?: number;
    tileY?: number;
    mapX?: number;
    mapY?: number;
    offsetX?: number;
    offsetY?: number;
    sortOrder?: number;
  } & MapObjectPlacementTransform)
  | ({
    active: false;
    assetId: null;
    previewMode: 'tile-anchor';
  } & MapObjectPlacementTransform);

type PathTilePlacementPreviewDetail =
  | ({
    active: true;
    atlasId: PathTileAtlasId;
    tileIndex: number;
    autotile: boolean;
  } & MapObjectPlacementTransform)
  | { active: false; atlasId: null; tileIndex: null; autotile: false };

type BiomeRegionPlacementPreviewDetail =
  | {
    active: true;
    biome: AdminBiomeBrush;
    startX: number;
    startY: number;
    endX: number;
    endY: number;
  }
  | {
    active: false;
    biome: null;
  };

type SpawnZonePlacementPreviewDetail =
  | {
    active: true;
    startX: number;
    startY: number;
    endX: number;
    endY: number;
  }
  | {
    active: false;
  };

export class InputController {
  private readonly renderer: TileMapRenderer;
  private readonly worldSurface: WorldSurface;
  private readonly getReferencePosition: () => TilePosition;
  private readonly getReferenceRotation: () => number;
  private readonly directionalButtons: (HTMLButtonElement | undefined)[];
  private readonly view: HTMLElement | null;
  private readonly events: EventHub;

  private grid: GridGeometry = defaultGrid;
  private interactionMode: 'movement' | 'placement' = 'movement';
  private placementConfig: PlacementConfig | null = null;
  private lastPlacementKey: string | null = null;
  private placedObjectDuringPointerDrag = false;
  private suppressNextObjectPlacementClickUntil = 0;
  private biomeRegionDrag: { biome: AdminBiomeBrush; start: TilePosition; current: TilePosition } | null = null;
  private spawnZoneDrag: {
    tool: Extract<AdminToolSelection, { kind: 'spawn-zone-place' }>;
    start: TilePosition;
    current: TilePosition;
  } | null = null;
  private draggedMapObjectAssetId: string | null = null;
  private draggedMapObjectPlacement: MapObjectPlacementDragDetail | null = null;
  private mapObjectPlacementTransform: MapObjectPlacementTransform = {
    offsetX: 0,
    offsetY: 0,
    stretchX: getMapObjectPlacementUniformStretch(),
    stretchY: getMapObjectPlacementUniformStretch(),
    flipHorizontal: false,
    flipVertical: false,
    rotationSteps: 0,
  };

  constructor(options: InputControllerOptions) {
    ensureTempLogTools();
    this.renderer = options.renderer;
    this.worldSurface = options.worldSurface;
    this.getReferencePosition = options.getReferencePosition;
    this.getReferenceRotation = options.getReferenceRotation;
    this.directionalButtons = Array.from(options.directionalButtons ?? []);
    this.view = this.renderer.view;
    this.events = options.eventHub;

    this.renderer.addEventListener('tileSelected', this.handleTileSelected as EventListener);
    this.view?.addEventListener('wheel', this.handleDebugPathTileWheel, { passive: false });
    this.view?.addEventListener('pointerup', this.resetPlacementDragState);
    this.view?.addEventListener('pointerleave', this.resetPlacementDragState);
    this.view?.addEventListener('dragover', this.handleDragOver);
    this.view?.addEventListener('dragleave', this.handleDragLeave);
    this.view?.addEventListener('drop', this.handleDrop);
    window.addEventListener('dragend', this.handleWindowDragEnd, true);
    window.addEventListener(MAP_OBJECT_DRAG_STARTED_EVENT, this.handleMapObjectDragStarted as EventListener);
    window.addEventListener(MAP_OBJECT_DRAG_ENDED_EVENT, this.handleMapObjectDragEnded as EventListener);
    this.directionalButtons.forEach((button) => {
      button?.addEventListener('click', this.handleDirectionClick);
    });
    window.addEventListener(MAP_OBJECT_PLACEMENT_UNIFORM_STRETCH_CHANGED_EVENT, this.handleMapObjectPlacementScaleChanged as EventListener);
    this.emitMapObjectPlacementPreviewChanged();
  }

  public dispose(): void {
    this.renderer.removeEventListener('tileSelected', this.handleTileSelected as EventListener);
    this.view?.removeEventListener('wheel', this.handleDebugPathTileWheel);
    this.view?.removeEventListener('pointerup', this.resetPlacementDragState);
    this.view?.removeEventListener('pointerleave', this.resetPlacementDragState);
    this.view?.removeEventListener('dragover', this.handleDragOver);
    this.view?.removeEventListener('dragleave', this.handleDragLeave);
    this.view?.removeEventListener('drop', this.handleDrop);
    window.removeEventListener('dragend', this.handleWindowDragEnd, true);
    window.removeEventListener(MAP_OBJECT_DRAG_STARTED_EVENT, this.handleMapObjectDragStarted as EventListener);
    window.removeEventListener(MAP_OBJECT_DRAG_ENDED_EVENT, this.handleMapObjectDragEnded as EventListener);
    this.directionalButtons.forEach((button) => {
      button?.removeEventListener('click', this.handleDirectionClick);
    });
    window.removeEventListener(MAP_OBJECT_PLACEMENT_UNIFORM_STRETCH_CHANGED_EVENT, this.handleMapObjectPlacementScaleChanged as EventListener);
  }

  private handleDragOver = (event: DragEvent): void => {
    if (this.isDraggingInventoryItem(event.dataTransfer)) {
      event.preventDefault();
      if (event.dataTransfer) {
        event.dataTransfer.dropEffect = 'move';
      }
      return;
    }

    const draggedPlacement = this.getDraggedMapObjectPlacement(event.dataTransfer);
    const assetId = draggedPlacement?.assetId ?? '';
    if (!assetId) {
      return;
    }
    event.preventDefault();
    this.draggedMapObjectPlacement = draggedPlacement;
    this.draggedMapObjectAssetId = assetId;
    event.dataTransfer.dropEffect = 'copy';
    const canvas = this.view;
    if (!(canvas instanceof HTMLCanvasElement)) {
      return;
    }
    const rect = canvas.getBoundingClientRect();
    const screenX = event.clientX - rect.left;
    const screenY = event.clientY - rect.top;
    const mapPosition = this.renderer.screenToMapPosition(event);
    const tile = this.renderer.screenToTile(screenX, screenY);
    if (!mapPosition || !tile) {
      return;
    }
    const tileMetrics = resolveTileDrawMetrics(this.grid, 1, tile.x, tile.y);
    const transform = this.getTransformForDraggedPlacement(draggedPlacement);
    this.emitMapObjectPlacementPreviewChanged({
        active: true,
        assetId,
        previewMode: 'map-anchor',
        tileX: tile.x,
      tileY: tile.y,
      mapX: mapPosition.x,
      mapY: mapPosition.y,
        offsetX: ((mapPosition.x - tileMetrics.centerX) / tileMetrics.spanWidth) + transform.offsetX,
        offsetY: ((mapPosition.y - tileMetrics.centerY) / tileMetrics.spanHeight) + transform.offsetY,
      sortOrder: draggedPlacement.sortOrder,
      ...transform,
    });
    this.renderer.requestRender();
  };

  private handleDragLeave = (): void => {
    if (!this.draggedMapObjectAssetId) {
      return;
    }
    this.draggedMapObjectPlacement = null;
    this.draggedMapObjectAssetId = null;
    this.emitMapObjectPlacementPreviewChanged();
    this.renderer.requestRender();
  };

  private handleDrop = (event: DragEvent): void => {
    const inventoryId = event.dataTransfer?.getData(INVENTORY_ITEM_DRAG_MIME)?.trim();
    if (inventoryId) {
      event.preventDefault();
      this.events.emit<InventoryDropOnGroundEvent>(INVENTORY_DROP_ON_GROUND_EVENT, { inventoryId });
      return;
    }

    const draggedPlacement = this.getDraggedMapObjectPlacement(event.dataTransfer);
    const assetId = draggedPlacement?.assetId ?? '';
    if (!draggedPlacement || !assetId) {
      return;
    }
    const canvas = this.view;
    if (!(canvas instanceof HTMLCanvasElement)) {
      return;
    }
    const rect = canvas.getBoundingClientRect();
    const screenX = event.clientX - rect.left;
    const screenY = event.clientY - rect.top;
    const tile = this.renderer.screenToTile(screenX, screenY);
    const mapPosition = this.renderer.screenToMapPosition(event);
    if (!mapPosition || !tile) {
      return;
    }
    event.preventDefault();
    const transform = this.getTransformForDraggedPlacement(draggedPlacement);
    const tileMetrics = resolveTileDrawMetrics(this.grid, 1, tile.x, tile.y);
    this.events.emit('admin:reactiveObjectAttempt', {
      action: 'place',
      objectKind: draggedPlacement.objectKind,
      assetId,
      metadataJson: draggedPlacement.metadataJson,
      isHidden: draggedPlacement.isHidden === true,
      mapX: mapPosition.x,
      mapY: mapPosition.y,
      placementMode: 'tile-anchor',
      tileX: tile.x,
      tileY: tile.y,
      offsetX: ((mapPosition.x - tileMetrics.centerX) / tileMetrics.spanWidth) + transform.offsetX,
      offsetY: ((mapPosition.y - tileMetrics.centerY) / tileMetrics.spanHeight) + transform.offsetY,
      stretchX: transform.stretchX,
      stretchY: transform.stretchY,
      flipHorizontal: transform.flipHorizontal,
      flipVertical: transform.flipVertical,
      rotationSteps: transform.rotationSteps,
      sortOrder: draggedPlacement.sortOrder,
      appearance: draggedPlacement.appearance,
      hiddenAppearance: draggedPlacement.hiddenAppearance ?? null,
      screenX: event.clientX,
      screenY: event.clientY,
    });
    this.draggedMapObjectPlacement = null;
    this.draggedMapObjectAssetId = null;
    this.emitMapObjectPlacementPreviewChanged();
    this.renderer.requestRender();
  };

  private isDraggingInventoryItem(dataTransfer: DataTransfer | null): boolean {
    if (!dataTransfer) {
      return false;
    }
    return Array.from(dataTransfer.types).includes(INVENTORY_ITEM_DRAG_MIME);
  }

  public setGrid(g: GridGeometry): void {
    this.grid = g;
  }

  public setInteractionMode(mode: 'movement' | 'placement'): void {
    this.interactionMode = mode;
    if (mode !== 'placement') {
      this.lastPlacementKey = null;
      this.biomeRegionDrag = null;
      this.spawnZoneDrag = null;
    }
    this.emitSpawnZonePlacementPreviewChanged();
    this.emitMapObjectPlacementPreviewChanged();
    this.renderer.requestRender();
  }

  public setPlacementConfig(config: PlacementConfig | null): void {
    this.placementConfig = config;
    if (config?.kind === 'map-reactive-object-place' || config?.kind === 'map-visual-object-place' || config?.kind === 'path-tile-place') {
      const transformConfig = config as Partial<MapObjectPlacementTransform>;
      this.mapObjectPlacementTransform = {
        offsetX: Number.isFinite(transformConfig.offsetX) ? Number(transformConfig.offsetX) : 0,
        offsetY: Number.isFinite(transformConfig.offsetY) ? Number(transformConfig.offsetY) : 0,
        stretchX: Number.isFinite(transformConfig.stretchX) && Number(transformConfig.stretchX) > 0 ? Number(transformConfig.stretchX) : 1,
        stretchY: Number.isFinite(transformConfig.stretchY) && Number(transformConfig.stretchY) > 0 ? Number(transformConfig.stretchY) : 1,
        flipHorizontal: transformConfig.flipHorizontal === true,
        flipVertical: transformConfig.flipVertical === true,
        rotationSteps: Number.isFinite(transformConfig.rotationSteps) ? ((Number(transformConfig.rotationSteps) % 12) + 12) % 12 : 0,
      };
    }
    this.lastPlacementKey = null;
    if (config?.kind !== 'tile-biome-region') {
      this.biomeRegionDrag = null;
    }
    if (config?.kind !== 'spawn-zone-place') {
      this.spawnZoneDrag = null;
    }
    this.emitSpawnZonePlacementPreviewChanged();
    this.emitMapObjectPlacementPreviewChanged();
    this.renderer.requestRender();
  }

  /** Handles keyboard input for movement/interaction. */
  public handleInput(event: KeyboardEvent): boolean {
    const normalizedKey = event.key?.length === 1 ? event.key.toLowerCase() : event.key;

    if (this.interactionMode === 'placement') {
      if (this.handlePlacementHotkey(normalizedKey, event)) {
        return true;
      }
    }

    // Arrow keys are reserved for camera panning, not character movement/turning.
    if (event.key === 'ArrowUp' || event.key === 'ArrowDown' || event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      return false;
    }

    // Handle interact key (G)
    if (event.key === 'g' || event.key === 'G') {
      event.preventDefault();
      this.emitInteractIntent();
      return true;
    }

    const reference = this.resolveReference();
    const moveTarget = this.resolveMovementTarget(normalizedKey ?? '', reference);
    if (!moveTarget) {
      return false;
    }

    event.preventDefault();
    this.emitMoveIntent(moveTarget);
    return true;
  }

  private resolveMovementTarget(key: string, reference: TilePosition): TilePosition | null {
    const dir = this.resolveDirection(key);
    if (!dir) {
      return null;
    }
    return { x: reference.x + dir.dx, y: reference.y + dir.dy };
  }

  private resolveDirection(key: string): { dx: number; dy: number } | undefined {
    if (this.grid.resolveMovementDeltaForKey) {
      const reference = this.resolveReference();
      const resolvedByGrid = this.grid.resolveMovementDeltaForKey(key, reference.x, reference.y);
      if (resolvedByGrid) {
        return resolvedByGrid;
      }
      if (resolvedByGrid === null) {
        return undefined;
      }
    }

    if (this.grid.directions === 6) {
      const reference = this.resolveReference();
      const odd = (reference.x & 1) === 1;
      if (key === 'w') return { dx: 0, dy: -1 };
      if (key === 's') return { dx: 0, dy: 1 };
      if (key === 'q') return odd ? { dx: -1, dy: 0 } : { dx: -1, dy: -1 };
      if (key === 'e') return odd ? { dx: 1, dy: 0 } : { dx: 1, dy: -1 };
      if (key === 'a') return odd ? { dx: -1, dy: 1 } : { dx: -1, dy: 0 };
      if (key === 'd') return odd ? { dx: 1, dy: 1 } : { dx: 1, dy: 0 };
      return undefined;
    }

    const base = this.grid.keyDirections[key];
    if (!base) return undefined;
    return { dx: base.dx, dy: base.dy };
  }

  private emitInteractIntent(): void {
    this.events.emit(INPUT_INTENT_EVENT, { type: 'interact' });
  }

  private emitTurnIntent(direction: number): void {
    this.events.emit(INPUT_INTENT_EVENT, { type: 'turn', direction });
  }

  private handleTileSelected = (event: Event): void => {
    const detail = (event as TileSelectedEvent).detail;

    if (this.handleDebugPathTileSelection(detail)) {
      return;
    }

    if (this.interactionMode === 'placement') {
      if (!this.placementConfig) return;

      const effectivePlacement = this.resolvePlacementForTileSelection(detail);
      if (!effectivePlacement) {
        return;
      }
      if (this.shouldSuppressObjectPlacementClick(effectivePlacement, detail)) {
        return;
      }
      const tilePosition = detail.tilePosition ?? detail.tile;
      const { x, y } = tilePosition;
      const inMapBounds = this.isTileInCurrentMapBounds(tilePosition);
      const placementTransformKey =
        effectivePlacement.kind === 'map-reactive-object-place' || effectivePlacement.kind === 'map-visual-object-place' || effectivePlacement.kind === 'path-tile-place'
          ? [
            this.mapObjectPlacementTransform.offsetX,
            this.mapObjectPlacementTransform.offsetY,
            this.mapObjectPlacementTransform.stretchX,
            this.mapObjectPlacementTransform.stretchY,
            this.mapObjectPlacementTransform.flipHorizontal ? 1 : 0,
            this.mapObjectPlacementTransform.flipVertical ? 1 : 0,
            this.mapObjectPlacementTransform.rotationSteps,
            effectivePlacement.kind === 'map-reactive-object-place' || effectivePlacement.kind === 'map-visual-object-place' ? effectivePlacement.sortOrder ?? 0 : 0,
          ].join(':')
          : '';
      if (!inMapBounds && !this.isPathTilePlacement(effectivePlacement)) {
        return;
      }
      const placementKey = `${effectivePlacement.kind}:${x}:${y}:${detail.button ?? -1}:${detail.buttons ?? 0}:${placementTransformKey}`;
      if (placementKey === this.lastPlacementKey) {
        return;
      }
      this.lastPlacementKey = placementKey;

      if (effectivePlacement.kind === 'portal-place' || effectivePlacement.kind === 'portal-remove') {
        this.events.emit('admin:portalAttempt', {
          action: effectivePlacement.kind === 'portal-remove' ? 'remove' : 'place',
          x,
          y,
          destMapId: effectivePlacement.kind === 'portal-place' ? effectivePlacement.destMapId : undefined,
          destX: effectivePlacement.kind === 'portal-place' ? effectivePlacement.destX : undefined,
          destY: effectivePlacement.kind === 'portal-place' ? effectivePlacement.destY : undefined,
          autoPortal: effectivePlacement.kind === 'portal-place' || effectivePlacement.kind === 'portal-remove'
            ? effectivePlacement.autoPortal === true
            : undefined,
          hidden: effectivePlacement.kind === 'portal-place' ? effectivePlacement.hidden === true : undefined,
        });
        return;
      }

      if (effectivePlacement.kind === 'map-reactive-object-place' || effectivePlacement.kind === 'map-reactive-object-remove') {
        if (!detail.mapPosition) {
          return;
        }
        if (!this.isAllowedObjectBrushPointerState(detail)) {
          return;
        }
        this.events.emit('admin:reactiveObjectAttempt', {
          action: effectivePlacement.kind === 'map-reactive-object-remove' ? 'remove' : 'place',
          objectKind:
            effectivePlacement.kind === 'map-reactive-object-place' || effectivePlacement.kind === 'map-reactive-object-remove'
              ? effectivePlacement.objectKind
              : undefined,
          assetId:
            effectivePlacement.kind === 'map-reactive-object-place' || effectivePlacement.kind === 'map-reactive-object-remove'
              ? effectivePlacement.assetId
              : undefined,
          metadataJson: effectivePlacement.kind === 'map-reactive-object-place' ? effectivePlacement.metadataJson : undefined,
          isHidden: effectivePlacement.kind === 'map-reactive-object-place' ? effectivePlacement.isHidden === true : undefined,
          sortOrder: effectivePlacement.kind === 'map-reactive-object-place' ? effectivePlacement.sortOrder : undefined,
          appearance: effectivePlacement.kind === 'map-reactive-object-place' ? effectivePlacement.appearance : undefined,
          hiddenAppearance: effectivePlacement.kind === 'map-reactive-object-place' ? effectivePlacement.hiddenAppearance ?? null : undefined,
          mapX: detail.mapPosition.x,
          mapY: detail.mapPosition.y,
          placementMode: effectivePlacement.kind === 'map-reactive-object-place' ? 'tile-anchor' : undefined,
          tileX: effectivePlacement.kind === 'map-reactive-object-place' ? x : undefined,
          tileY: effectivePlacement.kind === 'map-reactive-object-place' ? y : undefined,
          offsetX: effectivePlacement.kind === 'map-reactive-object-place'
            ? this.mapObjectPlacementTransform.offsetX
            : 0,
          offsetY: effectivePlacement.kind === 'map-reactive-object-place'
            ? this.mapObjectPlacementTransform.offsetY
            : 0,
          stretchX: effectivePlacement.kind === 'map-reactive-object-place'
            ? this.mapObjectPlacementTransform.stretchX
            : undefined,
          stretchY: effectivePlacement.kind === 'map-reactive-object-place'
            ? this.mapObjectPlacementTransform.stretchY
            : undefined,
          flipHorizontal: effectivePlacement.kind === 'map-reactive-object-place'
            ? this.mapObjectPlacementTransform.flipHorizontal
            : undefined,
          flipVertical: effectivePlacement.kind === 'map-reactive-object-place'
            ? this.mapObjectPlacementTransform.flipVertical
            : undefined,
          rotationSteps: effectivePlacement.kind === 'map-reactive-object-place'
            ? this.mapObjectPlacementTransform.rotationSteps
            : undefined,
          screenX: detail.screenPosition?.x,
          screenY: detail.screenPosition?.y,
        });
        this.recordObjectBrushPlacement(detail);
        return;
      }

      if (effectivePlacement.kind === 'map-visual-object-place' || effectivePlacement.kind === 'map-visual-object-remove') {
        if (!detail.mapPosition) {
          return;
        }
        if (!this.isAllowedObjectBrushPointerState(detail)) {
          return;
        }
        this.events.emit('admin:visualObjectAttempt', {
          action: effectivePlacement.kind === 'map-visual-object-remove' ? 'remove' : 'place',
          assetId: effectivePlacement.assetId,
          mapX: detail.mapPosition.x,
          mapY: detail.mapPosition.y,
          placementMode: effectivePlacement.kind === 'map-visual-object-place' ? 'tile-anchor' : undefined,
          tileX: effectivePlacement.kind === 'map-visual-object-place' ? x : undefined,
          tileY: effectivePlacement.kind === 'map-visual-object-place' ? y : undefined,
          offsetX: effectivePlacement.kind === 'map-visual-object-place'
            ? this.mapObjectPlacementTransform.offsetX
            : 0,
          offsetY: effectivePlacement.kind === 'map-visual-object-place'
            ? this.mapObjectPlacementTransform.offsetY
            : 0,
          stretchX: effectivePlacement.kind === 'map-visual-object-place'
            ? this.mapObjectPlacementTransform.stretchX
            : undefined,
          stretchY: effectivePlacement.kind === 'map-visual-object-place'
            ? this.mapObjectPlacementTransform.stretchY
            : undefined,
          flipHorizontal: effectivePlacement.kind === 'map-visual-object-place'
            ? this.mapObjectPlacementTransform.flipHorizontal
            : undefined,
          flipVertical: effectivePlacement.kind === 'map-visual-object-place'
            ? this.mapObjectPlacementTransform.flipVertical
            : undefined,
          rotationSteps: effectivePlacement.kind === 'map-visual-object-place'
            ? this.mapObjectPlacementTransform.rotationSteps
            : undefined,
          layer: effectivePlacement.kind === 'map-visual-object-place' ? effectivePlacement.layer : undefined,
          sortOrder: effectivePlacement.kind === 'map-visual-object-place' ? effectivePlacement.sortOrder : undefined,
          screenX: detail.screenPosition?.x,
          screenY: detail.screenPosition?.y,
        });
        this.recordObjectBrushPlacement(detail);
        return;
      }

      if (
        effectivePlacement.kind === 'path-tile-autotile'
        || effectivePlacement.kind === 'path-tile-place'
        || effectivePlacement.kind === 'path-tile-erase'
      ) {
        this.events.emit('admin:pathTileAttempt', {
          atlasId: effectivePlacement.atlasId,
          tileIndex: effectivePlacement.kind === 'path-tile-place' ? effectivePlacement.tileIndex : null,
          autotile: effectivePlacement.kind === 'path-tile-autotile',
          flipHorizontal: effectivePlacement.kind === 'path-tile-place' ? this.mapObjectPlacementTransform.flipHorizontal : undefined,
          flipVertical: effectivePlacement.kind === 'path-tile-place' ? this.mapObjectPlacementTransform.flipVertical : undefined,
          rotationSteps: effectivePlacement.kind === 'path-tile-place' ? this.mapObjectPlacementTransform.rotationSteps : undefined,
          x,
          y,
        });
        return;
      }
      if (effectivePlacement.kind === 'tile-biome-region') {
        const isPressed = ((detail.buttons ?? 0) & 0b01) !== 0;
        const nextTile = { x, y };
        if (!isPressed) {
          return;
        }
        if (!this.biomeRegionDrag || this.biomeRegionDrag.biome !== effectivePlacement.biome) {
          this.biomeRegionDrag = {
            biome: effectivePlacement.biome,
            start: nextTile,
            current: nextTile,
          };
        } else {
          this.biomeRegionDrag = {
            ...this.biomeRegionDrag,
            current: nextTile,
          };
        }
        this.emitBiomeRegionPlacementPreviewChanged();
        this.renderer.requestRender();
        return;
      }
      if (effectivePlacement.kind === 'spawn-zone-place') {
        const isPressed = ((detail.buttons ?? 0) & 0b01) !== 0;
        const nextTile = { x, y };
        if (!isPressed) {
          return;
        }
        if (!this.spawnZoneDrag) {
          this.spawnZoneDrag = {
            tool: effectivePlacement,
            start: nextTile,
            current: nextTile,
          };
        } else {
          this.spawnZoneDrag = {
            ...this.spawnZoneDrag,
            current: nextTile,
          };
        }
        this.emitSpawnZonePlacementPreviewChanged();
        this.renderer.requestRender();
        return;
      }
      this.events.emit('admin:mapTileAttempt', {
        layer:
          effectivePlacement.kind === 'tile-terrain' || effectivePlacement.kind === 'tile-terrain-erase'
            ? 'terrain'
            : 'biome',
        value:
          effectivePlacement.kind === 'tile-terrain'
            ? effectivePlacement.terrain
            : effectivePlacement.kind === 'tile-terrain-erase'
              ? '__erase__'
              : effectivePlacement.kind === 'tile-biome'
                ? effectivePlacement.biome
                : '__erase__',
        x,
        y
      });
      return;
    }

    if (detail.shiftKey) {
      return;
    }

    if (detail.button === 2) {
      const reference = this.resolveReference();
      const target = detail.tilePosition ?? detail.tile;

      // Ignore if clicked tile is current tile
      if (reference.x === target.x && reference.y === target.y) {
        return;
      }

      const angle = calculateTargetAngleFromTileCenters(this.grid, reference, target);
      const map = this.worldSurface.getCurrentMap();
      const direction = map.gridType === 'square'
        ? angle
        : this.grid.snapFacing(angle);
      this.emitTurnIntent(direction);
      return;
    }

    if (((detail.buttons ?? 0) & 0b10) !== 0) {
      return;
    }

    const moveTarget = detail.tilePosition ?? detail.tile;
    if (!this.isTileSelectableForMovement(moveTarget)) {
      return;
    }
    this.emitMoveIntent(moveTarget);
  };

  private isTileSelectableForMovement(tile: TilePosition | null | undefined): boolean {
    return this.worldSurface.isSelectableMovementTile(tile);
  }

  private isTileInCurrentMapBounds(tile: TilePosition | null | undefined): boolean {
    return this.worldSurface.isTileInCurrentMapBounds(tile);
  }

  private isPathTilePlacement(placement: PlacementConfig): boolean {
    return placement.kind === 'path-tile-autotile'
      || placement.kind === 'path-tile-place'
      || placement.kind === 'path-tile-erase';
  }

  private isObjectBrushPlacement(placement: PlacementConfig): boolean {
    return placement.kind === 'map-reactive-object-place'
      || placement.kind === 'map-reactive-object-remove'
      || placement.kind === 'map-visual-object-place'
      || placement.kind === 'map-visual-object-remove';
  }

  private isAllowedObjectBrushPointerState(detail: TileSelectedEvent['detail']): boolean {
    const buttons = detail.buttons ?? 0;
    return buttons === 0 || (buttons & 0b01) !== 0;
  }

  private recordObjectBrushPlacement(detail: TileSelectedEvent['detail']): void {
    if (((detail.buttons ?? 0) & 0b01) !== 0) {
      this.placedObjectDuringPointerDrag = true;
    }
  }

  private shouldSuppressObjectPlacementClick(
    placement: PlacementConfig,
    detail: TileSelectedEvent['detail'],
  ): boolean {
    if (!this.isObjectBrushPlacement(placement)) {
      return false;
    }
    const isPlainClick = (detail.buttons ?? 0) === 0 && (detail.button ?? 0) === 0;
    if (!isPlainClick) {
      return false;
    }
    if (Date.now() > this.suppressNextObjectPlacementClickUntil) {
      this.suppressNextObjectPlacementClickUntil = 0;
      return false;
    }
    this.suppressNextObjectPlacementClickUntil = 0;
    return true;
  }

  private handleDebugPathTileSelection(detail: TileSelectedEvent['detail']): boolean {
    if (detail.button === 1) {
      const tile = detail.tilePosition ?? detail.tile;
      if (!tile) {
        return false;
      }
      const target = this.resolveHexAutotileDebugSelection(tile.x, tile.y);
      if (!target) {
        return false;
      }
      const recipe = toggleHexPathTileRecipeHorizontalFlip(target.mask);
      if (!recipe) {
        return false;
      }
      const line = `[path-debug] autotile atlas:${target.atlasId} mask:${target.mask} archetype:${recipe.archetype} rotation:${recipe.rotationSextants} flipH:${recipe.flipHorizontal ? 1 : 0} x:${target.x} y:${target.y}`;
      rememberPathDebugLine(line);
      console.info(line);
      this.renderer.requestRender();
      return true;
    }
    return false;
  }

  private handleDebugPathTileWheel = (event: WheelEvent): void => {
    if (this.handleVisualObjectSortOrderWheel(event)) {
      return;
    }
    const tile = this.resolveTileFromPointerEvent(event);
    if (tile) {
      const target = this.resolveHexAutotileDebugSelection(tile.x, tile.y);
      if (target) {
        event.preventDefault();
        const recipe = rotateHexPathTileRecipe(target.mask, event.deltaY < 0 ? 1 : -1);
        if (!recipe) {
          return;
        }
        const line = `[path-debug] autotile atlas:${target.atlasId} mask:${target.mask} archetype:${recipe.archetype} rotation:${recipe.rotationSextants} flipH:${recipe.flipHorizontal ? 1 : 0} x:${target.x} y:${target.y}`;
        rememberPathDebugLine(line);
        console.info(line);
        this.renderer.requestRender();
        return;
      }
    }
    if (this.interactionMode !== 'placement' || this.placementConfig?.kind !== 'path-tile-place') {
      return;
    }
    event.preventDefault();
    this.mapObjectPlacementTransform = {
      ...this.mapObjectPlacementTransform,
      rotationSteps: (this.mapObjectPlacementTransform.rotationSteps + (event.deltaY < 0 ? 1 : 11)) % 12,
    };
    console.info(
      `[path-debug] transform atlas:${this.placementConfig.atlasId} tile:${this.placementConfig.tileIndex} rotation:${this.mapObjectPlacementTransform.rotationSteps} flipH:${this.mapObjectPlacementTransform.flipHorizontal ? 1 : 0} flipV:${this.mapObjectPlacementTransform.flipVertical ? 1 : 0}`,
    );
    this.emitMapObjectPlacementPreviewChanged();
    this.renderer.requestRender();
  };

  private handleVisualObjectSortOrderWheel(event: WheelEvent): boolean {
    if (
      this.interactionMode !== 'placement'
      || (
        this.placementConfig?.kind !== 'map-visual-object-place'
        && this.placementConfig?.kind !== 'map-visual-object-remove'
      )
    ) {
      return false;
    }
    const assetId = this.placementConfig.assetId?.trim();
    if (!assetId) {
      return false;
    }
    const tile = this.resolveTileFromPointerEvent(event);
    if (!tile || !this.isTileInCurrentMapBounds(tile)) {
      return false;
    }
    const canvas = this.view;
    const rect = canvas instanceof HTMLCanvasElement ? canvas.getBoundingClientRect() : null;
    event.preventDefault();
    const delta = event.deltaY < 0 ? 1 : -1;
    this.adjustSelectedVisualObjectSortOrder(delta);
    this.events.emit<VisualObjectSortOrderAttemptEvent>('admin:visualObjectSortOrderAttempt', {
      assetId,
      x: tile.x,
      y: tile.y,
      delta,
      screenX: rect ? event.clientX - rect.left : undefined,
      screenY: rect ? event.clientY - rect.top : undefined,
    });
    return true;
  }

  private adjustSelectedVisualObjectSortOrder(delta: number): void {
    if (this.placementConfig?.kind !== 'map-visual-object-place') {
      return;
    }
    const current = Number.isFinite(this.placementConfig.sortOrder)
      ? Math.trunc(Number(this.placementConfig.sortOrder))
      : 0;
    this.placementConfig = {
      ...this.placementConfig,
      sortOrder: current + delta,
    };
    this.lastPlacementKey = null;
    this.events.emit(ADMIN_TOOL_SELECTED_EXTERNALLY_EVENT, this.placementConfig);
    this.emitMapObjectPlacementPreviewChanged();
    this.renderer.requestRender();
  }

  private handleDirectionClick = (event: Event): void => {
    const button = event.currentTarget as HTMLButtonElement | undefined;
    if (!button) {
      return;
    }
    const directionKey = button.dataset.direction;
    if (!directionKey) {
      return;
    }

    const delta = buttonDirectionMap[directionKey];
    if (!delta) {
      return;
    }

    const reference = this.resolveReference();
    this.emitMoveIntent({ x: reference.x + delta.x, y: reference.y + delta.y });
  };

  private resolveReference(): TilePosition {
    return this.getReferencePosition();
  }

  private emitMoveIntent(position: TilePosition): void {
    this.events.emit(INPUT_INTENT_EVENT, { type: 'moveToTile', position });
  }

  public requestClearQueue(): void {
    this.events.emit(INPUT_CLEAR_EVENT);
  }

  private readonly resetPlacementDragState = (event?: Event): void => {
    this.lastPlacementKey = null;
    if (event?.type === 'pointerup' && this.placedObjectDuringPointerDrag) {
      this.suppressNextObjectPlacementClickUntil = Date.now() + 250;
    }
    this.placedObjectDuringPointerDrag = false;
    this.commitBiomeRegionDrag();
    this.commitSpawnZoneDrag();
  };

  private handlePlacementHotkey(key: string, event: KeyboardEvent): boolean {
    if (
      (
        this.placementConfig?.kind !== 'map-reactive-object-place'
        && this.placementConfig?.kind !== 'map-visual-object-place'
        && this.placementConfig?.kind !== 'path-tile-place'
        && this.placementConfig?.kind !== 'path-tile-autotile'
      )
      || event.repeat
    ) {
      return false;
    }

    const canNudgeSprite = this.placementConfig?.kind === 'map-reactive-object-place' || this.placementConfig?.kind === 'map-visual-object-place';
    if (canNudgeSprite && event.shiftKey && key === 'ArrowLeft') {
      this.mapObjectPlacementTransform = {
        ...this.mapObjectPlacementTransform,
        offsetX: Math.max(-1, this.mapObjectPlacementTransform.offsetX - MAP_OBJECT_OFFSET_NUDGE_STEP),
      };
    } else if (canNudgeSprite && event.shiftKey && key === 'ArrowRight') {
      this.mapObjectPlacementTransform = {
        ...this.mapObjectPlacementTransform,
        offsetX: Math.min(1, this.mapObjectPlacementTransform.offsetX + MAP_OBJECT_OFFSET_NUDGE_STEP),
      };
    } else if (canNudgeSprite && event.shiftKey && key === 'ArrowUp') {
      this.mapObjectPlacementTransform = {
        ...this.mapObjectPlacementTransform,
        offsetY: Math.max(-1, this.mapObjectPlacementTransform.offsetY - MAP_OBJECT_OFFSET_NUDGE_STEP),
      };
    } else if (canNudgeSprite && event.shiftKey && key === 'ArrowDown') {
      this.mapObjectPlacementTransform = {
        ...this.mapObjectPlacementTransform,
        offsetY: Math.min(1, this.mapObjectPlacementTransform.offsetY + MAP_OBJECT_OFFSET_NUDGE_STEP),
      };
    } else if (key === 'Insert') {
      if (appendLastPathDebugLineToTempLog()) {
        event.preventDefault();
        return true;
      }
      this.mapObjectPlacementTransform = {
        ...this.mapObjectPlacementTransform,
        rotationSteps: (this.mapObjectPlacementTransform.rotationSteps + 11) % 12,
      };
    } else if (key === 'Home') {
      if (this.grid.directions === 6 && this.placementConfig?.kind === 'path-tile-autotile') {
        this.events.emit<DebugExerciseHexPathAtlasEvent>('admin:debugExerciseHexPathAtlas', {
          atlasId: this.placementConfig.atlasId,
        });
        event.preventDefault();
        return true;
      }
      this.mapObjectPlacementTransform = {
        ...this.mapObjectPlacementTransform,
        flipVertical: !this.mapObjectPlacementTransform.flipVertical,
      };
    } else if (key === 'Delete') {
      this.mapObjectPlacementTransform = {
        ...this.mapObjectPlacementTransform,
        offsetX: 0,
        offsetY: 0,
        flipHorizontal: false,
        flipVertical: false,
        rotationSteps: 0,
      };
    } else if (key === 'End') {
      this.mapObjectPlacementTransform = {
        ...this.mapObjectPlacementTransform,
        flipHorizontal: !this.mapObjectPlacementTransform.flipHorizontal,
      };
    } else if (key === 'PageUp') {
      this.mapObjectPlacementTransform = {
        ...this.mapObjectPlacementTransform,
        rotationSteps: (this.mapObjectPlacementTransform.rotationSteps + 1) % 12,
      };
    } else {
      return false;
    }

    event.preventDefault();
    this.emitMapObjectPlacementPreviewChanged();
    this.renderer.requestRender();
    return true;
  }

  private getMapObjectPlacementTransform(): MapObjectPlacementTransform {
    return { ...this.mapObjectPlacementTransform };
  }

  private getTransformForDraggedPlacement(
    draggedPlacement: MapObjectPlacementDragDetail | null,
  ): MapObjectPlacementTransform {
    if (!draggedPlacement) {
      return this.getMapObjectPlacementTransform();
    }
    return {
      offsetX: Number.isFinite(draggedPlacement.offsetX) ? Number(draggedPlacement.offsetX) : 0,
      offsetY: Number.isFinite(draggedPlacement.offsetY) ? Number(draggedPlacement.offsetY) : 0,
      stretchX: Number.isFinite(draggedPlacement.stretchX) && Number(draggedPlacement.stretchX) > 0
        ? Number(draggedPlacement.stretchX)
        : 1,
      stretchY: Number.isFinite(draggedPlacement.stretchY) && Number(draggedPlacement.stretchY) > 0
        ? Number(draggedPlacement.stretchY)
        : 1,
      flipHorizontal: draggedPlacement.flipHorizontal === true,
      flipVertical: draggedPlacement.flipVertical === true,
      rotationSteps: Number.isFinite(draggedPlacement.rotationSteps)
        ? ((Number(draggedPlacement.rotationSteps) % 12) + 12) % 12
        : 0,
    };
  }

  private resolveHexAutotileDebugSelection(
    x: number,
    y: number,
  ): { atlasId: PathTileAtlasId; mask: number; x: number; y: number } | null {
    const map = this.worldSurface.getCurrentMap();
    if (map.gridType !== 'hex') {
      return null;
    }
    const layers = map.pathLayers ?? [];
    for (let index = layers.length - 1; index >= 0; index -= 1) {
      const layer = layers[index];
      if (x < 0 || y < 0 || x >= layer.width || y >= layer.height) {
        continue;
      }
      const cell = layer.data[(y * layer.width) + x];
      if (!cell || cell.mode !== 'autotile') {
        continue;
      }
      const recommendation = recommendPathTileAt(map, layer.atlasId as PathTileAtlasId, x, y);
      if (!recommendation) {
        continue;
      }
      return {
        atlasId: layer.atlasId as PathTileAtlasId,
        mask: recommendation.tileIndex,
        x,
        y,
      };
    }
    return null;
  }

  private resolveTileFromPointerEvent(event: MouseEvent | WheelEvent): TilePosition | null {
    const canvas = this.view;
    if (!(canvas instanceof HTMLCanvasElement)) {
      return null;
    }
    const rect = canvas.getBoundingClientRect();
    return this.renderer.screenToTile(event.clientX - rect.left, event.clientY - rect.top);
  }

  private emitMapObjectPlacementPreviewChanged(detail?: MapObjectPlacementPreviewDetail): void {
    const nextDetail = detail ?? (
      this.interactionMode === 'placement' && (this.placementConfig?.kind === 'map-reactive-object-place' || this.placementConfig?.kind === 'map-visual-object-place')
        ? {
          active: true,
          assetId: this.placementConfig.assetId,
          previewMode: 'tile-anchor',
          tileX: Number.NaN,
          tileY: Number.NaN,
          offsetX: this.mapObjectPlacementTransform.offsetX,
          offsetY: this.mapObjectPlacementTransform.offsetY,
          sortOrder: this.placementConfig.sortOrder ?? 0,
          ...this.getMapObjectPlacementTransform(),
        }
        : {
          active: false,
          assetId: null,
          previewMode: 'tile-anchor',
          sortOrder: 0,
          ...this.getMapObjectPlacementTransform(),
        }
    );

    this.renderer.dispatchEvent(new CustomEvent('mapObjectPlacementPreviewChanged', { detail: nextDetail }));
    this.emitPathTilePlacementPreviewChanged();
    this.emitBiomeRegionPlacementPreviewChanged();
  }

  private emitPathTilePlacementPreviewChanged(): void {
    const detail: PathTilePlacementPreviewDetail =
      this.interactionMode === 'placement' && this.placementConfig?.kind === 'path-tile-place'
        ? {
          active: true,
          atlasId: this.placementConfig.atlasId,
          tileIndex: this.placementConfig.tileIndex,
          autotile: false,
          ...this.getMapObjectPlacementTransform(),
        }
        : this.interactionMode === 'placement' && this.placementConfig?.kind === 'path-tile-autotile'
          ? {
            active: true,
            atlasId: this.placementConfig.atlasId,
            tileIndex: 0,
            autotile: true,
            ...this.getMapObjectPlacementTransform(),
          }
          : {
            active: false,
            atlasId: null,
            tileIndex: null,
            autotile: false,
          };
    this.renderer.dispatchEvent(new CustomEvent('pathTilePlacementPreviewChanged', { detail }));
  }

  private emitBiomeRegionPlacementPreviewChanged(): void {
    const detail: BiomeRegionPlacementPreviewDetail =
      this.interactionMode === 'placement' && this.biomeRegionDrag
        ? {
          active: true,
          biome: this.biomeRegionDrag.biome,
          startX: this.biomeRegionDrag.start.x,
          startY: this.biomeRegionDrag.start.y,
          endX: this.biomeRegionDrag.current.x,
          endY: this.biomeRegionDrag.current.y,
        }
        : {
          active: false,
          biome: null,
        };
    this.renderer.dispatchEvent(new CustomEvent('biomeRegionPlacementPreviewChanged', { detail }));
  }

  private emitSpawnZonePlacementPreviewChanged(): void {
    const detail: SpawnZonePlacementPreviewDetail =
      this.interactionMode === 'placement' && this.spawnZoneDrag
        ? {
          active: true,
          startX: this.spawnZoneDrag.start.x,
          startY: this.spawnZoneDrag.start.y,
          endX: this.spawnZoneDrag.current.x,
          endY: this.spawnZoneDrag.current.y,
        }
        : {
          active: false,
        };
    this.renderer.dispatchEvent(new CustomEvent('spawnZonePlacementPreviewChanged', { detail }));
  }

  private commitBiomeRegionDrag(): void {
    if (!this.biomeRegionDrag) {
      this.emitBiomeRegionPlacementPreviewChanged();
      return;
    }
    const { biome, start, current } = this.biomeRegionDrag;
    this.biomeRegionDrag = null;
    this.emitBiomeRegionPlacementPreviewChanged();
    this.renderer.requestRender();
    this.events.emit<MapBiomeRegionAttemptEvent>('admin:mapBiomeRegionAttempt', {
      biome,
      startX: start.x,
      startY: start.y,
      endX: current.x,
      endY: current.y,
    });
  }

  private commitSpawnZoneDrag(): void {
    if (!this.spawnZoneDrag) {
      this.emitSpawnZonePlacementPreviewChanged();
      return;
    }
    const { tool, start, current } = this.spawnZoneDrag;
    this.spawnZoneDrag = null;
    this.emitSpawnZonePlacementPreviewChanged();
    this.renderer.requestRender();
    this.events.emit<MapSpawnZoneBoundsSelectedEvent>('admin:spawnZoneBoundsSelected', {
      zoneName: tool.zoneName,
      startX: start.x,
      startY: start.y,
      endX: current.x,
      endY: current.y,
    });
  }

  private handleMapObjectPlacementScaleChanged = (): void => {
    this.mapObjectPlacementTransform = {
      ...this.mapObjectPlacementTransform,
      stretchX: getMapObjectPlacementUniformStretch(),
      stretchY: getMapObjectPlacementUniformStretch(),
    };
    this.emitMapObjectPlacementPreviewChanged();
    this.renderer.requestRender();
  };

  private handleWindowDragEnd = (): void => {
    if (!this.draggedMapObjectAssetId) {
      return;
    }
    this.draggedMapObjectPlacement = null;
    this.draggedMapObjectAssetId = null;
    this.emitMapObjectPlacementPreviewChanged();
    this.renderer.requestRender();
  };

  private handleMapObjectDragStarted = (event: Event): void => {
    const detail = (event as CustomEvent<{
      assetId?: string | null;
      objectKind?: string | null;
      metadataJson?: string | null;
    }>).detail;
    const placement = normalizeDraggedMapObjectPlacementDetail(detail);
    if (!placement) {
      return;
    }
    this.draggedMapObjectPlacement = placement;
    this.draggedMapObjectAssetId = placement.assetId;
  };

  private handleMapObjectDragEnded = (): void => {
    this.draggedMapObjectPlacement = null;
    this.draggedMapObjectAssetId = null;
    this.emitMapObjectPlacementPreviewChanged();
    this.renderer.requestRender();
  };

  private getDraggedMapObjectPlacement(dataTransfer?: DataTransfer | null): MapObjectPlacementDragDetail | null {
    const fromDataTransfer = parseDraggedMapObjectPlacementDataTransfer(dataTransfer);
    if (fromDataTransfer) {
      return fromDataTransfer;
    }
    return this.draggedMapObjectPlacement;
  }

  private resolvePlacementForTileSelection(detail: TileSelectedEvent['detail']): PlacementConfig | null {
    if (!this.placementConfig) {
      return null;
    }
    const isRightButton = detail.button === 2 || ((detail.buttons ?? 0) & 0b10) !== 0;
    if (!isRightButton) {
      return this.placementConfig;
    }
    switch (this.placementConfig.kind) {
      case 'tile-terrain':
      case 'tile-terrain-erase':
        return { kind: 'tile-terrain-erase' };
      case 'tile-biome':
      case 'tile-biome-erase':
      case 'tile-biome-region':
        return { kind: 'tile-biome-erase' };
      case 'path-tile-autotile':
      case 'path-tile-place':
      case 'path-tile-erase':
        return { kind: 'path-tile-erase', atlasId: this.placementConfig.atlasId };
      case 'map-reactive-object-place':
        return {
          kind: 'map-reactive-object-remove',
          objectKind: this.placementConfig.objectKind,
          assetId: this.placementConfig.assetId,
        };
      case 'map-reactive-object-remove':
        return { kind: 'map-reactive-object-remove' };
      case 'map-visual-object-place':
        return {
          kind: 'map-visual-object-remove',
          assetId: this.placementConfig.assetId,
        };
      case 'map-visual-object-remove':
        return { kind: 'map-visual-object-remove' };
      case 'portal-place':
      case 'portal-remove':
        return { kind: 'portal-remove' };
      case 'spawn-zone-place':
        return null;
    }
  }
}

function parseDraggedMapObjectPlacementDataTransfer(dataTransfer?: DataTransfer | null): MapObjectPlacementDragDetail | null {
  const raw = dataTransfer?.getData(MAP_OBJECT_DRAG_CONFIG_MIME)?.trim() ?? '';
  if (!raw) {
    return null;
  }
  try {
    return normalizeDraggedMapObjectPlacementDetail(JSON.parse(raw));
  } catch {
    return null;
  }
}

function normalizeDraggedMapObjectPlacementDetail(detail: {
  objectId?: string | null;
  assetId?: string | null;
  objectKind?: string | null;
  metadataJson?: string | null;
  isHidden?: boolean | null;
    offsetX?: number | null;
    offsetY?: number | null;
    stretchX?: number | null;
    stretchY?: number | null;
    flipHorizontal?: boolean | null;
    flipVertical?: boolean | null;
    rotationSteps?: number | null;
    sortOrder?: number | null;
} | null | undefined): MapObjectPlacementDragDetail | null {
  const objectId = detail?.objectId?.trim();
  const assetId = detail?.assetId?.trim();
  const objectKind = detail?.objectKind?.trim();
  if (!objectId || !assetId || !objectKind) {
    return null;
  }
  return {
    kind: 'map-reactive-object-place',
    objectId,
    assetId,
    objectKind,
    metadataJson: typeof detail?.metadataJson === 'string' ? detail.metadataJson : '{}',
    isHidden: detail?.isHidden === true,
    offsetX: Number.isFinite(detail?.offsetX) ? Number(detail?.offsetX) : 0,
    offsetY: Number.isFinite(detail?.offsetY) ? Number(detail?.offsetY) : 0,
    stretchX: Number.isFinite(detail?.stretchX) && Number(detail?.stretchX) > 0 ? Number(detail?.stretchX) : 1,
    stretchY: Number.isFinite(detail?.stretchY) && Number(detail?.stretchY) > 0 ? Number(detail?.stretchY) : 1,
    flipHorizontal: detail?.flipHorizontal === true,
    flipVertical: detail?.flipVertical === true,
    rotationSteps: Number.isFinite(detail?.rotationSteps) ? ((Number(detail?.rotationSteps) % 12) + 12) % 12 : 0,
    sortOrder: Number.isFinite(detail?.sortOrder) ? Math.trunc(Number(detail?.sortOrder)) : 0,
  };
}
