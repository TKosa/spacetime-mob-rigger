import { describe, expect, it } from 'vitest';
import { reducers } from '../../src/spacetime/generated';
import AdminSpawnRulesRow from '../../src/spacetime/generated/admin_spawn_rules_table';
import AdminSpawnZonesRow from '../../src/spacetime/generated/admin_spawn_zones_table';
import CurrentMapRuntimeEntitiesRow from '../../src/spacetime/generated/current_map_runtime_entities_table';
import EnqueueIntentReducer from '../../src/spacetime/generated/enqueue_intent_reducer';
import VerifyMapAccessReducer from '../../src/spacetime/generated/verify_map_access_reducer';

describe('generated schema contract smoke', () => {
  it('exposes reducer definitions required by frontend modules', () => {
    expect(EnqueueIntentReducer.args).toBeTruthy();
    expect(VerifyMapAccessReducer.args).toBeTruthy();
    expect(reducers.enqueueIntent?.paramsType).toBeTruthy();
    expect(reducers.clearIntentQueue?.paramsType).toBeTruthy();
    expect(reducers.verifyMapAccess?.paramsType).toBeTruthy();
    expect(reducers.adminSetMapTile?.paramsType).toBeTruthy();
  });

  it('exposes row schemas required by admin/map/player subscriptions', () => {
    expect(AdminSpawnZonesRow).toBeTruthy();
    expect(AdminSpawnRulesRow).toBeTruthy();
    expect(CurrentMapRuntimeEntitiesRow).toBeTruthy();
  });
});
