class NullTickMetricsReporter {
    recordTick(_) {
        // intentionally empty
    }
}
export class ConsoleTickMetricsReporter {
    recordTick(snapshot) {
        // eslint-disable-next-line no-console
        console.log(JSON.stringify({
            metric: 'logs_server_metrics',
            tick: snapshot.tick,
            phases: snapshot.durations.map((entry) => ({ phase: entry.phase, durationMs: Number(entry.durationMs.toFixed(4)) }))
        }));
    }
}
export class TickSimulation {
    constructor(scenario, reporter) {
        this.skills = new Map();
        this.entities = new Map();
        this.actionsByTick = new Map();
        this.events = [];
        this.occupancy = new Map();
        this.pendingSkillIntents = [];
        this.pendingDamage = [];
        this.scenario = scenario;
        this.reporter = reporter ?? new NullTickMetricsReporter();
        scenario.skills.forEach((skill) => this.skills.set(skill.id, skill));
        this.bootstrapEntities(scenario.characters, 'character');
        this.bootstrapEntities(scenario.monsters, 'monster');
        this.precomputeActions();
    }
    run() {
        const totalTicks = this.scenario.totalTicks;
        for (let tick = 1; tick <= totalTicks; tick += 1) {
            this.pendingSkillIntents = [];
            this.pendingDamage = [];
            this.ingestActions(tick);
            const durations = [];
            durations.push(this.timePhase('statusUpkeep', () => this.applyStatusUpkeep(tick)));
            durations.push(this.timePhase('movementAndCollisions', () => this.resolveMovement(tick)));
            durations.push(this.timePhase('skillScripts', () => this.processSkillIntents(tick)));
            durations.push(this.timePhase('combatDamage', () => this.applyCombatResults(tick)));
            durations.push(this.timePhase('lootCommit', () => this.completeTick(tick)));
            this.reporter.recordTick({ tick, durations });
        }
        return {
            events: this.events,
            ticksExecuted: totalTicks
        };
    }
    timePhase(phase, runner) {
        const start = perf.now();
        runner();
        const durationMs = perf.now() - start;
        return { phase, durationMs };
    }
    bootstrapEntities(seeds, type) {
        seeds.forEach((seed) => {
            const entity = {
                id: seed.id,
                name: seed.name,
                type,
                position: { ...seed.position },
                hp: seed.maxHp,
                maxHp: seed.maxHp,
                statuses: (seed.statuses ?? []).map((status) => ({
                    id: status.id,
                    name: status.name,
                    remaining: status.duration,
                    perTickHpDelta: status.perTick?.hpDelta
                })),
                moveQueue: [],
                cooldowns: new Map()
            };
            this.entities.set(entity.id, entity);
            this.occupancy.set(this.toTileKey(entity.position), entity.id);
        });
    }
    precomputeActions() {
        this.scenario.script.forEach((intent) => {
            const bucket = this.actionsByTick.get(intent.tick) ?? [];
            bucket.push(intent);
            this.actionsByTick.set(intent.tick, bucket);
        });
    }
    ingestActions(tick) {
        const actions = this.actionsByTick.get(tick) ?? [];
        actions.forEach((action) => {
            if (action.type === 'move') {
                const entity = this.entities.get(action.entityId);
                if (!entity || entity.hp <= 0) {
                    return;
                }
                entity.moveQueue.push({ ...action.destination });
            }
            else {
                this.pendingSkillIntents.push(action);
            }
        });
    }
    applyStatusUpkeep(tick) {
        for (const entity of this.entityIterator()) {
            this.tickCooldowns(entity);
            for (const status of [...entity.statuses]) {
                if (entity.hp <= 0) {
                    continue;
                }
                if (status.perTickHpDelta) {
                    entity.hp = Math.min(entity.maxHp, entity.hp + status.perTickHpDelta);
                }
                status.remaining -= 1;
                this.events.push({
                    tick,
                    phase: 'statusUpkeep',
                    type: 'statusTick',
                    entityId: entity.id,
                    statusId: status.id,
                    remaining: Math.max(status.remaining, 0),
                    hp: entity.hp
                });
                if (status.remaining <= 0) {
                    const index = entity.statuses.indexOf(status);
                    if (index >= 0) {
                        entity.statuses.splice(index, 1);
                    }
                    this.events.push({
                        tick,
                        phase: 'statusUpkeep',
                        type: 'statusExpired',
                        entityId: entity.id,
                        statusId: status.id
                    });
                }
            }
        }
    }
    resolveMovement(tick) {
        for (const entity of this.entityIterator()) {
            if (entity.hp <= 0) {
                continue;
            }
            const next = entity.moveQueue.shift();
            if (!next) {
                continue;
            }
            const validation = this.validateTile(next);
            if (validation !== 'ok') {
                this.events.push({
                    tick,
                    phase: 'movementAndCollisions',
                    type: 'moveRejected',
                    entityId: entity.id,
                    reason: validation,
                    attempted: next
                });
                continue;
            }
            const currentKey = this.toTileKey(entity.position);
            this.occupancy.delete(currentKey);
            const destinationKey = this.toTileKey(next);
            this.occupancy.set(destinationKey, entity.id);
            entity.position = { ...next };
            this.events.push({
                tick,
                phase: 'movementAndCollisions',
                type: 'moveCommitted',
                entityId: entity.id,
                to: next
            });
        }
    }
    processSkillIntents(tick) {
        for (const intent of this.pendingSkillIntents) {
            const caster = this.entities.get(intent.entityId);
            const target = this.entities.get(intent.targetId);
            if (!caster || caster.hp <= 0) {
                continue;
            }
            const skill = this.skills.get(intent.skillId);
            if (!skill) {
                continue;
            }
            if (!target || target.hp <= 0) {
                this.events.push({
                    tick,
                    phase: 'skillScripts',
                    type: 'skillRejected',
                    entityId: caster.id,
                    skillId: skill.id,
                    reason: 'missing-target'
                });
                continue;
            }
            const remainingCooldown = caster.cooldowns.get(skill.id) ?? 0;
            if (remainingCooldown > 0) {
                this.events.push({
                    tick,
                    phase: 'skillScripts',
                    type: 'skillRejected',
                    entityId: caster.id,
                    skillId: skill.id,
                    reason: 'cooldown'
                });
                continue;
            }
            const distance = this.computeDistance(caster.position, target.position);
            if (distance > skill.range) {
                this.events.push({
                    tick,
                    phase: 'skillScripts',
                    type: 'skillRejected',
                    entityId: caster.id,
                    skillId: skill.id,
                    reason: 'out-of-range'
                });
                continue;
            }
            this.pendingDamage.push({ sourceId: caster.id, targetId: target.id, amount: skill.damage });
            caster.cooldowns.set(skill.id, skill.cooldownTicks);
            this.events.push({
                tick,
                phase: 'skillScripts',
                type: 'skillQueued',
                entityId: caster.id,
                skillId: skill.id,
                targetId: target.id
            });
        }
    }
    applyCombatResults(tick) {
        for (const result of this.pendingDamage) {
            const target = this.entities.get(result.targetId);
            if (!target || target.hp <= 0) {
                continue;
            }
            target.hp = Math.max(0, target.hp - result.amount);
            this.events.push({
                tick,
                phase: 'combatDamage',
                type: 'damageApplied',
                sourceId: result.sourceId,
                targetId: result.targetId,
                amount: result.amount,
                targetHp: target.hp
            });
            if (target.hp === 0) {
                const tileKey = this.toTileKey(target.position);
                this.occupancy.delete(tileKey);
                this.events.push({
                    tick,
                    phase: 'combatDamage',
                    type: 'targetDefeated',
                    targetId: target.id
                });
            }
        }
    }
    completeTick(tick) {
        this.events.push({
            tick,
            phase: 'lootCommit',
            type: 'tickComplete',
            note: `Tick ${tick} resolved ${this.pendingDamage.length} combat events`
        });
    }
    validateTile(position) {
        if (position.x < 0 || position.y < 0 || position.y >= this.scenario.map.height || position.x >= this.scenario.map.width) {
            return 'out-of-bounds';
        }
        const tile = this.getTile(position);
        if (!tile || !tile.walkable) {
            return 'wall';
        }
        const occupant = this.occupancy.get(this.toTileKey(position));
        if (occupant) {
            return 'occupied';
        }
        return 'ok';
    }
    getTile(position) {
        const row = this.scenario.map.tiles[position.y];
        return row?.[position.x];
    }
    computeDistance(a, b) {
        return Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
    }
    toTileKey(position) {
        return `${position.x},${position.y}`;
    }
    *entityIterator() {
        const entries = Array.from(this.entities.values());
        entries.sort((a, b) => a.id.localeCompare(b.id));
        for (const entity of entries) {
            yield entity;
        }
    }
    tickCooldowns(entity) {
        for (const [skillId, remaining] of entity.cooldowns.entries()) {
            if (remaining <= 0) {
                entity.cooldowns.delete(skillId);
                continue;
            }
            entity.cooldowns.set(skillId, remaining - 1);
        }
    }
}
const perf = typeof globalThis.performance !== 'undefined'
    ? globalThis.performance
    : {
        now: () => Date.now()
    };
