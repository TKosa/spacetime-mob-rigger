import type { GameState, TilePosition } from '../../model/gamestate/GameState';
import {
    ENTITY_FADE_IN_DURATION_MS,
    ENTITY_FADE_OUT_DURATION_MS,
    ENTITY_TURN_DURATION_MS,
    REMOTE_TELEPORT_SNAP_DISTANCE,
} from './constants';
import { DEFAULT_SERVER_TICK_INTERVAL_MS } from '../../utils/tickTiming';
import type { ActorVisual, InterpolatedActorData, InterpolatedEntityState, PixelPosition, VisualEffect } from './types';

type MovementProgressProfile = (progress: number) => number;

const SMOOTH_MOVEMENT_PROFILE: MovementProgressProfile = (progress) => progress;

const ACTIVE_MOVEMENT_PROFILE: MovementProgressProfile = SMOOTH_MOVEMENT_PROFILE;

export class EntityManager {
    private static readonly TURN_DURATION_FACTOR = ENTITY_TURN_DURATION_MS / DEFAULT_SERVER_TICK_INTERVAL_MS;
    private static readonly DEBUG_WORLD_CONTINUITY = true;

    private actorVisuals = new Map<string, InterpolatedEntityState<InterpolatedActorData>>();
    private pendingActorSnaps = new Map<string, TilePosition>();
    private activeEffects: VisualEffect[] = [];
    private turnDurationMs = ENTITY_TURN_DURATION_MS;

    constructor() {}

    public getActorVisuals(): Map<string, InterpolatedEntityState<InterpolatedActorData>> {
        return this.actorVisuals;
    }

    public getSelfActorState(gameState: GameState): InterpolatedEntityState<InterpolatedActorData> | null {
        const selfActorId = gameState.getSelfEntityId() ?? 'self:local';
        const useContinuousOverworldInterpolation = gameState.getMap().mapKind === 'overworld';
        return this.actorVisuals.get(selfActorId) ?? null;
    }

    public markActorSnap(entityId: string, target: TilePosition): void {
        if (!entityId) {
            return;
        }
        this.pendingActorSnaps.set(entityId, { ...target });
    }

    public addEffect(effect: VisualEffect): void {
        this.activeEffects.push(effect);
    }

    public getActiveEffects(): VisualEffect[] {
        return this.activeEffects;
    }

    public updateEffects(deltaSeconds: number): boolean {
        if (this.activeEffects.length === 0) return false;

        this.activeEffects = this.activeEffects.filter((effect) => {
            effect.update(deltaSeconds);
            const keep = !effect.isComplete();
            if (!keep) {
                effect.disposeScene?.();
            }
            return keep;
        });

        return this.activeEffects.length > 0;
    }

    public renderEffectsOverlay(ctx: CanvasRenderingContext2D): void {
        for (const effect of this.activeEffects) {
            if (!effect.renderOverlay) {
                continue;
            }
            ctx.save();
            effect.renderOverlay(ctx);
            ctx.restore();
        }
    }

    public clear(): void {
        this.actorVisuals.clear();
        this.pendingActorSnaps.clear();
        this.clearEffects();
    }

    public clearEffects(): void {
        for (const effect of this.activeEffects) {
            effect.disposeScene?.();
        }
        this.activeEffects = [];
    }

    public reprojectActorWorldCenters(resolveWorldCenter: (position: TilePosition) => PixelPosition): void {
        for (const state of this.actorVisuals.values()) {
            state.currentCenter = resolveWorldCenter(state.current);
            state.targetCenter = resolveWorldCenter(state.target);
            this.recalculateWorldMoveSpeed(state);
        }
    }

    public updateActorVisuals(
        deltaSeconds: number,
        gameState: GameState,
        lastCharacterPosition: TilePosition | null,
        selfSnapTarget: TilePosition | null,
        localCharacterRotation: number,
        playerDisplayName: string,
        resolveWorldCenter: (position: TilePosition) => PixelPosition
    ): { hasActiveAnimation: boolean; clearedSnapTarget: boolean } {
        const nowMs = performance.now();
        let hasActiveAnimation = false;
        let clearedSnapTarget = false;

        const previousTurnDurationMs = this.turnDurationMs;
        this.turnDurationMs = this.resolveTurnDurationMs(gameState);
        if (this.turnDurationMs !== previousTurnDurationMs) {
            for (const state of this.actorVisuals.values()) {
                this.recalculateWorldMoveSpeed(state);
            }
        }

        const selfActorId = gameState.getSelfEntityId() ?? 'self:local';
        const useContinuousOverworldInterpolation = gameState.getMap().mapKind === 'overworld';

        for (const state of this.actorVisuals.values()) {
            state.isInServerSet = false;
        }

        const selfPosition = lastCharacterPosition ?? gameState.getCharacterPosition();
        const selfAppearance = gameState.getSelfAppearance();

        const sources: InterpolatedActorData[] = [
            {
                id: selfActorId,
                kind: 'self',
                entityType: selfAppearance.entityType,
                color: selfAppearance.color,
                accessoriesJson: selfAppearance.accessoriesJson,
                position: selfPosition,
                rotation: localCharacterRotation,
                displayName: playerDisplayName || undefined,
                forceSnap:
                    selfSnapTarget?.x === selfPosition.x &&
                    selfSnapTarget?.y === selfPosition.y,
            },
            ...gameState.getRemotePlayers().map((player: any) => ({
                id: player.entityId,
                playerId: player.playerId,
                kind: 'remotePlayer' as const,
                entityType: player.entityType,
                color: player.color,
                accessoriesJson: player.accessoriesJson,
                position: player.position,
                prevMapX: player.prevMapX,
                prevMapY: player.prevMapY,
                rotation: player.rotation,
                displayName: player.displayName,
                hp: player.hp,
                maxHp: player.maxHp,
                stamina: player.stamina,
                maxStamina: player.maxStamina,
                isEntering: player.isEntering,
                isExiting: player.isExiting,
                forceSnap: player.forceSnap,
            })),
            ...gameState.getRuntimeMobs().map((mob: any) => ({
                id: mob.entityId,
                kind: 'mob' as const,
                entityType: mob.entityType,
                displayName: mob.displayName,
                color: mob.color,
                accessoriesJson: mob.accessoriesJson,
                position: mob.position,
                prevMapX: mob.prevMapX,
                prevMapY: mob.prevMapY,
                rotation: mob.rotation,
                hp: mob.hp,
                maxHp: mob.maxHp,
                stamina: mob.stamina,
                maxStamina: mob.maxStamina,
                mobInventoryValue: mob.mobInventoryValue,
                mobInventoryItemsJson: mob.mobInventoryItemsJson,
                isEntering: mob.isEntering,
                isExiting: mob.isExiting,
                forceSnap: mob.forceSnap,
            })),
        ];

        for (const actor of sources) {
            const existing = this.actorVisuals.get(actor.id);
            const resolvedRotation =
                typeof actor.rotation === 'number'
                    ? actor.rotation
                    : existing?.data.rotation;
            const actorWithRotation: InterpolatedActorData = {
                ...actor,
                rotation: resolvedRotation,
            };
            const allowLargeJumpInterpolation = (
                useContinuousOverworldInterpolation
                && actorWithRotation.id === selfActorId
            );

            const state = this.getOrCreateInterpolatedState(
                actorWithRotation.id,
                actorWithRotation.position,
                actorWithRotation,
                nowMs,
                selfActorId,
                resolveWorldCenter,
                allowLargeJumpInterpolation
            );
            state.isInServerSet = true;
            state.lastServerSeenAtMs = nowMs;

            let shouldForceSnap = actorWithRotation.forceSnap === true;
            const pendingSnap = this.pendingActorSnaps.get(actorWithRotation.id);
            if (pendingSnap) {
                this.pendingActorSnaps.delete(actorWithRotation.id);
                if (
                    pendingSnap.x === actorWithRotation.position.x &&
                    pendingSnap.y === actorWithRotation.position.y
                ) {
                    shouldForceSnap = true;
                } else {
                    // Rebase from snap location, then animate toward latest authoritative position.
                    state.current = { ...pendingSnap };
                    state.currentCenter = resolveWorldCenter(pendingSnap);
                    this.recalculateWorldMoveSpeed(state);
                }
            }

            this.updateInterpolatedStateTarget(
                state,
                actorWithRotation.position,
                shouldForceSnap,
                resolveWorldCenter,
                allowLargeJumpInterpolation
            );

            const isExiting = (actorWithRotation as any).isExiting;
            if (isExiting) {
                if (state.fadeState !== 'fadingOut') {
                    this.beginOpacityFade(
                        state,
                        0,
                        nowMs,
                        this.estimateFadeOutDurationMs(state),
                        'fadingOut'
                    );
                }
            } else {
                // Normal visibility or entering
                if (state.fadeState === 'fadingOut' || state.opacity < 1) {
                    if (state.fadeState !== 'fadingIn') {
                        this.beginOpacityFade(state, 1, nowMs, ENTITY_FADE_IN_DURATION_MS, 'fadingIn');
                    }
                }
            }

            if (actorWithRotation.id === selfActorId && shouldForceSnap) {
                clearedSnapTarget = true;
            }
        }

        for (const [id, state] of this.actorVisuals.entries()) {
            if (!state.isInServerSet) {
                if (state.fadeState !== 'fadingOut') {
                    this.beginOpacityFade(
                        state,
                        0,
                        nowMs,
                        this.estimateFadeOutDurationMs(state),
                        'fadingOut'
                    );
                }

                if (state.opacity <= 0 && state.fadeState === 'fadingOut') {
                    this.actorVisuals.delete(id);
                    continue;
                }
            }

            const animating = this.advanceInterpolatedState(state, deltaSeconds, nowMs);
            if (animating) hasActiveAnimation = true;
        }

        return { hasActiveAnimation, clearedSnapTarget };
    }

    private getOrCreateInterpolatedState(
        id: string,
        position: TilePosition,
        data: InterpolatedActorData,
        nowMs: number,
        selfActorId: string,
        resolveWorldCenter: (position: TilePosition) => PixelPosition,
        allowLargeJumpInterpolation: boolean
    ): InterpolatedEntityState<InterpolatedActorData> {
        const existing = this.actorVisuals.get(id);
        if (existing) {
            existing.data = data;
            return existing;
        }

        // Use previous position provided by server for smooth entry (fix pop-in)
        const startX = (data as any).prevMapX ?? position.x;
        const startY = (data as any).prevMapY ?? position.y;

        const startPosition = { x: startX, y: startY };
        const created: InterpolatedEntityState<InterpolatedActorData> = {
            current: startPosition,
            target: { ...position },
            currentCenter: resolveWorldCenter(startPosition),
            targetCenter: resolveWorldCenter(position),
            worldMoveSpeedPerSecond: 0,
            hopStartCenter: resolveWorldCenter(startPosition),
            hopStartPosition: { ...startPosition },
            hopStartMs: nowMs,
            hopDurationMs: 0,
            opacity: 0,
            fadeState: 'fadingIn',
            fadeFromOpacity: 0,
            fadeToOpacity: 1,
            fadeStartedAtMs: nowMs,
            fadeDurationMs: ENTITY_FADE_IN_DURATION_MS,
            lastServerSeenAtMs: nowMs,
            isInServerSet: true,
            data
        };

        if (id === selfActorId) {
            created.opacity = 1;
            created.fadeState = 'visible';
            created.fadeFromOpacity = 1;
            created.fadeToOpacity = 1;
            created.fadeDurationMs = 1;
        } else if ((data as any).isExiting) {
            // Entity's first appearance IS its exit (rapid in→out). Start fully
            // visible so the subsequent fade-out is actually seen.
            created.opacity = 1;
            created.fadeState = 'visible';
            created.fadeFromOpacity = 1;
            created.fadeToOpacity = 1;
            created.fadeDurationMs = 1;
        }

        // Never lerp large jumps (map swaps, teleports, stale buffered updates).
        const spawnWorldDx = created.targetCenter.x - created.currentCenter.x;
        const spawnWorldDy = created.targetCenter.y - created.currentCenter.y;
        const spawnWorldDistance = Math.sqrt((spawnWorldDx * spawnWorldDx) + (spawnWorldDy * spawnWorldDy));
        const spawnWorldSnapThreshold = this.estimateWorldSnapThreshold(position, resolveWorldCenter);
        if (!allowLargeJumpInterpolation && spawnWorldDistance > spawnWorldSnapThreshold) {
            if (EntityManager.DEBUG_WORLD_CONTINUITY && id === selfActorId) {
                console.warn('[WORLDDBG entity] spawn snap', {
                    expectation: 'EXPECTATION: self actor should not hit spawn snap during normal boundary crossing.',
                    spawnWorldDistance,
                    spawnWorldSnapThreshold,
                    startPosition,
                    target: position,
                });
            }
            created.current = { ...created.target };
            created.currentCenter = { ...created.targetCenter };
        }

        this.recalculateWorldMoveSpeed(created);
        this.actorVisuals.set(id, created);
        return created;
    }

    private updateInterpolatedStateTarget(
        state: InterpolatedEntityState,
        position: TilePosition,
        forceSnap: boolean,
        resolveWorldCenter: (position: TilePosition) => PixelPosition,
        allowLargeJumpInterpolation: boolean
    ): void {
        if (forceSnap) {
            state.targetCenter = resolveWorldCenter(position);
            state.current = { ...position };
            state.target = { ...position };
            state.currentCenter = { ...state.targetCenter };
            state.hopStartPosition = { ...state.target };
            state.worldMoveSpeedPerSecond = 0;
            state.hopStartCenter = { ...state.targetCenter };
            state.hopDurationMs = 0;
            return;
        }

        const targetUnchanged = state.target.x === position.x && state.target.y === position.y;
        if (targetUnchanged) {
            return;
        }

        const nextTargetCenter = resolveWorldCenter(position);
        const worldDx = nextTargetCenter.x - state.currentCenter.x;
        const worldDy = nextTargetCenter.y - state.currentCenter.y;
        const worldDistance = Math.sqrt((worldDx * worldDx) + (worldDy * worldDy));
        const worldSnapThreshold = this.estimateWorldSnapThreshold(position, resolveWorldCenter);
        if (!allowLargeJumpInterpolation && worldDistance > worldSnapThreshold) {
            if (EntityManager.DEBUG_WORLD_CONTINUITY && state.data.kind === 'self') {
                console.warn('[WORLDDBG entity] runtime snap', {
                    expectation: 'EXPECTATION: self actor should interpolate across streamed boundary; no runtime snap.',
                    worldDistance,
                    worldSnapThreshold,
                    current: state.current,
                    target: position,
                });
            }
            const snappedCenter = nextTargetCenter;
            state.current = { ...position };
            state.target = { ...position };
            state.currentCenter = { ...snappedCenter };
            state.targetCenter = { ...snappedCenter };
            state.hopStartPosition = { ...position };
            state.hopStartCenter = { ...snappedCenter };
            state.worldMoveSpeedPerSecond = 0;
            state.hopDurationMs = 0;
            return;
        }

        state.hopStartPosition = { ...state.current };
        state.hopStartCenter = { ...state.currentCenter };
        state.targetCenter = nextTargetCenter;
        state.target = { ...position };
        this.recalculateWorldMoveSpeed(state);
    }

    private estimateWorldSnapThreshold(
        position: TilePosition,
        resolveWorldCenter: (position: TilePosition) => PixelPosition
    ): number {
        const center = resolveWorldCenter(position);
        const eastCenter = resolveWorldCenter({ x: position.x + 1, y: position.y });
        const southCenter = resolveWorldCenter({ x: position.x, y: position.y + 1 });
        const eastStep = Math.sqrt(
            Math.pow(eastCenter.x - center.x, 2) +
            Math.pow(eastCenter.y - center.y, 2)
        );
        const southStep = Math.sqrt(
            Math.pow(southCenter.x - center.x, 2) +
            Math.pow(southCenter.y - center.y, 2)
        );
        const approxTileStep = Math.max(1, Math.min(eastStep, southStep));
        return approxTileStep * REMOTE_TELEPORT_SNAP_DISTANCE;
    }

    private advanceInterpolatedState(
        state: InterpolatedEntityState,
        deltaSeconds: number,
        nowMs: number
    ): boolean {
        if (state.hopDurationMs > 0) {
            const elapsed = nowMs - state.hopStartMs;
            const t = Math.max(0, Math.min(1, elapsed / state.hopDurationMs));
            const eased = ACTIVE_MOVEMENT_PROFILE(t);
            state.currentCenter = {
                x: state.hopStartCenter.x + (state.targetCenter.x - state.hopStartCenter.x) * eased,
                y: state.hopStartCenter.y + (state.targetCenter.y - state.hopStartCenter.y) * eased,
            };
            state.current = {
                x: state.hopStartPosition.x + (state.target.x - state.hopStartPosition.x) * eased,
                y: state.hopStartPosition.y + (state.target.y - state.hopStartPosition.y) * eased,
            };
        } else {
            state.current = { ...state.target };
            state.currentCenter = { ...state.targetCenter };
        }

        this.advanceOpacityFade(state, nowMs);

        const positionAnimating = !this.isCloseToTarget(state.currentCenter, state.targetCenter);
        const opacityAnimating = state.fadeState !== 'visible';

        return positionAnimating || opacityAnimating;
    }

    private isCloseToTarget(current: { x: number; y: number }, target: { x: number; y: number }): boolean {
        const threshold = 0.05; // Within 5% of a tile
        const dx = Math.abs(current.x - target.x);
        const dy = Math.abs(current.y - target.y);
        return dx < threshold && dy < threshold;
    }

    private estimateFadeOutDurationMs(state: InterpolatedEntityState): number {
        const dx = state.targetCenter.x - state.currentCenter.x;
        const dy = state.targetCenter.y - state.currentCenter.y;
        const distWorld = Math.sqrt(dx * dx + dy * dy);
        if (distWorld <= Number.EPSILON || state.worldMoveSpeedPerSecond <= Number.EPSILON) {
            return ENTITY_FADE_OUT_DURATION_MS;
        }
        const moveMs = (distWorld / state.worldMoveSpeedPerSecond) * 1000;
        return Math.max(120, Math.min(ENTITY_FADE_OUT_DURATION_MS, moveMs));
    }

    private recalculateWorldMoveSpeed(state: InterpolatedEntityState): void {
        const tileDx = state.target.x - state.current.x;
        const tileDy = state.target.y - state.current.y;
        const tileDistance = Math.sqrt(tileDx * tileDx + tileDy * tileDy);
        const worldDx = state.targetCenter.x - state.currentCenter.x;
        const worldDy = state.targetCenter.y - state.currentCenter.y;
        const worldDistance = Math.sqrt(worldDx * worldDx + worldDy * worldDy);
        if (tileDistance <= Number.EPSILON || worldDistance <= Number.EPSILON) {
            state.worldMoveSpeedPerSecond = 0;
            state.hopDurationMs = 0;
            state.hopStartPosition = { ...state.current };
            state.hopStartCenter = { ...state.currentCenter };
            return;
        }
        const durationSeconds = this.turnDurationMs / 1000;
        state.worldMoveSpeedPerSecond = worldDistance / durationSeconds;
        state.hopStartPosition = { ...state.current };
        state.hopStartCenter = { ...state.currentCenter };
        state.hopStartMs = performance.now();
        state.hopDurationMs = this.turnDurationMs;
    }

    private resolveTurnDurationMs(gameState: GameState): number {
        const tickIntervalMs = gameState.getServerTickIntervalMs();
        if (!Number.isFinite(tickIntervalMs) || tickIntervalMs <= 0) {
            return ENTITY_TURN_DURATION_MS;
        }
        return Math.max(1, Math.floor(tickIntervalMs * EntityManager.TURN_DURATION_FACTOR));
    }

    private beginOpacityFade(
        state: InterpolatedEntityState,
        targetOpacity: number,
        nowMs: number,
        durationMs: number,
        fadeState: 'fadingIn' | 'fadingOut'
    ): void {
        if (state.fadeState === fadeState && state.fadeToOpacity === targetOpacity) {
            return;
        }

        state.fadeState = fadeState;
        state.fadeFromOpacity = state.opacity;
        state.fadeToOpacity = targetOpacity;
        state.fadeStartedAtMs = nowMs;
        state.fadeDurationMs = Math.max(1, durationMs);
    }

    private advanceOpacityFade(state: InterpolatedEntityState, nowMs: number): void {
        if (state.fadeState === 'visible') {
            return;
        }

        const elapsedMs = nowMs - state.fadeStartedAtMs;
        const progress = Math.max(0, Math.min(1, elapsedMs / state.fadeDurationMs));
        state.opacity = state.fadeFromOpacity + (state.fadeToOpacity - state.fadeFromOpacity) * progress;

        if (progress >= 1) {
            state.opacity = state.fadeToOpacity;
            if (state.fadeToOpacity >= 1) {
                state.fadeState = 'visible';
            }
        }
    }
}
