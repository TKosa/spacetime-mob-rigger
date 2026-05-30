import type { Infer } from 'spacetimedb';
import { reducers } from '../generated';
import AdminEventListenerAuditRow from '../generated/admin_event_listener_audit_table';
import AdminEventListenersRow from '../generated/admin_event_listeners_table';
import AdminMapCatalogRow from '../generated/admin_map_catalog_table';
import AdminSpawnRuleBindingsRow from '../generated/admin_spawn_rule_bindings_table';
import AdminSpawnRulesRow from '../generated/admin_spawn_rules_table';
import AdminSpawnZonesRow from '../generated/admin_spawn_zones_table';
import AdminSpawnMapGroupsRow from '../generated/admin_spawn_map_groups_table';
import MyAdminActionResultRow from '../generated/my_admin_action_result_table';
import MyAdminStatusRow from '../generated/my_admin_status_table';
import type { ConnectionManager } from '../core/ConnectionManager';
import type { ReducerClient } from '../core/ReducerClient';
import type { SubscriptionFactory, SubscriptionHandle } from '../core/SubscriptionFactory';
import type { PathCell } from '../../model/gamestate/types';
import type {
  AdminEventListenerAuditRecord,
  AdminEventListenerRecord,
  AdminMapSummary,
  AdminSpawnRuleRecord,
  AdminSpawnRuleBindingRecord,
  AdminSpawnZoneRecord,
  AdminMapGroupRecord,
  AdminActionResult,
  AdminStatusSnapshot,
  Logger,
} from '../types';

type AdminEventListenerAuditTableRow = Infer<typeof AdminEventListenerAuditRow>;
type AdminEventListenersTableRow = Infer<typeof AdminEventListenersRow>;
type AdminMapCatalogTableRow = Infer<typeof AdminMapCatalogRow>;
type AdminSpawnRuleBindingsTableRow = Infer<typeof AdminSpawnRuleBindingsRow>;
type AdminSpawnRulesTableRow = Infer<typeof AdminSpawnRulesRow>;
type AdminSpawnZonesTableRow = Infer<typeof AdminSpawnZonesRow>;
type AdminSpawnMapGroupsTableRow = Infer<typeof AdminSpawnMapGroupsRow>;
type MyAdminActionResultTableRow = Infer<typeof MyAdminActionResultRow>;
type MyAdminStatusTableRow = Infer<typeof MyAdminStatusRow>;

export interface SpawnZoneUpsertInput extends Record<string, unknown> {
  zoneId: string;
  name: string;
  mapId: string;
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
  spawnMinX?: number | null;
  spawnMinY?: number | null;
  spawnMaxX?: number | null;
  spawnMaxY?: number | null;
  allowBlockedSpawnTiles?: boolean;
}

export interface SpawnZoneCreateInput extends Record<string, unknown> {
  name: string;
  mapId: string;
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
  spawnMinX?: number | null;
  spawnMinY?: number | null;
  spawnMaxX?: number | null;
  spawnMaxY?: number | null;
  allowBlockedSpawnTiles?: boolean;
}

export interface SpawnRuleUpsertInput extends Record<string, unknown> {
  ruleId: string;
  name: string;
  ownerKind: string;
  ownerId: string;
  spawnKind: string;
  enabled: boolean;
  intervalTicks: number;
  chancePerMille: number;
  maxAlivePerInstance: number;
  rulesJson: string;
}

export interface SpawnRuleCreateInput extends Record<string, unknown> {
  name: string;
  ownerKind: string;
  ownerId: string;
  spawnKind: string;
  enabled: boolean;
  intervalTicks: number;
  chancePerMille: number;
  maxAlivePerInstance: number;
  rulesJson: string;
}

export interface SpawnRuleBindingCreateInput extends Record<string, unknown> {
  ruleId: string;
  zoneId: string;
}

export class AdminModule {
  constructor(
    private readonly connectionManager: ConnectionManager,
    private readonly reducerClient: ReducerClient,
    private readonly subscriptionFactory: SubscriptionFactory,
    private readonly logger: Logger = () => undefined
  ) { }

  public async addMapObject(
    mapId: string,
    objectId: string,
    objectType: string,
    asset: string,
    worldX: number,
    worldY: number,
    offsetX: number,
    offsetY: number,
    stretchX: number,
    stretchY: number,
    flipHorizontal: boolean,
    flipVertical: boolean,
    rotationSteps: number,
    layer: string,
    isHidden: boolean,
    metadataJson: string,
    sortOrder: number,
    objectAppearanceId: string = '',
    hiddenObjectAppearanceId: string | null = null,
  ): Promise<void> {
    await this.reducerClient.callAndConfirm({
      reducerName: 'admin_add_map_object',
      paramsType: reducers.adminAddMapObject.paramsType,
      args: {
        mapId,
        objectId,
        objectType,
        asset,
        worldX,
        worldY,
        offsetX,
        offsetY,
        stretchX,
        stretchY,
        flipHorizontal,
        flipVertical,
        rotationSteps,
        layer,
        isHidden,
        metadataJson,
        sortOrder,
        objectAppearanceId,
        hiddenObjectAppearanceId,
      },
      failureMessage: 'Failed to add map object'
    });
  }

  public async removeMapObject(mapId: string, objectId: string): Promise<void> {
    await this.reducerClient.callAndConfirm({
      reducerName: 'admin_remove_map_object',
      paramsType: reducers.adminRemoveMapObject.paramsType,
      args: {
        mapId,
        objectId,
      },
      failureMessage: 'Failed to remove map object'
    });
  }

  public async addVisualObject(
    mapId: string,
    visualObjectId: string,
    assetId: string,
    worldX: number,
    worldY: number,
    offsetX: number,
    offsetY: number,
    stretchX: number,
    stretchY: number,
    flipHorizontal: boolean,
    flipVertical: boolean,
    rotationSteps: number,
    layer: string,
    sortOrder: number,
  ): Promise<void> {
    await this.reducerClient.callAndConfirm({
      reducerName: 'admin_add_visual_object',
      paramsType: reducers.adminAddVisualObject.paramsType,
      args: {
        mapId,
        visualObjectId,
        assetId,
        worldX,
        worldY,
        offsetX,
        offsetY,
        stretchX,
        stretchY,
        flipHorizontal,
        flipVertical,
        rotationSteps,
        layer,
        sortOrder,
      },
      failureMessage: 'Failed to add visual object'
    });
  }

  public async updateVisualObject(
    mapId: string,
    visualObjectId: string,
    assetId: string,
    worldX: number,
    worldY: number,
    offsetX: number,
    offsetY: number,
    stretchX: number,
    stretchY: number,
    flipHorizontal: boolean,
    flipVertical: boolean,
    rotationSteps: number,
    layer: string,
    sortOrder: number,
  ): Promise<void> {
    await this.reducerClient.callAndConfirm({
      reducerName: 'admin_update_visual_object',
      paramsType: reducers.adminUpdateVisualObject.paramsType,
      args: {
        mapId,
        visualObjectId,
        assetId,
        worldX,
        worldY,
        offsetX,
        offsetY,
        stretchX,
        stretchY,
        flipHorizontal,
        flipVertical,
        rotationSteps,
        layer,
        sortOrder,
      },
      failureMessage: 'Failed to update visual object'
    });
  }

  public async removeVisualObject(mapId: string, visualObjectId: string): Promise<void> {
    await this.reducerClient.callAndConfirm({
      reducerName: 'admin_remove_visual_object',
      paramsType: reducers.adminRemoveVisualObject.paramsType,
      args: {
        mapId,
        visualObjectId,
      },
      failureMessage: 'Failed to remove visual object'
    });
  }

  public async setMapPathCell(
    mapId: string,
    atlasId: string,
    worldX: number,
    worldY: number,
    cell: PathCell | null,
  ): Promise<void> {
    await this.reducerClient.callAndConfirm({
      reducerName: 'admin_set_map_path_cell',
      paramsType: reducers.adminSetMapPathCell.paramsType,
      args: {
        mapId,
        atlasId,
        worldX,
        worldY,
        mode: cell?.mode ?? 'erase',
        variantId: cell?.mode === 'fixed' ? cell.variantId : '',
        flipHorizontal: cell?.mode === 'fixed' && cell.flipHorizontal === true,
        flipVertical: cell?.mode === 'fixed' && cell.flipVertical === true,
        rotationSteps: cell?.mode === 'fixed' ? cell.rotationSteps ?? 0 : 0,
      },
      failureMessage: 'Failed to update map path cell'
    });
  }

  public async setMapPathBorderContinuation(
    mapId: string,
    atlasId: string,
    worldX: number,
    worldY: number,
    active: boolean,
  ): Promise<void> {
    await this.reducerClient.callAndConfirm({
      reducerName: 'admin_set_map_path_border_continuation',
      paramsType: reducers.adminSetMapPathBorderContinuation.paramsType,
      args: {
        mapId,
        atlasId,
        worldX,
        worldY,
        active,
      },
      failureMessage: 'Failed to update map path border continuation'
    });
  }

  public async disconnectPlayerSession(query: string): Promise<void> {
    const trimmed = query.trim();
    if (!trimmed) {
      throw new Error('Player name or ID is required');
    }

    await this.reducerClient.callAndConfirm({
      reducerName: 'admin_disconnect_player_session',
      paramsType: reducers.adminDisconnectPlayerSession.paramsType,
      args: { query: trimmed },
      failureMessage: 'Failed to disconnect player from the game'
    });
  }

  public async bringPlayerHere(query: string): Promise<void> {
    const trimmed = query.trim();
    if (!trimmed) {
      throw new Error('Player name or ID is required');
    }

    await this.reducerClient.callAndConfirm({
      reducerName: 'admin_bring_player_here',
      paramsType: reducers.adminBringPlayerHere.paramsType,
      args: { query: trimmed },
      failureMessage: 'Failed to bring player'
    });
  }

  public async movePlayerToMap(
    query: string,
    mapId: string,
    mapX: number,
    mapY: number,
    rotation: number
  ): Promise<void> {
    const trimmedQuery = query.trim();
    const trimmedMapId = mapId.trim();
    if (!trimmedQuery) {
      throw new Error('Player name or ID is required');
    }
    if (!trimmedMapId) {
      throw new Error('Map ID is required');
    }

    await this.reducerClient.callAndConfirm({
      reducerName: 'admin_move_player_to_map',
      paramsType: reducers.adminMovePlayerToMap.paramsType,
      args: {
        query: trimmedQuery,
        mapId: trimmedMapId,
        mapX,
        mapY,
        rotation,
      },
      failureMessage: 'Failed to move player to map'
    });
  }

  public async createMap(
    mapId: string,
    name: string,
    width: number,
    height: number,
    gridTypeOrSeedOffsetX: string | number,
    seedOffsetXOrSeedOffsetY: number = 0,
    seedOffsetY: number = 0
  ): Promise<void> {
    const normalized = this.normalizeCreateMapArgs(
      gridTypeOrSeedOffsetX,
      seedOffsetXOrSeedOffsetY,
      seedOffsetY
    );

    await this.reducerClient.callAndConfirm({
      reducerName: 'admin_create_map',
      paramsType: reducers.adminCreateMap.paramsType,
      args: {
        mapId,
        name,
        width,
        height,
        gridType: normalized.gridType,
        seedOffsetX: normalized.seedOffsetX,
        seedOffsetY: normalized.seedOffsetY
      },
      failureMessage: 'Failed to create map'
    });
  }

  private normalizeCreateMapArgs(
    gridTypeOrSeedOffsetX: string | number,
    seedOffsetXOrSeedOffsetY: number,
    seedOffsetY: number
  ): { gridType: string; seedOffsetX: number; seedOffsetY: number } {
    if (typeof gridTypeOrSeedOffsetX === 'string') {
      return {
        gridType: gridTypeOrSeedOffsetX,
        seedOffsetX: seedOffsetXOrSeedOffsetY,
        seedOffsetY,
      };
    }

    return {
      gridType: 'hex',
      seedOffsetX: gridTypeOrSeedOffsetX,
      seedOffsetY: seedOffsetXOrSeedOffsetY,
    };
  }

  public async createInstance(mapId: string, channelId: string): Promise<void> {
    await this.reducerClient.callAndConfirm({
      reducerName: 'admin_create_instance',
      paramsType: reducers.adminCreateInstance.paramsType,
      args: { mapId, channelId },
      failureMessage: 'Failed to create instance'
    });
  }

  public async createSpawnZone(input: SpawnZoneUpsertInput): Promise<void> {
    await this.reducerClient.callAndConfirm({
      reducerName: 'admin_create_spawn_zone',
      paramsType: reducers.adminCreateSpawnZone.paramsType,
      args: this.mapSpawnZoneUpsertInput(input),
      failureMessage: 'Failed to create spawn zone'
    });
  }

  public async createNamedSpawnZone(input: SpawnZoneCreateInput): Promise<void> {
    await this.reducerClient.callAndConfirm({
      reducerName: 'admin_create_named_spawn_zone',
      paramsType: reducers.adminCreateNamedSpawnZone.paramsType,
      args: this.mapSpawnZoneCreateInput(input),
      failureMessage: 'Failed to create spawn zone'
    });
  }

  public async updateSpawnZone(input: SpawnZoneUpsertInput): Promise<void> {
    await this.reducerClient.callAndConfirm({
      reducerName: 'admin_update_spawn_zone',
      paramsType: reducers.adminUpdateSpawnZone.paramsType,
      args: this.mapSpawnZoneUpsertInput(input),
      failureMessage: 'Failed to update spawn zone'
    });
  }

  public async deleteSpawnZone(zoneId: string): Promise<void> {
    await this.reducerClient.callAndConfirm({
      reducerName: 'admin_delete_spawn_zone',
      paramsType: reducers.adminDeleteSpawnZone.paramsType,
      args: { zoneId },
      failureMessage: 'Failed to delete spawn zone'
    });
  }

  public async createSpawnRule(input: SpawnRuleUpsertInput): Promise<void> {
    await this.reducerClient.callAndConfirm({
      reducerName: 'admin_create_spawn_rule',
      paramsType: reducers.adminCreateSpawnRule.paramsType,
      args: this.mapSpawnRuleUpsertInput(input),
      failureMessage: 'Failed to create spawn rule'
    });
  }

  public async createNamedSpawnRule(input: SpawnRuleCreateInput): Promise<void> {
    await this.reducerClient.callAndConfirm({
      reducerName: 'admin_create_named_spawn_rule',
      paramsType: reducers.adminCreateNamedSpawnRule.paramsType,
      args: this.mapSpawnRuleCreateInput(input),
      failureMessage: 'Failed to create spawn rule'
    });
  }

  public async updateSpawnRule(input: SpawnRuleUpsertInput): Promise<void> {
    await this.reducerClient.callAndConfirm({
      reducerName: 'admin_update_spawn_rule',
      paramsType: reducers.adminUpdateSpawnRule.paramsType,
      args: this.mapSpawnRuleUpsertInput(input),
      failureMessage: 'Failed to update spawn rule'
    });
  }

  public async deleteSpawnRule(ruleId: string): Promise<void> {
    await this.reducerClient.callAndConfirm({
      reducerName: 'admin_delete_spawn_rule',
      paramsType: reducers.adminDeleteSpawnRule.paramsType,
      args: { ruleId },
      failureMessage: 'Failed to delete spawn rule'
    });
  }

  public async createSpawnRuleBinding(input: SpawnRuleBindingCreateInput): Promise<void> {
    await this.reducerClient.callAndConfirm({
      reducerName: 'admin_create_spawn_rule_binding',
      paramsType: reducers.adminCreateSpawnRuleBinding.paramsType,
      args: input,
      failureMessage: 'Failed to attach spawn rule to zone',
    });
  }

  public async deleteSpawnRuleBinding(bindingId: string): Promise<void> {
    await this.reducerClient.callAndConfirm({
      reducerName: 'admin_delete_spawn_rule_binding',
      paramsType: reducers.adminDeleteSpawnRuleBinding.paramsType,
      args: { bindingId },
      failureMessage: 'Failed to remove spawn rule from zone',
    });
  }

  public async createMapGroup(groupId: string, name: string): Promise<void> {
    await this.reducerClient.callAndConfirm({
      reducerName: 'admin_create_map_group',
      paramsType: reducers.adminCreateMapGroup.paramsType,
      args: { groupId, name },
      failureMessage: 'Failed to create map group',
    });
  }

  public async deleteMapGroup(groupId: string): Promise<void> {
    await this.reducerClient.callAndConfirm({
      reducerName: 'admin_delete_map_group',
      paramsType: reducers.adminDeleteMapGroup.paramsType,
      args: { groupId },
      failureMessage: 'Failed to delete map group',
    });
  }

  public async addMapToGroup(groupId: string, mapId: string): Promise<void> {
    await this.reducerClient.callAndConfirm({
      reducerName: 'admin_add_map_to_group',
      paramsType: reducers.adminAddMapToGroup.paramsType,
      args: { groupId, mapId },
      failureMessage: 'Failed to add map to group',
    });
  }

  public async removeMapFromGroup(groupId: string, mapId: string): Promise<void> {
    await this.reducerClient.callAndConfirm({
      reducerName: 'admin_remove_map_from_group',
      paramsType: reducers.adminRemoveMapFromGroup.paramsType,
      args: { groupId, mapId },
      failureMessage: 'Failed to remove map from group',
    });
  }

  public async addPortal(
    mapId: string,
    portalX: number,
    portalY: number,
    destMapId: string,
    destX: number,
    destY: number,
    hidden = false,
  ): Promise<void> {
    await this.reducerClient.callAndConfirm({
      reducerName: 'admin_add_portal',
      paramsType: reducers.adminAddPortal.paramsType,
      args: {
        mapId,
        portalX,
        portalY,
        destMapId,
        destX,
        destY,
        hidden,
      },
      failureMessage: 'Failed to add portal'
    });
  }

  public async addPortalAuto(
    mapId: string,
    portalX: number,
    portalY: number,
    destMapId: string,
    hidden = false,
  ): Promise<void> {
    await this.reducerClient.callAndConfirm({
      reducerName: 'admin_add_portal_auto',
      paramsType: reducers.adminAddPortalAuto.paramsType,
      args: {
        mapId,
        portalX,
        portalY,
        destMapId,
        hidden,
      },
      failureMessage: 'Failed to add auto portal'
    });
  }

  public async removePortal(mapId: string, portalX: number, portalY: number, autoPortal = false): Promise<void> {
    await this.reducerClient.callAndConfirm({
      reducerName: 'admin_remove_portal',
      paramsType: reducers.adminRemovePortal.paramsType,
      args: {
        mapId,
        portalX,
        portalY,
        autoPortal,
      },
      failureMessage: 'Failed to remove portal'
    });
  }

  public async wipeAndReloadMaps(): Promise<void> {
    await this.reducerClient.callAndConfirm({
      reducerName: 'force_reseed_maps',
      paramsType: reducers.forceReseedMaps.paramsType,
      args: {},
      failureMessage: 'Failed to wipe and reload maps'
    });
  }

  public async rebuildObjectEventListeners(): Promise<void> {
    await this.reducerClient.callAndConfirm({
      reducerName: 'admin_rebuild_object_event_listeners',
      paramsType: reducers.adminRebuildObjectEventListeners.paramsType,
      args: {},
      failureMessage: 'Failed to rebuild object event listeners'
    });
  }

  public async cleanupEventListeners(): Promise<void> {
    await this.reducerClient.callAndConfirm({
      reducerName: 'admin_cleanup_event_listeners',
      paramsType: reducers.adminCleanupEventListeners.paramsType,
      args: {},
      failureMessage: 'Failed to cleanup event listeners'
    });
  }

  public async setEventListenerEnabled(listenerId: string, enabled: boolean): Promise<void> {
    await this.reducerClient.callAndConfirm({
      reducerName: 'admin_set_event_listener_enabled',
      paramsType: reducers.adminSetEventListenerEnabled.paramsType,
      args: { listenerId, enabled },
      failureMessage: 'Failed to update event listener'
    });
  }

  public async reloadMapAsset(mapId: string): Promise<void> {
    await this.reducerClient.callAndConfirm({
      reducerName: 'admin_reload_map_asset',
      paramsType: reducers.adminReloadMapAsset.paramsType,
      args: { mapId },
      failureMessage: 'Failed to reload map asset'
    });
  }

  public async importMapJson(mapJson: string): Promise<void> {
    await this.reducerClient.callAndConfirm({
      reducerName: 'admin_import_map_json',
      paramsType: reducers.adminImportMapJson.paramsType,
      args: { mapJson },
      failureMessage: 'Failed to import map JSON'
    });
  }

  public async deleteMap(mapId: string): Promise<void> {
    await this.reducerClient.callAndConfirm({
      reducerName: 'admin_delete_map',
      paramsType: reducers.adminDeleteMap.paramsType,
      args: { mapId },
      failureMessage: 'Failed to delete map'
    });
  }

  public async setMapPvpEnabled(mapId: string, pvpEnabled: boolean): Promise<void> {
    const trimmedMapId = mapId.trim();
    if (!trimmedMapId) {
      throw new Error('Map ID is required');
    }
    await this.reducerClient.callAndConfirm({
      reducerName: 'admin_set_map_pvp_enabled',
      paramsType: reducers.adminSetMapPvpEnabled.paramsType,
      args: {
        mapId: trimmedMapId,
        pvpEnabled,
      },
      failureMessage: 'Failed to set map PvP flag'
    });
  }

  public async listMaps(): Promise<AdminMapSummary[]> {
    return this.subscriptionFactory.runOneTimeQuery({
      sql: 'SELECT * FROM admin_map_catalog',
      getTable: (db) => db.admin_map_catalog,
      mapRow: (row) => this.mapCatalogRow(row as unknown as AdminMapCatalogTableRow),
      sortFn: (a, b) => {
        const byKind = a.mapKind.localeCompare(b.mapKind);
        if (byKind !== 0) {
          return byKind;
        }
        return a.mapId.localeCompare(b.mapId);
      }
    });
  }

  public async listSpawnZones(): Promise<AdminSpawnZoneRecord[]> {
    return this.subscriptionFactory.runOneTimeQuery({
      sql: 'SELECT * FROM admin_spawn_zones',
      getTable: (db) => db.admin_spawn_zones,
      mapRow: (row) => this.mapSpawnZoneRow(row as unknown as AdminSpawnZonesTableRow),
      sortFn: (a, b) => a.zoneId.localeCompare(b.zoneId),
    });
  }

  public async subscribeToSpawnZones(
    options: { onUpdate: (zones: AdminSpawnZoneRecord[]) => void }
  ): Promise<SubscriptionHandle> {
    return this.subscriptionFactory.createArraySubscription({
      sql: 'SELECT * FROM admin_spawn_zones',
      getTable: (db) => db.admin_spawn_zones,
      mapRow: (row) => this.mapSpawnZoneRow(row as unknown as AdminSpawnZonesTableRow),
      sortFn: (a, b) => a.zoneId.localeCompare(b.zoneId),
    }, options.onUpdate);
  }

  public async listMapGroups(): Promise<AdminMapGroupRecord[]> {
    return this.subscriptionFactory.runOneTimeQuery({
      sql: 'SELECT * FROM admin_spawn_map_groups',
      getTable: (db) => db.admin_spawn_map_groups,
      mapRow: (row) => this.mapMapGroupRow(row as unknown as AdminSpawnMapGroupsTableRow),
      sortFn: (a, b) => a.groupId.localeCompare(b.groupId),
    });
  }

  public async subscribeToMapGroups(
    options: { onUpdate: (groups: AdminMapGroupRecord[]) => void }
  ): Promise<SubscriptionHandle> {
    return this.subscriptionFactory.createArraySubscription({
      sql: 'SELECT * FROM admin_spawn_map_groups',
      getTable: (db) => db.admin_spawn_map_groups,
      mapRow: (row) => this.mapMapGroupRow(row as unknown as AdminSpawnMapGroupsTableRow),
      sortFn: (a, b) => a.groupId.localeCompare(b.groupId),
    }, options.onUpdate);
  }

  public async listSpawnRules(): Promise<AdminSpawnRuleRecord[]> {
    return this.subscriptionFactory.runOneTimeQuery({
      sql: 'SELECT * FROM admin_spawn_rules',
      getTable: (db) => db.admin_spawn_rules,
      mapRow: (row) => this.mapSpawnRuleRow(row as unknown as AdminSpawnRulesTableRow),
      sortFn: (a, b) => a.ruleId.localeCompare(b.ruleId),
    });
  }

  public async listSpawnRuleBindings(): Promise<AdminSpawnRuleBindingRecord[]> {
    return this.subscriptionFactory.runOneTimeQuery({
      sql: 'SELECT * FROM admin_spawn_rule_bindings',
      getTable: (db) => db.admin_spawn_rule_bindings,
      mapRow: (row) => this.mapSpawnRuleBindingRow(row as unknown as AdminSpawnRuleBindingsTableRow),
      sortFn: (a, b) => a.zoneId.localeCompare(b.zoneId) || a.ruleId.localeCompare(b.ruleId),
    });
  }

  public async listEventListeners(): Promise<AdminEventListenerRecord[]> {
    return this.subscriptionFactory.runOneTimeQuery({
      sql: 'SELECT * FROM admin_event_listeners',
      getTable: (db) => db.admin_event_listeners,
      mapRow: (row) => this.mapEventListenerRow(row as unknown as AdminEventListenersTableRow),
      sortFn: (a, b) => {
        const byEvent = a.eventType.localeCompare(b.eventType);
        if (byEvent !== 0) return byEvent;
        const byPhase = a.phase.localeCompare(b.phase);
        if (byPhase !== 0) return byPhase;
        return a.listenerId.localeCompare(b.listenerId);
      }
    });
  }

  public async listEventListenerAudit(): Promise<AdminEventListenerAuditRecord[]> {
    return this.subscriptionFactory.runOneTimeQuery({
      sql: 'SELECT * FROM admin_event_listener_audit',
      getTable: (db) => db.admin_event_listener_audit,
      mapRow: (row) => this.mapEventListenerAuditRow(row as unknown as AdminEventListenerAuditTableRow),
      sortFn: (a, b) => {
        const bySeverity = a.severity.localeCompare(b.severity);
        if (bySeverity !== 0) return bySeverity;
        return a.listenerId.localeCompare(b.listenerId);
      }
    });
  }

  public async getMyAdminStatus(): Promise<AdminStatusSnapshot | null> {
    const results = await this.subscriptionFactory.runOneTimeQuery({
      sql: 'SELECT * FROM my_admin_status',
      getTable: (db) => db.my_admin_status,
      mapRow: (row) => this.mapAdminStatusRow(row as unknown as MyAdminStatusTableRow),
    });
    return results[0] ?? null;
  }

  public async getMyAdminActionResult(): Promise<AdminActionResult | null> {
    const results = await this.subscriptionFactory.runOneTimeQuery({
      sql: 'SELECT * FROM my_admin_action_result',
      getTable: (db) => db.my_admin_action_result,
      mapRow: (row) => this.mapAdminActionResultRow(row as unknown as MyAdminActionResultTableRow),
    });
    return results[0] ?? null;
  }

  public async subscribeToMyAdminStatus(
    options: { onUpdate: (status: AdminStatusSnapshot | null) => void }
  ): Promise<SubscriptionHandle> {
    return this.subscriptionFactory.createSingleRowSubscription({
      sql: 'SELECT * FROM my_admin_status',
      getTable: (db) => db.my_admin_status,
      mapRow: (row) => this.mapAdminStatusRow(row as unknown as MyAdminStatusTableRow),
    }, options.onUpdate);
  }

  public async subscribeToMyAdminActionResult(
    options: { onUpdate: (result: AdminActionResult | null) => void }
  ): Promise<SubscriptionHandle> {
    return this.subscriptionFactory.createSingleRowSubscription({
      sql: 'SELECT * FROM my_admin_action_result',
      getTable: (db) => db.my_admin_action_result,
      mapRow: (row) => this.mapAdminActionResultRow(row as unknown as MyAdminActionResultTableRow),
    }, options.onUpdate);
  }

  public async setMapTile(
    mapId: string,
    worldX: number,
    worldY: number,
    terrainType: string,
    biomeType: string
  ): Promise<void> {
    await this.reducerClient.callAndConfirm({
      reducerName: 'admin_set_map_tile',
      paramsType: reducers.adminSetMapTile.paramsType,
      args: {
        mapId,
        worldX,
        worldY,
        terrainType,
        biomeType
      },
      failureMessage: 'Failed to edit map tile'
    });
  }

  public async setMapBiomeRegion(
    mapId: string,
    worldX: number,
    worldY: number,
    width: number,
    height: number,
    biomeType: string
  ): Promise<void> {
    await this.reducerClient.callAndConfirm({
      reducerName: 'admin_set_map_biome_region',
      paramsType: reducers.adminSetMapBiomeRegion.paramsType,
      args: {
        mapId,
        worldX,
        worldY,
        width,
        height,
        biomeType
      },
      failureMessage: 'Failed to edit biome region'
    });
  }

  public async setMapDefaultBiome(mapId: string, biomeType: string): Promise<void> {
    await this.reducerClient.callAndConfirm({
      reducerName: 'admin_set_map_default_biome',
      paramsType: reducers.adminSetMapDefaultBiome.paramsType,
      args: {
        mapId,
        biomeType,
      },
      failureMessage: 'Failed to update map default terrain'
    });
  }

  private mapCatalogRow(row: AdminMapCatalogTableRow): AdminMapSummary {
    return {
      mapId: row.mapId,
      name: row.name,
      mapKind: row.mapKind,
      gridType: row.gridType,
      width: Number(row.width),
      height: Number(row.height),
      pvpEnabled: Boolean(row.pvpEnabled),
    };
  }

  private mapAdminStatusRow(row: MyAdminStatusTableRow): AdminStatusSnapshot {
    return {
      role: row.role,
      isAdmin: row.isAdmin,
      isSuperAdmin: row.isSuperAdmin,
    };
  }

  private mapAdminActionResultRow(row: MyAdminActionResultTableRow): AdminActionResult {
    return {
      actionKey: row.actionKey,
      status: row.status,
      message: row.message,
      updatedAt: Number(row.updatedAt ?? 0),
    };
  }

  private mapSpawnZoneRow(row: AdminSpawnZonesTableRow): AdminSpawnZoneRecord {
    return {
      zoneId: row.zoneId,
      name: row.name,
      mapId: row.mapId,
      minX: Number(row.minX),
      minY: Number(row.minY),
      maxX: Number(row.maxX),
      maxY: Number(row.maxY),
      spawnMinX: row.spawnMinX == null ? null : Number(row.spawnMinX),
      spawnMinY: row.spawnMinY == null ? null : Number(row.spawnMinY),
      spawnMaxX: row.spawnMaxX == null ? null : Number(row.spawnMaxX),
      spawnMaxY: row.spawnMaxY == null ? null : Number(row.spawnMaxY),
      allowBlockedSpawnTiles: Boolean(row.allowBlockedSpawnTiles),
    };
  }

  private mapSpawnZoneUpsertInput(input: SpawnZoneUpsertInput): Record<string, unknown> {
    return {
      ...input,
      spawnMinX: input.spawnMinX ?? null,
      spawnMinY: input.spawnMinY ?? null,
      spawnMaxX: input.spawnMaxX ?? null,
      spawnMaxY: input.spawnMaxY ?? null,
      allowBlockedSpawnTiles: input.allowBlockedSpawnTiles ?? false,
    };
  }

  private mapSpawnZoneCreateInput(input: SpawnZoneCreateInput): Record<string, unknown> {
    return {
      ...input,
      spawnMinX: input.spawnMinX ?? null,
      spawnMinY: input.spawnMinY ?? null,
      spawnMaxX: input.spawnMaxX ?? null,
      spawnMaxY: input.spawnMaxY ?? null,
      allowBlockedSpawnTiles: input.allowBlockedSpawnTiles ?? false,
    };
  }

  private mapSpawnRuleCreateInput(input: SpawnRuleCreateInput): Record<string, unknown> {
    return {
      ...input,
      intervalTicks: BigInt(input.intervalTicks),
    };
  }

  private mapSpawnRuleUpsertInput(input: SpawnRuleUpsertInput): Record<string, unknown> {
    return {
      ...input,
      intervalTicks: BigInt(input.intervalTicks),
    };
  }

  private mapSpawnRuleRow(row: AdminSpawnRulesTableRow): AdminSpawnRuleRecord {
    return {
      ruleId: row.ruleId,
      name: row.name,
      ownerKind: row.ownerKind,
      ownerId: row.ownerId,
      spawnKind: row.spawnKind,
      enabled: Boolean(row.enabled),
      intervalTicks: Number(row.intervalTicks),
      chancePerMille: Number(row.chancePerMille),
      maxAlivePerInstance: Number(row.maxAlivePerInstance),
      rulesJson: row.rulesJson,
      spawnedCount: Number(row.spawnedCount),
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
    };
  }

  private mapSpawnRuleBindingRow(row: AdminSpawnRuleBindingsTableRow): AdminSpawnRuleBindingRecord {
    return {
      bindingId: row.bindingId,
      ruleId: row.ruleId,
      zoneId: row.zoneId,
      enabled: Boolean(row.enabled),
      spawnedCount: Number(row.spawnedCount),
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
    };
  }

  private mapMapGroupRow(row: AdminSpawnMapGroupsTableRow): AdminMapGroupRecord {
    return {
      groupId: row.groupId,
      name: row.name,
      memberMapIds: Array.isArray(row.memberMapIds) ? row.memberMapIds.map(String) : [],
      updatedAt: Number(row.updatedAt ?? 0),
    };
  }

  private mapEventListenerRow(row: AdminEventListenersTableRow): AdminEventListenerRecord {
    return {
      listenerId: row.listenerId,
      ownerKind: row.ownerKind,
      ownerId: row.ownerId,
      handlerId: row.handlerId,
      eventType: this.variantName(row.eventType),
      phase: this.variantName(row.phase),
      instanceId: this.optionValue(row.instanceId),
      mapId: this.optionValue(row.mapId),
      x: this.optionNumber(row.x),
      y: this.optionNumber(row.y),
      radius: this.optionNumber(row.radius),
      enabled: Boolean(row.enabled),
      expiresTick: this.optionNumber(row.expiresTick),
      priority: Number(row.priority),
      metadataJson: row.metadataJson,
    };
  }

  private mapEventListenerAuditRow(row: AdminEventListenerAuditTableRow): AdminEventListenerAuditRecord {
    return {
      listenerId: row.listenerId,
      severity: row.severity,
      issue: row.issue,
    };
  }

  private variantName(value: unknown): string {
    if (typeof value === 'string') return value;
    if (value && typeof value === 'object') {
      const record = value as Record<string, unknown>;
      if (typeof record.tag === 'string') return record.tag;
      if (typeof record.kind === 'string') return record.kind;
      const key = Object.keys(record)[0];
      if (key) return key;
    }
    return String(value);
  }

  private optionValue(value: unknown): string | null {
    if (value == null) return null;
    if (typeof value === 'string') return value;
    if (value && typeof value === 'object') {
      const record = value as Record<string, unknown>;
      if ('some' in record) return this.optionValue(record.some);
      if ('Some' in record) return this.optionValue(record.Some);
      if ('value' in record) return this.optionValue(record.value);
      if ('none' in record || 'None' in record) return null;
    }
    return String(value);
  }

  private optionNumber(value: unknown): number | null {
    const raw = this.optionValue(value);
    if (raw == null || raw === '') return null;
    const numeric = Number(raw);
    return Number.isFinite(numeric) ? numeric : null;
  }
}
