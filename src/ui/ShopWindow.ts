import type { ConfirmPopupHandle } from './ConfirmPopup';
import { createWindowFrame, windowId } from './windowing';
import { captureKeyboard, releaseKeyboard } from './keyboardCapture';
import { createItemIconElement, getItemIconDefinition } from './itemIcons';

export interface ShopItem {
  itemId: string;
  priceItemId: string;
  priceQuantity: number;
}

const ITEM_DISPLAY: Record<string, { emoji: string; name: string; description: string }> = {
  training_potion: { emoji: '🧪', name: 'Training Potion', description: 'Restores 30 HP.' },
  training_bomb: { emoji: '💣', name: 'Training Bomb', description: 'Damages all nearby enemies in a small radius.' },
  training_sword: { emoji: '🗡️', name: 'Training Sword', description: 'A dull iron sword for basic melee combat.' },
  giants_belt: { emoji: '🥋', name: "Giant's Belt", description: '+1000 max HP and grants Voodoo Curse for this run.' },
  protective_pendant: { emoji: '📿', name: 'Protective Pendant', description: '+500 max HP, +250 speed, grants Second Wind.' },
};

const CURRENCY_DISPLAY: Record<string, { emoji: string; name: string }> = {
  gold_coin: { emoji: '🪙', name: 'Gold Coin' },
};

const STYLE_ROW_NORMAL = {
  borderColor: '#3d3020',
  background: 'linear-gradient(180deg, #1e1810 0%, #150f0a 100%)',
};
const STYLE_ROW_HOVER = {
  borderColor: '#7a5e2a',
  background: 'linear-gradient(180deg, #2a1f10 0%, #1a1208 100%)',
};
const STYLE_ROW_SELECTED = {
  borderColor: '#a07840',
  background: 'linear-gradient(180deg, #332415 0%, #211508 100%)',
};

export interface ShopWindowHandle {
  open(items: ShopItem[]): void;
  close(): void;
  destroy(): void;
}

export function createShopWindow(options: {
  confirmPopup: ConfirmPopupHandle;
  onBuy: (itemId: string, quantity: number) => Promise<void>;
  onMessage: (msg: string) => void;
}): ShopWindowHandle {
  const { confirmPopup, onBuy, onMessage } = options;

  const panel = document.createElement('div');
  panel.className = 'window-container';
  Object.assign(panel.style, { position: 'fixed' });

  const header = document.createElement('div');
  header.className = 'window-header';

  const title = document.createElement('div');
  title.className = 'window-header-title';
  title.textContent = 'Market Stall';
  title.style.color = '#c8a951';

  const resizeHandle = document.createElement('div');
  resizeHandle.className = 'window-resize-handle';
  resizeHandle.innerHTML = '<svg width="10" height="10" viewBox="0 0 10 10" style="pointer-events: none;"><path d="M0 0 L10 0 L10 10 Z" fill="#9ca3af" /></svg>';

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
    padding: '8px',
    overflowY: 'auto',
  });

  const hint = document.createElement('div');
  Object.assign(hint.style, {
    fontSize: '0.78rem',
    color: '#9a8060',
    textAlign: 'center',
    padding: '4px 0 8px',
    letterSpacing: '0.04em',
  });
  hint.textContent = 'Click to select · Double-click or Enter to buy · ↑↓ to navigate';

  const list = document.createElement('div');
  Object.assign(list.style, {
    display: 'flex',
    flexDirection: 'column',
    gap: '4px',
  });

  body.appendChild(hint);
  body.appendChild(list);
  panel.appendChild(header);
  panel.appendChild(body);
  document.body.appendChild(panel);

  const defaultSize = { width: 400, height: 300 };
  const defaultPosition = {
    x: Math.max(0, Math.round((window.innerWidth - defaultSize.width) / 2)),
    y: Math.max(0, Math.round((window.innerHeight - defaultSize.height) / 2)),
  };

  const frame = createWindowFrame({
    windowId: windowId('shop', 'market-stall'),
    container: panel,
    header,
    resizeHandle,
    closeButton: closeBtn,
    minWidth: 280,
    minHeight: 180,
    initialPosition: defaultPosition,
    initialSize: defaultSize,
    persistState: false,
  });

  const trapWheel = (event: WheelEvent): void => { event.stopPropagation(); };
  panel.addEventListener('wheel', trapWheel, { passive: false });
  let keyboardCaptured = false;

  function doClose(): void {
    if (keyboardCaptured) { releaseKeyboard(); keyboardCaptured = false; }
    frame.setWindowState('closed');
  }

  closeBtn.addEventListener('click', doClose);

  // --- Selection state ---
  let selectedIndex = -1;
  let rows: Array<{ el: HTMLElement; item: ShopItem }> = [];

  function applyRowStyle(el: HTMLElement, state: 'normal' | 'hover' | 'selected'): void {
    const style = state === 'selected' ? STYLE_ROW_SELECTED : state === 'hover' ? STYLE_ROW_HOVER : STYLE_ROW_NORMAL;
    el.style.borderColor = style.borderColor;
    el.style.background = style.background;
  }

  function setSelected(index: number): void {
    if (selectedIndex >= 0 && rows[selectedIndex]) {
      applyRowStyle(rows[selectedIndex].el, 'normal');
    }
    selectedIndex = index;
    if (selectedIndex >= 0 && rows[selectedIndex]) {
      applyRowStyle(rows[selectedIndex].el, 'selected');
      rows[selectedIndex].el.scrollIntoView({ block: 'nearest' });
    }
  }

  async function tryBuy(index: number): Promise<void> {
    const entry = rows[index];
    if (!entry) return;
    const { item } = entry;
    const display = ITEM_DISPLAY[item.itemId] ?? { emoji: '❓', name: item.itemId, description: '' };
    const currency = CURRENCY_DISPLAY[item.priceItemId] ?? { emoji: '?', name: item.priceItemId };
    const confirmed = await confirmPopup.show({
      title: 'Purchase',
      message: `Buy 1 ${display.name} for ${item.priceQuantity} ${currency.name}?`,
      confirmLabel: 'Buy',
      cancelLabel: 'Cancel',
    });
    if (confirmed) {
      try {
        await onBuy(item.itemId, 1);
        onMessage(`Bought ${display.name} for ${item.priceQuantity} ${currency.name}.`);
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        onMessage(`Purchase failed: ${message}`);
      }
    }
  }

  // Keyboard handler — capture phase so arrow keys / enter don't reach the game
  const handleKeyDown = (event: KeyboardEvent): void => {
    if (frame.getWindowState() !== 'open') return;
    if (rows.length === 0) return;
    if (event.key === 'ArrowDown') {
      event.stopPropagation();
      event.preventDefault();
      setSelected(Math.min(selectedIndex + 1, rows.length - 1));
    } else if (event.key === 'ArrowUp') {
      event.stopPropagation();
      event.preventDefault();
      setSelected(Math.max(selectedIndex - 1, 0));
    } else if (event.key === 'Enter') {
      event.stopPropagation();
      event.preventDefault();
      if (selectedIndex >= 0) void tryBuy(selectedIndex);
    } else if (event.key === 'Escape') {
      event.stopPropagation();
      event.preventDefault();
      doClose();
    }
  };
  window.addEventListener('keydown', handleKeyDown, true);

  function buildRow(item: ShopItem, rowIndex: number): HTMLElement {
    const display = ITEM_DISPLAY[item.itemId] ?? { emoji: '❓', name: item.itemId, description: '' };
    const currency = CURRENCY_DISPLAY[item.priceItemId] ?? { emoji: '?', name: item.priceItemId };

    const row = document.createElement('div');
    Object.assign(row.style, {
      display: 'flex',
      alignItems: 'center',
      gap: '10px',
      padding: '10px 12px',
      borderRadius: '8px',
      border: '1px solid #3d3020',
      background: 'linear-gradient(180deg, #1e1810 0%, #150f0a 100%)',
      cursor: 'pointer',
      userSelect: 'none',
    });

    const iconWrap = document.createElement('div');
    Object.assign(iconWrap.style, {
      fontSize: '1.6rem',
      lineHeight: '1',
      minWidth: '2rem',
      width: '2rem',
      height: '2rem',
      textAlign: 'center',
    });
    iconWrap.appendChild(createItemIconElement(item.itemId, undefined, undefined, display.name, 32));

    const info = document.createElement('div');
    Object.assign(info.style, { flex: '1', display: 'flex', flexDirection: 'column', gap: '2px' });

    const nameEl = document.createElement('div');
    Object.assign(nameEl.style, { fontSize: '0.97rem', fontWeight: '700', color: '#f6d37a', letterSpacing: '0.03em' });
    nameEl.textContent = display.name;

    const descEl = document.createElement('div');
    Object.assign(descEl.style, { fontSize: '0.8rem', color: '#9a8060' });
    descEl.textContent = display.description;

    info.appendChild(nameEl);
    info.appendChild(descEl);

    const priceEl = document.createElement('div');
    Object.assign(priceEl.style, { fontSize: '0.92rem', fontWeight: '700', color: '#d4aa50', whiteSpace: 'nowrap' });
    const currencyIcon = getItemIconDefinition(item.priceItemId);
    priceEl.textContent = `${currencyIcon ? '' : '❌ '}${item.priceQuantity}`;
    if (currencyIcon) {
      const priceIcon = createItemIconElement(item.priceItemId, undefined, undefined, currency.name, 16);
      Object.assign(priceIcon.style, {
        width: '1rem',
        height: '1rem',
        marginRight: '4px',
        verticalAlign: 'text-bottom',
      });
      priceEl.textContent = `${item.priceQuantity}`;
      priceEl.prepend(priceIcon);
    } else {
      console.error(`[ShopWindow] No currency icon configured for ${item.priceItemId}`);
    }

    row.appendChild(iconWrap);
    row.appendChild(info);
    row.appendChild(priceEl);

    row.addEventListener('mouseenter', () => {
      if (rowIndex !== selectedIndex) applyRowStyle(row, 'hover');
    });
    row.addEventListener('mouseleave', () => {
      if (rowIndex !== selectedIndex) applyRowStyle(row, 'normal');
    });

    let lastClickTime = 0;
    row.addEventListener('click', () => {
      const now = Date.now();
      const isDoubleClick = now - lastClickTime < 400;
      lastClickTime = now;
      setSelected(rowIndex);
      if (isDoubleClick) void tryBuy(rowIndex);
    });

    return row;
  }

  return {
    open(items: ShopItem[]): void {
      list.innerHTML = '';
      selectedIndex = -1;
      rows = items.map((item, i) => {
        const el = buildRow(item, i);
        list.appendChild(el);
        return { el, item };
      });
      if (rows.length > 0) setSelected(0);
      if (!keyboardCaptured) { captureKeyboard(); keyboardCaptured = true; }
      frame.setWindowState('open');
    },
    close(): void {
      doClose();
    },
    destroy(): void {
      if (keyboardCaptured) { releaseKeyboard(); keyboardCaptured = false; }
      panel.removeEventListener('wheel', trapWheel);
      window.removeEventListener('keydown', handleKeyDown, true);
      frame.destroy();
      panel.remove();
    },
  };
}
