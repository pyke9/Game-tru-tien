import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { PBT_PARAMS } from './arbitraries';
import { maxSkillLevel, skillUpgradeCost, skillResetCost, scaleEffect, skillCoefMul, skillCooldownMul } from '../shared/skillScaling';
import type { EffectDef } from '../shared/combat';

describe('skill scaling properties', () => {
  it('scales supported effect coefficients by the skill level multiplier', () => {
    // Feature: gameplay-polish-pre-deploy, Property 93: effect coefficients scale by Skill_Level
    const scaledTypes = ['damage', 'heal', 'dot', 'hot', 'shield'] as const;
    fc.assert(fc.property(fc.integer({ min: 1, max: 10 }), fc.double({ min: 0, max: 100, noNaN: true }), fc.constantFrom(...scaledTypes), (level, coef, type) => {
      let effect: EffectDef;
      if (type === 'shield') effect = { type, pctMaxHp: coef, duration: 2 };
      else if (type === 'dot' || type === 'hot') effect = { type, coef, duration: 2 };
      else effect = { type, coef };
      const scaled = scaleEffect(effect, level);
      const multiplier = 1 + 0.04 * (level - 1);
      expect(skillCoefMul(level)).toBeCloseTo(multiplier);
      const key = type === 'shield' ? 'pctMaxHp' : 'coef';
      expect(scaled).toEqual({ ...effect, [key]: coef * multiplier });
    }), PBT_PARAMS);
  });

  it('scales nested bonuses without changing costs or deployment timing', () => {
    const effect: EffectDef = { type: 'resource_cost', amount: 20, thenBonus: {
      type: 'deploy', radius: 3, tickSec: 1, duration: 5, effect: { type: 'heal', coef: 1 },
    }};
    const original = structuredClone(effect);
    expect(scaleEffect(effect, 6)).toEqual({ ...effect, thenBonus: {
      ...effect.thenBonus, effect: { type: 'heal', coef: 1.2 },
    }});
    expect(effect).toEqual(original);
  });

  it('caps levels and charges for upgrades and repeat resets', () => {
    expect([1, 6, 7, 60, 61].map(maxSkillLevel)).toEqual([1, 1, 2, 10, 10]);
    expect(skillUpgradeCost(3, 20)).toBe(1200);
    expect(skillResetCost(20, 0)).toBe(0);
    expect(skillResetCost(20, 1)).toBe(4000);
  });

  it('reduces cooldown at levels 4, 7, and 10 only', () => {
    // Feature: gameplay-polish-pre-deploy, Property 94: cooldown decreases at Skill_Level milestones
    fc.assert(fc.property(fc.integer({ min: 1, max: 10 }), (level) => {
      const expected = 1 - 0.05 * [4, 7, 10].filter((milestone) => level >= milestone).length;
      expect(skillCooldownMul(level)).toBeCloseTo(expected);
    }), PBT_PARAMS);
  });

  it('preserves effects whose values do not scale with skill level', () => {
    // Feature: gameplay-polish-pre-deploy, Property 95: non-scaling effect values remain unchanged
    const unchanged: EffectDef[] = [
      { type: 'summon', summonId: 'wolf', durationSec: 10, maxAlive: 2 },
      { type: 'stun', duration: 2 }, { type: 'root', duration: 3 }, { type: 'slow', pct: 20, duration: 4 },
      { type: 'resource_gen', amount: 5 }, { type: 'resource_cost', amount: 6 }, { type: 'lifesteal', pct: 50 },
      { type: 'dash', mode: 'forward', distance: 8 }, { type: 'stealth', duration: 4 }, { type: 'taunt' },
    ];
    fc.assert(fc.property(fc.integer({ min: 1, max: 10 }), (level) => {
      for (const effect of unchanged) expect(scaleEffect(effect, level)).toEqual(effect);
    }), PBT_PARAMS);
  });
});
