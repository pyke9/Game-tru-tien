import { afterEach, describe, expect, it, vi } from 'vitest';
import { WATER_LEVEL } from '../shared/constants';
import { twoPhase } from '../shared/data/bossFights';
import { HUNTING_GROUNDS, MONSTERS, SPAWN_ZONES, getMonster, type MonsterSpecial } from '../shared/data/monsters';
import { NEW_BEASTS, NEW_FIGHTS, NEW_ZONES } from '../shared/data/newBeasts';
import { BOSS_SCHEDULE } from '../shared/data/worldBosses';
import { LOOT } from '../shared/data/loot';
import { getItem } from '../shared/data/items';
import { COUNTERS } from '../shared/field';
import { spawnState } from '../shared/movement';
import { FLAG_DECOY, FLAG_STANCE, type CombatEvent } from '../shared/protocol';
import { resolveCollisions } from '../shared/structures';
import { inTelegraph, PLAYER_BODY } from '../shared/telegraph';
import { getHeightfield } from '../shared/terrain';
import { trailMask } from '../shared/world/trails';
import { inSafeZone } from '../server/units';
import { STAND_IN, MONSTER_MODELS } from '../client/src/assets';
import { startTestServer } from './helpers';

const hf = getHeightfield();
type Tg = Extract<CombatEvent, { k: 'tg' }>;
const zoneOf = (id: string) => NEW_ZONES.find((z) => z.monsterId === id)!;
afterEach(() => vi.unstubAllGlobals());

/** Một con quái ở đúng bãi của nó, đang đuổi một người chơi không bao giờ gục. */
async function arena(id: string, level = zoneOf(id).minLevel, at: { x: number; z: number } = zoneOf(id)) {
  const env = await startTestServer({ spawnMonsters: false });
  const world = env.server.world;
  world.combat['rng'] = () => 0.25;
  const { c, w } = await env.join('NguoiThu');
  const p = world.sessions.get(w.selfId)!;
  const put = (x: number, z: number, who = p) => { who.state = spawnState(hf, x, z); };
  put(at.x, at.z + 3);
  const m = world.monsters.spawnAt(id, level, at.x, at.z)!;
  m.addThreat(p.id, 1);
  m.state = 'chase';
  // Chỉ ghi nhận đòn, không trừ máu: người thử cấp 1 sẽ gục ngay cú đầu.
  const strike = vi.spyOn(world.combat, 'strike').mockReturnValue(1);
  const emit = vi.spyOn(world.combat, 'emit');
  const step = (sec: number, each: () => void = () => {}) => { for (let i = 0; i < sec * 30; i++) { world.step(); p.hp = p.maxHp; each(); } };
  const drawn = () => emit.mock.calls.map(([e]) => e).filter((e): e is Tg => e.k === 'tg').at(-1)!;
  /** Báo chiêu khi người chơi đứng ở (x0, z0), nổ khi đứng ở (x1, z1): trúng hay không, và hình vẽ nói gì. */
  const cast = (sp: MonsterSpecial, from: [number, number], to: [number, number]) => {
    m.pendingSpecial = null;
    m.moveTo(at.x, at.z);
    put(at.x + from[0], at.z + from[1]);
    m.face(p.pos());
    world.combat.monsterSpecial(m, sp, p);
    const tg = drawn();
    put(at.x + to[0], at.z + to[1]);
    strike.mockClear();
    world.combat.resolveMonsterSpecial(m);
    return { hit: strike.mock.calls.length > 0, tg, inside: inTelegraph({ shape: tg.sh, r: tg.r, angle: tg.a, width: tg.w }, tg.x, tg.z, tg.yaw, p.state.x, p.state.z, PLAYER_BODY) };
  };
  return { env, world, c, p, m, put, step, strike, emit, drawn, cast, at };
}

describe('Khai báo loài mới (X22)', () => {
  it('nối vào cuối danh sách, không đổi chỗ loài cũ và không lẫn vào bãi đang có', () => {
    expect(MONSTERS.slice(-NEW_BEASTS.length).map((m) => m.id)).toEqual(NEW_BEASTS.map((m) => m.id));
    expect(NEW_ZONES.map((z) => z.monsterId).sort()).toEqual(NEW_BEASTS.map((m) => m.id).sort());
    for (const z of NEW_ZONES) {
      expect(SPAWN_ZONES.some((s) => s.id === z.id || s.monsterId === z.monsterId)).toBe(false);
      expect(HUNTING_GROUNDS.some((g) => g.id === z.id)).toBe(false);
    }
    expect(BOSS_SCHEDULE.some((b) => NEW_BEASTS.some((m) => m.id === (b as { monsterId?: string }).monsterId))).toBe(false);
  });

  it.each(NEW_ZONES.map((z) => [z.id, z] as const))('%s: khô, thoáng, ngoài đường mòn và vùng an toàn, không chồng bãi khác', (_, z) => {
    const y = hf.heightAt(z.x, z.z);
    expect(resolveCollisions(hf, z.x, z.z, y)).toEqual({ x: z.x, z: z.z });
    for (let a = 0; a < 16; a++) for (const r of [0.5, 1]) {
      const x = z.x + Math.cos((a / 8) * Math.PI) * z.radius * r, zz = z.z + Math.sin((a / 8) * Math.PI) * z.radius * r;
      expect(hf.heightAt(x, zz)).toBeGreaterThan(WATER_LEVEL);
      expect(trailMask(x, zz)).toBe(0);
      expect(inSafeZone({ x, z: zz })).toBe(false);
    }
    for (const o of [...SPAWN_ZONES, ...NEW_ZONES]) if (o !== z) expect(Math.hypot(o.x - z.x, o.z - z.z) - o.radius - z.radius, o.id).toBeGreaterThan(8);
    for (const b of BOSS_SCHEDULE) expect(Math.hypot(b.spawn.x - z.x, b.spawn.z - z.z), b.id).toBeGreaterThan(30);
  });

  it('chỉ thả loài có tên trong danh sách máy chủ; máy chủ thường không thả con nào', async () => {
    const env = await startTestServer({ spawnMonsters: true });
    try {
      const count = () => [...env.server.world.monsters.monsters.values()].filter((m) => NEW_BEASTS.some((d) => d.id === m.def.id)).length;
      expect(count()).toBe(0);
    } finally { await env.close(); }
    const some = await startTestServer({ spawnMonsters: true, newBeasts: ['tuyet_ho', 'khong_co'] });
    try {
      const ids = [...some.server.world.monsters.monsters.values()].map((m) => m.def.id).filter((id) => NEW_BEASTS.some((d) => d.id === id));
      expect(ids).toEqual(Array(4).fill('tuyet_ho'));
    } finally { await some.close(); }
  });

  it('mỗi loài có vật phẩm có thật, lời chỉ cách né, và hình cho mượn khi thiếu file', () => {
    for (const d of NEW_BEASTS) {
      for (const l of LOOT[d.id].drops) if (l.item) expect(getItem(l.item), `${d.id} ${l.item}`).toBeTruthy();
      const f = twoPhase(d.id), moves = f ? [f.shift, ...f.moves.flat()] : [d.special!];
      for (const m of moves) expect(COUNTERS[m.name], m.name).toBeTruthy();
      expect(MONSTER_MODELS[STAND_IN[d.id]], d.id).toBeTruthy();
    }
    for (const f of NEW_FIGHTS) for (const m of f.moves.flat()) expect(m.windup, m.name).toBeGreaterThanOrEqual(1.1);
  });

  it('bản đồ và sổ Tố Lam chỉ có loài mới khi danh sách V2 có nó', async () => {
    vi.resetModules();
    vi.stubGlobal('__QUAI_V2__', Object.fromEntries(NEW_BEASTS.map((d) => [d.id, { url: 'x', height: 1 }])));
    const places = await import('../client/src/ui/places'), book = await import('../client/src/ui/bestiary');
    for (const z of NEW_ZONES) {
      expect(places.PLACES.find((p) => p.id === z.id)?.levels).toEqual([z.minLevel, z.maxLevel]);
      const page = book.beastAt(z.id)!;
      expect(page.homes[0].count).toBe(z.count);
      expect(book.beastHtml(page)).not.toMatch(/undefined|null|NaN/);
    }
    vi.resetModules();
    vi.unstubAllGlobals();
    const plain = await import('../client/src/ui/places');
    expect(plain.PLACES.some((p) => NEW_ZONES.some((z) => z.id === p.id))).toBe(false);
  });
});

describe('X14 Cự Chưởng Hùng', () => {
  it('trúng trước mặt, trượt khi bước ngang, tảng đá che được', async () => {
    const t = await arena('cu_chuong_hung');
    try {
      const sp = t.m.def.special!;
      expect(t.cast(sp, [0, 4], [0, 4])).toMatchObject({ hit: true, inside: true });
      expect(t.cast(sp, [0, 3], [3, 0.5])).toMatchObject({ hit: false, inside: false });
      const sight = vi.spyOn(t.world.combat as unknown as { behindCover(): boolean }, 'behindCover').mockReturnValue(true);
      expect(t.cast(sp, [0, 4], [0, 4]).hit).toBe(false);
      sight.mockRestore();
    } finally { await t.env.close(); }
  });

  it('khối đá thật trên bản đồ chặn đường vung', async () => {
    const t = await arena('cu_chuong_hung');
    try {
      const { collidersFor } = await import('../shared/structures');
      const rock = collidersFor(hf).find((c) => c.shape === 'circle' && c.r > 0.7 && c.r < 1.6 && !c.floor && !c.roof && c.top - hf.heightAt(c.x, c.z) > 1.6)!;
      const side = rock.reach + 0.8;
      t.m.moveTo(rock.x - side, rock.z);
      t.put(rock.x + side, rock.z);
      expect(t.world.combat['behindCover'](t.m, t.p.pos())).toBe(true);
      t.put(rock.x - side, rock.z + 4);
      expect(t.world.combat['behindCover'](t.m, t.p.pos())).toBe(false);
    } finally { await t.env.close(); }
  });
});

describe('X15 Long Nhãn Ngạc', () => {
  it('dưới cấp 30 nên không tự đuổi người đi ngang', async () => {
    const { attacksOnSight } = await import('../shared/data/monsters');
    const d = getMonster('long_nhan_ngac')!;
    for (const lv of [19, 21]) expect(attacksOnSight(d, lv)).toBe(false);
  });

  it('báo đủ thời gian rồi mới lao; né ngang thì trượt; lao xuống nước thì ghìm lại trên bờ', async () => {
    const t = await arena('long_nhan_ngac');
    try {
      const at = () => [t.m.x, t.m.z];
      const start = at();
      t.put(start[0], start[1] + 6);
      t.world.combat.monsterSpecial(t.m, t.m.def.special!, t.p);
      t.step(1.1);
      expect(at()).toEqual(start);
      t.put(start[0] + 4, start[1] + 6);
      t.strike.mockClear();
      t.step(0.8);
      expect(t.strike.mock.calls.filter(([s, , coef]) => s === t.m && coef === t.m.def.special!.coef)).toHaveLength(0);
      // Tìm hướng ra hồ gần nhất rồi cho nó lao thẳng xuống.
      let best = { a: 0, r: 99 };
      for (let a = 0; a < 6.28; a += 0.1) for (let r = 0; r < 40; r += 0.5) if (hf.heightAt(start[0] + Math.sin(a) * r, start[1] + Math.cos(a) * r) < WATER_LEVEL - 0.5) { if (r < best.r) best = { a, r }; break; }
      expect(best.r).toBeLessThan(40);
      const x = start[0] + Math.sin(best.a) * (best.r - 4), z = start[1] + Math.cos(best.a) * (best.r - 4);
      t.m.charge = null;
      t.m.pendingSpecial = null;
      t.m.moveTo(x, z);
      t.m.charge = { yaw: best.a, remaining: 8, touched: new Set(), skill: t.m.def.special! };
      t.step(0.6, () => expect(hf.heightAt(t.m.x, t.m.z)).toBeGreaterThan(WATER_LEVEL - 0.36));
      expect(t.m.charge).toBeNull();
      expect(t.m.statuses.some((s) => s.type === 'stun')).toBe(false);
    } finally { await t.env.close(); }
  });

  it('người đứng ngoài chỗ sâu thì nó không lội theo và bỏ cuộc sau 6 giây', async () => {
    const t = await arena('long_nhan_ngac');
    try {
      let spot: [number, number] | null = null;
      for (let r = 20; r < 29 && !spot; r++) for (let a = 0; a < 6.28 && !spot; a += 0.1) {
        const x = t.at.x + Math.sin(a) * r, z = t.at.z + Math.cos(a) * r;
        if (hf.heightAt(x, z) < WATER_LEVEL - 2) spot = [x, z];
      }
      t.m.specialReadyTick = 1e9;
      t.put(...spot!);
      let left = false;
      t.step(9, () => { t.put(...spot!); left ||= t.m.state === 'return'; expect(hf.heightAt(t.m.x, t.m.z)).toBeGreaterThan(WATER_LEVEL - 0.36); });
      expect(left).toBe(true);
    } finally { await t.env.close(); }
  });
});

describe('X16 Tuyết Ưng', () => {
  it('vòng đáp nằm dưới chân mục tiêu lúc báo; chạy ra thì trượt; nó đáp cạnh vòng để người cận chiến với tới', async () => {
    const t = await arena('tuyet_ung');
    try {
      const sp = t.m.def.special!;
      t.put(t.at.x, t.at.z + 8);
      t.world.combat.monsterSpecial(t.m, sp, t.p);
      expect([t.drawn().x, t.drawn().z]).toEqual([t.p.state.x, t.p.state.z]);
      t.put(t.at.x + 5, t.at.z + 8);
      t.strike.mockClear();
      t.step(sp.windup! + 0.05);
      expect(t.strike.mock.calls.filter(([, , c]) => c === sp.coef)).toHaveLength(0);
      expect(Math.hypot(t.m.x - t.at.x, t.m.z - t.at.z - 8)).toBeLessThan(1.6);
      expect(t.cast(sp, [0, 6], [0, 6])).toMatchObject({ hit: true, inside: true });
    } finally { await t.env.close(); }
  });

  it('bị trói chân thì không bay tới được', async () => {
    const t = await arena('tuyet_ung');
    try {
      t.put(t.at.x, t.at.z + 8);
      t.world.combat.monsterSpecial(t.m, t.m.def.special!, t.p);
      t.world.combat.addStatus(t.p, t.m, { id: 'x', damageType: 'physical' }, 'root', 3, { name: 'Trói' });
      t.step(1.4);
      expect(Math.hypot(t.m.x - t.at.x, t.m.z - t.at.z)).toBeLessThan(0.5);
    } finally { await t.env.close(); }
  });
});

describe('X17 Tuyết Hồ', () => {
  it('chỉ nhảy né khi đã bị thương và bị áp sát, có hồi chiêu, không nhảy lúc bị trói', async () => {
    const t = await arena('tuyet_ho');
    try {
      t.m.specialReadyTick = 1e9;
      let hops = 0, was = false;
      const watch = () => { if (t.m.hop && !was) hops++; was = !!t.m.hop; t.put(t.m.x, t.m.z + 2.4); };
      t.step(2, watch);
      expect(hops).toBe(0);
      t.m.hp = t.m.maxHp - 1;
      const from = [t.m.x, t.m.z];
      t.step(0.4, watch);
      expect(hops).toBe(1);
      expect(Math.hypot(t.m.x - from[0], t.m.z - from[1])).toBeGreaterThan(2);
      t.step(5, watch);
      expect(hops).toBe(1);
      t.step(2.5, watch);
      expect(hops).toBe(2);
      t.m.hop = null;
      t.m.leapReady = 0;
      t.world.combat.addStatus(t.p, t.m, { id: 'x', damageType: 'physical' }, 'root', 3, { name: 'Trói' });
      t.step(1, watch);
      expect(hops).toBe(2);
    } finally { await t.env.close(); }
  });
});

describe('X18 Băng Long', () => {
  it('vòng băng hở đúng một phía và đủ rộng để chạy ra; hình vẽ khớp vùng trúng', async () => {
    const t = await arena('bang_long');
    try {
      const f = twoPhase('bang_long')!, cage = f.moves[0][0], breath = f.moves[0][1];
      const first = t.cast(cage, [0, 7], [0, 7]);
      expect(first).toMatchObject({ hit: true, inside: true });
      let safe = 0;
      for (let i = 0; i < 24; i++) {
        const a = (i / 24) * Math.PI * 2, r = t.cast(cage, [0, 7], [Math.sin(a) * 3.5, 7 + Math.cos(a) * 3.5]);
        expect(r.hit, `góc ${i}`).toBe(r.inside);
        if (!r.hit) safe++;
      }
      expect(safe).toBeGreaterThanOrEqual(3);
      expect(safe).toBeLessThan(9);
      expect(t.cast(breath, [0, 6], [0, 6]).hit).toBe(true);
      expect(t.cast(breath, [0, 4], [4, 1]).hit).toBe(false);
    } finally { await t.env.close(); }
  });

  it('đổi pha một lần ở nửa máu, dùng đủ chiêu; bỏ chạy thì trận làm lại', async () => {
    const t = await arena('bang_long');
    try {
      const seen: Set<string>[] = [new Set(), new Set()];
      const watch = () => { const n = t.m.pendingSpecial?.skill.name; if (n) seen[t.m.phase].add(n); t.put(t.m.x, t.m.z + 5); };
      t.step(18, watch);
      t.m.hp = Math.floor(t.m.maxHp * 0.5);
      t.step(22, watch);
      expect([...seen[0]].sort()).toEqual(['Băng Lao', 'Băng Tức']);
      expect([...seen[1]].sort()).toEqual(['Băng Lao', 'Băng Tức', 'Hàn Dực']);
      expect(t.emit.mock.calls.filter(([e]) => e.k === 'tg' && e.p === 'Shift')).toHaveLength(1);
      t.put(0, 0);
      t.step(0.1);
      expect([t.m.phase, t.m.pendingSpecial]).toEqual([0, null]);
    } finally { await t.env.close(); }
  });

  it('hai người cùng đánh; một người rớt mạng giữa pha hai, vào lại vẫn thấy đúng pha', async () => {
    const t = await arena('bang_long');
    try {
      const b = await t.env.join('BanDao');
      const q = t.world.sessions.get(b.w.selfId)!;
      t.put(t.at.x + 6, t.at.z + 6, q);
      t.m.hp = Math.floor(t.m.maxHp * 0.5);
      const keep = setInterval(() => { t.p.hp = t.p.maxHp; if (!t.m.threat.has(t.p.id)) t.m.addThreat(t.p.id, 1); }, 20);
      const flagged = (m: { ms: readonly (readonly unknown[])[] }) => m.ms.some((x) => x[0] === t.m.id && ((x[5] as number) & FLAG_STANCE) !== 0);
      await Promise.all([b.c.snap(flagged), t.c.snap(flagged)]);
      b.c.close();
      await vi.waitFor(() => expect(t.world.sessions.has(q.id)).toBe(false), 5000);
      const again = await t.env.join('BanDao');
      t.put(t.at.x + 6, t.at.z + 6, t.world.sessions.get(again.w.selfId)!);
      await again.c.snap(flagged);
      clearInterval(keep);
    } finally { await t.env.close(); }
  }, 20_000);
});

describe('X19 Bạch Hổ', () => {
  it('khóa hướng lúc báo đòn: bước ngang rồi thì cú vồ trượt, bị trói thì hủy', async () => {
    const t = await arena('bach_ho');
    try {
      const pounce = twoPhase('bach_ho')!.moves[0][0];
      const cast = () => { t.put(t.m.x, t.m.z + 8); t.m.face(t.p.pos()); t.world.combat.monsterSpecial(t.m, pounce, t.p); };
      const yaw = (cast(), t.m.pendingSpecial!.yaw);
      t.step(0.5);
      t.put(t.m.x + 5, t.m.z + 8);
      t.strike.mockClear();
      let run = 0;
      t.step(1.6, () => { if (t.m.charge) { run++; expect(t.m.charge.yaw).toBe(yaw); } });
      expect(run).toBeGreaterThan(5);
      expect(t.strike.mock.calls.filter(([, , c]) => c === pounce.coef)).toHaveLength(0);
      t.m.pendingSpecial = null;
      cast();
      t.world.combat.addStatus(t.p, t.m, { id: 'x', damageType: 'physical' }, 'root', 3, { name: 'Trói' });
      t.step(0.1);
      expect(t.m.pendingSpecial).toBeNull();
    } finally { await t.env.close(); }
  });

  it('Song Chưởng đánh phía trước, sau lưng an toàn', async () => {
    const t = await arena('bach_ho');
    try {
      const paws = twoPhase('bach_ho')!.moves[0][1];
      expect(t.cast(paws, [0, 3], [0, 3]).hit).toBe(true);
      expect(t.cast(paws, [0, 3], [0, -3]).hit).toBe(false);
    } finally { await t.env.close(); }
  });
});

describe('X20 Kính Yêu', () => {
  const split = async () => {
    const t = await arena('kinh_yeu');
    t.m.hp = Math.floor(t.m.maxHp * 0.5);
    t.step(2.3);
    const twins = () => [...t.world.monsters.monsters.values()].filter((x) => x.packOwner === t.m.id && x.alive);
    return { ...t, twins };
  };

  it('nửa máu thì tách đúng một bóng giả, chỉ bóng giả mang cờ riêng', async () => {
    const t = await split();
    try {
      expect(t.twins()).toHaveLength(1);
      const [twin] = t.twins();
      expect([t.m, twin].map((x) => (x.tuple()[5] & FLAG_DECOY) !== 0)).toEqual([false, true]);
      expect(twin.maxHp).toBeLessThan(t.m.maxHp * 0.11);
      twin.hp = 1;
      t.step(4);
      expect(t.twins().length, 'bóng giả không tách tiếp').toBeLessThanOrEqual(1);
    } finally { await t.env.close(); }
  });

  it('hạ bóng giả không được kinh nghiệm, vật phẩm hay lượt diệt; hạ bản thật thì bóng tan và chỉ thưởng một lần', async () => {
    const t = await split();
    try {
      const exp = vi.spyOn(t.world, 'grantExp'), drop = vi.spyOn(t.world.items, 'dropLoot'), quest = vi.spyOn(t.world.quests, 'onKill');
      t.world.combat.kill(t.p, t.twins()[0]);
      expect([exp, drop, quest].map((f) => f.mock.calls.length)).toEqual([0, 0, 0]);
      expect(t.m.alive).toBe(true);
      t.world.combat.kill(t.p, t.m);
      expect([exp, drop, quest].map((f) => f.mock.calls.length)).toEqual([1, 1, 1]);
      expect(t.twins()).toHaveLength(0);
    } finally { await t.env.close(); }
  });

  it('bản thật gục hoặc bỏ về thì bóng giả biến mất', async () => {
    const t = await split();
    try {
      t.put(0, 0);
      t.step(0.2);
      expect(t.twins()).toHaveLength(0);
      expect(t.m.phase).toBe(0);
    } finally { await t.env.close(); }
  });
});
