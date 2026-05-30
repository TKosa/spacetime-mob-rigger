import { describe, expect, it } from 'vitest';
import { getCodexPickerRequest } from '../../src/ui/codexPickerConfig';
import type { SkillData } from '../../src/spacetime/modules/SkillModule';

function createSkill(overrides: Partial<SkillData> = {}): SkillData {
  return {
    skillId: 'skill_id',
    displayName: 'Skill',
    description: '',
    tags: [],
    cooldownTicks: 0,
    durationTicks: 0,
    range: 0,
    damage: 0,
    radius: 0,
    emoji: '',
    inputsJson: '[]',
    metaChildren: [],
    lastUsedTick: 0,
    ...overrides,
  };
}

describe('codex picker config', () => {
  it('returns the configured codex picker for summon_zombie', () => {
    expect(getCodexPickerRequest(createSkill({
      skillId: 'summon_zombie',
      inputsJson: '["tile","text"]',
    }))).toEqual({
      tab: 'mobs',
      title: 'Select Mob to Summon',
    });
  });

  it('does not return a picker for unmapped text-input skills', () => {
    expect(getCodexPickerRequest(createSkill({
      skillId: 'future_text_skill',
      inputsJson: '["text"]',
    }))).toBeNull();
  });

  it('does not return a picker when the skill does not require text input', () => {
    expect(getCodexPickerRequest(createSkill({
      skillId: 'summon_zombie',
      inputsJson: '["tile"]',
    }))).toBeNull();
  });
});
