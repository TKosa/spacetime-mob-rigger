import type { TilePosition } from '../model/gamestate/GameState';

export const SKILL_TARGETING_STATE_EVENT = 'skill:targetingState';

export interface SkillTargetCandidate {
  targetType: 'tile' | 'entity' | 'object';
  actorId?: string;
  kind?: 'remotePlayer' | 'mob' | 'self';
  objectId?: string;
  objectTypeId?: string;
  assetId?: string;
  displayName: string;
  position: TilePosition;
}

export interface SkillTargetingState {
  active: boolean;
  skillId: string | null;
  requiredSlots: number;
  slotTypes: Array<'tile' | 'entity' | 'object'>;
  hovered: SkillTargetCandidate | null;
  selected: Array<SkillTargetCandidate | null>;
}
