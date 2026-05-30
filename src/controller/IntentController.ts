import type {
  GameState,
  QueuedIntent,
  StateChangeDetail,
  StateChangeEvent,
  TilePosition,
} from '../model/gamestate/GameState';
import { generateClientIntentId } from '../model/gamestate/intentIds';
import {
  buildInputsFromSelection,
  normalizeInputTypes,
  type SpatialSelection,
  type Input,
  type InputType,
} from '../model/Input';
import type {
  TileMapRenderer,
  ActorHoverChangedEvent,
  ActorSelectedEvent,
  ActorTargetDetail,
  ObjectHoverChangedEvent,
  ObjectSelectedEvent,
  ObjectTargetDetail,
  TileHoverChangedEvent,
} from '../renderer/tilemap/TileMapRenderer';
import type { InputController, InputIntentDetail } from './InputController';
import type { EventHub } from '../events/EventHub';
import { INPUT_CLEAR_EVENT, INPUT_INTENT_EVENT } from './InputController';
import type { SpaceTimeClient } from '../spacetime/SpaceTimeClient';
import { ActionLogger } from '../utils/ActionLogger';
import { rotationToStorageInteger } from '../utils/rotation';
import { t } from '../i18n';
import { SKILL_TARGETING_STATE_EVENT, type SkillTargetCandidate, type SkillTargetingState } from '../events/SkillTargetingEvents';
import { WorldMovementPlanner } from './WorldMovementPlanner';

export interface IntentControllerConfig {
  client: SpaceTimeClient;
  characterId: string;
  instanceId: string;
  getTickTarget: () => number;
}

type ClientIntentPayload = Parameters<SpaceTimeClient['intents']['enqueueIntent']>[0]['payload'];

type EnqueueIntentPayload = ClientIntentPayload & (
  | { type: 'moveToTile'; position: TilePosition }
  | { type: 'turn'; direction: number; position: TilePosition }
  | { type: 'interact'; position: TilePosition }
  | { type: 'useSkill'; skillId: string; inputTypes: InputType[]; inputs: Input[] }
  | { type: 'useItem'; itemId: string; position: TilePosition; inputTypes: InputType[]; inputs: Input[] }
);

/**
 * IntentController bridges user input to game state and intent queue
 *
 * Responsibilities:
 * - Listen for input events (clicks, keyboard)
 * - Validate moves locally (bounds, walkability)
 * - Add destinations to local GameState queue
 * - Enqueue intents to server (for future intent-based movement)
 * - Update UI based on local queue state
 */
export class IntentController {
  private readonly inputController: InputController;
  private readonly renderer: TileMapRenderer;
  private readonly gameState: GameState;
  private readonly movementPlanner: WorldMovementPlanner;
  private readonly events: EventHub;
  private readonly statusEl: HTMLElement | null;
  private readonly config: IntentControllerConfig;
  private transitionLocked = false;
  private actionTargeting: {
    kind: 'skill' | 'item';
    actionId: string;
    label: string;
    inputTypes: InputType[];
    slotTypes: Array<'tile' | 'entity' | 'object'>;
    fixedInputs: Input[];
    requiredSlots: number;
    hovered: SkillTargetCandidate | null;
    selected: Array<SkillTargetCandidate | null>;
  } | null = null;

  constructor(
    inputController: InputController,
    renderer: TileMapRenderer,
    gameState: GameState,
    events: EventHub,
    config: IntentControllerConfig,
    statusEl?: HTMLElement | null
  ) {
    // Validate configuration to catch common mistakes
    if (!config.characterId || config.characterId.length === 0) {
      throw new Error('[IntentController] characterId must not be empty');
    }
    if (!config.instanceId || config.instanceId.length === 0) {
      throw new Error('[IntentController] instanceId must not be empty');
    }

    this.inputController = inputController;
    this.renderer = renderer;
    this.gameState = gameState;
    this.movementPlanner = new WorldMovementPlanner(gameState);
    this.events = events;
    this.config = config;
    this.statusEl = statusEl ?? null;

    this.events.on(INPUT_INTENT_EVENT, this.handleInput);
    this.events.on(INPUT_CLEAR_EVENT, this.handleClearRequest);
    this.gameState.addEventListener('stateChanged', this.handleStateChange as EventListener);
    this.renderer.addEventListener('actorHoverChanged', this.handleActorHoverChanged as EventListener);
    this.renderer.addEventListener('tileHoverChanged', this.handleTileHoverChanged as EventListener);
    this.renderer.addEventListener('actorSelected', this.handleActorSelected as EventListener);
    this.renderer.addEventListener('objectHoverChanged', this.handleObjectHoverChanged as EventListener);
    this.renderer.addEventListener('objectSelected', this.handleObjectSelected as EventListener);
    this.renderer.addEventListener('skillTargetingCancelled', this.handleSkillTargetingCancelled as EventListener);
  }

  public dispose(): void {
    this.events.off(INPUT_INTENT_EVENT, this.handleInput);
    this.events.off(INPUT_CLEAR_EVENT, this.handleClearRequest);
    this.gameState.removeEventListener('stateChanged', this.handleStateChange as EventListener);
    this.renderer.removeEventListener('actorHoverChanged', this.handleActorHoverChanged as EventListener);
    this.renderer.removeEventListener('tileHoverChanged', this.handleTileHoverChanged as EventListener);
    this.renderer.removeEventListener('actorSelected', this.handleActorSelected as EventListener);
    this.renderer.removeEventListener('objectHoverChanged', this.handleObjectHoverChanged as EventListener);
    this.renderer.removeEventListener('objectSelected', this.handleObjectSelected as EventListener);
    this.renderer.removeEventListener('skillTargetingCancelled', this.handleSkillTargetingCancelled as EventListener);
  }

  private handleInput = (detail: InputIntentDetail): void => {
    if (this.transitionLocked) {
      this.setStatus(t('intentStatus.transitionInProgress'));
      return;
    }

    switch (detail.type) {
      case 'moveToTile': {
        if (this.actionTargeting) {
          if (this.getCurrentTargetSlotType() === 'tile') {
            this.handleTileTargetSelected(detail.position);
          } else {
            this.setStatus('Select a target entity (right-click to cancel)');
          }
          break;
        }
        this.enqueueMovePath(detail.position);
        break;
      }
      case 'turn': {
        const tickTarget = this.config.getTickTarget();
        const intentId = generateClientIntentId();
        this.gameState.enqueueTurn(detail.direction, intentId, tickTarget);
        this.enqueueTurnIntent(detail.direction, tickTarget, intentId);
        break;
      }
      case 'interact': {
        void this.handleInteractIntent();
        break;
      }
      case 'useSkill': {
        const inputTypes = detail.inputTypes ?? this.getSkillInputs(detail.skillId);
        const preselectedTarget = this.extractTargetFromInputs(detail.inputs ?? []);
        this.handleActionRequest(
          'skill',
          detail.skillId,
          inputTypes,
          preselectedTarget.position,
          preselectedTarget.entityId,
          preselectedTarget.objectId,
          detail.inputs ?? []
        );
        break;
      }
      case 'useItem': {
        const preselectedTarget = this.extractTargetFromInputs(detail.inputs ?? []);
        this.handleActionRequest('item', detail.itemId, this.getItemInputs(detail.inputTypes), preselectedTarget.position, preselectedTarget.entityId, preselectedTarget.objectId);
        break;
      }
      case 'useItemOnTile': {
        this.handleActionRequest('item', detail.itemId, ['tile'], detail.targetPosition);
        break;
      }
    }
  };

  private async handleInteractIntent(): Promise<void> {
    this.setStatus('Interacting...');
    const tickTarget = this.config.getTickTarget();
    this.enqueueInteractIntent(tickTarget);
  }

  private handleClearRequest = (): void => {
    this.cancelActionTargeting();
    this.gameState.clearPendingQueue();
    // Also clear server-side queue
    const { client, characterId } = this.config;

    ActionLogger.attempt('Clear intent queue');
    void client.intents.clearIntentQueue(characterId)
      .then(() => ActionLogger.success('Clear intent queue'))
      .catch((error) => ActionLogger.failure('Clear intent queue', error));
  };

  private enqueueRemoteIntent(position: TilePosition, tickTarget: number, intentId: string): boolean {
    return this.enqueueIntentWithLogging(
      'Enqueue move',
      tickTarget,
      { type: 'moveToTile', position },
      { x: position.x, y: position.y },
      { intentId, type: 'moveToTile', position },
      intentId
    );
  }

  private enqueueMovePath(target: TilePosition): void {
    const normalizedTarget = this.movementPlanner.normalizeMoveTarget(target);
    const steps = this.movementPlanner.resolveMoveSteps(normalizedTarget);
    if (steps === null) {
      this.setStatus(t('intentStatus.cannotMove', { reason: 'no-path' }));
      return;
    }
    if (steps.length === 0) {
      this.setStatus(t('intentStatus.cannotMove', { reason: 'no-path' }));
      return;
    }

    for (const step of steps) {
      const intentId = generateClientIntentId();
      const tickTarget = this.config.getTickTarget();
      const accepted = this.gameState.enqueueDestination(step, intentId, tickTarget);
      if (!accepted) {
        return;
      }
      const enqueued = this.enqueueRemoteIntent(step, tickTarget, intentId);
      if (!enqueued) {
        return;
      }
    }
  }

  private toServerPosition(worldPosition: TilePosition): TilePosition {
    return { x: worldPosition.x, y: worldPosition.y };
  }

  private toServerPayload(payload: EnqueueIntentPayload): EnqueueIntentPayload {
    const payloadAny = payload as any;
    const out: any = { ...payloadAny };
    if (payloadAny.position && typeof payloadAny.position.x === 'number' && typeof payloadAny.position.y === 'number') {
      out.position = this.toServerPosition(payloadAny.position);
    }
    if (
      payloadAny.targetPosition
      && typeof payloadAny.targetPosition.x === 'number'
      && typeof payloadAny.targetPosition.y === 'number'
    ) {
      out.targetPosition = this.toServerPosition(payloadAny.targetPosition);
    }
    if (Array.isArray(payloadAny.inputs)) {
      out.inputs = payloadAny.inputs.map((input: any) => {
        if (!input || typeof input !== 'object') {
          return input;
        }
        if (
          (input.kind === 'tile' || input.kind === 'entity' || input.kind === 'object')
          && typeof input.x === 'number'
          && typeof input.y === 'number'
        ) {
          const local = this.toServerPosition({ x: input.x, y: input.y });
          return { ...input, x: local.x, y: local.y };
        }
        return input;
      });
    }
    return out as EnqueueIntentPayload;
  }

  private enqueueTurnIntent(direction: number, tickTarget: number, intentId: string): void {
    const position = this.gameState.getQueueFrontPosition();
    const normalizedDirection = rotationToStorageInteger(direction);
    this.enqueueIntentWithLogging(
      'Turn',
      tickTarget,
      { type: 'turn', direction: normalizedDirection, position: { x: position.x, y: position.y } },
      { direction },
      { intentId, type: 'turn', direction: normalizedDirection, position: { x: position.x, y: position.y } },
      intentId
    );
  }

  private enqueueInteractIntent(tickTarget: number, rollbackIntent?: QueuedIntent): void {
    const position = this.gameState.getQueueFrontPosition();
    this.enqueueIntentWithLogging(
      'Interact',
      tickTarget,
      { type: 'interact', position: { x: position.x, y: position.y } },
      undefined,
      rollbackIntent
    );
  }



  private enqueueSkillIntent(
    skillId: string,
    tickTarget: number,
    inputTypes: InputType[],
    selections: SpatialSelection[] = [],
    fixedInputs: Input[] = []
  ): void {
    const queueFront = this.gameState.getQueueFrontPosition();
    const position = selections[0]?.position ?? queueFront;
    const inputs = buildInputsFromSelection(inputTypes, selections, fixedInputs);
    this.enqueueIntentWithLogging(
      'Use Skill',
      tickTarget,
      {
        type: 'useSkill',
        skillId,
        inputTypes,
        inputs,
      },
      { skillId, x: position.x, y: position.y }
    );
  }

  private getTargetSlots(inputTypes: InputType[]): number {
    return inputTypes.filter((input) => input === 'tile' || input === 'entity' || input === 'object').length;
  }

  private getSlotTypes(inputTypes: InputType[]): Array<'tile' | 'entity' | 'object'> {
    return inputTypes.filter((input): input is 'tile' | 'entity' | 'object' => input === 'tile' || input === 'entity' || input === 'object');
  }

  private getSkillInputs(skillId: string): InputType[] {
    const skill = this.gameState.getKnownSkills().find(s => s.skillId === skillId);
    if (!skill) return [];
    return this.parseActionInputs(skill.inputsJson);
  }

  private getItemInputs(inputTypes?: InputType[] | string[]): InputType[] {
    return this.parseActionInputs(inputTypes);
  }

  private parseActionInputs(rawInputs?: string | string[] | InputType[]): InputType[] {
    return normalizeInputTypes(rawInputs);
  }

  private handleTileTargetSelected(position: TilePosition): void {
    if (!this.actionTargeting) return;
    if (this.getCurrentTargetSlotType() !== 'tile') return;
    const firstEmptySlot = this.getCurrentTargetSlotIndex();
    if (firstEmptySlot === -1) {
      return;
    }
    const selectedTile = this.toTileTargetCandidate(position);
    this.actionTargeting.selected[firstEmptySlot] = selectedTile;
    const hasMissingSlots = this.actionTargeting.selected.some((entry) => entry === null);
    this.actionTargeting.hovered = hasMissingSlots ? null : selectedTile;
    this.publishSkillTargetingState();

    if (hasMissingSlots) {
      return;
    }

    const tickTarget = this.config.getTickTarget();
    this.enqueueActionIntent(
      this.actionTargeting.kind,
      this.actionTargeting.actionId,
      tickTarget,
      this.actionTargeting.inputTypes,
      this.collectSpatialSelections(),
      this.actionTargeting.fixedInputs
    );
    this.cancelActionTargeting();
  }

  private getActionTargetingLabel(kind: 'skill' | 'item', actionId: string): string {
    if (kind === 'skill') {
      const skill = this.gameState.getKnownSkills().find(s => s.skillId === actionId);
      return skill ? skill.displayName : 'Skill';
    }
    return actionId;
  }

  private beginActionTargeting(
    kind: 'skill' | 'item',
    actionId: string,
    inputTypes: InputType[],
    fixedInputs: Input[] = []
  ): void {
    const requiredSlots = this.getTargetSlots(inputTypes);
    const slotTypes = this.getSlotTypes(inputTypes);
    const label = this.getActionTargetingLabel(kind, actionId);
    this.actionTargeting = {
      kind,
      actionId,
      label,
      inputTypes,
      slotTypes,
      fixedInputs,
      requiredSlots,
      hovered: null,
      selected: Array.from({ length: requiredSlots }, () => null),
    };
    this.renderer.setSkillTargetingActive(true);
    this.setStatus(`Select a target for ${label} (right-click to cancel)`);
    this.publishSkillTargetingState();
  }

  private cancelActionTargeting(): void {
    if (!this.actionTargeting) {
      return;
    }
    this.actionTargeting = null;
    this.renderer.setSkillTargetingActive(false);
    const queueLength = this.gameState.getPendingQueue().length;
    this.setStatus(
      queueLength
        ? t('intentStatus.queueLength', { count: queueLength })
        : t('intentStatus.noPending')
    );
    this.publishSkillTargetingState();
  }

  private publishSkillTargetingState(): void {
    const state: SkillTargetingState = this.actionTargeting
      ? {
        active: true,
        skillId: this.actionTargeting.actionId,
        requiredSlots: this.actionTargeting.requiredSlots,
        slotTypes: [...this.actionTargeting.slotTypes],
        hovered: this.actionTargeting.hovered,
        selected: this.actionTargeting.selected.map((entry) => (entry ? { ...entry } : null)),
      }
      : {
        active: false,
        skillId: null,
        requiredSlots: 0,
        slotTypes: [],
        hovered: null,
        selected: [],
      };
    this.events.emit(SKILL_TARGETING_STATE_EVENT, state);
  }

  private toSkillTargetCandidate(actor: ActorTargetDetail): SkillTargetCandidate {
    return {
      targetType: 'entity',
      actorId: actor.actorId,
      kind: actor.kind,
      displayName: actor.displayName,
      position: { x: actor.position.x, y: actor.position.y },
    };
  }

  private toObjectTargetCandidate(object: ObjectTargetDetail): SkillTargetCandidate {
    return {
      targetType: 'object',
      objectId: object.objectId,
      objectTypeId: object.objectTypeId,
      assetId: object.assetId,
      displayName: object.displayName,
      position: { x: object.position.x, y: object.position.y },
    };
  }

  private toTileTargetCandidate(position: TilePosition): SkillTargetCandidate {
    return {
      targetType: 'tile',
      displayName: `${position.x}, ${position.y}`,
      position: { ...position },
    };
  }

  private getCurrentTargetSlotIndex(): number {
    if (!this.actionTargeting) {
      return -1;
    }
    return this.actionTargeting.selected.findIndex((entry) => entry === null);
  }

  private getCurrentTargetSlotType(): 'tile' | 'entity' | 'object' | null {
    if (!this.actionTargeting) {
      return null;
    }
    const currentIndex = this.getCurrentTargetSlotIndex();
    if (currentIndex === -1) {
      return null;
    }
    return this.actionTargeting.slotTypes[currentIndex] ?? null;
  }

  private handleActorHoverChanged = (event: Event): void => {
    if (!this.actionTargeting) {
      return;
    }
    if (this.getCurrentTargetSlotType() !== 'entity') {
      return;
    }
    const detail = (event as ActorHoverChangedEvent).detail;
    this.actionTargeting.hovered = detail.actor ? this.toSkillTargetCandidate(detail.actor) : null;
    const label = this.actionTargeting.label;
    if (this.actionTargeting.hovered) {
      this.setStatus(`${label} target: ${this.actionTargeting.hovered.displayName}`);
    } else {
      this.setStatus(`Select a target for ${label} (right-click to cancel)`);
    }
    this.publishSkillTargetingState();
  };

  private handleObjectHoverChanged = (event: Event): void => {
    if (!this.actionTargeting) {
      return;
    }
    if (this.getCurrentTargetSlotType() !== 'object') {
      return;
    }
    const detail = (event as ObjectHoverChangedEvent).detail;
    this.actionTargeting.hovered = detail.object ? this.toObjectTargetCandidate(detail.object) : null;
    const label = this.actionTargeting.label;
    if (this.actionTargeting.hovered) {
      this.setStatus(`${label} target: ${this.actionTargeting.hovered.displayName}`);
    } else {
      this.setStatus(`Select a target for ${label} (right-click to cancel)`);
    }
    this.publishSkillTargetingState();
  };

  private handleTileHoverChanged = (event: Event): void => {
    if (!this.actionTargeting) {
      return;
    }
    if (this.getCurrentTargetSlotType() !== 'tile') {
      return;
    }
    const detail = (event as TileHoverChangedEvent).detail;
    this.actionTargeting.hovered = detail.tile ? this.toTileTargetCandidate(detail.tile) : null;
    const label = this.actionTargeting.label;
    if (this.actionTargeting.hovered) {
      this.setStatus(`${label} target: ${this.actionTargeting.hovered.displayName}`);
    } else {
      this.setStatus(`Select a target for ${label} (right-click to cancel)`);
    }
    this.publishSkillTargetingState();
  };

  private handleObjectSelected = (event: Event): void => {
    if (!this.actionTargeting) {
      return;
    }
    if (this.getCurrentTargetSlotType() !== 'object') {
      return;
    }
    event.preventDefault();
    const selectedObject = this.toObjectTargetCandidate((event as ObjectSelectedEvent).detail);
    const firstEmptySlot = this.actionTargeting.selected.findIndex((entry) => entry === null);
    if (firstEmptySlot === -1) {
      return;
    }
    this.actionTargeting.selected[firstEmptySlot] = selectedObject;
    const hasMissingSlots = this.actionTargeting.selected.some((entry) => entry === null);
    this.actionTargeting.hovered = hasMissingSlots ? null : selectedObject;
    this.publishSkillTargetingState();

    if (hasMissingSlots) {
      return;
    }

    if (this.shouldDirectExecuteSkill(this.actionTargeting.actionId)) {
      void this.executeIdentifyObject(selectedObject.objectId);
      this.cancelActionTargeting();
      return;
    }

    const tickTarget = this.config.getTickTarget();
    this.enqueueActionIntent(
      this.actionTargeting.kind,
      this.actionTargeting.actionId,
      tickTarget,
      this.actionTargeting.inputTypes,
      this.collectSpatialSelections(),
      this.actionTargeting.fixedInputs
    );
    this.cancelActionTargeting();
  };

  private async executeIdentifyObject(objectId: string | null | undefined): Promise<void> {
    if (!objectId) {
      return;
    }

    try {
      await this.config.client.skills.identifyObject(objectId);
    } catch (error) {
      ActionLogger.failure('Identify Object', error, { details: { objectId } });
    }
  }

  private handleActorSelected = (event: Event): void => {
    if (!this.actionTargeting) {
      return;
    }
    if (this.getCurrentTargetSlotType() !== 'entity') {
      return;
    }
    event.preventDefault();
    const selectedActor = this.toSkillTargetCandidate((event as ActorSelectedEvent).detail);
    const firstEmptySlot = this.actionTargeting.selected.findIndex((entry) => entry === null);
    if (firstEmptySlot === -1) {
      return;
    }
    this.actionTargeting.selected[firstEmptySlot] = selectedActor;
    const hasMissingSlots = this.actionTargeting.selected.some((entry) => entry === null);
    this.actionTargeting.hovered = hasMissingSlots ? null : selectedActor;
    this.publishSkillTargetingState();

    if (hasMissingSlots) {
      return;
    }

    const tickTarget = this.config.getTickTarget();
    this.enqueueActionIntent(
      this.actionTargeting.kind,
      this.actionTargeting.actionId,
      tickTarget,
      this.actionTargeting.inputTypes,
      this.collectSpatialSelections(),
      this.actionTargeting.fixedInputs
    );
    this.cancelActionTargeting();
  };

  private handleActionRequest(
    kind: 'skill' | 'item',
    actionId: string,
    inputTypes: InputType[],
    preselectedTargetPosition?: TilePosition,
    preselectedTargetEntityId?: string,
    preselectedTargetObjectId?: string,
    fixedInputs: Input[] = []
  ): void {
    const requiredSlots = this.getTargetSlots(inputTypes);
    const preselectedSelections = this.extractSelectionsFromInputs(fixedInputs);
    if (preselectedSelections.length === 0 && preselectedTargetPosition) {
      preselectedSelections.push(
        preselectedTargetObjectId
          ? { type: 'object', position: preselectedTargetPosition, objectId: preselectedTargetObjectId }
          : preselectedTargetEntityId
          ? { type: 'entity', position: preselectedTargetPosition, entityId: preselectedTargetEntityId }
          : { type: 'tile', position: preselectedTargetPosition }
      );
    }
    if (requiredSlots > 0) {
      if (preselectedSelections.length >= requiredSlots) {
        if (kind === 'skill' && this.shouldDirectExecuteSkill(actionId)) {
          void this.executeIdentifyObject(preselectedSelections[0]?.objectId);
          return;
        }
        const tickTarget = this.config.getTickTarget();
        this.enqueueActionIntent(
          kind,
          actionId,
          tickTarget,
          inputTypes,
          preselectedSelections,
          fixedInputs
        );
        return;
      }
      if (this.actionTargeting?.kind === kind && this.actionTargeting.actionId === actionId) {
        this.cancelActionTargeting();
      } else {
        this.beginActionTargeting(kind, actionId, inputTypes, fixedInputs);
      }
      return;
    }

    const tickTarget = this.config.getTickTarget();
    this.enqueueActionIntent(kind, actionId, tickTarget, inputTypes, [], fixedInputs);
  }

  private enqueueActionIntent(
    kind: 'skill' | 'item',
    actionId: string,
    tickTarget: number,
    inputTypes: InputType[],
    selections: SpatialSelection[] = [],
    fixedInputs: Input[] = []
  ): void {
    if (kind === 'skill') {
      this.enqueueSkillIntent(actionId, tickTarget, inputTypes, selections, fixedInputs);
      return;
    }
    this.enqueueItemIntent(actionId, tickTarget, inputTypes, selections);
  }

  private handleSkillTargetingCancelled = (): void => {
    this.cancelActionTargeting();
  };

  private enqueueItemIntent(
    itemId: string,
    tickTarget: number,
    inputTypes: InputType[],
    selections: SpatialSelection[] = []
  ): void {
    const queueFront = this.gameState.getQueueFrontPosition();
    const position = { x: queueFront.x, y: queueFront.y };
    const inputs = buildInputsFromSelection(inputTypes, selections);
    const firstSelection = selections[0];
    this.enqueueIntentWithLogging(
      'Use Item',
      tickTarget,
      {
        type: 'useItem',
        itemId,
        position,
        inputTypes,
        inputs,
      },
      { itemId, targetX: firstSelection?.position.x, targetY: firstSelection?.position.y, targetEntityId: firstSelection?.entityId }
    );
  }

  private collectSpatialSelections(): SpatialSelection[] {
    if (!this.actionTargeting) {
      return [];
    }
    return this.actionTargeting.selected.flatMap((entry): SpatialSelection[] => {
      if (!entry) {
        return [];
      }
      if (entry.targetType === 'entity' && entry.actorId) {
        return [{ type: 'entity' as const, position: entry.position, entityId: entry.actorId }];
      }
      if (entry.targetType === 'object' && entry.objectId) {
        return [{ type: 'object' as const, position: entry.position, objectId: entry.objectId }];
      }
      return [{ type: 'tile' as const, position: entry.position }];
    });
  }

  private extractSelectionsFromInputs(inputs: Input[]): SpatialSelection[] {
    return inputs.flatMap((input): SpatialSelection[] => {
      if (input.kind === 'entity') {
        return [{ type: 'entity' as const, position: { x: input.x, y: input.y }, entityId: input.entityId }];
      }
      if (input.kind === 'object') {
        return [{ type: 'object' as const, position: { x: input.x, y: input.y }, objectId: input.objectId }];
      }
      if (input.kind === 'tile') {
        return [{ type: 'tile' as const, position: { x: input.x, y: input.y } }];
      }
      return [];
    });
  }

  private shouldDirectExecuteSkill(actionId: string): boolean {
    const skill = this.gameState.getKnownSkills().find((entry) => entry.skillId === actionId);
    return Boolean(skill?.tags.includes('DirectExecution'));
  }

  private enqueueIntentWithLogging(
    action: string,
    tickTarget: number,
    payload: EnqueueIntentPayload,
    details?: Record<string, unknown>,
    rollbackIntent?: QueuedIntent,
    intentId?: string
  ): boolean {
    const { client, characterId, instanceId } = this.config;
    ActionLogger.attempt(action, details ? { details } : undefined);
    let serverPayload: EnqueueIntentPayload;
    try {
      serverPayload = this.toServerPayload(payload);
    } catch (error) {
      ActionLogger.failure(action, error);
      if (rollbackIntent) {
        this.gameState.removeOneLocalPendingIntent(rollbackIntent);
      }
      this.setStatus('Syncing world state...');
      return false;
    }
    void client.intents.enqueueIntent({
      characterId,
      instanceId,
      tickTarget,
      payload: serverPayload,
      intentId
    })
      .then(() => ActionLogger.success(action))
      .catch((error) => {
        ActionLogger.failure(action, error);
        if (rollbackIntent) {
          this.gameState.removeOneLocalPendingIntent(rollbackIntent);
        }
      });
    return true;
  }

  private extractTargetFromInputs(inputs: Input[]): {
    position?: TilePosition;
    entityId?: string;
    objectId?: string;
  } {
    let position: TilePosition | undefined;
    let entityId: string | undefined;
    let objectId: string | undefined;
    for (const input of inputs) {
      if (input.kind === 'tile') {
        position = { x: input.x, y: input.y };
      }
      if (input.kind === 'entity') {
        position = { x: input.x, y: input.y };
        if (typeof input.entityId === 'string' && input.entityId.length > 0) {
          entityId = input.entityId;
        }
      }
      if (input.kind === 'object') {
        position = { x: input.x, y: input.y };
        if (typeof input.objectId === 'string' && input.objectId.length > 0) {
          objectId = input.objectId;
        }
      }
    }
    return { position, entityId, objectId };
  }

  private handleStateChange = (event: Event): void => {
    const customEvent = event as StateChangeEvent;
    const detail = customEvent.detail;
    switch (detail.type) {
      case 'pendingQueueUpdated': {
        // Map the full queue to preserve stable indexing for numbering.
        // Non-movement intents are mapped to null so UIRenderer can skip them
        // while maintaining the correct index for movement markers.
        const positions = detail.queue.map((intent) => {
          const type = intent.type.toLowerCase();
          if (type === 'movetotile') {
            const pos = (intent as any).position;
            if (pos && typeof pos.x === 'number' && typeof pos.y === 'number') {
              return pos;
            }
          }
          return null;
        });

        this.renderer.setQueuePreview(positions);
        const totalQueueLen = detail.queue.length;
        this.setStatus(
          totalQueueLen
            ? t('intentStatus.queueLength', { count: totalQueueLen })
            : t('intentStatus.noPending')
        );
        break;
      }
      case 'pendingMoveRejected':
        ActionLogger.failure('Enqueue move', new Error(detail.reason));
        this.setStatus(t('intentStatus.cannotMove', { reason: detail.reason }));
        break;
      case 'characterMoved':
        this.renderer.setCharacterPosition(detail.position, {
          rotation: detail.rotation,
          immediate: detail.immediate,
        });
        this.setStatus(
          t('intentStatus.moved', {
            tick: detail.tick,
            x: detail.position.x,
            y: detail.position.y,
          })
        );
        break;
      case 'mapTransitionComplete':
        this.transitionLocked = false;
        this.setStatus(t('intentStatus.arrived', { mapId: detail.mapId }));
        this.renderer.setCharacterPosition(this.gameState.getCharacterPosition(), { immediate: true });
        break;
      case 'portalTransitionStart':
        this.cancelActionTargeting();
        this.transitionLocked = true;
        this.setStatus(t('intentStatus.enteringPortal', { mapId: detail.destMapId }));
        break;
      case 'portalTransitionComplete':
        this.transitionLocked = false;
        this.setStatus(t('intentStatus.arrived', { mapId: detail.mapId }));
        this.renderer.setCharacterPosition(detail.position, { immediate: true });
        break;
      case 'portalTransitionCancelled':
        this.transitionLocked = false;
        this.setStatus(t('intentStatus.portalCancelled'));
        break;
      case 'chunkWindowUpdated':
      case 'chunkWindowBoundsUpdated':
        break;
      case 'tickUpdated':
        break;
      case 'remotePlayersUpdated':
      case 'mapObjectsUpdated':
      case 'visualAssetsUpdated':
      case 'runtimeMobsUpdated':
      case 'chestInventoryUpdated':
      case 'statusEffectsUpdated':
        this.renderer.requestRender();
        break;
      default:
        assertNever(detail);
    }
  };

  private setStatus(text: string): void {
    if (this.statusEl) {
      this.statusEl.textContent = text;
    }
  }
}

function assertNever(value: never): never {
  throw new Error(`Unhandled detail type ${(value as StateChangeDetail).type}`);
}
