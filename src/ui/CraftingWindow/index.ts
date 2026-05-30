import type { SpaceTimeClient } from '../../spacetime/SpaceTimeClient';
import { createWindowFrame, windowId } from '../windowing';
import { createItemIconElement } from '../itemIcons';

interface StagedSlot {
  instanceId: string;
  itemId: string;
  quantity: number;
  displayName: string;
}

interface CraftResultEntry {
  itemId: string;
  quantity: number;
}

type Connection = Awaited<ReturnType<SpaceTimeClient['ensureConnection']>>;

class CraftingWindowInstance {
  private readonly panel: HTMLDivElement;
  private readonly frame: ReturnType<typeof createWindowFrame>;
  private readonly stagedList: HTMLDivElement;
  private readonly outputList: HTMLDivElement;
  private readonly inventoryList: HTMLDivElement;
  private readonly craftBtn: HTMLButtonElement;
  private readonly refreshBtn: HTMLButtonElement;
  private readonly statusEl: HTMLDivElement;

  private staged: StagedSlot[] = [];
  private accumulatedOutputs: CraftResultEntry[] = [];
  private cleanupFns: Array<() => void> = [];
  private isDestroyed = false;
  private isCrafting = false;

  constructor(
    private readonly client: SpaceTimeClient,
    public readonly objectId: string,
    public readonly stationType: string,
    private readonly onDestroy: (instance: CraftingWindowInstance) => void,
    windowInstanceId: number,
  ) {
    this.panel = document.createElement('div');
    this.panel.className = 'window-container';
    Object.assign(this.panel.style, {
      position: 'fixed',
      maxWidth: '90vw',
      maxHeight: '90vh',
    });

    const header = document.createElement('div');
    header.className = 'window-header';

    const title = document.createElement('div');
    title.className = 'window-header-title';
    title.textContent = this.formatStationType(stationType);
    title.style.color = '#c8a951';

    const resizeHandle = document.createElement('div');
    resizeHandle.className = 'window-resize-handle';
    resizeHandle.innerHTML = '<svg width="10" height="10" viewBox="0 0 10 10" style="pointer-events: none;"><path d="M10 0 L10 10 L0 10 Z" fill="#9ca3af" /></svg>';

    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'inventory-close';
    closeBtn.textContent = '×';

    header.appendChild(title);
    header.appendChild(resizeHandle);
    header.appendChild(closeBtn);

    const body = document.createElement('div');
    body.className = 'window-content';
    Object.assign(body.style, {
      display: 'flex',
      flexDirection: 'column',
      gap: '10px',
      overflow: 'hidden',
      minHeight: '0',
    });

    // Top row: staged inputs + craft results
    const topRow = document.createElement('div');
    Object.assign(topRow.style, {
      display: 'grid',
      gridTemplateColumns: '1fr 1fr',
      gap: '10px',
      minHeight: '0',
    });

    this.stagedList = this.buildSection('Staged Inputs', topRow, '#60a5fa', 'Click items below to stage');
    this.outputList = this.buildSection('Craft Results', topRow, '#4ade80', 'No crafts yet this session');

    // Status + craft button row
    const craftRow = document.createElement('div');
    Object.assign(craftRow.style, {
      display: 'flex',
      alignItems: 'center',
      gap: '10px',
    });

    this.statusEl = document.createElement('div');
    Object.assign(this.statusEl.style, {
      flex: '1',
      fontSize: '11px',
      color: '#94a3b8',
      minHeight: '16px',
    });

    this.craftBtn = document.createElement('button');
    this.craftBtn.type = 'button';
    this.craftBtn.textContent = 'Craft';
    Object.assign(this.craftBtn.style, {
      padding: '6px 18px',
      background: '#1e40af',
      color: '#e2e8f0',
      border: '1px solid #3b82f6',
      borderRadius: '4px',
      cursor: 'pointer',
      fontSize: '13px',
      fontWeight: '600',
    });
    this.craftBtn.addEventListener('mouseenter', () => {
      if (!this.craftBtn.disabled) this.craftBtn.style.background = '#1d4ed8';
    });
    this.craftBtn.addEventListener('mouseleave', () => {
      if (!this.craftBtn.disabled) this.craftBtn.style.background = '#1e40af';
    });

    this.refreshBtn = document.createElement('button');
    this.refreshBtn.type = 'button';
    this.refreshBtn.textContent = 'Refresh';
    Object.assign(this.refreshBtn.style, {
      padding: '6px 14px',
      background: '#334155',
      color: '#e2e8f0',
      border: '1px solid #475569',
      borderRadius: '4px',
      cursor: 'pointer',
      fontSize: '13px',
      fontWeight: '600',
    });
    this.refreshBtn.addEventListener('mouseenter', () => {
      this.refreshBtn.style.background = '#475569';
    });
    this.refreshBtn.addEventListener('mouseleave', () => {
      this.refreshBtn.style.background = '#334155';
    });

    craftRow.appendChild(this.statusEl);
    craftRow.appendChild(this.refreshBtn);
    craftRow.appendChild(this.craftBtn);

    // Inventory section
    const invLabel = document.createElement('div');
    Object.assign(invLabel.style, {
      fontSize: '11px',
      fontWeight: '600',
      color: '#94a3b8',
      textTransform: 'uppercase',
      letterSpacing: '0.05em',
    });
    invLabel.textContent = 'Your Inventory — click to stage';

    this.inventoryList = document.createElement('div');
    Object.assign(this.inventoryList.style, {
      display: 'flex',
      flexWrap: 'wrap',
      gap: '4px',
      maxHeight: '120px',
      overflowY: 'auto',
      padding: '4px 0',
    });

    body.appendChild(topRow);
    body.appendChild(craftRow);
    body.appendChild(invLabel);
    body.appendChild(this.inventoryList);

    this.panel.appendChild(header);
    this.panel.appendChild(body);
    document.body.appendChild(this.panel);

    const defaultSize = { width: 480, height: 400 };
    const defaultPosition = {
      x: Math.max(0, Math.round((window.innerWidth - defaultSize.width) / 2)),
      y: Math.max(0, Math.round((window.innerHeight - defaultSize.height) / 2)),
    };
    this.frame = createWindowFrame({
      windowId: windowId('crafting-ui', 'instance', windowInstanceId),
      container: this.panel,
      header,
      resizeHandle,
      closeButton: closeBtn,
      minWidth: 420,
      minHeight: 300,
      initialPosition: defaultPosition,
      initialSize: defaultSize,
      persistState: false,
    });
    this.frame.setWindowState('open');

    const close = (): void => this.destroy();
    const trapWheel = (event: WheelEvent): void => { event.stopPropagation(); };
    closeBtn.addEventListener('click', close);
    this.panel.addEventListener('wheel', trapWheel, { passive: false });
    this.cleanupFns.push(() => closeBtn.removeEventListener('click', close));
    this.cleanupFns.push(() => this.panel.removeEventListener('wheel', trapWheel));
    this.cleanupFns.push(() => this.onDestroy(this));

    this.craftBtn.addEventListener('click', () => { void this.doCraft(); });
    this.refreshBtn.addEventListener('click', () => { this.resetSessionDisplays(); });
  }

  public async initialize(): Promise<void> {
    const conn = await this.client.ensureConnection();
    if (this.isDestroyed) return;

    this.syncStagedWithInventory(conn);
    this.renderInventory(conn);
    this.renderStaged();

    const onInvChange = (): void => {
      if (this.isDestroyed) return;
      this.syncStagedWithInventory(conn);
      this.renderInventory(conn);
      this.renderStaged();
    };
    conn.db.myInventory.onInsert(onInvChange);
    conn.db.myInventory.onDelete(onInvChange);
    conn.db.myInventory.onUpdate(onInvChange);
    this.cleanupFns.push(() => {
      conn.db.myInventory.removeOnInsert(onInvChange);
      conn.db.myInventory.removeOnDelete(onInvChange);
      conn.db.myInventory.removeOnUpdate(onInvChange);
    });
  }

  public handleCraftResult(payloadJson: string): void {
    if (this.isDestroyed) return;
    let craftedCount = 0;
    try {
      const outputs = JSON.parse(payloadJson) as Array<{ itemId?: unknown; quantity?: unknown }>;
      for (const o of outputs) {
        if (typeof o.itemId !== 'string') continue;
        const qty = Number(o.quantity ?? 1);
        craftedCount += Number.isFinite(qty) ? qty : 0;
        const existing = this.accumulatedOutputs.find((e) => e.itemId === o.itemId);
        if (existing) {
          existing.quantity += qty;
        } else {
          this.accumulatedOutputs.push({ itemId: o.itemId, quantity: qty });
        }
      }
    } catch {
      // non-fatal
    }
    void this.client.ensureConnection().then((conn) => {
      if (this.isDestroyed) return;
      this.syncStagedWithInventory(conn);
      this.renderInventory(conn);
      this.renderStaged();
    });
    this.renderStaged();
    this.renderOutputs();
    this.setStatus(craftedCount > 0 ? `Crafted ${craftedCount} item${craftedCount === 1 ? '' : 's'}.` : 'Craft completed.');
  }

  public destroy(): void {
    if (this.isDestroyed) return;
    this.isDestroyed = true;
    for (const fn of this.cleanupFns.splice(0)) {
      fn();
    }
    this.frame.destroy();
    this.panel.remove();
  }

  private async doCraft(): Promise<void> {
    if (this.isCrafting || this.staged.length === 0) return;
    this.isCrafting = true;
    this.craftBtn.disabled = true;
    this.craftBtn.style.opacity = '0.5';
    this.setStatus('Crafting…');

    try {
      await this.client.interactions.executeCraft(
        this.objectId,
        this.staged.map((s) => ({ itemId: s.itemId, instanceId: s.instanceId, quantity: s.quantity })),
      );
      // craft_result response handled via handleCraftResult
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      this.setStatus(msg);
    } finally {
      this.isCrafting = false;
      this.craftBtn.disabled = false;
      this.craftBtn.style.opacity = '1';
    }
  }

  private renderInventory(conn: Connection): void {
    this.inventoryList.innerHTML = '';
    const rows = [...conn.db.myInventory.iter()].sort((a, b) => a.slotIndex - b.slotIndex);

    if (rows.length === 0) {
      const empty = document.createElement('div');
      empty.style.color = '#64748b';
      empty.style.fontSize = '12px';
      empty.style.padding = '4px';
      empty.textContent = 'Inventory is empty';
      this.inventoryList.appendChild(empty);
      return;
    }

    for (const row of rows) {
      const meta = this.parseMeta(row.metadataJson);
      const displayName = (meta.display_name as string | undefined) ?? row.itemId;
      const instanceId = row.inventoryId;
      const quantity = Number(row.quantity);

      const isStaged = this.staged.some((s) => s.instanceId === instanceId);

      const chip = document.createElement('button');
      chip.type = 'button';
      Object.assign(chip.style, {
        display: 'flex',
        alignItems: 'center',
        gap: '4px',
        padding: '4px 8px',
        background: isStaged ? '#1e3a5f' : '#1e293b',
        border: `1px solid ${isStaged ? '#3b82f6' : '#334155'}`,
        borderRadius: '4px',
        color: '#e2e8f0',
        fontSize: '12px',
        cursor: 'pointer',
        whiteSpace: 'nowrap',
        outline: isStaged ? '2px solid #3b82f6' : 'none',
      });
      chip.title = isStaged ? `${displayName} (staged — click to unstage)` : `${displayName} (click to stage)`;

      const nameSpan = document.createElement('span');
      nameSpan.textContent = quantity > 1 ? `${displayName} ×${quantity}` : displayName;

      chip.appendChild(createItemIconElement(row.itemId, meta, undefined, displayName, 18));
      chip.appendChild(nameSpan);

      chip.addEventListener('mouseenter', () => {
        chip.style.background = isStaged ? '#1e40af' : '#263548';
      });
      chip.addEventListener('mouseleave', () => {
        chip.style.background = isStaged ? '#1e3a5f' : '#1e293b';
      });

      chip.addEventListener('click', () => {
        if (isStaged) {
          this.staged = this.staged.filter((s) => s.instanceId !== instanceId);
        } else {
          this.staged.push({ instanceId, itemId: row.itemId, quantity, displayName });
        }
        this.renderInventory(conn);
        this.renderStaged();
      });

      this.inventoryList.appendChild(chip);
    }
  }

  private syncStagedWithInventory(conn: Connection): void {
    if (this.staged.length === 0) {
      return;
    }

    const inventoryByInstanceId = new Map(
      [...conn.db.myInventory.iter()].map((row) => [row.inventoryId, row] as const)
    );
    this.staged = this.staged
      .map((slot) => {
        const live = inventoryByInstanceId.get(slot.instanceId);
        if (!live) {
          return null;
        }
        const liveQty = Number(live.quantity);
        if (!Number.isFinite(liveQty) || liveQty <= 0) {
          return null;
        }
        return {
          ...slot,
          quantity: liveQty,
        };
      })
      .filter((slot): slot is StagedSlot => slot !== null);
  }

  private renderStaged(): void {
    this.stagedList.innerHTML = '';

    if (this.staged.length === 0) {
      const empty = document.createElement('div');
      Object.assign(empty.style, { color: '#64748b', fontSize: '12px', padding: '4px' });
      empty.textContent = 'Click items below to stage';
      this.stagedList.appendChild(empty);
      return;
    }

    for (const slot of this.staged) {
      const row = document.createElement('div');
      Object.assign(row.style, {
        display: 'flex',
        alignItems: 'center',
        gap: '6px',
        padding: '3px 6px',
        background: '#1e293b',
        borderRadius: '4px',
        fontSize: '12px',
        color: '#e2e8f0',
        marginBottom: '2px',
      });

      const nameEl = document.createElement('span');
      nameEl.style.flex = '1';
      nameEl.textContent = slot.quantity > 1 ? `${slot.displayName} ×${slot.quantity}` : slot.displayName;

      const removeBtn = document.createElement('button');
      removeBtn.type = 'button';
      removeBtn.textContent = '×';
      Object.assign(removeBtn.style, {
        background: 'transparent',
        border: 'none',
        color: '#94a3b8',
        cursor: 'pointer',
        fontSize: '14px',
        padding: '0 2px',
        lineHeight: '1',
      });
      removeBtn.addEventListener('click', () => {
        this.staged = this.staged.filter((s) => s.instanceId !== slot.instanceId);
        this.renderStaged();
        void this.client.ensureConnection().then((conn) => this.renderInventory(conn));
      });

      row.appendChild(createItemIconElement(slot.itemId, undefined, undefined, slot.displayName, 18));
      row.appendChild(nameEl);
      row.appendChild(removeBtn);
      this.stagedList.appendChild(row);
    }
  }

  private renderOutputs(): void {
    this.outputList.innerHTML = '';

    if (this.accumulatedOutputs.length === 0) {
      const empty = document.createElement('div');
      Object.assign(empty.style, { color: '#64748b', fontSize: '12px', padding: '4px' });
      empty.textContent = 'No crafts yet this session';
      this.outputList.appendChild(empty);
      return;
    }

    for (const entry of this.accumulatedOutputs) {
      const row = document.createElement('div');
      Object.assign(row.style, {
        display: 'flex',
        alignItems: 'center',
        gap: '6px',
        padding: '3px 6px',
        background: '#14291f',
        border: '1px solid #166534',
        borderRadius: '4px',
        fontSize: '12px',
        color: '#86efac',
        marginBottom: '2px',
      });

      const nameEl = document.createElement('span');
      nameEl.textContent = entry.quantity > 1 ? `${entry.itemId} ×${entry.quantity}` : `${entry.itemId}`;

      row.appendChild(createItemIconElement(entry.itemId, undefined, undefined, entry.itemId, 18));
      row.appendChild(nameEl);
      this.outputList.appendChild(row);
    }
  }

  private buildSection(label: string, parent: HTMLElement, labelColor: string, emptyText: string): HTMLDivElement {
    const wrapper = document.createElement('div');
    Object.assign(wrapper.style, {
      display: 'flex',
      flexDirection: 'column',
      gap: '4px',
      minHeight: '0',
    });

    const heading = document.createElement('div');
    Object.assign(heading.style, {
      fontSize: '11px',
      fontWeight: '600',
      color: labelColor,
      textTransform: 'uppercase',
      letterSpacing: '0.05em',
    });
    heading.textContent = label;

    const list = document.createElement('div');
    Object.assign(list.style, {
      flex: '1',
      overflowY: 'auto',
      minHeight: '80px',
      maxHeight: '140px',
      padding: '4px',
      background: '#0f172a',
      border: '1px solid #1e293b',
      borderRadius: '4px',
    });

    const empty = document.createElement('div');
    Object.assign(empty.style, { color: '#64748b', fontSize: '12px', padding: '4px' });
    empty.textContent = emptyText;
    list.appendChild(empty);

    wrapper.appendChild(heading);
    wrapper.appendChild(list);
    parent.appendChild(wrapper);

    return list;
  }

  private formatStationType(type: string): string {
    return type
      .split('_')
      .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
      .join(' ');
  }

  private parseMeta(json: string): Record<string, unknown> {
    try {
      return JSON.parse(json) as Record<string, unknown>;
    } catch {
      return {};
    }
  }

  private setStatus(msg: string): void {
    this.statusEl.textContent = msg;
  }

  private resetSessionDisplays(): void {
    this.staged = [];
    this.accumulatedOutputs = [];
    this.renderStaged();
    this.renderOutputs();
    this.setStatus('');
    void this.client.ensureConnection().then((conn) => {
      if (this.isDestroyed) return;
      this.renderInventory(conn);
    });
  }
}

export class CraftingWindow {
  private static nextWindowInstanceId = 1;
  private activeWindow: CraftingWindowInstance | null = null;

  constructor(
    private readonly client: SpaceTimeClient,
  ) {}

  public getCurrentObjectId(): string | null {
    return this.activeWindow?.objectId ?? null;
  }

  public async showStation(objectId: string, stationType: string): Promise<void> {
    if (this.activeWindow?.objectId === objectId) {
      return;
    }

    this.activeWindow?.destroy();
    const instance = new CraftingWindowInstance(
      this.client,
      objectId,
      stationType,
      (windowInstance) => {
        if (this.activeWindow === windowInstance) {
          this.activeWindow = null;
        }
      },
      CraftingWindow.nextWindowInstanceId++,
    );
    this.activeWindow = instance;
    await instance.initialize();
  }

  public handleCraftResult(payloadJson: string): void {
    this.activeWindow?.handleCraftResult(payloadJson);
  }

  public hide(): void {
    this.activeWindow?.destroy();
    this.activeWindow = null;
  }

  public destroy(): void {
    this.hide();
  }
}
