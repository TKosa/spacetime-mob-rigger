import { getAssetImageUrl } from '../settings/developmentMode';

export function isGreaterSkill(skillId: string): boolean {
  if (!skillId) {
    return false;
  }
  return skillId.startsWith('greater_') || skillId.includes('_greater_');
}

export function appendGreaterBadge(container: HTMLElement): void {
  const badgeEl = document.createElement('span');
  badgeEl.className = 'overlay-plus';
  badgeEl.textContent = '+';
  container.appendChild(badgeEl);
}

const SKILL_ICON_PATHS: Record<string, string> = {
  punch: '/visual-assets/ui/basic-skills/punch.png',
  kick: '/visual-assets/ui/basic-skills/kick.png',
  dash: '/visual-assets/ui/basic-skills/dash.png',
  sweep: '/visual-assets/ui/basic-skills/sweep.png',
};

export function getSkillIconPath(skillId: string): string | null {
  return SKILL_ICON_PATHS[skillId] ?? null;
}

export function createSkillIconElement(skillId: string, emoji: string): HTMLElement {
  const iconPath = getSkillIconPath(skillId);
  if (iconPath) {
    const imgEl = document.createElement('img');
    imgEl.src = getAssetImageUrl(iconPath);
    imgEl.alt = '';
    imgEl.draggable = false;
    return imgEl;
  }

  const emojiEl = document.createElement('span');
  emojiEl.className = 'emoji';
  emojiEl.textContent = emoji;
  return emojiEl;
}

export function createSkillIconBox(
  skillId: string,
  emoji: string,
  showGreaterBadge: boolean,
): HTMLDivElement {
  const boxEl = document.createElement('div');
  boxEl.className = 'skill-emoji-box';
  boxEl.appendChild(createSkillIconElement(skillId, emoji));

  if (showGreaterBadge) {
    appendGreaterBadge(boxEl);
  }

  return boxEl;
}

export function createSkillEmojiBox(emoji: string, showGreaterBadge: boolean): HTMLDivElement {
  const boxEl = document.createElement('div');
  boxEl.className = 'skill-emoji-box';

  const emojiEl = document.createElement('span');
  emojiEl.className = 'emoji';
  emojiEl.textContent = emoji;
  boxEl.appendChild(emojiEl);

  if (showGreaterBadge) {
    appendGreaterBadge(boxEl);
  }

  return boxEl;
}
