import { afterEach, describe, expect, it } from 'vitest';
import { startTestServer, type TestEnv } from './helpers';
import { migrateRecord } from '../server/characterStore';
import { breakthroughAt, makeStrikes } from '../shared/breakthrough';
import { HUNTING_GROUNDS } from '../shared/data/monsters';
import { emptyQuestLog } from '../shared/data/quests';
import { countItem, emptyBag } from '../shared/inventory';
import { DHARMA, FORMS, VOW, VOWS, addSpirit, addVow, formSeconds, goals, readPath, validatePath, type GoalInput } from '../shared/path';
import { MAX_LEVEL, REALMS, expToNext, realmForLevel } from '../shared/progression';
import { mulberry32 } from '../shared/rng';
import { FORM_SHIFT } from '../shared/protocol';

let env: TestEnv | undefined;
afterEach(async () => { await env?.close(); env = undefined; });

/** Vòng sét chỉ gồm các cột tròn. */
const near = (s: { x: number; z: number; r: number }, x: number, z: number, pad = 0) => Math.hypot(x - s.x, z - s.z) <= s.r + pad;

async function setup(level: number) {
  env = await startTestServer({ spawnMonsters: false });
  const { c, w } = await env.join('DaoDo', 'lang_tieu');
  const world = env.server.world;
  const p = world.sessions.get(w.selfId)!;
  p.level = level;
  p.refreshStats(true);
  const steps = (n: number) => { for (let i = 0; i < n; i++) world.step(); };
  return { c, world, p, steps };
}

describe('Hóa Thần', () => {
  it('nối tiếp cấp 60, đủ vùng săn tới cấp cao nhất', () => {
    expect(realmForLevel(61).id).toBe('hoa_than');
    expect(REALMS[REALMS.length - 1].maxLevel).toBe(MAX_LEVEL);
    expect(expToNext(60)).toBeGreaterThan(0);
    for (let lv = 61; lv <= MAX_LEVEL; lv++) expect(HUNTING_GROUNDS.some((g) => g.minLevel <= lv && lv <= g.maxLevel), String(lv)).toBe(true);
  });

  it('nhân vật cấp 60 cũ giữ nguyên cấp, tích tu vi rồi phải độ kiếp mới lên 61', async () => {
    const { world, p } = await setup(60);
    world.grantExp(p, expToNext(60) * 3);
    expect(p.level).toBe(60);
    expect(breakthroughAt(60)!.realmId).toBe('hoa_than');
  });

  it('vòng sét khép: chỗ đang đứng luôn an toàn, chạy ra thì trúng', () => {
    for (let i = 0; i < 50; i++) {
      const s = makeStrikes(['cage'], { x: 0, z: 0 }, { x: 3, z: -2 }, null, 0, 48, mulberry32(i));
      expect(s.some((t) => near(t, 3, -2, 0.4))).toBe(false);
      let hit = 0;
      for (let k = 0; k < 32; k++) if (s.some((t) => near(t, 3 + Math.sin(k / 5.09) * 4.5, -2 + Math.cos(k / 5.09) * 4.5))) hit++;
      expect(hit).toBeGreaterThan(24);
    }
  });
});

describe('luật chung', () => {
  it('pháp tướng và chí nguyện đều có được có mất', () => expect(validatePath()).toEqual([]));

  it('thần niệm có trần ngày, thưởng chí thì không, viên mãn thì dừng', () => {
    const p = readPath();
    expect(addSpirit(p, 1, 500)).toBe(DHARMA.perDay);
    expect(addSpirit(p, 1, 5)).toBe(0);
    expect(addSpirit(p, 1, 40, true)).toBe(40);
    expect(addSpirit(p, 2, 5)).toBe(5);
    expect(p.tier).toBe(2);
    addSpirit(p, 2, 1e6, true);
    expect([p.tier, p.spirit]).toEqual([DHARMA.tiers, 0]);
    expect(addSpirit(p, 3, 5)).toBe(0);
  });

  it('chí nguyện: mỗi ngày tính một lần, nghỉ vài ngày không mất, đủ ngày thì viên mãn', () => {
    const p = readPath();
    p.vow = { id: 'thien', kept: 0, day: 1, n: 0 };
    const { count } = VOWS.find((v) => v.id === 'thien')!;
    expect(addVow(p, 1, count)).toBe('day');
    expect(addVow(p, 1, count)).toBeNull();
    for (let d = 1; d < VOW.days - 1; d++) expect(addVow(p, 10 * d, count)).toBe('day');
    expect(addVow(p, 99, count - 1)).toBeNull();
    expect(p.vow!.kept).toBe(VOW.days - 1);
    expect(addVow(p, 99, 1)).toBe('done');
    expect(p).toMatchObject({ vows: 1, dropDay: 99 });
    expect(p.vow).toBeUndefined();
  });

  it('hồ sơ cũ chưa có mục này vẫn nạp được, dữ liệu hỏng thì lùi về mặc định', () => {
    const old = migrateRecord({ name: 'Cũ', sectId: 'lang_tieu', level: 60, exp: 0 });
    expect(old.path).toBeUndefined();
    expect(old.level).toBe(60);
    expect(readPath('hỏng')).toEqual(readPath());
    expect(readPath({ form: 'xyz', tier: 99, spirit: -4, vow: { id: 'la', kept: 2 }, vows: 'a' })).toEqual({ ...readPath(), tier: DHARMA.tiers });
    const ok = { ...readPath(), form: 'tran', tier: 3, spirit: 20, vow: { id: 'sat', kept: 2, day: 5, n: 7 }, vows: 4 };
    expect(readPath(JSON.parse(JSON.stringify(ok)))).toEqual(ok);
  });

  it('cấp nào cũng có đủ mục tiêu gần, vừa, xa; tiến độ nằm trong 0..1', () => {
    for (let level = 1; level <= MAX_LEVEL; level++) for (const exp of [0, expToNext(level)]) {
      const s: GoalInput = { level, exp, quests: emptyQuestLog(), bag: emptyBag(), path: { ...readPath(), now: 1 } };
      const g = goals(s);
      for (const list of [g.near, g.mid, g.far]) {
        expect(list.length, `cấp ${level}`).toBeGreaterThan(0);
        for (const x of list) {
          expect(x.k >= 0 && x.k <= 1, `cấp ${level} ${x.title} ${x.k}`).toBe(true);
          expect(x.text).not.toMatch(/undefined|NaN/);
        }
      }
    }
  });
});

describe('trên máy chủ', () => {
  it('pháp tướng: chỉ từ Hóa Thần, cần đầy khí thế, hết giờ thì tan, người khác nhìn thấy', async () => {
    const { world, p, steps, c } = await setup(60);
    world.path.choose(p, 'tram');
    expect(world.path.data(p).form).toBeNull();
    expect(world.path.gauge(p)).toBeUndefined();
    p.level = 61;
    p.refreshStats(true);
    p.lastCombatTick = -1e6;
    world.path.choose(p, 'tram');
    world.path.manifest(p);
    expect(world.path.shown(p)).toBe(0);
    world.path.dev(p, ['gauge']);
    world.path.manifest(p);
    expect(world.path.shown(p)).toBe(1);
    const seen = await c.snap((m) => ((m.ps.find((x) => x[0] === p.id)![5] >> FORM_SHIFT) & 3) === 1);
    expect(seen.me.dh![1]).toBeGreaterThan(seen.tick);
    expect(p.statuses.filter((s) => s.key.startsWith('dharma_')).map((s) => [s.stat, s.pct])).toEqual([['damageDealt', FORMS[0].dealt], ['damageTaken', FORMS[0].taken]]);
    world.path.choose(p, 'tran');
    expect(world.path.data(p).form).toBe('tram');
    steps(formSeconds(1) * 30 + 2);
    expect(world.path.shown(p)).toBe(0);
    expect(p.statuses.some((s) => s.key.startsWith('dharma_'))).toBe(false);
  });

  it('khí thế tăng khi đánh và khi chịu đòn; đổi pháp tướng thì mất', async () => {
    const { world, p } = await setup(65);
    p.lastCombatTick = -1e6;
    world.path.choose(p, 'sinh');
    const m = world.monsters.spawnAt('tich_lang', 65, p.state.x, p.state.z + 2)!;
    world.combat.applyDamage(p, m, { amount: 10, crit: false, miss: false } as never, false);
    const hit = world.path.gauge(p)![0];
    expect(hit).toBeGreaterThan(0);
    world.combat.applyDamage(m, p, { amount: Math.round(p.maxHp / 3), crit: false, miss: false } as never, false);
    expect(world.path.gauge(p)![0]).toBeGreaterThan(hit + 10);
    world.monsters.removeTemporary(m);
    p.lastCombatTick = -1e6;
    world.path.choose(p, 'tran');
    expect(world.path.gauge(p)![0]).toBe(0);
    expect(FORMS.some((f) => f.id === world.path.data(p).form)).toBe(true);
  });

  it('hạ quái: thần niệm và chí Sát Phạt chỉ tính quái ngang sức, kinh nghiệm theo chí đang giữ', async () => {
    const { world, p } = await setup(70);
    const slay = (level: number) => {
      const before = p.record.exp;
      const m = world.monsters.spawnAt('tich_lang', level, p.state.x, p.state.z + 2)!;
      m.addThreat(p.id, 1);
      world.combat.kill(p, m);
      return p.record.exp - before;
    };
    const plain = slay(70);
    expect(world.path.data(p)).toMatchObject({ spirit: DHARMA.kill });
    world.path.take(p, 'sat');
    expect(slay(70)).toBe(Math.round(plain * 1.12));
    expect(world.path.data(p)).toMatchObject({ spirit: 2 * DHARMA.kill, vow: { n: 1 } });
    slay(50);
    expect(world.path.data(p)).toMatchObject({ spirit: 2 * DHARMA.kill, vow: { n: 1 } });
  });

  it('chí nguyện: lập, giữ, viên mãn, nhận thưởng; bỏ rồi thì mai mới lập lại', async () => {
    const { world, p, steps } = await setup(9);
    world.path.take(p, 'tinh');
    expect(world.path.data(p).vow).toBeUndefined();
    p.level = 20;
    world.path.take(p, 'tinh');
    expect(world.path.mod(p, 'mind')).toBe(1.5);
    world.path.take(p, 'sat');
    expect(world.path.data(p).vow!.id).toBe('tinh');
    world.cultivation.meditate(p, true);
    steps(5 * 30);
    expect(world.path.data(p).vow!.n).toBeGreaterThan(0);
    for (let i = 0; i < VOW.days; i++) world.path.dev(p, ['vow']);
    expect(world.path.data(p)).toMatchObject({ vows: 1 });
    expect(countItem(p.record.bag, 'dan_ngung_dan')).toBe(1);
    expect(p.record.achievements!.earned.some((id) => id.startsWith('vow'))).toBe(true);
    world.path.take(p, 'sat');
    expect(world.path.data(p).vow).toBeUndefined();
    world.path.dev(p, ['day']);
    world.path.take(p, 'sat');
    world.path.drop(p);
    world.path.take(p, 'thien');
    expect(world.path.data(p).vow).toBeUndefined();
  });
});
