import { it, expect } from 'vitest';
import { SKILLS } from '../shared/data/skills';
import { FX_BUILDERS } from '../client/src/fx/builders';
import { SKILL_FX } from '../client/src/fx/skillFx/defs';
import { PHASE_LIMITS, type FxPhase } from '../client/src/fx/skillFx/types';
import { resolvePhase } from '../client/src/fx/skillFx/variants';
import { FX_BUDGET } from '../client/src/fx/fxBudget';

it('checks phase durations, builders, per-use particles and distinct clips', () => {
  const signatures = new Set<string>();
  for (const sk of SKILLS) {
    const { release, impact, windup, linger } = SKILL_FX.get(sk.id)!.phases;
    const key = JSON.stringify([sk.sectId, release?.body, release?.layers, impact?.layers]);
    expect(signatures.has(key)).toBe(false);
    signatures.add(key);
    if (sk.castTime) expect(windup?.dur).toBe(sk.castTime);
    else if (windup) {
      expect(windup.dur).toBeGreaterThanOrEqual(PHASE_LIMITS.windupInstant[0]);
      expect(windup.dur).toBeLessThanOrEqual(PHASE_LIMITS.windupInstant[1]);
    }
    expect(release?.dur).toBeGreaterThanOrEqual(PHASE_LIMITS.release[0]);
    expect(release?.dur).toBeLessThanOrEqual(PHASE_LIMITS.release[1]);
    if (linger) {
      expect(linger.dur).toBeGreaterThanOrEqual(PHASE_LIMITS.linger[0]);
      expect(linger.dur).toBeLessThanOrEqual(PHASE_LIMITS.linger[1]);
    }
  }
  for (const def of SKILL_FX.values()) {
    for (let level = 1; level <= 10; level++) {
      const layers = (Object.keys(def.phases) as FxPhase[]).flatMap(k => resolvePhase(def,k,level,null));
      for (const layer of layers) expect(FX_BUILDERS[layer.builder]).toBeTypeOf('function');
      const count = layers.reduce((n,l) => n + l.particles, 0);
      expect(count).toBeLessThanOrEqual(FX_BUDGET.high.perUse);
      expect(count * FX_BUDGET.lowParticleScale).toBeLessThanOrEqual(FX_BUDGET.low.perUse);
    }
  }
});
