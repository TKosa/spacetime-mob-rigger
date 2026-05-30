import { describe, expect, it } from 'vitest';
import { buildCodexRowSearchText, createCodexRowElement } from '../../src/ui/codexTabRenderer';

describe('codex row rendering', () => {
  it('includes title, description, inputs, and tags in the searchable text', () => {
    const searchText = buildCodexRowSearchText({
      value: 'fireball',
      icon: '🔥',
      title: 'Fireball',
      description: 'Launches a blazing projectile.',
      inputs: ['entity'],
      tags: ['Fire', 'Projectile'],
    });

    expect(searchText).toContain('fireball');
    expect(searchText).toContain('launches a blazing projectile.');
    expect(searchText).toContain('entity');
    expect(searchText).toContain('fire projectile');
  });

  it('renders inputs before tags when present', () => {
    const row = createCodexRowElement({
      value: 'fireball',
      icon: '🔥',
      title: 'Fireball',
      inputs: ['entity'],
      tags: ['Fire'],
    });

    const inputs = row.querySelector('.skill-list-inputs');
    const tags = row.querySelector('.skill-list-tags');

    expect(inputs?.textContent).toBe('Inputs: entity');
    expect(tags?.textContent).toBe('Fire');
    expect(inputs?.compareDocumentPosition(tags!)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
  });
});
