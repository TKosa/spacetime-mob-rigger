import type { BiomeType } from '../../model/gamestate/types';
import type { PathTileAtlasId } from '../../terrain/pathTileRegistry';
import type {
  AdminEventListenerAuditRecord,
  AdminEventListenerRecord,
  AdminMapSummary,
  AdminMapGroupRecord,
  AdminSpawnRuleBindingRecord,
  AdminSpawnRuleRecord,
  AdminSpawnZoneRecord,
  MobCatalogEntry,
  PlayerSnapshot,
} from '../../spacetime/SpaceTimeClient';
import type { SpawnRuleCreateInput, SpawnRuleUpsertInput, SpawnZoneCreateInput, SpawnZoneUpsertInput } from '../../spacetime/modules/AdminModule';
import type { EventHub } from '../../events/EventHub';

import type { PlayerLookupHandler, PlayerLookupResult } from '../../app/admin/types';
export type { PlayerLookupHandler, PlayerLookupResult };

export type AdminTerrainBrush = 'walkable' | 'not_walkable' | 'path';
export type AdminBiomeBrush = BiomeType;
export type AdminGridShape = 'hex' | 'square' | 'triangle';
export type AdminTab = 'map-editor' | 'spawning' | 'console';
export type AdminTileEditorTab = 'collision' | 'terrain' | 'paths' | 'objects' | 'portals';
export type AdminSpawningSubTab = 'zones' | 'rules' | 'groups';
export type AdminSpawnKind = 'mob' | 'object' | 'item';
export type AdminSpawnZoneCreateType = 'map' | 'rect';
export type AdminSpawnZoneUpsertInput = SpawnZoneUpsertInput;
export type AdminSpawnRuleUpsertInput = SpawnRuleUpsertInput;
export type AdminSpawnZoneCreateInput = SpawnZoneCreateInput;
export type AdminSpawnRuleCreateInput = SpawnRuleCreateInput;

export type AdminToolSelection =
  | { kind: 'tile-terrain'; terrain: AdminTerrainBrush }
  | { kind: 'tile-terrain-erase' }
  | { kind: 'tile-biome'; biome: AdminBiomeBrush }
  | { kind: 'tile-biome-region'; biome: AdminBiomeBrush }
  | { kind: 'tile-biome-erase' }
  | { kind: 'path-tile-autotile'; atlasId: PathTileAtlasId }
  | {
    kind: 'path-tile-place';
    atlasId: PathTileAtlasId;
    tileIndex: number;
    flipHorizontal?: boolean;
    flipVertical?: boolean;
    rotationSteps?: number;
  }
  | { kind: 'path-tile-erase'; atlasId: PathTileAtlasId }
  | {
    kind: 'map-reactive-object-place';
    objectId: string;
    objectKind: string;
    assetId: string;
    metadataJson: string;
    sortOrder?: number;
    offsetX?: number;
    offsetY?: number;
    stretchX?: number;
    stretchY?: number;
    flipHorizontal?: boolean;
    flipVertical?: boolean;
    rotationSteps?: number;
    isHidden?: boolean;
    appearance?: string;
    hiddenAppearance?: string | null;
  }
  | { kind: 'map-reactive-object-remove' }
  | {
    kind: 'map-visual-object-place';
    assetId: string;
    sortOrder?: number;
    offsetX?: number;
    offsetY?: number;
    stretchX?: number;
    stretchY?: number;
    flipHorizontal?: boolean;
    flipVertical?: boolean;
    rotationSteps?: number;
    layer?: string;
  }
  | { kind: 'map-visual-object-remove'; assetId?: string }
  | { kind: 'portal-place'; destMapId: string; destX: number; destY: number; autoPortal?: boolean; hidden?: boolean }
  | { kind: 'portal-remove'; autoPortal?: boolean }
  | {
    kind: 'spawn-zone-place';
    action: 'select-bounds';
    zoneName: string;
  };

export const ADMIN_TOOL_SELECTED_EXTERNALLY_EVENT = 'admin:toolSelectedExternally';

export interface AdminWindowHandle {
  show(): void;
  hide(): void;
  isOpen(): boolean;
  openTab(tab: AdminTab): void;
  isOpenOnTab(tab: AdminTab): boolean;
  refresh(): void;
  destroy(): void;
}

export interface AdminWindowOptions {
  player: PlayerSnapshot;
  getIsSuperAdmin: () => boolean;
  onToolSelect: (selection: AdminToolSelection | null) => void;
  eventHub?: EventHub;
  onWipeAndReloadMaps: () => Promise<void>;
  onUploadMapJson: () => Promise<boolean>;
  onSaveFrontendMapAsset: () => Promise<string>;
  onSetMapDefaultBiome: (input: { mapId: string; biome: AdminBiomeBrush }) => Promise<void>;
  loadSpawnZones: () => Promise<AdminSpawnZoneRecord[]>;
  loadSpawnRules: () => Promise<AdminSpawnRuleRecord[]>;
  loadSpawnRuleBindings: () => Promise<AdminSpawnRuleBindingRecord[]>;
  loadMapGroups: () => Promise<AdminMapGroupRecord[]>;
  loadMobCatalog: () => Promise<MobCatalogEntry[]>;
  createSpawnZone: (input: AdminSpawnZoneUpsertInput) => Promise<void>;
  createNamedSpawnZone: (input: AdminSpawnZoneCreateInput) => Promise<void>;
  updateSpawnZone: (input: AdminSpawnZoneUpsertInput) => Promise<void>;
  deleteSpawnZone: (zoneId: string) => Promise<void>;
  createSpawnRule: (input: AdminSpawnRuleUpsertInput) => Promise<void>;
  createNamedSpawnRule: (input: AdminSpawnRuleCreateInput) => Promise<void>;
  updateSpawnRule: (input: AdminSpawnRuleUpsertInput) => Promise<void>;
  deleteSpawnRule: (ruleId: string) => Promise<void>;
  createSpawnRuleBinding: (input: { ruleId: string; zoneId: string }) => Promise<void>;
  deleteSpawnRuleBinding: (bindingId: string) => Promise<void>;
  createMapGroup: (groupId: string, name: string) => Promise<void>;
  deleteMapGroup: (groupId: string) => Promise<void>;
  addMapToGroup: (groupId: string, mapId: string) => Promise<void>;
  removeMapFromGroup: (groupId: string, mapId: string) => Promise<void>;
  exportMapGroupsJson: () => Promise<void>;
  loadMapCatalog: () => Promise<AdminMapSummary[]>;
  createMap: (input: { mapId: string; name: string; width: number; height: number; gridType: AdminGridShape }) => Promise<void>;
  deleteMap: (mapId: string) => Promise<void>;
  setMapPvpEnabled: (input: { mapId: string; pvpEnabled: boolean }) => Promise<void>;
  moveToMap: (input: { mapId: string; mapX: number; mapY: number; rotation: number }) => Promise<void>;
  getCurrentMapId: () => string;
  getCurrentMapGridShape: () => AdminGridShape;
  getCurrentMapSize: () => { width: number; height: number };
  scanPlayersOnMap: PlayerLookupHandler;
  disconnectPlayerSession: PlayerLookupHandler;
  bringPlayerHere: PlayerLookupHandler;
  loadEventListeners: () => Promise<AdminEventListenerRecord[]>;
  loadEventListenerAudit: () => Promise<AdminEventListenerAuditRecord[]>;
  cleanupEventListeners: () => Promise<void>;
  rebuildObjectEventListeners: () => Promise<void>;
  setEventListenerEnabled: (listenerId: string, enabled: boolean) => Promise<void>;
}

export type { AdminEventListenerAuditRecord, AdminEventListenerRecord };
