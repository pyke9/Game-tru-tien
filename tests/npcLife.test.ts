import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { PlayerSession } from '../server/player';
import { NpcLife } from '../server/npcLife';
import { ALERT_MS, ALERT_SHOUTS } from '../shared/data/npcAlert';
import { BANTERS, BANTER_PAIR, BANTER_REST, banterMs, lineMs } from '../shared/data/npcBanter';
import { NPC_INTERACT_RANGE, getNpc } from '../shared/data/npcs';
import { QUESTS } from '../shared/data/quests';
import { addItem } from '../shared/inventory';
import { spawnState } from '../shared/movement';
import { NPC_HURRY, NPC_WALK, PATROLS, SHELTERS, alertAt, banterAt, legTime, npcSpot, type NpcLifeView } from '../shared/npcLife';
import { resolveCollisions } from '../shared/structures';
import { getHeightfield } from '../shared/terrain';
import { sleep, startTestServer, type TestEnv } from './helpers';

const ly = getNpc('ly_tuan_son')!;
const T0 = 1_800_000_000_000;

/** Thế giới giả: chỉ có người chơi và tin phát ra. */
function bench() {
  const sent: NpcLifeView[] = [];
  const sessions = new Map<number, PlayerSession>();
  const sky = { rain: false, bosses: [] as { id: string; at: number }[] };
  const life = new NpcLife({ sessions, broadcast: (m) => void (m.t === 'npcs' && sent.push(m.v)), sense: () => sky }, T0);
  const player = (id: number, x: number, z: number) => {
    const p = { id, alive: true, state: { x, z }, ws: { readyState: 1, OPEN: 1 } } as unknown as PlayerSession;
    sessions.set(id, p);
    return p;
  };
  let now = T0;
  const run = (sec: number, each?: (now: number) => void) => { for (let i = 0; i < sec; i++) { life.update((now += 1000)); each?.(now); } };
  return { life, sky, sent, sessions, player, run, now: () => now };
}

describe('S1 · Lý Tuần Sơn tuần tra', () => {
  beforeEach(() => void vi.useFakeTimers({ toFake: ['Date'], now: T0 }));
  afterEach(() => void vi.useRealTimers());

  it('đường đi không xuyên cột, không vào nước, hai chốt đủ xa', () => {
    const hf = getHeightfield();
    const lam = getNpc('to_lam')!;
    for (const [a, b] of [...Object.values(PATROLS), [lam, SHELTERS.to_lam] as const]) {
      expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeGreaterThan(8);
      for (let i = 0; i <= 100; i++) {
        const x = a.x + ((b.x - a.x) * i) / 100, z = a.z + ((b.z - a.z) * i) / 100;
        const out = resolveCollisions(hf, x, z, hf.heightAt(x, z));
        expect(Math.hypot(out.x - x, out.z - z)).toBeLessThan(1e-6);
      }
    }
    expect([PATROLS.ly_tuan_son[0].x, PATROLS.ly_tuan_son[0].z]).toEqual([ly.x, ly.z]);
  });

  it('đi đủ hai chốt, đứng đủ lâu, không nhảy chỗ, chỉ phát tin khi đổi chặng', () => {
    const { life, sent, run } = bench();
    const [home, far] = PATROLS.ly_tuan_son;
    const lap = home.stay + far.stay + (2 * Math.hypot(home.x - far.x, home.z - far.z)) / NPC_WALK;
    let last = life.spot(ly, T0), still = [0, 0];
    run(Math.ceil(lap * 4), (now) => {
      const s = life.spot(ly, now);
      expect(Math.hypot(s.x - last.x, s.z - last.z)).toBeLessThan(NPC_WALK * 1.02);
      if (Math.hypot(s.x - home.x, s.z - home.z) < 0.01) still[0]++;
      if (Math.hypot(s.x - far.x, s.z - far.z) < 0.01) still[1]++;
      last = s;
    });
    expect(still[0] / 4).toBeGreaterThan(home.stay - 3);
    expect(still[1] / 4).toBeGreaterThan(far.stay - 3);
    expect(sent.length).toBeGreaterThanOrEqual(7);
    expect(sent.length).toBeLessThanOrEqual(14);
  });

  it('bắt chuyện dọc đường: đứng lại; bỏ đi, trọng thương, mất kết nối hay nói xong thì đi tiếp', () => {
    for (const end of ['close', 'far', 'dead', 'gone', 'socket'] as const) {
      const b = bench();
      b.run(PATROLS.ly_tuan_son[0].stay + 5);
      const at = b.life.spot(ly, b.now());
      expect(at.moving).toBe(true);
      vi.setSystemTime(b.now());
      const p = b.player(1, at.x + 2, at.z);
      b.life.hold(p, 'ly_tuan_son');
      b.run(60);
      const held = b.life.spot(ly, b.now());
      expect(held.moving).toBe(false);
      expect(Math.hypot(held.x - at.x, held.z - at.z)).toBeLessThan(0.01);
      vi.setSystemTime(b.now());
      if (end === 'close') b.life.hold(p, null);
      if (end === 'far') p.state.x += 30;
      if (end === 'dead') p.alive = false;
      if (end === 'gone') { b.sessions.delete(1); b.life.leave(1); }
      if (end === 'socket') (p.ws as { readyState: number }).readyState = 3;
      b.run(3);
      expect(b.life.spot(ly, b.now()).moving, end).toBe(true);
    }
  });

  it('đứng ở chốt nói xong thì không quay đi ngay; id lạ, đứng xa không giữ được', () => {
    const b = bench();
    const p = b.player(1, ly.x + 2, ly.z);
    b.life.hold(p, 'ly_tuan_son');
    b.run(200);
    expect(b.life.spot(ly, b.now())).toMatchObject({ x: ly.x, z: ly.z, moving: false });
    vi.setSystemTime(b.now());
    b.life.hold(p, null);
    b.run(3);
    expect(b.life.spot(ly, b.now()).moving).toBe(false);
    b.run(5);
    expect(b.life.spot(ly, b.now()).moving).toBe(true);
    for (const bad of ['khong_co', 7, {}, '__proto__', 'van_hac']) { b.life.hold(p, bad); b.run(1); expect(b.life.spot(ly, b.now()).moving).toBe(true); }
  });

  it('NPC không có lịch đứng đúng chỗ ghi trong dữ liệu', () => {
    const def = getNpc('van_hac')!;
    expect(npcSpot({ legs: {} }, def, T0)).toMatchObject({ x: def.x, z: def.z, moving: false });
  });
});

describe('S4 · Lý Tuần Sơn và Tố Lam trò chuyện', () => {
  beforeEach(() => void vi.useFakeTimers({ toFake: ['Date'], now: T0 }));
  afterEach(() => void vi.useRealTimers());

  it('lời thoại đủ ngắn để đọc, đủ giờ để đọc, luân phiên hai người', () => {
    for (const [i, b] of BANTERS.entries()) {
      expect(b.length).toBeGreaterThanOrEqual(4);
      b.forEach((l, k) => {
        expect(BANTER_PAIR).toContain(l.who);
        if (k) expect(l.who).not.toBe(b[k - 1].who);
        expect(l.text.length).toBeLessThanOrEqual(100);
        expect((l.text.length / lineMs(l.text)) * 1000, l.text).toBeLessThan(15);
      });
      expect(banterMs(i)).toBeLessThan(40_000);
    }
  });

  it('chỉ nói khi đứng cạnh nhau, nghỉ đủ lâu, mỗi lần một đoạn khác, nói xong mới đi', () => {
    const b = bench();
    const starts: { id: number; at: number; end: number }[] = [];
    let was = false;
    b.run(1200, (now) => {
      const t = b.life.view().talk;
      if (t && !was) starts.push({ ...t, end: 0 });
      if (t) {
        const s = b.life.spot(ly, now);
        expect(Math.hypot(s.x - PATROLS.ly_tuan_son[1].x, s.z - PATROLS.ly_tuan_son[1].z)).toBeLessThan(0.01);
      } else if (was) starts.at(-1)!.end = now;
      was = !!t;
    });
    expect(starts.length).toBeGreaterThanOrEqual(4);
    expect(starts.slice(0, 3).map((s) => s.id)).toEqual([0, 1, 2]);
    starts.slice(1).forEach((s, i) => expect(s.at - starts[i].end).toBeGreaterThanOrEqual(BANTER_REST));
  });

  it('bắt chuyện với một trong hai người thì dừng ngay và không nói tiếp đoạn dở', () => {
    for (const id of BANTER_PAIR) {
      const b = bench();
      let i = 0;
      while (!b.life.view().talk && i++ < 200) b.run(1);
      b.run(6);
      expect(banterAt(b.life.view(), b.now())).not.toBeNull();
      const at = b.life.spot(getNpc(id)!, b.now());
      vi.setSystemTime(b.now());
      const p = b.player(1, at.x + 1.5, at.z);
      b.life.hold(p, id);
      expect(b.life.view().talk).toBeNull();
      expect(b.sent.at(-1)!.talk).toBeNull();
      b.life.hold(p, null);
      b.run(20);
      expect(b.life.view().talk).toBeNull();
    }
  });

  it('ai vào lúc nào cũng nghe đúng câu đang nói; hết đoạn thì im, ra vào vùng không phát lại', () => {
    const view: NpcLifeView = { legs: {}, talk: { id: 0, at: T0 } };
    const heard: number[] = [];
    for (let t = 0; t < 60_000; t += 100) {
      const n = banterAt(view, T0 + t);
      if (n?.speaking && heard.at(-1) !== n.line) heard.push(n.line);
    }
    expect(heard).toEqual(BANTERS[0].map((_, i) => i));
    expect(banterAt(view, T0 + banterMs(0) + 1)).toBeNull();
    expect(banterAt(view, T0 - 1)).toBeNull();
    expect(banterAt({ legs: {}, talk: { id: 99, at: T0 } }, T0 + 10)).toBeNull();
  });
});

describe('S5 · mưa và báo động boss', () => {
  beforeEach(() => void vi.useFakeTimers({ toFake: ['Date'], now: T0 }));
  afterEach(() => void vi.useRealTimers());
  const lam = getNpc('to_lam')!, dry = SHELTERS.to_lam, home = PATROLS.ly_tuan_son[0];
  const at = (b: ReturnType<typeof bench>, def = lam) => b.life.spot(def, b.now());
  const near = (s: { x: number; z: number }, p: { x: number; z: number }) => Math.hypot(s.x - p.x, s.z - p.z) < 0.01;

  it('mưa thì Tố Lam chạy vào mái cổng, mưa ngớt rồi mưa lại không chạy ra chạy vào, tạnh hẳn mới về', () => {
    const b = bench();
    b.run(3);
    b.sky.rain = true;
    b.run(2);
    expect(at(b).moving).toBe(true);
    b.run(Math.ceil(Math.hypot(lam.x - dry.x, lam.z - dry.z) / NPC_HURRY));
    expect(near(at(b), dry)).toBe(true);
    const sent = b.sent.length;
    for (let i = 0; i < 6; i++) { b.sky.rain = !b.sky.rain; b.run(4); expect(near(at(b), dry)).toBe(true); }
    expect(b.sent.filter((v, i) => i >= sent && v.legs.to_lam !== b.sent[i - 1].legs.to_lam && v.legs.to_lam.at !== b.sent[i - 1].legs.to_lam.at).length).toBe(0);
    b.sky.rain = false;
    b.run(40);
    expect(near(at(b), lam)).toBe(true);
    expect(at(b).moving).toBe(false);
  });

  it('mưa giữa lúc đang trò chuyện: thôi nói, đi trú; đang mưa thì không bắt đầu đoạn mới', () => {
    const b = bench();
    let i = 0;
    while (!b.life.view().talk && i++ < 200) b.run(1);
    b.run(4);
    b.sky.rain = true;
    b.run(2);
    expect(b.life.view().talk).toBeNull();
    b.run(400, () => expect(b.life.view().talk).toBeNull());
  });

  it('boss xuất hiện: đang ở đâu cũng chạy về chốt hô báo động, hết giờ hoặc boss đi thì tuần tra lại', () => {
    for (const leave of [false, true]) {
      const b = bench();
      b.run(home.stay + 6);
      expect(at(b, ly).moving).toBe(true);
      b.sky.bosses = [{ id: 'bach_nha', at: b.now() + 1000 }];
      b.run(1);
      const heard = new Set<string>();
      b.run(5, (now) => { const s = alertAt(b.life.view(), now); if (s) heard.add(s.text); });
      expect(near(at(b, ly), home)).toBe(true);
      expect([...heard][0]).toContain('Bạch Nha');
      if (leave) { b.sky.bosses = []; b.run(1); }
      else {
        b.run(ALERT_MS / 1000 - 7, (now) => { const s = alertAt(b.life.view(), now); if (s) heard.add(s.text); });
        expect(heard.size).toBe(ALERT_SHOUTS.length);
        b.run(3);
      }
      expect(b.life.view().alert).toBeNull();
      b.run(home.stay - 2);
      expect(near(at(b, ly), home)).toBe(true);
      b.run(6);
      expect(at(b, ly).moving).toBe(true);
    }
  });

  it('server khởi động lại khi boss đã ra từ trước thì không báo động; boss thứ hai ra sát giờ thì báo con sau', () => {
    const b = bench();
    b.sky.bosses = [{ id: 'bach_nha', at: T0 - 600_000 }];
    b.run(5);
    expect(b.life.view().alert).toBeNull();
    b.sky.bosses.push({ id: 'liet_diem', at: b.now() });
    b.run(1);
    expect(b.life.view().alert?.boss).toBe('liet_diem');
    b.sky.bosses.push({ id: 'ngan_ha', at: b.now() });
    b.run(1);
    expect(b.life.view().alert?.boss).toBe('ngan_ha');
  });

  it('mưa, boss, đang trò chuyện với người chơi cùng lúc: người chơi được ưu tiên, nói xong mới đi làm việc kia', () => {
    const b = bench();
    b.run(home.stay + 6);
    vi.setSystemTime(b.now());
    const [l, m] = [at(b, ly), at(b)];
    const [p, q] = [b.player(1, l.x + 1, l.z), b.player(2, m.x + 1, m.z)];
    b.life.hold(p, 'ly_tuan_son');
    b.life.hold(q, 'to_lam');
    b.sky.rain = true;
    b.sky.bosses = [{ id: 'bach_nha', at: b.now() }];
    b.run(20);
    expect(near(at(b, ly), l) && near(at(b), m)).toBe(true);
    expect(b.life.view().alert).not.toBeNull();
    vi.setSystemTime(b.now());
    b.life.hold(p, null);
    b.life.hold(q, null);
    b.run(12);
    expect(near(at(b, ly), home) && near(at(b), dry)).toBe(true);
    b.sky.rain = false;
    b.sky.bosses = [];
    b.run(60);
    expect(near(at(b), lam)).toBe(true);
  });
});

describe('S1 · hai người chơi qua mạng', () => {
  let env: TestEnv;
  beforeEach(async () => { env = await startTestServer({ spawnMonsters: false }); });
  afterEach(async () => { await env.close(); });

  it('vào lệch giờ thấy cùng chỗ, nói chuyện được tại chỗ thật, vào lại vẫn tìm thấy', async () => {
    const world = env.server.world;
    const a = await env.join('Nguoi Mot');
    world.npcLife.skip();
    const first = await a.c.waitFor('npcs', (m) => !!m.v.legs.ly_tuan_son);
    await sleep(1500);
    const b = await env.join('Nguoi Hai');
    const now = Date.now();
    const [sa, sb] = [npcSpot(first.v, ly, now), npcSpot(b.w.npcs!, ly, now)];
    expect(sb).toEqual(sa);
    expect(sa.moving).toBe(true);
    expect(Math.hypot(sa.x - ly.x, sa.z - ly.z)).toBeGreaterThan(1);

    // Tới chốt bên kia: chỗ cũ không nói chuyện được nữa, chỗ thật thì được.
    const leg = first.v.legs.ly_tuan_son;
    (world.npcLife as unknown as { legs: Map<string, typeof leg> }).legs.set('ly_tuan_son', { ...leg, at: Date.now() - legTime(leg) });
    const p = world.sessions.get(b.w.selfId)!;
    const talk = async (x: number, z: number) => {
      p.state = spawnState(getHeightfield(), x, z);
      return world.items.npcInRange(p, 'ly_tuan_son');
    };
    expect(await talk(ly.x - 1, ly.z)).toBeFalsy();
    expect(await talk(leg.x1 + NPC_INTERACT_RANGE - 1, leg.z1)).toBeTruthy();

    // Người Hai giữ chân NPC rồi rớt mạng: vào lại nhận đúng chỗ, NPC không kẹt.
    b.c.send({ t: 'npc_hold', npc: 'ly_tuan_son' });
    await sleep(50);
    b.c.close();
    await a.c.waitFor('pleave');
    const again = await env.join('Nguoi Hai');
    expect(npcSpot(again.w.npcs!, ly, Date.now())).toEqual(world.npcLife.spot(ly));
    await sleep(1200);
    world.npcLife.skip();
    await again.c.waitFor('npcs', (m) => npcSpot(m.v, ly, Date.now()).moving);
  }, 20_000);

  it('S5: Tố Lam đang trú mưa vẫn nhận và trả được nhiệm vụ tại chỗ trú, tạnh thì trả ở chỗ cũ', async () => {
    const world = env.server.world, { w } = await env.join('Nguoi Mua');
    const p = world.sessions.get(w.selfId)!, dry = SHELTERS.to_lam, lam = getNpc('to_lam')!;
    const life = world.npcLife as unknown as { legs: Map<string, object> };
    const stand = (x: number, z: number) => void (p.state = spawnState(getHeightfield(), x, z));
    // Trời của máy chủ chạy theo giờ thật: giữ tạnh, kẻo chạy test đúng lúc đang mưa thì hỏng.
    vi.spyOn((world.npcLife as unknown as { world: { sense(): unknown } }).world, 'sense').mockReturnValue({ rain: false, bosses: [] });
    for (const [spot, other] of [[dry, lam], [lam, dry]] as const) {
      world.npcLife.pretendRain(spot === dry ? Date.now() + 60_000 : 0);
      world.npcLife.update(Date.now());
      life.legs.set('to_lam', { ...(life.legs.get('to_lam') ?? { x0: lam.x, z0: lam.z, x1: lam.x, z1: lam.z }), at: Date.now() - 60_000 });
      p.record.quests = { active: { kin_to_lam: QUESTS.find((q) => q.id === 'kin_to_lam')!.objectives.map((o): number => ('count' in o ? o.count : 1)) }, done: [] };
      for (const o of QUESTS.find((q) => q.id === 'kin_to_lam')!.objectives) if (o.type === 'collect') addItem(p.record.bag, o.item, o.count);
      stand(other.x, other.z);
      world.quests.turnIn(p, 'kin_to_lam');
      expect(p.record.quests.done).not.toContain('kin_to_lam');
      stand(spot.x + 1.5, spot.z);
      world.quests.turnIn(p, 'kin_to_lam');
      expect(p.record.quests.done).toContain('kin_to_lam');
    }
  });
});
