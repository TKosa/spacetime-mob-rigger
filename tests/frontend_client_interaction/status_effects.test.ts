import { beforeEach, describe, expect, it, vi } from 'vitest';
import { buildDemoMap, GameState } from '../../src/model/gamestate/GameState';
import { PlayerModule } from '../../src/spacetime/modules/PlayerModule';
import { createStatusBar } from '../../src/ui/StatusBar';

const tooltipSpies = vi.hoisted(() => ({
  show: vi.fn(),
  move: vi.fn(),
  hide: vi.fn(),
}));

vi.mock('../../src/i18n', () => ({
  t: (key: string, params?: { value?: number }) => {
    if (key === 'character.statCooldown') {
      return `Cooldown: ${params?.value ?? 0}`;
    }
    return `t:${key}`;
  },
}));

vi.mock('../../src/i18n/content', () => ({
  localizeSkillName: (_skillId: string, fallback: string) => `Localized ${fallback}`,
  localizeSkillDescription: (_skillId: string, fallback: string) => `Localized ${fallback}`,
}));

vi.mock('../../src/ui/ActionTooltip', () => ({
  ActionTooltip: class {
    public show = tooltipSpies.show;
    public move = tooltipSpies.move;
    public hide = tooltipSpies.hide;
  },
}));

describe('PlayerModule status effects', () => {
  it('maps and sorts my_status_effects rows, and resolves camel/snake table names', async () => {
    let capturedConfig: any = null;

    const updates: Array<Array<{ effectId: string; expiresAtTick: number | null }>> = [];

    const subscriptionFactory = {
      createArraySubscription: vi.fn(async (config, onUpdate) => {
        capturedConfig = config;
        const mapped = [
          config.mapRow({
            effectId: 'z-dot',
            effectType: 'dot',
            sourceId: 'src-z',
            targetId: 'tgt-z',
            skillId: 'skill-dot',
            damage: 8,
            expiresAtTick: '12',
          }),
          config.mapRow({
            effectId: 'a-taunt',
            effectType: 'taunt',
            sourceId: 'src-a',
            targetId: 'tgt-a',
            skillId: 'skill-taunt',
            damage: 0,
            expiresAtTick: 3,
          }),
        ];

        mapped.sort(config.sortFn);
        onUpdate(mapped);

        return { unsubscribe: () => undefined };
      }),
    };

    const module = new PlayerModule({} as never, {} as never, subscriptionFactory as never);

    await module.subscribeToMyStatusEffects({
      onUpdate: (effects) => {
        updates.push(
          effects.map((effect) => ({
            effectId: effect.effectId,
            expiresAtTick: effect.expiresAtTick,
          }))
        );
      },
    });

    expect(subscriptionFactory.createArraySubscription).toHaveBeenCalledTimes(1);
    expect(capturedConfig).not.toBeNull();
    expect(capturedConfig?.getTable({ myStatusEffects: 'camel' })).toBe('camel');
    expect(capturedConfig?.getTable({ my_status_effects: 'snake' })).toBe('snake');

    expect(updates).toHaveLength(1);
    expect(updates[0]).toEqual([
      { effectId: 'a-taunt', expiresAtTick: 3 },
      { effectId: 'z-dot', expiresAtTick: 12 },
    ]);
  });
});

describe('StatusBar status effects UI', () => {
  beforeEach(() => {
    document.body.innerHTML = '';
    tooltipSpies.show.mockReset();
    tooltipSpies.move.mockReset();
    tooltipSpies.hide.mockReset();
  });

  it('renders status effect icons, duration badges, and tooltip payloads', () => {
    const root = document.createElement('div');
    const effectsRoot = document.createElement('div');
    document.body.append(root, effectsRoot);

    const gameState = new GameState(buildDemoMap(), { x: 0, y: 0 }, 'test-map');
    gameState.setKnownSkills([
      {
        skillId: 'skill-dot',
        displayName: 'Poison Dot',
        description: 'Applies poison damage over time',
        tags: ['damage'],
        cooldownTicks: 4,
        range: 5,
        damage: 8,
        emoji: '☠️',
        inputsJson: '["entity"]',
        radius: 0,
        metaChildren: [],
        lastUsedTick: 0,
      },
    ]);

    const statusBar = createStatusBar(root, gameState, effectsRoot);

    statusBar.update({
      hp: 80,
      maxHp: 100,
      mana: 50,
      maxMana: 100,
      statusEffects: [
        {
          effectId: 'dot-1',
          effectType: 'dot',
          sourceId: 'enemy-1',
          targetId: 'player-1',
          skillId: 'skill-dot',
          damage: 8,
          expiresAtTick: 5,
        },
      ],
    });

    const icons = effectsRoot.querySelectorAll('.status-effect-icon');
    expect(icons).toHaveLength(1);
    expect(icons[0]?.textContent).toContain('☠️');

    const firstBadge = icons[0]?.querySelector('.duration-badge');
    expect(firstBadge?.textContent).toBe('5');

    icons[0]?.dispatchEvent(new MouseEvent('mouseenter', { clientX: 10, clientY: 20, bubbles: true }));
    expect(tooltipSpies.show).toHaveBeenCalledTimes(1);
    expect(tooltipSpies.show).toHaveBeenCalledWith(
      {
        title: 'Localized Poison Dot',
        description: 'Localized Applies poison damage over time',
        statLines: ['Source: enemy-1', 'Cooldown: 5'],
      },
      10,
      20,
    );

    icons[0]?.dispatchEvent(new MouseEvent('mousemove', { clientX: 15, clientY: 25, bubbles: true }));
    expect(tooltipSpies.move).toHaveBeenCalledWith(15, 25);

    icons[0]?.dispatchEvent(new MouseEvent('mouseleave', { bubbles: true }));
    expect(tooltipSpies.hide).toHaveBeenCalledTimes(1);

  });
});
