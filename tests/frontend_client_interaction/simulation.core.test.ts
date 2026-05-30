import { describe, expect, it } from 'vitest';
import { TickSimulation } from '../../src/simulation/TickSimulation';
import { SCENARIOS } from '../../src/simulation/scenarios';
import type {
  SimulationEvent,
  SimulationScenario,
  SimulationCharacterSeed,
  SimulationMonsterSeed,
  TickMetricsReporter
} from '../../src/simulation/types';
import { buildDemoMap } from '../../src/model/gamestate/GameState';
import { SKILL_FIXTURES } from '../../src/simulation/fixtures';

const silentReporter: TickMetricsReporter = {
  recordTick: () => { }
};

function isMoveRejected(
  event: SimulationEvent
): event is Extract<SimulationEvent, { type: 'moveRejected' }> {
  return event.type === 'moveRejected';
}

function isSkillRejected(
  event: SimulationEvent
): event is Extract<SimulationEvent, { type: 'skillRejected' }> {
  return event.type === 'skillRejected';
}

describe('TickSimulation', () => {
  it('matches the curated movement/combat scenario expectations', () => {
    const scenario = SCENARIOS[0];
    const simulation = new TickSimulation(scenario, silentReporter);
    const result = simulation.run();
    expect(result.events).toEqual(scenario.expectedEvents);
    expect(result.ticksExecuted).toBe(scenario.totalTicks);
  });

  it('rejects movement into blocked tiles deterministically', () => {
    const hero: SimulationCharacterSeed = {
      id: 'char-test',
      name: 'Test Hero',
      classId: 'debug',
      position: { x: 1, y: 1 },
      maxHp: 50
    };
    const map = buildDemoMap();
    (map.tiles[0][0] as any).walkable = false;

    const scenario: SimulationScenario = {
      id: 'collision-wall',
      description: 'moves into wall',
      map,
      characters: [hero],
      monsters: [],
      skills: [],
      script: [{ tick: 1, entityId: hero.id, type: 'move', destination: { x: 0, y: 0 } }],
      totalTicks: 1,
      expectedEvents: []
    };
    const simulation = new TickSimulation(scenario, silentReporter);
    const result = simulation.run();
    const rejection = result.events.find(isMoveRejected);
    expect(rejection).toBeTruthy();
    expect(rejection).toMatchObject({ reason: 'wall', attempted: { x: 0, y: 0 } });
  });

  it('rejects ranged skills that exceed the configured range', () => {
    const hero: SimulationCharacterSeed = {
      id: 'char-range',
      name: 'Range Hero',
      classId: 'scout',
      position: { x: 2, y: 2 },
      maxHp: 100
    };
    const monster: SimulationMonsterSeed = {
      id: 'mob-range',
      name: 'Far Slime',
      speciesId: 'slime',
      position: { x: 8, y: 2 },
      maxHp: 80
    };
    const scenario: SimulationScenario = {
      id: 'skill-range-check',
      description: 'validates range enforcement',
      map: buildDemoMap(),
      characters: [hero],
      monsters: [monster],
      skills: [SKILL_FIXTURES.quickShot],
      script: [
        {
          tick: 1,
          entityId: hero.id,
          type: 'skill',
          skillId: SKILL_FIXTURES.quickShot.id,
          targetId: monster.id
        }
      ],
      totalTicks: 1,
      expectedEvents: []
    };
    const simulation = new TickSimulation(scenario, silentReporter);
    const result = simulation.run();
    const rejection = result.events.find(isSkillRejected);
    expect(rejection).toBeTruthy();
    expect(rejection).toMatchObject({ reason: 'out-of-range' });
  });

  it('keeps 20 hex entities within map bounds across 10 ticks', () => {
    const map = buildDemoMap(12, 12);

    const monsters: SimulationMonsterSeed[] = Array.from({ length: 20 }, (_, index) => {
      const x = index % 5;
      const y = Math.floor(index / 5);
      return {
        id: `triangle-guy-${index}`,
        name: `Triangle Guy ${index}`,
        speciesId: 'triangle-guy',
        position: { x, y },
        maxHp: 30
      };
    });

    const scenario: SimulationScenario = {
      id: 'hex-entity-bounds',
      description: '20 hex entities stay within bounds over 10 ticks',
      map,
      characters: [],
      monsters,
      skills: [],
      script: [],
      totalTicks: 10,
      expectedEvents: []
    };

    const simulation = new TickSimulation(scenario, silentReporter);
    const result = simulation.run();

    const positions = new Map<string, { x: number; y: number }>();
    for (const monster of monsters) {
      positions.set(monster.id, { ...monster.position });
    }

    for (const event of result.events) {
      if (event.type !== 'moveCommitted') {
        continue;
      }
      expect(event.to.x).toBeGreaterThanOrEqual(0);
      expect(event.to.y).toBeGreaterThanOrEqual(0);
      expect(event.to.x).toBeLessThan(map.width);
      expect(event.to.y).toBeLessThan(map.height);
      positions.set(event.entityId, { x: event.to.x, y: event.to.y });
    }

    for (const position of positions.values()) {
      expect(position.x).toBeGreaterThanOrEqual(0);
      expect(position.y).toBeGreaterThanOrEqual(0);
      expect(position.x).toBeLessThan(map.width);
      expect(position.y).toBeLessThan(map.height);
    }

    expect(result.ticksExecuted).toBe(10);
  });
});
