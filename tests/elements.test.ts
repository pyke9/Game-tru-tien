import { afterEach, describe, expect, it } from 'vitest';
import { startTestServer, type TestEnv } from './helpers';
import { bySect, byRoot, simulateDuels, winRate } from '../server/balanceElements';
import { migrateRecord } from '../server/characterStore';
import { MONSTERS } from '../shared/data/monsters';
import { SECTS } from '../shared/data/sects';
import { SKILLS, getSkill } from '../shared/data/skills';
import {
  BEATS, ELEMENT_IDS, HARMONY, MATCHUP, ROOT_LEVEL, beatenBy, edge, harmonize, harmonyOf, hitElement, matchup, relation, rootChangeCost, skillElement, validateElements,
} from '../shared/elements';

let env: TestEnv | undefined;
afterEach(async () => { await env?.close(); env = undefined; });

async function setup(level = 20, root?: string) {
  env = await startTestServer({ spawnMonsters: false });
  const { c, w } = await env.join('NguHanh', 'lang_tieu');
  const world = env.server.world;
  const p = world.sessions.get(w.selfId)!;
  p.level = level;
  p.state = { ...p.state, x: -140, z: 10 };
  p.refreshStats(true);
  if (root) world.cultivation.awaken(p, root);
  return { c, world, p };
}

describe('luật ngũ hành', () => {
  it('cấu hình đủ và hợp lệ', () => {
    expect(validateElements(MONSTERS.map((m) => m.id), SKILLS.map((s) => s.id), SECTS.map((s) => s.id))).toEqual([]);
  });

  it('mỗi hệ có đúng một cùng, một sinh, một được sinh, một khắc, một bị khắc', () => {
    for (const a of ELEMENT_IDS) {
      expect(new Set(ELEMENT_IDS.map((b) => relation(a, b))).size).toBe(5);
      expect(beatenBy(BEATS[a])).toBe(a);
      expect(ELEMENT_IDS.reduce((s, b) => s + matchup(a, b), 0)).toBeCloseTo(5);
      expect(edge(a, BEATS[a])).toBe(1);
      expect(edge(BEATS[a], a)).toBe(-1);
    }
    expect(matchup(null, 'kim')).toBe(1);
    expect(matchup('kim', 'moc', true) - 1).toBeCloseTo(MATCHUP.beats / 2);
  });

  it('linh căn đổi hệ đánh thường, còn công pháp giữ hệ của phái', () => {
    const basic = getSkill('lt_basic')!;
    const slash = getSkill('lt_luu_van')!;
    expect(skillElement(basic, null)).toBeNull();
    expect(skillElement(basic, 'hoa')).toBe('hoa');
    expect(harmonyOf(basic, 'hoa')).toBeNull();
    expect(skillElement(slash, 'hoa')).toBe('kim');
    expect(ELEMENT_IDS.map((r) => harmonyOf(slash, r))).toEqual([HARMONY.same, HARMONY.beaten, HARMONY.born, HARMONY.beats, HARMONY.births]);
    // Chiêu lướt không gây sát thương: không ghi bạo kích, không mất máu vô ích.
    expect(harmonyOf(getSkill('lt_lang_khong')!, 'hoa')).toBeNull();
    expect(harmonyOf(getSkill('lt_lang_khong')!, 'moc')).toBeNull();
    const all = getSkill('ngu_hanh_7')!;
    expect(new Set([0, 1, 2, 3, 4].map((i) => hitElement(all, 'kim', i))).size).toBe(5);
  });

  it('hòa hợp chỉ đổi bản sao, không đổi dữ liệu gốc', () => {
    const before = JSON.stringify(SKILLS);
    for (const sk of SKILLS) for (const r of ELEMENT_IDS) harmonize(sk, r);
    expect(JSON.stringify(SKILLS)).toBe(before);
    const sk = getSkill('um_hap_huyet')!; // hệ Hỏa, sẵn có hút máu
    const own = sk.effects.find((e) => e.type === 'lifesteal') as { pct: number };
    expect(harmonize(sk, 'tho').effects.filter((e) => e.type === 'lifesteal')).toEqual([{ type: 'lifesteal', pct: own.pct + HARMONY.born.leech! }]);
  });
});

describe('linh căn trên máy chủ', () => {
  it('nhân vật cũ thiếu trường này vẫn nạp được và được chọn miễn phí; giá trị lạ bị bỏ', () => {
    expect(migrateRecord({ name: 'Cu', sectId: 'lang_tieu', level: 40 }).root).toBeUndefined();
    expect(migrateRecord({ name: 'La', sectId: 'lang_tieu', root: 'phong' as never }).root).toBeUndefined();
    expect(migrateRecord({ name: 'Moi', sectId: 'lang_tieu', root: 'thuy' }).root).toBe('thuy');
  });

  it('lần đầu miễn phí, đổi lại trừ đúng vàng, thiếu vàng thì không đổi', async () => {
    const { world, p } = await setup(ROOT_LEVEL - 1);
    p.record.gold = 0;
    world.cultivation.awaken(p, 'kim');
    expect(p.record.root).toBeUndefined();
    p.level = ROOT_LEVEL;
    world.cultivation.awaken(p, 'phong');
    expect(p.record.root).toBeUndefined();
    const hp = p.maxHp;
    world.cultivation.awaken(p, 'moc');
    expect(p.record.root).toBe('moc');
    expect(p.maxHp).toBeGreaterThan(hp);
    expect(p.info().root).toBe('moc');
    world.cultivation.awaken(p, 'kim');
    expect(p.record.root).toBe('moc');
    p.record.gold = rootChangeCost(p.level) + 7;
    p.lastCombatTick = world.tick;
    world.cultivation.awaken(p, 'kim');
    expect(p.record.root).toBe('moc'); // đang giao chiến
    p.lastCombatTick = -10000;
    world.cultivation.awaken(p, 'kim');
    expect(p.record.root).toBe('kim');
    expect(p.record.gold).toBe(7);
  });

  it('đánh thường khắc hệ quái thì đau hơn, bị khắc thì nhẹ hơn, sự kiện mang dấu hiệu', async () => {
    const { world, p } = await setup(20, 'hoa');
    const m = world.monsters.spawnAt('kim_tru', 20, p.state.x, p.state.z + 2)!;
    m.maxHp = 1e9;
    const total = (element: typeof m.element) => {
      m.element = element;
      m.hp = m.maxHp;
      world.combat.drainEvents();
      let sum = 0;
      for (let i = 0; i < 400; i++) sum += world.combat.strike(p, m, 1, 'physical');
      const hit = world.combat.drainEvents().map((e) => e.ev).find((e) => e.k === 'hit' && e.h === 'dmg');
      return { sum, hit };
    };
    const none = total(null);
    const strong = total('kim');
    const weak = total('thuy');
    expect(strong.sum / none.sum).toBeGreaterThan(1.1);
    expect(weak.sum / none.sum).toBeLessThan(0.93);
    expect(strong.hit).toMatchObject({ el: 'hoa', x: 1 });
    expect(weak.hit).toMatchObject({ el: 'hoa', x: -1 });
    expect(none.hit).not.toHaveProperty('x');
  });

  it('nghịch mạch hao sinh lực nhưng không tự giết', async () => {
    const { world, p } = await setup(20, 'moc'); // Kim khắc Mộc
    const m = world.monsters.spawnAt('kim_tru', 20, p.state.x, p.state.z + 2)!;
    m.hp = m.maxHp = 1e9;
    p.hp = p.maxHp;
    expect(world.combat.useSkill(p, 'lt_luu_van', m.id)).toBeNull();
    expect(p.maxHp - p.hp).toBe(Math.ceil(p.maxHp * 0.015));
    p.cooldowns.clear();
    p.gcdUntil = 0;
    p.hp = 1;
    expect(world.combat.useSkill(p, 'lt_luu_van', m.id)).toBeNull();
    expect(p.hp).toBe(1);
    expect(p.alive).toBe(true);
  });
});

describe('cân bằng', () => {
  it.each([15, 30, 45])('cấp %i: không linh căn hay phái nào áp đảo khi đấu tay đôi', (level) => {
    const rows = simulateDuels(60, level, 77);
    for (const e of ELEMENT_IDS) {
      const w = winRate(rows, byRoot, e);
      expect(w, `linh căn ${e}`).toBeGreaterThan(0.38);
      expect(w, `linh căn ${e}`).toBeLessThan(0.62);
    }
    for (const s of SECTS) {
      const w = winRate(rows, bySect, s.id);
      expect(w, s.name).toBeGreaterThan(0.38);
      expect(w, s.name).toBeLessThan(0.62);
    }
  }, 40000);
});
