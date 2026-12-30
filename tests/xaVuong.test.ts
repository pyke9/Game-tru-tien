import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { MONSTER_MODELS } from '../client/src/assets';
import { GltfMonster } from '../client/src/entities/gltfMonster';
import { base, GAP, last, radius } from '../client/src/entities/serpentTail';
import { getMonster, SPAWN_ZONES, type MonsterSpecial } from '../shared/data/monsters';
import { SERPENT_KING } from '../shared/data/serpentKing';
import { COUNTERS } from '../shared/field';
import { spawnState } from '../shared/movement';
import { FLAG_STANCE } from '../shared/protocol';
import { inTelegraph, PLAYER_BODY } from '../shared/telegraph';
import { getHeightfield } from '../shared/terrain';
import { scorch } from '../shared/world/serpentDen';
import { computeVegetationSpots } from '../shared/world/vegetationLayout';
import { startTestServer } from './helpers';
import { loadGlb } from './helpers/glb';

// N8: Xà Vương. Hình đo trên file GLB và địa hình thật, luật đo trên máy chủ thật.
beforeAll(() => {
  const ctx = new Proxy({}, { get: () => () => ({ addColorStop() {} }), set: () => true });
  vi.stubGlobal('document', { createElement: () => ({ width: 0, height: 0, getContext: () => ctx }) });
});
afterAll(() => vi.unstubAllGlobals());

const def = getMonster('xa_vuong')!, K = def.scale, hf = getHeightfield();
const zone = SPAWN_ZONES.find((z) => z.monsterId === 'xa_vuong')!;
const [sweep, bite] = SERPENT_KING.moves[0], [back] = SERPENT_KING.moves[1];
const clipOf = (m: GltfMonster) => (m as unknown as { current: THREE.AnimationAction }).current.getClip().name;

async function king(yaw = 0) {
  const m = new GltfMonster(def, MONSTER_MODELS.xa_vuong, await loadGlb('xa_vuong'));
  const seat = new THREE.Group();
  seat.add(m.root);
  seat.position.set(zone.x, hf.heightAt(zone.x, zone.z), zone.z);
  seat.rotation.y = yaw;
  const bones = Array.from({ length: last + 1 }, (_, i) => m.root.getObjectByName(i === 0 ? 'Head' : i === last ? 'Tail' : `Ring_${i}`)!);
  const play = (fps: number, sec: number, each: (p: THREE.Vector3[]) => void = () => {}) => {
    for (let i = 0; i < Math.round(sec * fps); i++) {
      m.update(1 / fps, 0, false);
      seat.updateMatrixWorld(true);
      each(bones.map((b) => b.getWorldPosition(new THREE.Vector3())));
    }
  };
  /** Góc và khoảng cách của một điểm so với chỗ đứng và hướng mặt. */
  const polar = (p: THREE.Vector3) => ({ a: Math.atan2(Math.sin(Math.atan2(p.x - zone.x, p.z - zone.z) - yaw), Math.cos(Math.atan2(p.x - zone.x, p.z - zone.z) - yaw)), r: Math.hypot(p.x - zone.x, p.z - zone.z) });
  return { m, play, polar };
}

describe('Xà Vương: động tác', () => {
  it.each([[30, 'Sweep'], [60, 'Sweep'], [60, 'SweepR']] as const)('quét đuôi ở %i FPS (%s): đuôi rụt về bên an toàn, tới trước mặt lúc trúng, không ra ngoài vùng đỏ, không đứt khúc', async (fps, pose) => {
    const k = await king(0.7), side = pose === 'Sweep' ? 1 : -1, sp = side > 0 ? sweep : back;
    k.play(fps, 0.6);
    k.m.charge(sp.windup!, pose);
    let tip = { a: 0, r: 0 }, far = 0, gap = 0, sink = 0, jump = 0;
    let old: THREE.Vector3[] | null = null;
    const watch = (p: THREE.Vector3[]) => {
      tip = k.polar(p[last]);
      for (let i = base + 1; i <= last; i++) {
        far = Math.max(far, k.polar(p[i]).r);
        // Trên mặt đất mỗi đốt giữ đúng độ dài; chót đuôi ngửa lên nên đo theo ba chiều.
        if (i <= last - 8) gap = Math.max(gap, Math.abs(Math.hypot(p[i].x - p[i - 1].x, p[i].z - p[i - 1].z) / (GAP * K) - 1));
        else gap = Math.max(gap, Math.abs(p[i].distanceTo(p[i - 1]) / (GAP * K) - 1) - 0.1);
        sink = Math.max(sink, hf.heightAt(p[i].x, p[i].z) + radius(i) * K - p[i].y);
      }
      if (old) jump = Math.max(jump, p[last].distanceTo(old[last]) * fps);
      old = p;
    };
    k.play(fps, sp.windup! * 0.54, watch);
    // Dấu hiệu báo trước: chót đuôi nằm ở phía không bị quét.
    expect(Math.sin(tip.a) * side).toBeLessThan(-0.1);
    k.play(fps, sp.windup! * 0.46, watch);
    k.m.playAttack();
    let front = Infinity;
    k.play(fps, 0.3, (p) => { watch(p); front = Math.min(front, Math.abs(tip.a)); });
    expect(front, 'chót đuôi quét qua trước mặt').toBeLessThan(0.45);
    expect(far).toBeLessThan(sp.radius + PLAYER_BODY + 0.6);
    k.play(fps, 1.4, watch);
    expect(gap).toBeLessThan(0.02);
    expect(sink).toBeLessThan(0.05);
    // Roi quất nhanh nhưng liên tục: tốc độ chót đuôi có trần, như nhau ở 30 và 60 FPS.
    expect(jump, 'không nhảy cóc').toBeLessThan(95);
    expect(Math.abs(tip.a), 'đuôi về lại sau lưng').toBeGreaterThan(1.2);
    expect(clipOf(k.m)).toBe('Idle');
  });

  it('bị ngắt giữa cú quét thì đuôi trườn về, không nhảy', async () => {
    const k = await king();
    k.play(60, 0.6);
    k.m.charge(sweep.windup!, 'Sweep');
    k.play(60, sweep.windup! * 0.93);
    k.m.charge(0);
    let old: THREE.Vector3 | null = null, jump = 0;
    k.play(60, 1.2, (p) => { if (old) jump = Math.max(jump, p[last].distanceTo(old)); old = p[last]; });
    expect(jump).toBeLessThan(1.3);
  });

  it.each([30, 60])('mổ thẳng vươn hết vùng đỏ lúc trúng ở %i FPS', async (fps) => {
    const k = await king();
    k.play(fps, 0.5);
    k.m.charge(bite.windup!, 'Slam');
    k.play(fps, bite.windup!);
    k.m.playAttack();
    let tip = 0;
    k.play(fps, 0.05, () => { tip = k.m.root.getObjectByName('Head')!.localToWorld(new THREE.Vector3(0, 0.016, 0.22)).z - zone.z; });
    expect(tip).toBeGreaterThan(bite.radius - 0.7);
    expect(tip).toBeLessThan(bite.radius + PLAYER_BODY);
  });

  it('miệng há khi mổ và khép lại sau đó', async () => {
    const k = await king(), jaw = () => k.m.root.getObjectByName('Jaw')!.quaternion.x;
    k.play(60, 0.3);
    expect(jaw()).toBeLessThan(0.05);
    k.m.charge(bite.windup!, 'Slam');
    k.play(60, bite.windup! * 0.93);
    expect(jaw()).toBeGreaterThan(0.35);
    k.m.playAttack();
    k.play(60, 1.4);
    expect(jaw()).toBeLessThan(0.05);
  });

  it('xác cũ chỉ rụng khi hết động tác thoát xác; người vào sau thấy ngay pha hai', async () => {
    const shown = (m: GltfMonster, name: string) => { let on = false; m.root.traverse((o) => void (o instanceof THREE.Mesh && !Array.isArray(o.material) && o.material.name === name && o.visible && (on = true))); return on; };
    const k = await king();
    k.play(60, 0.2);
    expect([shown(k.m, 'Shell'), shown(k.m, 'Core')]).toEqual([true, false]);
    k.m.charge(SERPENT_KING.shift.windup!, 'Shift');
    k.m.setStance(true);
    k.play(60, 2);
    expect([shown(k.m, 'Shell'), shown(k.m, 'Core')]).toEqual([true, false]);
    k.play(60, 1.5);
    expect([shown(k.m, 'Shell'), shown(k.m, 'Core'), clipOf(k.m)]).toEqual([false, true, 'Idle2']);
    const late = await king();
    late.m.setStance(true);
    late.play(60, 0.1);
    expect([shown(late.m, 'Shell'), shown(late.m, 'Core'), clipOf(late.m)]).toEqual([false, true, 'Idle2']);
  });
});

async function arena() {
  const env = await startTestServer({ spawnMonsters: false }), world = env.server.world;
  world.combat['rng'] = () => 0.25;
  const { w } = await env.join('ThoRan');
  const p = world.sessions.get(w.selfId)!;
  const put = (who: typeof p, x: number, z: number) => { who.state = spawnState(hf, x, z); };
  put(p, zone.x, zone.z + 4);
  const boss = world.monsters.spawnAt('xa_vuong', 13, zone.x, zone.z)!;
  boss.addThreat(p.id, 1);
  boss.state = 'chase';
  const step = (sec: number, each: () => void = () => {}) => { for (let i = 0; i < sec * 30; i++) { world.step(); p.hp = p.maxHp; each(); } };
  return { env, world, p, boss, put, step };
}

describe('Xà Vương: luật hai pha', () => {
  it('vùng vẽ khớp vùng trúng; mổ thì né ngang, quét thì phải sang đúng bên, pha hai đổi bên', async () => {
    const { env, world, p, boss, put } = await arena();
    try {
      const strike = vi.spyOn(world.combat, 'strike').mockReturnValue(1), sent = vi.spyOn(world.combat, 'emit');
      const hits = (sp: MonsterSpecial, angle: number, dist: number) => {
        boss.face({ x: zone.x, y: 0, z: zone.z + 5 });
        put(p, zone.x + Math.sin(angle) * dist, zone.z + Math.cos(angle) * dist);
        sent.mockClear();
        strike.mockClear();
        world.combat.monsterSpecial(boss, sp);
        const ev = sent.mock.calls.map(([e]) => e).find((e) => e.k === 'tg')! as Extract<Parameters<typeof world.combat.emit>[0], { k: 'tg' }>;
        world.combat.resolveMonsterSpecial(boss);
        const drawn = inTelegraph({ shape: ev.sh, r: ev.r, angle: ev.a, width: ev.w }, ev.x, ev.z, ev.yaw, p.state.x, p.state.z, PLAYER_BODY);
        expect(strike.mock.calls.length > 0, `${sp.name} góc ${angle.toFixed(2)} xa ${dist}`).toBe(drawn);
        return drawn;
      };
      for (const sp of [sweep, bite, back, SERPENT_KING.shift]) for (let a = 0; a < 16; a++) for (const d of [1.8, sp.radius - 0.5, sp.radius + 1]) hits(sp, (a / 16) * Math.PI * 2, d);
      // Đứng trước mặt trúng cả ba đòn; bước ngang thoát cú mổ nhưng chỉ một bên thoát cú quét.
      const L = 1.3, R = -1.3;
      expect([bite, sweep, back].map((s) => hits(s, 0, 4))).toEqual([true, true, true]);
      expect([hits(bite, L, 4), hits(bite, R, 4)]).toEqual([false, false]);
      expect([hits(sweep, L, 4), hits(sweep, R, 4)]).toEqual([true, false]);
      expect([hits(back, L, 4), hits(back, R, 4)]).toEqual([false, true]);
    } finally { await env.close(); }
  });

  it('đủ chiêu từng pha, thoát xác một lần, không ngắt được lúc thoát xác, bỏ chạy thì trận làm lại', async () => {
    const { env, world, p, boss, put, step } = await arena();
    try {
      const seen = [new Set<string>(), new Set<string>()];
      const watch = () => { const n = boss.pendingSpecial?.skill.name; if (n && n !== 'Thoát Xác') seen[boss.phase].add(n); };
      const stay = () => { put(p, boss.x, boss.z + 4); step(9, watch); };
      stay();
      expect([...seen[0]].sort()).toEqual(['Quét Đuôi', 'Vương Mổ']);
      put(p, boss.x, boss.z + 4);
      boss.hp = Math.floor(boss.maxHp * 0.45);
      let shifts = 0, was = false;
      step(0.1);
      expect(boss.pendingSpecial?.skill.name).toBe('Thoát Xác');
      for (let i = 0; i < 5; i++) world.combat.strike(p, boss, 0.01, 'physical');
      step(14, () => { watch(); const now = boss.pendingSpecial?.skill.name === 'Thoát Xác'; if (now && !was) shifts++; was = now; });
      expect(shifts).toBe(1);
      expect([...seen[1]].sort()).toEqual(['Quét Nghịch', 'Vương Mổ']);
      expect(boss.tuple()[5] & FLAG_STANCE).toBe(FLAG_STANCE);
      expect(boss.encounter(p, 0)?.label).toBe('Thoát xác');
      put(p, 0, 0);
      step(0.1);
      expect([boss.phase, boss.tuple()[5] & FLAG_STANCE, boss.pendingSpecial]).toEqual([0, 0, null]);
    } finally { await env.close(); }
  });

  it('rớt mạng giữa pha hai, vào lại vẫn thấy boss đã thoát xác', async () => {
    const { env, world, p, boss, put } = await arena();
    try {
      const b = await env.join('BanDao'), q = world.sessions.get(b.w.selfId)!;
      put(q, zone.x + 8, zone.z + 8);
      boss.hp = Math.floor(boss.maxHp * 0.4);
      const keep = setInterval(() => { p.hp = p.maxHp; if (!boss.threat.has(p.id)) boss.addThreat(p.id, 1); }, 20);
      const flagged = (m: { ms: readonly (readonly unknown[])[] }) => m.ms.some((t) => t[0] === boss.id && ((t[5] as number) & FLAG_STANCE) !== 0);
      await b.c.snap(flagged);
      b.c.close();
      await vi.waitFor(() => expect(world.sessions.has(q.id)).toBe(false), 5000);
      const again = await env.join('BanDao');
      put(world.sessions.get(again.w.selfId)!, zone.x + 8, zone.z + 8);
      await again.c.snap(flagged);
      expect(boss.phase).toBe(1);
      clearInterval(keep);
    } finally { await env.close(); }
  }, 20_000);

  it('đòn nào cũng có lời chỉ cách né; cây cối không mọc trong vết cháy', () => {
    for (const s of [...SERPENT_KING.moves.flat(), SERPENT_KING.shift]) expect(COUNTERS[s.name], s.name).toBeTruthy();
    expect(scorch(zone.x, zone.z)).toBe(1);
    for (const s of Object.values(computeVegetationSpots(hf)).flat()) expect(scorch(s.x, s.z)).toBe(0);
  });
});
