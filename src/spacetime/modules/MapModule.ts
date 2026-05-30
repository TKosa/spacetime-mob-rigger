import type { Infer } from 'spacetimedb';
import { DbConnection, reducers } from '../generated';
import CurrentMapObjectsRow from '../generated/current_map_objects_table';
import CurrentMapPortalsRow from '../generated/current_map_portals_table';
import CurrentMapScenesRow from '../generated/current_map_scenes_table';
import CurrentMapDefinitionRow from '../generated/current_map_definition_table';
import type { ConnectionManager } from '../core/ConnectionManager';
import type { ReducerClient } from '../core/ReducerClient';
import type { SubscriptionFactory } from '../core/SubscriptionFactory';
import type {
  AuthoritativeMapDefinition,
  AuthoredBiomeMetadata,
  CurrentChunkWindowCellRecord,
  CurrentChunkWindowTerrainRecord,
  CurrentMapRenderRevision,
  CurrentMapSceneRecord,
  MapPortalRecord,
  MapObjectPlacementRecord,
  SpawnPoint,
  MapPayload,
  MapRulesMetadata,
  CurrentMapMetadata,
  Logger
} from '../types';
import { coerceAuthoritativeMapObjectRecord } from '../../maps/mapObjectPersistence';
import type { TableLike } from '../core/SubscriptionFactory';

type MapDefinitionsTableRow = Infer<typeof CurrentMapDefinitionRow>;
type MapPortalsTableRow = Infer<typeof CurrentMapPortalsRow>;
type MapObjectsTableRow = Infer<typeof CurrentMapObjectsRow>;
type MapScenesTableRow = Infer<typeof CurrentMapScenesRow>;
type MapRenderRevisionTableRow = {
  readonly mapId?: unknown;
  readonly revision?: unknown;
};

export class MapModule {
  private mapDefinitionCache = new Map<string, AuthoritativeMapDefinition>();

  constructor(
    private readonly connectionManager: ConnectionManager,
    private readonly reducerClient: ReducerClient,
    private readonly subscriptionFactory: SubscriptionFactory,
    private readonly logger: Logger = () => undefined
  ) { }

  public async getCurrentMapDefinition(
    options?: { forceRefresh?: boolean }
  ): Promise<AuthoritativeMapDefinition | null> {
    if (!options?.forceRefresh) {
      const cached = this.getCachedCurrentMapDefinition();
      if (cached) {
        return cached;
      }
    }

    const connection = await this.connectionManager.ensureConnection();
    const row = await this.runMapDefinitionQuery(connection);
    if (!row) {
      return null;
    }

    const mapId = row.mapId;
    await this.authorizeMapAccess([mapId]);
    const portals = await this.runMapPortalQuery(connection, mapId);
    const objects = await this.runVisualAssetsQuery(connection, mapId);
    const definition = this.mapDefinitionFromRow(row, portals, objects);
    this.mapDefinitionCache.set(mapId, definition);
    return definition;
  }

  public async getMapDefinition(
    mapId: string,
    options?: { forceRefresh?: boolean }
  ): Promise<AuthoritativeMapDefinition | null> {
    const definition = await this.getCurrentMapDefinition(options);
    if (definition && definition.mapId !== mapId) {
      throw new Error(
        `MapModule.getMapDefinition('${mapId}') can only return the current player map; current map is '${definition.mapId}'.`
      );
    }
    return definition;
  }

  public clearMapDefinitionCache(mapId?: string): void {
    if (typeof mapId === 'string') {
      this.mapDefinitionCache.delete(mapId);
    } else {
      this.mapDefinitionCache.clear();
    }
  }

  public peekMapDefinition(mapId: string): AuthoritativeMapDefinition | null {
    return this.mapDefinitionCache.get(mapId) ?? null;
  }

  public peekCurrentMapDefinition(): AuthoritativeMapDefinition | null {
    return this.getCachedCurrentMapDefinition();
  }

  public async subscribeToCurrentMapMetadata(
    options: { onUpdate: (metadata: CurrentMapMetadata | null) => void }
  ): Promise<{ unsubscribe(): void }> {
    return this.subscriptionFactory.createSingleRowSubscription(
      {
        sql: 'SELECT * FROM current_map_definition',
        getTable: (db) => db.current_map_definition,
        mapRow: (row) => this.mapMetadataFromRow(row as unknown as MapDefinitionsTableRow),
      },
      options.onUpdate,
    );
  }

  public async subscribeToMapRenderRevision(
    mapId: string,
    options: { onUpdate: (revision: CurrentMapRenderRevision | null) => void }
  ): Promise<{ unsubscribe(): void }> {
    return this.subscriptionFactory.createSingleRowSubscription(
      {
        sql: `SELECT * FROM map_render_revisions WHERE map_id = '${escapeSqlString(mapId)}'`,
        getTable: (db) => {
          const table = (db as unknown as { map_render_revisions?: TableLike<MapRenderRevisionTableRow> })
            .map_render_revisions;
          if (!table) {
            throw new Error('[MapModule] map_render_revisions table is unavailable; rebuild SpacetimeDB bindings/backend.');
          }
          return table;
        },
        mapRow: (row) => this.mapRenderRevisionRow(row),
      },
      options.onUpdate,
    );
  }

  public async subscribeToCurrentMapScenes(
    options: { onUpdate: (rows: CurrentMapSceneRecord[]) => void }
  ): Promise<{ unsubscribe(): void }> {
    return this.subscriptionFactory.createArraySubscription(
      {
        sql: 'SELECT * FROM current_map_scenes',
        getTable: (db) => this.getCurrentMapScenesTable(db as unknown as Record<string, unknown>),
        mapRow: (row) => this.mapSceneRow(row as unknown as MapScenesTableRow),
        sortFn: (left, right) => left.sceneId.localeCompare(right.sceneId),
      },
      options.onUpdate,
    );
  }

  public async subscribeToCurrentChunkWindowCells(
    options: { onUpdate: (rows: CurrentChunkWindowCellRecord[]) => void }
  ): Promise<{ unsubscribe(): void }> {
    return this.subscriptionFactory.createArraySubscription(
      {
        sql: 'SELECT * FROM current_chunk_window_cells',
        getTable: (db) => this.getCurrentChunkWindowCellsTable(db as unknown as Record<string, unknown>),
        mapRow: (row) => this.mapChunkWindowCellRow(row as unknown as Record<string, unknown>),
        sortFn: (left, right) => (
          left.chunkY - right.chunkY
          || left.chunkX - right.chunkX
          || left.localY - right.localY
          || left.localX - right.localX
        ),
      },
      options.onUpdate,
    );
  }

  public async subscribeToCurrentChunkWindowTerrain(
    options: { onUpdate: (rows: CurrentChunkWindowTerrainRecord[]) => void }
  ): Promise<{ unsubscribe(): void }> {
    return this.subscriptionFactory.createArraySubscription(
      {
        sql: 'SELECT * FROM current_chunk_window_terrain',
        getTable: (db) => this.getCurrentChunkWindowTerrainTable(db as unknown as Record<string, unknown>),
        mapRow: (row) => this.mapChunkWindowTerrainRow(row as unknown as Record<string, unknown>),
        sortFn: (left, right) => (
          left.chunkY - right.chunkY
          || left.chunkX - right.chunkX
          || left.localY - right.localY
          || left.localX - right.localX
        ),
      },
      options.onUpdate,
    );
  }

  public async usePortal(): Promise<void> {
    await this.reducerClient.callAndConfirm({
      reducerName: 'use_portal',
      paramsType: reducers.usePortal.paramsType,
      args: {},
      failureMessage: 'Portal transition failed'
    });
  }

  public async prewarmAdjacentScenes(): Promise<void> {
    await this.reducerClient.callAndConfirm({
      reducerName: 'prewarm_adjacent_scenes',
      paramsType: reducers.prewarmAdjacentScenes.paramsType,
      args: {},
      failureMessage: 'Adjacent map prewarm failed'
    });
  }

  public async prewarmAdjacentChunks(): Promise<void> {
    const reducerParamsType =
      (reducers as unknown as { prewarmAdjacentChunks?: { paramsType: unknown } }).prewarmAdjacentChunks?.paramsType
      ?? reducers.prewarmAdjacentScenes.paramsType;
    await this.reducerClient.callAndConfirm({
      reducerName: 'prewarm_adjacent_chunks',
      paramsType: reducerParamsType as never,
      args: {},
      failureMessage: 'Adjacent chunk prewarm failed'
    });
  }

  private async authorizeMapAccess(mapIds: string[]): Promise<void> {
    if (mapIds.length === 0) {
      return;
    }

    const playerId = this.connectionManager.requirePlayerId();
    await this.reducerClient.callAndConfirm({
      reducerName: 'verify_map_access',
      paramsType: reducers.verifyMapAccess.paramsType,
      args: { playerId, mapIds },
      failureMessage: 'Map access denied'
    });
  }

  private async runMapDefinitionQuery(
    _connection: DbConnection,
  ): Promise<MapDefinitionsTableRow | null> {
    const results = await this.subscriptionFactory.runOneTimeQuery({
      sql: 'SELECT * FROM current_map_definition',
      getTable: (db) => db.current_map_definition,
      mapRow: (row) => row as MapDefinitionsTableRow
    });
    return results[0] ?? null;
  }

  private async runMapPortalQuery(
    _connection: DbConnection,
    _mapId: string
  ): Promise<MapPortalRecord[]> {
    return this.subscriptionFactory.runOneTimeQuery({
      sql: 'SELECT * FROM current_map_portals',
      getTable: (db) => db.current_map_portals,
      mapRow: (row) => this.mapPortalRow(row as unknown as MapPortalsTableRow)
    });
  }

  private async runVisualAssetsQuery(
    _connection: DbConnection,
    _mapId: string
  ): Promise<MapObjectPlacementRecord[]> {
    return this.subscriptionFactory.runOneTimeQuery({
      sql: 'SELECT * FROM current_map_objects',
      getTable: (db) => db.current_map_objects,
      mapRow: (row) => this.mapObjectRow(row as unknown as MapObjectsTableRow)
    });
  }

  private mapDefinitionFromRow(
    row: MapDefinitionsTableRow,
    portals: MapPortalRecord[],
    objects: MapObjectPlacementRecord[],
  ): AuthoritativeMapDefinition {
    const spawnPoints = this.parseJson<Record<string, SpawnPoint>>(row.spawnPointsJson, {});
    const rules = this.parseJson<MapRulesMetadata>(row.rulesJson, {});
    const render = this.parseJson<unknown>((row as { renderJson?: string | null }).renderJson, null);
    const biomeMetadata = this.parseJson<AuthoredBiomeMetadata | null>(
      (row as { biomeJson?: string | null }).biomeJson,
      null,
    );
    const backend = this.parseJson<unknown>((row as { backendJson?: string | null }).backendJson, null);
    const mapKind = String((row as { mapKind?: unknown }).mapKind ?? 'overworld');
    const expectedTileCount = Number(row.width) * Number(row.height);
    const tilesBlob = row.tilesBlob instanceof Uint8Array ? row.tilesBlob : new Uint8Array(row.tilesBlob ?? []);
    const terrainBlob = row.terrainBlob instanceof Uint8Array
      ? row.terrainBlob
      : new Uint8Array(row.terrainBlob ?? []);

    let payload: MapPayload;
    if (rules.tileSource === 'procedural') {
      const generatorKey = rules.proceduralGenerator ?? row.mapId;
      payload = { type: 'procedural', generatorKey };
    } else {
      let buffer = new Uint8Array(tilesBlob);
      let biomes = new Uint8Array(terrainBlob);
      if (buffer.length < expectedTileCount) {
        const padded = new Uint8Array(expectedTileCount);
        padded.set(buffer.slice(0, expectedTileCount));
        buffer = padded;
      }
      if (biomes.length < expectedTileCount) {
        const padded = new Uint8Array(expectedTileCount);
        padded.set(biomes.slice(0, expectedTileCount));
        biomes = padded;
      }
      payload = { type: 'blob', tiles: buffer, biomes };
    }

    return {
      mapId: row.mapId,
      name: row.name,
      notes: typeof (backend as { notes?: unknown } | null | undefined)?.notes === 'string'
        ? (backend as { notes: string }).notes
        : null,
      mapKind,
      pvpEnabled: this.mapRulesPvpEnabled(rules),
      width: row.width,
      height: row.height,
      payload,
      spawnPoints,
      rules,
      objects,
      render,
      biomeMetadata,
      backend,
      portals,
      gridType: row.gridType ?? 'hex'
    };
  }

  private mapMetadataFromRow(row: MapDefinitionsTableRow): CurrentMapMetadata {
    const rules = this.parseJson<MapRulesMetadata>(row.rulesJson, {});
    const metadata = {
      mapId: row.mapId,
      name: row.name,
      mapKind: String((row as { mapKind?: unknown }).mapKind ?? 'overworld'),
      pvpEnabled: this.mapRulesPvpEnabled(rules),
      rules,
      renderSignature: contentSignature((row as { renderJson?: string | null }).renderJson),
    };
    const cached = this.mapDefinitionCache.get(row.mapId);
    if (cached) {
      this.mapDefinitionCache.set(row.mapId, {
        ...cached,
        name: metadata.name,
        mapKind: metadata.mapKind,
        pvpEnabled: metadata.pvpEnabled,
        rules: metadata.rules,
      });
    }
    return metadata;
  }

  private mapObjectRow(row: MapObjectsTableRow): MapObjectPlacementRecord {
    return coerceAuthoritativeMapObjectRecord({
      id: row.objectId,
      objectType: row.objectTypeId,
      asset: row.assetId,
      appearance: row.objectAppearanceId,
      x: Number(row.x),
      y: Number(row.y),
      offsetX: row.offsetX,
      offsetY: row.offsetY,
      stretchX: row.stretchX,
      stretchY: row.stretchY,
      flipHorizontal: row.flipHorizontal === true,
      flipVertical: row.flipVertical === true,
      rotationSteps: row.rotationSteps,
      layer: row.layer,
      isHidden: row.isHidden === true,
      metadata: this.parseJson<unknown>(row.metadataJson, {}),
      sortOrder: row.sortOrder,
    });
  }

  private mapRenderRevisionRow(row: MapRenderRevisionTableRow): CurrentMapRenderRevision {
    return {
      mapId: String(row.mapId ?? ''),
      revision: normalizeRevision(row.revision),
    };
  }

  private mapPortalRow(row: MapPortalsTableRow): MapPortalRecord {
    return {
      x: row.x,
      y: row.y,
      destMapId: row.destMapId,
      destX: row.destX,
      destY: row.destY,
      destMapKind: row.destMapKind,
      hidden: row.hidden === true,
    };
  }

  private mapSceneRow(row: MapScenesTableRow): CurrentMapSceneRecord {
    const rowAny = row as unknown as Record<string, unknown>;
    return {
      sceneId: this.stringValue(rowAny.sceneId),
      role: this.stringValue(rowAny.role),
      portalId: this.nullableStringValue(rowAny.portalId),
      sourceMapId: this.nullableStringValue(rowAny.sourceMapId),
      sourcePortalX: this.nullableNumberValue(rowAny.sourcePortalX),
      sourcePortalY: this.nullableNumberValue(rowAny.sourcePortalY),
      direction: this.nullableStringValue(rowAny.direction),
      mapId: this.stringValue(rowAny.mapId),
      instanceId: this.stringValue(rowAny.instanceId),
      originX: this.numberValue(rowAny.originX),
      originY: this.numberValue(rowAny.originY),
      entryX: this.numberValue(rowAny.entryX),
      entryY: this.numberValue(rowAny.entryY),
      width: this.numberValue(rowAny.width),
      height: this.numberValue(rowAny.height),
      gridType: this.stringValue(rowAny.gridType, 'hex'),
      mapKind: this.stringValue(rowAny.mapKind, 'overworld'),
      name: this.stringValue(rowAny.name),
      rules: this.parseJson<MapRulesMetadata>(this.stringOrNull(rowAny.rulesJson), {}),
      render: this.parseJson<unknown>(this.stringOrNull(rowAny.renderJson), null),
      biome: this.parseJson<AuthoredBiomeMetadata | null>(this.stringOrNull(rowAny.biomeJson), null),
      spawnPoints: this.parseJson<Record<string, SpawnPoint>>(this.stringOrNull(rowAny.spawnPointsJson), {}),
      tilesBlob: this.byteArrayValue(rowAny.tilesBlob),
      terrainBlob: this.byteArrayValue(rowAny.terrainBlob),
    };
  }

  private mapChunkWindowCellRow(rowAny: Record<string, unknown>): CurrentChunkWindowCellRecord {
    const chunkX = this.numberValue(rowAny.chunkX ?? rowAny.chunk_x);
    const chunkY = this.numberValue(rowAny.chunkY ?? rowAny.chunk_y);
    const localX = this.numberValue(rowAny.localX ?? rowAny.local_x ?? rowAny.tileX ?? rowAny.tile_x);
    const localY = this.numberValue(rowAny.localY ?? rowAny.local_y ?? rowAny.tileY ?? rowAny.tile_y);
    const worldX = this.numberValue(rowAny.worldX ?? rowAny.world_x, (chunkX * 32) + localX);
    const worldY = this.numberValue(rowAny.worldY ?? rowAny.world_y, (chunkY * 32) + localY);
    return {
      mapId: this.stringValue(rowAny.mapId ?? rowAny.map_id),
      instanceId: this.stringValue(rowAny.instanceId ?? rowAny.instance_id),
      role: this.stringValue(rowAny.role, 'adjacent'),
      chunkX,
      chunkY,
      localX,
      localY,
      worldX,
      worldY,
      walkable: (rowAny.isWalkable ?? rowAny.is_walkable ?? rowAny.walkable) === true,
    };
  }

  private mapChunkWindowTerrainRow(rowAny: Record<string, unknown>): CurrentChunkWindowTerrainRecord {
    const chunkX = this.numberValue(rowAny.chunkX ?? rowAny.chunk_x);
    const chunkY = this.numberValue(rowAny.chunkY ?? rowAny.chunk_y);
    const localX = this.numberValue(rowAny.localX ?? rowAny.local_x ?? rowAny.tileX ?? rowAny.tile_x);
    const localY = this.numberValue(rowAny.localY ?? rowAny.local_y ?? rowAny.tileY ?? rowAny.tile_y);
    const worldX = this.numberValue(rowAny.worldX ?? rowAny.world_x, (chunkX * 32) + localX);
    const worldY = this.numberValue(rowAny.worldY ?? rowAny.world_y, (chunkY * 32) + localY);
    const pathRaw = rowAny.pathValue ?? rowAny.path_value;
    const terrainByte = this.numberValue(rowAny.terrain, 0);
    const terrain = terrainByteToId(terrainByte);
    return {
      mapId: this.stringValue(rowAny.mapId ?? rowAny.map_id),
      instanceId: this.stringValue(rowAny.instanceId ?? rowAny.instance_id),
      role: this.stringValue(rowAny.role, 'adjacent'),
      chunkX,
      chunkY,
      localX,
      localY,
      worldX,
      worldY,
      terrain,
      biome: rowAny.biomeId == null && rowAny.biome_id == null
        ? rowAny.biome == null
          ? undefined
          : this.stringValue(rowAny.biome)
        : this.stringValue(rowAny.biomeId ?? rowAny.biome_id),
      pathValue: pathRaw == null ? (terrain === 'path' ? 1 : undefined) : this.numberValue(pathRaw),
      walkable: rowAny.walkable == null ? undefined : rowAny.walkable === true,
    };
  }

  private getCurrentMapScenesTable(db: Record<string, unknown>): TableLike<MapScenesTableRow> {
    const table = db.current_map_scenes as TableLike<MapScenesTableRow> | undefined;
    if (!table) {
      throw new Error('current_map_scenes view accessor is unavailable in generated bindings');
    }
    return table;
  }

  private getCurrentChunkWindowCellsTable(db: Record<string, unknown>): TableLike<Record<string, unknown>> {
    const table = (db.currentChunkWindowCells ?? db.current_chunk_window_cells) as TableLike<Record<string, unknown>> | undefined;
    if (!table) {
      throw new Error('current_chunk_window_cells view accessor is unavailable in generated bindings');
    }
    return table;
  }

  private getCurrentChunkWindowTerrainTable(db: Record<string, unknown>): TableLike<Record<string, unknown>> {
    const table = (db.currentChunkWindowTerrain ?? db.current_chunk_window_terrain) as TableLike<Record<string, unknown>> | undefined;
    if (!table) {
      throw new Error('current_chunk_window_terrain view accessor is unavailable in generated bindings');
    }
    return table;
  }

  private getCachedCurrentMapDefinition(): AuthoritativeMapDefinition | null {
    if (this.mapDefinitionCache.size === 1) {
      for (const definition of this.mapDefinitionCache.values()) {
        return definition;
      }
    }
    return null;
  }

  private mapRulesPvpEnabled(rules: MapRulesMetadata | null | undefined): boolean {
    return rules?.pvpEnabled === true;
  }

  private parseJson<T>(source: string | null | undefined, fallback: T): T {
    if (!source) {
      return fallback;
    }
    try {
      return JSON.parse(source) as T;
    } catch (error) {
      this.logger('json_parse_failure', {
        error: (error as Error).message,
        sourceSample: source.slice(0, 64)
      });
      return fallback;
    }
  }

  private byteArrayValue(value: unknown): Uint8Array {
    return value instanceof Uint8Array ? value : new Uint8Array(value as ArrayLike<number> ?? []);
  }

  private nullableNumberValue(value: unknown): number | null {
    return value == null ? null : Number(value);
  }

  private numberValue(value: unknown, fallback = 0): number {
    return value == null ? fallback : Number(value);
  }

  private nullableStringValue(value: unknown): string | null {
    return value == null ? null : String(value);
  }

  private stringValue(value: unknown, fallback = ''): string {
    return value == null ? fallback : String(value);
  }

  private stringOrNull(value: unknown): string | null {
    return typeof value === 'string' ? value : null;
  }
}

function contentSignature(value: string | null | undefined): string {
  const source = value ?? '';
  let hash = 0;
  for (let index = 0; index < source.length; index += 1) {
    hash = ((hash * 31) + source.charCodeAt(index)) | 0;
  }
  return `${source.length}:${hash >>> 0}`;
}

function escapeSqlString(value: string): string {
  return value.replace(/'/g, "''");
}

function normalizeRevision(value: unknown): number {
  if (typeof value === 'bigint') {
    return Number(value);
  }
  if (typeof value === 'number' && Number.isFinite(value)) {
    return Math.trunc(value);
  }
  if (typeof value === 'string') {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? Math.trunc(parsed) : 0;
  }
  return 0;
}

function terrainByteToId(value: number): string {
  switch (Math.trunc(value)) {
    case 0: return 'floor';
    case 1: return 'wall';
    case 2: return 'portal';
    case 3: return 'path';
    default: return 'wall';
  }
}
