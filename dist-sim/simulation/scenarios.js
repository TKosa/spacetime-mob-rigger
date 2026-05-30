import { CHARACTER_FIXTURES, DEMO_MAP, MONSTER_FIXTURES, SKILL_FIXTURES } from './fixtures.js';
const movementAndCombat = {
    id: 'scout-vs-slime-basic',
    description: 'Validates status upkeep, queued movement, and ranged skill damage resolution.',
    map: DEMO_MAP,
    characters: [CHARACTER_FIXTURES.scout],
    monsters: [MONSTER_FIXTURES.slime],
    skills: [SKILL_FIXTURES.quickShot],
    script: [
        { tick: 1, entityId: CHARACTER_FIXTURES.scout.id, type: 'move', destination: { x: 3, y: 2 } },
        {
            tick: 2,
            entityId: CHARACTER_FIXTURES.scout.id,
            type: 'skill',
            skillId: SKILL_FIXTURES.quickShot.id,
            targetId: MONSTER_FIXTURES.slime.id
        }
    ],
    totalTicks: 3,
    expectedEvents: [
        {
            tick: 1,
            phase: 'statusUpkeep',
            type: 'statusTick',
            entityId: CHARACTER_FIXTURES.scout.id,
            statusId: 'status.focus',
            remaining: 1,
            hp: 120
        },
        {
            tick: 1,
            phase: 'movementAndCollisions',
            type: 'moveCommitted',
            entityId: CHARACTER_FIXTURES.scout.id,
            to: { x: 3, y: 2 }
        },
        {
            tick: 1,
            phase: 'lootCommit',
            type: 'tickComplete',
            note: 'Tick 1 resolved 0 combat events'
        },
        {
            tick: 2,
            phase: 'statusUpkeep',
            type: 'statusTick',
            entityId: CHARACTER_FIXTURES.scout.id,
            statusId: 'status.focus',
            remaining: 0,
            hp: 120
        },
        {
            tick: 2,
            phase: 'statusUpkeep',
            type: 'statusExpired',
            entityId: CHARACTER_FIXTURES.scout.id,
            statusId: 'status.focus'
        },
        {
            tick: 2,
            phase: 'skillScripts',
            type: 'skillQueued',
            entityId: CHARACTER_FIXTURES.scout.id,
            skillId: SKILL_FIXTURES.quickShot.id,
            targetId: MONSTER_FIXTURES.slime.id
        },
        {
            tick: 2,
            phase: 'combatDamage',
            type: 'damageApplied',
            sourceId: CHARACTER_FIXTURES.scout.id,
            targetId: MONSTER_FIXTURES.slime.id,
            amount: SKILL_FIXTURES.quickShot.damage,
            targetHp: MONSTER_FIXTURES.slime.maxHp - SKILL_FIXTURES.quickShot.damage
        },
        {
            tick: 2,
            phase: 'lootCommit',
            type: 'tickComplete',
            note: 'Tick 2 resolved 1 combat events'
        },
        {
            tick: 3,
            phase: 'lootCommit',
            type: 'tickComplete',
            note: 'Tick 3 resolved 0 combat events'
        }
    ]
};
export const SCENARIOS = [movementAndCombat];
