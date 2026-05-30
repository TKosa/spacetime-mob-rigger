import { describe, expect, it } from 'vitest';
import { createItemTooltipContent } from '../../src/ui/itemTooltip';

describe('item tooltip markers', () => {
  it('shows ephemeral marker after untradeable marker', () => {
    const content = createItemTooltipContent(
      'training_potion',
      1,
      { ephemeral: true },
      { tradeable: false }
    );
    expect(content.titleSuffix).toBe('(untradeable, ephemeral)');
    expect(content.titleColor).toBe('#9ca3af');
    expect(content.titleItalic).toBe(true);
  });

  it('keeps non-ephemeral items without ephemeral marker', () => {
    const content = createItemTooltipContent(
      'training_potion',
      1,
      {},
      { tradeable: false }
    );
    expect(content.titleSuffix).toBe('(untradeable)');
    expect(content.titleColor).toBe('#9ca3af');
    expect(content.titleItalic).toBe(false);
  });
});
