import type { SkillData } from '../../spacetime/modules/SkillModule';
import type { ActiveZoneData } from '../../spacetime/modules/SkillModule';
import type { AdminSpawnZoneRecord } from '../../spacetime/types';
import type { StatusEffectSnapshot } from '../../spacetime/types';

export type TerrainType = 'floor' | 'wall' | 'portal' | 'path';
export type BiomeType =
  | 'default'
  | 'grass'
  | 'sand'
  | 'water'
  | 'dirt'
  | 'grassy_dirt'
  | 'meadow_dirt'
  | 'soft_grass'
  | 'brick'
  | 'brick2'
  | 'cobblestone_path'
  | 'realistic_grass'
  | 'realistic_grass2'
  | 'realistic_floor'
  | 'realistic_water'
  | 'realistic_dirt'
  | 'autumn_grass'
  | 'mossy_stone'
  | 'volcanic_ash'
  | 'stormy_water'
  | (string & {});

export interface TileData {
  readonly x: number;
  readonly y: number;
  readonly terrain: TerrainType;
  readonly walkable: boolean;
  readonly biome?: BiomeType;
  readonly pathValue?: number;
}

export interface PortalData {
  readonly x: number;
  readonly y: number;
  readonly destMapId: string;
  readonly destX: number;
  readonly destY: number;
  readonly destMapKind?: string;
  readonly hidden?: boolean;
}

export type MapSceneRole = 'current' | 'adjacent';
export type MapSceneDirection = 'north' | 'south' | 'west' | 'east' | (string & {});

export interface PlacedMapScene {
  readonly sceneId: string;
  readonly role: MapSceneRole;
  readonly mapId: string;
  readonly instanceId: string;
  readonly portalId?: string;
  readonly sourceMapId?: string;
  readonly sourcePortalX?: number;
  readonly sourcePortalY?: number;
  readonly direction?: MapSceneDirection;
  readonly originX: number;
  readonly originY: number;
  readonly entryX: number;
  readonly entryY: number;
  readonly width: number;
  readonly height: number;
  readonly map: MapDefinition;
  readonly runtimeObjects?: readonly MapObjectPlacement[];
  readonly runtimeEntities?: readonly MapSceneRuntimeEntity[];
  readonly adminSpawnZones?: readonly AdminSpawnZoneRecord[];
  readonly activeZones?: readonly ActiveZoneData[];
}

export interface WorldWindowBounds {
  readonly minX: number;
  readonly minY: number;
  readonly maxX: number;
  readonly maxY: number;
}

export interface WorldWindowSnapshot {
  readonly scenes: PlacedMapScene[];
  readonly bounds: WorldWindowBounds | null;
}

export interface ChunkCoordinate {
  readonly chunkX: number;
  readonly chunkY: number;
}

export interface ChunkWindowTile {
  readonly worldX: number;
  readonly worldY: number;
  readonly localX: number;
  readonly localY: number;
  readonly chunkX: number;
  readonly chunkY: number;
  readonly terrain: TerrainType;
  readonly walkable: boolean;
  readonly biome?: BiomeType;
  readonly pathValue?: number;
}

export interface ChunkWindowObjectPlacement extends MapObjectPlacement {
  readonly worldX: number;
  readonly worldY: number;
  readonly localX: number;
  readonly localY: number;
  readonly chunkX: number;
  readonly chunkY: number;
}

export interface ChunkWindowRuntimeEntity extends MapSceneRuntimeEntity {
  readonly localX: number;
  readonly localY: number;
  readonly chunkX: number;
  readonly chunkY: number;
}

export interface ChunkWindowChunk {
  readonly chunkId: string;
  readonly role: MapSceneRole;
  readonly mapId: string;
  readonly instanceId: string;
  readonly chunkX: number;
  readonly chunkY: number;
  readonly originX: number;
  readonly originY: number;
  readonly width: number;
  readonly height: number;
  readonly tiles: readonly ChunkWindowTile[];
  readonly runtimeObjects: readonly ChunkWindowObjectPlacement[];
  readonly runtimeEntities: readonly ChunkWindowRuntimeEntity[];
  readonly activeZones?: readonly ActiveZoneData[];
}

export interface ChunkWindowSnapshot {
  readonly chunks: readonly ChunkWindowChunk[];
  readonly bounds: WorldWindowBounds | null;
}

export interface MapSceneRuntimeEntity {
  readonly entityId: string;
  readonly entityClass?: string;
  readonly entityType: string;
  readonly displayName?: string;
  readonly appearanceColorHex?: string;
  readonly appearanceAccessoriesJson?: string;
  readonly playerId?: string | null;
  readonly x: number;
  readonly y: number;
  readonly worldX: number;
  readonly worldY: number;
  readonly prevX?: number;
  readonly prevY?: number;
  readonly rotation?: number;
  readonly hp?: number;
  readonly maxHp?: number;
  readonly mana?: number;
  readonly maxMana?: number;
  readonly stamina?: number;
  readonly maxStamina?: number;
  readonly mobInventoryValue?: number | null;
  readonly mobInventoryItemsJson?: string | null;
  readonly isEntering?: boolean;
  readonly isExiting?: boolean;
}

export interface VisualAssetPlacement {
  readonly id: string;
  readonly assetId: string;
  readonly mapX: number;
  readonly mapY: number;
}

export interface MapObjectPlacement {
  readonly id: string;
  readonly objectType?: string;
  readonly asset?: string;
  /**
   * Appearance id from the appearance registry. Takes precedence over `asset` at render
   * time. Set for both real and hidden-placeholder rows. Renderer falls back to `asset`
   * when this is missing.
   */
  readonly appearance?: string;
  readonly x: number;
  readonly y: number;
  readonly sortOrder?: number;
  readonly offsetX?: number;
  readonly offsetY?: number;
  readonly stretchX?: number;
  readonly stretchY?: number;
  readonly flipHorizontal?: boolean;
  readonly flipVertical?: boolean;
  readonly rotationSteps?: number;
  readonly layer?: string;
  readonly isHidden?: boolean;
  readonly metadata?: unknown;
  /**
   * True when this placement comes from `current_map_hidden_objects` — i.e. the viewer
   * has never been in real view range of this object. Renderer can use this to skip
   * interactions/prompts that would out the object as something other than its
   * appearance.
   */
  readonly isHiddenProxy?: boolean;
}

export interface VisualObjectPlacement {
  readonly id: string;
  readonly assetId: string;
  readonly x: number;
  readonly y: number;
  readonly sortOrder?: number;
  readonly offsetX?: number;
  readonly offsetY?: number;
  readonly stretchX?: number;
  readonly stretchY?: number;
  readonly flipHorizontal?: boolean;
  readonly flipVertical?: boolean;
  readonly rotationSteps?: number;
  readonly layer?: string;
}

export interface AuthoredTileMapCell {
  readonly gid: number;
  readonly flipHorizontal: boolean;
  readonly flipVertical: boolean;
  readonly flipDiagonal: boolean;
}

export interface AuthoredTileMapLayer {
  readonly name: string;
  readonly width: number;
  readonly height: number;
  readonly tiles: readonly AuthoredTileMapCell[];
}

export interface AuthoredTileMapData {
  readonly tileWidth: number;
  readonly tileHeight: number;
  readonly displayTileWidth?: number;
  readonly displayTileHeight?: number;
  readonly columns?: number;
  readonly imageWidth?: number;
  readonly imageHeight?: number;
  readonly image?: HTMLImageElement | null;
  readonly directTileImages?: Readonly<Record<string, Readonly<Record<string, HTMLImageElement>>>>;
  readonly layers: readonly AuthoredTileMapLayer[];
}

export interface SpawnPoint {
  readonly x: number;
  readonly y: number;
}

export interface PathLayer {
  readonly layerId: string;
  readonly atlasId: string;
  readonly width: number;
  readonly height: number;
  readonly data: readonly (PathCell | null)[];
}

export type PathCell =
  | {
    readonly mode: 'autotile';
    readonly surfaceTerrain?: TerrainType;
  }
  | {
    readonly mode: 'fixed';
    readonly variantId: string;
    readonly surfaceTerrain?: TerrainType;
    readonly flipHorizontal?: boolean;
    readonly flipVertical?: boolean;
    readonly rotationSteps?: number;
  };

export interface PathBorderContinuation {
  readonly atlasId: string;
  readonly x: number;
  readonly y: number;
}

export type PathTileLayer = PathLayer;
export type PathTileCell = PathCell;
export type GhostPathTile = PathBorderContinuation;

export interface LegacyPathTileCellShape {
  readonly tileIndex: number;
  readonly baseTerrain?: TerrainType;
  readonly flipHorizontal?: boolean;
  readonly flipVertical?: boolean;
  readonly rotationSteps?: number;
}

export interface BiomeRegion {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  readonly biome: BiomeType;
}

export interface MapDefinition {
  readonly name?: string;
  readonly notes?: string | null;
  readonly width: number;
  readonly height: number;
  readonly mapKind?: string;
  readonly pvpEnabled?: boolean;
  readonly visibilityMode?: 'radius' | 'full_map';
  readonly requireFacingForMove?: boolean;
  readonly tiles: TileData[][];
  readonly portals: PortalData[];
  readonly objects: readonly MapObjectPlacement[];
  readonly visualObjects?: readonly VisualObjectPlacement[];
  readonly spawnPoints: Record<string, SpawnPoint>;
  readonly gridType: string;
  readonly defaultBiome?: BiomeType;
  readonly biomeRegions?: readonly BiomeRegion[];
  readonly biomeOverrides?: Readonly<Record<string, BiomeType>>;
  readonly pathLayer?: readonly number[];
  readonly pathLayers?: readonly PathLayer[];
  readonly pathBorderContinuations?: readonly PathBorderContinuation[];
  readonly authoredTileMap?: AuthoredTileMapData | null;
}

export interface TilePosition {
  readonly x: number;
  readonly y: number;
}

export interface QueueFrontState {
  readonly x: number;
  readonly y: number;
  readonly rotation: number;
}

export type QueueValidationStatus = 'pending' | 'valid' | 'invalid';

type QueuedIntentCore =
  | { type: 'moveToTile'; position: TilePosition; direction?: number }
  | { type: 'MoveToTile'; position: TilePosition; direction?: number }
  | { type: 'turn'; direction: number; position: TilePosition }
  | { type: 'useSkill'; skillId: string; position: TilePosition }
  | { type: 'useItem'; itemId: string; position: TilePosition }
  | { type: 'useItemOnTile'; itemId: string; targetPosition: TilePosition; position: TilePosition }
  | { type: 'interact'; position: TilePosition };

export type QueuedIntent = QueuedIntentCore & {
  // Client-created intents should carry an intentId so optimistic/server
  // reconciliation can match by identity instead of by shape.
  intentId?: string;
  validationStatus?: QueueValidationStatus;
  tickTarget?: number;
  resolvedTick?: number;
};

export interface RemotePlayer {
  entityId: string;
  playerId: string;
  displayName: string;
  entityType?: string;
  position: TilePosition;
  prevMapX?: number;
  prevMapY?: number;
  rotation: number;
  color?: string;
  accessoriesJson?: string;
  hp?: number;
  maxHp?: number;
  mana?: number;
  maxMana?: number;
  stamina?: number;
  maxStamina?: number;
  isEntering?: boolean;
  isExiting?: boolean;
  forceSnap?: boolean;
}

export type Npc = never;

export interface ChestInventoryRow {
  entryId: string;
  objectId: string;
  slotIndex: number;
  itemId: string;
  quantity: number;
  metadataJson: string;
}

export interface RuntimeMob {
  entityId: string;
  entityType: string;
  displayName?: string;
  color?: string;
  accessoriesJson?: string;
  mobInventoryValue?: number | null;
  mobInventoryItemsJson?: string | null;
  prevMapX?: number;
  prevMapY?: number;
  rotation?: number;
  hp?: number;
  maxHp?: number;
  mana?: number;
  maxMana?: number;
  stamina?: number;
  maxStamina?: number;
  position: TilePosition;
  isEntering?: boolean;
  isExiting?: boolean;
  forceSnap?: boolean;
}

export type StateChangeDetail =
  | { type: 'tickUpdated'; tick: number }
  | { type: 'pendingQueueUpdated'; queue: QueuedIntent[] }
  | { type: 'pendingMoveRejected'; position: TilePosition; reason: string }
  | { type: 'characterMoved'; position: TilePosition; rotation: number; tick: number; immediate?: boolean }
  | { type: 'mapTransitionComplete'; mapId: string }
  | { type: 'portalTransitionStart'; destMapId: string }
  | { type: 'portalTransitionComplete'; mapId: string; position: TilePosition }
  | { type: 'portalTransitionCancelled' }
  | { type: 'chunkWindowUpdated'; chunks: ChunkWindowChunk[] }
  | { type: 'chunkWindowBoundsUpdated'; bounds: WorldWindowBounds | null }
  | { type: 'mapObjectsUpdated'; objects: MapObjectPlacement[] }
  | { type: 'remotePlayersUpdated'; players: RemotePlayer[] }
  | { type: 'visualAssetsUpdated'; assets: VisualAssetPlacement[] }
  | { type: 'runtimeMobsUpdated'; mobs: RuntimeMob[] }
  | { type: 'chestInventoryUpdated'; rows: ChestInventoryRow[] }
  | { type: 'statusEffectsUpdated'; effects: StatusEffectSnapshot[] };

export type StateChangeEvent = CustomEvent<StateChangeDetail>;

export type KnownSkills = SkillData[];
