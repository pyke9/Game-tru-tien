import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { MONSTER_MODELS } from '../client/src/assets';
import { GltfMonster, registerPackArmor } from '../client/src/entities/gltfMonster';
import { PACK_ARMOR } from '../client/src/entities/modelLibrary';
import { PACKS, type Monster } from '../server/monsters';
import { getMonster, SPAWN_ZONES } from '../shared/data/monsters';
import { spawnState } from '../shared/movement';
import { FLAG_LEADER } from '../shared/protocol';
import { getHeightfield } from '../shared/terrain';
import { startTestServer } from './helpers';
import { loadGlb } from './helpers/glb';

// T3 và T7: bầy Nham Lang có một đầu đàn, luật đo trên máy chủ thật, hình đo trên file GLB thật.
const zone = SPAWN_ZONES.find((z) => z.id === 'nham_ai')!, rule = PACKS.nham_lang;
async function den() {
  const env = await startTestServer({ spawnMonsters: false });
  const world = env.server.world, mm = world.monsters;
  mm.spawnZones([zone]);
  const pack = [...mm.monsters.values()];
  const { w } = await env.join('SanSoi');
  const p = world.sessions.get(w.selfId)!;
  const put = (x: number, z: number) => void (p.state = spawnState(getHeightfield(), x, z));
  const step = (sec: number, each: () => void = () => {}) => { for (let i = 0; i < sec * 30; i++) { world.step(); p.hp = p.maxHp; each(); } };
  /** Đầu đàn giữa bãi, bốn con kia đứng cách đều; người chơi đứng ngoài tầm tự lao vào của chúng. */
  const line = (gap: number) => {
    const boss = pack.find((m) => m.leader)!, rest = pack.filter((m) => m !== boss);
    const at = (m: Monster, x: number, z: number) => { m.moveTo(x, z); m.home = { x, z }; m.wander = null; m.nextWanderTick = Infinity; };
    at(boss, zone.x, zone.z);
    rest.forEach((m, i) => at(m, zone.x + (i + 1) * gap, zone.z));
    put(zone.x - 13, zone.z);
    return { boss, rest };
  };
  const fighting = () => pack.filter((m) => m.state === 'chase');
  return { env, world, mm, pack, p, put, step, line, fighting };
}

describe('Bầy Nham Lang', () => {
  it('mỗi bãi có đúng một đầu đàn, chỉ số và vùng trúng y như con thường', async () => {
    const { env, pack } = await den();
    try {
      expect(pack.filter((m) => m.tuple()[5] & FLAG_LEADER)).toHaveLength(1);
      const boss = pack.find((m) => m.leader)!;
      const { env: e2, mm } = await den();
      const same = mm.spawnAt('nham_lang', boss.level, 0, 0)!;
      expect([boss.maxHp, boss.stats, boss.bodyRadius, boss.def]).toEqual([same.maxHp, same.stats, same.bodyRadius, same.def]);
      await e2.close();
    } finally { await env.close(); }
  });

  it('đánh đầu đàn thì đúng hai con gần nhất tới giúp, gọi một lần mỗi trận', async () => {
    const { env, world, p, step, line, fighting } = await den();
    try {
      const { boss, rest } = line(3);
      const emit = vi.spyOn(world.combat, 'emit');
      boss.addThreat(p.id, 50);
      step(0.2);
      expect(fighting()).toEqual([boss, rest[0], rest[1]].sort((a, b) => a.id - b.id));
      expect(rest.slice(0, 2).map((m) => m.helps)).toEqual([boss.id, boss.id]);
      // Một con giúp gục: đầu đàn không gọi thêm con thay thế.
      world.combat.strike(p, rest[0], 999, 'physical');
      rest[0].hp = 0;
      step(1);
      expect(rest.slice(2).every((m) => m.helps === null)).toBe(true);
      expect(emit.mock.calls.filter(([e]) => e.k === 'howl')).toHaveLength(1);
    } finally { await env.close(); }
  });

  it('đánh con thường, hoặc bầy đứng ngoài tầm gọi, thì không con nào tới giúp', async () => {
    const { env, p, step, line, fighting, put } = await den();
    try {
      const { rest } = line(4);
      put(zone.x + 16, zone.z + 12.5);
      rest[3].addThreat(p.id, 5);
      step(0.2);
      expect(fighting()).toEqual([rest[3]]);
    } finally { await env.close(); }
    const far = await den();
    try {
      const { boss } = far.line(rule.reach + 1);
      boss.addThreat(far.p.id, 5);
      far.step(0.2);
      expect(far.fighting()).toEqual([boss]);
    } finally { await far.env.close(); }
  });

  it('đầu đàn gục thì con giúp chưa bị đánh bỏ về; con đã bị đánh thì đánh tiếp', async () => {
    const { env, world, p, step, line } = await den();
    try {
      const { boss, rest: [a, b] } = line(3);
      boss.addThreat(p.id, 50);
      step(0.2);
      b.hp -= 5;
      while (boss.alive) world.combat.strike(p, boss, 999, 'physical');
      step(0.1);
      expect([a.state === 'chase', b.state]).toEqual([false, 'chase']);
      expect(a.helps).toBeNull();
    } finally { await env.close(); }
  });

  it('con hồi sinh thay đầu đàn nhận lại vai, gọi bầy được; lúc chưa có đầu đàn thì bầy rời nhau', async () => {
    const { env, world, mm, p, step, line, fighting, put } = await den();
    try {
      const { boss, rest } = line(3);
      while (boss.alive) world.combat.strike(p, boss, 999, 'physical');
      step(1);
      expect([...mm.monsters.values()].filter((m) => m.alive && m.leader)).toHaveLength(0);
      put(0, 0);
      step(zone.respawnSec + 1);
      const next = [...mm.monsters.values()].filter((m) => m.leader);
      expect(next).toHaveLength(1);
      expect([next[0].alive, next[0].id !== boss.id, mm.monsters.size]).toEqual([true, true, zone.count]);
      next[0].moveTo(zone.x, zone.z);
      put(zone.x - 13, zone.z);
      next[0].addThreat(p.id, 5);
      step(0.2);
      expect(rest.filter((m) => m.helps === next[0].id)).toHaveLength(rule.helpers);
      expect(fighting()).toHaveLength(rule.helpers);
    } finally { await env.close(); }
  });

  it('người chơi chạy khỏi bãi: con giúp không đuổi quá giới hạn, cả bầy về chỗ và đầy máu', async () => {
    const { env, world, p, put, step, line } = await den();
    try {
      const { boss, rest: [a, b] } = line(3);
      boss.addThreat(p.id, 50);
      step(0.2);
      let far = 0, x = zone.x - 13;
      step(12, () => {
        x += 6 / 30;
        put(Math.min(zone.x + 90, x), zone.z + 20);
        for (const m of [a, b]) far = Math.max(far, Math.hypot(m.x - m.home.x, m.z - m.home.z));
      });
      expect(far).toBeGreaterThan(5);
      expect(far).toBeLessThan(rule.leash + 8.5); // cú húc đang báo dở được đi hết đường
      put(0, 0);
      step(14);
      for (const m of [boss, a, b]) expect([m.state, m.hp, m.helps, m.rallied]).toEqual(['idle', m.maxHp, null, false]);
      expect(world.monsters.monsters.size).toBe(zone.count);
    } finally { await env.close(); }
  }, 15_000);
});

describe('Hình đầu đàn', () => {
  beforeAll(() => {
    const ctx = new Proxy({}, { get: () => () => ({ addColorStop() {} }), set: () => true });
    vi.stubGlobal('document', { createElement: () => ({ width: 0, height: 0, getContext: () => ctx }) });
  });
  afterAll(() => vi.unstubAllGlobals());

  it('sừng và gai gắn đủ năm khớp, bám thân khi chạy, làm bóng dáng cao hơn con thường; giáp về muộn vẫn đeo', async () => {
    const make = async () => new GltfMonster(getMonster('nham_lang')!, MONSTER_MODELS.nham_lang, await loadGlb('nham_lang'));
    const plain = await make(), chief = await make();
    const worn = () => { const out: THREE.Mesh[] = []; chief.root.traverse((o) => void (o.name.startsWith('Giap_') && out.push(o as THREE.Mesh))); return out; };
    chief.setLeader(true);
    chief.update(1 / 60, 5, false);
    expect(worn()).toHaveLength(0);
    registerPackArmor('nham_lang', (await loadGlb(PACK_ARMOR.nham_lang.match(/(\w+)\.glb/)![1])).scene);
    for (let i = 0; i < 40; i++) for (const m of [plain, chief]) m.update(1 / 60, 5, false);
    expect(worn().map((o) => o.parent!.name).sort()).toEqual(['Chest', 'Head', 'Hips', 'Neck1', 'Spine']);
    chief.root.updateWorldMatrix(true, true);
    const top = new THREE.Box3();
    for (const o of worn()) {
      const box = new THREE.Box3().setFromObject(o), bone = o.parent!.getWorldPosition(new THREE.Vector3());
      expect(box.distanceToPoint(bone), o.name).toBeLessThan(0.45);
      top.union(box);
    }
    expect(top.max.y).toBeGreaterThan(plain.height * 1.12);
    expect(top.max.y).toBeLessThan(plain.height * 1.6);
    expect(chief.height).toBe(plain.height);
    plain.dispose();
    chief.dispose();
  });
});
