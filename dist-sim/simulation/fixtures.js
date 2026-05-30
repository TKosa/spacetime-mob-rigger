import { buildDemoMap } from '../model/GameState.js';
export const CHARACTER_FIXTURES = {
    scout: {
        id: 'char-scout',
        name: 'Pathfinder Arlen',
        classId: 'scout',
        position: { x: 2, y: 2 },
        maxHp: 120,
        statuses: [
            {
                id: 'status.focus',
                name: 'Tactical Focus',
                duration: 2
            }
        ]
    }
};
export const MONSTER_FIXTURES = {
    slime: {
        id: 'mob-slime',
        name: 'Amber Slime',
        speciesId: 'slime-basic',
        position: { x: 4, y: 2 },
        maxHp: 80
    }
};
export const SKILL_FIXTURES = {
    quickShot: {
        id: 'skill-quick-shot',
        name: 'Quick Shot',
        damage: 35,
        cooldownTicks: 2,
        range: 5
    }
};
export const DEMO_MAP = buildDemoMap(8, 6);
