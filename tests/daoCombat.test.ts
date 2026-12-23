import { expect, it } from 'vitest';
import { SIM_HZ } from '../shared/constants';
import { skillPlayer } from './skillFixture';
import { summonHarness } from './summonHarness';

it('redirects 30% of incoming damage once, even with reciprocal protection', () => {
  const a = skillPlayer(60, 'huyen_nham', 1);
  const b = skillPlayer(60, 'huyen_nham', 2);
  const { combat } = summonHarness([a.p, b.p]);
  for (const actor of [a, b]) {
    actor.sys.chooseDao(actor.p, 'bat_dong');
    expect(combat.useSkill(actor.p, 'bat_dong_7', actor === a ? 2 : 1)).toBeNull();
  }
  combat.applyDamage(null, a.p, { amount: 100, crit: false, miss: false }, false);
  expect(a.p.maxHp - a.p.hp).toBe(70);
  expect(b.p.maxHp - b.p.hp).toBe(30);
});

it('revives only nearby party members lost in the last five seconds', () => {
  const { p, sys } = skillPlayer(60, 'bich_thuy');
  const party = [2, 3, 4].map(id => skillPlayer(60, 'lang_tieu', id).p);
  const { combat, world } = summonHarness([p, ...party]);
  p.party = 1;
  sys.chooseDao(p, 'hoi_xuan');
  p.record.sectRes = p.sect.resource.max;
  for (const other of party) {
    other.party = other.id === 4 ? null : 1;
    other.hp = 0;
    other.alive = false;
    other.diedTick = other.id === 3 ? -1 : 0;
  }
  world.tick = 4 * SIM_HZ;
  expect(combat.useSkill(p, 'hoi_xuan_8', null)).toBeNull();
  world.tick += SIM_HZ;
  combat.update([p], [p]);
  expect(party.map(other => other.alive)).toEqual([true, false, false]);
  expect(party[0].hp).toBeGreaterThan(0);
});

it('summons three spirits carrying the originating skill and generates resource once', () => {
  const { p, sys } = skillPlayer(60, 'u_minh');
  sys.chooseDao(p, 'bach_quy');
  const { combat, manager } = summonHarness([p]);
  expect(combat.useSkill(p, 'bach_quy_6', null)).toBeNull();
  expect(manager.units.size).toBe(3);
  expect([...manager.units.values()].every(u => u.skillId === 'bach_quy_6')).toBe(true);
  expect(p.record.sectRes).toBe(p.sect.resource.perGenerate);
});
