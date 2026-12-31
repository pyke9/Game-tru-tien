import net from 'node:net';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { MONSTER_MODELS } from '../client/src/assets';
import { GltfMonster } from '../client/src/entities/gltfMonster';
import { DENS } from '../server/monsters';
import { SIM_HZ, PROTOCOL_VERSION } from '../shared/constants';
import { getMonster, SPAWN_ZONES } from '../shared/data/monsters';
import { ROCK_KING } from '../shared/data/rockKing';
import { spawnState } from '../shared/movement';
import { FLAG_COMBAT, FLAG_REST, FLAG_STANCE } from '../shared/protocol';
import { getHeightfield } from '../shared/terrain';
import { startTestServer, TEST_PASS, TestClient } from './helpers';
import { loadGlb } from './helpers/glb';

// T4 và T5 (cùng tình huống J3): Nham Giác Vương ngủ trong ổ, bị đánh thức, đánh hai pha; hai máy trễ mạng, một máy vào lại giữa trận.
const zone = SPAWN_ZONES.find((z) => z.id === 'dai_nham_giac')!, rule = DENS.nham_giac_vuong;
type Env = Awaited<ReturnType<typeof startTestServer>>;
async function lair() {
  const env = await startTestServer({ spawnMonsters: false });
  const world = env.server.world;
  world.monsters.spawnZones([zone]);
  const boss = [...world.monsters.monsters.values()][0];
  const put = (id: number, x: number, z: number) => void (world.sessions.get(id)!.state = spawnState(getHeightfield(), x, z));
  return { env, world, boss, put };
}

describe('Nham Giác Vương: màn xuất hiện', () => {
  it('ngủ yên một chỗ; bị đánh thức thì bung dậy một lần, xong hẳn mới báo chiêu đầu; bỏ đi thì ngủ lại', async () => {
    const { env, world, boss, put } = await lair();
    try {
      const { w } = await env.join('DanhThuc');
      const p = world.sessions.get(w.selfId)!;
      const step = (sec: number, each: () => void = () => {}) => { for (let i = 0; i < sec * SIM_HZ; i++) { world.step(); p.hp = p.maxHp; each(); } };
      put(p.id, 0, 0);
      const home = { x: boss.x, z: boss.z };
      step(30);
      expect([boss.x, boss.z, boss.tuple()[5]]).toEqual([home.x, home.z, FLAG_REST]);
      const emit = vi.spyOn(world.combat, 'emit');
      put(p.id, boss.x + 4, boss.z);
      step(2);
      expect(boss.tuple()[5]).toBe(FLAG_REST);
      const strike = () => world.combat.applyDamage(p, boss, { amount: 1, miss: false, crit: false }, false);
      strike();
      const seen: { k: string; at: number }[] = [];
      const from = world.tick;
      step(rule.rise + 4, () => {
        for (const [e] of emit.mock.calls) if (e.k === 'rise' || e.k === 'tg' || (e.k === 'use' && e.s === boss.id)) seen.push({ k: e.k, at: (world.tick - from) / SIM_HZ });
        emit.mockClear();
      });
      expect(seen.filter((e) => e.k === 'rise')).toHaveLength(1);
      expect(seen[0].k).toBe('rise');
      expect(seen[0].at).toBeLessThan(0.2);
      expect(seen[1].at - seen[0].at, 'đòn đầu sau khi dậy xong').toBeGreaterThanOrEqual(rule.rise - 0.04);
      expect(seen.find((e) => e.k === 'tg')!.at - seen[0].at, 'vệt báo đầu sau khi dậy xong').toBeGreaterThanOrEqual(rule.rise + rule.calm - 0.04);
      put(p.id, 0, 0);
      step(8);
      expect([boss.state, boss.hp, boss.tuple()[5]]).toEqual(['idle', boss.maxHp, FLAG_REST]);
      emit.mockClear();
      put(p.id, boss.x + 4, boss.z);
      step(1);
      expect(boss.threat.size).toBe(0);
      strike();
      step(0.2);
      expect(emit.mock.calls.filter(([e]) => e.k === 'rise'), 'trận mới thì dậy lại').toHaveLength(1);
    } finally { await env.close(); }
  }, 20_000);
});

/** Đường truyền trễ `ms` mỗi chiều, giữ đúng thứ tự gói. */
async function slowLine(port: number, ms: number) {
  const srv = net.createServer((a) => {
    const b = net.connect(port, '127.0.0.1');
    const pipe = (from: net.Socket, to: net.Socket) => {
      from.on('data', (d) => setTimeout(() => to.writable && to.write(d), ms));
      from.on('close', () => setTimeout(() => to.destroy(), ms));
      from.on('error', () => {});
    };
    pipe(a, b);
    pipe(b, a);
  });
  await new Promise<void>((r) => srv.listen(0, '127.0.0.1', r));
  return { port: (srv.address() as net.AddressInfo).port, close: () => srv.close() };
}

describe('Hai máy trễ mạng cùng đánh boss (J3)', () => {
  it('máy vào lại giữa trận thấy đúng máu và pha, không thấy lại màn xuất hiện hay đòn đã xong; hai bên nhận thưởng một lần', async () => {
    const { env, world, boss, put } = await lair();
    const line = await slowLine(env.server.port, 90);
    const clients: TestClient[] = [];
    try {
      const login = async (env: Env, name: string, user: string) => {
        const c = new TestClient(line.port);
        clients.push(c);
        await c.open();
        c.send({ t: 'auth', v: PROTOCOL_VERSION, mode: 'login', user, pass: TEST_PASS });
        const ok = await c.waitFor('auth_ok');
        c.send({ t: 'play', id: ok.chars.find((x) => x.name === name)!.id });
        const w = await c.waitFor('welcome');
        return { c, w, p: world.sessions.get(w.selfId)! };
      };
      // Tạo nhân vật trước bằng đường thẳng rồi thoát.
      for (const n of ['MayMot', 'MayHai']) (await env.join(n)).c.close();
      await vi.waitFor(() => expect(world.sessions.size).toBe(0), 5000);
      const a = await login(env, 'MayMot', 'test_1');
      let b = await login(env, 'MayHai', 'test_2');
      const keep = setInterval(() => { for (const s of world.sessions.values()) { s.hp = s.maxHp; if (boss.alive && boss.state === 'chase' && !boss.threat.has(s.id)) boss.addThreat(s.id, 1); } }, 15);
      const mine = (m: { ms: readonly (readonly unknown[])[] }) => m.ms.find((t) => t[0] === boss.id) as number[] | undefined;
      put(a.p.id, zone.x + 25, zone.z);
      put(b.p.id, zone.x + 25, zone.z + 3);
      expect(mine(await a.c.snap((m) => !!mine(m)))![5] & FLAG_REST).toBe(FLAG_REST);
      put(a.p.id, zone.x + 4, zone.z);
      put(b.p.id, zone.x + 4, zone.z + 3);
      world.combat.strike(a.p, boss, 0.5, 'physical');
      world.combat.strike(b.p, boss, 0.5, 'physical');
      for (const x of [a, b]) expect(await x.c.event((e) => e.k === 'rise' && e.s === boss.id)).toMatchObject({ t: rule.rise });

      // Vào pha hai rồi máy hai rớt mạng và vào lại.
      boss.hp = Math.floor(boss.maxHp * 0.5);
      for (const x of [a, b]) await x.c.event((e) => e.k === 'tg' && e.p === 'Shift');
      const done: string[] = [];
      b.c.close();
      await vi.waitFor(() => expect(world.canResume(b.p.record.id)).toBe(true), 5000);
      await vi.waitFor(() => expect(boss.pendingSpecial?.skill.name).not.toBe('Nứt Giáp'), 5000);
      done.push('Shift');
      b = await login(env, 'MayHai', 'test_2');
      put(b.p.id, zone.x + 4, zone.z + 3);
      b.c.inbox = b.c.inbox.filter((m) => m.t !== 'snap');
      const first = await b.c.snap((m) => !!mine(m));
      expect(mine(first)![5] & (FLAG_REST | FLAG_STANCE | FLAG_COMBAT)).toBe(FLAG_STANCE | FLAG_COMBAT);
      // Cùng một nhịp máy chủ thì hai máy nhận y hệt nhau.
      await vi.waitFor(() => {
        const of = (c: TestClient) => new Map(c.inbox.flatMap((m) => (m.t === 'snap' && mine(m) ? [[m.tick, mine(m)!] as const] : [])));
        const [x, y] = [of(a.c), of(b.c)], both = [...x.keys()].filter((t) => y.has(t));
        expect(both.length).toBeGreaterThan(10);
        for (const t of both) expect(y.get(t)).toEqual(x.get(t));
      }, 4000);
      const replay = b.c.inbox.flatMap((m) => (m.t === 'snap' ? m.ev : [])).filter((e) => e.k === 'rise' || (e.k === 'tg' && e.p && done.includes(e.p)));
      expect(replay).toEqual([]);

      const xp = [a, b].map((x) => [x.p.level, x.p.record.exp]);
      const kill = vi.spyOn(world.monsters, 'onKilled');
      world.combat.strike(b.p, boss, 0.5, 'physical');
      boss.hp = 1;
      world.combat.strike(a.p, boss, 5, 'physical');
      expect(boss.alive).toBe(false);
      for (const x of [a, b]) await x.c.event((e) => e.k === 'die' && e.d === boss.id);
      expect(kill).toHaveBeenCalledTimes(1);
      const got = [a, b].map((x) => [x.p.level, x.p.record.exp]);
      expect(got[0]).not.toEqual(xp[0]);
      await new Promise((r) => setTimeout(r, 400));
      expect([a, b].map((x) => [x.p.level, x.p.record.exp]), 'không thưởng lần hai').toEqual(got);
      clearInterval(keep);
    } finally {
      for (const c of clients) c.close();
      line.close();
      await env.close();
    }
  }, 40_000);
});

describe('Dấu hiệu trên giáp theo pha', () => {
  beforeAll(() => {
    const ctx = new Proxy({}, { get: () => () => ({ addColorStop() {} }), set: () => true });
    vi.stubGlobal('document', { createElement: () => ({ width: 0, height: 0, getContext: () => ctx }) });
  });
  afterAll(() => vi.unstubAllGlobals());
  const make = async () => new GltfMonster(getMonster('nham_giac_vuong')!, MONSTER_MODELS.nham_giac_vuong, await loadGlb('nham_giac_vuong'));
  const run = (m: GltfMonster, sec: number, speed = 0) => { for (let i = 0; i < sec * 60; i++) m.update(1 / 60, speed, false); m.root.updateWorldMatrix(true, true); };
  const mat = (m: GltfMonster, name: string) => { let out!: THREE.MeshStandardMaterial, on = false; m.root.traverse((o) => { if (o instanceof THREE.Mesh && !Array.isArray(o.material) && o.material.name === name) { out = o.material; on ||= o.visible; } }); return { heat: out.emissive.r * out.emissiveIntensity, on }; };
  const head = (m: GltfMonster) => m.root.getObjectByName('Head')!.getWorldPosition(new THREE.Vector3());

  it('ngủ thì cuộn tròn thấp hẳn; bung dậy đúng thời gian, giáp còn nguyên; vệt báo đầu ngắt được màn dậy', async () => {
    const m = await make(), ref = await make();
    m.setHabit('rest');
    run(m, 2);
    run(ref, 2);
    expect(head(ref).y - head(m).y).toBeGreaterThan(0.4);
    m.rise(rule.rise);
    m.setHabit(null);
    run(m, rule.rise * 0.45);
    expect(head(m).y, 'ngửa cổ gầm').toBeGreaterThan(head(ref).y);
    run(m, rule.rise * 0.55 + 0.4);
    expect(Math.abs(head(m).y - head(ref).y)).toBeLessThan(0.12);
    expect([mat(m, 'Shell').on, mat(m, 'Core').on]).toEqual([true, false]);
    m.rise(rule.rise);
    run(m, 0.2);
    m.charge(1.3, 'Slam');
    run(m, 0.1);
    expect((m as unknown as { current: THREE.AnimationAction }).current.getClip().name).toBe('Slam');
  });

  it('chỉ Nứt Giáp mới làm giáp nóng lên; Húc Vách thì giáp nguội và đầu ở xa phía trước; vào sau thấy lõi pha hai ngay', async () => {
    const shift = await make(), dash = await make();
    shift.charge(ROCK_KING.shift.windup!, 'Shift');
    dash.charge(ROCK_KING.moves[0][0].windup!);
    run(shift, 1);
    run(dash, 1);
    expect(mat(shift, 'Shell').heat).toBeGreaterThan(0.02);
    expect(mat(dash, 'Shell').heat).toBe(0);
    const turn = (m: GltfMonster) => m.root.getObjectByName('Head')!.getWorldQuaternion(new THREE.Quaternion());
    expect(turn(dash).angleTo(turn(shift)), 'gục đầu vào ngực khác hẳn dáng lấy đà').toBeGreaterThan(0.6);
    const early = mat(shift, 'Shell').heat;
    shift.setStance(true);
    run(shift, 1);
    expect(mat(shift, 'Shell').heat).toBeGreaterThan(early * 1.5);
    run(shift, 1.5);
    const late = await make();
    late.setStance(true);
    run(late, 0.1);
    for (const m of [shift, late]) expect([mat(m, 'Shell').on, mat(m, 'Core').on]).toEqual([false, true]);
    expect(mat(late, 'Shell').heat).toBe(0);
  });
});
