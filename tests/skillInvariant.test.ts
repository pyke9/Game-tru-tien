import { expect, it } from 'vitest';
import fc from 'fast-check';
import { PBT_PARAMS, levelArb, sectIdArb } from './arbitraries';
import { skillPlayer } from './skillFixture';
import { addItem } from '../shared/inventory';
import { sectSkills } from '../shared/data/skills';

// Feature: gameplay-polish-pre-deploy, Property 98: conserve points through mixed actions
it('preserves the point budget after every accepted or rejected action', () => {
  fc.assert(fc.property(levelArb, sectIdArb, fc.array(fc.nat(16), { minLength: 20, maxLength: 80 }), (level, sect, ops) => {
    const { p, sys } = skillPlayer(level, sect);
    const r = p.record;
    addItem(r.bag, 'tay_tuy_dan', 20);
    for (const op of ops) {
      if (op < 3) sys.chooseDao(p, p.sect.daoPaths[op].id);
      else if (op < 6) sys.switchDao(p, p.sect.daoPaths[op - 3].id);
      else if (op === 6) sys.resetPoints(p);
      else if (op === 7 && p.level < 60) { p.level++; sys.grantPointOnLevel(p); }
      else sys.upgrade(p, sectSkills(sect, r.dao)[op - 8]?.id ?? 'unknown');
      const spent = Object.values(r.skillLevels!).reduce((sum, rank) => sum + rank - 1, 0);
      expect(r.skillPoints).toBe(p.level - 1 - spent);
      expect(r.skillPoints).toBeGreaterThanOrEqual(0);
    }
  }), PBT_PARAMS);
});
