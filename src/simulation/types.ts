import type { MapDefinition, TilePosition } from '../model/gamestate/GameState';

export type SimulationPhase =
  | 'statusUpkeep'
  | 'movementAndCollisions'
  | 'skillScripts'
  | 'combatDamage'
  | 'lootCommit';

export interface StatusEffectSeed {
  readonly id: string;
  readonly name: string;
  readonly duration: number;
  readonly perTick?: {
    readonly hpDelta?: number;
  };
}

interface BaseEntitySeed {
  readonly id: string;
  readonly name: string;
  readonly position: TilePosition;
  readonly maxHp: number;
  readonly statuses?: StatusEffectSeed[];
}

export interface SimulationCharacterSeed extends BaseEntitySeed {
  readonly classId: string;
}

export interface SimulationMonsterSeed extends BaseEntitySeed {
  readonly speciesId: string;
}

export interface SimulationSkillDefinition {
  readonly id: string;
  readonly name: string;
  readonly damage: number;
  readonly cooldownTicks: number;
  readonly range: number;
}

export interface ScriptedMoveIntent {
  readonly tick: number;
  readonly entityId: string;
  readonly type: 'move';
  readonly destination: TilePosition;
}

export interface ScriptedSkillIntent {
  readonly tick: number;
  readonly entityId: string;
  readonly type: 'skill';
  readonly skillId: string;
  readonly targetId: string;
}

export type ScriptedIntent = ScriptedMoveIntent | ScriptedSkillIntent;

export type SimulationEvent =
  | {
      readonly tick: number;
      readonly phase: 'statusUpkeep';
      readonly type: 'statusTick';
      readonly entityId: string;
      readonly statusId: string;
      readonly remaining: number;
      readonly hp?: number;
    }
  | {
      readonly tick: number;
      readonly phase: 'statusUpkeep';
      readonly type: 'statusExpired';
      readonly entityId: string;
      readonly statusId: string;
    }
  | {
      readonly tick: number;
      readonly phase: 'movementAndCollisions';
      readonly type: 'moveCommitted';
      readonly entityId: string;
      readonly to: TilePosition;
    }
  | {
      readonly tick: number;
      readonly phase: 'movementAndCollisions';
      readonly type: 'moveRejected';
      readonly entityId: string;
      readonly reason: 'out-of-bounds' | 'wall' | 'occupied';
      readonly attempted: TilePosition;
    }
  | {
      readonly tick: number;
      readonly phase: 'skillScripts';
      readonly type: 'skillQueued';
      readonly entityId: string;
      readonly skillId: string;
      readonly targetId: string;
    }
  | {
      readonly tick: number;
      readonly phase: 'skillScripts';
      readonly type: 'skillRejected';
      readonly entityId: string;
      readonly skillId: string;
      readonly reason: 'cooldown' | 'missing-target' | 'out-of-range';
    }
  | {
      readonly tick: number;
      readonly phase: 'combatDamage';
      readonly type: 'damageApplied';
      readonly sourceId: string;
      readonly targetId: string;
      readonly amount: number;
      readonly targetHp: number;
    }
  | {
      readonly tick: number;
      readonly phase: 'combatDamage';
      readonly type: 'targetDefeated';
      readonly targetId: string;
    }
  | {
      readonly tick: number;
      readonly phase: 'lootCommit';
      readonly type: 'tickComplete';
      readonly note: string;
    };

export interface SimulationScenario {
  readonly id: string;
  readonly description: string;
  readonly map: MapDefinition;
  readonly characters: SimulationCharacterSeed[];
  readonly monsters: SimulationMonsterSeed[];
  readonly skills: SimulationSkillDefinition[];
  readonly script: ScriptedIntent[];
  readonly totalTicks: number;
  readonly expectedEvents: SimulationEvent[];
}

export interface PhaseDuration {
  readonly phase: SimulationPhase;
  readonly durationMs: number;
}

export interface TickMetricsSnapshot {
  readonly tick: number;
  readonly durations: PhaseDuration[];
}

export interface TickMetricsReporter {
  recordTick(snapshot: TickMetricsSnapshot): void;
}

export interface SimulationRunResult {
  readonly events: SimulationEvent[];
  readonly ticksExecuted: number;
}
