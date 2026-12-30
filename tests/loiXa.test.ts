import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { MONSTER_MODELS } from '../client/src/assets';
import { GltfMonster } from '../client/src/entities/gltfMonster';
import { MonsterModel } from '../client/src/entities/monsterModel';
import { base, last, radius } from '../client/src/entities/serpentTail';
import { COUNTERS } from '../shared/field';
import { getMonster, MONSTERS, SPAWN_ZONES } from '../shared/data/monsters';
import { QUESTS } from '../shared/data/quests';
import { spawnState } from '../shared/movement';
import { PLAYER_BODY } from '../shared/telegraph';
import { getHeightfield } from '../shared/terrain';
import { startTestServer } from './helpers';
import { loadGlb } from './helpers/glb';

// N6: Lôi Xà. Hình đo trên file GLB và địa hình thật, luật đo trên máy chủ thật.
beforeAll(() => {
  const ctx = new Proxy({}, { get: () => () => ({ addColorStop() {} }), set: () => true });
  vi.stubGlobal('document', { createElement: () => ({ width: 0, height: 0, getContext: () => ctx }) });
});
afterAll(() => vi.unstubAllGlobals());

const def = getMonster('loi_xa')!;
const zone = SPAWN_ZONES.find((z) => z.monsterId === 'loi_xa')!;
const hf = getHeightfield();
const K = def.scale;
const at = (o: THREE.Object3D) => o.getWorldPosition(new THREE.Vector3());

async function snake() {
  const m = new GltfMonster(def, MONSTER_MODELS.loi_xa, await loadGlb('loi_xa'));
  const seat = new THREE.Group();
  seat.add(m.root);
  const bones = Array.from({ length: last + 1 }, (_, i) => m.root.getObjectByName(i === 0 ? 'Head' : i === last ? 'Tail' : `Ring_${i}`)!);
  const put = (x: number, z: number, yaw: number) => { seat.position.set(x, hf.heightAt(x, z), z); seat.rotation.y = yaw; };
  const step = (dt: number, speed = 0, dead = false) => { m.update(dt, speed, dead); seat.updateMatrixWorld(true); return bones.map(at); };
  return { m, put, step, tip: () => m.root.getObjectByName('Head')!.localToWorld(new THREE.Vector3(0, 0.016, 0.22)) };
}

describe('Lôi Xà: thân bám đất', () => {
  it.each([30, 60])('trườn thẳng, cua gấp rồi quay về ở %i FPS: không chìm, không trượt, không đứt khúc, không xuyên mình', async (fps) => {
    const s = await snake();
    // Đi 9 m, rẽ vuông góc 6 m, rồi quay đầu đi ngược lại đường cũ như lúc bỏ đuổi.
    const legs: [number, number][] = [[0, 9], [Math.PI / 2, 6], [-Math.PI / 2, 6], [Math.PI, 7]];
    const dt = 1 / fps, seen: THREE.Vector3[][] = [];
    let [x, z, yaw, sink, slide, gap, cross] = [zone.x, zone.z, 0, 0, 0, 0, 0];
    s.put(x, z, yaw);
    s.step(dt);
    for (const [k, [to, len]] of legs.entries()) for (let d = 0; d < len; d += def.moveSpeed * dt) {
      yaw += Math.atan2(Math.sin(to - yaw), Math.cos(to - yaw)) * (1 - Math.exp(-14 * dt));
      x += Math.sin(to) * def.moveSpeed * dt;
      z += Math.cos(to) * def.moveSpeed * dt;
      s.put(x, z, yaw);
      const p = s.step(dt, def.moveSpeed);
      for (let i = base; i <= last; i++) {
        sink = Math.max(sink, hf.heightAt(p[i].x, p[i].z) + radius(i) * K - p[i].y);
        gap = Math.max(gap, Math.abs(Math.hypot(p[i].x - p[i - 1].x, p[i].z - p[i - 1].z) / (0.108 * K) - 1) * (i > base ? 1 : 0));
        for (let j = i + 5; j <= last; j++) if (p[i].distanceTo(p[j]) < (radius(i) + radius(j)) * K * 0.7) cross++;
      }
      // Trườn thẳng đã ổn định: mỗi đốt phải nằm trên vết mà đốt trước đã qua.
      if (k === 0 && d > 6) for (let i = base + 10; i <= last - 2; i++) slide = Math.max(slide, Math.min(...seen.slice(-8).flatMap((f) => f.slice(base, i).map((q, n, a) => (n ? segment(p[i], a[n - 1], q) : 1)))));
      seen.push(p);
    }
    console.log({ fps, sink, slide, gap, cross });
    expect(sink).toBeLessThan(0.02);
    expect(slide).toBeLessThan(0.05);
    expect(gap).toBeLessThan(0.02);
    expect(cross).toBe(0);
  });

  it('đứng yên thì thân không trôi; mổ xong về đúng chỗ cũ', async () => {
    const s = await snake();
    s.put(zone.x, zone.z, 0.4);
    let a = s.step(1 / 60);
    for (let i = 0; i < 60; i++) a = s.step(1 / 60);
    for (let i = 0; i < 60; i++) {
      // Tám đốt chót được phép ve vẩy, phần thân còn lại phải nằm im.
      const p = s.step(1 / 60);
      expect(Math.max(...p.slice(base + 1, last - 7).map((q, n) => q.distanceTo(a[n + base + 1])))).toBeLessThan(0.02);
      for (let j = last - 7; j <= last; j++) expect(p[j].y).toBeGreaterThan(hf.heightAt(p[j].x, p[j].z));
    }
    s.m.charge(def.special!.windup!, 'Slam');
    for (let i = 0; i < 160; i++) s.step(1 / 60);
    const b = s.step(1 / 60);
    for (let i = base + 1; i <= last; i++) expect(a[i].distanceTo(b[i]), `đốt ${i}`).toBeLessThan(i > last - 8 ? 0.4 : 0.12);
  });

  it.each([30, 60])('Lôi Mổ ngửa cổ khi báo, vươn hết tầm vùng đỏ đúng lúc nổ ở %i FPS', async (fps) => {
    const s = await snake();
    s.put(zone.x, zone.z, 0);
    for (let i = 0; i < fps / 2; i++) s.step(1 / fps);
    const reach = () => s.tip().z - zone.z;
    const rest = reach(), wind = def.special!.windup!;
    s.m.charge(wind, 'Slam');
    for (let i = 1; i <= Math.round(wind * 0.7 * fps); i++) s.step(1 / fps);
    expect(reach()).toBeLessThan(rest - 0.1);
    s.m.flashHit();
    for (let t = wind * 0.7; t < wind - 1e-6; t += 1 / fps) s.step(1 / fps);
    s.m.playAttack();
    s.step(1 / fps);
    const r = def.special!.radius;
    expect(reach()).toBeGreaterThan(r - 0.35);
    expect(reach()).toBeLessThan(r + PLAYER_BODY);
  });

  it('gục rồi sống lại không lỗi, không ra số lạ', async () => {
    const s = await snake();
    s.put(zone.x, zone.z, 0);
    for (let i = 0; i < 90; i++) s.step(1 / 60, 0, true);
    expect(s.step(1 / 60, 0, true)[0].y - hf.heightAt(zone.x, zone.z)).toBeLessThan(0.45);
    s.put(zone.x + 30, zone.z, 2);
    for (const p of s.step(1 / 60)) expect(Number.isFinite(p.x + p.y + p.z)).toBe(true);
    expect(s.step(1 / 60)[last].distanceTo(new THREE.Vector3(zone.x + 30, hf.heightAt(zone.x + 30, zone.z), zone.z))).toBeLessThan(5);
  });
});

function segment(p: THREE.Vector3, a: THREE.Vector3, b: THREE.Vector3): number {
  const [dx, dz] = [b.x - a.x, b.z - a.z];
  const u = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.z - a.z) * dz) / (dx * dx + dz * dz || 1)));
  return Math.hypot(a.x + dx * u - p.x, a.z + dz * u - p.z);
}

it('thiếu file GLB thì loài nào cũng dựng được hình tạm, chạy đủ đứng, đi, đánh, gục', () => {
  for (const d of MONSTERS) {
    const m = new MonsterModel(d);
    for (const [speed, dead] of [[0, false], [5, false], [0, true]] as const) {
      m.playAttack();
      for (let i = 0; i < 20; i++) m.update(1 / 30, speed, dead, i / 30);
    }
    expect(m.height, d.id).toBeGreaterThan(0.5);
    m.dispose();
  }
});

describe('Lôi Xà: luật trên máy chủ', () => {
  it('không nhiệm vụ nào đếm Lôi Xà; đòn báo trước có lời chỉ cách tránh', () => {
    expect(JSON.stringify(QUESTS)).not.toContain('loi_xa');
    expect(COUNTERS[def.special!.name]).toBeTruthy();
  });

  it('đuổi, bỏ đuổi về chỗ hồi đầy máu, chết thưởng một lần, hồi sinh; người vào lại vẫn thấy đúng', async () => {
    const env = await startTestServer({ spawnMonsters: true });
    try {
      const world = env.server.world;
      const a = await env.join('ThoRan'), b = await env.join('BanRan');
      const p = world.sessions.get(a.w.selfId)!, q = world.sessions.get(b.w.selfId)!;
      const put = (who: typeof p, x: number, z: number) => { who.state = spawnState(hf, x, z); };
      const all = [...world.monsters.monsters.values()].filter((m) => m.def.id === 'loi_xa');
      expect(all).toHaveLength(zone.count);
      const m = all[0], home = { ...m.home };
      put(p, m.x, m.z + 6);
      put(q, m.x + 14, m.z);
      const step = (sec: number, each: () => void = () => {}) => { for (let i = 0; i < sec * 30; i++) { p.hp = p.maxHp; q.hp = q.maxHp; world.step(); each(); } };
      m.addThreat(p.id, 5);
      let told = false;
      step(6, () => { told ||= m.pendingSpecial?.skill.name === 'Lôi Mổ'; });
      expect([m.state, told]).toEqual(['chase', true]);
      expect(Math.hypot(m.x - p.state.x, m.z - p.state.z)).toBeLessThan(def.special!.radius);
      m.hp = Math.floor(m.maxHp / 2);
      put(p, 0, 0);
      put(q, 4, 0);
      step(20);
      expect(m.hp).toBe(m.maxHp);
      expect(Math.hypot(m.x - home.x, m.z - home.z)).toBeLessThan(zone.radius * 2);
      // Hai máy cùng thấy nó chết; phần thưởng chỉ trả một lần dù bị đánh thêm.
      put(p, m.x, m.z + 3);
      put(q, m.x + 5, m.z);
      const dies = (id: number) => (s: { ms: readonly (readonly unknown[])[] }) => s.ms.some((t) => t[0] === id);
      await b.c.snap(dies(m.id));
      const loot = vi.spyOn(world.items, 'dropLoot');
      const purse = () => [p.record.gold, p.record.exp + p.level * 1e9];
      const before = purse();
      m.addThreat(p.id, 5);
      m.hp = 1;
      for (let i = 0; i < 40 && m.alive; i++) world.combat.strike(p, m, 5, 'physical');
      expect(m.alive).toBe(false);
      const after = purse();
      expect(after[1]).toBeGreaterThan(before[1]);
      for (let i = 0; i < 5; i++) world.combat.strike(p, m, 5, 'physical');
      expect(purse()).toEqual(after);
      expect(loot.mock.calls.filter((c) => c[0] === 'loi_xa')).toHaveLength(1);
      // Một máy rớt mạng rồi vào lại trong lúc xác còn nằm.
      b.c.close();
      await vi.waitFor(() => expect(world.sessions.has(q.id)).toBe(false), 5000);
      put(p, 0, 0);
      const again = await env.join('BanRan');
      const r = world.sessions.get(again.w.selfId)!;
      put(r, home.x + 24, home.z);
      for (let i = 0; i < zone.respawnSec * 30 + 60; i++) { r.hp = r.maxHp; world.step(); }
      // Con mới thay xác cũ: bãi vẫn đủ số, đầy máu, nằm trong vùng.
      const now = [...world.monsters.monsters.values()].filter((l) => l.def.id === 'loi_xa');
      expect(now).toHaveLength(zone.count);
      const born = now.find((l) => !all.includes(l))!;
      expect([born.alive, born.hp, now.includes(m)]).toEqual([true, born.maxHp, false]);
      expect(Math.hypot(born.home.x - zone.x, born.home.z - zone.z)).toBeLessThanOrEqual(zone.radius + 0.01);
      put(r, born.x + 13, born.z);
      const s = await again.c.snap((t) => t.ms.some((u) => u[0] === born.id));
      expect(new Set(s.ms.map((t) => t[0])).size, 'không có bản sao').toBe(s.ms.length);
    } finally { await env.close(); }
  }, 40_000);
});
