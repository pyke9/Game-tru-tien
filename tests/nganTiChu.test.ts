import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { MONSTER_MODELS } from '../client/src/assets';
import { GltfMonster } from '../client/src/entities/gltfMonster';
import { SpiderLegs } from '../client/src/entities/spiderLegs';
import { MONSTER_FX } from '../client/src/fx/skillFx/defs/monsters';
import { getMonster, SPAWN_ZONES } from '../shared/data/monsters';
import { QUESTS } from '../shared/data/quests';
import { COUNTERS } from '../shared/field';
import { spawnState } from '../shared/movement';
import { inTelegraph, PLAYER_BODY } from '../shared/telegraph';
import { getHeightfield } from '../shared/terrain';
import { nearestTrailPoint } from '../shared/world/trails';
import { startTestServer } from './helpers';
import { loadGlb } from './helpers/glb';

// N9: Ngân Ti Chu. Chân đo trên file GLB và địa hình thật, luật đo trên máy chủ thật.
beforeAll(() => {
  const ctx = new Proxy({}, { get: () => () => ({ addColorStop() {} }), set: () => true });
  vi.stubGlobal('document', { createElement: () => ({ width: 0, height: 0, getContext: () => ctx }) });
});
afterAll(() => vi.unstubAllGlobals());

const def = getMonster('ngan_ti_chu')!, K = def.scale, hf = getHeightfield();
const zone = SPAWN_ZONES.find((z) => z.monsterId === 'ngan_ti_chu')!;
const TIPS = [1, 2, 3, 4].flatMap((i) => [`LeftL${i}_End`, `RightL${i}_End`]);
const over = (p: THREE.Vector3) => p.y - hf.heightAt(p.x, p.z);

async function spider(x = zone.x, z = zone.z) {
  const m = new GltfMonster(def, MONSTER_MODELS.ngan_ti_chu, await loadGlb('ngan_ti_chu'));
  const seat = new THREE.Group();
  seat.add(m.root);
  const place = (px: number, pz: number, yaw = seat.rotation.y) => { seat.position.set(px, hf.heightAt(px, pz), pz); seat.rotation.y = yaw; };
  place(x, z);
  const world = (n: string) => m.root.getObjectByName(n)!.getWorldPosition(new THREE.Vector3());
  const step = (dt: number, speed = 0, dead = false) => { m.update(dt, speed, dead); seat.updateMatrixWorld(true); return TIPS.map(world); };
  return { m, seat, place, world, step };
}

describe('Ngân Ti Chu: tám chân', () => {
  it('đứng nghỉ trên dốc: mũi chân chạm đất, thân nghiêng theo dốc, chân không trượt', async () => {
    const s = await spider();
    for (const yaw of [0, 1.6, 3.1, 4.7]) {
      s.place(zone.x, zone.z, yaw);
      for (let i = 0; i < 90; i++) s.step(1 / 60);
      const a = s.step(1 / 60);
      // Clip nghỉ của file gốc nhấc riêng chân trái trước (LeftL1) dò đường; bảy chân còn lại phải chạm đất.
      for (const p of a.slice(1)) expect(Math.abs(over(p))).toBeLessThan(0.02);
      for (const p of a) expect(over(p)).toBeGreaterThan(-0.02);
      // Bụng không chạm đất phía dốc cao.
      expect(over(s.world('Abdomen_End'))).toBeGreaterThan(0.25);
      const dir = s.world('Head').sub(s.world('Abdomen1')), ground = hf.heightAt(s.world('Head').x, s.world('Head').z) - hf.heightAt(s.world('Abdomen1').x, s.world('Abdomen1').z);
      expect(Math.abs(dir.y - ground)).toBeLessThan(0.16);
      for (let i = 0; i < 60; i++) s.step(1 / 60).slice(1).forEach((p, n) => expect(Math.hypot(p.x - a[n + 1].x, p.z - a[n + 1].z)).toBeLessThan(0.02));
    }
  });

  it.each([30, 60])('đi và chạy lên dốc ở %i FPS: bước so le, chân chạm đất đứng yên, không lún', async (fps) => {
    for (const speed of [1.1, def.moveSpeed]) {
      const s = await spider(), yaw = 0.6;
      let old: THREE.Vector3[] | null = null, slip = 0, sink = 0, least = 8;
      const down = TIPS.map(() => 0);
      const frames = Math.round((8 / speed) * fps);
      for (let i = 0; i < frames; i++) {
        const d = (i / fps) * speed - 4;
        s.place(zone.x + Math.sin(yaw) * d, zone.z + Math.cos(yaw) * d, yaw);
        const p = s.step(1 / fps, speed);
        if (i > fps * 0.4) {
          const low = p.map((q) => over(q) < 0.019 * K);
          least = Math.min(least, low.filter(Boolean).length);
          p.forEach((q, n) => {
            sink = Math.max(sink, -over(q));
            // Hai khung liền cùng chạm đất thì mũi chân phải đứng nguyên chỗ.
            if (low[n] && old && down[n] > 0) slip = Math.max(slip, Math.hypot(q.x - old[n].x, q.z - old[n].z) * fps / speed);
            down[n] = low[n] ? down[n] + 1 : 0;
          });
        }
        old = p;
      }
      expect(sink, `lún ở ${speed} m/s`).toBeLessThan(0.05);
      expect(slip, `trượt ở ${speed} m/s`).toBeLessThan(0.75);
      expect(least, 'luôn còn chân chống').toBeGreaterThanOrEqual(2);
    }
  });

  it('xoay tại chỗ thì nhấc chân đặt lại theo hai nhóm so le, không lê chân', async () => {
    const s = await spider();
    for (let i = 0; i < 60; i++) s.step(1 / 60);
    const legs = (s.m as unknown as { spider: SpiderLegs }).spider.legs;
    let steps = 0, both = 0;
    for (let i = 0; i < 90; i++) {
      s.place(zone.x, zone.z, (i / 90) * 2.4);
      s.step(1 / 60);
      const up = [0, 1].map((g) => legs.some((l) => l.group === g && l.step < 1));
      if (up[0] && up[1]) both++;
      if (up[0] || up[1]) steps++;
    }
    expect(steps).toBeGreaterThan(20);
    expect(both).toBe(0);
    for (let i = 0; i < 60; i++) s.step(1 / 60);
    for (const l of legs) expect(l.off.length()).toBeLessThan(0.3 * K);
  });

  it('dịch chuyển tức thời không kéo giãn chân; gục thì co chân và nằm trên đất', async () => {
    const s = await spider();
    for (let i = 0; i < 30; i++) s.step(1 / 60);
    s.place(zone.x + 9, zone.z - 6);
    for (const p of s.step(1 / 60)) expect(Math.abs(over(p))).toBeLessThan(0.08);
    for (let i = 0; i < 260; i++) s.step(1 / 60, 0, true);
    expect(over(s.world('Hips'))).toBeLessThan(0.75);
    expect(over(s.world('Hips'))).toBeGreaterThan(0);
    // Sống lại là đứng dậy bình thường.
    for (let i = 0; i < 60; i++) s.step(1 / 60);
    for (const p of s.step(1 / 60)) expect(Math.abs(over(p))).toBeLessThan(0.05);
  });

  it.each([30, 60])('nhả tơ: bụng dựng quá đầu lúc trúng, chân trụ vẫn bám đất ở %i FPS', async (fps) => {
    const s = await spider(), sp = def.special!;
    for (let i = 0; i < fps; i++) s.step(1 / fps);
    const rest = over(s.world('Abdomen_End'));
    s.m.charge(sp.windup!, sp.pose);
    for (let i = 0; i < Math.round(sp.windup! * fps); i++) s.step(1 / fps);
    expect(over(s.world('Abdomen_End'))).toBeGreaterThan(rest + 0.8);
    s.m.playAttack();
    const p = s.step(1 / fps);
    for (const q of p.slice(0, 6)) expect(Math.abs(over(q))).toBeLessThan(0.06);
    for (let i = 0; i < 1.6 * fps; i++) s.step(1 / fps);
    expect(over(s.world('Abdomen_End'))).toBeLessThan(rest + 0.2);
  });
});

describe('Ngân Ti Chu: luật trên máy chủ', () => {
  it('tơ trúng đúng vệt đã vẽ, bước ngang là thoát, và chỉ gây một lần sát thương', async () => {
    const env = await startTestServer({ spawnMonsters: false }), world = env.server.world;
    try {
      const { w } = await env.join('ThoTo'), p = world.sessions.get(w.selfId)!;
      const m = world.monsters.spawnAt('ngan_ti_chu', 9, zone.x, zone.z)!, sp = def.special!;
      m.addThreat(p.id, 1);
      const strike = vi.spyOn(world.combat, 'strike').mockReturnValue(1), sent = vi.spyOn(world.combat, 'emit');
      const hits = (angle: number, dist: number) => {
        m.face({ x: zone.x, y: 0, z: zone.z + 5 });
        p.state = spawnState(hf, zone.x + Math.sin(angle) * dist, zone.z + Math.cos(angle) * dist);
        sent.mockClear();
        strike.mockClear();
        world.combat.monsterSpecial(m, sp);
        const ev = sent.mock.calls.map(([e]) => e).find((e) => e.k === 'tg')! as Extract<Parameters<typeof world.combat.emit>[0], { k: 'tg' }>;
        world.combat.resolveMonsterSpecial(m);
        expect(ev.p).toBe('Web');
        const drawn = inTelegraph({ shape: ev.sh, r: ev.r, angle: ev.a, width: ev.w }, ev.x, ev.z, ev.yaw, p.state.x, p.state.z, PLAYER_BODY);
        expect(strike.mock.calls.length).toBe(drawn ? 1 : 0);
        return drawn;
      };
      for (let a = 0; a < 24; a++) for (const d of [1.5, 4, sp.radius - 0.4, sp.radius + 1.2]) hits((a / 24) * Math.PI * 2, d);
      expect(hits(0, 6)).toBe(true);
      expect([hits(0.32, 5), hits(-0.32, 5)]).toEqual([false, false]);
    } finally { await env.close(); }
  });

  it('bãi thử không vướng nhiệm vụ, nằm trên dốc, có lời chỉ cách né; tơ vẽ đúng cỡ vùng trúng', () => {
    expect(JSON.stringify(QUESTS)).not.toContain('ngan_ti');
    const slope = [0, 1, 2, 3, 4, 5, 6, 7].map((i) => Math.abs(hf.heightAt(zone.x + Math.sin(i) * 6, zone.z + Math.cos(i) * 6) - hf.heightAt(zone.x, zone.z)) / 6);
    expect(Math.max(...slope)).toBeGreaterThan(0.2);
    expect(Math.max(...slope)).toBeLessThan(0.5);
    expect(nearestTrailPoint(zone.x, zone.z).d, 'quái hung hăng không chặn đường mòn').toBeGreaterThan(zone.radius + def.aggroRange + 8);
    expect(COUNTERS[def.special!.name]).toBeTruthy();
    const silk = MONSTER_FX.find((f) => f.id === 'mon:ngan_ti_chu:special')!.phases.release!.layers[0];
    expect([silk.params!.length, silk.params!.width]).toEqual([def.special!.radius, def.special!.width]);
  });
});
