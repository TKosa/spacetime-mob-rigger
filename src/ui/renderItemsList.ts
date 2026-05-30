import type { ItemCatalogEntry } from '../spacetime/types';
import { t } from '../i18n';
import { localizeItemName } from '../i18n/content';
import { createItemIconElement } from './itemIcons';

export function renderItemsList(root: HTMLElement, items: ItemCatalogEntry[]): void {
  root.innerHTML = '';
  const list = document.createElement('div');
  list.className = 'skill-list';

  if (items.length === 0) {
    const empty = document.createElement('div');
    empty.className = 'char-tab-empty';
    empty.textContent = t('character.noItems');
    root.appendChild(empty);
    return;
  }

  for (const item of items) {
    const row = document.createElement('div');
    row.className = 'skill-list-item';

    const iconBox = document.createElement('div');
    iconBox.className = 'skill-icon-box';
    iconBox.appendChild(createItemIconElement(
      item.itemId,
      item.metadata,
      item.metadata,
      localizeItemName(item.itemId, item.metadata, item.displayName),
      28,
    ));

    const infoEl = document.createElement('div');
    infoEl.className = 'skill-list-info';

    const nameEl = document.createElement('div');
    nameEl.className = 'skill-list-name';
    nameEl.textContent = localizeItemName(item.itemId, item.metadata, item.displayName);

    const statsEl = document.createElement('div');
    statsEl.className = 'skill-list-stats';
    statsEl.textContent = `${item.itemId} | ${item.itemType} | Max Stack: ${item.maxStack}`;

    infoEl.appendChild(nameEl);
    infoEl.appendChild(statsEl);
    row.appendChild(iconBox);
    row.appendChild(infoEl);
    list.appendChild(row);
  }

  root.appendChild(list);
}

