import { afterEach, describe, expect, it } from 'vitest';
import { startTestServer, type TestEnv } from './helpers';
import { migrateRecord } from '../server/characterStore';
import { breakthroughPlan, simulateTribulations } from '../server/balanceTribulation';
import {
  BREAKTHROUGHS, INJURY, MEDITATE, MIND, RATE, TRIB, breakthroughRate, isReady, makeStrikes, readCultivation, validateBreakthroughs, type Pattern,
} from '../shared/breakthrough';
import { SIM_HZ } from '../shared/constants';
import { getItem } from '../shared/data/items';
import { SECTS } from '../shared/data/sects';
import { RECIPES } from '../shared/data/recipes';
import { addItem, countItem } from '../shared/inventory';
import { ALTAR } from '../shared/journey';
import { spawnState } from '../shared/movement';
import { expToNext, realmForLevel } from '../shared/progression';
import { mulberry32 } from '../shared/rng';
import { inTelegraph } from '../shared/telegraph';
import { getHeightfield } from '../shared/terrain';

let env: TestEnv | undefined;
afterEach(async () => { await env?.close(); env = undefined; });

const at = (x: number, z: number) => spawnState(getHeightfield(), x, z);

async function setup(level = 15, opts: { exp?: number; pill?: boolean } = {}) {
  env = await startTestServer({ spawnMonsters: false });
  const { c, w } = await env.join('DoKiep', 'lang_tieu');
  const world = env.server.world;
  const p = world.sessions.get(w.selfId)!;
  const cult = world.cultivation;
  p.level = level;
  p.record.exp = opts.exp ?? expToNext(level);
  p.refreshStats(true);
  p.state = at(ALTAR.x, ALTAR.z);
  const def = BREAKTHROUGHS.find((b) => b.cap === level)!;
  if (opts.pill) addItem(p.record.bag, def.pill, 1);
  const steps = (n: number) => { for (let i = 0; i < n; i++) world.step(); };
  const trib = () => cult.view(p).trib;
  /** Bước tới khi `done` đúng; `heal` giữ máu đầy để không gục giữa chừng. */
  const until = (done: () => boolean, heal = true) => {
    for (let i = 0; i < 200 * SIM_HZ && !done(); i++) { if (heal) p.hp = p.maxHp; world.step(); }
    expect(done()).toBe(true);
  };
  return { c, world, p, cult, def, steps, trib, until };
}

describe('luật đột phá', () => {
  it('cấu hình hợp lệ và đan nào cũng luyện được trước khi cần', () => {
    expect(validateBreakthroughs((id) => !!getItem(id))).toEqual([]);
    for (const b of BREAKTHROUGHS) expect(RECIPES.find((r) => r.out === b.pill)!.level).toBeLessThanOrEqual(b.cap);
  });

  it('tỉ lệ hiện ra bằng tổng các phần, tăng theo từng thứ chuẩn bị, không vượt 100%', () => {
    for (const b of BREAKTHROUGHS) {
      const need = expToNext(b.cap);
      const rate = (mind: number, exp: number, fails: number, pill: boolean) => breakthroughRate(b.cap, exp, { mind, fails, hurtUntil: 0 }, pill).total;
      expect(rate(0, need, 0, false)).toBeCloseTo(b.base);
      expect(rate(50, need, 0, false)).toBeGreaterThan(rate(0, need, 0, false));
      expect(rate(0, need, 0, true) - b.base).toBeCloseTo(RATE.pill);
      expect(rate(0, need * 1.5, 0, false) - b.base).toBeCloseTo(RATE.surplus);
      expect(rate(0, need, 9, false) - b.base).toBeCloseTo(RATE.failMax);
      expect(rate(100, need * 9, 9, true)).toBe(1);
      const { total, parts } = breakthroughRate(b.cap, need, { mind: 47, fails: 1, hurtUntil: 0 }, true);
      expect(Math.abs(total - parts.reduce((s, x) => s + x.value, 0))).toBeLessThanOrEqual(0.005 + 1e-9);
    }
  });

  it('thế nào cũng tránh kịp bằng đi bộ, dù đứng sát rìa và phản xạ chậm 0,4 giây', () => {
    const patterns = BREAKTHROUGHS.flatMap((b) => [...b.waves, ...b.demonPatterns].map((w) => [b, w] as const));
    const rng = mulberry32(5);
    const speed = Math.min(...SECTS.map((s) => s.moveSpeed));
    for (const [b, wave] of patterns) for (let n = 0; n < 40; n++) {
      const a = rng() * 7;
      const d = rng() * (TRIB.radius - 1);
      const me = { x: ALTAR.x + Math.sin(a) * d, z: ALTAR.z + Math.cos(a) * d };
      const strikes = makeStrikes(wave as readonly Pattern[], ALTAR, me, { x: ALTAR.x + 3, z: ALTAR.z }, 0, b.windupSec * SIM_HZ, rng);
      let safe = false;
      // Chạy thẳng một hướng rồi dừng ở quãng r; mỗi thế xét đúng vị trí lúc nó giáng.
      for (let r = 0; r <= 26 && !safe; r += 0.5) for (let i = 0; i < 48 && !safe; i++) {
        const dir = (i * Math.PI) / 24;
        const pos = (go: number) => ({ x: me.x + Math.sin(dir) * go, z: me.z + Math.cos(dir) * go });
        const end = pos(r);
        safe = Math.hypot(end.x - ALTAR.x, end.z - ALTAR.z) <= TRIB.radius && strikes.every((s) => {
          const q = pos(Math.min(r, speed * (s.at / SIM_HZ - 0.4)));
          return !inTelegraph({ shape: s.sh, r: s.r, angle: s.a, width: s.w }, s.x, s.z, s.yaw, q.x, q.z, 0);
        });
      }
      expect(safe, wave.join('+')).toBe(true);
    }
  });

  it('dữ liệu lưu: nhân vật cũ nhận mức khởi đầu, dữ liệu hỏng bị kẹp, cấp vượt mốc giữ nguyên', () => {
    const old = migrateRecord({ name: 'Cũ', level: 37, exp: 500 });
    expect(old).toMatchObject({ level: 37, exp: 500 });
    expect(readCultivation(old.cult)).toEqual({ mind: MIND.start, fails: 0, hurtUntil: 0 });
    expect(realmForLevel(old.level).id).toBe('kim_dan');
    expect(readCultivation({ mind: 1e9, fails: -3, hurtUntil: 'x' })).toEqual({ mind: MIND.max, fails: 0, hurtUntil: 0 });
  });
});

describe('chặn cấp', () => {
  it.each([15, 30, 45])('kinh nghiệm dừng ở cấp %i và được giữ lại', async (cap) => {
    const { world, p } = await setup(cap - 1, { exp: 0 });
    world.grantExp(p, 1e7);
    expect(p.level).toBe(cap);
    expect(isReady(p.level, p.record.exp)).toBe(true);
    const kept = p.record.exp;
    world.grantExp(p, 100);
    expect(p.level).toBe(cap);
    expect(p.record.exp).toBe(kept + 100);
  });

  it('nhân vật cũ đã qua mốc vẫn lên cấp bình thường', async () => {
    const { world, p } = await setup(16, { exp: 0 });
    world.grantExp(p, expToNext(16));
    expect(p.level).toBe(17);
  });
});

describe('thiên kiếp', () => {
  it('từ chối khi sai chỗ, thiếu tu vi, thiếu đan, đang bị thương', async () => {
    const { p, cult, trib } = await setup();
    p.state = at(ALTAR.x + 10, ALTAR.z);
    cult.start(p, false);
    expect(trib()).toBeUndefined();
    p.state = at(ALTAR.x, ALTAR.z);
    cult.start(p, true);
    expect(trib()).toBeUndefined();
    p.record.exp--;
    cult.start(p, false);
    expect(trib()).toBeUndefined();
    p.record.exp++;
    cult.data(p).hurtUntil = Date.now() + 60_000;
    cult.start(p, false);
    expect(trib()).toBeUndefined();
  });

  it('dừng lúc dẫn khí trả lại đan, không phạt', async () => {
    const { p, cult, def, steps, trib } = await setup(15, { pill: true });
    cult.start(p, true);
    expect(countItem(p.record.bag, def.pill)).toBe(0);
    steps(10);
    cult.cancel(p);
    expect(trib()).toBeUndefined();
    expect(countItem(p.record.bag, def.pill)).toBe(1);
    expect(cult.data(p)).toEqual({ mind: MIND.start, fails: 0, hurtUntil: 0 });
  });

  it('dẫn kiếp hụt: mất đan, tâm cảnh, bị thương; giữ cấp và tu vi; lần sau cao hơn', async () => {
    const { world, p, cult, def, trib, until } = await setup(15, { pill: true });
    const exp = p.record.exp;
    const before = breakthroughRate(15, exp, { ...cult.data(p), mind: 0 }, false).total;
    world.forge.forcedRoll = 0.999;
    cult.start(p, true);
    until(() => !trib());
    const c = cult.data(p);
    expect([p.level, p.record.exp, countItem(p.record.bag, def.pill)]).toEqual([15, exp, 0]);
    expect(c.mind).toBe(MIND.start + MIND.fail);
    expect(c.fails).toBe(1);
    expect(c.hurtUntil).toBeGreaterThan(Date.now() + (INJURY.seconds - 5) * 1000);
    expect(breakthroughRate(15, exp, { ...c, mind: 0 }, false).total).toBeCloseTo(before + RATE.perFail);
    for (let i = 0; i < SIM_HZ; i++) world.step();
    expect(p.statuses.some((s) => s.key === 'kinh_mach:buff')).toBe(true);
  });

  it('đứng yên thì trúng sét, tránh thì không; hạ tâm ma là lên cảnh giới và giữ tu vi dư', async () => {
    const { world, p, cult, def, trib, until } = await setup(15, { exp: expToNext(15) + 10 });
    world.forge.forcedRoll = 0;
    cult.start(p, false);
    until(() => trib()!.strikes.length > 0);
    until(() => trib()!.strikes.length === 0, false);
    expect(p.maxHp - p.hp).toBeGreaterThan(p.maxHp * def.hitPct * 0.8);
    until(() => trib()!.strikes.length > 0);
    p.state = at(ALTAR.x, ALTAR.z + 15.5);
    p.hp = p.maxHp;
    const s = trib()!.strikes;
    if (!s.some((x) => inTelegraph({ shape: x.sh, r: x.r, angle: x.a, width: x.w }, x.x, x.z, x.yaw, p.state.x, p.state.z, 0))) {
      until(() => trib()!.strikes.length === 0, false);
      expect(p.hp).toBe(p.maxHp);
    }
    until(() => !!trib()!.enemy);
    expect(trib()!.phase).toBe('demon');
    world.combat.kill(p, world.monsters.monsters.get(trib()!.enemy!)!);
    expect(trib()).toBeUndefined();
    expect([p.level, p.record.exp]).toEqual([16, 10]);
    expect(realmForLevel(p.level).id).toBe('truc_co');
    expect(cult.data(p)).toEqual({ mind: MIND.start * MIND.keepAfterSuccess, fails: 0, hurtUntil: 0 });
    expect(world.monsters.monsters.size).toBe(0);
  });

  it('gục, rời lôi đài và mất kết nối đều là thất bại nhưng không mất cấp', async () => {
    const { c, world, p, cult, trib, until } = await setup();
    world.forge.forcedRoll = 0;
    const begin = () => { cult.data(p).hurtUntil = 0; p.state = at(ALTAR.x, ALTAR.z); cult.start(p, false); until(() => trib()!.phase === 'lightning'); };
    begin();
    p.state = at(ALTAR.x + 30, ALTAR.z);
    world.step();
    expect([trib(), cult.data(p).fails]).toEqual([undefined, 1]);
    begin();
    world.combat.kill(null as never, p);
    expect([trib(), cult.data(p).fails, p.level]).toEqual([undefined, 2, 15]);
    p.diedTick = -1e6;
    world['respawn'](p);
    expect(p.alive).toBe(true);
    expect(Math.hypot(p.state.x - ALTAR.x, p.state.z - ALTAR.z)).toBeLessThan(3);
    begin();
    c.close();
    const end = Date.now() + 3000;
    while (world.sessions.has(p.id) && Date.now() < end) await new Promise((r) => setTimeout(r, 10));
    const next = await env!.join('DoKiep');
    const back = world.sessions.get(next.w.selfId)!;
    expect([back.level, back.record.cult!.fails]).toEqual([15, 3]);
    expect(back.record.cult!.hurtUntil).toBeGreaterThan(Date.now());
  });

  it('máy chủ tắt giữa trận: trả đan, không phạt', async () => {
    const { world, p, cult, def, trib, until } = await setup(15, { pill: true });
    world.forge.forcedRoll = 0;
    cult.start(p, true);
    until(() => trib()!.phase === 'lightning');
    cult.shutdown();
    expect(countItem(p.record.bag, def.pill)).toBe(1);
    expect(cult.data(p).fails).toBe(0);
  });
});

describe('thiền', () => {
  it('nuôi tâm cảnh tới trần, đứng dậy khi di chuyển, chữa thương nhanh hơn', async () => {
    const { p, cult, steps } = await setup();
    const c = cult.data(p);
    p.lastCombatTick = -1e6;
    c.mind = MIND.meditateCap - 1;
    c.hurtUntil = Date.now() + 200_000;
    const hurt = c.hurtUntil;
    cult.meditate(p, true);
    expect(cult.meditating(p)).toBe(true);
    steps(MIND.meditateSec * SIM_HZ * 3 + 1);
    expect(c.mind).toBe(MIND.meditateCap);
    expect(hurt - c.hurtUntil).toBeGreaterThanOrEqual(MEDITATE.healExtraSec * 1000 * MIND.meditateSec * 3);
    p.state = at(p.state.x + 2, p.state.z);
    steps(1);
    expect(cult.meditating(p)).toBe(false);
  });

  it('không ngồi được khi đang giao chiến', async () => {
    const { world, p, cult } = await setup();
    p.lastCombatTick = world.tick;
    cult.meditate(p, true);
    expect(cult.meditating(p)).toBe(false);
  });
});

describe('cân bằng', () => {
  it('quen tay thắng đa số trận, và chuẩn bị kỹ thì nhanh hơn liều', () => {
    const rows = simulateTribulations(10, { pilot: 'kha' });
    for (const r of rows) expect(r.win, r.realmId + ' ' + r.sectId).toBeGreaterThanOrEqual(0.5);
    BREAKTHROUGHS.forEach((_, i) => {
      const bold = breakthroughPlan(i, MIND.start, false, 0.9);
      const ready = breakthroughPlan(i, MIND.max, true, 0.9);
      expect(ready.tries).toBeLessThan(bold.tries);
      expect(ready.minutes).toBeLessThan(bold.minutes);
    });
  }, 60_000);
});
