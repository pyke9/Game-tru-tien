import type { SkillDef } from './data/skills';
import type { EffectDef } from './combat';

export const SKILL_LEVEL_MAX = 10;

export function maxSkillLevel(charLevel: number): number {
  return Math.min(SKILL_LEVEL_MAX, Math.ceil(charLevel / 6));
}

export function skillCoefMul(skillLevel: number): number {
  return 1 + 0.04 * (skillLevel - 1);
}

export function skillCooldownMul(skillLevel: number): number {
  return 1 - 0.05 * [4, 7, 10].filter((milestone) => skillLevel >= milestone).length;
}

export function skillUpgradeCost(newLevel: number, charLevel: number): number {
  return 20 * newLevel * charLevel;
}

export function skillResetCost(charLevel: number, times: number): number {
  return times === 0 ? 0 : 200 * charLevel;
}

export function scaleEffect(effect: EffectDef, level: number): EffectDef {
  const mul = skillCoefMul(level);
  switch (effect.type) {
    case 'damage': case 'heal': case 'dot': case 'hot':
      return { ...effect, coef: effect.coef * mul };
    case 'shield':
      return { ...effect, pctMaxHp: effect.pctMaxHp * mul };
    case 'deploy':
      return { ...effect, effect: scaleEffect(effect.effect, level) };
    case 'resource_cost':
      return effect.thenBonus ? { ...effect, thenBonus: scaleEffect(effect.thenBonus, level) } : effect;
    default:
      return effect;
  }
}

export function scaledSkill(sk: SkillDef, level: number): SkillDef {
  if (level <= 1 || sk.slot === 0) return sk;
  return { ...sk, cooldown: Number((sk.cooldown * skillCooldownMul(level)).toFixed(4)),
    effects: sk.effects.map(e => scaleEffect(e, level)) };
}
