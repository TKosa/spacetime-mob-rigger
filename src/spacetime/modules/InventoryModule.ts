import type { Infer } from 'spacetimedb';
import { reducers, type DbConnection, type ErrorContext, type SubscriptionEventContext } from '../generated';
import AccessibleChestInventoryRow from '../generated/accessible_chest_inventory_table';
import CurrentMapObjectsRow from '../generated/current_map_objects_table';
import CurrentMapSceneObjectsRow from '../generated/current_map_scene_objects_table';
import CurrentMapHiddenObjectsRow from '../generated/current_map_hidden_objects_table';
import MyEquipmentRow from '../generated/my_equipment_table';
import MyInventoryRow from '../generated/my_inventory_table';
import MyItemBarRow from '../generated/my_item_bar_table';
import MyStorageRow from '../generated/my_storage_table';
import type { ConnectionManager } from '../core/ConnectionManager';
import type { ReducerClient } from '../core/ReducerClient';
import type { TableLike } from '../core/SubscriptionFactory';
import type {
  InventorySlotRecord,
  ItemBarSlotRecord,
  EquipmentSlotRecord,
  StorageSlotRecord,
  StorageSnapshot,
  MapObjectRecord,
  CurrentMapSceneObjectRecord,
  HiddenMapObjectRecord,
  ChestInventoryRecord,
  ActorInventoryRecord,
  CurrentChunkWindowObjectRecord,
  Logger
} from '../types';

type MyInventoryTableRow = Infer<typeof MyInventoryRow>;
type MyItemBarTableRow = Infer<typeof MyItemBarRow>;
type MyEquipmentTableRow = Infer<typeof MyEquipmentRow>;
type MyStorageTableRow = Infer<typeof MyStorageRow>;
type CurrentMapObjectsTableRow = Infer<typeof CurrentMapObjectsRow>;
type CurrentMapSceneObjectsTableRow = Infer<typeof CurrentMapSceneObjectsRow>;
type CurrentMapHiddenObjectsTableRow = Infer<typeof CurrentMapHiddenObjectsRow>;
type AccessibleChestInventoryTableRow = Infer<typeof AccessibleChestInventoryRow>;

export class InventoryModule {
  constructor(
    private readonly connectionManager: ConnectionManager,
    private readonly reducerClient: ReducerClient,
    private readonly logger: Logger = () => undefined
  ) { }

  public async fetchPlayerInventory(): Promise<InventorySlotRecord[]> {
    const connection = await this.connectionManager.ensureConnection();
    const rows = await this.runInventoryViewQuery(connection);

    return rows.map((slot) => ({
      inventoryId: slot.inventoryId,
      slotIndex: Number(slot.slotIndex ?? 0),
      itemId: slot.itemId,
      quantity: Number(slot.quantity ?? 0),
      tradeable: Boolean((slot as MyInventoryTableRow & { tradeable?: boolean | null }).tradeable ?? true),
      metadata: this.parseJson<Record<string, unknown>>(slot.metadataJson, {})
    }));
  }

  public async subscribeToInventory(
    onUpdate: (items: InventorySlotRecord[]) => void
  ): Promise<{ unsubscribe: () => void }> {
    const connection = await this.connectionManager.ensureConnection();
    const inventoryView = this.getMyInventoryTable(connection.db as unknown as Record<string, unknown>);

    const emitRows = (): void => {
      const rows = Array.from(inventoryView.iter()).map((slot) => ({
        inventoryId: slot.inventoryId,
        slotIndex: Number(slot.slotIndex ?? 0),
        itemId: slot.itemId,
        quantity: Number(slot.quantity ?? 0),
        tradeable: Boolean((slot as MyInventoryTableRow & { tradeable?: boolean | null }).tradeable ?? true),
        metadata: this.parseJson<Record<string, unknown>>(slot.metadataJson, {})
      }));
      // Sort by slot index for stable ordering
      rows.sort((a, b) => a.slotIndex - b.slotIndex);

      onUpdate(rows);
    };

    const handleChange = (): void => {
      emitRows();
    };

    inventoryView.onInsert(handleChange);
    inventoryView.onDelete(handleChange);
    inventoryView.onUpdate(handleChange);

    // Initial emit
    emitRows();

    const builder = connection.subscriptionBuilder();
    const sql = 'SELECT * FROM my_inventory';

    return new Promise((resolve, reject) => {
      let handle: ReturnType<typeof builder.subscribe> | null = null;
      let listenersRemoved = false;

      const cleanup = (): void => {
        if (listenersRemoved) return;
        listenersRemoved = true;
        inventoryView.removeOnInsert(handleChange);
        inventoryView.removeOnDelete(handleChange);
        inventoryView.removeOnUpdate(handleChange);
      };

      builder
        .onApplied(() => {
          try {
            emitRows();
            resolve({
              unsubscribe: () => {
                cleanup();
                handle?.unsubscribe();
              }
            });
          } catch (error) {
            cleanup();
            handle?.unsubscribe();
            reject(error as Error);
          }
        })
        .onError((ctx: ErrorContext) => {
          const error = ctx.event ?? new Error('Inventory subscription failed');
          cleanup();
          handle?.unsubscribe();
          reject(error);
        });

      handle = builder.subscribe(sql);
    });
  }

  public async fetchItemBar(): Promise<ItemBarSlotRecord[]> {
    const connection = await this.connectionManager.ensureConnection();
    const rows = await this.runItemBarViewQuery(connection);

    return rows.map((slot) => ({
      barIndex: Number(slot.barIndex ?? 0),
      inventoryId: slot.inventoryId,
      itemId: slot.itemId,
      quantity: Number(slot.quantity ?? 0),
      tradeable: Boolean((slot as MyItemBarTableRow & { tradeable?: boolean | null }).tradeable ?? true),
      metadata: this.parseJson<Record<string, unknown>>(slot.metadataJson, {})
    }));
  }

  public async subscribeToItemBar(
    onUpdate: (items: ItemBarSlotRecord[]) => void
  ): Promise<{ unsubscribe: () => void }> {
    const connection = await this.connectionManager.ensureConnection();
    const itemBarView = this.getMyItemBarTable(connection.db as unknown as Record<string, unknown>);

    const emitRows = (): void => {
      const rows = Array.from(itemBarView.iter()).map((slot) => ({
        barIndex: Number(slot.barIndex ?? 0),
        inventoryId: slot.inventoryId,
        itemId: slot.itemId,
        quantity: Number(slot.quantity ?? 0),
        tradeable: Boolean((slot as MyItemBarTableRow & { tradeable?: boolean | null }).tradeable ?? true),
        metadata: this.parseJson<Record<string, unknown>>(slot.metadataJson, {})
      }));
      rows.sort((a, b) => a.barIndex - b.barIndex);
      onUpdate(rows);
    };

    const handleChange = (): void => {
      emitRows();
    };

    itemBarView.onInsert(handleChange);
    itemBarView.onDelete(handleChange);
    itemBarView.onUpdate(handleChange);

    // Initial emit
    emitRows();

    const builder = connection.subscriptionBuilder();
    const sql = 'SELECT * FROM my_item_bar';

    return new Promise((resolve, reject) => {
      let handle: ReturnType<typeof builder.subscribe> | null = null;
      let listenersRemoved = false;

      const cleanup = (): void => {
        if (listenersRemoved) return;
        listenersRemoved = true;
        itemBarView.removeOnInsert(handleChange);
        itemBarView.removeOnDelete(handleChange);
        itemBarView.removeOnUpdate(handleChange);
      };

      builder
        .onApplied(() => {
          try {
            emitRows();
            resolve({
              unsubscribe: () => {
                cleanup();
                handle?.unsubscribe();
              }
            });
          } catch (error) {
            cleanup();
            handle?.unsubscribe();
            reject(error as Error);
          }
        })
        .onError((ctx: ErrorContext) => {
          const error = ctx.event ?? new Error('Item bar subscription failed');
          cleanup();
          handle?.unsubscribe();
          reject(error);
        });

      handle = builder.subscribe(sql);
    });
  }

  public async addToItemBar(inventoryId: string): Promise<void> {
    await this.reducerClient.callAndConfirm({
      reducerName: 'add_to_item_bar',
      paramsType: reducers.addToItemBar.paramsType,
      args: { inventoryId },
      failureMessage: 'Failed to add item to bar'
    });
  }

  public async removeFromItemBar(inventoryId: string): Promise<void> {
    await this.reducerClient.callAndConfirm({
      reducerName: 'remove_from_item_bar',
      paramsType: reducers.removeFromItemBar.paramsType,
      args: { inventoryId },
      failureMessage: 'Failed to remove item from bar'
    });
  }

  public async moveInventoryItem(inventoryId: string, targetSlotIndex: number): Promise<void> {
    await this.reducerClient.callAndConfirm({
      reducerName: 'move_inventory_item',
      paramsType: reducers.moveInventoryItem.paramsType,
      args: { inventoryId, targetSlotIndex },
      failureMessage: 'Failed to move inventory item'
    });
  }

  public async moveChestItem(objectId: string, fromSlotIndex: number, toSlotIndex: number): Promise<void> {
    await this.reducerClient.callAndConfirm({
      reducerName: 'move_chest_item',
      paramsType: reducers.moveChestItem.paramsType,
      args: { objectId, fromSlotIndex, toSlotIndex },
      failureMessage: 'Failed to move chest item'
    });
  }

  public async moveInventoryToChest(
    objectId: string,
    inventoryId: string,
    targetSlotIndex: number
  ): Promise<void> {
    await this.reducerClient.callAndConfirm({
      reducerName: 'move_inventory_to_chest',
      paramsType: reducers.moveInventoryToChest.paramsType,
      args: { objectId, inventoryId, targetSlotIndex },
      failureMessage: 'Failed to move inventory item to chest'
    });
  }

  public async takeItemFromChest(objectId: string, slotIndex: number): Promise<void> {
    await this.reducerClient.callAndConfirm({
      reducerName: 'take_item_from_chest',
      paramsType: reducers.takeItemFromChest.paramsType,
      args: { objectId, slotIndex },
      failureMessage: 'Failed to take chest item'
    });
  }

  public async takeItemFromChestToSlot(
    objectId: string,
    chestSlotIndex: number,
    playerSlotIndex: number
  ): Promise<void> {
    await this.reducerClient.callAndConfirm({
      reducerName: 'take_item_from_chest_to_slot',
      paramsType: reducers.takeItemFromChestToSlot.paramsType,
      args: { objectId, chestSlotIndex, playerSlotIndex },
      failureMessage: 'Failed to take chest item to slot'
    });
  }

  public async splitInventoryItem(inventoryId: string, splitQuantity: number): Promise<void> {
    await this.reducerClient.callAndConfirm({
      reducerName: 'split_inventory_item',
      paramsType: reducers.splitInventoryItem.paramsType,
      args: { inventoryId, splitQuantity },
      failureMessage: 'Failed to split inventory item'
    });
  }

  public async splitChestItem(objectId: string, slotIndex: number, splitQuantity: number): Promise<void> {
    await this.reducerClient.callAndConfirm({
      reducerName: 'split_chest_item',
      paramsType: reducers.splitChestItem.paramsType,
      args: { objectId, slotIndex, splitQuantity },
      failureMessage: 'Failed to split chest item'
    });
  }

  public async dropInventoryItemOnGround(inventoryId: string): Promise<void> {
    await this.reducerClient.callAndConfirm({
      reducerName: 'drop_inventory_item_on_ground',
      paramsType: reducers.dropInventoryItemOnGround.paramsType,
      args: { inventoryId },
      failureMessage: 'Failed to drop inventory item'
    });
  }

  public async subscribeToEquipment(
    onUpdate: (slots: EquipmentSlotRecord[]) => void
  ): Promise<{ unsubscribe: () => void }> {
    const connection = await this.connectionManager.ensureConnection();
    const equipmentView = this.getMyEquipmentTable(connection.db as unknown as Record<string, unknown>);

    const emitRows = (): void => {
      const rows = Array.from(equipmentView.iter()).map((slot) => ({
        slotName: slot.slotName,
        inventoryId: slot.inventoryId,
        itemId: slot.itemId,
        quantity: Number(slot.quantity ?? 0),
        tradeable: Boolean((slot as MyEquipmentTableRow & { tradeable?: boolean | null }).tradeable ?? true),
        metadata: this.parseJson<Record<string, unknown>>(slot.metadataJson, {})
      }));
      rows.sort((a, b) => a.slotName.localeCompare(b.slotName));
      onUpdate(rows);
    };

    const handleChange = (): void => { emitRows(); };
    equipmentView.onInsert(handleChange);
    equipmentView.onDelete(handleChange);
    equipmentView.onUpdate(handleChange);
    try {
      emitRows();
    } catch (err) {
      equipmentView.removeOnInsert(handleChange);
      equipmentView.removeOnDelete(handleChange);
      equipmentView.removeOnUpdate(handleChange);
      throw err;
    }

    const builder = connection.subscriptionBuilder();
    const sql = 'SELECT * FROM my_equipment';

    return new Promise((resolve, reject) => {
      let handle: ReturnType<typeof builder.subscribe> | null = null;
      let listenersRemoved = false;

      const cleanup = (): void => {
        if (listenersRemoved) return;
        listenersRemoved = true;
        equipmentView.removeOnInsert(handleChange);
        equipmentView.removeOnDelete(handleChange);
        equipmentView.removeOnUpdate(handleChange);
      };

      builder
        .onApplied(() => {
          try {
            emitRows();
            resolve({
              unsubscribe: () => {
                cleanup();
                handle?.unsubscribe();
              }
            });
          } catch (error) {
            cleanup();
            handle?.unsubscribe();
            reject(error as Error);
          }
        })
        .onError((ctx: ErrorContext) => {
          const error = ctx.event ?? new Error('Equipment subscription failed');
          cleanup();
          handle?.unsubscribe();
          reject(error);
        });

      handle = builder.subscribe(sql);
    });
  }

  public async subscribeToStorage(
    onUpdate: (snapshot: StorageSnapshot) => void
  ): Promise<{ unsubscribe: () => void }> {
    const connection = await this.connectionManager.ensureConnection();
    const storageView = this.getMyStorageTable(connection.db as unknown as Record<string, unknown>);

    const emitRows = (): void => {
      const viewRows = Array.from(storageView.iter());
      const rows = viewRows.map((slot) => ({
        storageId: slot.storageId,
        slotIndex: Number(slot.slotIndex ?? 0),
        itemId: slot.itemId,
        quantity: Number(slot.quantity ?? 0),
        tradeable: Boolean((slot as MyStorageTableRow & { tradeable?: boolean | null }).tradeable ?? true),
        metadata: this.parseJson<Record<string, unknown>>(slot.metadataJson, {}),
      }));
      rows.sort((a, b) => a.slotIndex - b.slotIndex);
      onUpdate({ slots: rows });
    };

    const handleChange = (): void => { emitRows(); };
    storageView.onInsert(handleChange);
    storageView.onDelete(handleChange);
    storageView.onUpdate(handleChange);

    const builder = connection.subscriptionBuilder();
    const sql = 'SELECT * FROM my_storage';

    return new Promise((resolve, reject) => {
      let handle: ReturnType<typeof builder.subscribe> | null = null;
      let listenersRemoved = false;

      const cleanup = (): void => {
        if (listenersRemoved) return;
        listenersRemoved = true;
        storageView.removeOnInsert(handleChange);
        storageView.removeOnDelete(handleChange);
        storageView.removeOnUpdate(handleChange);
      };

      builder
        .onApplied(() => {
          try {
            emitRows();
            resolve({
              unsubscribe: () => {
                cleanup();
                handle?.unsubscribe();
              }
            });
          } catch (error) {
            cleanup();
            handle?.unsubscribe();
            reject(error as Error);
          }
        })
        .onError((ctx: ErrorContext) => {
          const error = ctx.event ?? new Error('Storage subscription failed');
          cleanup();
          handle?.unsubscribe();
          reject(error);
        });

      handle = builder.subscribe(sql);
    });
  }

  public async equipItem(slotName: string, inventoryId: string): Promise<void> {
    await this.reducerClient.callAndConfirm({
      reducerName: 'equip_item',
      paramsType: reducers.equipItem.paramsType,
      args: { slotName, inventoryId },
      failureMessage: 'Failed to equip item'
    });
  }

  public async unequipItem(slotName: string): Promise<void> {
    await this.reducerClient.callAndConfirm({
      reducerName: 'unequip_item',
      paramsType: reducers.unequipItem.paramsType,
      args: { slotName },
      failureMessage: 'Failed to unequip item'
    });
  }

  public async moveInventoryToStorage(inventoryId: string, targetSlotIndex: number): Promise<void> {
    await this.reducerClient.callAndConfirm({
      reducerName: 'move_inventory_to_storage',
      paramsType: reducers.moveInventoryToStorage.paramsType,
      args: { inventoryId, targetSlotIndex },
      failureMessage: 'Failed to move inventory item to storage'
    });
  }

  public async moveStorageToInventory(storageId: string, targetSlotIndex: number): Promise<void> {
    await this.reducerClient.callAndConfirm({
      reducerName: 'move_storage_to_inventory',
      paramsType: reducers.moveStorageToInventory.paramsType,
      args: { storageId, targetSlotIndex },
      failureMessage: 'Failed to move storage item to inventory'
    });
  }

  public async moveStorageItem(storageId: string, targetSlotIndex: number): Promise<void> {
    await this.reducerClient.callAndConfirm({
      reducerName: 'move_storage_item',
      paramsType: reducers.moveStorageItem.paramsType,
      args: { storageId, targetSlotIndex },
      failureMessage: 'Failed to move storage item'
    });
  }

  public async subscribeToMapObjects(
    onUpdate: (objects: MapObjectRecord[]) => void
  ): Promise<{ unsubscribe: () => void }> {
    const connection = await this.connectionManager.ensureConnection();
    const table = this.getCurrentMapObjectsTable(connection.db as unknown as Record<string, unknown>);

    const emitRows = (): void => {
      const rows = Array.from(table.iter()).map((row: CurrentMapObjectsTableRow) =>
        this.mapRuntimeObjectRow(row)
      );
      onUpdate(rows);
    };

    const handleChange = (): void => { emitRows(); };

    table.onInsert(handleChange);
    table.onDelete(handleChange);
    table.onUpdate(handleChange);

    emitRows();

    const builder = connection.subscriptionBuilder();
    const sql = 'SELECT * FROM current_map_objects';

    return new Promise((resolve, reject) => {
      let handle: ReturnType<typeof builder.subscribe> | null = null;
      let listenersRemoved = false;

      const cleanup = (): void => {
        if (listenersRemoved) return;
        listenersRemoved = true;
        table.removeOnInsert(handleChange);
        table.removeOnDelete(handleChange);
        table.removeOnUpdate(handleChange);
      };

      builder
        .onApplied(() => {
          try {
            emitRows();
            resolve({
              unsubscribe: () => {
                cleanup();
                handle?.unsubscribe();
              }
            });
          } catch (error) {
            cleanup();
            handle?.unsubscribe();
            reject(error as Error);
          }
        })
        .onError((ctx: ErrorContext) => {
          const error = ctx.event ?? new Error('Runtime object subscription failed');
          cleanup();
          handle?.unsubscribe();
          reject(error);
        });

      handle = builder.subscribe(sql);
    });
  }

  public async subscribeToMapSceneObjects(
    onUpdate: (objects: CurrentMapSceneObjectRecord[]) => void
  ): Promise<{ unsubscribe: () => void }> {
    const connection = await this.connectionManager.ensureConnection();
    const table = this.getCurrentMapSceneObjectsTable(connection.db as unknown as Record<string, unknown>);

    const emitRows = (): void => {
      const rows = Array.from(table.iter())
        .map((row: CurrentMapSceneObjectsTableRow) => {
          const rowAny = row as any;
          return {
            ...this.mapRuntimeObjectRow(row as unknown as CurrentMapObjectsTableRow),
            sceneId: String(rowAny.sceneId ?? ''),
            role: String(rowAny.role ?? ''),
            portalId: rowAny.portalId == null ? null : String(rowAny.portalId),
            sourceMapId: rowAny.sourceMapId == null ? null : String(rowAny.sourceMapId),
            sourcePortalX: rowAny.sourcePortalX == null ? null : Number(rowAny.sourcePortalX),
            sourcePortalY: rowAny.sourcePortalY == null ? null : Number(rowAny.sourcePortalY),
            direction: rowAny.direction == null ? null : String(rowAny.direction),
            mapId: String(rowAny.mapId ?? ''),
            instanceId: String(rowAny.instanceId ?? ''),
            originX: Number(rowAny.originX ?? 0),
            originY: Number(rowAny.originY ?? 0),
            worldX: Number(rowAny.worldX ?? rowAny.x ?? 0),
            worldY: Number(rowAny.worldY ?? rowAny.y ?? 0),
          };
        })
        .sort((left, right) => {
          const sceneOrder = left.sceneId.localeCompare(right.sceneId);
          return sceneOrder === 0 ? left.objectId.localeCompare(right.objectId) : sceneOrder;
        });
      onUpdate(rows);
    };

    const handleChange = (): void => { emitRows(); };

    table.onInsert(handleChange);
    table.onDelete(handleChange);
    table.onUpdate(handleChange);

    emitRows();

    const builder = connection.subscriptionBuilder();
    const sql = 'SELECT * FROM current_map_scene_objects';

    return new Promise((resolve, reject) => {
      let handle: ReturnType<typeof builder.subscribe> | null = null;
      let listenersRemoved = false;

      const cleanup = (): void => {
        if (listenersRemoved) return;
        listenersRemoved = true;
        table.removeOnInsert(handleChange);
        table.removeOnDelete(handleChange);
        table.removeOnUpdate(handleChange);
      };

      builder
        .onApplied(() => {
          try {
            emitRows();
            resolve({
              unsubscribe: () => {
                cleanup();
                handle?.unsubscribe();
              }
            });
          } catch (error) {
            cleanup();
            handle?.unsubscribe();
            reject(error as Error);
          }
        })
        .onError((ctx: ErrorContext) => {
          const error = ctx.event ?? new Error('Map scene object subscription failed');
          cleanup();
          handle?.unsubscribe();
          reject(error);
        });

      handle = builder.subscribe(sql);
    });
  }

  public async subscribeToChunkWindowObjects(
    onUpdate: (objects: CurrentChunkWindowObjectRecord[]) => void
  ): Promise<{ unsubscribe: () => void }> {
    const connection = await this.connectionManager.ensureConnection();
    const table = this.getCurrentChunkWindowObjectsTable(connection.db as unknown as Record<string, unknown>);

    const emitRows = (): void => {
      const rows = Array.from(table.iter())
        .map((row: Record<string, unknown>) => {
          const rowAny = row as Record<string, unknown>;
          const chunkX = Number(rowAny.chunkX ?? rowAny.chunk_x ?? 0);
          const chunkY = Number(rowAny.chunkY ?? rowAny.chunk_y ?? 0);
          const localX = Number(rowAny.localX ?? rowAny.local_x ?? 0);
          const localY = Number(rowAny.localY ?? rowAny.local_y ?? 0);
          return {
            objectId: String(rowAny.objectId ?? rowAny.object_id ?? ''),
            objectType: String(rowAny.objectTypeId ?? rowAny.object_type_id ?? ''),
            assetId: String(rowAny.assetId ?? rowAny.asset_id ?? ''),
            appearance: String(rowAny.objectAppearanceId ?? rowAny.object_appearance_id ?? ''),
            x: localX,
            y: localY,
            offsetX: Number(rowAny.offsetX ?? rowAny.offset_x ?? 0),
            offsetY: Number(rowAny.offsetY ?? rowAny.offset_y ?? 0),
            stretchX: Number(rowAny.stretchX ?? rowAny.stretch_x ?? 1),
            stretchY: Number(rowAny.stretchY ?? rowAny.stretch_y ?? 1),
            flipHorizontal: (rowAny.flipHorizontal ?? rowAny.flip_horizontal) === true,
            flipVertical: (rowAny.flipVertical ?? rowAny.flip_vertical) === true,
            rotationSteps: Number(rowAny.rotationSteps ?? rowAny.rotation_steps ?? 0),
            layer: String(rowAny.layer ?? 'objects'),
            isHidden: (rowAny.isHidden ?? rowAny.is_hidden) === true,
            metadataJson: String(rowAny.metadataJson ?? rowAny.metadata_json ?? '{}'),
            sortOrder: Number(rowAny.sortOrder ?? rowAny.sort_order ?? 0),
            mapId: String(rowAny.mapId ?? rowAny.map_id ?? ''),
            instanceId: String(rowAny.instanceId ?? rowAny.instance_id ?? ''),
            role: String(rowAny.role ?? 'adjacent'),
            chunkX,
            chunkY,
            localX,
            localY,
            worldX: Number(rowAny.worldX ?? rowAny.world_x ?? ((chunkX * 32) + localX)),
            worldY: Number(rowAny.worldY ?? rowAny.world_y ?? ((chunkY * 32) + localY)),
          } satisfies CurrentChunkWindowObjectRecord;
        })
        .sort((left, right) => {
          const yOrder = left.worldY - right.worldY;
          if (yOrder !== 0) return yOrder;
          const xOrder = left.worldX - right.worldX;
          if (xOrder !== 0) return xOrder;
          return left.objectId.localeCompare(right.objectId);
        });
      onUpdate(rows);
    };

    const handleChange = (): void => { emitRows(); };
    table.onInsert(handleChange);
    table.onDelete(handleChange);
    table.onUpdate(handleChange);
    emitRows();

    const builder = connection.subscriptionBuilder();
    const sql = 'SELECT * FROM current_chunk_window_objects';

    return new Promise((resolve, reject) => {
      let handle: ReturnType<typeof builder.subscribe> | null = null;
      let listenersRemoved = false;

      const cleanup = (): void => {
        if (listenersRemoved) return;
        listenersRemoved = true;
        table.removeOnInsert(handleChange);
        table.removeOnDelete(handleChange);
        table.removeOnUpdate(handleChange);
      };

      builder
        .onApplied(() => {
          try {
            emitRows();
            resolve({
              unsubscribe: () => {
                cleanup();
                handle?.unsubscribe();
              }
            });
          } catch (error) {
            cleanup();
            handle?.unsubscribe();
            reject(error as Error);
          }
        })
        .onError((ctx: ErrorContext) => {
          const error = ctx.event ?? new Error('Chunk window object subscription failed');
          cleanup();
          handle?.unsubscribe();
          reject(error);
        });

      handle = builder.subscribe(sql);
    });
  }

  public async subscribeToHiddenMapObjects(
    onUpdate: (objects: HiddenMapObjectRecord[]) => void
  ): Promise<{ unsubscribe: () => void }> {
    const connection = await this.connectionManager.ensureConnection();
    const table = this.getCurrentMapHiddenObjectsTable(connection.db as unknown as Record<string, unknown>);

    const emitRows = (): void => {
      const rows = Array.from(table.iter()).map((row: CurrentMapHiddenObjectsTableRow) => ({
        objectId: row.objectId,
        appearance: row.objectAppearanceId,
        x: row.x,
        y: row.y,
      }));
      onUpdate(rows);
    };

    const handleChange = (): void => { emitRows(); };

    table.onInsert(handleChange);
    table.onDelete(handleChange);
    table.onUpdate(handleChange);

    emitRows();

    const builder = connection.subscriptionBuilder();
    const sql = 'SELECT * FROM current_map_hidden_objects';

    return new Promise((resolve, reject) => {
      let handle: ReturnType<typeof builder.subscribe> | null = null;
      let listenersRemoved = false;

      const cleanup = (): void => {
        if (listenersRemoved) return;
        listenersRemoved = true;
        table.removeOnInsert(handleChange);
        table.removeOnDelete(handleChange);
        table.removeOnUpdate(handleChange);
      };

      builder
        .onApplied(() => {
          try {
            emitRows();
            resolve({
              unsubscribe: () => {
                cleanup();
                handle?.unsubscribe();
              }
            });
          } catch (error) {
            cleanup();
            handle?.unsubscribe();
            reject(error as Error);
          }
        })
        .onError((ctx: ErrorContext) => {
          const error = ctx.event ?? new Error('Hidden map object subscription failed');
          cleanup();
          handle?.unsubscribe();
          reject(error);
        });

      handle = builder.subscribe(sql);
    });
  }

  public async subscribeToChestInventory(
    onUpdate: (rows: ChestInventoryRecord[]) => void
  ): Promise<{ unsubscribe: () => void }> {
    const connection = await this.connectionManager.ensureConnection();
    const table = this.getAccessibleChestInventoryTable(connection.db as unknown as Record<string, unknown>);

    const emitRows = (): void => {
      const rows = Array.from(table.iter()).map((row: AccessibleChestInventoryTableRow) => ({
        entryId: row.entryId,
        objectId: row.objectId,
        slotIndex: row.slotIndex,
        itemId: row.itemId,
        quantity: row.quantity,
        metadataJson: row.metadataJson,
      }));
      onUpdate(rows);
    };

    const handleChange = (): void => { emitRows(); };

    table.onInsert(handleChange);
    table.onDelete(handleChange);
    table.onUpdate(handleChange);

    emitRows();

    const builder = connection.subscriptionBuilder();
    const sql = 'SELECT * FROM accessible_chest_inventory';

    return new Promise((resolve, reject) => {
      let handle: ReturnType<typeof builder.subscribe> | null = null;
      let listenersRemoved = false;

      const cleanup = (): void => {
        if (listenersRemoved) return;
        listenersRemoved = true;
        table.removeOnInsert(handleChange);
        table.removeOnDelete(handleChange);
        table.removeOnUpdate(handleChange);
      };

      builder
        .onApplied(() => {
          try {
            emitRows();
            resolve({
              unsubscribe: () => {
                cleanup();
                handle?.unsubscribe();
              }
            });
          } catch (error) {
            cleanup();
            handle?.unsubscribe();
            reject(error as Error);
          }
        })
        .onError((ctx: ErrorContext) => {
          const error = ctx.event ?? new Error('Chest inventory subscription failed');
          cleanup();
          handle?.unsubscribe();
          reject(error);
        });

      handle = builder.subscribe(sql);
    });
  }

  public async fetchVisibleActorInventory(): Promise<ActorInventoryRecord[]> {
    const connection = await this.connectionManager.ensureConnection();
    const sql = 'SELECT * FROM visible_actor_inventory';
    const builder = connection.subscriptionBuilder();

    return new Promise((resolve, reject) => {
      let handle: ReturnType<typeof builder.subscribe> | null = null;
      let settled = false;

      const mapRows = (): ActorInventoryRecord[] => {
        const table = (connection.db as unknown as Record<string, { iter(): Iterable<Record<string, unknown>> }>)
          .visibleActorInventory
          ?? (connection.db as unknown as Record<string, { iter(): Iterable<Record<string, unknown>> }>)
            .visible_actor_inventory;
        if (!table) return [];
        return Array.from(table.iter()).map((row) => {
          const rowAny = row as Record<string, unknown>;
          return {
            actorId: String(rowAny.actorId ?? rowAny.actor_id ?? ''),
            ownerKind: String(rowAny.ownerKind ?? rowAny.owner_kind ?? ''),
            slotIndex: Number(rowAny.slotIndex ?? rowAny.slot_index ?? 0),
            itemId: String(rowAny.itemId ?? rowAny.item_id ?? ''),
            quantity: Number(rowAny.quantity ?? 0),
            metadata: this.parseJson<Record<string, unknown>>(
              typeof rowAny.metadataJson === 'string'
                ? rowAny.metadataJson
                : (typeof rowAny.metadata_json === 'string' ? rowAny.metadata_json : '{}'),
              {}
            ),
          };
        });
      };

      builder
        .onApplied(() => {
          if (settled) return;
          settled = true;
          const rows = mapRows();
          if (handle?.unsubscribeThen) {
            handle.unsubscribeThen(() => resolve(rows));
          } else {
            handle?.unsubscribe();
            resolve(rows);
          }
        })
        .onError((ctx: ErrorContext) => {
          if (settled) return;
          settled = true;
          handle?.unsubscribe();
          reject(ctx.event ?? new Error('visible_actor_inventory query failed'));
        });
      handle = builder.subscribe(sql);
    });
  }

  private async runInventoryViewQuery(
    connection: DbConnection
  ): Promise<Array<{ inventoryId: string; slotIndex: number; itemId: string; quantity: number; metadataJson: string }>> {
    const sql = 'SELECT * FROM my_inventory';

    return new Promise((resolve, reject) => {
      const builder = connection.subscriptionBuilder();
      type Handle = ReturnType<typeof builder.subscribe>;
      let handle: Handle | null = null;
      let settled = false;

      builder
        .onApplied((ctx: SubscriptionEventContext) => {
          try {
            const rows = Array.from(
              this.getMyInventoryTable(ctx.db as unknown as Record<string, unknown>).iter()
            ).map((row: MyInventoryTableRow) => ({
              inventoryId: row.inventoryId,
              slotIndex: Number(row.slotIndex ?? 0),
              itemId: row.itemId,
              quantity: Number(row.quantity ?? 0),
              metadataJson: row.metadataJson
            }));
            settled = true;
            if (handle?.unsubscribeThen) {
              handle.unsubscribeThen(() => resolve(rows));
            } else {
              handle?.unsubscribe();
              resolve(rows);
            }
          } catch (error) {
            settled = true;
            handle?.unsubscribe();
            reject(error as Error);
          }
        })
        .onError((ctx: ErrorContext) => {
          if (!settled) {
            settled = true;
            handle?.unsubscribe();
            reject(ctx.event ?? new Error('Inventory query failed'));
          }
        });

      handle = builder.subscribe(sql);
    });
  }

  private async runItemBarViewQuery(
    connection: DbConnection
  ): Promise<Array<{ barIndex: number; inventoryId: string; itemId: string; quantity: number; metadataJson: string }>> {
    const sql = 'SELECT * FROM my_item_bar';

    return new Promise((resolve, reject) => {
      const builder = connection.subscriptionBuilder();
      type Handle = ReturnType<typeof builder.subscribe>;
      let handle: Handle | null = null;
      let settled = false;

      builder
        .onApplied((ctx: SubscriptionEventContext) => {
          try {
            const rows = Array.from(
              this.getMyItemBarTable(ctx.db as unknown as Record<string, unknown>).iter()
            ).map((row: MyItemBarTableRow) => ({
              barIndex: Number(row.barIndex ?? 0),
              inventoryId: row.inventoryId,
              itemId: row.itemId,
              quantity: Number(row.quantity ?? 0),
              metadataJson: row.metadataJson
            }));
            settled = true;
            if (handle?.unsubscribeThen) {
              handle.unsubscribeThen(() => resolve(rows));
            } else {
              handle?.unsubscribe();
              resolve(rows);
            }
          } catch (error) {
            settled = true;
            handle?.unsubscribe();
            reject(error as Error);
          }
        })
        .onError((ctx: ErrorContext) => {
          if (!settled) {
            settled = true;
            handle?.unsubscribe();
            reject(ctx.event ?? new Error('Item bar query failed'));
          }
        });

      handle = builder.subscribe(sql);
    });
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

  private mapRuntimeObjectRow(row: CurrentMapObjectsTableRow): MapObjectRecord {
    return {
      objectId: row.objectId,
      objectType: row.objectTypeId,
      assetId: row.assetId,
      appearance: row.objectAppearanceId,
      x: row.x,
      y: row.y,
      offsetX: row.offsetX,
      offsetY: row.offsetY,
      stretchX: row.stretchX,
      stretchY: row.stretchY,
      flipHorizontal: row.flipHorizontal === true,
      flipVertical: row.flipVertical === true,
      rotationSteps: Number(row.rotationSteps ?? 0),
      layer: row.layer ?? 'objects',
      isHidden: row.isHidden === true,
      metadataJson: row.metadataJson,
      sortOrder: Number(row.sortOrder ?? 0),
    };
  }

  private getCurrentMapSceneObjectsTable(
    db: Record<string, unknown>
  ): TableLike<CurrentMapSceneObjectsTableRow> {
    return this.getGeneratedTable(
      db,
      'currentMapSceneObjects',
      'current_map_scene_objects',
      'current_map_scene_objects'
    );
  }

  private getCurrentChunkWindowObjectsTable(
    db: Record<string, unknown>
  ): TableLike<Record<string, unknown>> {
    return this.getGeneratedTable(
      db,
      'currentChunkWindowObjects',
      'current_chunk_window_objects',
      'current_chunk_window_objects'
    );
  }

  private getMyInventoryTable(db: Record<string, unknown>): TableLike<MyInventoryTableRow> {
    return this.getGeneratedTable(db, 'myInventory', 'my_inventory', 'my_inventory');
  }

  private getMyItemBarTable(db: Record<string, unknown>): TableLike<MyItemBarTableRow> {
    return this.getGeneratedTable(db, 'myItemBar', 'my_item_bar', 'my_item_bar');
  }

  private getMyEquipmentTable(db: Record<string, unknown>): TableLike<MyEquipmentTableRow> {
    return this.getGeneratedTable(db, 'myEquipment', 'my_equipment', 'my_equipment');
  }

  private getMyStorageTable(db: Record<string, unknown>): TableLike<MyStorageTableRow> {
    return this.getGeneratedTable(db, 'myStorage', 'my_storage', 'my_storage');
  }

  private getCurrentMapObjectsTable(db: Record<string, unknown>): TableLike<CurrentMapObjectsTableRow> {
    return this.getGeneratedTable(db, 'currentMapObjects', 'current_map_objects', 'current_map_objects');
  }

  private getCurrentMapHiddenObjectsTable(
    db: Record<string, unknown>
  ): TableLike<CurrentMapHiddenObjectsTableRow> {
    return this.getGeneratedTable(
      db,
      'currentMapHiddenObjects',
      'current_map_hidden_objects',
      'current_map_hidden_objects'
    );
  }

  private getAccessibleChestInventoryTable(
    db: Record<string, unknown>
  ): TableLike<AccessibleChestInventoryTableRow> {
    return this.getGeneratedTable(
      db,
      'accessibleChestInventory',
      'accessible_chest_inventory',
      'accessible_chest_inventory'
    );
  }

  private getGeneratedTable<TRow>(
    db: Record<string, unknown>,
    camelCaseName: string,
    snakeCaseName: string,
    viewName: string
  ): TableLike<TRow> {
    const table = (db[camelCaseName] ?? db[snakeCaseName]) as TableLike<TRow> | undefined;
    if (!table) {
      throw new Error(`${viewName} view accessor is unavailable in generated bindings`);
    }
    return table;
  }
}
