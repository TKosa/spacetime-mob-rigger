import { describe, expect, it } from 'vitest';
import { buildCodexChatToken, parseCodexMessageParts, resolveCodexPreviewRow } from '../../src/ui/codexChatLinks';

describe('codex chat tokens', () => {
  it('round-trips labels through encoded codex tokens', () => {
    const token = buildCodexChatToken({
      kind: 'mobs',
      value: 'zombie_boss',
      label: 'Zombie Boss',
    });

    expect(token).toBe('[[codex:mobs:zombie_boss:Zombie%20Boss]]');

    const parts = parseCodexMessageParts(`look ${token} now`);
    expect(parts).toEqual([
      { kind: 'text', text: 'look ' },
      {
        kind: 'link',
        payload: {
          kind: 'mobs',
          value: 'zombie_boss',
          label: 'Zombie Boss',
        },
      },
      { kind: 'text', text: ' now' },
    ]);
  });

  it('parses legacy short tokens without a label', () => {
    const parts = parseCodexMessageParts('[[items:training_sword]]');
    expect(parts).toEqual([
      {
        kind: 'link',
        payload: {
          kind: 'items',
          value: 'training_sword',
          label: '',
        },
      },
    ]);
  });

  it('uses the encoded label when preview data is unavailable', () => {
    expect(resolveCodexPreviewRow(
      {
        kind: 'items',
        value: 'missing_item',
        label: 'Readable Missing Item',
      },
      {
        skills: [],
        items: [],
        mobs: [],
      }
    )).toEqual({
      value: 'missing_item',
      icon: '❓',
      title: 'Readable Missing Item',
    });
  });
});
