import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { MONSTER_MODELS } from '../client/src/assets';
import { GltfMonster } from '../client/src/entities/gltfMonster';
import { COUNTERS } from '../shared/field';
import { getMonster, type MonsterSpecial } from '../shared/data/monsters';
import { ROCK_KING } from '../shared/data/rockKing';
import { spawnState } from '../shared/movement';
import { FLAG_STANCE } from '../shared/protocol';
import { inTelegraph, PLAYER_BODY } from '../shared/telegraph';
import { getHeightfield } from '../shared/terrain';
import { startTestServer } from './helpers';
import { loadGlb } from './helpers/glb';
import { feetOf } from './helpers/motion';

// K3 và K4: Nham Lang và Nham Giác Vương. Hình đo trên file GLB thật, luật đo trên máy chủ thật.
beforeAll(() => {
  const ctx = new Proxy({}, { get: () => () => ({ addColorStop() {} }), set: () => true });
  vi.stubGlobal('document', { createElement: () => ({ width: 0, height: 0, getContext: () => ctx }) });
});
afterAll(() => vi.unstubAllGlobals());

const make = async (id: string) => new GltfMonster(getMonster(id)!, MONSTER_MODELS[id], await loadGlb(id));
const clipOf = (m: GltfMonster) => (m as unknown as { current: THREE.AnimationAction }).current.getClip().name;
const where = (o: THREE.Object3D) => o.getWorldPosition(new THREE.Vector3());
/** Chạy `sec` giây, gọi `each` sau từng khung. */
function play(m: GltfMonster, fps: number, sec: number, speed = 0, each: (t: number) => void = () => {}, dead = false): void {
  for (let i = 1; i <= Math.round(sec * fps); i++) {
    m.update(1 / fps, speed, dead);
    m.root.updateWorldMatrix(true, true);
    each(i / fps);
  }
}
const shown = (m: GltfMonster, material: string) => {
  let on = false;
  m.root.traverse((o) => void (o instanceof THREE.Mesh && !Array.isArray(o.material) && o.material.name === material && o.visible && (on = true)));
  return on;
};

describe('Nham Lang: động tác', () => {
  it.each([30, 60])('đứng, chạy, húc, trúng đòn, gục ở %i FPS: đúng clip, chân không chọc đất', async (fps) => {
    const m = await make('nham_lang');
    const feet = feetOf(m.root);
    play(m, fps, 0.5);
    expect(clipOf(m)).toBe('Idle');
    const floor = Math.min(...feet.map((f) => where(f).y));
    const deep = (max: number) => () => { for (const f of feet) expect(where(f).y, f.name).toBeGreaterThan(floor - max); };
    const solid = deep(0.09);
    play(m, fps, 1, 5.6, solid);
    expect(clipOf(m)).toBe('Run');
    play(m, fps, 0.4);
    m.flashHit();
    play(m, fps, 0.1, 0, solid);
    expect(clipOf(m)).toBe('Hit');
    play(m, fps, 0.6, 0, solid);
    expect(clipOf(m)).toBe('Idle');
    // Báo đòn đủ thời gian của chiêu, rồi lao đi và thu đòn.
    m.charge(1.1);
    play(m, fps, 0.9, 0, solid);
    expect(clipOf(m)).toBe('Charge');
    m.flashHit();
    play(m, fps, 0.1);
    expect(clipOf(m), 'trúng đòn không làm mất dấu hiệu báo đòn').toBe('Charge');
    m.dash();
    play(m, fps, 0.35, 18, deep(0.13)); // bốn khung trộn từ thế rùn thấp sang chạy
    expect(clipOf(m)).toBe('Run');
    play(m, fps, 0.1);
    expect(clipOf(m)).toBe('Attack');
    play(m, fps, 0.8);
    expect(clipOf(m)).toBe('Idle');
    play(m, fps, 1.5, 0, undefined, true);
    expect(clipOf(m)).toBe('Death');
  });

  it('đòn cắn vươn mõm xa nhất đúng khung hiện sát thương, sai không quá hai khung', async () => {
    const m = await make('nham_lang');
    play(m, 60, 0.5);
    m.playAttack();
    const at: number[] = [];
    play(m, 60, 0.5, 0, () => at.push(where(m.root.getObjectByName('Head')!).z));
    const peak = at.indexOf(Math.max(...at)) + 1;
    expect(Math.abs(peak / 60 - 0.23)).toBeLessThanOrEqual(2 / 60 + 0.001);
  });
});

describe('Nham Giác Vương: động tác', () => {
  it.each([30, 60])('mỗi chiêu giữ dấu hiệu riêng tới lúc nổ ở %i FPS', async (fps) => {
    const m = await make('nham_giac_vuong');
    play(m, fps, 0.5);
    const paw = m.root.getObjectByName('Front_Paw_L')!, tail = m.root.getObjectByName('Tail3')!;
    const [paw0, tail0] = [where(paw).y, where(tail).y];
    m.charge(1.3, 'Slam');
    play(m, fps, 1);
    expect(where(paw).y - paw0, 'dựng chân trước').toBeGreaterThan(0.6);
    play(m, fps, 0.3);
    m.playAttack();
    play(m, fps, 0.05);
    expect(where(paw).y - paw0, 'chân đã nện xuống').toBeLessThan(0.35);
    play(m, fps, 1.2);
    expect(clipOf(m)).toBe('Idle');
    m.charge(1.35, 'Sweep');
    play(m, fps, 1);
    expect(where(tail).y - tail0, 'chùy đuôi giơ cao').toBeGreaterThan(0.4);
    const x0 = where(tail).x;
    play(m, fps, 0.35);
    m.playAttack();
    play(m, fps, 0.15);
    expect(Math.abs(where(tail).x - x0), 'đuôi quật ngang').toBeGreaterThan(0.5);
    // Bị phá thế giữa chừng thì bỏ tư thế.
    m.charge(1.35, 'Sweep');
    play(m, fps, 0.5);
    m.charge(0);
    play(m, fps, 0.3);
    expect(clipOf(m)).toBe('Idle');
  });

  it('giáp chỉ vỡ ở giữa động tác chuyển pha, người vào sau thấy ngay pha hai', async () => {
    const m = await make('nham_giac_vuong');
    play(m, 60, 0.2);
    expect([shown(m, 'Shell'), shown(m, 'Core')]).toEqual([true, false]);
    m.charge(2.2, 'Shift');
    m.setStance(true);
    play(m, 60, 2);
    expect([shown(m, 'Shell'), shown(m, 'Core')]).toEqual([true, false]);
    play(m, 60, 0.3);
    expect([shown(m, 'Shell'), shown(m, 'Core')]).toEqual([false, true]);
    play(m, 60, 1.2);
    expect(clipOf(m)).toBe('Idle2');
    const late = await make('nham_giac_vuong');
    late.setStance(true);
    play(late, 60, 0.1);
    expect([shown(late, 'Shell'), shown(late, 'Core'), clipOf(late)]).toEqual([false, true, 'Idle2']);
  });
});

const X = -322, Z = 72;
async function arena() {
  const env = await startTestServer({ spawnMonsters: false });
  const world = env.server.world;
  world.combat['rng'] = () => 0.25;
  const { c, w } = await env.join('ThoDa');
  const p = world.sessions.get(w.selfId)!;
  const put = (who: typeof p, x: number, z: number) => { who.state = spawnState(getHeightfield(), x, z); };
  put(p, X, Z + 3);
  const boss = world.monsters.spawnAt('nham_giac_vuong', 12, X, Z)!;
  boss.addThreat(p.id, 1);
  boss.state = 'chase';
  const step = (sec: number, each: () => void = () => {}) => { for (let i = 0; i < sec * 30; i++) { world.step(); p.hp = p.maxHp; each(); } };
  return { env, world, p, c, boss, put, step };
}

describe('Nham Giác Vương: luật hai pha', () => {
  it('vùng vẽ và vùng trúng khớp nhau ở mọi hướng; chỗ an toàn đổi từ sau lưng sang phía đầu', async () => {
    const { env, world, p, boss, put } = await arena();
    try {
      const strike = vi.spyOn(world.combat, 'strike').mockReturnValue(1);
      const tg = vi.spyOn(world.combat, 'emit');
      const hits = (sp: MonsterSpecial, angle: number, dist: number) => {
        boss.face({ x: X, y: 0, z: Z + 5 });
        put(p, X + Math.sin(angle) * dist, Z + Math.cos(angle) * dist);
        tg.mockClear();
        strike.mockClear();
        world.combat.monsterSpecial(boss, sp);
        const ev = tg.mock.calls.map(([e]) => e).find((e) => e.k === 'tg')! as Extract<Parameters<typeof world.combat.emit>[0], { k: 'tg' }>;
        world.combat.resolveMonsterSpecial(boss);
        const drawn = inTelegraph({ shape: ev.sh, r: ev.r, angle: ev.a, width: ev.w }, ev.x, ev.z, ev.yaw, p.state.x, p.state.z, PLAYER_BODY);
        expect(strike.mock.calls.length > 0, `${sp.name} góc ${angle.toFixed(2)} xa ${dist}`).toBe(drawn);
        return drawn;
      };
      const [front, back] = [ROCK_KING.moves[0][1], ROCK_KING.moves[1][0]];
      for (const sp of [front, back, ROCK_KING.shift]) for (let a = 0; a < 12; a++) for (const d of [2, sp.radius - 0.5, sp.radius + 1]) hits(sp, (a / 12) * Math.PI * 2, d);
      expect([hits(front, 0, 4), hits(front, Math.PI, 4)]).toEqual([true, false]);
      expect([hits(back, 0, 4), hits(back, Math.PI, 4)]).toEqual([false, true]);
    } finally { await env.close(); }
  });

  it('đủ chiêu từng pha, vỡ giáp một lần, không phá thế được lúc vỡ, bỏ chạy thì trận làm lại', async () => {
    const { env, p, boss, put, step } = await arena();
    try {
      const seen: string[][] = [[], []];
      const watch = () => { const n = boss.pendingSpecial?.skill.name; if (n && !seen[boss.phase].includes(n)) seen[boss.phase].push(n); };
      // Lần lượt đứng gần rồi xa để nó dùng cả đòn nện lẫn cú húc.
      for (let i = 0; i < 6; i++) { put(p, boss.x, boss.z + (i % 2 ? 9 : 3)); step(4.5, watch); }
      expect(seen[0].sort()).toEqual(['Giậm Sườn', 'Húc Vách']);
      put(p, boss.x, boss.z + 3);
      boss.hp = Math.floor(boss.maxHp * 0.5);
      step(5, () => { if (boss.pendingSpecial) return; });
      expect(boss.phase).toBe(1);
      expect(boss.tuple()[5] & FLAG_STANCE).toBe(FLAG_STANCE);
      expect(boss.encounter(p, 0)?.label).toBe('Vỡ giáp');
      // Đứng sát thì ăn đòn nện và đòn đuôi, giữ khoảng cách xa thì bị húc.
      for (let i = 0; i < 6; i++) { put(p, boss.x, boss.z + 3); step(4.5, watch); }
      step(8, () => { watch(); put(p, X, Z + (boss.z > Z ? -4 : 5)); if (Math.hypot(p.state.x - boss.x, p.state.z - boss.z) < 8) put(p, boss.x, boss.z + (boss.z > Z ? -9 : 9)); });
      expect(seen[1].sort()).toEqual(['Giậm Sườn', 'Húc Vách', 'Quật Chùy']);
      put(p, 0, 0);
      step(0.1);
      expect([boss.phase, boss.tuple()[5] & FLAG_STANCE, boss.pendingSpecial]).toEqual([0, 0, null]);
    } finally { await env.close(); }
  });

  it('lúc vỡ giáp đánh dồn không ngắt được', async () => {
    const { env, world, p, boss, step } = await arena();
    try {
      boss.hp = Math.floor(boss.maxHp * 0.5);
      step(0.1);
      expect(boss.pendingSpecial?.skill.name).toBe('Nứt Giáp');
      for (let i = 0; i < 5; i++) world.combat.strike(p, boss, 0.01, 'physical');
      expect(boss.pendingSpecial?.skill.name).toBe('Nứt Giáp');
    } finally { await env.close(); }
  });

  it('rớt mạng giữa pha hai, vào lại vẫn thấy boss đã vỡ giáp và đòn đang báo', async () => {
    const { env, world, p, boss, put } = await arena();
    try {
      const b = await env.join('BanDao');
      const q = world.sessions.get(b.w.selfId)!;
      put(q, X + 6, Z + 6);
      boss.hp = Math.floor(boss.maxHp * 0.5);
      const keep = setInterval(() => { p.hp = p.maxHp; if (!boss.threat.has(p.id)) boss.addThreat(p.id, 1); }, 20);
      const flagged = (m: { ms: readonly (readonly unknown[])[] }) => m.ms.some((t) => t[0] === boss.id && ((t[5] as number) & FLAG_STANCE) !== 0);
      await b.c.snap(flagged);
      b.c.close();
      await vi.waitFor(() => expect(world.sessions.has(q.id)).toBe(false), 5000);
      const again = await env.join('BanDao');
      put(world.sessions.get(again.w.selfId)!, X + 6, Z + 6);
      await again.c.snap(flagged);
      expect(boss.phase).toBe(1);
      clearInterval(keep);
    } finally { await env.close(); }
  }, 20_000);

  it('chiêu nào của bầy sói đá cũng có lời chỉ cách tránh khi gục', () => {
    for (const s of [...ROCK_KING.moves.flat(), ROCK_KING.shift, getMonster('nham_lang')!.special!]) expect(COUNTERS[s.name], s.name).toBeTruthy();
  });
});
