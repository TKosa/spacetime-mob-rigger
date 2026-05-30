/** A single slot in an ItemGrid. Empty slots have item === null. */
export interface ItemSlot {
  /** Stable unique id within its grid (e.g. slotIndex as string, inventoryId) */
  id: string;
  item: {
    itemId?: string;
    metadata?: Record<string, unknown>;
    catalogMetadata?: Record<string, unknown>;
    emoji: string;
    imagePath?: string;
    displayName: string;
    quantity: number;
  } | null;
  /** Optional CSS class to apply to the slot element. */
  className?: string;
  /** Optional id to include in legacy drag payloads (e.g. inventory_id). */
  dragDataId?: string;
}

/**
 * Describes one allowed drag-transfer between two grids.
 * Source grid id → target grid id → callback with the two slot ids.
 * The callback is only fired when the target slot is empty.
 */
export interface GridTransferRule {
  from: string;  // grid id
  to: string;    // grid id
  /** Called with the id of the source slot and the id of the target (empty) slot. */
  onTransfer: (sourceSlotId: string, targetSlotId: string) => void;
}
