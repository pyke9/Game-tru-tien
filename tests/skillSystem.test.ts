import fc from 'fast-check';
import { expect, it } from 'vitest';
import { addItem, countItem } from '../shared/inventory';
import { getSkill, sectSkills } from '../shared/data/skills';
import { getSummon } from '../shared/data/summons';
import { SIM_HZ } from '../shared/constants';
import { maxSkillLevel } from '../shared/skillScaling';
import { PBT_PARAMS, levelArb, sectIdArb } from './arbitraries';
import { startTestServer } from './helpers';
import { skillPlayer } from './skillFixture';

const high = fc.integer({ min: 31, max: 60 });

// Feature: gameplay-polish-pre-deploy, Property 90: choose a path
it('accepts a first path exactly at the level and sect gates', () => {
  fc.assert(fc.property(levelArb, sectIdArb, fc.boolean(), fc.boolean(), (level, sect, own, chosen) => {
    const { p, sys } = skillPlayer(level, sect);
    const path = p.sect.daoPaths[0];
    if (chosen && level >= 31) sys.chooseDao(p, p.sect.daoPaths[1].id);
    const before = p.record.dao;
    const id = own ? path.id : sect === 'lang_tieu' ? 'bat_dong' : 'pha_quan';
    const ok = level >= 31 && own && !chosen;
    expect(sys.chooseDao(p, id) === null).toBe(ok);
    expect(p.record.dao).toBe(ok ? path.id : before);
    if (ok) for (const sk of path.skillIds) {
      expect(p.record.skillLevels![sk]).toBe(level >= getSkill(sk)!.unlockLevel ? 1 : undefined);
    }
  }), PBT_PARAMS);
});

// Feature: gameplay-polish-pre-deploy, Property 91: points per level
it('gives one point per level and opens skills without spending', () => {
  fc.assert(fc.property(levelArb, sectIdArb, (level, sect) => {
    const { p, sys } = skillPlayer(1, sect);
    while (p.level < level) { p.level++; sys.grantPointOnLevel(p); }
    expect(p.record.skillPoints).toBe(level - 1);
    for (const sk of sectSkills(sect)) expect(p.record.skillLevels![sk.id]).toBe(sk.unlockLevel <= level ? 1 : undefined);
  }), PBT_PARAMS);
});

// Feature: gameplay-polish-pre-deploy, Property 92: costs and caps
it('charges exactly one point and the rank price, rejects invalid upgrades atomically', () => {
  fc.assert(fc.property(levelArb, sectIdArb, (level, sect) => {
    const { p, sys } = skillPlayer(level, sect);
    const [basic, sk] = sectSkills(sect);
    expect(sys.upgrade(p, basic.id)).toBeTruthy();
    expect(sys.upgrade(p, p.sect.daoPaths[0].skillIds[0])).toBeTruthy();
    const r = p.record;
    r.gold = 0;
    expect(sys.upgrade(p, sk.id)).toBeTruthy();
    r.gold = 1000000;
    for (let n = 2; n <= maxSkillLevel(level); n++) {
      const gold = r.gold;
      expect(sys.upgrade(p, sk.id)).toBeNull();
      expect(r.gold).toBe(gold - 20 * n * level);
      expect(r.skillLevels![sk.id]).toBe(n);
      expect(r.skillPoints).toBe(level - n);
    }
    const before = structuredClone(r);
    expect(sys.upgrade(p, sk.id)).toBeTruthy();
    expect(r).toEqual(before);
  }), PBT_PARAMS);
});

// Feature: gameplay-polish-pre-deploy, Property 96: refund old path ranks
it('consumes one pill and keeps base ranks while replacing path skills', () => {
  fc.assert(fc.property(high, sectIdArb, fc.integer({ min: 1, max: 5 }), (level, sect, n) => {
    const { p, sys } = skillPlayer(level, sect);
    const [a, b] = p.sect.daoPaths;
    sys.chooseDao(p, a.id);
    const base = sectSkills(sect)[1].id;
    sys.upgrade(p, base);
    for (let i = 0; i < n; i++) expect(sys.upgrade(p, a.skillIds[0])).toBeNull();
    const before = p.record.skillPoints!;
    expect(sys.switchDao(p, b.id)).toBeTruthy();
    addItem(p.record.bag, 'tay_tuy_dan', 2);
    expect(sys.switchDao(p, b.id)).toBeNull();
    expect(countItem(p.record.bag, 'tay_tuy_dan')).toBe(1);
    expect(p.record.skillPoints).toBe(before + n);
    expect(p.record.skillLevels![base]).toBe(2);
    for (const id of a.skillIds) expect(p.record.skillLevels![id]).toBeUndefined();
    for (const id of b.skillIds) expect(p.record.skillLevels![id]).toBe(getSkill(id)!.unlockLevel <= level ? 1 : undefined);
  }), PBT_PARAMS);
});

// Feature: gameplay-polish-pre-deploy, Property 97: free first reset
it('resets learned skills and only charges subsequent resets', () => {
  fc.assert(fc.property(high, sectIdArb, (level, sect) => {
    const { p, sys } = skillPlayer(level, sect);
    const path = p.sect.daoPaths[0];
    sys.chooseDao(p, path.id);
    sys.upgrade(p, path.skillIds[0]);
    p.record.gold = 0;
    expect(sys.resetPoints(p)).toBeNull();
    expect(p.record.skillPoints).toBe(level - 1);
    expect(Object.values(p.record.skillLevels!).every(n => n === 1)).toBe(true);
    expect(sys.resetPoints(p)).toBeTruthy();
    p.record.gold = level * 200;
    expect(sys.resetPoints(p)).toBeNull();
    expect(p.record.gold).toBe(0);
    expect(p.record.dao).toBe(path.id);
  }), PBT_PARAMS);
});

// Feature: gameplay-polish-pre-deploy, Property 99: path gating and cleanup
it('rejects locked casts and busy changes, removes only path sources and retains cooldowns', async () => {
  const env = await startTestServer({ spawnMonsters: false });
  try {
    const world = env.server.world;
    const { w } = await env.join('DaoTest', 'thien_co');
    const p = world.sessions.get(w.selfId)!;
    const sys = world.skills;
    const [a, b] = p.sect.daoPaths;
    const skill = getSkill(a.skillIds[2])!;
    const field = skill.effects.find(e => e.type === 'deploy')!;
    const base = sectSkills(p.sect.id)[1];
    fc.assert(fc.property(fc.integer({ min: 31, max: 45 }), fc.boolean(), fc.boolean(), (lv, reset, casting) => {
      p.level = lv;
      p.record.dao = a.id;
      p.record.gold = 1000000;
      p.record.skillResets = 0;
      sys.restore(p);
      addItem(p.record.bag, 'tay_tuy_dan', 1);
      expect(world.combat.useSkill(p, skill.id, null)).toContain('46');
      expect(world.combat.useSkill(p, b.skillIds[0], null)).toContain('Đạo');
      p.level = 60;
      sys.restore(p);
      p.lastCombatTick = world.tick - 6 * SIM_HZ + (casting ? 0 : 1);
      p.cast = casting ? { skillId: skill.id, targetId: p.id, start: 0, end: 5, x: 0, z: 0 } : null;
      const change = () => reset ? sys.resetPoints(p) : sys.switchDao(p, b.id);
      const before = structuredClone(p.record);
      expect(change()).toBeTruthy();
      expect(p.record).toEqual(before);
      p.cast = null;
      p.lastCombatTick = world.tick - 6 * SIM_HZ;
      p.cooldowns.set(base.id, 999);
      world.combat.deployables.place(p, p.pos(), field, skill, world.tick);
      const snapshots = () => world.combat.deployables.snapshot(p.pos(), 50, world.tick);
      expect(snapshots()).toHaveLength(1);
      const spawn = (id: string) => world.summons.spawn(p, getSummon('hon_ma')!, 10, 3, world.tick, id)!;
      const keep = spawn(base.id);
      const remove = spawn(skill.id);
      expect(change()).toBeNull();
      expect(snapshots()).toHaveLength(0);
      expect(world.summons.units.has(keep.id)).toBe(true);
      expect(world.summons.units.has(remove.id)).toBe(false);
      expect(p.cooldowns.get(base.id)).toBe(999);
      world.summons.removeAllOf(p.id);
    }), PBT_PARAMS);
  } finally { await env.close(); }
});
