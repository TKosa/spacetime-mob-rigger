import type {
  AdminMapGroupRecord,
  AdminSpawnRuleRecord,
  AdminSpawnZoneRecord,
  AdminMapSummary,
} from '../../../spacetime/SpaceTimeClient';
import type { MobCatalogEntry } from '../../../spacetime/types';
import type { AdminSpawnKind, AdminSpawningSubTab, AdminToolSelection } from '../types';
import { buttonStyle, createAdminInput, createSectionLabel } from './common';
import { getAllObjectEditorDefinitions } from '../../../content/objectEditorRegistry';

export interface SpawningAdminState {
  currentMapId: string;
  selectedTool: AdminToolSelection | null;
  subTab: AdminSpawningSubTab;
  spawnZones: AdminSpawnZoneRecord[];
  spawnRules: AdminSpawnRuleRecord[];
  spawnRuleBindings: import('../../../spacetime/SpaceTimeClient').AdminSpawnRuleBindingRecord[];
  isLoadingSpawnConfig: boolean;
  spawnZoneStatus: string;
  spawnZoneCreateType: 'rect' | 'map';
  spawnZoneCreateName: string;
  spawnZoneCreateMinX: string;
  spawnZoneCreateMinY: string;
  spawnZoneCreateMaxX: string;
  spawnZoneCreateMaxY: string;
  spawnZoneId: string;
  spawnZoneName: string;
  spawnZoneMinX: string;
  spawnZoneMinY: string;
  spawnZoneMaxX: string;
  spawnZoneMaxY: string;
  spawnRuleId: string;
  spawnRuleName: string;
  spawnRuleZoneId: string | null;
  spawnKind: AdminSpawnKind;
  spawnRuleEnabled: boolean;
  spawnIntervalTicks: string;
  spawnChancePerMille: string;
  spawnMaxAlive: string;
  spawnMobEntityType: string;
  spawnMobCatalog: MobCatalogEntry[];
  spawnMobCount: string;
  spawnMobLeashMode: string;
  spawnForageAssetId: string;
  spawnForageDespawnTicks: string;
  spawnForageDropTable: string;
  spawnMapGroups: AdminMapGroupRecord[];
  mapCatalog: AdminMapSummary[];
  selectedMapGroupId: string;
  mapGroupCreateId: string;
  mapGroupCreateName: string;
  mapGroupAddMapId: string;
}

export interface SpawningAdminActions {
  setSubTab: (value: AdminSpawningSubTab) => void;
  setSelectedTool: (tool: AdminToolSelection | null) => void;
  setTileEditorStatus: (value: string) => void;
  setSpawnZoneCreateType: (value: 'rect' | 'map') => void;
  setSpawnZoneCreateName: (value: string) => void;
  setSpawnZoneId: (value: string) => void;
  setSpawnZoneName: (value: string) => void;
  setSpawnZoneMinX: (value: string) => void;
  setSpawnZoneMinY: (value: string) => void;
  setSpawnZoneMaxX: (value: string) => void;
  setSpawnZoneMaxY: (value: string) => void;
  setSpawnRuleId: (value: string) => void;
  setSpawnRuleName: (value: string) => void;
  setSpawnRuleZoneId: (value: string | null) => void;
  setSpawnKind: (value: AdminSpawnKind) => void;
  setSpawnRuleEnabled: (value: boolean) => void;
  setSpawnIntervalTicks: (value: string) => void;
  setSpawnChancePerMille: (value: string) => void;
  setSpawnMaxAlive: (value: string) => void;
  setSpawnMobEntityType: (value: string) => void;
  setSpawnMobCount: (value: string) => void;
  setSpawnMobLeashMode: (value: string) => void;
  setSpawnForageAssetId: (value: string) => void;
  setSpawnForageDespawnTicks: (value: string) => void;
  setSpawnForageDropTable: (value: string) => void;
  refreshSpawnConfig: () => void;
  createNamedSpawnZone: (input: import('../types').AdminSpawnZoneCreateInput) => Promise<void>;
  updateSpawnZone: (input: import('../types').AdminSpawnZoneUpsertInput) => Promise<void>;
  deleteSpawnZone: (zoneId: string) => Promise<void>;
  createSpawnRule: (input: import('../types').AdminSpawnRuleUpsertInput) => Promise<void>;
  createNamedSpawnRule: (input: import('../types').AdminSpawnRuleCreateInput) => Promise<void>;
  updateSpawnRule: (input: import('../types').AdminSpawnRuleUpsertInput) => Promise<void>;
  deleteSpawnRule: (ruleId: string) => Promise<void>;
  createSpawnRuleBinding: (input: { ruleId: string; zoneId: string }) => Promise<void>;
  deleteSpawnRuleBinding: (bindingId: string) => Promise<void>;
  setSelectedMapGroupId: (value: string) => void;
  setMapGroupCreateId: (value: string) => void;
  setMapGroupCreateName: (value: string) => void;
  setMapGroupAddMapId: (value: string) => void;
  createMapGroup: (groupId: string, name: string) => Promise<void>;
  deleteMapGroup: (groupId: string) => Promise<void>;
  addMapToGroup: (groupId: string, mapId: string) => Promise<void>;
  removeMapFromGroup: (groupId: string, mapId: string) => Promise<void>;
  exportMapGroupsJson: () => Promise<void>;
  getCurrentMapSize: () => { width: number; height: number };
  render: () => void;
}

export function renderSpawningAdmin(content: HTMLElement, state: SpawningAdminState, actions: SpawningAdminActions): void {
  const tabs = document.createElement('div');
  Object.assign(tabs.style, { display: 'flex', gap: '8px' });
  tabs.appendChild(subtabButton('Zones', state.subTab === 'zones', () => actions.setSubTab('zones')));
  tabs.appendChild(subtabButton('Rules', state.subTab === 'rules', () => actions.setSubTab('rules')));
  tabs.appendChild(subtabButton('Groups', state.subTab === 'groups', () => actions.setSubTab('groups')));
  content.appendChild(tabs);

  const status = document.createElement('div');
  status.textContent = state.spawnZoneStatus || (state.isLoadingSpawnConfig ? 'Loading spawn config...' : '');
  Object.assign(status.style, { color: '#93c5fd', fontSize: '12px', minHeight: '16px' });
  content.appendChild(status);

  if (state.subTab === 'zones') {
    renderZones(content, state, actions);
  } else if (state.subTab === 'groups') {
    renderMapGroups(content, state, actions);
  } else {
    renderRules(content, state, actions);
  }
}

function renderZones(content: HTMLElement, state: SpawningAdminState, actions: SpawningAdminActions): void {
  const section = createSectionLabel('Zones');
  const typeRow = document.createElement('div');
  Object.assign(typeRow.style, { display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' });
  typeRow.appendChild(selectType(state.spawnZoneCreateType, (value) => {
    actions.setSpawnZoneCreateType(value);
    actions.render();
  }));
  typeRow.appendChild(createAdminInput('Nickname', state.spawnZoneCreateName, actions.setSpawnZoneCreateName, 'text', { commitMode: 'input' }));
  section.appendChild(typeRow);

  if (state.spawnZoneCreateType === 'rect') {
    const bounds = document.createElement('div');
    const has = hasCreateBounds(state);
    if (has) {
      const minX = parseInt(state.spawnZoneCreateMinX, 10);
      const minY = parseInt(state.spawnZoneCreateMinY, 10);
      const maxX = parseInt(state.spawnZoneCreateMaxX, 10);
      const maxY = parseInt(state.spawnZoneCreateMaxY, 10);
      bounds.textContent = `Selection: anchor (${minX}, ${minY}), w ${maxX - minX + 1}, h ${maxY - minY + 1}`;
    } else {
      bounds.textContent = 'Selection: none';
    }
    Object.assign(bounds.style, { color: '#cbd5e1', fontSize: '12px' });
    section.appendChild(bounds);

    const arm = document.createElement('button');
    arm.type = 'button';
    arm.textContent = state.selectedTool?.kind === 'spawn-zone-place' ? 'Bounds Brush Armed' : 'Drag Select Rect';
    Object.assign(arm.style, buttonStyle('#0f766e'));
    arm.addEventListener('click', () => {
      actions.setSelectedTool({
        kind: 'spawn-zone-place',
        action: 'select-bounds',
        zoneName: state.spawnZoneCreateName || 'zone',
      });
      actions.setTileEditorStatus('Drag on map to set rectangle.');
      actions.render();
    });
    section.appendChild(arm);
  }

  const create = document.createElement('button');
  create.type = 'button';
  create.textContent = 'Create Zone';
  Object.assign(create.style, buttonStyle('#0f766e'));
  create.addEventListener('click', () => { void createZone(state, actions); });
  section.appendChild(create);
  content.appendChild(section);

  const list = createSectionLabel('Current Map Zones');
  const zones = state.spawnZones.filter((z) => z.mapId === state.currentMapId).sort((a, b) => a.name.localeCompare(b.name));
  const picker = document.createElement('select');
  Object.assign(picker.style, { width: '100%', padding: '8px', borderRadius: '6px', background: '#0f172a', color: '#e2e8f0' });
  const ph = document.createElement('option');
  ph.value = '';
  ph.textContent = zones.length > 0 ? 'Select zone' : 'No zones';
  picker.appendChild(ph);
  for (const z of zones) {
    const opt = document.createElement('option');
    opt.value = z.zoneId;
    opt.textContent = z.name;
    picker.appendChild(opt);
  }
  picker.value = state.spawnZoneId;
  picker.addEventListener('change', () => {
    if (picker.value === '') {
      actions.setSpawnZoneId('');
      actions.setSpawnZoneName('');
      actions.setSpawnZoneMinX('0');
      actions.setSpawnZoneMinY('0');
      actions.setSpawnZoneMaxX('0');
      actions.setSpawnZoneMaxY('0');
      actions.render();
      return;
    }

    const z = zones.find((it) => it.zoneId === picker.value);
    if (!z) return;
    actions.setSpawnZoneId(z.zoneId);
    actions.setSpawnZoneName(z.name);
    actions.setSpawnZoneMinX(String(z.minX));
    actions.setSpawnZoneMinY(String(z.minY));
    actions.setSpawnZoneMaxX(String(z.maxX));
    actions.setSpawnZoneMaxY(String(z.maxY));
    actions.render();
  });
  list.appendChild(picker);

  const deleteZoneBtn = document.createElement('button');
  deleteZoneBtn.type = 'button';
  deleteZoneBtn.textContent = 'Delete Selected Zone';
  Object.assign(deleteZoneBtn.style, buttonStyle('#7f1d1d'));
  deleteZoneBtn.style.marginTop = '6px';
  const selectedZone = state.spawnZones.find((z) => z.zoneId === state.spawnZoneId) ?? null;
  deleteZoneBtn.disabled = !selectedZone;
  deleteZoneBtn.addEventListener('click', () => {
    if (!selectedZone) {
      actions.setTileEditorStatus('Select a zone to delete first.');
      actions.render();
      return;
    }
    if (!window.confirm(`Delete spawn zone '${selectedZone.name}'?`)) {
      return;
    }
    void runSpawningAdminCall(
      actions,
      `Zone '${selectedZone.name}' deleted.`,
      'Failed to delete zone',
      () => actions.deleteSpawnZone(selectedZone.zoneId),
    ).then((ok) => {
      if (ok) actions.setSpawnZoneId('');
    });
  });
  list.appendChild(deleteZoneBtn);

  const edit = selectedZone;
  if (edit) {
    const anchorX = edit.minX;
    const anchorY = edit.minY;
    const width = edit.maxX - edit.minX + 1;
    const height = edit.maxY - edit.minY + 1;
    const summary = document.createElement('div');
    summary.textContent = `${edit.name} · anchor (${anchorX}, ${anchorY}) w ${width} h ${height}`;
    Object.assign(summary.style, { color: '#cbd5e1', fontSize: '12px', marginTop: '8px' });
    list.appendChild(summary);

    const form = document.createElement('div');
    Object.assign(form.style, { display: 'grid', gridTemplateColumns: 'repeat(2,minmax(0,1fr))', gap: '8px', marginTop: '8px' });
    form.appendChild(createAdminInput('Nickname', state.spawnZoneName, actions.setSpawnZoneName, 'text', { commitMode: 'input' }));
    form.appendChild(createAdminInput('Anchor X', String(anchorX), (v) => {
      const n = Number(v);
      if (!Number.isFinite(n)) return;
      actions.setSpawnZoneMinX(String(n));
      actions.setSpawnZoneMaxX(String(n + width - 1));
    }, 'number', { commitMode: 'input' }));
    form.appendChild(createAdminInput('Anchor Y', String(anchorY), (v) => {
      const n = Number(v);
      if (!Number.isFinite(n)) return;
      actions.setSpawnZoneMinY(String(n));
      actions.setSpawnZoneMaxY(String(n + height - 1));
    }, 'number', { commitMode: 'input' }));
    form.appendChild(createAdminInput('Width', String(width), (v) => {
      const n = Number(v);
      if (!Number.isFinite(n) || n <= 0) return;
      actions.setSpawnZoneMaxX(String(anchorX + n - 1));
    }, 'number', { commitMode: 'input' }));
    form.appendChild(createAdminInput('Height', String(height), (v) => {
      const n = Number(v);
      if (!Number.isFinite(n) || n <= 0) return;
      actions.setSpawnZoneMaxY(String(anchorY + n - 1));
    }, 'number', { commitMode: 'input' }));
    list.appendChild(form);

    list.appendChild(zoneRulesView(state, actions, edit));

    const btns = document.createElement('div');
    Object.assign(btns.style, { display: 'flex', gap: '8px', marginTop: '8px' });
    const save = document.createElement('button');
    save.type = 'button';
    save.textContent = 'Save Zone';
    Object.assign(save.style, buttonStyle('#1d4ed8'));
    save.addEventListener('click', () => { void saveZone(state, actions, edit); });
    btns.appendChild(save);
    list.appendChild(btns);
  }

  content.appendChild(list);
}

function renderRules(content: HTMLElement, state: SpawningAdminState, actions: SpawningAdminActions): void {
  const section = createSectionLabel('Rules');
  const rules = state.spawnRules.slice().sort((a, b) => a.name.localeCompare(b.name));
  const pick = document.createElement('select');
  Object.assign(pick.style, { width: '100%', padding: '8px', borderRadius: '6px', background: '#0f172a', color: '#e2e8f0' });
  const ph = document.createElement('option');
  ph.value = '';
  ph.textContent = rules.length > 0 ? 'Select rule' : 'No rules';
  pick.appendChild(ph);
  for (const r of rules) {
    const o = document.createElement('option');
    o.value = r.ruleId;
    o.textContent = `${r.name} (${r.spawnKind})`;
    pick.appendChild(o);
  }
  pick.value = state.spawnRuleId;
  pick.addEventListener('change', () => {
    const r = rules.find((it) => it.ruleId === pick.value);
    if (!r) return;
    actions.setSpawnRuleId(r.ruleId);
    actions.setSpawnRuleName(r.name);
    actions.setSpawnKind(r.spawnKind === 'mob' ? 'mob' : r.spawnKind === 'item' ? 'item' : 'object');
    actions.setSpawnRuleEnabled(r.enabled);
    actions.setSpawnRuleZoneId(null);
    actions.setSpawnIntervalTicks(String(r.intervalTicks));
    actions.setSpawnChancePerMille(String(r.chancePerMille));
    actions.setSpawnMaxAlive(String(r.maxAlivePerInstance));
    hydrateRuleJson(r.rulesJson, actions);
    actions.render();
  });
  section.appendChild(pick);

  const form = document.createElement('div');
  Object.assign(form.style, { display: 'grid', gridTemplateColumns: 'repeat(2,minmax(0,1fr))', gap: '8px', marginTop: '8px' });
  form.appendChild(createAdminInput('Name', state.spawnRuleName, actions.setSpawnRuleName, 'text', { commitMode: 'input' }));
  form.appendChild(kindSelect(state.spawnKind, (value) => {
    actions.setSpawnKind(value);
    actions.render();
  }));
  form.appendChild(createAdminInput('Interval', state.spawnIntervalTicks, actions.setSpawnIntervalTicks, 'number', { commitMode: 'input' }));
  form.appendChild(createAdminInput('Chance/1000', state.spawnChancePerMille, actions.setSpawnChancePerMille, 'number', { commitMode: 'input' }));
  form.appendChild(createAdminInput('Max Alive', state.spawnMaxAlive, actions.setSpawnMaxAlive, 'number', { commitMode: 'input' }));
  section.appendChild(form);

  if (state.spawnKind === 'mob') {
    const mob = document.createElement('div');
    Object.assign(mob.style, { display: 'grid', gridTemplateColumns: 'repeat(2,minmax(0,1fr))', gap: '8px', marginTop: '8px' });
    mob.appendChild(entityTypeSelect(state.spawnMobEntityType, state.spawnMobCatalog, actions.setSpawnMobEntityType));
    mob.appendChild(createAdminInput('Spawn Count', state.spawnMobCount, actions.setSpawnMobCount, 'number', { commitMode: 'input' }));
    mob.appendChild(leashModeSelect(state.spawnMobLeashMode, actions.setSpawnMobLeashMode));
    section.appendChild(mob);
  } else {
    const forage = document.createElement('div');
    Object.assign(forage.style, { display: 'grid', gridTemplateColumns: 'repeat(2,minmax(0,1fr))', gap: '8px', marginTop: '8px' });
    forage.appendChild(objectTypeSelect(state.spawnForageAssetId, actions.setSpawnForageAssetId));
    forage.appendChild(createAdminInput('Despawn Ticks', state.spawnForageDespawnTicks, actions.setSpawnForageDespawnTicks, 'number', { commitMode: 'input' }));
    section.appendChild(forage);
    if (state.spawnKind === 'item') {
      section.appendChild(createAdminInput('Drop Table JSON', state.spawnForageDropTable, actions.setSpawnForageDropTable, 'text', { commitMode: 'input' }));
    }
  }

  const btns = document.createElement('div');
  Object.assign(btns.style, { display: 'flex', gap: '8px', marginTop: '8px' });
  const save = document.createElement('button');
  save.type = 'button';
  save.textContent = 'Save Rule';
  Object.assign(save.style, buttonStyle('#1d4ed8'));
  save.addEventListener('click', () => { void saveRule(state, actions); });
  btns.appendChild(save);
  if (state.spawnRuleId) {
    const del = document.createElement('button');
    del.type = 'button';
    del.textContent = 'Delete Rule';
    Object.assign(del.style, buttonStyle('#7f1d1d'));
    del.addEventListener('click', () => {
      void runSpawningAdminCall(actions, `Rule '${state.spawnRuleName.trim() || state.spawnRuleId}' deleted.`, 'Failed to delete rule', () =>
        actions.deleteSpawnRule(state.spawnRuleId));
    });
    btns.appendChild(del);
  }
  section.appendChild(btns);
  content.appendChild(section);
}

function hasCreateBounds(state: SpawningAdminState): boolean {
  return state.spawnZoneCreateMinX !== '' && state.spawnZoneCreateMinY !== '' && state.spawnZoneCreateMaxX !== '' && state.spawnZoneCreateMaxY !== '';
}

async function runSpawningAdminCall(
  actions: SpawningAdminActions,
  successMessage: string,
  fallbackErrorMessage: string,
  call: () => Promise<void>,
): Promise<boolean> {
  try {
    await call();
    actions.setTileEditorStatus(successMessage);
    actions.refreshSpawnConfig();
    actions.render();
    return true;
  } catch (error) {
    const message = error instanceof Error && error.message
      ? `${fallbackErrorMessage}: ${error.message}`
      : fallbackErrorMessage;
    console.error('[admin] spawn action failed', error);
    actions.setTileEditorStatus(message);
    actions.render();
    return false;
  }
}

async function createZone(state: SpawningAdminState, actions: SpawningAdminActions): Promise<void> {
  const name = state.spawnZoneCreateName.trim();
  if (!name) {
    actions.setTileEditorStatus('Zone nickname is required.');
    actions.render();
    return;
  }
  const size = actions.getCurrentMapSize();
  if (state.spawnZoneCreateType === 'map') {
    await runSpawningAdminCall(actions, `Zone '${name}' created.`, 'Failed to create zone', () =>
      actions.createNamedSpawnZone({
        name,
        mapId: state.currentMapId,
        minX: 0,
        minY: 0,
        maxX: size.width - 1,
        maxY: size.height - 1,
      }));
    return;
  }
  if (!hasCreateBounds(state)) {
    actions.setTileEditorStatus('Select rectangle bounds first.');
    actions.render();
    return;
  }
  const minX = Number(state.spawnZoneCreateMinX);
  const minY = Number(state.spawnZoneCreateMinY);
  const maxX = Number(state.spawnZoneCreateMaxX);
  const maxY = Number(state.spawnZoneCreateMaxY);
  if (![minX, minY, maxX, maxY].every(Number.isFinite)) {
    actions.setTileEditorStatus('Rect bounds are invalid.');
    actions.render();
    return;
  }
  await runSpawningAdminCall(actions, `Zone '${name}' created.`, 'Failed to create zone', () =>
    actions.createNamedSpawnZone({
      name,
      mapId: state.currentMapId,
      minX,
      minY,
      maxX,
      maxY,
    }));
}

async function saveZone(state: SpawningAdminState, actions: SpawningAdminActions, existing: AdminSpawnZoneRecord): Promise<void> {
  await runSpawningAdminCall(actions, `Zone '${existing.name}' saved.`, 'Failed to save zone', () =>
    actions.updateSpawnZone({
      zoneId: existing.zoneId,
      name: state.spawnZoneName.trim(),
      mapId: existing.mapId,
      minX: Number(state.spawnZoneMinX),
      minY: Number(state.spawnZoneMinY),
      maxX: Number(state.spawnZoneMaxX),
      maxY: Number(state.spawnZoneMaxY),
      spawnMinX: existing.spawnMinX,
      spawnMinY: existing.spawnMinY,
      spawnMaxX: existing.spawnMaxX,
      spawnMaxY: existing.spawnMaxY,
      allowBlockedSpawnTiles: existing.allowBlockedSpawnTiles,
    }));
}

async function saveRule(state: SpawningAdminState, actions: SpawningAdminActions): Promise<void> {
  const interval = parseWhole(state.spawnIntervalTicks);
  const chance = parseWhole(state.spawnChancePerMille);
  const maxAlive = parseWhole(state.spawnMaxAlive);
  const ruleName = state.spawnRuleName.trim();
  if (!ruleName || interval === null || chance === null || maxAlive === null) {
    actions.setTileEditorStatus('Rule fields are invalid.');
    actions.render();
    return;
  }
  const rulesJson = buildRuleJson(state);
  if (!rulesJson) {
    actions.setTileEditorStatus('Rule JSON fields are invalid.');
    actions.render();
    return;
  }
  const existing = state.spawnRules.find((rule) => rule.ruleId === state.spawnRuleId) ?? null;
  const ownerKind = existing?.ownerKind ?? 'catalog';
  const ownerId = existing?.ownerId ?? 'global';
  if (state.spawnRuleId) {
    await runSpawningAdminCall(actions, `Rule '${ruleName}' saved.`, 'Failed to save rule', () =>
      actions.updateSpawnRule({
        ruleId: state.spawnRuleId,
        name: ruleName,
        ownerKind,
        ownerId,
        spawnKind: state.spawnKind,
        enabled: state.spawnRuleEnabled,
        intervalTicks: interval,
        chancePerMille: chance,
        maxAlivePerInstance: maxAlive,
        rulesJson,
      }));
  } else {
    const ruleId = uniqueFrontendRuleId(state.spawnRules, ownerId, ruleName);
    await runSpawningAdminCall(actions, `Rule '${ruleName}' created.`, 'Failed to create rule', () =>
      actions.createSpawnRule({
        ruleId,
        name: ruleName,
        ownerKind: 'catalog',
        ownerId: 'global',
        spawnKind: state.spawnKind,
        enabled: state.spawnRuleEnabled,
        intervalTicks: interval,
        chancePerMille: chance,
        maxAlivePerInstance: maxAlive,
        rulesJson,
      }));
  }
}

function uniqueFrontendRuleId(existingRules: readonly AdminSpawnRuleRecord[], ownerId: string, name: string): string {
  const base = `rule_${slugifyRuleIdPart(ownerId)}_${slugifyRuleIdPart(name)}`;
  const existing = new Set(existingRules.map((rule) => rule.ruleId));
  if (!existing.has(base)) {
    return base;
  }
  for (let i = 2; i < 10_000; i += 1) {
    const candidate = `${base}_${i}`;
    if (!existing.has(candidate)) {
      return candidate;
    }
  }
  return `${base}_${Date.now()}`;
}

function slugifyRuleIdPart(value: string): string {
  const normalized = value.trim().toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '');
  return normalized || 'rule';
}

function buildRuleJson(state: SpawningAdminState): string | null {
  if (state.spawnKind === 'mob') {
    const c = parseWhole(state.spawnMobCount);
    if (!state.spawnMobEntityType.trim() || c === null || c <= 0) return null;
    return JSON.stringify({
      entityType: state.spawnMobEntityType.trim(),
      spawnCount: c,
      behaviors: [{ type: 'MobBehavior', behavior: 'SpawnZoneLeash', mode: state.spawnMobLeashMode || 'return_when_outside' }],
    });
  }
  const d = parseWhole(state.spawnForageDespawnTicks);
  if (!state.spawnForageAssetId.trim() || d === null) return null;
  if (state.spawnKind === 'object') {
    return JSON.stringify({
      objectTypeId: state.spawnForageAssetId.trim(),
      despawnTicks: d,
    });
  }
  return JSON.stringify({
    objectTypeId: state.spawnForageAssetId.trim(),
    assetId: '',
    despawnTicks: d,
    dropTable: safeJsonArray(state.spawnForageDropTable),
  });
}

function hydrateRuleJson(raw: string, actions: SpawningAdminActions): void {
  try {
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (typeof parsed.entityType === 'string') actions.setSpawnMobEntityType(parsed.entityType);
    if (typeof parsed.spawnCount === 'number') actions.setSpawnMobCount(String(parsed.spawnCount));
    if (typeof parsed.objectTypeId === 'string') {
      actions.setSpawnForageAssetId(parsed.objectTypeId);
    }
    if (typeof parsed.despawnTicks === 'number') actions.setSpawnForageDespawnTicks(String(parsed.despawnTicks));
    if (Array.isArray(parsed.dropTable)) actions.setSpawnForageDropTable(JSON.stringify(parsed.dropTable));
  } catch {
    // Ignore malformed JSON.
  }
}

function selectType(value: 'rect' | 'map', onChange: (value: 'rect' | 'map') => void): HTMLElement {
  const wrap = document.createElement('div');
  const select = document.createElement('select');
  Object.assign(select.style, { padding: '8px', borderRadius: '6px', background: '#0f172a', color: '#e2e8f0' });
  for (const [v, label] of [['rect', 'Rect'], ['map', 'Map']] as const) {
    const o = document.createElement('option'); o.value = v; o.textContent = label; select.appendChild(o);
  }
  select.value = value;
  select.addEventListener('change', () => onChange(select.value === 'map' ? 'map' : 'rect'));
  wrap.appendChild(select);
  return wrap;
}

function kindSelect(value: AdminSpawnKind, onChange: (v: AdminSpawnKind) => void): HTMLElement {
  const wrap = document.createElement('div');
  const label = document.createElement('label');
  label.textContent = 'Spawn Kind';
  Object.assign(label.style, { display: 'flex', flexDirection: 'column', gap: '6px', color: '#cbd5e1', fontSize: '12px' });
  const select = document.createElement('select');
  Object.assign(select.style, { padding: '8px', borderRadius: '6px', background: '#0f172a', color: '#e2e8f0' });
  for (const [v, label] of [['mob', 'Monster'], ['object', 'Object'], ['item', 'Item']] as const) {
    const o = document.createElement('option'); o.value = v; o.textContent = label; select.appendChild(o);
  }
  select.value = value;
  select.addEventListener('change', () => onChange(
    select.value === 'mob' ? 'mob' : select.value === 'item' ? 'item' : 'object',
  ));
  label.appendChild(select);
  wrap.appendChild(label);
  return wrap;
}

function zoneSelect(state: SpawningAdminState, actions: SpawningAdminActions): HTMLElement {
  const wrap = document.createElement('div');
  const label = document.createElement('label');
  label.textContent = 'Spawn Zone';
  Object.assign(label.style, { display: 'flex', flexDirection: 'column', gap: '6px', color: '#cbd5e1', fontSize: '12px' });
  const select = document.createElement('select');
  Object.assign(select.style, { padding: '8px', borderRadius: '6px', background: '#0f172a', color: '#e2e8f0' });

  const noneOpt = document.createElement('option');
  noneOpt.value = '';
  noneOpt.textContent = 'No zone (whole map)';
  select.appendChild(noneOpt);

  const zones = state.spawnZones
    .filter((z) => z.mapId === state.currentMapId)
    .slice()
    .sort((a, b) => a.name.localeCompare(b.name));
  for (const z of zones) {
    const opt = document.createElement('option');
    opt.value = z.zoneId;
    opt.textContent = z.name;
    select.appendChild(opt);
  }

  // If the currently bound zone is on a different map, surface it as an extra option so we don't silently drop it.
  if (state.spawnRuleZoneId && !zones.some((z) => z.zoneId === state.spawnRuleZoneId)) {
    const referenced = state.spawnZones.find((z) => z.zoneId === state.spawnRuleZoneId);
    const opt = document.createElement('option');
    opt.value = state.spawnRuleZoneId;
    opt.textContent = referenced
      ? `${referenced.name} (${referenced.mapId})`
      : `${state.spawnRuleZoneId} (missing)`;
    select.appendChild(opt);
  }

  select.value = state.spawnRuleZoneId ?? '';
  select.addEventListener('change', () => {
    actions.setSpawnRuleZoneId(select.value === '' ? null : select.value);
  });

  label.appendChild(select);
  wrap.appendChild(label);
  return wrap;
}

function leashModeSelect(value: string, onChange: (value: string) => void): HTMLElement {
  const wrap = document.createElement('div');
  const label = document.createElement('label');
  label.textContent = 'Leash Mode';
  Object.assign(label.style, { display: 'flex', flexDirection: 'column', gap: '6px', color: '#cbd5e1', fontSize: '12px' });
  const select = document.createElement('select');
  Object.assign(select.style, { padding: '8px', borderRadius: '6px', background: '#0f172a', color: '#e2e8f0' });
  for (const [mode, text] of [['return_when_outside', 'Return When Outside'], ['stay_inside', 'Stay Inside']] as const) {
    const o = document.createElement('option');
    o.value = mode;
    o.textContent = text;
    select.appendChild(o);
  }
  if (!Array.from(select.options).some((o) => o.value === value)) {
    const extra = document.createElement('option');
    extra.value = value;
    extra.textContent = value;
    select.appendChild(extra);
  }
  select.value = value || 'return_when_outside';
  select.addEventListener('change', () => onChange(select.value));
  label.appendChild(select);
  wrap.appendChild(label);
  return wrap;
}

function entityTypeSelect(value: string, catalog: MobCatalogEntry[], onChange: (value: string) => void): HTMLElement {
  const wrap = document.createElement('div');
  const label = document.createElement('label');
  label.textContent = 'Entity Type';
  Object.assign(label.style, { display: 'flex', flexDirection: 'column', gap: '6px', color: '#cbd5e1', fontSize: '12px' });
  const select = document.createElement('select');
  Object.assign(select.style, { padding: '8px', borderRadius: '6px', background: '#0f172a', color: '#e2e8f0' });
  const options = catalog.length > 0
    ? catalog
      .slice()
      .sort((a, b) => (a.displayName || a.entityType).localeCompare(b.displayName || b.entityType))
    : [{ entityType: value || 'goblin', displayName: value || 'goblin' } as MobCatalogEntry];
  for (const mob of options) {
    const o = document.createElement('option');
    o.value = mob.entityType;
    o.textContent = mob.displayName || mob.entityType;
    select.appendChild(o);
  }
  if (value && !Array.from(select.options).some((o) => o.value === value)) {
    const extra = document.createElement('option');
    extra.value = value;
    extra.textContent = value;
    select.appendChild(extra);
  }
  select.value = value || 'goblin';
  select.addEventListener('change', () => onChange(select.value));
  label.appendChild(select);
  wrap.appendChild(label);
  return wrap;
}

function objectTypeSelect(value: string, onChange: (value: string) => void): HTMLElement {
  const wrap = document.createElement('div');
  const label = document.createElement('label');
  label.textContent = 'Object Type';
  Object.assign(label.style, { display: 'flex', flexDirection: 'column', gap: '6px', color: '#cbd5e1', fontSize: '12px' });
  const select = document.createElement('select');
  Object.assign(select.style, { padding: '8px', borderRadius: '6px', background: '#0f172a', color: '#e2e8f0' });
  const definitions = getAllObjectEditorDefinitions()
    .slice()
    .sort((a, b) => a.label.localeCompare(b.label) || a.objectTypeId.localeCompare(b.objectTypeId));
  for (const definition of definitions) {
    const o = document.createElement('option');
    o.value = definition.objectTypeId;
    o.textContent = definition.label || definition.objectTypeId;
    select.appendChild(o);
  }
  if (value && !Array.from(select.options).some((o) => o.value === value)) {
    const extra = document.createElement('option');
    extra.value = value;
    extra.textContent = value;
    select.appendChild(extra);
  }
  select.value = value || (definitions[0]?.objectTypeId ?? '');
  select.addEventListener('change', () => onChange(select.value));
  label.appendChild(select);
  wrap.appendChild(label);
  return wrap;
}

function zoneRulesView(
  state: SpawningAdminState,
  actions: SpawningAdminActions,
  edit: AdminSpawnZoneRecord,
): HTMLElement {
  const wrap = document.createElement('div');
  Object.assign(wrap.style, { marginTop: '8px', display: 'grid', gap: '6px' });
  const labelStyle = { color: '#cbd5e1', fontSize: '12px' };
  const selectedRowStyle = 'rgba(59, 130, 246, 0.18)';
  const defaultRowStyle = 'rgba(15, 23, 42, 0.45)';

  const heading = document.createElement('div');
  heading.textContent = 'Rules in This Zone';
  Object.assign(heading.style, labelStyle);
  wrap.appendChild(heading);

  const attached = state.spawnRuleBindings
    .filter((binding) => binding.zoneId === edit.zoneId)
    .map((binding) => ({
      binding,
      rule: state.spawnRules.find((candidate) => candidate.ruleId === binding.ruleId) ?? null,
    }))
    .filter((entry): entry is { binding: import('../../../spacetime/SpaceTimeClient').AdminSpawnRuleBindingRecord; rule: AdminSpawnRuleRecord } => entry.rule !== null)
    .slice()
    .sort((a, b) => a.rule.name.localeCompare(b.rule.name));

  if (attached.length === 0) {
    const empty = document.createElement('div');
    empty.textContent = 'No rules reference this zone.';
    Object.assign(empty.style, { color: '#94a3b8', fontSize: '12px' });
    wrap.appendChild(empty);
  }

  for (const { binding, rule } of attached) {
    const row = document.createElement('div');
    const isSelected = state.spawnRuleId === rule.ruleId;
    row.tabIndex = 0;
    row.setAttribute('role', 'button');
    row.setAttribute('aria-selected', isSelected ? 'true' : 'false');
    row.dataset.zoneRuleRow = 'true';
    Object.assign(row.style, {
      display: 'flex',
      gap: '8px',
      alignItems: 'center',
      justifyContent: 'space-between',
      padding: '6px',
      borderRadius: '6px',
      border: isSelected ? '1px solid rgba(96, 165, 250, 0.65)' : '1px solid rgba(148, 163, 184, 0.16)',
      background: isSelected ? selectedRowStyle : defaultRowStyle,
      cursor: 'pointer',
      outline: 'none',
    });

    const selectRow = (): void => {
      actions.setSpawnRuleId(rule.ruleId);
      for (const candidate of wrap.querySelectorAll<HTMLElement>('[data-zone-rule-row="true"]')) {
        const selected = candidate === row;
        candidate.setAttribute('aria-selected', selected ? 'true' : 'false');
        candidate.style.border = selected ? '1px solid rgba(96, 165, 250, 0.65)' : '1px solid rgba(148, 163, 184, 0.16)';
        candidate.style.background = selected ? selectedRowStyle : defaultRowStyle;
      }
      row.focus();
    };

    row.addEventListener('click', selectRow);
    row.addEventListener('keydown', (event) => {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        selectRow();
        return;
      }
      if (event.key === 'Delete' || event.key === 'Backspace') {
        event.preventDefault();
        void setRuleZone(
          actions,
          binding,
          `Rule '${rule.name}' removed from '${edit.name}'.`,
          'Failed to remove rule from zone',
        );
      }
    });

    const text = document.createElement('div');
    text.textContent = `${rule.name} (${rule.spawnKind})`;
    Object.assign(text.style, { color: '#e2e8f0', fontSize: '12px', flex: '1', minWidth: '0', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' });
    row.appendChild(text);

    const unbind = document.createElement('button');
    unbind.type = 'button';
    unbind.textContent = 'Remove from Zone';
    Object.assign(unbind.style, buttonStyle('#7f1d1d'));
    unbind.style.width = 'auto';
    unbind.style.flex = '0 0 auto';
    unbind.addEventListener('click', (event) => {
      event.stopPropagation();
      void setRuleZone(
        actions,
        binding,
        `Rule '${rule.name}' removed from '${edit.name}'.`,
        'Failed to remove rule from zone',
      );
    });
    row.appendChild(unbind);
    wrap.appendChild(row);
  }

  const addable = state.spawnRules
    .filter((rule) => !state.spawnRuleBindings.some((binding) => binding.zoneId === edit.zoneId && binding.ruleId === rule.ruleId))
    .slice()
    .sort((a, b) => a.name.localeCompare(b.name));
  const addRow = document.createElement('div');
  Object.assign(addRow.style, { display: 'flex', gap: '8px', alignItems: 'center', marginTop: '4px' });

  const select = document.createElement('select');
  Object.assign(select.style, { flex: '1', minWidth: '0', padding: '8px', borderRadius: '6px', background: '#0f172a', color: '#e2e8f0' });
  const placeholder = document.createElement('option');
  placeholder.value = '';
  placeholder.textContent = addable.length > 0 ? 'Select rule to add' : 'No other rules';
  select.appendChild(placeholder);
  for (const rule of addable) {
    const option = document.createElement('option');
    option.value = rule.ruleId;
    const useCount = state.spawnRuleBindings.filter((binding) => binding.ruleId === rule.ruleId).length;
    const boundText = useCount > 0 ? ` - used in ${useCount} zone${useCount === 1 ? '' : 's'}` : '';
    option.textContent = `${rule.name} (${rule.spawnKind})${boundText}`;
    select.appendChild(option);
  }
  addRow.appendChild(select);

  const addButton = document.createElement('button');
  addButton.type = 'button';
  addButton.textContent = 'Add Rule';
  addButton.disabled = addable.length === 0;
  Object.assign(addButton.style, buttonStyle('#0f766e'));
  addButton.style.width = 'auto';
  addButton.addEventListener('click', () => {
    const rule = addable.find((item) => item.ruleId === select.value);
    if (!rule) {
      actions.setTileEditorStatus('Select a rule to add first.');
      actions.render();
      return;
    }
    actions.setSpawnRuleId(rule.ruleId);
    void addRuleToZone(
      actions,
      rule,
      edit.zoneId,
      `Rule '${rule.name}' added to '${edit.name}'.`,
      'Failed to add rule to zone',
    );
  });
  addRow.appendChild(addButton);
  wrap.appendChild(addRow);

  return wrap;
}

function setRuleZone(
  actions: SpawningAdminActions,
  binding: import('../../../spacetime/SpaceTimeClient').AdminSpawnRuleBindingRecord,
  successMessage: string,
  fallbackErrorMessage: string,
): Promise<boolean> {
  return runSpawningAdminCall(actions, successMessage, fallbackErrorMessage, () =>
    actions.deleteSpawnRuleBinding(binding.bindingId));
}

function addRuleToZone(
  actions: SpawningAdminActions,
  rule: AdminSpawnRuleRecord,
  zoneId: string,
  successMessage: string,
  fallbackErrorMessage: string,
): Promise<boolean> {
  return runSpawningAdminCall(actions, successMessage, fallbackErrorMessage, () =>
    actions.createSpawnRuleBinding({ ruleId: rule.ruleId, zoneId }));
}

function renderMapGroups(content: HTMLElement, state: SpawningAdminState, actions: SpawningAdminActions): void {
  const section = createSectionLabel('Map Groups');

  // --- Create new group ---
  const createRow = document.createElement('div');
  Object.assign(createRow.style, { display: 'flex', gap: '8px', alignItems: 'flex-end', flexWrap: 'wrap' });
  createRow.appendChild(createAdminInput('Group ID', state.mapGroupCreateId, actions.setMapGroupCreateId, 'text', { commitMode: 'input' }));
  createRow.appendChild(createAdminInput('Display Name', state.mapGroupCreateName, actions.setMapGroupCreateName, 'text', { commitMode: 'input' }));
  const createBtn = document.createElement('button');
  createBtn.type = 'button';
  createBtn.textContent = 'Create Group';
  Object.assign(createBtn.style, buttonStyle('#0f766e'));
  createBtn.addEventListener('click', () => {
    const groupId = state.mapGroupCreateId.trim();
    if (!groupId) {
      actions.setTileEditorStatus('Group ID is required.');
      actions.render();
      return;
    }
    void runSpawningAdminCall(
      actions,
      `Map group '${groupId}' created.`,
      'Failed to create map group',
      () => actions.createMapGroup(groupId, state.mapGroupCreateName.trim()),
    ).then((ok) => {
      if (ok) {
        actions.setMapGroupCreateId('');
        actions.setMapGroupCreateName('');
        actions.setSelectedMapGroupId(groupId);
        actions.render();
      }
    });
  });
  createRow.appendChild(createBtn);
  section.appendChild(createRow);

  // --- Existing groups ---
  const listLabel = document.createElement('div');
  listLabel.textContent = 'Existing Groups';
  Object.assign(listLabel.style, { color: '#cbd5e1', fontSize: '12px', marginTop: '8px' });
  section.appendChild(listLabel);

  const groupPicker = document.createElement('select');
  Object.assign(groupPicker.style, { width: '100%', padding: '8px', borderRadius: '6px', background: '#0f172a', color: '#e2e8f0' });
  const groupPh = document.createElement('option');
  groupPh.value = '';
  groupPh.textContent = state.spawnMapGroups.length > 0 ? 'Select group' : 'No groups defined';
  groupPicker.appendChild(groupPh);
  for (const g of state.spawnMapGroups) {
    const opt = document.createElement('option');
    opt.value = g.groupId;
    opt.textContent = `${g.name} (${g.groupId}) — ${g.memberMapIds.length} maps`;
    groupPicker.appendChild(opt);
  }
  groupPicker.value = state.selectedMapGroupId;
  groupPicker.addEventListener('change', () => {
    actions.setSelectedMapGroupId(groupPicker.value);
    actions.setMapGroupAddMapId('');
    actions.render();
  });
  section.appendChild(groupPicker);

  const exportRow = document.createElement('div');
  Object.assign(exportRow.style, { display: 'flex', gap: '8px', marginTop: '6px' });
  const exportBtn = document.createElement('button');
  exportBtn.type = 'button';
  exportBtn.textContent = 'Export Map Groups JSON';
  Object.assign(exportBtn.style, buttonStyle('#1d4ed8'));
  exportBtn.addEventListener('click', () => {
    void actions.exportMapGroupsJson()
      .then(() => {
        actions.setTileEditorStatus('Map groups JSON exported.');
        actions.render();
      })
      .catch((error) => {
        const message = error instanceof Error ? error.message : 'Failed to export map groups';
        actions.setTileEditorStatus(message);
        actions.render();
      });
  });
  exportRow.appendChild(exportBtn);
  section.appendChild(exportRow);

  const selected = state.spawnMapGroups.find((g) => g.groupId === state.selectedMapGroupId) ?? null;
  if (selected) {
    section.appendChild(renderSelectedMapGroup(state, actions, selected));
  }

  content.appendChild(section);
}

function renderSelectedMapGroup(
  state: SpawningAdminState,
  actions: SpawningAdminActions,
  group: AdminMapGroupRecord,
): HTMLElement {
  const wrap = document.createElement('div');
  Object.assign(wrap.style, { marginTop: '10px', padding: '10px', borderRadius: '6px', background: '#0f172a', display: 'grid', gap: '6px' });

  const summary = document.createElement('div');
  summary.textContent = `${group.name} · ${group.groupId} · ${group.memberMapIds.length} member maps`;
  Object.assign(summary.style, { color: '#e2e8f0', fontSize: '13px', fontWeight: '600' });
  wrap.appendChild(summary);

  // --- Member list + Remove button ---
  const memberLabel = document.createElement('div');
  memberLabel.textContent = 'Members';
  Object.assign(memberLabel.style, { color: '#cbd5e1', fontSize: '12px', marginTop: '4px' });
  wrap.appendChild(memberLabel);

  const memberSelect = document.createElement('select');
  Object.assign(memberSelect.style, { width: '100%', padding: '8px', borderRadius: '6px', background: '#020617', color: '#e2e8f0' });
  const mapById = new Map(state.mapCatalog.map((m) => [m.mapId, m]));
  if (group.memberMapIds.length === 0) {
    const ph = document.createElement('option');
    ph.value = '';
    ph.textContent = 'No member maps';
    ph.disabled = true;
    ph.selected = true;
    memberSelect.appendChild(ph);
    memberSelect.disabled = true;
  } else {
    for (const mapId of group.memberMapIds) {
      const opt = document.createElement('option');
      opt.value = mapId;
      const meta = mapById.get(mapId);
      opt.textContent = meta ? `${meta.name} (${mapId})` : `${mapId} (missing)`;
      memberSelect.appendChild(opt);
    }
  }
  wrap.appendChild(memberSelect);

  const removeBtn = document.createElement('button');
  removeBtn.type = 'button';
  removeBtn.textContent = 'Remove Selected Map';
  Object.assign(removeBtn.style, buttonStyle('#7f1d1d'));
  removeBtn.disabled = group.memberMapIds.length === 0;
  removeBtn.addEventListener('click', () => {
    const mapId = memberSelect.value;
    if (!mapId) return;
    void runSpawningAdminCall(
      actions,
      `Removed '${mapId}' from group '${group.groupId}'.`,
      'Failed to remove map from group',
      () => actions.removeMapFromGroup(group.groupId, mapId),
    );
  });
  wrap.appendChild(removeBtn);

  // --- Add map dropdown + button ---
  const addLabel = document.createElement('div');
  addLabel.textContent = 'Add Map';
  Object.assign(addLabel.style, { color: '#cbd5e1', fontSize: '12px', marginTop: '4px' });
  wrap.appendChild(addLabel);

  const memberSet = new Set(group.memberMapIds);
  const addable = state.mapCatalog
    .filter((m) => !memberSet.has(m.mapId))
    .slice()
    .sort((a, b) => a.name.localeCompare(b.name));

  const addSelect = document.createElement('select');
  Object.assign(addSelect.style, { width: '100%', padding: '8px', borderRadius: '6px', background: '#020617', color: '#e2e8f0' });
  const addPh = document.createElement('option');
  addPh.value = '';
  addPh.textContent = addable.length > 0 ? 'Select map to add' : 'All maps already in group';
  addSelect.appendChild(addPh);
  for (const m of addable) {
    const opt = document.createElement('option');
    opt.value = m.mapId;
    opt.textContent = `${m.name} (${m.mapId})`;
    addSelect.appendChild(opt);
  }
  addSelect.value = state.mapGroupAddMapId;
  addSelect.disabled = addable.length === 0;
  addSelect.addEventListener('change', () => actions.setMapGroupAddMapId(addSelect.value));
  wrap.appendChild(addSelect);

  const addBtn = document.createElement('button');
  addBtn.type = 'button';
  addBtn.textContent = 'Add Map to Group';
  Object.assign(addBtn.style, buttonStyle('#0f766e'));
  addBtn.disabled = addable.length === 0;
  addBtn.addEventListener('click', () => {
    const mapId = state.mapGroupAddMapId || addSelect.value;
    if (!mapId) {
      actions.setTileEditorStatus('Pick a map to add first.');
      actions.render();
      return;
    }
    void runSpawningAdminCall(
      actions,
      `Added '${mapId}' to group '${group.groupId}'.`,
      'Failed to add map to group',
      () => actions.addMapToGroup(group.groupId, mapId),
    ).then((ok) => {
      if (ok) actions.setMapGroupAddMapId('');
    });
  });
  wrap.appendChild(addBtn);

  // --- Delete group ---
  const deleteBtn = document.createElement('button');
  deleteBtn.type = 'button';
  deleteBtn.textContent = 'Delete Group';
  Object.assign(deleteBtn.style, buttonStyle('#7f1d1d'));
  deleteBtn.style.marginTop = '4px';
  deleteBtn.addEventListener('click', () => {
    if (!window.confirm(`Delete map group '${group.groupId}'?`)) return;
    void runSpawningAdminCall(
      actions,
      `Map group '${group.groupId}' deleted.`,
      'Failed to delete map group',
      () => actions.deleteMapGroup(group.groupId),
    ).then((ok) => {
      if (ok) actions.setSelectedMapGroupId('');
    });
  });
  wrap.appendChild(deleteBtn);

  return wrap;
}

function parseWhole(value: string): number | null {
  const n = Number(value);
  if (!Number.isFinite(n)) return null;
  return Math.floor(n);
}

function safeJsonArray(raw: string): unknown[] {
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function subtabButton(label: string, selected: boolean, onClick: () => void): HTMLButtonElement {
  const button = document.createElement('button');
  button.type = 'button';
  button.textContent = label;
  Object.assign(button.style, {
    padding: '8px 12px',
    borderRadius: '6px',
    border: selected ? '1px solid #38bdf8' : '1px solid #334155',
    background: selected ? 'rgba(56, 189, 248, 0.16)' : 'rgba(15, 23, 42, 0.7)',
    color: selected ? '#e0f2fe' : '#cbd5e1',
    cursor: 'pointer',
  });
  button.addEventListener('click', onClick);
  return button;
}
