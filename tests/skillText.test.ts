import { it, expect } from 'vitest';
import fc from 'fast-check';
import { SKILLS } from '../shared/data/skills';
import { SECTS } from '../shared/data/sects';
import { skillText } from '../shared/skillText';

it('9 describes actual resource amounts, bonus and placement parameters', () => {
  for (const sect of SECTS) {
    const skills = SKILLS.filter(s => s.sectId === sect.id);
    for (const type of ['resource_gen','resource_cost'] as const) {
      const s = skills.find(sk => sk.effects.some(e => e.type === type))!;
      fc.assert(fc.property(fc.nat(100), amount => {
        const text = skillText({...s, effects:[{type,amount}]});
        expect(text).toContain(amount + ' ' + sect.resource.name);
      }));
    }
    for (const s of skills) {
      const text = skillText(s);
      for (const e of s.effects) {
        if (e.type === 'resource_cost' || e.type === 'resource_gen')
          expect(text).toContain(e.amount + ' ' + sect.resource.name);
        const bonus = e.type === 'resource_cost' ? e.thenBonus : e;
        if (bonus?.type === 'deploy') {
          expect(text).toContain(bonus.radius + ' m');
          expect(text).toContain(bonus.duration + ' giây');
          expect(text).toContain(bonus.tickSec + ' giây');
        }
      }
    }
  }
});
