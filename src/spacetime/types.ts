import type { QueuedIntent } from '../model/gamestate/GameState';

// --- Intent Types ---

export interface IntentSubmission {
  readonly characterId: string;
  readonly instanceId: string;
  readonly tickTarget: number;
  readonly payload: unknown;
  readonly intentId?: string;
  readonly receivedAt?: Date;
}

export interface IntentQueueQuery {
  readonly instanceId: string;
  readonly tickTarget: number;
}

export interface IntentQueueRecord {
  readonly intentId: string;
  readonly characterId: string;
  readonly instanceId: string;
  readonly tickTarget: number;
  readonly payload: unknown;
  readonly receivedAt: Date;
}

export interface InteractionResponseRecord {
  readonly responseId: number;
  readonly kind: string;
  readonly payloadJson: string;
  readonly createdAt: Date;
}

// --- Tick Types ---

export interface TickCommitInput {
  readonly tickId: string;
  readonly instanceId: string;
  readonly sequence: number;
  readonly events: unknown[];
  readonly entitiesSnapshot: unknown;
  readonly hashChainPrev: string;
}

// --- Auth Types ---

export interface RegisterPlayerPayload {
  readonly playerId: string;
  readonly username: string;
  readonly password: string;
  readonly displayName?: string;
}

export interface LoginPayload {
  readonly username: string;
  readonly password: string;
}

// --- Player Types ---

export interface PlayerPositionUpdatePayload {
  readonly playerId: string;
  readonly currentInstanceId: string;
  readonly currentMapId: string;
  readonly mapX: number;
  readonly mapY: number;
  readonly rotation: number;
  readonly statusJson?: unknown;
}

export interface PlayerAppearanceUpdatePayload {
  readonly colorHex: string;
  readonly accessoriesJson?: string;
}

export interface TilePosition {
  readonly x: number;
  readonly y: number;
}

export interface PlayerSnapshot {
  readonly playerId: string;
  readonly accountId: string;
  readonly displayName: string;
  readonly color: string;
  readonly currentInstanceId: string;
  readonly currentMapId: string;
  readonly channelId: string;
  readonly mapX: number;
  readonly mapY: number;
  readonly prevMapX?: number;
  readonly prevMapY?: number;
  readonly worldX?: number;
  readonly worldY?: number;
  readonly prevWorldX?: number;
  readonly prevWorldY?: number;
  readonly rotation: number;
  readonly hp?: number;
  readonly maxHp?: number;
  readonly mana: number;
  readonly maxMana: number;
  readonly stamina?: number;
  readonly maxStamina?: number;
  readonly status: unknown;
  readonly updatedAt: Date;
  readonly queue: QueuedIntent[];
  readonly inventoryCapacity: number;
  readonly storageCapacity: number;
  readonly moveDistance: number;
  readonly viewRadius: number;
  readonly isOnline: boolean;
  readonly isEntering?: boolean;
  readonly isExiting?: boolean;
}

export interface ForumThreadRecord {
  readonly threadId: number;
  readonly hasNextPage?: boolean;
  readonly authorPlayerId: string;
  readonly authorDisplayName: string;
  readonly title: string;
  readonly body: string;
  readonly bodyPreview: string;
  readonly boardId: string;
  readonly tagsCsv: string;
  readonly createdAt: unknown;
  readonly updatedAt: unknown;
  readonly commentCount: number;
}

export interface ForumCommentRecord {
  readonly commentId: number;
  readonly threadId: number;
  readonly hasNextPage?: boolean;
  readonly authorPlayerId: string;
  readonly authorDisplayName: string;
  readonly body: string;
  readonly createdAt: unknown;
}

export interface AdminStatusSnapshot {
  readonly role: string;
  readonly isAdmin: boolean;
  readonly isSuperAdmin: boolean;
}

export interface AdminActionResult {
  readonly actionKey: string;
  readonly status: string;
  readonly message: string;
  readonly updatedAt: number;
}

export interface AdminMapGroupRecord {
  readonly groupId: string;
  readonly name: string;
  readonly memberMapIds: readonly string[];
  readonly updatedAt: number;
}

export interface AdminEventListenerRecord {
  readonly listenerId: string;
  readonly ownerKind: string;
  readonly ownerId: string;
  readonly handlerId: string;
  readonly eventType: string;
  readonly phase: string;
  readonly instanceId: string | null;
  readonly mapId: string | null;
  readonly x: number | null;
  readonly y: number | null;
  readonly radius: number | null;
  readonly enabled: boolean;
  readonly expiresTick: number | null;
  readonly priority: number;
  readonly metadataJson: string;
}

export interface AdminEventListenerAuditRecord {
  readonly listenerId: string;
  readonly severity: string;
  readonly issue: string;
}

export interface ObjectEditorPropertyDefinitionRecord {
  readonly key: string;
  readonly label: string;
  readonly inputKind: string;
  readonly target: string;
  readonly placeholder: string | null;
  readonly minValue: number | null;
  readonly maxValue: number | null;
  readonly stepValue: number | null;
}

export interface ObjectEditorDefinitionRecord {
  readonly objectTypeId: string;
  readonly label: string;
  readonly description: string;
  readonly defaultAssetId: string | null;
  readonly defaultMetadataJson: string;
  readonly editorPlaceable: boolean;
  readonly editorProperties: readonly ObjectEditorPropertyDefinitionRecord[];
  readonly defaultObjectAppearanceId: string | null;
  readonly defaultHiddenObjectAppearanceId: string | null;
}

export interface VisiblePlayerIdentitySnapshot {
  readonly playerId: string;
  readonly displayName: string;
  readonly guildName?: string;
}

export interface StatusEffectSnapshot {
  readonly effectId: string;
  readonly effectType: string;
  readonly sourceId: string;
  readonly targetId: string;
  readonly skillId: string;
  readonly damage: number;
  readonly expiresAtTick?: number | null;
}

export interface RuntimeEntitySnapshot {
  readonly entityId: string;
  readonly entityClass?: string;
  readonly entityType: string;
  readonly displayName?: string;
  readonly appearanceColorHex?: string;
  readonly appearanceAccessoriesJson?: string;
  readonly playerId?: string | null;
  readonly mapX?: number;
  readonly mapY?: number;
  readonly prevMapX?: number;
  readonly prevMapY?: number;
  readonly worldX?: number;
  readonly worldY?: number;
  readonly prevWorldX?: number;
  readonly prevWorldY?: number;
  readonly rotation?: number;
  readonly hp?: number;
  readonly maxHp?: number;
  readonly mana?: number;
  readonly maxMana?: number;
  readonly stamina?: number;
  readonly maxStamina?: number;
  readonly mobInventoryValue?: number | null;
  readonly mobInventoryItemsJson?: string | null;
  readonly position: TilePosition;
  readonly isEntering?: boolean;
  readonly isExiting?: boolean;
}

// --- Inventory Types ---

export interface InventorySlotRecord {
  readonly inventoryId: string;
  readonly slotIndex: number;
  readonly itemId: string;
  readonly quantity: number;
  readonly tradeable: boolean;
  readonly metadata: Record<string, unknown>;
}

export interface ItemBarSlotRecord {
  readonly barIndex: number;
  readonly inventoryId: string;
  readonly itemId: string;
  readonly quantity: number;
  readonly tradeable: boolean;
  readonly metadata: Record<string, unknown>;
}

export interface EquipmentSlotRecord {
  readonly slotName: string;
  readonly inventoryId: string;
  readonly itemId: string;
  readonly quantity: number;
  readonly tradeable: boolean;
  readonly metadata: Record<string, unknown>;
}

export interface StorageSlotRecord {
  readonly storageId: string;
  readonly slotIndex: number;
  readonly itemId: string;
  readonly quantity: number;
  readonly tradeable: boolean;
  readonly metadata: Record<string, unknown>;
}

export interface StorageSnapshot {
  readonly slots: StorageSlotRecord[];
}

export interface MapObjectRecord {
  readonly objectId: string;
  readonly objectType: string;
  readonly assetId: string;
  readonly appearance: string;
  readonly x: number;
  readonly y: number;
  readonly offsetX: number;
  readonly offsetY: number;
  readonly stretchX: number;
  readonly stretchY: number;
  readonly flipHorizontal: boolean;
  readonly flipVertical: boolean;
  readonly rotationSteps: number;
  readonly layer: string;
  readonly isHidden?: boolean;
  readonly metadataJson: string;
  readonly sortOrder: number;
}

/**
 * Minimal payload for objects that are outside the viewer's view radius but have a
 * `hidden_object_appearance_id`. Carries only visual placeholder data; no metadata, no real type.
 */
export interface HiddenMapObjectRecord {
  readonly objectId: string;
  readonly appearance: string;
  readonly x: number;
  readonly y: number;
}

export interface ChestInventoryRecord {
  readonly entryId: string;
  readonly objectId: string;
  readonly slotIndex: number;
  readonly itemId: string;
  readonly quantity: number;
  readonly metadataJson: string;
}

export interface ActorInventoryRecord {
  readonly actorId: string;
  readonly ownerKind: 'player' | 'mob' | string;
  readonly slotIndex: number;
  readonly itemId: string;
  readonly quantity: number;
  readonly metadata: Record<string, unknown>;
}

// --- Catalog Types ---

export interface CatalogSnapshot<TEntry> {
  readonly key: string;
  readonly version: string;
  readonly loadedAt: Date;
  readonly entries: readonly TEntry[];
}

export interface ItemCatalogEntry {
  readonly itemId: string;
  readonly displayName: string;
  readonly maxStack: number;
  readonly itemType: string;
  readonly inCirculation: number;
  readonly metadata: Record<string, unknown>;
}

export interface SkillCatalogEntry {
  readonly skillId: string;
  readonly displayName: string;
  readonly description: string;
  readonly cooldownTicks: number;
  readonly staminaCost: number;
  readonly range: number;
  readonly damage: number;
  readonly emoji: string;
  readonly inputsJson: string;
  readonly tags: string[];
}

export interface MobCatalogEntry {
  readonly mobTypeId: number;
  readonly entityType: string;
  readonly displayName: string;
  readonly baseHp: number;
  readonly baseMana: number;
  readonly moveDistance: number;
  readonly speed: number;
}

export interface AppearanceCatalogEntry {
  readonly entityType: string;
  readonly displayName: string;
}

// --- Subscription Types ---

export interface PlayerRosterSubscription {
  unsubscribe(): void;
}

export interface PlayerSubscriptionOptions {
  readonly onUpdate: (players: PlayerSnapshot[]) => void;
  readonly onError?: (error: Error) => void;
}

export interface GameTickSubscription {
  unsubscribe(): void;
}

export interface GameTickSubscriptionOptions {
  readonly onTickUpdate: (currentTick: number) => void;
  readonly onTickIntervalUpdate?: (intervalMs: number) => void;
  readonly onError?: (error: Error) => void;
}

// --- Map Types ---

export interface SpawnPoint {
  readonly x: number;
  readonly y: number;
}

export interface PathLayerMetadata {
  readonly values: readonly number[];
}

export interface MapObjectPlacementRecord {
  readonly id: string;
  readonly objectType?: string;
  readonly asset?: string;
  readonly appearance?: string;
  readonly x: number;
  readonly y: number;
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
  readonly sortOrder?: number;
}

export type PathCellRecord =
  | {
    readonly mode: 'autotile';
    readonly surfaceTerrain?: string;
  }
  | {
    readonly mode: 'fixed';
    readonly variantId: string;
    readonly surfaceTerrain?: string;
    readonly flipHorizontal?: boolean;
    readonly flipVertical?: boolean;
    readonly rotationSteps?: number;
  };

export interface PathLayerRecord {
  readonly layerId: string;
  readonly atlasId: string;
  readonly width: number;
  readonly height: number;
  readonly data: readonly (PathCellRecord | null)[];
}

export interface PathBorderContinuationRecord {
  readonly atlasId: string;
  readonly x: number;
  readonly y: number;
}

export interface BiomeRegionRecord {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  readonly biome: string;
}

export interface AuthoredBiomeMetadata {
  readonly defaultBiome: string;
  readonly biomeRegions: readonly BiomeRegionRecord[];
  readonly biomeOverrides: Readonly<Record<string, string>>;
}

export type MapPayload =
  | { type: 'blob'; tiles: Uint8Array; biomes: Uint8Array }
  | { type: 'procedural'; generatorKey: string };

export interface AuthoritativeMapDefinition {
  readonly mapId: string;
  readonly name: string;
  readonly notes?: string | null;
  readonly mapKind: string;
  readonly pvpEnabled: boolean;
  readonly width: number;
  readonly height: number;
  readonly payload: MapPayload;
  readonly spawnPoints: Record<string, SpawnPoint>;
  readonly rules: unknown;
  readonly objects: readonly MapObjectPlacementRecord[];
  readonly render: unknown;
  readonly biomeMetadata: AuthoredBiomeMetadata | null;
  readonly backend: unknown;
  readonly portals: MapPortalRecord[];
  readonly gridType: string;
}

export interface CurrentMapMetadata {
  readonly mapId: string;
  readonly name: string;
  readonly mapKind: string;
  readonly pvpEnabled: boolean;
  readonly rules: MapRulesMetadata;
  readonly renderSignature: string;
}

export interface CurrentMapRenderRevision {
  readonly mapId: string;
  readonly revision: number;
}

export interface MapPortalRecord {
  readonly x: number;
  readonly y: number;
  readonly destMapId: string;
  readonly destX: number;
  readonly destY: number;
  readonly destMapKind?: string;
  readonly hidden?: boolean;
}

export interface CurrentMapSceneIdentityRecord {
  readonly sceneId: string;
  readonly role: string;
  readonly portalId: string | null;
  readonly sourceMapId: string | null;
  readonly sourcePortalX: number | null;
  readonly sourcePortalY: number | null;
  readonly direction: 'north' | 'south' | 'west' | 'east' | string | null;
  readonly mapId: string;
  readonly instanceId: string;
  readonly originX: number;
  readonly originY: number;
}

export interface CurrentMapSceneRecord extends CurrentMapSceneIdentityRecord {
  readonly entryX: number;
  readonly entryY: number;
  readonly width: number;
  readonly height: number;
  readonly gridType: string;
  readonly mapKind: string;
  readonly name: string;
  readonly rules: MapRulesMetadata;
  readonly render: unknown;
  readonly biome: AuthoredBiomeMetadata | null;
  readonly spawnPoints: Record<string, SpawnPoint>;
  readonly tilesBlob: Uint8Array;
  readonly terrainBlob: Uint8Array;
}

export interface CurrentMapSceneObjectRecord extends MapObjectRecord, CurrentMapSceneIdentityRecord {
  readonly worldX: number;
  readonly worldY: number;
}

export interface CurrentMapSceneRuntimeEntityRecord extends RuntimeEntitySnapshot, CurrentMapSceneIdentityRecord {
  readonly worldX: number;
  readonly worldY: number;
}

export interface CurrentChunkWindowIdentityRecord {
  readonly mapId: string;
  readonly instanceId: string;
  readonly chunkX: number;
  readonly chunkY: number;
  readonly role?: string;
}

export interface CurrentChunkWindowCellRecord extends CurrentChunkWindowIdentityRecord {
  readonly worldX: number;
  readonly worldY: number;
  readonly localX: number;
  readonly localY: number;
  readonly walkable: boolean;
}

export interface CurrentChunkWindowTerrainRecord extends CurrentChunkWindowIdentityRecord {
  readonly worldX: number;
  readonly worldY: number;
  readonly localX: number;
  readonly localY: number;
  readonly terrain: string;
  readonly biome?: string;
  readonly pathValue?: number;
  readonly walkable?: boolean;
}

export interface CurrentChunkWindowObjectRecord extends MapObjectRecord, CurrentChunkWindowIdentityRecord {
  readonly worldX: number;
  readonly worldY: number;
  readonly localX?: number;
  readonly localY?: number;
}

export interface CurrentChunkWindowRuntimeEntityRecord extends RuntimeEntitySnapshot, CurrentChunkWindowIdentityRecord {
  readonly worldX: number;
  readonly worldY: number;
  readonly localX?: number;
  readonly localY?: number;
}

export interface AdminMapSummary {
  readonly mapId: string;
  readonly name: string;
  readonly mapKind: string;
  readonly gridType: string;
  readonly width: number;
  readonly height: number;
  readonly pvpEnabled: boolean;
}

export interface AdminSpawnZoneRecord {
  readonly zoneId: string;
  readonly name: string;
  readonly mapId: string;
  readonly minX: number;
  readonly minY: number;
  readonly maxX: number;
  readonly maxY: number;
  readonly spawnMinX: number | null;
  readonly spawnMinY: number | null;
  readonly spawnMaxX: number | null;
  readonly spawnMaxY: number | null;
  readonly allowBlockedSpawnTiles: boolean;
}

export interface AdminSpawnRuleRecord {
  readonly ruleId: string;
  readonly name: string;
  readonly ownerKind: string;
  readonly ownerId: string;
  readonly spawnKind: string;
  readonly enabled: boolean;
  readonly intervalTicks: number;
  readonly chancePerMille: number;
  readonly maxAlivePerInstance: number;
  readonly rulesJson: string;
  readonly spawnedCount: number;
  readonly createdAt: unknown;
  readonly updatedAt: unknown;
}

export interface AdminSpawnRuleBindingRecord {
  readonly bindingId: string;
  readonly ruleId: string;
  readonly zoneId: string;
  readonly enabled: boolean;
  readonly spawnedCount: number;
  readonly createdAt: unknown;
  readonly updatedAt: unknown;
}

export interface MapRulesMetadata {
  tileSource?: 'blob' | 'procedural';
  proceduralGenerator?: string;
  pvpEnabled?: boolean;
  visibilityMode?: 'radius' | 'full_map';
  pathLayer?: PathLayerMetadata;
  [key: string]: unknown;
}

// --- Logger Type ---

export type Logger = (message: string, context?: Record<string, unknown>) => void;
