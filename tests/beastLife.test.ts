import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { MONSTER_MODELS } from '../client/src/assets';
import { GltfMonster } from '../client/src/entities/gltfMonster';
import { getMonster, SPAWN_ZONES } from '../shared/data/monsters';
import { spawnState } from '../shared/movement';
import { FLAG_COMBAT, FLAG_FORAGE, FLAG_REST } from '../shared/protocol';
import { getHeightfield } from '../shared/terrain';
import { startTestServer } from './helpers';
import { loadGlb } from './helpers/glb';
import { feetOf } from './helpers/motion';

// T2: Dã Trư đi quanh bãi, ủi đất, nằm nghỉ; động tới là vào trận ngay.
const zone = SPAWN_ZONES.find((z) => z.id === 'rung_truc_dong')!;
async function herd() {
  const env = await startTestServer({ spawnMonsters: false });
  const world = env.server.world;
  world.monsters.spawnZones([zone]);
  const pack = [...world.monsters.monsters.values()];
  const { w } = await env.join('ChanTru');
  const p = world.sessions.get(w.selfId)!;
  const put = (x: number, z: number) => void (p.state = spawnState(getHeightfield(), x, z));
  const step = (sec: number, each: () => void = () => {}) => { for (let i = 0; i < sec * 30; i++) { world.step(); p.hp = p.maxHp; each(); } };
  return { env, world, pack, p, put, step };
}

describe('Dã Trư: nếp sinh hoạt', () => {
  it('có đủ đi, ủi đất, nằm nghỉ, đứng; lúc bận thì không trượt chỗ; không con nào ra khỏi bãi', async () => {
    const { env, pack, put, step } = await herd();
    try {
      put(0, 0);
      const seen = new Set<string>();
      const last = new Map(pack.map((m) => [m.id, { x: m.x, z: m.z, busy: false }]));
      step(180, () => {
        for (const m of pack) {
          const was = last.get(m.id)!, moved = Math.hypot(m.x - was.x, m.z - was.z);
          if (m.habit && was.busy) expect(moved).toBe(0);
          seen.add(m.habit?.kind ?? (m.moving ? 'walk' : 'stand'));
          // Va vào thân tre thì bị đẩy lệch chút ít.
          expect(Math.hypot(m.x - zone.x, m.z - zone.z)).toBeLessThan(zone.radius + 1);
          last.set(m.id, { x: m.x, z: m.z, busy: !!m.habit });
        }
      });
      expect([...seen].sort()).toEqual(['forage', 'rest', 'stand', 'walk']);
    } finally { await env.close(); }
  }, 20_000);

  it.each(['forage', 'rest', 'walk'] as const)('đang %s mà bị đánh thì vào trận ngay tick sau, báo đòn vẫn đủ thời gian; bỏ đi thì nó về bãi', async (doing) => {
    const { env, world, pack, p, put, step } = await herd();
    try {
      const m = pack[0];
      put(m.x + 2, m.z);
      m.habit = doing === 'walk' ? null : { kind: doing, until: world.tick + 9000 };
      m.wander = doing === 'walk' ? { x: m.x - 5, z: m.z } : null;
      if (doing === 'rest') m.habit!.until = world.tick + 9000;
      expect(m.tuple()[5] & (FLAG_REST | FLAG_FORAGE)).toBe({ forage: FLAG_FORAGE, rest: FLAG_REST, walk: 0 }[doing]);
      m.addThreat(p.id, 10);
      step(1 / 30);
      expect(m.habit).toBeNull();
      step(1 / 30);
      expect(m.state).toBe('chase');
      expect(m.tuple()[5] & (FLAG_REST | FLAG_FORAGE | FLAG_COMBAT)).toBe(FLAG_COMBAT);
      let cast = 0;
      step(2, () => { cast = Math.max(cast, m.pendingSpecial ? m.pendingSpecial.atTick - world.tick : 0); });
      expect(cast / 30, 'báo trước cú húc').toBeGreaterThan(1.1);
      put(0, 0);
      step(14);
      expect(m.state).toBe('idle');
      expect(m.hp).toBe(m.maxHp);
      expect(Math.hypot(m.x - zone.x, m.z - zone.z)).toBeLessThan(zone.radius + 1);
    } finally { await env.close(); }
  });

  it('có người tới sát thì con đang nằm đứng dậy, nhưng không tự đánh', async () => {
    const { env, world, pack, put, step } = await herd();
    try {
      const m = pack[0];
      m.habit = { kind: 'rest', until: world.tick + 9000 };
      put(m.x + 8, m.z);
      step(1);
      expect(m.habit?.kind).toBe('rest');
      put(m.x + 2, m.z);
      step(0.1);
      expect([m.habit, m.state]).toEqual([null, 'idle']);
    } finally { await env.close(); }
  });
});

describe('Dã Trư: động tác lúc rảnh', () => {
  beforeAll(() => {
    const ctx = new Proxy({}, { get: () => () => ({ addColorStop() {} }), set: () => true });
    vi.stubGlobal('document', { createElement: () => ({ width: 0, height: 0, getContext: () => ctx }) });
  });
  afterAll(() => vi.unstubAllGlobals());

  it.each([30, 60])('ủi đất, nằm, bật dậy vào thế húc ở %i FPS: đúng clip, đầu và chân không chọc đất', async (fps) => {
    const m = new GltfMonster(getMonster('da_tru')!, MONSTER_MODELS.da_tru, await loadGlb('da_tru'));
    const clip = () => (m as unknown as { current: THREE.AnimationAction }).current.getClip().name;
    const at = (n: string) => m.root.getObjectByName(n)!.getWorldPosition(new THREE.Vector3());
    const feet = feetOf(m.root);
    const play = (sec: number, speed = 0, each = () => {}) => { for (let i = 0; i < sec * fps; i++) { m.update(1 / fps, speed, false); m.root.updateWorldMatrix(true, true); each(); } };
    play(1);
    const [stand, head, floor] = [at('Hips').y, at('Head').y, Math.min(...feet.map((f) => f.getWorldPosition(new THREE.Vector3()).y))];
    const dig = () => { for (const f of feet) expect(f.getWorldPosition(new THREE.Vector3()).y).toBeGreaterThan(floor - 0.08); expect(at('Jaw').y).toBeGreaterThan(0.12); };
    m.setHabit('forage');
    let low = 9;
    play(6, 0, () => { dig(); low = Math.min(low, at('Head').y); });
    expect(clip()).toBe('Forage');
    expect(head - low).toBeGreaterThan(0.12);
    m.setHabit('rest');
    play(2, 0, dig);
    expect(clip()).toBe('Rest');
    expect(stand - at('Hips').y, 'nằm hẳn xuống').toBeGreaterThan(0.2);
    m.setHabit(null);
    m.charge(1.2);
    let jump = 0, was = at('Hips').y;
    play(0.5, 0, () => { const y = at('Hips').y; jump = Math.max(jump, Math.abs(y - was) * fps); was = y; });
    expect(clip()).toBe('Charge');
    expect(Math.abs(at('Hips').y - stand), 'đứng hẳn dậy').toBeLessThan(0.05);
    expect(jump, 'chống dậy chứ không nhảy khung').toBeLessThan(2.5);
    m.dispose();
  });
});
